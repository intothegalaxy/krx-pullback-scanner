#!/usr/bin/env python3
"""
KRX (KOSPI + KOSDAQ) All-Stock Pullback, Support & Legendary Investor Scanner

Fetches:
1. All KOSPI & KOSDAQ stocks (market cap, trading value, live price)
2. 1-year daily OHLCV candles (250 trading days) + support zone + MA20/60/120 + RSI(14)
3. Real fundamentals & investor flows (PER, PBR, EPS, BPS, ROE, OPM, Debt Ratio,
   EPS Growth, Dividend Yield, 5d Foreign/Institution Net Buy) from Naver Finance
4. Legendary Investor Models:
   - Benjamin Graham (Graham Number & Margin of Safety)
   - Peter Lynch (GARP & PEG Ratio)
   - Warren Buffett (Economic Moat: ROE, OPM, Low Debt & Intrinsic Value)
   - William O'Neil / Stan Weinstein (Stage-2 Turnaround, Smart Money & -8% Stop Rule)
5. Unified Buy Zone / Stop-Loss / Target 1 / Target 2 / Risk-Reward Action Plan
6. Latest Naver Finance news headlines for top candidates

Zero third-party dependencies (Python 3.9+ standard library only).
"""

from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import html
import json
import math
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)

SPAC_RE = re.compile(r"(스팩\d*호|제\d+호스팩|SPAC)", re.IGNORECASE)
PREFERRED_SUFFIX_RE = re.compile(r"(우B?|우C|\d+우B?)$")
NUM_RE = re.compile(r"-?\d+(?:\.\d+)?")
KST = dt.timezone(dt.timedelta(hours=9))

ALWAYS_INCLUDE_CODES = {
    "298380",  # 에이비엘바이오
    "347700",  # 스피어
    "451760",  # 컨텍
    "196170",  # 알테오젠
    "087010",  # 펩트론
    "058470",  # 리노공업
    "042700",  # 한미반도체
    "010120",  # LS ELECTRIC
    "005930",  # 삼성전자
    "000660",  # SK하이닉스
}

SHARD_COUNT = 32


def http_get(url: str, timeout: float = 12.0, retries: int = 3) -> bytes:
    last_err: Exception | None = None
    for attempt in range(retries):
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": USER_AGENT,
                "Referer": "https://m.stock.naver.com/",
                "Accept": "application/json, text/xml, */*",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            if attempt < retries - 1:
                time.sleep(0.3 * (attempt + 1))
    raise RuntimeError(f"GET failed for {url}: {last_err}")


def safe_int(val: Any, default: int = 0) -> int:
    if val is None:
        return default
    if isinstance(val, (int, float)):
        return int(val)
    s = str(val).replace(",", "").strip()
    if not s or s in ("N/A", "-"):
        return default
    try:
        return int(float(s))
    except ValueError:
        return default


def safe_float(val: Any, default: float = 0.0) -> float:
    if val is None:
        return default
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).replace(",", "").replace("%", "").strip()
    if not s or s in ("N/A", "-"):
        return default
    try:
        return float(s)
    except ValueError:
        return default


def parse_opt_float(val: Any) -> float | None:
    if val is None:
        return None
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).replace(",", "").strip()
    if not s or s in ("N/A", "-"):
        return None
    m = NUM_RE.search(s)
    if not m:
        return None
    try:
        return float(m.group(0))
    except ValueError:
        return None


def fetch_market_list(market: str, workers: int = 8) -> list[dict[str, Any]]:
    """Fetch all stocks for KOSPI or KOSDAQ from Naver Finance marketValue API."""
    page_size = 100
    first_url = (
        f"https://m.stock.naver.com/api/stocks/marketValue/{market}"
        f"?page=1&pageSize={page_size}"
    )
    first_data = json.loads(http_get(first_url).decode("utf-8"))
    total_count = safe_int(first_data.get("totalCount"), 0)
    total_pages = max(1, math.ceil(total_count / page_size))

    raw_stocks: list[dict[str, Any]] = list(first_data.get("stocks", []))

    def fetch_page(page: int) -> list[dict[str, Any]]:
        url = (
            f"https://m.stock.naver.com/api/stocks/marketValue/{market}"
            f"?page={page}&pageSize={page_size}"
        )
        data = json.loads(http_get(url).decode("utf-8"))
        return data.get("stocks", [])

    if total_pages > 1:
        with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
            for page_stocks in ex.map(fetch_page, range(2, total_pages + 1)):
                raw_stocks.extend(page_stocks)

    cleaned: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in raw_stocks:
        code = str(item.get("itemCode") or "").strip()
        if not code or len(code) != 6 or not (code.isascii() and code.isalnum()) or code in seen:
            continue
        seen.add(code)

        stock_end_type = str(item.get("stockEndType") or "stock")
        if stock_end_type not in ("stock", ""):
            continue

        name = str(item.get("stockName") or "").strip()
        if not name:
            continue

        close_price = safe_int(item.get("closePriceRaw") or item.get("closePrice"))
        if close_price <= 0:
            continue

        market_value_raw = safe_int(item.get("marketValueRaw"))
        market_cap_eok = (
            round(market_value_raw / 1e8, 1)
            if market_value_raw > 0
            else round(safe_float(item.get("marketValue")), 1)
        )
        trading_value_raw = safe_int(item.get("accumulatedTradingValueRaw"))
        trading_value_eok = round(trading_value_raw / 1e8, 2)

        trade_stop = item.get("tradeStopType") or {}
        is_halted = str(trade_stop.get("name") or "TRADING") != "TRADING"
        is_spac = bool(SPAC_RE.search(name))
        is_preferred = bool(PREFERRED_SUFFIX_RE.search(name)) or (
            code[-1] != "0" and "우" in name
        )

        cleaned.append(
            {
                "code": code,
                "name": name,
                "market": market,
                "close": close_price,
                "changePct": round(safe_float(item.get("fluctuationsRatio")), 2),
                "marketCapEok": market_cap_eok,
                "tradingValueEok": trading_value_eok,
                "volume": safe_int(
                    item.get("accumulatedTradingVolumeRaw")
                    or item.get("accumulatedTradingVolume")
                ),
                "isHalted": is_halted,
                "isSpac": is_spac,
                "isPreferred": is_preferred,
            }
        )

    return cleaned


def fetch_daily_candles(code: str, count: int = 250) -> list[list[int]]:
    url = (
        f"https://fchart.stock.naver.com/sise.nhn"
        f"?symbol={code}&timeframe=day&count={count}&requestType=0"
    )
    raw = http_get(url, timeout=10.0, retries=3)
    text = raw.decode("euc-kr", errors="ignore")
    root = ET.fromstring(text)

    candles: list[list[int]] = []
    for item in root.findall(".//item"):
        data = item.attrib.get("data", "")
        parts = data.split("|")
        if len(parts) < 6:
            continue
        d = safe_int(parts[0])
        o = safe_int(parts[1])
        h = safe_int(parts[2])
        l = safe_int(parts[3])
        c = safe_int(parts[4])
        v = safe_int(parts[5])
        if d <= 0 or c <= 0:
            continue
        if o <= 0:
            o = c
        if h <= 0:
            h = max(o, c)
        if l <= 0:
            l = min(o, c)
        candles.append([d, o, h, l, c, v])
    return candles


