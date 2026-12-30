#!/usr/bin/env python3
"""
Daily Top 20 KRX Stock Picker (KOSPI 10 + KOSDAQ 10) & Gemini AI Summarizer

Runs after `scan_krx.py` (every weekday after KRX market close via GitHub Actions
or locally). Selects the top 10 KOSPI and top 10 KOSDAQ stocks using a composite
score across:
  - Pullback & support quality
  - Legendary investor criteria (Graham, Lynch, Buffett, O'Neil)
  - Ported technical strategies (VCP, Shrink Pullback, Bottom Volume, Bollinger Squeeze)
  - Foreign & institutional net-buy flow & streaks
  - Risk/Reward action plan quality

If `GEMINI_API_KEY` is configured in the environment (e.g. GitHub Actions Secret),
calls Google Gemini REST API (`gemini-2.5-flash` by default) to generate a concise
structured Korean investment summary for each of the 20 stocks. Otherwise produces
a deterministic quantitative + news summary with identical JSON schema.

Zero third-party dependencies (Python 3.9+ standard library only).
"""

from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import json
import os
import re
import time
import urllib.request
from pathlib import Path
from typing import Any

# Reuse news fetcher from scan_krx.py
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import scan_krx as scanner  # noqa: E402

KST = dt.timezone(dt.timedelta(hours=9))
DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"

TAG_LABELS = {
    "bottom_support": "바닥 지지 근접",
    "early_rebound": "초기 반등",
    "pullback_shelf": "지지대 눌림",
    "oversold_rsi": "RSI 과매도",
    "vcp_breakout": "VCP 변동성축소",
    "shrink_pullback": "거래량감소 눌림목",
    "bottom_volume": "바닥 거래량급증",
    "bollinger_squeeze": "볼린저 스퀴즈",
}

GURU_LABELS = {
    "graham": "벤저민 그레이엄",
    "lynch": "피터 린치",
    "buffett": "워렌 버핏",
    "oneil": "오닐·와인스타인",
}


def compute_pick_score(s: dict[str, Any]) -> tuple[int, list[str]]:
    """Compute composite daily recommendation score (0~100+) and human reasons."""
    reasons: list[str] = []
    pts = 0.0

    # 1. Base pullback & support score (max 42)
    pts += (s.get("score") or 0) * 0.42

    # 2. Legendary investor criteria (max 21)
    gurus = s.get("guruTags") or []
    pts += min(21.0, len(gurus) * 7.0)
    if gurus:
        reasons.append("거장(" + "·".join(GURU_LABELS.get(g, g) for g in gurus[:2]) + ")")

    # 3. Ported technical strategies (max 16)
    tags = set(s.get("tags") or [])
    strat_pts = 0.0
    if "bottom_volume" in tags:
        strat_pts += 9.0
        reasons.append("바닥 거래량급증")
    if "vcp_breakout" in tags:
        strat_pts += 8.0
        reasons.append("VCP 수축")
    if "shrink_pullback" in tags:
        strat_pts += 8.0
        reasons.append("거래량감소 눌림목")
    if "bollinger_squeeze" in tags:
        strat_pts += 6.0
        reasons.append("볼린저 스퀴즈")
    if not strat_pts and "bottom_support" in tags:
        strat_pts += 4.0
        reasons.append("바닥 지지 근접")
    pts += min(16.0, strat_pts)

    # 4. Foreign / Institutional flow momentum (max 18)
    fl = s.get("flow") or {}
    flow_pts = 0.0
    d_str = fl.get("dualStreak") or 0
    f_str = fl.get("fStreak") or 0
    i_str = fl.get("iStreak") or 0
    f_amt = fl.get("fAmt5d") or 0.0
    i_amt = fl.get("iAmt5d") or 0.0

    if d_str >= 3:
        flow_pts += 14.0
        reasons.append(f"외인·기관 {d_str}일 쌍끌이")
    elif d_str >= 2:
        flow_pts += 8.0
        reasons.append(f"외인·기관 {d_str}일 동반매수")
    else:
        if f_str >= 3:
            flow_pts += 7.0
            reasons.append(f"외인 {f_str}일 연속순매수")
        if i_str >= 3:
            flow_pts += 7.0
            reasons.append(f"기관 {i_str}일 연속순매수")
    if (f_amt + i_amt) >= 20.0:
        flow_pts += 4.0
    elif (f_amt + i_amt) < -30.0:
        flow_pts -= 5.0
    pts += max(-5.0, min(18.0, flow_pts))

    # 5. Action plan & R:R quality (max 11)
    act = s.get("action") or {}
    sig = act.get("signal")
    rr = act.get("rrRatio") or 0.0
    if sig == "strong_buy":
        pts += 8.0
        reasons.append(f"적극 매수권(손익비 1:{rr:.1f})")
    elif sig == "buy_zone":
        pts += 5.0
        reasons.append(f"분할 매수 관심(손익비 1:{rr:.1f})")
    if rr >= 2.0:
        pts += 3.0

    return int(round(max(0.0, min(100.0, pts)))), reasons[:4]


