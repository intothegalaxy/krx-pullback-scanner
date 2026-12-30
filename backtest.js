(() => {
  "use strict";

  const PAGE_SIZE = 50;
  const SHARD_COUNT = 32;

  const GROUP_META = {
    chart: { label: "차트 눌림목", cls: "bt-grp-chart" },
    guru: { label: "거장·매매타점", cls: "bt-grp-guru" },
    sell: { label: "매도 시그널 검증", cls: "bt-grp-sell" },
  };

  const STRATEGIES = [
    {
      id: "recommended",
      group: "chart",
      name: "추천 눌림목",
      desc: "고점대비 -35%↓ · 저점대비 +60%↓ · 거래대금 10억↑ · 시총 500억↑",
    },
    {
      id: "bottom_support",
      group: "chart",
      name: "바닥 지지 근접",
      desc: "고점대비 -40%↓ · 저점대비 +25% 이내 · 거래대금 5억↑ · 시총 300억↑",
    },
    {
      id: "early_rebound",
      group: "chart",
      name: "초기 반등 (에이비엘형)",
      desc: "고점대비 -45%↓ · 저점대비 +12~65% · 20일선 부근 회복",
    },
    {
      id: "pullback_shelf",
      group: "chart",
      name: "지지대 눌림 (스피어형)",
      desc: "고점대비 -35%↓ · 52주 하위 42% · 지지대 ±22% 이내 · 거래대금 10억↑",
    },
    {
      id: "oversold_rsi",
      group: "chart",
      name: "RSI 단기 과매도",
      desc: "RSI(14) ≤ 36 · 고점대비 -30%↓ · 거래대금 5억↑ · 시총 300억↑",
    },
    {
      id: "graham",
      group: "guru",
      name: "벤저민 그레이엄 (안전마진)",
      desc: "그레이엄 넘버 안전마진 20%↑ · 당시가 PER≤15 · PBR≤1.6 · 저부채",
    },
    {
      id: "lynch",
      group: "guru",
      name: "피터 린치 (PEG≤1)",
      desc: "당시가 기준 PEG≤1.0 · EPS 성장률 12%↑ · 저부채",
    },
    {
      id: "buffett",
      group: "guru",
      name: "워렌 버핏 (ROE·해자)",
      desc: "ROE 13%↑ · 영업이익률 10%↑ · 부채≤100% · 눌림(-20%↓) 또는 PER≤20",
    },
    {
      id: "oneil",
      group: "guru",
      name: "오닐·와인스타인 (추세·거래량)",
      desc: "고점대비 -30%↓ · 바닥 5일↑ 안정화 · 20일선 회복 · 거래량 1.2배↑ 유입",
    },
    {
      id: "strong_buy",
      group: "guru",
      name: "적극 매수권 (손익비↑)",
      desc: "분할 매수구간 이내 · 손익비 1.8↑ · 거장 충족 또는 점수 75↑",
    },
    {
      id: "take_profit",
      group: "sell",
      name: "1차 익절·과열 체크 (매도 검증)",
      desc: "RSI≥72 또는 52주 상위 82%↑ 과열 시점 — 이후 하락 시 매도 적중",
    },
  ];

  const state = {
    defaultRaw: null,
    raw: null,
    cachedStocks: null,
    cachedCandles: null,
    isRunning: false,
    mode: "hold", // "hold" | "plan"
    market: "ALL", // "ALL" | "KOSPI" | "KOSDAQ"
    selectedId: "recommended",
    tradeSearch: "",
    tradeStatus: "ALL",
    tradeSort: "ret_desc",
    page: 1,
    computedSummaries: [],
    currentTrades: [],
  };

  const $ = (id) => document.getElementById(id);

  const fmtNum = (n) =>
    n == null || Number.isNaN(n) ? "-" : Math.round(n).toLocaleString("ko-KR");
  const fmtPct = (n, showPlus = true) => {
    if (n == null || Number.isNaN(n)) return "-";
    const sign = showPlus && n > 0 ? "+" : "";
    return `${sign}${Number(n).toFixed(2)}%`;
  };
  const fmtMan = (man) => {
    if (man == null || Number.isNaN(man)) return "-";
    const sign = man > 0 ? "+" : "";
    if (Math.abs(man) >= 10000) {
      return `${sign}${(man / 10000).toFixed(2)}억원`;
    }
    return `${sign}${Math.round(man).toLocaleString("ko-KR")}만원`;
  };

  function escapeHtml(str) {
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function formatYmd(ymdInt) {
    const s = String(ymdInt);
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  }

  function dateStrToYmd(str) {
    return Number(String(str || "").replaceAll("-", ""));
  }

  function shiftDateStr(baseDateStr, monthsDelta) {
    const [y, m, d] = baseDateStr.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + monthsDelta, d));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(dt.getUTCDate()).padStart(2, "0");
    return `${yy}-${mm}-${dd}`;
  }

  function median(arr) {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  // =========================================================================
  // Client-Side Point-in-Time Backtest Engine (mirrors scripts/backtest_krx.py)
  // =========================================================================

  function calcRsiSeries(candles, period = 14) {
    const n = candles.length;
    const out = new Array(n).fill(null);
    if (n < period + 1) return out;
    let gains = 0;
    let losses = 0;
    for (let i = 1; i <= period; i++) {
      const diff = candles[i][4] - candles[i - 1][4];
      if (diff >= 0) gains += diff;
      else losses -= diff;
    }
    let avgGain = gains / period;
    let avgLoss = losses / period;
    out[period] =
      avgLoss === 0 ? 100.0 : Math.round((100 - 100 / (1 + avgGain / avgLoss)) * 10) / 10;
    for (let i = period + 1; i < n; i++) {
      const diff = candles[i][4] - candles[i - 1][4];
      const gain = diff > 0 ? diff : 0;
      const loss = diff < 0 ? -diff : 0;
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
      out[i] =
        avgLoss === 0 ? 100.0 : Math.round((100 - 100 / (1 + avgGain / avgLoss)) * 10) / 10;
    }
    return out;
  }

  function detectSupportZonePit(candles, endIdx, low52w, high52w, close) {
    const priceRange = Math.max(1, high52w - low52w);
    const lowerCutoff = Math.min(low52w + priceRange * 0.45, close * 1.05);

    const startI = Math.max(3, endIdx - 179);
    const pivots = [];
    for (let i = startI; i < endIdx - 2; i++) {
      const curLow = candles[i][3];
      if (curLow > lowerCutoff) continue;
      let isMin = true;
      for (let j = i - 3; j <= i + 3; j++) {
        if (candles[j][3] < curLow) {
          isMin = false;
          break;
        }
      }
      if (isMin) pivots.push(curLow);
    }

    if (pivots.length >= 2) {
      pivots.sort((a, b) => a - b);
      let bestCluster = [];
      for (let i = 0; i < pivots.length; i++) {
        const p = pivots[i];
        const denom = Math.max(1, p);
        const cluster = [];
        for (let j = 0; j < pivots.length; j++) {
          if (Math.abs(pivots[j] - p) / denom <= 0.07) cluster.push(pivots[j]);
        }
        if (cluster.length > bestCluster.length) bestCluster = cluster;
      }
      if (bestCluster.length >= 2) {
        const supLow = Math.max(low52w, Math.round(bestCluster[0]));
        let supHigh = Math.min(
          Math.round(close * 1.05),
          Math.max(
            Math.round(bestCluster[bestCluster.length - 1] * 1.03),
            Math.floor(supLow * 1.05)
          )
        );
        if (supHigh <= supLow) supHigh = Math.round(supLow * 1.05);
        return [supLow, supHigh];
      }
    }

    const numBuckets = 16;
    const buckets = new Float64Array(numBuckets);
    const bandSpan = Math.max(1.0, lowerCutoff - low52w);
    const bucketSize = Math.max(1.0, bandSpan / numBuckets);
    const sIdx = Math.max(0, endIdx - 179);
    let anyBucket = false;
    for (let k = sIdx; k <= endIdx; k++) {
      const cp = candles[k][4];
      const vol = candles[k][5];
      if (cp >= low52w && cp <= lowerCutoff && vol > 0) {
        let b = Math.floor((cp - low52w) / bucketSize);
        if (b >= numBuckets) b = numBuckets - 1;
        buckets[b] += vol * cp;
        anyBucket = true;
      }
    }

    if (anyBucket) {
      let topB = 0;
      for (let b = 1; b < numBuckets; b++) {
        if (buckets[b] > buckets[topB]) topB = b;
      }
      const shelf = Math.round(low52w + (topB + 0.5) * bucketSize);
      if (shelf > low52w * 1.03) {
        const supLow = Math.max(low52w, Math.round(shelf * 0.94));
        let supHigh = Math.min(Math.round(close * 1.05), Math.round(shelf * 1.04));
        if (supHigh <= supLow) supHigh = Math.round(supLow * 1.06);
        return [supLow, supHigh];
      }
    }

    return [low52w, Math.round(low52w * 1.08)];
  }

  function evaluateDaySignals(stock, candles, idx, rsis) {
    if (idx < 40) return null;
    const close = candles[idx][4];
    if (close <= 0) return null;

    const wStart = Math.max(0, idx - 249);
    let high52w = 0;
    let low52w = Infinity;
    let lowIdx = wStart;
    for (let k = wStart; k <= idx; k++) {
      const h = candles[k][2];
      const l = candles[k][3];
      if (h > high52w) high52w = h;
      if (l <= low52w) {
        low52w = l;
        lowIdx = k;
      }
    }
    if (high52w <= 0 || low52w <= 0 || !Number.isFinite(low52w)) return null;

    const daysSinceLow = idx - lowIdx;
    const drawdownPct = ((close - high52w) / high52w) * 100.0;
    const fromLowPct = ((close - low52w) / low52w) * 100.0;
    const priceRange = high52w - low52w;
    const posPct = priceRange > 0 ? ((close - low52w) / priceRange) * 100.0 : 50.0;

    let sum20 = 0;
    let tv20Sum = 0;
    let vol20Sum = 0;
    for (let k = idx - 19; k <= idx; k++) {
      const c = candles[k][4];
      const v = candles[k][5];
      sum20 += c;
      tv20Sum += c * v;
      vol20Sum += v;
    }
    const ma20 = sum20 / 20.0;
    let ma120 = null;
    if (idx >= 119) {
      let sum120 = 0;
      for (let k = idx - 119; k <= idx; k++) sum120 += candles[k][4];
      ma120 = sum120 / 120.0;
    }

    const distMa20 = ((close - ma20) / ma20) * 100.0;
    const rsi14 = rsis[idx];
    const avgTv20Eok = tv20Sum / 20.0 / 1e8;
    const avgVol20 = vol20Sum / 20.0;
    const volRatio = avgVol20 > 0 ? candles[idx][5] / avgVol20 : 0.0;
    const mcapT = stock.marketCapEok * (close / Math.max(1, stock.close));

    const [supLow, supHigh] = detectSupportZonePit(candles, idx, low52w, high52w, close);
    const supMid = (supLow + supHigh) / 2.0;
    const distSupPct = ((close - supMid) / Math.max(1.0, supMid)) * 100.0;

    let score = 0;
    const ddAbs = Math.abs(Math.min(0, drawdownPct));
    if (ddAbs >= 40 && ddAbs <= 82) score += 34;
    else if (ddAbs >= 25 && ddAbs < 40) score += 18 + (ddAbs - 25);
    else if (ddAbs > 82) score += Math.max(15, 34 - (ddAbs - 82) * 1.2);
    else score += ddAbs * 0.5;

    if (fromLowPct >= 0 && fromLowPct <= 25) score += 28;
    else if (fromLowPct > 25 && fromLowPct <= 55) score += 24 - (fromLowPct - 25) * 0.35;
    else if (fromLowPct <= 100) score += Math.max(4, 14 - (fromLowPct - 55) * 0.22);

    if (Math.abs(distSupPct) <= 10) score += 10;
    else if (Math.abs(distSupPct) <= 20) score += 5;

    if (avgTv20Eok >= 100) score += 14;
    else if (avgTv20Eok >= 30) score += 11;
    else if (avgTv20Eok >= 10) score += 7;
    else if (avgTv20Eok >= 3) score += 3;

    if (daysSinceLow >= 5 && fromLowPct >= 3) score += 7;
    if (distMa20 >= -6 && distMa20 <= 12) score += 7;
    else if (rsi14 != null && rsi14 >= 25 && rsi14 <= 45) score += 4;

    const finalScore = Math.round(Math.max(0, Math.min(100, score)));

    const f = stock.fund || {};
    const eps = f.eps;
    const bps = f.bps;
    const roe = f.roe;
    const roeAvg = f.roeAvg;
    const opm = f.opm;
    const debtRatio = f.debt;
    const divYield = f.divYield || 0;
    const epsGrowth = f.epsGrowth;

    const perT = eps != null && eps > 0 ? close / eps : null;
    const pbrT = bps != null && bps > 0 ? close / bps : null;

    let grahamPass = false;
    const grahamNum = f.grahamNum;
    if (grahamNum && grahamNum > 0 && perT && pbrT) {
      const mosT = ((grahamNum - close) / grahamNum) * 100;
      const debtOk = debtRatio == null || debtRatio <= 120;
      const valOk = (perT <= 15 && pbrT <= 1.6) || perT * pbrT <= 22.5;
      if (mosT >= 20 && debtOk && valOk && avgTv20Eok >= 3 && mcapT >= 500) {
        grahamPass = true;
      }
    }

    let lynchPass = false;
    if (perT && perT > 0 && epsGrowth != null && epsGrowth >= 12) {
      const denom = Math.min(epsGrowth, 45) + Math.max(0, divYield);
      const pegT = denom > 0 ? perT / denom : 999;
      const debtOk = debtRatio == null || debtRatio <= 130;
      if (pegT > 0 && pegT <= 1.0 && debtOk && avgTv20Eok >= 5 && mcapT >= 500) {
        lynchPass = true;
      }
    }

    const buffettPass =
      roe != null &&
      roe >= 13 &&
      (roeAvg == null || roeAvg >= 11.5) &&
      opm != null &&
      opm >= 10 &&
      debtRatio != null &&
      debtRatio <= 100 &&
      (drawdownPct <= -20 || (perT != null && perT > 0 && perT <= 20)) &&
      avgTv20Eok >= 5 &&
      mcapT >= 500;

    const oneilPass =
      drawdownPct <= -30 &&
      fromLowPct <= 70 &&
      daysSinceLow >= 5 &&
      distMa20 >= -4 &&
      avgTv20Eok >= 10 &&
      mcapT >= 500 &&
      volRatio >= 1.2;

    const guruHits =
      (grahamPass ? 1 : 0) +
      (lynchPass ? 1 : 0) +
      (buffettPass ? 1 : 0) +
      (oneilPass ? 1 : 0);

    const fairCands = [grahamNum, f.lynchFair, f.buffettFair].filter((x) => x && x > 0);
    const fairValue = fairCands.length
      ? Math.round(fairCands.reduce((a, b) => a + b, 0) / fairCands.length)
      : null;

    const buyLow = supLow;
    let buyHigh = supHigh;
    if (fairValue && close <= fairValue * 0.8 && close > buyHigh && close <= buyHigh * 1.18) {
      buyHigh = close;
    }

    let stopLoss = Math.max(1, Math.min(Math.round(buyLow * 0.93), Math.round(low52w * 0.97)));
    if (stopLoss >= close) stopLoss = Math.max(1, Math.round(close * 0.92));

    const fib382 = Math.round(low52w + (high52w - low52w) * 0.382);
    const t1Cands = [fib382, Math.round(buyHigh * 1.25)];
    if (ma120 && ma120 > buyHigh * 1.1) t1Cands.push(Math.round(ma120));
    if (fairValue && fairValue > buyHigh * 1.12) t1Cands.push(fairValue);
    const minT1 = Math.max(Math.round(buyHigh * 1.15), Math.round(close * 1.08));
    const validT1 = t1Cands.filter((x) => x >= minT1).sort((a, b) => a - b);
    const target1 = validT1.length ? validT1[0] : Math.max(minT1, Math.round(close * 1.2));
    const rrRatio =
      close > stopLoss ? Math.round(((target1 - close) / Math.max(1, close - stopLoss)) * 100) / 100 : 0;

    const matched = [];
    if (drawdownPct <= -35 && fromLowPct <= 60 && avgTv20Eok >= 10 && mcapT >= 500) {
      matched.push("recommended");
    }
    if (drawdownPct <= -40 && fromLowPct <= 25 && avgTv20Eok >= 5 && mcapT >= 300) {
      matched.push("bottom_support");
    }
    if (
      drawdownPct <= -45 &&
      fromLowPct >= 12 &&
      fromLowPct <= 65 &&
      close >= ma20 * 0.97 &&
      avgTv20Eok >= 10 &&
      mcapT >= 500
    ) {
      matched.push("early_rebound");
    }
    if (
      drawdownPct <= -35 &&
      posPct <= 42 &&
      Math.abs(distSupPct) <= 22 &&
      avgTv20Eok >= 10 &&
      mcapT >= 500
    ) {
      matched.push("pullback_shelf");
    }
    if (rsi14 != null && rsi14 <= 36 && drawdownPct <= -30 && avgTv20Eok >= 5 && mcapT >= 300) {
      matched.push("oversold_rsi");
    }

    if (grahamPass) matched.push("graham");
    if (lynchPass) matched.push("lynch");
    if (buffettPass) matched.push("buffett");
    if (oneilPass) matched.push("oneil");

    const severeRisk = debtRatio != null && debtRatio >= 300 && roe != null && roe < 0;
    if (
      !severeRisk &&
      close <= buyHigh * 1.04 &&
      rrRatio >= 1.8 &&
      (guruHits >= 1 || finalScore >= 75) &&
      drawdownPct <= -25 &&
      avgTv20Eok >= 5 &&
      mcapT >= 500
    ) {
      matched.push("strong_buy");
    }
    if (
      !severeRisk &&
      avgTv20Eok >= 10 &&
      mcapT >= 500 &&
      ((rsi14 != null && rsi14 >= 72) || (posPct >= 82 && close >= buyHigh * 1.35))
    ) {
      matched.push("take_profit");
    }

    if (!matched.length) return null;

    return {
      matched,
      snap: {
        entryPrice: close,
        stopLoss,
        target1,
        rrRatio,
        drawdownPct: Math.round(drawdownPct * 10) / 10,
        score: finalScore,
        avgTv20Eok: Math.round(avgTv20Eok * 10) / 10,
      },
    };
  }

  function simulateTrade(stock, candles, entryIdx, endIdx, snap) {
    const entryPrice = snap.entryPrice;
    const endPrice = candles[endIdx][4];
    const stopLoss = snap.stopLoss;
    const target1 = snap.target1;

    const holdRetPct = Math.round(((endPrice - entryPrice) / entryPrice) * 10000) / 100;

    let maxHigh = entryPrice;
    let minLow = entryPrice;
    let planExitPrice = endPrice;
    let planExitDate = candles[endIdx][0];
    let planStatus = "holding";

    for (let k = entryIdx + 1; k <= endIdx; k++) {
      const barDate = candles[k][0];
      const barHigh = candles[k][2];
      const barLow = candles[k][3];
      if (barHigh > maxHigh) maxHigh = barHigh;
      if (barLow < minLow) minLow = barLow;
      if (planStatus === "holding") {
        if (barLow <= stopLoss) {
          planStatus = "stopped";
          planExitPrice = stopLoss;
          planExitDate = barDate;
        } else if (barHigh >= target1) {
          planStatus = "target1";
          planExitPrice = target1;
          planExitDate = barDate;
        }
      }
    }

    const planRetPct = Math.round(((planExitPrice - entryPrice) / entryPrice) * 10000) / 100;
    const mfePct = Math.round(((maxHigh - entryPrice) / entryPrice) * 10000) / 100;
    const maePct = Math.round(((minLow - entryPrice) / entryPrice) * 10000) / 100;

    return {
      code: stock.code,
      name: stock.name,
      market: stock.market,
      entryDate: formatYmd(candles[entryIdx][0]),
      entryYmd: candles[entryIdx][0],
      entryPrice,
      endPrice,
      holdRetPct,
      planExitPrice,
      planExitDate: formatYmd(planExitDate),
      planStatus,
      planRetPct,
      mfePct,
      maePct,
      holdDays: endIdx - entryIdx,
      stopLoss,
      target1,
      rrRatio: snap.rrRatio,
      entryDD: snap.drawdownPct,
      entryScore: snap.score,
      avgTv20Eok: snap.avgTv20Eok,
    };
  }

  function setProgress(show, text = "", pct = 0) {
    const wrap = $("btProgressWrap");
    if (!show) {
      wrap.classList.add("hidden");
      return;
    }
    wrap.classList.remove("hidden");
    $("btProgressText").textContent = text;
    $("btProgressPct").textContent = `${Math.round(pct)}%`;
    $("btProgressFill").style.width = `${Math.max(0, Math.min(100, pct))}%`;
  }

  async function ensureAllDataLoaded() {
    if (!state.cachedStocks) {
      setProgress(true, "전 종목 마스터·재무 데이터 로딩 중...", 5);
      const res = await fetch(`./data/stocks.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("stocks.json 로드 실패");
      state.cachedStocks = await res.json();
    }

    if (!state.cachedCandles) {
      const candlesMap = new Map();
      const batchSize = 6;
      let loaded = 0;
      const cacheTag = Date.now();
      for (let i = 0; i < SHARD_COUNT; i += batchSize) {
        const batch = [];
        for (let j = i; j < Math.min(SHARD_COUNT, i + batchSize); j++) {
          const name = String(j).padStart(2, "0");
          batch.push(
            fetch(`./data/charts/shard_${name}.json?t=${cacheTag}`, { cache: "no-store" })
              .then((r) => {
                if (!r.ok) throw new Error(`shard_${name} HTTP ${r.status}`);
                return r.json();
              })
              .then((obj) => {
                for (const [code, arr] of Object.entries(obj)) {
                  candlesMap.set(code, arr);
                }
                loaded += 1;
                setProgress(
                  true,
                  `1년 일봉 샤드 데이터 로딩 중 (${loaded}/${SHARD_COUNT}) — 최초 1회만 다운로드`,
                  8 + (loaded / SHARD_COUNT) * 42
                );
              })
          );
        }
        await Promise.all(batch);
      }
      state.cachedCandles = candlesMap;
    }
  }

  async function runCustomBacktest(startStr, endStr) {
    if (state.isRunning) return;
    const startYmd = dateStrToYmd(startStr);
    const endYmd = dateStrToYmd(endStr);

    if (!startYmd || !endYmd || startYmd >= endYmd) {
      alert("시작일은 종료일보다 이전 날짜여야 합니다.");
      return;
    }

    // Instant shortcut if matching precomputed default backtest.json
    if (
      state.defaultRaw &&
      startYmd === state.defaultRaw.meta.startYmd &&
      endYmd === state.defaultRaw.meta.endYmd
    ) {
      state.raw = state.defaultRaw;
      state.page = 1;
      updateHeaderMeta();
      recomputeAndRender();
      return;
    }

    state.isRunning = true;
    const btn = $("btnRunBacktest");
    btn.disabled = true;
    btn.textContent = "계산 중...";

    try {
      const t0 = performance.now();
      await ensureAllDataLoaded();

      const stocks = state.cachedStocks.filter(
        (s) => !(s.isSpac || s.isHalted || s.isPreferred)
      );
      const candlesMap = state.cachedCandles;
      const tradesByStrat = {};
      for (const s of STRATEGIES) tradesByStrat[s.id] = [];

      let actualStart = 99999999;
      let actualEnd = 0;
      let scanned = 0;

      for (let sIdx = 0; sIdx < stocks.length; sIdx++) {
        const stock = stocks[sIdx];
        const candles = candlesMap.get(stock.code);
        if (candles && candles.length >= 60) {
          let endIdx = -1;
          for (let i = candles.length - 1; i >= 0; i--) {
            if (candles[i][0] <= endYmd) {
              endIdx = i;
              break;
            }
          }
          if (endIdx >= 45) {
            const endDateVal = candles[endIdx][0];
            if (endDateVal >= startYmd) {
              if (endDateVal > actualEnd) actualEnd = endDateVal;
              const entryIndices = [];
              for (let i = 40; i < endIdx; i++) {
                const d = candles[i][0];
                if (d >= startYmd && d < endDateVal) entryIndices.push(i);
              }
              if (entryIndices.length > 0) {
                if (candles[entryIndices[0]][0] < actualStart) {
                  actualStart = candles[entryIndices[0]][0];
                }
                scanned += 1;
                const rsis = calcRsiSeries(candles, 14);
                const captured = new Set();
                for (let ei = 0; ei < entryIndices.length; ei++) {
                  if (captured.size === STRATEGIES.length) break;
                  const idx = entryIndices[ei];
                  const res = evaluateDaySignals(stock, candles, idx, rsis);
                  if (!res) continue;
                  const newHits = res.matched.filter((id) => !captured.has(id));
                  if (!newHits.length) continue;
                  const trade = simulateTrade(stock, candles, idx, endIdx, res.snap);
                  for (const sid of newHits) {
                    tradesByStrat[sid].push(trade);
                    captured.add(sid);
                  }
                }
              }
            }
          }
        }

        // Yield periodically to keep browser responsive
        if (sIdx % 140 === 0 || sIdx === stocks.length - 1) {
          const pct = 50 + ((sIdx + 1) / stocks.length) * 50;
          setProgress(
            true,
            `${startStr} ~ ${endStr} 전 종목 시뮬레이션 중 (${fmtNum(sIdx + 1)}/${fmtNum(stocks.length)})`,
            pct
          );
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
      state.raw = {
        meta: {
          startDate: actualStart < 99999999 ? formatYmd(actualStart) : startStr,
          endDate: actualEnd > 0 ? formatYmd(actualEnd) : endStr,
          startYmd,
          endYmd: actualEnd > 0 ? actualEnd : endYmd,
          scannedStocks: scanned,
          elapsedSec: Number(elapsed),
          isCustom: true,
        },
        strategies: STRATEGIES,
        trades: tradesByStrat,
      };
      state.page = 1;
      updateHeaderMeta();
      recomputeAndRender();
    } catch (err) {
      alert(`백테스트 계산 중 오류가 발생했습니다: ${err.message}`);
    } finally {
      setProgress(false);
      state.isRunning = false;
      btn.disabled = false;
      btn.textContent = "▶ 기간 백테스트 실행";
    }
  }

  // =========================================================================
  // UI Aggregation & Rendering
  // =========================================================================

  function filterByGlobal(trades) {
    if (state.market === "ALL") return trades;
    return trades.filter((t) => t.market === state.market);
  }

  function getRet(t) {
    return state.mode === "plan" ? t.planRetPct : t.holdRetPct;
  }

  function computeSummaryFor(stratMeta, trades) {
    const isSell = stratMeta.group === "sell";
    const n = trades.length;
    if (n === 0) {
      return {
        ...stratMeta,
        count: 0,
        wins: 0,
        winRate: 0,
        avgRet: 0,
        medRet: 0,
        pnlMan: 0,
        investedMan: 0,
        target1Hits: 0,
        stoppedHits: 0,
        best: null,
        worst: null,
        trades,
      };
    }

    const rets = trades.map(getRet);
    const wins = isSell
      ? rets.filter((r) => r <= 0).length
      : rets.filter((r) => r > 0).length;
    const avgRet = rets.reduce((a, b) => a + b, 0) / n;
    const medRet = median(rets);
    const pnlMan = rets.reduce((a, b) => a + b, 0);
    const best = trades.reduce((a, b) => (getRet(b) > getRet(a) ? b : a));
    const worst = trades.reduce((a, b) => (getRet(b) < getRet(a) ? b : a));

    return {
      ...stratMeta,
      count: n,
      wins,
      winRate: (wins / n) * 100,
      avgRet,
      medRet,
      pnlMan,
      investedMan: n * 100,
      target1Hits: trades.filter((t) => t.planStatus === "target1").length,
      stoppedHits: trades.filter((t) => t.planStatus === "stopped").length,
      best,
      worst,
      trades,
    };
  }

  function updateHeaderMeta() {
    if (!state.raw) return;
    const m = state.raw.meta;
    const tag = m.isCustom ? ` (${m.elapsedSec}초 계산)` : "";
    $("btMetaBadge").textContent =
      `검증 기간: ${m.startDate} ~ ${m.endDate} · ${fmtNum(m.scannedStocks)}종목${tag}`;
  }

  async function init() {
    bindControls();
    try {
      const res = await fetch(`./data/backtest.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) {
        throw new Error(
          "backtest.json을 불러올 수 없습니다. scripts/backtest_krx.py를 실행해 데이터를 생성하세요."
        );
      }
      const data = await res.json();
      state.defaultRaw = data;
      state.raw = data;

      const maxDate = data.meta.endDate;
      const minDate = shiftDateStr(maxDate, -10); // ~10 months window (after 40-bar warmup)
      $("btStartDate").min = minDate;
      $("btStartDate").max = maxDate;
      $("btEndDate").min = minDate;
      $("btEndDate").max = maxDate;
      $("btStartDate").value = formatYmd(data.meta.startYmd);
      $("btEndDate").value = maxDate;

      const endShort = maxDate.slice(5).replace("-", "/");
      const startShort = formatYmd(data.meta.startYmd).slice(5).replace("-", "/");
      const defBtn = $("btnRangeDefault");
      if (defBtn) defBtn.textContent = `${startShort} ~ ${endShort} (기본)`;

      updateHeaderMeta();
      recomputeAndRender();
    } catch (err) {
      $("btMetaBadge").textContent = "데이터 로드 실패";
      $("btSummaryBody").innerHTML = `
        <tr><td colspan="9" class="empty-cell">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  function setActiveQuickRange(rangeKey) {
    $("btQuickRanges")
      .querySelectorAll(".chip-link")
      .forEach((b) => {
        b.classList.toggle("active", b.dataset.range === rangeKey);
      });
  }

  function bindControls() {
    $("btnRunBacktest").addEventListener("click", () => {
      setActiveQuickRange(null);
      runCustomBacktest($("btStartDate").value, $("btEndDate").value);
    });

    $("btStartDate").addEventListener("change", () => setActiveQuickRange(null));
    $("btEndDate").addEventListener("change", () => setActiveQuickRange(null));

    $("btQuickRanges").addEventListener("click", (e) => {
      const btn = e.target.closest(".chip-link");
      if (!btn || !state.defaultRaw) return;
      const key = btn.dataset.range;
      const maxDate = state.defaultRaw.meta.endDate;
      let startStr = formatYmd(state.defaultRaw.meta.startYmd);
      const endStr = maxDate;

      if (key === "1m") startStr = shiftDateStr(maxDate, -1);
      else if (key === "3m") startStr = shiftDateStr(maxDate, -3);
      else if (key === "6m") startStr = shiftDateStr(maxDate, -6);
      else if (key === "h2") startStr = `${maxDate.slice(0, 4)}-07-01`;

      $("btStartDate").value = startStr;
      $("btEndDate").value = endStr;
      setActiveQuickRange(key);
      runCustomBacktest(startStr, endStr);
    });

    $("btModeSeg").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.mode = btn.dataset.mode;
      $("btModeSeg")
        .querySelectorAll(".seg-btn")
        .forEach((b) => b.classList.toggle("active", b === btn));
      state.page = 1;
      recomputeAndRender();
    });

    $("btMarketSeg").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.market = btn.dataset.market;
      $("btMarketSeg")
        .querySelectorAll(".seg-btn")
        .forEach((b) => b.classList.toggle("active", b === btn));
      state.page = 1;
      recomputeAndRender();
    });

    $("btSummaryBody").addEventListener("click", (e) => {
      const tr = e.target.closest("tr[data-strat]");
      if (!tr) return;
      state.selectedId = tr.dataset.strat;
      state.page = 1;
      renderSummaryTable();
      renderTradeTable();
      $("btDetailSection").scrollIntoView({ behavior: "smooth", block: "nearest" });
    });

    let timer = null;
    $("tradeSearchInput").addEventListener("input", (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        state.tradeSearch = e.target.value.trim().toLowerCase();
        state.page = 1;
        renderTradeTable();
      }, 120);
    });

    $("tradeStatusFilter").addEventListener("change", (e) => {
      state.tradeStatus = e.target.value;
      state.page = 1;
      renderTradeTable();
    });

    $("tradeSortSelect").addEventListener("change", (e) => {
      state.tradeSort = e.target.value;
      state.page = 1;
      renderTradeTable();
    });

    $("btnBtPrev").addEventListener("click", () => {
      if (state.page > 1) {
        state.page -= 1;
        renderTradeTable();
      }
    });

    $("btnBtNext").addEventListener("click", () => {
      const totalPages = Math.max(1, Math.ceil(state.currentTrades.length / PAGE_SIZE));
      if (state.page < totalPages) {
        state.page += 1;
        renderTradeTable();
      }
    });

    $("btnExportBtCsv").addEventListener("click", exportCsv);
  }

  function recomputeAndRender() {
    if (!state.raw) return;
    const endLabel = state.raw.meta.endDate.slice(5).replace("-", "/");

    $("btModeDesc").textContent =
      state.mode === "hold"
        ? `평가 기준: 최초 조건 일치일 종가 매수 → ${state.raw.meta.endDate} 종가 보유 평가`
        : `평가 기준: 최초 조건 일치일 종가 매수 → 장중 손절선/1차 익절가 자동 청산 (미도달 시 ${state.raw.meta.endDate} 종가)`;

    $("thPlanOrBest").textContent =
      state.mode === "plan" ? "익절 / 손절 건수" : "최고 / 최저 종목";
    $("thExitPrice").textContent =
      state.mode === "plan" ? `청산가 (또는 ${endLabel})` : `${endLabel} 종가`;

    state.computedSummaries = state.raw.strategies.map((s) => {
      const allTrades = state.raw.trades[s.id] || [];
      const filteredTrades = filterByGlobal(allTrades);
      return computeSummaryFor(s, filteredTrades);
    });

    renderKpis();
    renderSummaryTable();
    renderTradeTable();
  }

  function renderKpis() {
    const chartList = state.computedSummaries.filter(
      (s) => s.group === "chart" && s.count > 0
    );
    const guruList = state.computedSummaries.filter(
      (s) => s.group === "guru" && s.count > 0
    );
    const buyList = [...chartList, ...guruList];

    const avgGroup = (items) => {
      if (!items.length) return { ret: 0, win: 0, count: 0 };
      return {
        ret: items.reduce((a, b) => a + b.avgRet, 0) / items.length,
        win: items.reduce((a, b) => a + b.winRate, 0) / items.length,
        count: items.reduce((a, b) => a + b.count, 0),
      };
    };

    const cAvg = avgGroup(chartList);
    const gAvg = avgGroup(guruList);

    const kChart = $("kpiChartRet");
    kChart.textContent = chartList.length ? fmtPct(cAvg.ret) : "-";
    kChart.className = `kpi-value ${cAvg.ret >= 0 ? "text-up" : "text-down"}`;
    $("kpiChartSub").textContent =
      `평균 승률 ${cAvg.win.toFixed(1)}% · 총 ${fmtNum(cAvg.count)}건`;

    const kGuru = $("kpiGuruRet");
    kGuru.textContent = guruList.length ? fmtPct(gAvg.ret) : "-";
    kGuru.className = `kpi-value ${gAvg.ret >= 0 ? "text-up" : "text-down"}`;
    $("kpiGuruSub").textContent =
      `평균 승률 ${gAvg.win.toFixed(1)}% · 총 ${fmtNum(gAvg.count)}건`;

    if (buyList.length) {
      const bestR = buyList.reduce((a, b) => (b.avgRet > a.avgRet ? b : a));
      const bestW = buyList.reduce((a, b) => (b.winRate > a.winRate ? b : a));
      $("kpiBestRet").textContent = fmtPct(bestR.avgRet);
      $("kpiBestRet").className = `kpi-value ${bestR.avgRet >= 0 ? "text-up" : "text-down"}`;
      $("kpiBestRetName").textContent = `${bestR.name} (${fmtNum(bestR.count)}건)`;

      $("kpiBestWin").textContent = `${bestW.winRate.toFixed(1)}%`;
      $("kpiBestWinName").textContent = `${bestW.name} (평균 ${fmtPct(bestW.avgRet)})`;
    } else {
      $("kpiBestRet").textContent = "-";
      $("kpiBestRetName").textContent = "해당 기간 신호 없음";
      $("kpiBestWin").textContent = "-";
      $("kpiBestWinName").textContent = "해당 기간 신호 없음";
    }
  }

  function renderSummaryTable() {
    const list = state.computedSummaries;
    const maxAbs = Math.max(8, ...list.map((s) => Math.abs(s.avgRet || 0)));

    const html = list
      .map((s) => {
        const grp = GROUP_META[s.group] || GROUP_META.chart;
        const selectedCls = s.id === state.selectedId ? "selected" : "";
        const retCls = s.avgRet > 0 ? "text-up" : s.avgRet < 0 ? "text-down" : "";
        const medCls = s.medRet > 0 ? "text-up" : s.medRet < 0 ? "text-down" : "";
        const pnlCls = s.pnlMan > 0 ? "text-up" : s.pnlMan < 0 ? "text-down" : "";

        const barW = Math.min(50, (Math.abs(s.avgRet) / maxAbs) * 50);
        const barStyle =
          s.avgRet >= 0
            ? `left:50%;width:${barW.toFixed(1)}%;background:var(--up);`
            : `left:${(50 - barW).toFixed(1)}%;width:${barW.toFixed(1)}%;background:var(--down);`;

        let rightCol = "-";
        if (s.count > 0) {
          if (state.mode === "plan") {
            rightCol = `
              <div class="text-up">익절 ${s.target1Hits}건</div>
              <div class="sup-sub text-down">손절 ${s.stoppedHits}건 · 보유 ${s.count - s.target1Hits - s.stoppedHits}</div>`;
          } else {
            rightCol = `
              <div class="text-up">${escapeHtml(s.best.name)} ${fmtPct(getRet(s.best))}</div>
              <div class="sup-sub text-down">${escapeHtml(s.worst.name)} ${fmtPct(getRet(s.worst))}</div>`;
          }
        }

        const winLabel =
          s.group === "sell"
            ? `${s.winRate.toFixed(1)}% <span class="sup-sub">(하락적중)</span>`
            : `${s.winRate.toFixed(1)}%`;

        return `
          <tr data-strat="${s.id}" class="${selectedCls}">
            <td><span class="bt-group-tag ${grp.cls}">${grp.label}</span></td>
            <td>
              <div class="stock-name" style="max-width:210px;">${escapeHtml(s.name)}</div>
              <div class="sup-sub">${escapeHtml(s.desc)}</div>
            </td>
            <td class="num"><strong>${fmtNum(s.count)}건</strong></td>
            <td class="num">${s.count ? winLabel : "-"}</td>
            <td class="num"><strong class="${retCls}">${s.count ? fmtPct(s.avgRet) : "-"}</strong></td>
            <td class="bt-bar-col">
              <div class="bt-div-track">
                <div class="bt-div-zero"></div>
                ${s.count ? `<div class="bt-div-fill" style="${barStyle}"></div>` : ""}
              </div>
            </td>
            <td class="num ${medCls}">${s.count ? fmtPct(s.medRet) : "-"}</td>
            <td class="num">
              <div class="${pnlCls}" style="font-weight:700;">${s.count ? fmtMan(s.pnlMan) : "-"}</div>
              <div class="sup-sub">${s.count ? `투입 ${fmtMan(s.investedMan).replace("+", "")}` : ""}</div>
            </td>
            <td class="num">${rightCol}</td>
          </tr>`;
      })
      .join("");

    $("btSummaryBody").innerHTML = html;
  }

  function renderTradeTable() {
    const strat = state.computedSummaries.find((s) => s.id === state.selectedId);
    if (!strat) return;

    const grp = GROUP_META[strat.group] || GROUP_META.chart;
    const tagEl = $("selGroupTag");
    tagEl.textContent = grp.label;
    tagEl.className = `bt-group-tag ${grp.cls}`;
    $("selStratName").textContent = `${strat.name} — 개별 종목 상세 (${fmtNum(strat.count)}건)`;
    $("selStratDesc").textContent =
      `${state.raw.meta.startDate} ~ ${state.raw.meta.endDate} | 평균 수익률 ${fmtPct(strat.avgRet)} · 승률 ${strat.winRate.toFixed(1)}%`;

    let list = [...strat.trades];
    if (state.tradeSearch) {
      const q = state.tradeSearch;
      list = list.filter(
        (t) => t.name.toLowerCase().includes(q) || t.code.toLowerCase().includes(q)
      );
    }

    if (state.tradeStatus === "WIN") {
      list = list.filter((t) => getRet(t) > 0);
    } else if (state.tradeStatus === "LOSS") {
      list = list.filter((t) => getRet(t) <= 0);
    } else if (state.tradeStatus === "TARGET1") {
      list = list.filter((t) => t.planStatus === "target1");
    } else if (state.tradeStatus === "STOPPED") {
      list = list.filter((t) => t.planStatus === "stopped");
    }

    list.sort((a, b) => {
      switch (state.tradeSort) {
        case "ret_asc":
          return getRet(a) - getRet(b);
        case "date_asc":
          return a.entryYmd - b.entryYmd || getRet(b) - getRet(a);
        case "date_desc":
          return b.entryYmd - a.entryYmd || getRet(b) - getRet(a);
        case "mfe_desc":
          return b.mfePct - a.mfePct;
        case "mae_asc":
          return a.maePct - b.maePct;
        case "ret_desc":
        default:
          return getRet(b) - getRet(a);
      }
    });

    state.currentTrades = list;

    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * PAGE_SIZE;
    const slice = list.slice(start, start + PAGE_SIZE);

    $("btTradePageInfo").textContent =
      total === 0
        ? "조건에 해당하는 거래 내역이 없습니다"
        : `총 ${fmtNum(total)}건 중 ${start + 1}–${Math.min(start + PAGE_SIZE, total)} 표시 (${state.page}/${totalPages} 페이지)`;
    $("btnBtPrev").disabled = state.page <= 1;
    $("btnBtNext").disabled = state.page >= totalPages;

    if (slice.length === 0) {
      $("btTradeBody").innerHTML = `
        <tr><td colspan="10" class="empty-cell">해당 조건의 매매 내역이 없습니다.</td></tr>`;
      return;
    }

    $("btTradeBody").innerHTML = slice
      .map((t) => {
        const ret = getRet(t);
        const exitPrice = state.mode === "plan" ? t.planExitPrice : t.endPrice;
        const exitSub =
          state.mode === "plan" && t.planStatus !== "holding"
            ? `${t.planExitDate}`
            : `${t.holdDays}거래일 보유`;
        const retCls = ret > 0 ? "text-up" : ret < 0 ? "text-down" : "";
        const pnlWon = Math.round(ret * 10000);

        let badgeHtml = "";
        if (state.mode === "plan") {
          if (t.planStatus === "target1") {
            badgeHtml = `<span class="signal-badge sig-strong_buy">1차 익절</span>`;
          } else if (t.planStatus === "stopped") {
            badgeHtml = `<span class="signal-badge sig-take_profit">손절 청산</span>`;
          } else {
            badgeHtml =
              ret >= 0
                ? `<span class="signal-badge sig-buy_zone">보유 수익</span>`
                : `<span class="signal-badge sig-watch">보유 손실</span>`;
          }
        } else {
          badgeHtml =
            ret > 0
              ? `<span class="signal-badge sig-strong_buy">이익중</span>`
              : ret < 0
                ? `<span class="signal-badge sig-take_profit">손실중</span>`
                : `<span class="signal-badge sig-watch">보합</span>`;
        }

        return `
          <tr>
            <td>
              <div class="stock-name-cell">
                <div class="stock-name-top">
                  <span class="mkt-tag mkt-${t.market}">${t.market === "KOSPI" ? "KP" : "KQ"}</span>
                  <span class="stock-name" title="${escapeHtml(t.name)}">${escapeHtml(t.name)}</span>
                </div>
                <div class="stock-meta-sub"><span>${t.code} · 진입낙폭 ${t.entryDD}%</span></div>
              </div>
            </td>
            <td class="num">${t.entryDate}</td>
            <td class="num">${fmtNum(t.entryPrice)}원</td>
            <td class="num">
              <div>${fmtNum(exitPrice)}원</div>
              <div class="sup-sub">${exitSub}</div>
            </td>
            <td class="num"><strong class="${retCls}">${fmtPct(ret)}</strong></td>
            <td class="num ${retCls}">${pnlWon >= 0 ? "+" : ""}${fmtNum(pnlWon)}원</td>
            <td class="num">${badgeHtml}</td>
            <td class="num">
              <div class="text-up">최고 ${fmtPct(t.mfePct)}</div>
              <div class="sup-sub text-down">최저 ${fmtPct(t.maePct)}</div>
            </td>
            <td class="num">1 : ${Number(t.rrRatio).toFixed(1)}</td>
            <td class="num">
              <a class="chip-link" href="./index.html?code=${t.code}">차트 →</a>
            </td>
          </tr>`;
      })
      .join("");
  }

  function exportCsv() {
    if (!state.currentTrades.length) return;
    const strat = state.computedSummaries.find((s) => s.id === state.selectedId);
    const endLabel = state.raw?.meta?.endDate || "종료일";
    const headers = [
      "전략",
      "종목코드",
      "종목명",
      "시장",
      "최초진입일",
      "진입가",
      `${endLabel}종가`,
      "보유수익률(%)",
      "플랜청산가",
      "플랜청산일",
      "플랜상태",
      "플랜수익률(%)",
      "최대수익MFE(%)",
      "최대낙폭MAE(%)",
      "손절선",
      "1차익절가",
      "진입손익비",
    ];
    const rows = state.currentTrades.map((t) => [
      `"${strat?.name || state.selectedId}"`,
      `="${t.code}"`,
      `"${t.name.replaceAll('"', '""')}"`,
      t.market,
      t.entryDate,
      t.entryPrice,
      t.endPrice,
      t.holdRetPct,
      t.planExitPrice,
      t.planExitDate,
      t.planStatus,
      t.planRetPct,
      t.mfePct,
      t.maePct,
      t.stopLoss,
      t.target1,
      t.rrRatio,
    ]);
    const csv = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const sYmd = state.raw?.meta?.startYmd || "start";
    const eYmd = state.raw?.meta?.endYmd || "end";
    a.download = `krx_backtest_${state.selectedId}_${sYmd}_${eYmd}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