def calc_sma(values: list[int], period: int) -> float | None:
    if len(values) < period:
        return None
    return sum(values[-period:]) / period


def calc_rsi(closes: list[int], period: int = 14) -> float | None:
    if len(closes) < period + 1:
        return None
    gains = 0.0
    losses = 0.0
    for i in range(1, period + 1):
        diff = closes[i] - closes[i - 1]
        if diff >= 0:
            gains += diff
        else:
            losses -= diff
    avg_gain = gains / period
    avg_loss = losses / period
    for i in range(period + 1, len(closes)):
        diff = closes[i] - closes[i - 1]
        gain = diff if diff > 0 else 0.0
        loss = -diff if diff < 0 else 0.0
        avg_gain = (avg_gain * (period - 1) + gain) / period
        avg_loss = (avg_loss * (period - 1) + loss) / period
    if avg_loss == 0:
        return 100.0
    rs = avg_gain / avg_loss
    return round(100.0 - (100.0 / (1.0 + rs)), 1)


def detect_support_zone(
    candles: list[list[int]], low_52w: int, high_52w: int, close: int
) -> tuple[int, int, str]:
    """
    Detect a primary support zone [support_low, support_high] at or below the
    current price using:
    1) Local swing lows (5-bar pivots) between 52w low and min(lower 45%, close*1.05)
    2) Volume-weighted price shelf in that same lower/below-price band
    Falls back cleanly to the 52-week low band.
    """
    n = len(candles)
    price_range = max(1, high_52w - low_52w)
    lower_cutoff = min(low_52w + price_range * 0.45, close * 1.05)

    start_idx = max(3, n - 180)
    pivots: list[int] = []
    for i in range(start_idx, n - 3):
        cur_low = candles[i][3]
        if cur_low > lower_cutoff:
            continue
        window = [candles[j][3] for j in range(i - 3, i + 4)]
        if cur_low == min(window):
            pivots.append(cur_low)

    buckets: dict[int, float] = {}
    num_buckets = 16
    band_span = max(1.0, lower_cutoff - low_52w)
    bucket_size = max(1.0, band_span / num_buckets)
    for row in candles[max(0, n - 180) :]:
        c_price, vol = row[4], row[5]
        if low_52w <= c_price <= lower_cutoff and vol > 0:
            b = min(num_buckets - 1, int((c_price - low_52w) / bucket_size))
            buckets[b] = buckets.get(b, 0.0) + vol * c_price

    shelf_price: int | None = None
    if buckets:
        top_b = max(buckets.items(), key=lambda kv: kv[1])[0]
        shelf_price = int(round(low_52w + (top_b + 0.5) * bucket_size))

    if len(pivots) >= 2:
        pivots.sort()
        best_cluster: list[int] = []
        for p in pivots:
            cluster = [x for x in pivots if abs(x - p) / max(1, p) <= 0.07]
            if len(cluster) > len(best_cluster):
                best_cluster = cluster
        if len(best_cluster) >= 2:
            sup_low = max(low_52w, int(round(min(best_cluster))))
            sup_high = min(
                int(round(close * 1.05)),
                max(int(round(max(best_cluster) * 1.03)), int(sup_low * 1.05)),
            )
            if sup_high <= sup_low:
                sup_high = int(round(sup_low * 1.05))
            return sup_low, sup_high, "다중 저점 지지대"

    if shelf_price is not None and shelf_price > low_52w * 1.03:
        sup_low = max(low_52w, int(round(shelf_price * 0.94)))
        sup_high = min(int(round(close * 1.05)), int(round(shelf_price * 1.04)))
        if sup_high <= sup_low:
            sup_high = int(round(sup_low * 1.06))
        return sup_low, sup_high, "하단 매물대 지지"

    sup_low = low_52w
    sup_high = int(round(low_52w * 1.08))
    return sup_low, sup_high, "52주 최저가 지지대"


