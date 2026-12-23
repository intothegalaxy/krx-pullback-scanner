#!/usr/bin/env python3
"""
KRX Pullback & Legendary Investor Backtest Engine (2026-11-01 ~ 2026-12-18)

Evaluates point-in-time daily signals across all KOSPI & KOSDAQ stocks using
the local sharded 1-year OHLCV data (`data/charts/shard_*.json`) and stock
fundamentals (`data/stocks.json`), with ZERO extra network calls.

For each strategy (Chart Pullback + Guru / Buy-Sell Timing):
- Scans trading days from `start_date` (default 20261101) through the day before
  `end_date` (default 20261218) so every entry has >= 1 day of forward evaluation.
- Records each stock's FIRST matching entry date in the window (1,000,000 KRW
  equal-weight virtual position per signal).
- Computes TWO exit modes evaluated through `end_date` close:
    1) `hold`: Buy at signal day close, hold to `end_date` close
    2) `plan`: Buy at signal day close, exit early if intraday Low hits
       mechanical `stopLoss` or intraday High hits `target1` (conservative: if
       both hit same bar, stop-loss takes precedence), else evaluate at `end_date`
- Also computes MFE (max favorable excursion) and MAE (max adverse excursion).

Outputs `data/backtest.json` for `backtest.html`.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import statistics
import time
from pathlib import Path
from typing import Any

KST = dt.timezone(dt.timedelta(hours=9))

STRATEGIES: list[dict[str, str]] = [
    # Chart Pullback Group
    {
        "id": "recommended",
        "group": "chart",
        "name": "추천 눌림목",
        "desc": "고점대비 -35%↓ · 저점대비 +60%↓ · 거래대금 10억↑ · 시총 500억↑",
    },
    {
        "id": "bottom_support",
        "group": "chart",
        "name": "바닥 지지 근접",
        "desc": "고점대비 -40%↓ · 저점대비 +25% 이내 · 거래대금 5억↑ · 시총 300억↑",
    },
    {
        "id": "early_rebound",
        "group": "chart",
        "name": "초기 반등 (에이비엘형)",
        "desc": "고점대비 -45%↓ · 저점대비 +12~65% · 20일선 부근 회복",
    },
    {
        "id": "pullback_shelf",
        "group": "chart",
        "name": "지지대 눌림 (스피어형)",
        "desc": "고점대비 -35%↓ · 52주 하위 42% · 지지대 ±22% 이내 · 거래대금 10억↑",
    },
    {
        "id": "oversold_rsi",
        "group": "chart",
        "name": "RSI 단기 과매도",
        "desc": "RSI(14) ≤ 36 · 고점대비 -30%↓ · 거래대금 5억↑ · 시총 300억↑",
    },
    # Guru & Buy/Sell Timing Group
    {
        "id": "graham",
        "group": "guru",
        "name": "벤저민 그레이엄 (안전마진)",
        "desc": "그레이엄 넘버 안전마진 20%↑ · 당시가 PER≤15 · PBR≤1.6 · 저부채",
    },
    {
        "id": "lynch",
        "group": "guru",
        "name": "피터 린치 (PEG≤1)",
        "desc": "당시가 기준 PEG≤1.0 · EPS 성장률 12%↑ · 저부채",
    },
    {
        "id": "buffett",
        "group": "guru",
        "name": "워렌 버핏 (ROE·해자)",
        "desc": "ROE 13%↑ · 영업이익률 10%↑ · 부채≤100% · 눌림(-20%↓) 또는 PER≤20",
    },
    {
        "id": "oneil",
        "group": "guru",
        "name": "오닐·와인스타인 (추세·거래량)",
        "desc": "고점대비 -30%↓ · 바닥 5일↑ 안정화 · 20일선 회복 · 거래량 1.2배↑ 유입",
    },
    {
        "id": "strong_buy",
        "group": "guru",
        "name": "적극 매수권 (손익비↑)",
        "desc": "분할 매수구간 이내 · 손익비 1.8↑ · 거장 충족 또는 점수 75↑",
    },
    {
        "id": "take_profit",
        "group": "sell",
        "name": "1차 익절·과열 체크 (매도 검증)",
        "desc": "RSI≥72 또는 52주 상위 82%↑ 과열 시점 — 이후 하락 시 매도 적중",
    },
]


def format_ymd(ymd: int) -> str:
    s = str(ymd)
    return f"{s[:4]}-{s[4:6]}-{s[6:8]}"


def calc_rsi_series(closes: list[int], period: int = 14) -> list[float | None]:
    n = len(closes)
    out: list[float | None] = [None] * n
    if n < period + 1:
        return out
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
    out[period] = 100.0 if avg_loss == 0 else round(100.0 - 100.0 / (1.0 + avg_gain / avg_loss), 1)
    for i in range(period + 1, n):
        diff = closes[i] - closes[i - 1]
        gain = diff if diff > 0 else 0.0
        loss = -diff if diff < 0 else 0.0
        avg_gain = (avg_gain * (period - 1) + gain) / period
        avg_loss = (avg_loss * (period - 1) + loss) / period
        out[i] = 100.0 if avg_loss == 0 else round(100.0 - 100.0 / (1.0 + avg_gain / avg_loss), 1)
    return out


def detect_support_zone_pit(
    candles: list[list[int]], end_idx: int, low_52w: int, high_52w: int, close: int
) -> tuple[int, int]:
    """Point-in-time support zone using only candles[0..end_idx]."""
    price_range = max(1, high_52w - low_52w)
    lower_cutoff = min(low_52w + price_range * 0.45, close * 1.05)

    start_i = max(3, end_idx - 179)
    pivots: list[int] = []
    # Only pivots confirmed at least 3 bars prior to end_idx (no look-ahead!)
    for i in range(start_i, end_idx - 2):
        cur_low = candles[i][3]
        if cur_low > lower_cutoff:
            continue
        is_min = True
        for j in range(i - 3, i + 4):
            if candles[j][3] < cur_low:
                is_min = False
                break
        if is_min:
            pivots.append(cur_low)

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
            return sup_low, sup_high

    # Volume-weighted lower shelf
    buckets: dict[int, float] = {}
    num_buckets = 16
    band_span = max(1.0, lower_cutoff - low_52w)
    bucket_size = max(1.0, band_span / num_buckets)
    for k in range(max(0, end_idx - 179), end_idx + 1):
        c_p, vol = candles[k][4], candles[k][5]
        if low_52w <= c_p <= lower_cutoff and vol > 0:
            b = min(num_buckets - 1, int((c_p - low_52w) / bucket_size))
            buckets[b] = buckets.get(b, 0.0) + vol * c_p

    if buckets:
        top_b = max(buckets.items(), key=lambda kv: kv[1])[0]
        shelf = int(round(low_52w + (top_b + 0.5) * bucket_size))
        if shelf > low_52w * 1.03:
            sup_low = max(low_52w, int(round(shelf * 0.94)))
            sup_high = min(int(round(close * 1.05)), int(round(shelf * 1.04)))
            if sup_high <= sup_low:
                sup_high = int(round(sup_low * 1.06))
            return sup_low, sup_high

    return low_52w, int(round(low_52w * 1.08))


def evaluate_day_signals(
    stock: dict[str, Any],
    candles: list[list[int]],
    idx: int,
    closes: list[int],
    highs: list[int],
    lows: list[int],
    vols: list[int],
    rsis: list[float | None],
) -> tuple[set[str], dict[str, Any]] | None:
    """Compute point-in-time indicators and matched strategies on bar `idx`."""
    if idx < 40:
        return None

    close = closes[idx]
    if close <= 0:
        return None

    # Trailing window up to 250 bars ending at idx
    w_start = max(0, idx - 249)
    win_highs = highs[w_start : idx + 1]
    win_lows = lows[w_start : idx + 1]
    high_52w = max(win_highs)
    low_52w = min(win_lows)
    if high_52w <= 0 or low_52w <= 0:
        return None

    # Days since trailing 52w low
    low_pos_rel = max(i for i, v in enumerate(win_lows) if v == low_52w)
    days_since_low = (len(win_lows) - 1) - low_pos_rel

    drawdown_pct = (close - high_52w) / high_52w * 100.0
    from_low_pct = (close - low_52w) / low_52w * 100.0
    price_range = high_52w - low_52w
    pos_pct = (close - low_52w) / price_range * 100.0 if price_range > 0 else 50.0

    ma20 = sum(closes[idx - 19 : idx + 1]) / 20.0
    ma120 = sum(closes[idx - 119 : idx + 1]) / 120.0 if idx >= 119 else None
    dist_ma20 = (close - ma20) / ma20 * 100.0
    rsi14 = rsis[idx]

    # 20-day average trading value (억원) & volume ratio at day idx
    tv20_sum = 0.0
    vol20_sum = 0
    for k in range(idx - 19, idx + 1):
        tv20_sum += closes[k] * vols[k]
        vol20_sum += vols[k]
    avg_tv20_eok = tv20_sum / 20.0 / 1e8
    avg_vol20 = vol20_sum / 20.0
    vol_ratio = vols[idx] / avg_vol20 if avg_vol20 > 0 else 0.0

    # Estimate point-in-time market cap scaling current mcap by price ratio
    cur_close = max(1, stock["close"])
    mcap_t = stock["marketCapEok"] * (close / cur_close)

    # Support zone (point-in-time)
    sup_low, sup_high = detect_support_zone_pit(candles, idx, low_52w, high_52w, close)
    sup_mid = (sup_low + sup_high) / 2.0
    dist_sup_pct = (close - sup_mid) / max(1.0, sup_mid) * 100.0

    # Pullback technical score (same formula as scan_krx.py)
    score = 0.0
    dd_abs = abs(min(0.0, drawdown_pct))
    if 40.0 <= dd_abs <= 82.0:
        score += 34.0
    elif 25.0 <= dd_abs < 40.0:
        score += 18.0 + (dd_abs - 25.0)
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
    if -6.0 <= dist_ma20 <= 12.0:
        score += 7.0
    elif rsi14 is not None and 25.0 <= rsi14 <= 45.0:
        score += 4.0

    final_score = int(round(max(0.0, min(100.0, score))))

    # Point-in-time Guru evaluation using day `idx` close + stock's fundamentals
    f = stock.get("fund") or {}
    eps = f.get("eps")
    bps = f.get("bps")
    roe = f.get("roe")
    roe_avg = f.get("roeAvg")
    opm = f.get("opm")
    debt_ratio = f.get("debt")
    div_yield = f.get("divYield") or 0.0
    eps_growth = f.get("epsGrowth")

    per_t = (close / eps) if (eps is not None and eps > 0) else None
    pbr_t = (close / bps) if (bps is not None and bps > 0) else None

    graham_num = f.get("grahamNum")
    graham_pass = False
    if graham_num and graham_num > 0 and per_t and pbr_t:
        mos_t = (graham_num - close) / graham_num * 100.0
        debt_ok = debt_ratio is None or debt_ratio <= 120.0
        val_ok = (per_t <= 15.0 and pbr_t <= 1.6) or (per_t * pbr_t <= 22.5)
        if mos_t >= 20.0 and debt_ok and val_ok and avg_tv20_eok >= 3.0 and mcap_t >= 500.0:
            graham_pass = True

    lynch_pass = False
    if per_t and per_t > 0 and eps_growth is not None and eps_growth >= 12.0:
        denom = min(eps_growth, 45.0) + max(0.0, div_yield)
        peg_t = per_t / denom if denom > 0 else 999.0
        debt_ok = debt_ratio is None or debt_ratio <= 130.0
        if 0.0 < peg_t <= 1.0 and debt_ok and avg_tv20_eok >= 5.0 and mcap_t >= 500.0:
            lynch_pass = True

    buffett_pass = False
    if (
        roe is not None
        and roe >= 13.0
        and (roe_avg is None or roe_avg >= 11.5)
        and opm is not None
        and opm >= 10.0
        and (debt_ratio is not None and debt_ratio <= 100.0)
        and (drawdown_pct <= -20.0 or (per_t is not None and 0 < per_t <= 20.0))
        and avg_tv20_eok >= 5.0
        and mcap_t >= 500.0
    ):
        buffett_pass = True

    # Point-in-time O'Neil / Weinstein (using volume surge >= 1.2x as institutional footprint proxy)
    oneil_pass = bool(
        drawdown_pct <= -30.0
        and from_low_pct <= 70.0
        and days_since_low >= 5
        and dist_ma20 >= -4.0
        and avg_tv20_eok >= 10.0
        and mcap_t >= 500.0
        and vol_ratio >= 1.2
    )

    guru_hits = int(graham_pass) + int(lynch_pass) + int(buffett_pass) + int(oneil_pass)

    # Action Plan at day idx
    fair_cands = [x for x in (graham_num, f.get("lynchFair"), f.get("buffettFair")) if x and x > 0]
    fair_value = int(round(sum(fair_cands) / len(fair_cands))) if fair_cands else None

    buy_low = sup_low
    buy_high = sup_high
    if fair_value and close <= fair_value * 0.80 and buy_high < close <= buy_high * 1.18:
        buy_high = close

    stop_loss = max(1, min(int(round(buy_low * 0.93)), int(round(low_52w * 0.97))))
    if stop_loss >= close:
        stop_loss = max(1, int(round(close * 0.92)))

    fib_382 = int(round(low_52w + (high_52w - low_52w) * 0.382))
    t1_cands = [fib_382, int(round(buy_high * 1.25))]
    if ma120 and ma120 > buy_high * 1.10:
        t1_cands.append(int(round(ma120)))
    if fair_value and fair_value > buy_high * 1.12:
        t1_cands.append(fair_value)
    min_t1 = max(int(round(buy_high * 1.15)), int(round(close * 1.08)))
    valid_t1 = sorted(x for x in t1_cands if x >= min_t1)
    target1 = valid_t1[0] if valid_t1 else max(min_t1, int(round(close * 1.20)))

    rr_ratio = round((target1 - close) / max(1, close - stop_loss), 2) if close > stop_loss else 0.0

    matched: set[str] = set()

    # Chart presets (matching app.js preset conditions)
    if (
        drawdown_pct <= -35.0
        and from_low_pct <= 60.0
        and avg_tv20_eok >= 10.0
        and mcap_t >= 500.0
    ):
        matched.add("recommended")

    if (
        drawdown_pct <= -40.0
        and from_low_pct <= 25.0
        and avg_tv20_eok >= 5.0
        and mcap_t >= 300.0
    ):
        matched.add("bottom_support")

    if (
        drawdown_pct <= -45.0
        and 12.0 <= from_low_pct <= 65.0
        and close >= ma20 * 0.97
        and avg_tv20_eok >= 10.0
        and mcap_t >= 500.0
    ):
        matched.add("early_rebound")

    if (
        drawdown_pct <= -35.0
        and pos_pct <= 42.0
        and abs(dist_sup_pct) <= 22.0
        and avg_tv20_eok >= 10.0
        and mcap_t >= 500.0
    ):
        matched.add("pullback_shelf")

    if (
        rsi14 is not None
        and rsi14 <= 36.0
        and drawdown_pct <= -30.0
        and avg_tv20_eok >= 5.0
        and mcap_t >= 300.0
    ):
        matched.add("oversold_rsi")

    # Guru & timing presets
    if graham_pass:
        matched.add("graham")
    if lynch_pass:
        matched.add("lynch")
    if buffett_pass:
        matched.add("buffett")
    if oneil_pass:
        matched.add("oneil")

    severe_risk = debt_ratio is not None and debt_ratio >= 300.0 and roe is not None and roe < 0
    if (
        not severe_risk
        and close <= buy_high * 1.04
        and rr_ratio >= 1.8
        and (guru_hits >= 1 or final_score >= 75)
        and drawdown_pct <= -25.0
        and avg_tv20_eok >= 5.0
        and mcap_t >= 500.0
    ):
        matched.add("strong_buy")

    if (
        not severe_risk
        and avg_tv20_eok >= 10.0
        and mcap_t >= 500.0
        and (
            (rsi14 is not None and rsi14 >= 72.0)
            or (pos_pct >= 82.0 and close >= buy_high * 1.35)
        )
    ):
        matched.add("take_profit")

    if not matched:
        return None

    snap = {
        "entryPrice": close,
        "stopLoss": stop_loss,
        "target1": target1,
        "rrRatio": rr_ratio,
        "drawdownPct": round(drawdown_pct, 1),
        "fromLowPct": round(from_low_pct, 1),
        "score": final_score,
        "avgTv20Eok": round(avg_tv20_eok, 1),
    }
    return matched, snap


def simulate_trade(
    stock: dict[str, Any],
    candles: list[list[int]],
    entry_idx: int,
    end_idx: int,
    snap: dict[str, Any],
) -> dict[str, Any]:
    entry_price = snap["entryPrice"]
    end_price = candles[end_idx][4]
    stop_loss = snap["stopLoss"]
    target1 = snap["target1"]

    # Hold to end_date close
    hold_ret = round((end_price - entry_price) / entry_price * 100.0, 2)

    # Track MFE, MAE, and plan-based exit (Stop-Loss / Target 1)
    max_high = entry_price
    min_low = entry_price
    plan_exit_price = end_price
    plan_exit_date = candles[end_idx][0]
    plan_status = "holding"  # "target1" | "stopped" | "holding"

    for k in range(entry_idx + 1, end_idx + 1):
        bar_date, _, bar_high, bar_low, _, _ = candles[k]
        if bar_high > max_high:
            max_high = bar_high
        if bar_low < min_low:
            min_low = bar_low
        if plan_status == "holding":
            hit_sl = bar_low <= stop_loss
            hit_t1 = bar_high >= target1
            # Conservative: if both hit on same bar, assume stop-loss triggered first
            if hit_sl:
                plan_status = "stopped"
                plan_exit_price = stop_loss
                plan_exit_date = bar_date
            elif hit_t1:
                plan_status = "target1"
                plan_exit_price = target1
                plan_exit_date = bar_date

    plan_ret = round((plan_exit_price - entry_price) / entry_price * 100.0, 2)
    mfe_pct = round((max_high - entry_price) / entry_price * 100.0, 2)
    mae_pct = round((min_low - entry_price) / entry_price * 100.0, 2)

    return {
        "code": stock["code"],
        "name": stock["name"],
        "market": stock["market"],
        "entryDate": format_ymd(candles[entry_idx][0]),
        "entryYmd": candles[entry_idx][0],
        "entryPrice": entry_price,
        "endPrice": end_price,
        "holdRetPct": hold_ret,
        "planExitPrice": plan_exit_price,
        "planExitDate": format_ymd(plan_exit_date),
        "planStatus": plan_status,
        "planRetPct": plan_ret,
        "mfePct": mfe_pct,
        "maePct": mae_pct,
        "holdDays": end_idx - entry_idx,
        "stopLoss": stop_loss,
        "target1": target1,
        "rrRatio": snap["rrRatio"],
        "entryDD": snap["drawdownPct"],
        "entryScore": snap["score"],
        "avgTv20Eok": snap["avgTv20Eok"],
    }


def summarize_strategy(
    strat: dict[str, str], trades: list[dict[str, Any]]
) -> dict[str, Any]:
    is_sell = strat["group"] == "sell"
    n = len(trades)
    if n == 0:
        return {
            **strat,
            "count": 0,
            "hold": {},
            "plan": {},
        }

    def calc_stats(ret_key: str) -> dict[str, Any]:
        rets = [t[ret_key] for t in trades]
        if is_sell:
            # For sell/overheated signal, a drop after signal = accurate warning
            wins = sum(1 for r in rets if r <= 0)
        else:
            wins = sum(1 for r in rets if r > 0)
        avg_ret = round(sum(rets) / n, 2)
        med_ret = round(statistics.median(rets), 2)
        win_rate = round(wins / n * 100.0, 1)
        # Virtual P&L assuming 1,000,000 KRW per position
        invested_man = n * 100  # 만원
        pnl_man = round(sum(r for r in rets), 1)  # 100만원 * r% = r 만원
        best = max(trades, key=lambda t: t[ret_key])
        worst = min(trades, key=lambda t: t[ret_key])
        return {
            "wins": wins,
            "losses": n - wins,
            "winRate": win_rate,
            "avgRetPct": avg_ret,
            "medianRetPct": med_ret,
            "investedMan": invested_man,
            "pnlMan": pnl_man,
            "best": {"code": best["code"], "name": best["name"], "ret": best[ret_key]},
            "worst": {"code": worst["code"], "name": worst["name"], "ret": worst[ret_key]},
        }

    hold_stats = calc_stats("holdRetPct")
    plan_stats = calc_stats("planRetPct")
    plan_stats["target1Hits"] = sum(1 for t in trades if t["planStatus"] == "target1")
    plan_stats["stoppedHits"] = sum(1 for t in trades if t["planStatus"] == "stopped")
    plan_stats["holdingCount"] = sum(1 for t in trades if t["planStatus"] == "holding")

    return {
        **strat,
        "count": n,
        "hold": hold_stats,
        "plan": plan_stats,
    }


def run_backtest(data_dir: Path, start_ymd: int, end_ymd: int) -> None:
    t0 = time.time()
    stocks = json.loads((data_dir / "stocks.json").read_text(encoding="utf-8"))

    # Load all chart shards once
    candles_by_code: dict[str, list[list[int]]] = {}
    max_candle_ymd = 0
    for shard_path in sorted((data_dir / "charts").glob("shard_*.json")):
        shard = json.loads(shard_path.read_text(encoding="utf-8"))
        candles_by_code.update(shard)
        for arr in shard.values():
            if arr and arr[-1][0] > max_candle_ymd:
                max_candle_ymd = arr[-1][0]

    # Auto-resolve end_ymd=0 to latest completed trading day (yesterday if intraday KST)
    now_kst = dt.datetime.now(KST)
    if end_ymd <= 0:
        today_ymd = int(now_kst.strftime("%Y%m%d"))
        yesterday_ymd = int((now_kst - dt.timedelta(days=1)).strftime("%Y%m%d"))
        if now_kst.hour < 16 and max_candle_ymd >= today_ymd:
            end_ymd = yesterday_ymd
        else:
            end_ymd = max_candle_ymd or yesterday_ymd

    trades_by_strat: dict[str, list[dict[str, Any]]] = {s["id"]: [] for s in STRATEGIES}
    actual_end_ymd = 0
    actual_start_ymd = 99999999

    scanned_stocks = 0
    for stock in stocks:
        if stock.get("isSpac") or stock.get("isHalted") or stock.get("isPreferred"):
            continue
        candles = candles_by_code.get(stock["code"])
        if not candles or len(candles) < 60:
            continue

        # Find end_idx (latest trading day <= end_ymd)
        end_idx = -1
        for i in range(len(candles) - 1, -1, -1):
            if candles[i][0] <= end_ymd:
                end_idx = i
                break
        if end_idx < 45:
            continue

        end_date_val = candles[end_idx][0]
        if end_date_val < start_ymd:
            continue
        if end_date_val > actual_end_ymd:
            actual_end_ymd = end_date_val

        # Entry indices: trading days in [start_ymd, end_date_val) (need >=1 forward bar)
        entry_indices = [
            i for i in range(40, end_idx) if start_ymd <= candles[i][0] < end_date_val
        ]
        if not entry_indices:
            continue
        if candles[entry_indices[0]][0] < actual_start_ymd:
            actual_start_ymd = candles[entry_indices[0]][0]

        scanned_stocks += 1
        closes = [r[4] for r in candles]
        highs = [r[2] for r in candles]
        lows = [r[3] for r in candles]
        vols = [r[5] for r in candles]
        rsis = calc_rsi_series(closes, 14)

        captured: set[str] = set()
        for idx in entry_indices:
            if len(captured) == len(STRATEGIES):
                break
            res = evaluate_day_signals(stock, candles, idx, closes, highs, lows, vols, rsis)
            if not res:
                continue
            matched, snap = res
            new_hits = matched - captured
            if not new_hits:
                continue
            trade = simulate_trade(stock, candles, idx, end_idx, snap)
            for sid in new_hits:
                trades_by_strat[sid].append(trade)
                captured.add(sid)

    # Sort each strategy's trades by holdRetPct desc
    for sid in trades_by_strat:
        trades_by_strat[sid].sort(key=lambda t: t["holdRetPct"], reverse=True)

    summaries = [summarize_strategy(s, trades_by_strat[s["id"]]) for s in STRATEGIES]

    # Overall aggregate across all BUY strategies (deduped by (code, entryDate) or simple strategy avg)
    buy_summaries = [s for s in summaries if s["group"] != "sell" and s["count"] > 0]
    chart_summaries = [s for s in summaries if s["group"] == "chart" and s["count"] > 0]
    guru_summaries = [s for s in summaries if s["group"] == "guru" and s["count"] > 0]

    def group_avg(items: list[dict[str, Any]], mode: str) -> dict[str, Any]:
        if not items:
            return {"avgRetPct": 0.0, "winRate": 0.0, "totalSignals": 0}
        return {
            "avgRetPct": round(sum(x[mode]["avgRetPct"] for x in items) / len(items), 2),
            "winRate": round(sum(x[mode]["winRate"] for x in items) / len(items), 1),
            "totalSignals": sum(x["count"] for x in items),
        }

    now_kst = dt.datetime.now(KST)
    payload = {
        "meta": {
            "generatedAt": now_kst.isoformat(timespec="seconds"),
            "generatedLabel": now_kst.strftime("%Y-%m-%d %H:%M KST"),
            "startDate": format_ymd(actual_start_ymd if actual_start_ymd < 99999999 else start_ymd),
            "endDate": format_ymd(actual_end_ymd if actual_end_ymd > 0 else end_ymd),
            "startYmd": start_ymd,
            "endYmd": actual_end_ymd if actual_end_ymd > 0 else end_ymd,
            "scannedStocks": scanned_stocks,
            "elapsedSec": round(time.time() - t0, 2),
            "groupSummary": {
                "allBuyHold": group_avg(buy_summaries, "hold"),
                "allBuyPlan": group_avg(buy_summaries, "plan"),
                "chartHold": group_avg(chart_summaries, "hold"),
                "chartPlan": group_avg(chart_summaries, "plan"),
                "guruHold": group_avg(guru_summaries, "hold"),
                "guruPlan": group_avg(guru_summaries, "plan"),
            },
        },
        "strategies": summaries,
        "trades": trades_by_strat,
    }

    out_path = data_dir / "backtest.json"
    with out_path.open("w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    print(
        f"Backtest done in {time.time() - t0:.2f}s "
        f"({payload['meta']['startDate']} ~ {payload['meta']['endDate']}, "
        f"{scanned_stocks} stocks scanned):"
    )
    for s in summaries:
        h = s["hold"]
        p = s["plan"]
        if s["count"] == 0:
            print(f"  - {s['id']:15s}: 0 trades")
        else:
            print(
                f"  - {s['id']:15s} ({s['count']:4d}건) | "
                f"보유: 승률 {h['winRate']:5.1f}%, 평균 {h['avgRetPct']:+6.2f}%, 중앙 {h['medianRetPct']:+6.2f}% | "
                f"플랜: 승률 {p['winRate']:5.1f}%, 평균 {p['avgRetPct']:+6.2f}% "
                f"(익절 {p['target1Hits']}, 손절 {p['stoppedHits']})"
            )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Backtest KRX pullback & guru strategies over a date window."
    )
    parser.add_argument(
        "--data-dir",
        default=str(Path(__file__).resolve().parent.parent / "data"),
        help="Path to data directory containing stocks.json and charts/",
    )
    parser.add_argument(
        "--start",
        type=int,
        default=20261101,
        help="Start date YYYYMMDD (default: 20261101)",
    )
    parser.add_argument(
        "--end",
        type=int,
        default=0,
        help="End evaluation date YYYYMMDD (0 = latest completed trading day)",
    )
    args = parser.parse_args()
    run_backtest(Path(args.data_dir), args.start, args.end)


if __name__ == "__main__":
    main()