def select_top_by_market(
    stocks: list[dict[str, Any]], market: str, top_n: int = 10
) -> list[dict[str, Any]]:
    min_mcap = 1500.0 if market == "KOSPI" else 500.0
    min_tv = 20.0 if market == "KOSPI" else 15.0

    cands: list[tuple[int, float, dict[str, Any], list[str]]] = []
    for s in stocks:
        if s.get("market") != market:
            continue
        if s.get("isSpac") or s.get("isHalted") or s.get("isPreferred"):
            continue
        act = s.get("action") or {}
        if act.get("signal") in ("take_profit", "caution"):
            continue
        if (s.get("marketCapEok") or 0) < min_mcap:
            continue
        if (s.get("avgTv20Eok") or 0) < min_tv:
            continue
        p_score, reasons = compute_pick_score(s)
        cands.append((p_score, s.get("avgTv20Eok") or 0.0, s, reasons))

    cands.sort(key=lambda x: (x[0], x[1]), reverse=True)
    picked: list[dict[str, Any]] = []
    for rank, (p_score, _, s, reasons) in enumerate(cands[:top_n], 1):
        picked.append(
            {
                "rank": rank,
                "pickScore": p_score,
                "reasons": reasons,
                "stock": s,
            }
        )
    return picked


def build_quant_fallback_summary(
    item: dict[str, Any], news: list[dict[str, str]]
) -> dict[str, Any]:
    """Deterministic structured Korean summary used when GEMINI_API_KEY is unset."""
    s = item["stock"]
    act = s.get("action") or {}
    f = s.get("fund") or {}
    fl = s.get("flow") or {}
    tags = [TAG_LABELS[t] for t in (s.get("tags") or []) if t in TAG_LABELS]
    gurus = [GURU_LABELS[g] for g in (s.get("guruTags") or []) if g in GURU_LABELS]

    sig = act.get("signal")
    if sig == "strong_buy":
        verdict = "적극 매수 검토"
    elif sig == "buy_zone":
        verdict = "분할 매수 관심"
    else:
        verdict = "조건부 눌림 대기"

    headline = (
        f"52주 고점 대비 {s['drawdownPct']}% 조정, "
        + (" · ".join(item["reasons"][:2]) if item["reasons"] else "하단 지지선 테스트 구간")
    )

    overview_parts = [
        f"{s['name']}({s['code']}, {s['market']})은 현재가 {s['close']:,}원으로 52주 최고가({s['high52w']:,}원) 대비 {s['drawdownPct']}% 하락, 52주 최저가({s['low52w']:,}원) 대비 +{s['fromLowPct']}% 구간에 위치합니다."
    ]
    if tags:
        overview_parts.append(f"기술적으로는 {', '.join(tags[:3])} 패턴이 동시 포착되었습니다.")
    if gurus:
        overview_parts.append(f"펀더멘털·수급 관점에서 {', '.join(gurus)} 기준을 충족합니다.")
    if fl:
        overview_parts.append(
            f"최근 5거래일 수급은 외국인 {fl.get('fAmt5d', 0):+.1f}억({fl.get('fStreak', 0):+d}일 연속), 기관 {fl.get('iAmt5d', 0):+.1f}억({fl.get('iStreak', 0):+d}일 연속) 흐름입니다."
        )

    bull: list[str] = []
    if tags:
        bull.append(f"차트 패턴: {', '.join(tags[:3])} 신호 (눌림목 점수 {s['score']}점)")
    if gurus or (f.get("roe") and f["roe"] >= 10):
        val_txt = " · ".join(
            p
            for p in [
                f"PER {f['per']}배" if f.get("per") else None,
                f"PBR {f['pbr']}배" if f.get("pbr") else None,
                f"ROE {f['roe']}%" if f.get("roe") is not None else None,
            ]
            if p
        )
        bull.append(f"재무·거장 평가: {', '.join(gurus) if gurus else '우량 지표'} ({val_txt or '재무 참고'})")
    if fl and ((fl.get("fAmt5d") or 0) + (fl.get("iAmt5d") or 0) > 0 or fl.get("fStreak", 0) >= 2 or fl.get("iStreak", 0) >= 2):
        bull.append(
            f"수급 개선: 5일 외인 {fl.get('fAmt5d', 0):+.1f}억 · 기관 {fl.get('iAmt5d', 0):+.1f}억 (20일 거래대금 {s['avgTv20Eok']}억)"
        )
    if len(bull) < 3:
        bull.append(
            f"손익비 구조: 1차 익절가({act.get('target1', 0):,}원) 대비 손익비 1:{act.get('rrRatio', 0):.2f} (1차 지지대 {s['supLow']:,}~{s['supHigh']:,}원)"
        )

    risks: list[str] = []
    if f.get("debt") is not None and f["debt"] >= 120:
        risks.append(f"부채비율 {f['debt']}%로 재무 레버리지 부담 점검 필요")
    if f.get("roe") is not None and f["roe"] < 0:
        risks.append(f"최근 연간 ROE {f['roe']}% 적자 구간 — 실적 턴어라운드 및 유상증자/CB 공시 확인 필수")
    if fl and ((fl.get("fAmt5d") or 0) + (fl.get("iAmt5d") or 0) < 0):
        risks.append(
            f"최근 5일 외인·기관 합산 순매도({(fl.get('fAmt5d') or 0) + (fl.get('iAmt5d') or 0):+.1f}억) — 단기 수급 이탈 여부 경계"
        )
    if len(risks) < 2:
        risks.append(
            f"바닥권 단기 흔들기(-10~15%) 가능성 존재 — 일괄 매수 대신 분할 매수 및 종가 기준 손절선 관리 권장"
        )

    buy_low = act.get("buyLow", s["supLow"])
    buy_high = act.get("buyHigh", s["supHigh"])
    close_sl15 = int(round(s["close"] * 0.85))
    strategy = (
        f"1차 지지·매수 구간({buy_low:,}~{buy_high:,}원) 부근에서 2회 분할 접근 권장. "
        f"단기 휩쏘 방지를 위해 종가 기준 -15%({close_sl15:,}원) 또는 기계적 손절선({act.get('stopLoss', 0):,}원) 이탈 시 리스크 관리, "
        f"1차 목표가 {act.get('target1', 0):,}원(+{act.get('upsideT1Pct', 0)}%) 도달 시 50% 분할 익절 후 잔여 물량은 2차 목표 {act.get('target2', 0):,}원까지 트레일링 대응."
    )

    if news:
        top_titles = " / ".join(a["title"] for a in news[:2])
        news_digest = f"최근 주요 기사: {top_titles}"
    else:
        news_digest = "최근 수집된 주요 기사가 없습니다. 네이버 증권 및 DART 공시를 직접 확인하세요."

    return {
        "source": "quant_fallback",
        "model": "quantitative-rule-engine",
        "verdict": verdict,
        "headline": headline,
        "overview": " ".join(overview_parts),
        "bullPoints": bull[:3],
        "riskPoints": risks[:2],
        "strategy": strategy,
        "newsDigest": news_digest,
    }