def analyze_stock(
    base: dict[str, Any], candles: list[list[int]]
) -> dict[str, Any] | None:
    if len(candles) < 40:
        return None

    closes = [r[4] for r in candles]
    highs = [r[2] for r in candles]
    lows = [r[3] for r in candles]

    latest_candle = candles[-1]
    close = base["close"] if base["close"] > 0 else latest_candle[4]

    high_52w = max(max(highs), close)
    low_52w = min(min(lows), close)
    if high_52w <= 0 or low_52w <= 0:
        return None

    high_idx = max(i for i, h in enumerate(highs) if h == max(highs))
    low_idx = max(i for i, l in enumerate(lows) if l == min(lows))
    high_date = str(candles[high_idx][0])
    low_date = str(candles[low_idx][0])
    days_since_high = len(candles) - 1 - high_idx
    days_since_low = len(candles) - 1 - low_idx

    drawdown_pct = round((close - high_52w) / high_52w * 100.0, 1)
    from_low_pct = round((close - low_52w) / low_52w * 100.0, 1)
    price_range = high_52w - low_52w
    pos_in_range = (
        round((close - low_52w) / price_range * 100.0, 1) if price_range > 0 else 50.0
    )

    ma5 = calc_sma(closes, 5)
    ma20 = calc_sma(closes, 20)
    ma60 = calc_sma(closes, 60)
    ma120 = calc_sma(closes, 120)
    rsi14 = calc_rsi(closes, 14)

    dist_ma20 = round((close - ma20) / ma20 * 100.0, 1) if ma20 else None
    dist_ma60 = round((close - ma60) / ma60 * 100.0, 1) if ma60 else None
    dist_ma120 = round((close - ma120) / ma120 * 100.0, 1) if ma120 else None

    recent_20 = candles[-20:]
    avg_tv20_eok = round(
        sum(r[4] * r[5] for r in recent_20) / max(1, len(recent_20)) / 1e8, 2
    )

    avg_vol20 = sum(r[5] for r in recent_20) / max(1, len(recent_20))
    vol_ratio = round(latest_candle[5] / avg_vol20, 2) if avg_vol20 > 0 else 0.0

    # --- Ported strategies from ZhuLinsen/daily_stock_analysis (MIT) ---
    # 1) VCP Contraction Ratio: recent 10d range % vs prior 30d range %
    vcp_ratio: float | None = None
    vcp_breakout = False
    if len(candles) >= 60 and ma20 and ma60:
        r10 = candles[-10:]
        r30 = candles[-40:-10]
        avg10 = sum(r[4] for r in r10) / 10.0
        avg30 = sum(r[4] for r in r30) / 30.0
        rng10 = (max(r[2] for r in r10) - min(r[3] for r in r10)) / max(1.0, avg10)
        rng30 = (max(r[2] for r in r30) - min(r[3] for r in r30)) / max(1.0, avg30)
        if rng30 > 0.02:
            vcp_ratio = round(rng10 / rng30, 2)
        high_60 = max(r[2] for r in candles[-60:])
        if (
            vcp_ratio is not None
            and vcp_ratio < 0.70
            and close >= high_60 * 0.85
            and close >= ma60 * 0.98
            and ma20 >= ma60 * 0.97
            and avg_tv20_eok >= 5.0
        ):
            vcp_breakout = True

    # 2) Shrink Volume Pullback (거래량 감소 눌림목)
    vol5_ratio: float | None = None
    shrink_pullback = False
    if len(candles) >= 60 and ma5 and ma20 and ma60 and avg_vol20 > 0:
        avg_vol5 = sum(r[5] for r in candles[-5:]) / 5.0
        vol5_ratio = round(avg_vol5 / avg_vol20, 2)
        if (
            ma5 >= ma20 * 0.97
            and ma20 >= ma60 * 0.98
            and close >= ma60 * 0.97
            and -4.5 <= (dist_ma20 or 0.0) <= 5.0
            and vol5_ratio <= 0.75
            and avg_tv20_eok >= 5.0
        ):
            shrink_pullback = True

    # 3) Bottom Volume Surge (바닥 거래량 급증 반전)
    bottom_volume = False
    if len(candles) >= 30 and avg_vol20 > 0:
        prev5_vol = sum(r[5] for r in candles[-6:-1]) / 5.0
        last2_max_vol = max(candles[-1][5], candles[-2][5])
        high_20 = max(r[2] for r in candles[-20:])
        low_10 = min(r[3] for r in candles[-10:])
        drop_20 = (low_10 - high_20) / max(1, high_20) * 100.0
        vol_spike_5 = last2_max_vol / prev5_vol if prev5_vol > 0 else 0.0
        vol_spike_20 = last2_max_vol / avg_vol20
        is_rebound_bar = (base["changePct"] >= 0.0) or (latest_candle[4] >= latest_candle[1])
        if (
            ((drawdown_pct <= -30.0 and pos_in_range <= 45.0) or drop_20 <= -15.0)
            and vol_spike_5 >= 2.2
            and vol_spike_20 >= 1.8
            and is_rebound_bar
            and avg_tv20_eok >= 5.0
        ):
            bottom_volume = True

    # 4) Bollinger Band Squeeze (볼린저 스퀴즈 에너지 응축)
    bb_width_pct: float | None = None
    bollinger_squeeze = False
    if len(candles) >= 80 and ma20:
        bws: list[float] = []
        for end_i in range(len(candles) - 60, len(candles)):
            win = closes[end_i - 19 : end_i + 1]
            m = sum(win) / 20.0
            if m <= 0:
                continue
            var = sum((x - m) ** 2 for x in win) / 20.0
            bw = (4.0 * math.sqrt(var)) / m * 100.0
            bws.append(bw)
        if bws:
            cur_bw = bws[-1]
            bb_width_pct = round(cur_bw, 1)
            sorted_bws = sorted(bws)
            p25 = sorted_bws[max(0, int(len(sorted_bws) * 0.25) - 1)]
            if cur_bw <= p25 and cur_bw <= 16.0 and close >= ma20 * 0.99 and avg_tv20_eok >= 5.0:
                bollinger_squeeze = True

    sup_low, sup_high, sup_label = detect_support_zone(candles, low_52w, high_52w, close)
    sup_mid = (sup_low + sup_high) / 2.0
    dist_sup_pct = round((close - sup_mid) / max(1.0, sup_mid) * 100.0, 1)

    tags: list[str] = []
    if drawdown_pct <= -40.0 and from_low_pct <= 25.0:
        tags.append("bottom_support")
    if (
        drawdown_pct <= -45.0
        and 12.0 <= from_low_pct <= 65.0
        and ma20 is not None
        and close >= ma20 * 0.97
    ):
        tags.append("early_rebound")
    if (
        drawdown_pct <= -35.0
        and pos_in_range <= 42.0
        and abs(dist_sup_pct) <= 22.0
        and avg_tv20_eok >= 10.0
    ):
        tags.append("pullback_shelf")
    if rsi14 is not None and rsi14 <= 36.0 and drawdown_pct <= -30.0:
        tags.append("oversold_rsi")
    if vcp_breakout:
        tags.append("vcp_breakout")
    if shrink_pullback:
        tags.append("shrink_pullback")
    if bottom_volume:
        tags.append("bottom_volume")
    if bollinger_squeeze:
        tags.append("bollinger_squeeze")

    if "bottom_support" in tags and abs(dist_sup_pct) <= 15.0:
        pattern = "bottom_support"
    elif "early_rebound" in tags:
        pattern = "early_rebound"
    elif "pullback_shelf" in tags:
        pattern = "pullback_shelf"
    elif "bottom_volume" in tags:
        pattern = "bottom_volume"
    elif "vcp_breakout" in tags:
        pattern = "vcp_breakout"
    elif "shrink_pullback" in tags:
        pattern = "shrink_pullback"
    elif "bollinger_squeeze" in tags:
        pattern = "bollinger_squeeze"
    elif "oversold_rsi" in tags:
        pattern = "oversold_rsi"
    else:
        pattern = "other"

    score = 0.0
    dd_abs = abs(min(0.0, drawdown_pct))
    if 40.0 <= dd_abs <= 82.0:
        score += 34.0
    elif 25.0 <= dd_abs < 40.0:
        score += 18.0 + (dd_abs - 25.0) * 1.0
    elif dd_abs > 82.0:
        score += max(15.0, 34.0 - (dd_abs - 82.0) * 1.2)
    else:
        score += dd_abs * 0.5

    if 0.0 <= from_low_pct <= 25.0:
        score += 28.0
    elif 25.0 < from_low_pct <= 55.0:
        score += 24.0 - (from_low_pct - 25.0) * 0.35
    elif from_low_pct <= 100.0:
        score += max(4.0, 14.0 - (from_low_pct - 55.0) * 0.22)

    if abs(dist_sup_pct) <= 10.0:
        score += 10.0
    elif abs(dist_sup_pct) <= 20.0:
        score += 5.0

    if avg_tv20_eok >= 100.0:
        score += 14.0
    elif avg_tv20_eok >= 30.0:
        score += 11.0
    elif avg_tv20_eok >= 10.0:
        score += 7.0
    elif avg_tv20_eok >= 3.0:
        score += 3.0

    if days_since_low >= 5 and from_low_pct >= 3.0:
        score += 7.0
    if ma20 is not None and -6.0 <= (dist_ma20 or 0.0) <= 12.0:
        score += 7.0
    elif rsi14 is not None and 25.0 <= rsi14 <= 45.0:
        score += 4.0

    if base["isHalted"] or base["isSpac"] or base["isPreferred"]:
        score = min(score, 25.0)

    final_score = int(round(max(0.0, min(100.0, score))))

    return {
        "code": base["code"],
        "name": base["name"],
        "market": base["market"],
        "close": close,
        "changePct": base["changePct"],
        "marketCapEok": base["marketCapEok"],
        "tradingValueEok": base["tradingValueEok"],
        "avgTv20Eok": avg_tv20_eok,
        "volRatio": vol_ratio,
        "vol5Ratio": vol5_ratio,
        "vcpRatio": vcp_ratio,
        "bbWidthPct": bb_width_pct,
        "high52w": high_52w,
        "high52wDate": f"{high_date[:4]}-{high_date[4:6]}-{high_date[6:8]}",
        "low52w": low_52w,
        "low52wDate": f"{low_date[:4]}-{low_date[4:6]}-{low_date[6:8]}",
        "drawdownPct": drawdown_pct,
        "fromLowPct": from_low_pct,
        "posPct": pos_in_range,
        "daysSinceHigh": days_since_high,
        "daysSinceLow": days_since_low,
        "ma20": int(round(ma20)) if ma20 else None,
        "ma60": int(round(ma60)) if ma60 else None,
        "ma120": int(round(ma120)) if ma120 else None,
        "distMa20Pct": dist_ma20,
        "distMa60Pct": dist_ma60,
        "distMa120Pct": dist_ma120,
        "rsi14": rsi14,
        "supLow": sup_low,
        "supHigh": sup_high,
        "supLabel": sup_label,
        "distSupPct": dist_sup_pct,
        "pattern": pattern,
        "tags": tags,
        "score": final_score,
        "isHalted": base["isHalted"],
        "isSpac": base["isSpac"],
        "isPreferred": base["isPreferred"],
        "shard": (
            int(base["code"])
            if base["code"].isdigit()
            else sum(ord(ch) * (i + 1) for i, ch in enumerate(base["code"]))
        )
        % SHARD_COUNT,
    }


def calc_streak(vals_newest_first: list[int]) -> int:
    """Positive = consecutive net buy days; negative = consecutive net sell days."""
    if not vals_newest_first or vals_newest_first[0] == 0:
        return 0
    sign = 1 if vals_newest_first[0] > 0 else -1
    streak = 0
    for v in vals_newest_first:
        if (sign > 0 and v > 0) or (sign < 0 and v < 0):
            streak += 1
        else:
            break
    return sign * streak


def calc_dual_streak(f_newest: list[int], i_newest: list[int]) -> int:
    """Positive = consecutive days BOTH foreign & inst net bought; negative = both sold."""
    if not f_newest or not i_newest:
        return 0
    if f_newest[0] > 0 and i_newest[0] > 0:
        sign = 1
    elif f_newest[0] < 0 and i_newest[0] < 0:
        sign = -1
    else:
        return 0
    streak = 0
    for fv, iv in zip(f_newest, i_newest):
        if (sign > 0 and fv > 0 and iv > 0) or (sign < 0 and fv < 0 and iv < 0):
            streak += 1
        else:
            break
    return sign * streak


def fetch_fundamentals(code: str) -> tuple[dict[str, Any], list[list[Any]]]:
    """
    Fetch real valuation, annual financial ratios, and 20-day investor flow
    history (total volume, foreign, institutional, individual) from Naver Finance.
    Returns (fundamentals_dict, chronological_flow_rows).
    """
    out: dict[str, Any] = {}
    flow_rows: list[list[Any]] = []

    # 1. Integration endpoint: PER/PBR/EPS/BPS/Dividend/Foreigner/5d flows
    try:
        integ = json.loads(
            http_get(
                f"https://m.stock.naver.com/api/stock/{code}/integration",
                timeout=8.0,
                retries=2,
            ).decode("utf-8")
        )
        info_map = {
            item.get("code"): item.get("value")
            for item in (integ.get("totalInfos") or [])
            if isinstance(item, dict)
        }
        out["per"] = parse_opt_float(info_map.get("per"))
        out["cnsPer"] = parse_opt_float(info_map.get("cnsPer"))
        out["eps"] = parse_opt_float(info_map.get("eps"))
        out["cnsEps"] = parse_opt_float(info_map.get("cnsEps"))
        out["pbr"] = parse_opt_float(info_map.get("pbr"))
        out["bps"] = parse_opt_float(info_map.get("bps"))
        out["divYield"] = parse_opt_float(info_map.get("dividendYieldRatio"))
        out["foreignRate"] = parse_opt_float(info_map.get("foreignRate"))

        deals = (integ.get("dealTrendInfos") or [])[:5]
        if deals:
            f_net = sum(safe_int(d.get("foreignerPureBuyQuant")) for d in deals)
            i_net = sum(safe_int(d.get("organPureBuyQuant")) for d in deals)
            out["foreignNet5d"] = f_net
            out["instNet5d"] = i_net
    except Exception:  # noqa: BLE001
        pass

    # 2. 20-day investor trend endpoint: total vol, foreign, institution, individual
    try:
        trend = json.loads(
            http_get(
                f"https://m.stock.naver.com/api/stock/{code}/trend?pageSize=20",
                timeout=8.0,
                retries=2,
            ).decode("utf-8")
        )
        if isinstance(trend, list) and trend:
            parsed_newest: list[list[Any]] = []
            for d in trend[:20]:
                if not isinstance(d, dict):
                    continue
                biz = safe_int(d.get("bizdate"))
                if biz <= 0:
                    continue
                tot_vol = safe_int(d.get("accumulatedTradingVolume"))
                f_qty = safe_int(d.get("foreignerPureBuyQuant"))
                i_qty = safe_int(d.get("organPureBuyQuant"))
                ind_qty = safe_int(d.get("individualPureBuyQuant"))
                cp = safe_int(d.get("closePrice"))
                f_hold = parse_opt_float(d.get("foreignerHoldRatio"))
                parsed_newest.append(
                    [biz, tot_vol, f_qty, i_qty, ind_qty, cp, round(f_hold, 2) if f_hold is not None else None]
                )
            if parsed_newest:
                f_list = [r[2] for r in parsed_newest]
                i_list = [r[3] for r in parsed_newest]
                out["foreignNet5d"] = sum(f_list[:5])
                out["instNet5d"] = sum(i_list[:5])
                out["foreignNet20d"] = sum(f_list)
                out["instNet20d"] = sum(i_list)
                out["fStreak"] = calc_streak(f_list)
                out["iStreak"] = calc_streak(i_list)
                out["dualStreak"] = calc_dual_streak(f_list, i_list)
                out["fAmt5dEok"] = round(sum(r[2] * r[5] for r in parsed_newest[:5]) / 1e8, 2)
                out["iAmt5dEok"] = round(sum(r[3] * r[5] for r in parsed_newest[:5]) / 1e8, 2)
                out["fAmt20dEok"] = round(sum(r[2] * r[5] for r in parsed_newest) / 1e8, 2)
                out["iAmt20dEok"] = round(sum(r[3] * r[5] for r in parsed_newest) / 1e8, 2)
                # Store chronological (oldest -> newest) for charting
                flow_rows = list(reversed(parsed_newest))
    except Exception:  # noqa: BLE001
        pass

    # 3. Annual finance endpoint: ROE, OPM, Debt Ratio, Quick Ratio, Growth
    try:
        fin = json.loads(
            http_get(
                f"https://m.stock.naver.com/api/stock/{code}/finance/annual",
                timeout=8.0,
                retries=2,
            ).decode("utf-8")
        )
        finfo = fin.get("financeInfo") or {}
        titles = finfo.get("trTitleList") or []
        actual_keys = [t["key"] for t in titles if t.get("isConsensus") == "N"]
        cns_keys = [t["key"] for t in titles if t.get("isConsensus") == "Y"]
        all_keys = [t["key"] for t in titles]

        rows = {
            r.get("title"): r.get("columns") or {}
            for r in (finfo.get("rowList") or [])
            if isinstance(r, dict)
        }

        def get_series(title: str, keys: list[str]) -> list[float]:
            cols = rows.get(title) or {}
            vals: list[float] = []
            for k in keys:
                cell = cols.get(k)
                if isinstance(cell, dict):
                    v = parse_opt_float(cell.get("value"))
                    if v is not None:
                        vals.append(v)
            return vals

        roe_vals = get_series("ROE", actual_keys)
        if roe_vals:
            out["roe"] = round(roe_vals[-1], 1)
            out["roeAvg"] = round(sum(roe_vals[-3:]) / len(roe_vals[-3:]), 1)

        opm_vals = get_series("영업이익률", actual_keys)
        if opm_vals:
            out["opm"] = round(opm_vals[-1], 1)
            out["opmAvg"] = round(sum(opm_vals[-3:]) / len(opm_vals[-3:]), 1)

        debt_vals = get_series("부채비율", actual_keys)
        if debt_vals:
            out["debtRatio"] = round(debt_vals[-1], 1)

        quick_vals = get_series("당좌비율", actual_keys)
        if quick_vals:
            out["quickRatio"] = round(quick_vals[-1], 1)

        # Revenue YoY growth
        rev_vals = get_series("매출액", actual_keys)
        if len(rev_vals) >= 2 and rev_vals[-2] > 0:
            out["revGrowthPct"] = round(
                (rev_vals[-1] - rev_vals[-2]) / abs(rev_vals[-2]) * 100.0, 1
            )

        # EPS growth: prefer 2-year CAGR of positive EPS, fallback to YoY / consensus
        eps_actual = get_series("EPS", actual_keys)
        eps_all = get_series("EPS", all_keys)
        eps_growth: float | None = None
        if len(eps_actual) >= 3 and eps_actual[-3] > 0 and eps_actual[-1] > 0:
            cagr = ((eps_actual[-1] / eps_actual[-3]) ** 0.5 - 1.0) * 100.0
            eps_growth = round(cagr, 1)
        elif len(eps_actual) >= 2 and eps_actual[-2] > 0 and eps_actual[-1] > 0:
            eps_growth = round(
                (eps_actual[-1] - eps_actual[-2]) / eps_actual[-2] * 100.0, 1
            )
        elif (
            cns_keys
            and len(eps_all) >= 2
            and eps_all[-2] > 0
            and eps_all[-1] > 0
        ):
            eps_growth = round((eps_all[-1] - eps_all[-2]) / eps_all[-2] * 100.0, 1)

        if eps_growth is not None:
            out["epsGrowthPct"] = max(-99.0, min(300.0, eps_growth))
    except Exception:  # noqa: BLE001
        pass

    return out, flow_rows