def call_gemini_summary(
    item: dict[str, Any], news: list[dict[str, str]], api_key: str, model: str
) -> dict[str, Any] | None:
    """Call Google Gemini REST API to generate structured Korean stock summary."""
    s = item["stock"]
    act = s.get("action") or {}
    f = s.get("fund") or {}
    fl = s.get("flow") or {}
    tags = [TAG_LABELS[t] for t in (s.get("tags") or []) if t in TAG_LABELS]
    gurus = [GURU_LABELS[g] for g in (s.get("guruTags") or []) if g in GURU_LABELS]

    news_lines = "\n".join(
        f"- [{a.get('date', '')}] {a.get('title', '')} ({a.get('office', '')}): {a.get('summary', '')}"
        for a in news[:5]
    ) or "- 최근 뉴스 없음"

    prompt = f"""당신은 한국 주식시장(KOSPI/KOSDAQ) 전문 퀀트·펀더멘털 애널리스트입니다.
아래 실제 장 마감 데이터를 근거로 투자자가 30초 안에 핵심을 파악할 수 있도록 객관적이고 간결한 한국어 요약을 작성하세요. (과장 금지, 제공된 수치만 인용)

[종목 정보]
- 종목명: {s['name']} ({s['code']}, {s['market']}) / 추천 순위: {s['market']} {item['rank']}위 (종합 {item['pickScore']}점)
- 현재가: {s['close']:,}원 (등락 {s['changePct']:+}%) / 시가총액: {s['marketCapEok']}억 / 20일 평균 거래대금: {s['avgTv20Eok']}억
- 52주 고점: {s['high52w']:,}원 ({s['drawdownPct']}%) / 52주 저점: {s['low52w']:,}원 (+{s['fromLowPct']}%)
- 이동평균 이격: MA20 {s.get('distMa20Pct')}% / MA60 {s.get('distMa60Pct')}% / RSI(14): {s.get('rsi14')}
- 포착된 전략 패턴: {', '.join(tags) or '없음'}
- 충족한 거장 전략: {', '.join(gurus) or '없음'}
- 재무 지표: PER {f.get('per')} / PBR {f.get('pbr')} / ROE {f.get('roe')}% / 영업이익률 {f.get('opm')}% / 부채비율 {f.get('debt')}% / PEG {f.get('peg')} / 그레이엄 적정가 {f.get('grahamNum')}원
- 최근 수급: 외인 {fl.get('fStreak', 0)}일 연속(5일 {fl.get('fAmt5d')}억, 20일 {fl.get('fAmt20d')}억) / 기관 {fl.get('iStreak', 0)}일 연속(5일 {fl.get('iAmt5d')}억, 20일 {fl.get('iAmt20d')}억) / 쌍끌이 {fl.get('dualStreak', 0)}일
- 자동 타점: 분할매수 {act.get('buyLow'):,}~{act.get('buyHigh'):,}원 / 손절 {act.get('stopLoss'):,}원 / 1차익절 {act.get('target1'):,}원 / 2차목표 {act.get('target2'):,}원 / 손익비 1:{act.get('rrRatio')}

[최신 뉴스]
{news_lines}

반드시 아래 JSON 스키마만 반환하세요:
{{
  "verdict": "적극 매수 검토" | "분할 매수 관심" | "조건부 눌림 대기",
  "headline": "핵심 한 줄 요약 (45자 이내)",
  "overview": "차트·재무·수급·뉴스를 종합한 3문장 핵심 진단",
  "bullPoints": ["핵심 긍정 포인트 1", "핵심 긍정 포인트 2", "핵심 긍정 포인트 3"],
  "riskPoints": ["주의해야 할 리스크 1", "주의해야 할 리스크 2"],
  "strategy": "분할 매수 구간, 손절 기준, 1·2차 익절 전략 2문장",
  "newsDigest": "최신 뉴스 핵심 요약 1~2문장"
}}"""

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent?key={api_key}"
    )
    body = json.dumps(
        {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": 0.25,
                "maxOutputTokens": 900,
                "responseMimeType": "application/json",
            },
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=25.0) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
        text = raw["candidates"][0]["content"]["parts"][0]["text"].strip()
        # Strip accidental markdown code fences if any
        text = re.sub(r"^```json\s*|\s*```$", "", text).strip()
        parsed = json.loads(text)
        if not isinstance(parsed, dict) or not parsed.get("headline"):
            return None
        return {
            "source": "gemini",
            "model": model,
            "verdict": str(parsed.get("verdict") or "분할 매수 관심"),
            "headline": str(parsed.get("headline") or ""),
            "overview": str(parsed.get("overview") or ""),
            "bullPoints": [str(x) for x in (parsed.get("bullPoints") or [])[:3]],
            "riskPoints": [str(x) for x in (parsed.get("riskPoints") or [])[:2]],
            "strategy": str(parsed.get("strategy") or ""),
            "newsDigest": str(parsed.get("newsDigest") or ""),
        }
    except Exception as exc:  # noqa: BLE001
        print(f"      [warn] Gemini failed for {s['code']}: {exc}")
        return None