def enrich_guru_and_targets(stock: dict[str, Any], fund: dict[str, Any] | None) -> None:
    """
    Compute Graham, Lynch, Buffett, O'Neil/Weinstein evaluations and unified
    Buy Zone / Stop Loss / Target 1 / Target 2 / Risk-Reward Action Plan.
    """
    f = fund or {}
    close = stock["close"]
    high_52w = stock["high52w"]
    low_52w = stock["low52w"]
    sup_low = stock["supLow"]
    sup_high = stock["supHigh"]

    per = f.get("per")
    cns_per = f.get("cnsPer")
    eps = f.get("eps")
    cns_eps = f.get("cnsEps")
    pbr = f.get("pbr")
    bps = f.get("bps")
    div_yield = f.get("divYield")
    roe = f.get("roe")
    roe_avg = f.get("roeAvg")
    opm = f.get("opm")
    debt_ratio = f.get("debtRatio")
    eps_growth = f.get("epsGrowthPct")
    rev_growth = f.get("revGrowthPct")
    foreign_net_5d = f.get("foreignNet5d")
    inst_net_5d = f.get("instNet5d")

    eff_per = cns_per if (cns_per is not None and cns_per > 0) else per
    eff_eps = cns_eps if (cns_eps is not None and cns_eps > 0) else eps

    # 1. Benjamin Graham: Graham Number = sqrt(22.5 * EPS * BPS)
    graham_num: int | None = None
    graham_mos: float | None = None
    graham_pass = False
    if eff_eps is not None and eff_eps > 0 and bps is not None and bps > 0:
        graham_num = int(round(math.sqrt(22.5 * eff_eps * bps)))
        if graham_num > 0:
            graham_mos = round((graham_num - close) / graham_num * 100.0, 1)
            debt_ok = debt_ratio is None or debt_ratio <= 120.0
            val_ok = (
                (eff_per is not None and 0 < eff_per <= 15.0)
                and (pbr is not None and 0 < pbr <= 1.6)
            ) or (
                eff_per is not None
                and pbr is not None
                and eff_per > 0
                and pbr > 0
                and eff_per * pbr <= 22.5
            )
            if graham_mos >= 20.0 and debt_ok and val_ok:
                graham_pass = True

    # 2. Peter Lynch: PEG = PER / (EPS Growth % + Div Yield %)
    peg: float | None = None
    lynch_fair: int | None = None
    lynch_pass = False
    if (
        eff_per is not None
        and eff_per > 0
        and eps_growth is not None
        and eps_growth >= 5.0
    ):
        capped_growth = min(eps_growth, 45.0)
        denom = capped_growth + max(0.0, div_yield or 0.0)
        if denom > 0:
            peg = round(eff_per / denom, 2)
        if eff_eps is not None and eff_eps > 0:
            lynch_fair = int(round(eff_eps * min(denom, 30.0)))
        debt_ok = debt_ratio is None or debt_ratio <= 130.0
        if peg is not None and 0.0 < peg <= 1.0 and eps_growth >= 12.0 and debt_ok:
            lynch_pass = True

    # 3. Warren Buffett: High ROE + High OPM + Low Debt + Fair/Discounted Price
    buffett_fair: int | None = None
    buffett_pass = False
    if bps is not None and bps > 0 and roe is not None and roe >= 10.0:
        eff_roe = max(roe, roe_avg or roe)
        # Conservative ROE-to-10% required return multiple, capped at 4.5x BPS
        buffett_fair = int(round(bps * min(eff_roe / 10.0, 4.5)))
    if (
        roe is not None
        and roe >= 13.0
        and (roe_avg is None or roe_avg >= 11.5)
        and opm is not None
        and opm >= 10.0
        and (debt_ratio is not None and debt_ratio <= 100.0)
        and (
            stock["drawdownPct"] <= -20.0
            or (eff_per is not None and 0 < eff_per <= 20.0)
        )
    ):
        buffett_pass = True

    # 4. William O'Neil / Stan Weinstein: Pullback Stabilization + Smart Money Flow
    smart_money = (
        (foreign_net_5d is not None and foreign_net_5d > 0)
        or (inst_net_5d is not None and inst_net_5d > 0)
    )
    both_buying = (
        foreign_net_5d is not None
        and foreign_net_5d > 0
        and inst_net_5d is not None
        and inst_net_5d > 0
    )
    oneil_pass = bool(
        stock["drawdownPct"] <= -30.0
        and stock["fromLowPct"] <= 70.0
        and stock["daysSinceLow"] >= 5
        and stock["distMa20Pct"] is not None
        and stock["distMa20Pct"] >= -4.0
        and stock["avgTv20Eok"] >= 10.0
        and smart_money
    )

    guru_tags: list[str] = []
    if not (stock["isSpac"] or stock["isHalted"] or stock["isPreferred"]):
        if graham_pass:
            guru_tags.append("graham")
        if lynch_pass:
            guru_tags.append("lynch")
        if buffett_pass:
            guru_tags.append("buffett")
        if oneil_pass:
            guru_tags.append("oneil")

    # Unified Action Plan: Buy Zone, Stop Loss, Target 1, Target 2, R:R
    fair_candidates = [x for x in (graham_num, lynch_fair, buffett_fair) if x and x > 0]
    fair_value = int(round(sum(fair_candidates) / len(fair_candidates))) if fair_candidates else None

    # Buy zone anchored at detected support band
    buy_low = sup_low
    buy_high = sup_high
    # If stock is deep Graham/Buffett value right near current price, include current discount band
    if fair_value and close <= fair_value * 0.80 and close > buy_high and close <= buy_high * 1.18:
        buy_high = close

    # Mechanical Stop-Loss (O'Neil -7~8% below buy_low, or 3% below 52w low)
    stop_loss = max(1, min(int(round(buy_low * 0.93)), int(round(low_52w * 0.97))))
    if stop_loss >= close:
        stop_loss = max(1, int(round(close * 0.92)))

    # Target 1 (Conservative first take-profit): Fibonacci 38.2% retrace / MA120 / +22%
    fib_382 = int(round(low_52w + (high_52w - low_52w) * 0.382))
    fib_500 = int(round(low_52w + (high_52w - low_52w) * 0.50))
    t1_cands = [fib_382, int(round(buy_high * 1.25))]
    if stock["ma120"] and stock["ma120"] > buy_high * 1.10:
        t1_cands.append(stock["ma120"])
    if fair_value and fair_value > buy_high * 1.12:
        t1_cands.append(fair_value)
    # Choose moderate target above max(buy_high * 1.15, close * 1.08)
    min_t1 = max(int(round(buy_high * 1.15)), int(round(close * 1.08)))
    valid_t1 = sorted(x for x in t1_cands if x >= min_t1)
    target1 = valid_t1[0] if valid_t1 else max(min_t1, int(round(close * 1.20)))

    # Target 2 (Medium-term target): Fibonacci 50% / Guru fair value / +45%
    t2_cands = [fib_500, int(round(target1 * 1.22))]
    if fair_value and fair_value > target1 * 1.08:
        t2_cands.append(fair_value)
    if high_52w > target1 * 1.12:
        t2_cands.append(int(round(high_52w * 0.85)))
    min_t2 = int(round(target1 * 1.15))
    valid_t2 = sorted(x for x in t2_cands if x >= min_t2)
    target2 = valid_t2[0] if valid_t2 else int(round(target1 * 1.25))

    upside_t1_pct = round((target1 - close) / max(1, close) * 100.0, 1)
    downside_sl_pct = round((close - stop_loss) / max(1, close) * 100.0, 1)
    rr_ratio = (
        round((target1 - close) / max(1, close - stop_loss), 2)
        if close > stop_loss
        else 0.0
    )

    # Action signal badge
    rsi = stock["rsi14"]
    severe_risk = (
        stock["isHalted"]
        or (debt_ratio is not None and debt_ratio >= 300.0 and roe is not None and roe < 0)
    )
    if severe_risk:
        signal = "caution"
    elif (rsi is not None and rsi >= 72.0) or (stock["posPct"] >= 82.0 and close >= buy_high * 1.35):
        signal = "take_profit"
    elif (
        close <= buy_high * 1.04
        and rr_ratio >= 1.8
        and (len(guru_tags) >= 1 or stock["score"] >= 75)
        and stock["drawdownPct"] <= -25.0
    ):
        signal = "strong_buy"
    elif close <= buy_high * 1.14 and rr_ratio >= 1.3 and stock["drawdownPct"] <= -20.0:
        signal = "buy_zone"
    else:
        signal = "watch"

    # Combine fundamental snapshot cleanly (only keep compact useful fields)
    stock["fund"] = {
        "per": round(per, 1) if per is not None else None,
        "cnsPer": round(cns_per, 1) if cns_per is not None else None,
        "pbr": round(pbr, 2) if pbr is not None else None,
        "eps": int(round(eps)) if eps is not None else None,
        "bps": int(round(bps)) if bps is not None else None,
        "roe": roe,
        "roeAvg": roe_avg,
        "opm": opm,
        "debt": debt_ratio,
        "divYield": round(div_yield, 2) if div_yield is not None else None,
        "epsGrowth": eps_growth,
        "revGrowth": rev_growth,
        "peg": peg,
        "grahamNum": graham_num,
        "grahamMos": graham_mos,
        "lynchFair": lynch_fair,
        "buffettFair": buffett_fair,
        "foreignRate": f.get("foreignRate"),
        "foreignNet5d": foreign_net_5d,
        "instNet5d": inst_net_5d,
        "bothBuying": both_buying,
    } if f else None

    stock["flow"] = (
        {
            "fStreak": f.get("fStreak", 0),
            "iStreak": f.get("iStreak", 0),
            "dualStreak": f.get("dualStreak", 0),
            "fNet5d": foreign_net_5d,
            "iNet5d": inst_net_5d,
            "fNet20d": f.get("foreignNet20d"),
            "iNet20d": f.get("instNet20d"),
            "fAmt5d": f.get("fAmt5dEok"),
            "iAmt5d": f.get("iAmt5dEok"),
            "fAmt20d": f.get("fAmt20dEok"),
            "iAmt20d": f.get("iAmt20dEok"),
        }
        if f and ("fStreak" in f or foreign_net_5d is not None)
        else None
    )

    stock["guruTags"] = guru_tags
    stock["guruCount"] = len(guru_tags)
    stock["action"] = {
        "signal": signal,
        "buyLow": buy_low,
        "buyHigh": buy_high,
        "stopLoss": stop_loss,
        "target1": target1,
        "target2": target2,
        "fairValue": fair_value,
        "rrRatio": rr_ratio,
        "upsideT1Pct": upside_t1_pct,
        "downsideSlPct": downside_sl_pct,
    }


def fetch_stock_news(code: str, limit: int = 5) -> list[dict[str, str]]:
    url = f"https://m.stock.naver.com/api/news/stock/{code}?pageSize={limit}"
    try:
        data = json.loads(http_get(url, timeout=8.0, retries=2).decode("utf-8"))
    except Exception:  # noqa: BLE001
        return []

    articles: list[dict[str, str]] = []
    seen_titles: set[str] = set()
    for group in data:
        items = group.get("items") if isinstance(group, dict) else None
        if not items:
            continue
        for item in items:
            raw_title = str(item.get("titleFull") or item.get("title") or "").strip()
            title = html.unescape(raw_title)
            if not title or title in seen_titles:
                continue
            seen_titles.add(title)
            dt_str = str(item.get("datetime") or "")
            if len(dt_str) >= 12:
                formatted_dt = (
                    f"{dt_str[:4]}-{dt_str[4:6]}-{dt_str[6:8]} "
                    f"{dt_str[8:10]}:{dt_str[10:12]}"
                )
            else:
                formatted_dt = dt_str
            body = html.unescape(str(item.get("body") or "")).strip()
            if len(body) > 130:
                body = body[:127].rstrip() + "..."
            articles.append(
                {
                    "title": title,
                    "office": str(item.get("officeName") or ""),
                    "date": formatted_dt,
                    "summary": body,
                    "url": str(
                        item.get("mobileNewsUrl")
                        or f"https://finance.naver.com/item/news.naver?code={code}"
                    ),
                }
            )
            if len(articles) >= limit:
                return articles
    return articles