def run_daily_picks(data_dir: Path, top_n: int, model: str) -> None:
    t0 = time.time()
    meta = json.loads((data_dir / "meta.json").read_text(encoding="utf-8"))
    stocks = json.loads((data_dir / "stocks.json").read_text(encoding="utf-8"))
    news_path = data_dir / "news.json"
    news_map: dict[str, list[dict[str, str]]] = (
        json.loads(news_path.read_text(encoding="utf-8")) if news_path.exists() else {}
    )

    kospi_picks = select_top_by_market(stocks, "KOSPI", top_n=top_n)
    kosdaq_picks = select_top_by_market(stocks, "KOSDAQ", top_n=top_n)
    all_picks = kospi_picks + kosdaq_picks

    # Ensure every picked stock has latest Naver news fetched
    missing_news_codes = [p["stock"]["code"] for p in all_picks if p["stock"]["code"] not in news_map]
    if missing_news_codes:
        print(f"[daily] Fetching Naver news for {len(missing_news_codes)} picked stocks...")
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
            fut_map = {ex.submit(scanner.fetch_stock_news, c, 5): c for c in missing_news_codes}
            for fut in concurrent.futures.as_completed(fut_map):
                code = fut_map[fut]
                arts = fut.result()
                if arts:
                    news_map[code] = arts

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    gemini_used = 0

    def summarize_one(item: dict[str, Any]) -> dict[str, Any]:
        code = item["stock"]["code"]
        arts = news_map.get(code, [])
        ai = None
        if api_key:
            ai = call_gemini_summary(item, arts, api_key, model)
        if ai is None:
            ai = build_quant_fallback_summary(item, arts)
        return {
            "rank": item["rank"],
            "market": item["stock"]["market"],
            "code": code,
            "name": item["stock"]["name"],
            "pickScore": item["pickScore"],
            "reasons": item["reasons"],
            "close": item["stock"]["close"],
            "changePct": item["stock"]["changePct"],
            "drawdownPct": item["stock"]["drawdownPct"],
            "fromLowPct": item["stock"]["fromLowPct"],
            "marketCapEok": item["stock"]["marketCapEok"],
            "avgTv20Eok": item["stock"]["avgTv20Eok"],
            "rsi14": item["stock"].get("rsi14"),
            "tags": item["stock"].get("tags") or [],
            "guruTags": item["stock"].get("guruTags") or [],
            "action": item["stock"].get("action"),
            "fund": item["stock"].get("fund"),
            "flow": item["stock"].get("flow"),
            "news": arts[:5],
            "ai": ai,
        }

    print(
        f"[daily] Generating summaries for {len(all_picks)} picks "
        f"(mode={'Gemini ' + model if api_key else 'quant_fallback'})..."
    )
    with concurrent.futures.ThreadPoolExecutor(max_workers=5 if api_key else 8) as ex:
        kospi_out = list(ex.map(summarize_one, kospi_picks))
        kosdaq_out = list(ex.map(summarize_one, kosdaq_picks))

    gemini_used = sum(
        1 for p in (kospi_out + kosdaq_out) if p["ai"].get("source") == "gemini"
    )
    now_kst = dt.datetime.now(KST)
    payload = {
        "meta": {
            "generatedAt": now_kst.isoformat(timespec="seconds"),
            "generatedLabel": now_kst.strftime("%Y-%m-%d %H:%M KST"),
            "marketDateLabel": meta.get("updatedLabel", ""),
            "kospiCount": len(kospi_out),
            "kosdaqCount": len(kosdaq_out),
            "geminiCount": gemini_used,
            "geminiModel": model if gemini_used > 0 else None,
            "elapsedSec": round(time.time() - t0, 1),
        },
        "kospi": kospi_out,
        "kosdaq": kosdaq_out,
    }

    out_path = data_dir / "daily_picks.json"
    with out_path.open("w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    print(
        f"[daily] Wrote {len(kospi_out)} KOSPI + {len(kosdaq_out)} KOSDAQ picks "
        f"(gemini={gemini_used}/20) in {time.time() - t0:.1f}s"
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate daily KOSPI 10 + KOSDAQ 10 recommended stocks with Gemini summaries."
    )
    parser.add_argument(
        "--data-dir",
        default=str(Path(__file__).resolve().parent.parent / "data"),
        help="Path to data directory",
    )
    parser.add_argument(
        "--top-n",
        type=int,
        default=10,
        help="Number of picks per market (default: 10)",
    )
    parser.add_argument(
        "--model",
        default=os.environ.get("GEMINI_MODEL", DEFAULT_GEMINI_MODEL),
        help=f"Gemini model name (default: {DEFAULT_GEMINI_MODEL})",
    )
    args = parser.parse_args()
    run_daily_picks(Path(args.data_dir), top_n=args.top_n, model=args.model)


if __name__ == "__main__":
    main()