def run_scan(
    out_dir: Path,
    workers: int,
    fundamentals_limit: int,
    news_limit: int,
    max_stocks: int = 0,
) -> None:
    t0 = time.time()
    print("[1/5] Fetching KOSPI & KOSDAQ master stock lists...")
    kospi = fetch_market_list("KOSPI")
    kosdaq = fetch_market_list("KOSDAQ")
    all_base = kospi + kosdaq
    if max_stocks > 0:
        all_base = all_base[:max_stocks]
    print(
        f"      Found {len(kospi)} KOSPI + {len(kosdaq)} KOSDAQ = {len(all_base)} stocks "
        f"({time.time() - t0:.1f}s)"
    )

    print(f"[2/5] Fetching 1-year daily OHLCV candles ({workers} threads)...")
    t1 = time.time()
    analyzed: list[dict[str, Any]] = []
    shards: dict[int, dict[str, list[list[int]]]] = {i: {} for i in range(SHARD_COUNT)}
    failed = 0

    def process_one(
        base: dict[str, Any],
    ) -> tuple[dict[str, Any] | None, list[list[int]] | None]:
        try:
            candles = fetch_daily_candles(base["code"], count=250)
            info = analyze_stock(base, candles)
            return info, candles
        except Exception:  # noqa: BLE001
            return None, None

    completed = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        futures = [ex.submit(process_one, b) for b in all_base]
        for fut in concurrent.futures.as_completed(futures):
            completed += 1
            info, candles = fut.result()
            if info is None or candles is None:
                failed += 1
            else:
                analyzed.append(info)
                shards[info["shard"]][info["code"]] = candles
            if completed % 500 == 0 or completed == len(all_base):
                print(
                    f"      Progress: {completed}/{len(all_base)} "
                    f"(ok={len(analyzed)}, skipped/err={failed}, {time.time() - t1:.1f}s)"
                )

    analyzed.sort(
        key=lambda x: (x["score"], x["avgTv20Eok"], x["marketCapEok"]), reverse=True
    )

    # Select investable targets for fundamental + guru analysis
    fund_targets: list[str] = []
    seen_fund: set[str] = set()
    by_code = {s["code"]: s for s in analyzed}

    for code in ALWAYS_INCLUDE_CODES:
        if code in by_code and code not in seen_fund:
            fund_targets.append(code)
            seen_fund.add(code)

    # Include top market-cap stocks + top pullback score stocks
    by_mcap = sorted(
        (s for s in analyzed if not (s["isSpac"] or s["isHalted"] or s["isPreferred"])),
        key=lambda x: x["marketCapEok"],
        reverse=True,
    )
    # First 500 largest market cap + top pullback candidates up to fundamentals_limit
    for s in by_mcap[: min(500, fundamentals_limit)]:
        if s["code"] not in seen_fund:
            fund_targets.append(s["code"])
            seen_fund.add(s["code"])
    for s in analyzed:
        if len(fund_targets) >= fundamentals_limit:
            break
        if s["code"] in seen_fund or s["isSpac"] or s["isHalted"] or s["isPreferred"]:
            continue
        fund_targets.append(s["code"])
        seen_fund.add(s["code"])

    print(
        f"[3/5] Fetching fundamentals & 20-day investor flows for {len(fund_targets)} stocks "
        f"(Graham/Lynch/Buffett/O'Neil)..."
    )
    t2 = time.time()
    fund_map: dict[str, dict[str, Any]] = {}
    flows_map: dict[str, list[list[Any]]] = {}
    fund_done = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=min(28, workers + 4)) as ex:
        fut_map = {ex.submit(fetch_fundamentals, code): code for code in fund_targets}
        for fut in concurrent.futures.as_completed(fut_map):
            code = fut_map[fut]
            fund_done += 1
            try:
                f_dict, f_rows = fut.result()
                fund_map[code] = f_dict
                if f_rows:
                    flows_map[code] = f_rows
            except Exception:  # noqa: BLE001
                fund_map[code] = {}
            if fund_done % 300 == 0 or fund_done == len(fund_targets):
                print(
                    f"      Fundamentals & flows: {fund_done}/{len(fund_targets)} ({time.time() - t2:.1f}s)"
                )

    for s in analyzed:
        enrich_guru_and_targets(s, fund_map.get(s["code"]))

    # Re-sort so high-score + guru-matched stocks surface nicely
    analyzed.sort(
        key=lambda x: (
            x["score"] + x["guruCount"] * 6,
            x["avgTv20Eok"],
            x["marketCapEok"],
        ),
        reverse=True,
    )

    # Pick top candidates for Naver Finance news headlines
    news_targets: list[str] = []
    seen_news: set[str] = set()
    for code in ALWAYS_INCLUDE_CODES:
        if code in by_code and code not in seen_news:
            news_targets.append(code)
            seen_news.add(code)
    for s in analyzed:
        if len(news_targets) >= news_limit:
            break
        if s["code"] in seen_news or s["isSpac"] or s["isHalted"]:
            continue
        news_targets.append(s["code"])
        seen_news.add(s["code"])

    print(f"[4/5] Fetching latest Naver news for top {len(news_targets)} candidates...")
    t3 = time.time()
    news_map: dict[str, list[dict[str, str]]] = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=min(16, workers)) as ex:
        fut_map = {ex.submit(fetch_stock_news, code, 5): code for code in news_targets}
        for fut in concurrent.futures.as_completed(fut_map):
            code = fut_map[fut]
            articles = fut.result()
            if articles:
                news_map[code] = articles
    print(f"      Collected news for {len(news_map)} stocks ({time.time() - t3:.1f}s)")

    print(f"[5/5] Writing static JSON datasets to {out_dir}...")
    out_dir.mkdir(parents=True, exist_ok=True)
    charts_dir = out_dir / "charts"
    charts_dir.mkdir(parents=True, exist_ok=True)

    for shard_id, shard_data in shards.items():
        shard_path = charts_dir / f"shard_{shard_id:02d}.json"
        with shard_path.open("w", encoding="utf-8") as f:
            json.dump(shard_data, f, ensure_ascii=False, separators=(",", ":"))

    with (out_dir / "news.json").open("w", encoding="utf-8") as f:
        json.dump(news_map, f, ensure_ascii=False, separators=(",", ":"))

    with (out_dir / "flows.json").open("w", encoding="utf-8") as f:
        json.dump(flows_map, f, ensure_ascii=False, separators=(",", ":"))

    with (out_dir / "stocks.json").open("w", encoding="utf-8") as f:
        json.dump(analyzed, f, ensure_ascii=False, separators=(",", ":"))

    now_kst = dt.datetime.now(KST)
    active_clean = [
        s for s in analyzed if not (s["isSpac"] or s["isHalted"] or s["isPreferred"])
    ]
    pattern_counts = {
        "bottom_support": sum(1 for s in active_clean if "bottom_support" in s["tags"]),
        "early_rebound": sum(1 for s in active_clean if "early_rebound" in s["tags"]),
        "pullback_shelf": sum(1 for s in active_clean if "pullback_shelf" in s["tags"]),
        "oversold_rsi": sum(1 for s in active_clean if "oversold_rsi" in s["tags"]),
        "vcp_breakout": sum(1 for s in active_clean if "vcp_breakout" in s["tags"]),
        "shrink_pullback": sum(1 for s in active_clean if "shrink_pullback" in s["tags"]),
        "bottom_volume": sum(1 for s in active_clean if "bottom_volume" in s["tags"]),
        "bollinger_squeeze": sum(1 for s in active_clean if "bollinger_squeeze" in s["tags"]),
    }
    guru_counts = {
        "graham": sum(1 for s in active_clean if "graham" in s["guruTags"]),
        "lynch": sum(1 for s in active_clean if "lynch" in s["guruTags"]),
        "buffett": sum(1 for s in active_clean if "buffett" in s["guruTags"]),
        "oneil": sum(1 for s in active_clean if "oneil" in s["guruTags"]),
        "strong_buy": sum(1 for s in active_clean if s["action"]["signal"] == "strong_buy"),
        "buy_zone": sum(1 for s in active_clean if s["action"]["signal"] == "buy_zone"),
        "take_profit": sum(1 for s in active_clean if s["action"]["signal"] == "take_profit"),
    }
    flow_counts = {
        "foreign3d": sum(1 for s in active_clean if s.get("flow") and s["flow"].get("fStreak", 0) >= 3),
        "inst3d": sum(1 for s in active_clean if s.get("flow") and s["flow"].get("iStreak", 0) >= 3),
        "dual3d": sum(1 for s in active_clean if s.get("flow") and s["flow"].get("dualStreak", 0) >= 3),
        "streak5d": sum(
            1
            for s in active_clean
            if s.get("flow")
            and (s["flow"].get("fStreak", 0) >= 5 or s["flow"].get("iStreak", 0) >= 5)
        ),
    }
    meta = {
        "updatedAt": now_kst.isoformat(timespec="seconds"),
        "updatedLabel": now_kst.strftime("%Y-%m-%d %H:%M KST"),
        "totalStocks": len(analyzed),
        "kospiCount": sum(1 for s in analyzed if s["market"] == "KOSPI"),
        "kosdaqCount": sum(1 for s in analyzed if s["market"] == "KOSDAQ"),
        "fundamentalsCount": len(fund_map),
        "flowsCount": len(flows_map),
        "newsStockCount": len(news_map),
        "shardCount": SHARD_COUNT,
        "patternCounts": pattern_counts,
        "guruCounts": guru_counts,
        "flowCounts": flow_counts,
        "elapsedSec": round(time.time() - t0, 1),
    }
    with (out_dir / "meta.json").open("w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)

    print(
        f"Done! {len(analyzed)} stocks written in {time.time() - t0:.1f}s "
        f"(gurus: {guru_counts})"
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Scan all KOSPI & KOSDAQ stocks for pullback, support & guru buy/sell targets."
    )
    parser.add_argument(
        "--out",
        default=str(Path(__file__).resolve().parent.parent / "data"),
        help="Output directory for JSON files",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=24,
        help="Concurrent worker threads (default: 24)",
    )
    parser.add_argument(
        "--fundamentals-limit",
        type=int,
        default=1200,
        help="Number of investable stocks to fetch full fundamentals for (default: 1200)",
    )
    parser.add_argument(
        "--news-limit",
        type=int,
        default=250,
        help="Number of top stocks to prefetch Naver news for (default: 250)",
    )
    parser.add_argument(
        "--max-stocks",
        type=int,
        default=0,
        help="Optional cap for quick testing (0 = scan all KOSPI & KOSDAQ stocks)",
    )
    args = parser.parse_args()
    run_scan(
        out_dir=Path(args.out),
        workers=max(1, args.workers),
        fundamentals_limit=max(0, args.fundamentals_limit),
        news_limit=max(0, args.news_limit),
        max_stocks=max(0, args.max_stocks),
    )


if __name__ == "__main__":
    main()
