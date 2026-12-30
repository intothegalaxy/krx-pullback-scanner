(() => {
  "use strict";

  const STORAGE_KEY = "krx_pullback_my_holdings_v1";
  const PAGE_SIZE = 30;

  const VERDICT_META = {
    stop_loss: { label: "🚨 손절 검토", cls: "sig-take_profit" },
    take_profit_full: { label: "🔴 전량 익절·과열", cls: "sig-take_profit" },
    take_profit_half: { label: "🟡 1차 분할 익절", cls: "sig-caution" },
    trailing_exit: { label: "🟠 트레일링·이탈 매도", cls: "sig-caution" },
    caution_watch: { label: "⚠️ 비중 축소·경계", cls: "sig-watch" },
    hold: { label: "🟢 보유 유지", cls: "sig-strong_buy" },
  };

  const PRESET_LABELS = {
    overheat: "🔥 단기 과열 · 분할 익절",
    guru_overvalued: "🏛️ 거장 적정가 초과",
    trend_break: "📉 추세선(20·60일) 이탈",
    dual_sell: "⚠️ 외인·기관 쌍매도",
    all_sell_risk: "전체 매도위험 순",
  };

  const SORT_LABELS = {
    sellScore: "매도점수",
    rsi14: "RSI(14)",
    distMa20Pct: "20일선 이격",
    posPct: "52주 위치",
    close: "현재가",
    name: "종목명",
  };

  const state = {
    meta: null,
    stocks: [],
    stockByCode: new Map(),
    shardCache: new Map(),
    holdings: [],
    scannerItems: [],
    filteredScanner: [],
    preset: "overheat",
    market: "ALL",
    search: "",
    colSort: { col: "sellScore", dir: "desc" },
    page: 1,
    selectedCode: null,
    selectedHoldingIdx: null,
    chartDays: 130,
    showLines: true,
    showMa20: true,
    showMa60: true,
  };

  let chartInstance = null;
  let chartResizeObserver = null;
  let activeCandles = null;

  const $ = (id) => document.getElementById(id);

  const fmtNum = (n) =>
    n == null || Number.isNaN(n) ? "-" : Math.round(n).toLocaleString("ko-KR");
  const fmtWon = (n) => (n == null ? "-" : `${Math.round(n).toLocaleString("ko-KR")}원`);
  const fmtPct = (n, showPlus = true) => {
    if (n == null || Number.isNaN(n)) return "-";
    const sign = showPlus && n > 0 ? "+" : "";
    return `${sign}${Number(n).toFixed(1)}%`;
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

  function detectMarketSession(updatedLabel) {
    const m = String(updatedLabel || "").match(/\b(\d{2}):(\d{2})\b/);
    if (!m) return "시세";
    const mins = Number(m[1]) * 60 + Number(m[2]);
    return mins >= 540 && mins < 930 ? "장중 시세" : "마감 시세";
  }

  function calcSeriesSMA(candles, period) {
    const out = [];
    let sum = 0;
    for (let i = 0; i < candles.length; i++) {
      sum += candles[i][4];
      if (i >= period) sum -= candles[i - period][4];
      if (i >= period - 1) {
        out.push({ time: formatYmd(candles[i][0]), value: Math.round(sum / period) });
      }
    }
    return out;
  }

  function destroyChart() {
    if (chartResizeObserver) {
      chartResizeObserver.disconnect();
      chartResizeObserver = null;
    }
    if (chartInstance) {
      chartInstance.remove();
      chartInstance = null;
    }
    activeCandles = null;
    const container = $("sdChartContainer");
    if (container) container.innerHTML = "";
  }

  function clearSelectedDetail() {
    state.selectedCode = null;
    state.selectedHoldingIdx = null;
    destroyChart();
    $("sellDetailContent").classList.add("hidden");
    $("sellDetailEmpty").classList.remove("hidden");
  }

  // =========================================================================
  // Core 6-Point Sell Timing Engine
  // =========================================================================

  function evaluateSellSignals(stock, holding = null, candles = null) {
    const close = stock.close;
    const f = stock.fund || {};
    const act = stock.action || {};
    const avgPrice = holding && holding.avgPrice > 0 ? holding.avgPrice : null;
    const trailPct = holding && holding.trailPct ? Number(holding.trailPct) : 10;

    let peakPrice = close;
    let peakBasis = "최근 20거래일 고점 추정";
    if (candles && candles.length > 0) {
      let startIdx = Math.max(0, candles.length - 20);
      if (holding && holding.buyDate) {
        const buyYmd = Number(holding.buyDate.replaceAll("-", ""));
        const foundIdx = candles.findIndex((r) => r[0] >= buyYmd);
        if (foundIdx >= 0) {
          startIdx = foundIdx;
          peakBasis = `매수일(${holding.buyDate}) 이후 고점`;
        }
      } else {
        peakBasis = "최근 20거래일 고점";
      }
      for (let i = startIdx; i < candles.length; i++) {
        if (candles[i][2] > peakPrice) peakPrice = candles[i][2];
      }
    } else {
      peakPrice = Math.max(close, avgPrice || 0, stock.ma20 || 0);
    }

    const trailingStop = Math.round(peakPrice * (1 - trailPct / 100));
    const peakDropPct = peakPrice > 0 ? ((close - peakPrice) / peakPrice) * 100 : 0;

    const stopLoss = avgPrice
      ? Math.round(avgPrice * 0.92)
      : act.stopLoss || Math.round(stock.supLow * 0.93);

    const take1 = avgPrice
      ? Math.round(avgPrice * 1.2)
      : act.target1 || Math.round(close * 1.2);

    const take2 = avgPrice
      ? Math.max(
          Math.round(avgPrice * 1.4),
          act.fairValue && act.fairValue > avgPrice * 1.35 ? act.fairValue : 0
        )
      : act.target2 || Math.round(take1 * 1.2);

    const pnlPct = avgPrice ? ((close - avgPrice) / avgPrice) * 100 : null;
    const pnlWon =
      avgPrice && holding && holding.qty ? Math.round((close - avgPrice) * holding.qty) : null;

    const checks = [];
    let sellScore = 0;

    // Check 1: Mechanical Stop-Loss
    let c1Status = "ok";
    let c1Detail = "";
    if (avgPrice) {
      if (pnlPct <= -8) {
        c1Status = "sell";
        sellScore += 34;
        c1Detail = `평단가(${fmtWon(avgPrice)}) 대비 ${fmtPct(pnlPct)} — 오닐 -8% 손절선(${fmtWon(stopLoss)}) 이탈`;
      } else if (pnlPct <= -5) {
        c1Status = "warn";
        sellScore += 15;
        c1Detail = `평단가 대비 ${fmtPct(pnlPct)} — 손절선(${fmtWon(stopLoss)}) 근접 주의`;
      } else {
        c1Detail = `현재 수익률 ${fmtPct(pnlPct)} — 평단가 -8% 손절선(${fmtWon(stopLoss)}) 대비 여유`;
      }
    } else {
      if (close < stock.supLow) {
        c1Status = "sell";
        sellScore += 28;
        c1Detail = `1차 지지 하단(${fmtWon(stock.supLow)}) 이탈`;
      } else if (close <= stock.supLow * 1.03) {
        c1Status = "warn";
        sellScore += 10;
        c1Detail = `1차 지지 하단(${fmtWon(stock.supLow)}) 테스트 중`;
      } else {
        c1Detail = `1차 지지 하단(${fmtWon(stock.supLow)}) 상회 유지`;
      }
    }
    checks.push({
      id: "stop",
      title: avgPrice ? "1. 기계적 손절선 (평단가 -8%)" : "1. 1차 지지선 이탈 여부",
      status: c1Status,
      detail: c1Detail,
    });

    // Check 2: Trailing Stop
    let c2Status = "ok";
    let c2Detail = "";
    if (candles && peakDropPct <= -trailPct) {
      c2Status = "sell";
      sellScore += 24;
      c2Detail = `${peakBasis}(${fmtWon(peakPrice)}) 대비 ${fmtPct(peakDropPct)} 반락 — 트레일링 스탑(${fmtWon(trailingStop)}) 터치`;
    } else if (candles && peakDropPct <= -(trailPct * 0.65)) {
      c2Status = "warn";
      sellScore += 11;
      c2Detail = `${peakBasis}(${fmtWon(peakPrice)}) 대비 ${fmtPct(peakDropPct)} — 수익 보호선(${fmtWon(trailingStop)}) 접근`;
    } else if (candles) {
      c2Detail = `${peakBasis}(${fmtWon(peakPrice)}) 대비 ${fmtPct(peakDropPct)} — 트레일링 스탑(${fmtWon(trailingStop)}) 안전`;
    } else {
      c2Detail = `트레일링 기준(-${trailPct}%): 종목 클릭 시 20일/매수일 이후 고점으로 정밀 계산`;
    }
    checks.push({
      id: "trailing",
      title: `2. 트레일링 스탑 (고점 대비 -${trailPct}%)`,
      status: c2Status,
      detail: c2Detail,
    });

    // Check 3: Short-term Overheat
    let c3Status = "ok";
    let c3Detail = "";
    const rsi = stock.rsi14;
    const dMa20 = stock.distMa20Pct;
    if ((rsi != null && rsi >= 72) || (dMa20 != null && dMa20 >= 20)) {
      c3Status = "sell";
      sellScore += 24;
      c3Detail = `RSI ${rsi ?? "-"} · 20일선 이격 ${fmtPct(dMa20)} — 단기 급등 과열(분할 익절 구간)`;
    } else if ((rsi != null && rsi >= 65) || (dMa20 != null && dMa20 >= 14) || stock.posPct >= 88) {
      c3Status = "warn";
      sellScore += 13;
      c3Detail = `RSI ${rsi ?? "-"} · 20일선 이격 ${fmtPct(dMa20)} · 52주 상위 ${stock.posPct}% — 과열 경계`;
    } else {
      c3Detail = `RSI ${rsi ?? "-"} · 20일선 이격 ${fmtPct(dMa20)} — 단기 과열 아님`;
    }
    checks.push({
      id: "overheat",
      title: "3. 단기 과열 · 클라이맥스 매도 (RSI·이격도)",
      status: c3Status,
      detail: c3Detail,
    });

    // Check 4: Moving Average Trend Breakdown
    let c4Status = "ok";
    let c4Detail = "";
    const dMa60 = stock.distMa60Pct;
    if (dMa20 != null && dMa20 < -3 && dMa60 != null && dMa60 < -2) {
      c4Status = "sell";
      sellScore += 20;
      c4Detail = `20일선(${fmtPct(dMa20)}) · 60일선(${fmtPct(dMa60)}) 동시 하향 이탈 — 중단기 추세 약화`;
    } else if (dMa20 != null && dMa20 < -1) {
      c4Status = "warn";
      sellScore += 9;
      c4Detail = `20일선(${fmtWon(stock.ma20)}) 하회(${fmtPct(dMa20)}) — 단기 추세선 이탈 주의`;
    } else {
      c4Detail = `20일선(${fmtWon(stock.ma20)}) 상회 유지(${fmtPct(dMa20)}) — 추세 양호`;
    }
    checks.push({
      id: "trend",
      title: "4. 이동평균 추세 이탈 (20일 · 60일선)",
      status: c4Status,
      detail: c4Detail,
    });

    // Check 5: Legendary Investor Valuation Sell Signal
    let c5Status = "ok";
    let c5Detail = "";
    const fair = act.fairValue;
    const overFairPct = fair && fair > 0 ? ((close - fair) / fair) * 100 : null;
    const highPeg = f.peg != null && f.peg >= 1.8;
    const overGraham = f.grahamNum && close >= f.grahamNum * 1.2;
    const overBuffett = f.buffettFair && close >= f.buffettFair * 1.25;

    if ((overFairPct != null && overFairPct >= 25) || (f.peg != null && f.peg >= 2.0)) {
      c5Status = "sell";
      sellScore += 18;
      c5Detail = `거장 추정 적정가(${fmtWon(fair)}) 대비 ${fmtPct(overFairPct)}${f.peg ? ` · PEG ${f.peg}` : ""} — 고평가 차익실현 구간`;
    } else if ((overFairPct != null && overFairPct >= 10) || highPeg || overGraham || overBuffett) {
      c5Status = "warn";
      sellScore += 9;
      c5Detail = `적정가(${fmtWon(fair)}) 상단 진입(${fmtPct(overFairPct)})${f.peg ? ` · PEG ${f.peg}` : ""} — 밸류에이션 부담`;
    } else if (fair) {
      c5Detail = `거장 추정 적정가(${fmtWon(fair)}) 대비 ${fmtPct(overFairPct)} — 밸류에이션 여유`;
    } else {
      c5Detail = "적자/재무 미산출 종목 — 차트·수급 매도 기준 우선 적용";
    }
    checks.push({
      id: "guru_val",
      title: "5. 거장 밸류에이션 매도 (그레이엄·린치·버핏)",
      status: c5Status,
      detail: c5Detail,
    });

    // Check 6: Institutional / Foreign Smart Money Distribution
    let c6Status = "ok";
    let c6Detail = "";
    const fl = stock.flow || {};
    const fStr = fl.fStreak || 0;
    const iStr = fl.iStreak || 0;
    const dStr = fl.dualStreak || 0;
    const dualSell =
      dStr <= -2 ||
      (f.foreignNet5d != null && f.instNet5d != null && f.foreignNet5d < 0 && f.instNet5d < 0);
    const amtTxt =
      fl.fAmt5d != null && fl.iAmt5d != null
        ? ` (5일 외인 ${fl.fAmt5d >= 0 ? "+" : ""}${fl.fAmt5d}억 · 기관 ${fl.iAmt5d >= 0 ? "+" : ""}${fl.iAmt5d}억)`
        : "";
    if (dStr <= -3 || (dualSell && ((dMa20 != null && dMa20 < 0) || stock.volRatio >= 1.3))) {
      c6Status = "sell";
      sellScore += 18;
      c6Detail =
        dStr <= -3
          ? `외국인·기관 ${Math.abs(dStr)}일 연속 동반 순매도${amtTxt}`
          : `최근 5일 외국인·기관 동반 순매도 + 약세/분산${amtTxt}`;
    } else if (dualSell || fStr <= -4 || iStr <= -4) {
      c6Status = "warn";
      sellScore += 9;
      c6Detail = `수급 유출 주의 — 외인 ${fStr >= 0 ? `${fStr}일 매수` : `${Math.abs(fStr)}일 연속매도`} · 기관 ${iStr >= 0 ? `${iStr}일 매수` : `${Math.abs(iStr)}일 연속매도`}${amtTxt}`;
    } else if (dStr >= 3 || f.bothBuying) {
      c6Detail =
        dStr >= 3
          ? `외국인·기관 ${dStr}일 연속 쌍끌이 순매수${amtTxt} — 수급 매우 양호`
          : `최근 5일 외국인·기관 쌍끌이 순매수${amtTxt} — 수급 양호`;
    } else if (f.foreignNet5d != null || f.instNet5d != null) {
      const fTxt = fStr >= 3 ? `외인 ${fStr}일 연속매수` : f.foreignNet5d > 0 ? "외인 순매수" : "외인 순매도";
      const iTxt = iStr >= 3 ? `기관 ${iStr}일 연속매수` : f.instNet5d > 0 ? "기관 순매수" : "기관 순매도";
      c6Detail = `5일 수급 혼조 (${fTxt} · ${iTxt})${amtTxt}`;
    } else {
      c6Detail = "수급 데이터 미수집 종목 (네이버 증권 수급 확인 권장)";
    }
    checks.push({
      id: "flow",
      title: "6. 외국인·기관 5일 수급 이탈 (전일 확정 기준)",
      status: c6Status,
      detail: c6Detail,
    });

    const hitT1 = avgPrice && close >= take1;
    const hitT2 = avgPrice && close >= take2;
    if (hitT2) sellScore += 22;
    else if (hitT1) sellScore += 14;

    sellScore = Math.max(0, Math.min(100, Math.round(sellScore)));

    let verdictKey = "hold";
    let verdictDesc = "";

    if (avgPrice && c1Status === "sell") {
      verdictKey = "stop_loss";
      verdictDesc = `평단가 대비 ${fmtPct(pnlPct)}로 오닐 기계적 손절선(${fmtWon(stopLoss)})을 하회했습니다. 추가 급락 방지를 위해 손절 또는 비중 축소를 우선 검토하세요.`;
    } else if (hitT2 || (c3Status === "sell" && c5Status === "sell") || (pnlPct != null && pnlPct >= 20 && sellScore >= 65)) {
      verdictKey = "take_profit_full";
      verdictDesc = `목표 수익 구간 또는 단기 과열·고평가 신호가 동시에 포착되었습니다. 분할 매도로 수익을 확정하는 전략이 유리합니다.`;
    } else if (hitT1 || (c3Status === "sell" && (pnlPct == null || pnlPct > 0))) {
      verdictKey = "take_profit_half";
      verdictDesc = `1차 익절가(${fmtWon(take1)}) 도달 또는 단기 과열(RSI ${rsi ?? "-"}) 구간입니다. 보유 물량의 40~50%를 우선 익절하고 나머지는 20일선/트레일링 스탑으로 추세 추종하세요.`;
    } else if (c2Status === "sell" || (c4Status === "sell" && c6Status === "sell")) {
      verdictKey = "trailing_exit";
      verdictDesc = `트레일링 스탑(${fmtWon(trailingStop)}) 또는 추세·수급 동반 이탈이 발생했습니다. 수익 반납 및 하락 추세 전환에 대비해 매도를 검토하세요.`;
    } else if (sellScore >= 38) {
      verdictKey = "caution_watch";
      verdictDesc = `일부 경계 신호(추세 약화·수급 유출·밸류 부담)가 감지되었습니다. 20일선(${fmtWon(stock.ma20)}) 및 트레일링 스탑(${fmtWon(trailingStop)}) 이탈 여부를 주시하세요.`;
    } else {
      verdictKey = "hold";
      verdictDesc = `뚜렷한 매도 과열이나 추세 붕괴 신호가 없습니다. 손절선(${fmtWon(stopLoss)})과 1차 익절가(${fmtWon(take1)})를 기준으로 추세를 계속 지켜볼 구간입니다.`;
    }

    const reasons = [];
    if (c3Status === "sell" || c3Status === "warn") reasons.push("단기과열");
    if (c5Status === "sell" || c5Status === "warn") reasons.push("거장고평가");
    if (c4Status === "sell") reasons.push("추세이탈");
    if (dualSell) reasons.push("쌍매도");
    if (c1Status === "sell") reasons.push("지지붕괴");

    return {
      stock,
      holding,
      avgPrice,
      pnlPct,
      pnlWon,
      peakPrice,
      peakBasis,
      peakDropPct,
      trailPct,
      trailingStop,
      stopLoss,
      take1,
      take2,
      sellScore,
      verdictKey,
      verdictDesc,
      checks,
      reasons,
      flags: {
        overheat: c3Status === "sell" || (rsi != null && rsi >= 68) || (dMa20 != null && dMa20 >= 15),
        guruOvervalued: c5Status === "sell" || (overFairPct != null && overFairPct >= 20),
        trendBreak: c4Status === "sell",
        dualSellWeak: dualSell && (dMa20 == null || dMa20 < 2),
      },
    };
  }

  // =========================================================================
  // LocalStorage Holdings Persistence
  // =========================================================================

  function loadHoldings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      state.holdings = Array.isArray(parsed) ? parsed : [];
    } catch {
      state.holdings = [];
    }
  }

  function saveHoldings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.holdings));
    } catch {
      // Ignore storage quota errors
    }
  }

  function resolveStockInput(query) {
    const q = String(query || "").trim();
    if (!q) return null;
    const upper = q.toUpperCase();
    const codeMatch = upper.match(/\(([0-9A-Z]{6})\)/) || upper.match(/^([0-9A-Z]{6})$/);
    const matchedCode = codeMatch ? codeMatch[1] : null;
    if (matchedCode && state.stockByCode.has(matchedCode)) {
      return state.stockByCode.get(matchedCode);
    }
    const lower = q.toLowerCase();
    return (
      state.stocks.find((s) => s.name.toLowerCase() === lower) ||
      state.stocks.find((s) => s.name.toLowerCase().includes(lower)) ||
      null
    );
  }

  // =========================================================================
  // Initialization & Events
  // =========================================================================

  async function init() {
    loadHoldings();
    bindControls();
    try {
      const t = Date.now();
      const [metaRes, stocksRes] = await Promise.all([
        fetch(`./data/meta.json?t=${t}`, { cache: "no-store" }),
        fetch(`./data/stocks.json?t=${t}`, { cache: "no-store" }),
      ]);
      if (!metaRes.ok || !stocksRes.ok) throw new Error("시세 데이터를 불러올 수 없습니다.");
      state.meta = await metaRes.json();
      state.stocks = await stocksRes.json();

      state.stockByCode.clear();
      const dlFrag = document.createDocumentFragment();
      for (const s of state.stocks) {
        state.stockByCode.set(s.code, s);
        if (!s.isSpac && !s.isHalted) {
          const opt = document.createElement("option");
          opt.value = `${s.name} (${s.code})`;
          dlFrag.appendChild(opt);
        }
      }
      $("krxStockDatalist").appendChild(dlFrag);

      const sessionTag = detectMarketSession(state.meta.updatedLabel);
      $("sellMetaBadge").textContent =
        `${sessionTag} ${state.meta.updatedLabel} · 전 종목 ${fmtNum(state.meta.totalStocks)}개`;

      state.scannerItems = state.stocks
        .filter((s) => !(s.isSpac || s.isHalted || s.isPreferred) && s.avgTv20Eok >= 5 && s.marketCapEok >= 300)
        .map((s) => evaluateSellSignals(s, null, null));

      renderHoldingsTable();
      applyScannerFilter();

      // Open detail if deep-linked or user has saved holdings
      const urlCode = new URLSearchParams(window.location.search).get("code");
      if (urlCode && state.stockByCode.has(urlCode)) {
        const hIdx = state.holdings.findIndex((h) => h.code === urlCode);
        selectStock(urlCode, hIdx >= 0 ? hIdx : null, false);
      } else if (state.holdings.length > 0 && state.stockByCode.has(state.holdings[0].code)) {
        selectStock(state.holdings[0].code, 0, false);
      }
    } catch (err) {
      $("sellMetaBadge").textContent = "데이터 로드 실패";
      $("sellScannerBody").innerHTML = `<tr><td colspan="7" class="empty-cell">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  function bindControls() {
    document.querySelectorAll("[data-demo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [code, priceStr] = btn.dataset.demo.split(":");
        const stock = state.stockByCode.get(code);
        if (!stock) return;
        const avgPrice = Number(priceStr);
        const existingIdx = state.holdings.findIndex((h) => h.code === code);
        const item = { code, avgPrice, qty: 100, buyDate: "", trailPct: 10 };
        if (existingIdx >= 0) {
          state.holdings[existingIdx] = item;
          saveHoldings();
          renderHoldingsTable();
          selectStock(code, existingIdx, true);
        } else {
          state.holdings.unshift(item);
          saveHoldings();
          renderHoldingsTable();
          selectStock(code, 0, true);
        }
      });
    });

    $("holdingForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const stock = resolveStockInput($("hfQuery").value);
      if (!stock) {
        alert("종목을 찾을 수 없습니다. 정확한 종목명이나 6자리 코드를 입력해 주세요.");
        return;
      }
      const avgPrice = Number($("hfAvgPrice").value);
      if (!avgPrice || avgPrice <= 0) {
        alert("올바른 평단가(원)를 입력해 주세요.");
        return;
      }
      const qty = Number($("hfQty").value) || null;
      const buyDate = $("hfBuyDate").value || "";
      const trailPct = Number($("hfTrailPct").value) || 10;

      const existingIdx = state.holdings.findIndex((h) => h.code === stock.code);
      const entry = { code: stock.code, avgPrice, qty, buyDate, trailPct };
      if (existingIdx >= 0) {
        state.holdings[existingIdx] = entry;
        saveHoldings();
        renderHoldingsTable();
        selectStock(stock.code, existingIdx, true);
      } else {
        state.holdings.unshift(entry);
        saveHoldings();
        renderHoldingsTable();
        selectStock(stock.code, 0, true);
      }
      $("hfQuery").value = "";
      $("hfAvgPrice").value = "";
      $("hfQty").value = "";
    });

    $("holdingsBody").addEventListener("click", (e) => {
      const delBtn = e.target.closest("[data-del-idx]");
      if (delBtn) {
        e.stopPropagation();
        const idx = Number(delBtn.dataset.delIdx);
        state.holdings.splice(idx, 1);
        saveHoldings();
        if (state.selectedHoldingIdx === idx) clearSelectedDetail();
        renderHoldingsTable();
        return;
      }
      const tr = e.target.closest("tr[data-hidx]");
      if (!tr) return;
      const idx = Number(tr.dataset.hidx);
      const h = state.holdings[idx];
      if (h) selectStock(h.code, idx, true);
    });

    // Scanner presets
    $("sellPresetStrip").addEventListener("click", (e) => {
      const btn = e.target.closest(".preset-btn");
      if (!btn) return;
      state.preset = btn.dataset.spreset;
      // Always reset sort to consistent monotonic sellScore desc on preset change
      state.colSort = { col: "sellScore", dir: "desc" };
      $("sellPresetStrip")
        .querySelectorAll(".preset-btn")
        .forEach((b) => b.classList.toggle("active", b === btn));
      state.page = 1;
      applyScannerFilter();
    });

    // Scanner market
    $("sellMarketSeg").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.market = btn.dataset.market;
      $("sellMarketSeg")
        .querySelectorAll(".seg-btn")
        .forEach((b) => b.classList.toggle("active", b === btn));
      state.page = 1;
      applyScannerFilter();
    });

    // Scanner search
    let timer = null;
    $("sellSearchInput").addEventListener("input", (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        state.search = e.target.value.trim().toLowerCase();
        state.page = 1;
        applyScannerFilter();
      }, 120);
    });

    // Clickable scanner table header sort
    $("sellScannerTable").querySelector("thead").addEventListener("click", (e) => {
      if (e.target.closest(".help-tip")) return;
      const th = e.target.closest("th.sortable[data-scol]");
      if (!th) return;
      const col = th.dataset.scol;
      if (state.colSort.col === col) {
        state.colSort.dir = state.colSort.dir === "desc" ? "asc" : "desc";
      } else {
        state.colSort = { col, dir: col === "name" ? "asc" : "desc" };
      }
      state.page = 1;
      applyScannerFilter();
    });

    // Scanner row click + empty reset
    $("sellScannerBody").addEventListener("click", (e) => {
      if (e.target.closest("#btnSellSearchReset")) {
        $("sellSearchInput").value = "";
        state.search = "";
        state.page = 1;
        applyScannerFilter();
        return;
      }
      const tr = e.target.closest("tr[data-code]");
      if (!tr) return;
      const code = tr.dataset.code;
      const hIdx = state.holdings.findIndex((h) => h.code === code);
      selectStock(code, hIdx >= 0 ? hIdx : null, true);
    });

    $("btnSellPrev").addEventListener("click", () => {
      if (state.page > 1) {
        state.page -= 1;
        renderScannerTable();
      }
    });
    $("btnSellNext").addEventListener("click", () => {
      const totalPages = Math.max(1, Math.ceil(state.filteredScanner.length / PAGE_SIZE));
      if (state.page < totalPages) {
        state.page += 1;
        renderScannerTable();
      }
    });

    $("sdChartRanges").addEventListener("click", (e) => {
      const btn = e.target.closest(".mini-btn");
      if (!btn) return;
      state.chartDays = Number(btn.dataset.days);
      $("sdChartRanges")
        .querySelectorAll(".mini-btn")
        .forEach((b) => b.classList.toggle("active", b === btn));
      if (state.selectedCode && activeCandles) {
        const stock = state.stockByCode.get(state.selectedCode);
        const holding =
          state.selectedHoldingIdx != null ? state.holdings[state.selectedHoldingIdx] : null;
        renderSellChart(evaluateSellSignals(stock, holding, activeCandles), activeCandles);
      }
    });

    [
      ["sdTogLines", "showLines"],
      ["sdTogMa20", "showMa20"],
      ["sdTogMa60", "showMa60"],
    ].forEach(([id, key]) => {
      $(id).addEventListener("change", (e) => {
        state[key] = e.target.checked;
        if (state.selectedCode && activeCandles) {
          const stock = state.stockByCode.get(state.selectedCode);
          const holding =
            state.selectedHoldingIdx != null ? state.holdings[state.selectedHoldingIdx] : null;
          renderSellChart(evaluateSellSignals(stock, holding, activeCandles), activeCandles);
        }
      });
    });
  }

  // =========================================================================
  // Rendering
  // =========================================================================

  function renderHoldingsTable() {
    if (state.holdings.length === 0) {
      $("holdingsEmpty").classList.remove("hidden");
      $("holdingsTableWrap").classList.add("hidden");
      return;
    }
    $("holdingsEmpty").classList.add("hidden");
    $("holdingsTableWrap").classList.remove("hidden");

    const rows = state.holdings
      .map((h, idx) => {
        const stock = state.stockByCode.get(h.code);
        if (!stock) return "";
        const shardObj = state.shardCache.get(stock.shard);
        const candles = shardObj ? shardObj[stock.code] : null;
        const ev = evaluateSellSignals(stock, h, candles);
        const vMeta = VERDICT_META[ev.verdictKey] || VERDICT_META.hold;
        const pnlCls = ev.pnlPct > 0 ? "text-up" : ev.pnlPct < 0 ? "text-down" : "";
        const scoreCls =
          ev.sellScore >= 60 ? "score-low" : ev.sellScore >= 38 ? "score-mid" : "score-high";
        const selCls =
          state.selectedCode === stock.code && state.selectedHoldingIdx === idx ? "selected" : "";

        return `
          <tr data-hidx="${idx}" class="${selCls}">
            <td class="sticky-col">
              <div class="stock-name-cell">
                <div class="stock-name-top">
                  <span class="mkt-tag mkt-${stock.market}">${stock.market === "KOSPI" ? "KP" : "KQ"}</span>
                  <span class="stock-name">${escapeHtml(stock.name)}</span>
                </div>
                <div class="stock-meta-sub"><span>${stock.code}${h.qty ? ` · ${fmtNum(h.qty)}주` : ""}</span></div>
              </div>
            </td>
            <td class="num">
              <div>평단 ${fmtNum(h.avgPrice)}원</div>
              <div class="sup-sub">현재 ${fmtNum(stock.close)}원</div>
            </td>
            <td class="num">
              <div class="${pnlCls}" style="font-weight:700;">${fmtPct(ev.pnlPct)}</div>
              <div class="sup-sub ${pnlCls}">${ev.pnlWon != null ? `${ev.pnlWon >= 0 ? "+" : ""}${fmtNum(ev.pnlWon)}원` : "-"}</div>
            </td>
            <td class="num"><span class="signal-badge ${vMeta.cls}">${vMeta.label}</span></td>
            <td class="num text-down">${fmtNum(ev.stopLoss)}원</td>
            <td class="num" style="color:#c4b5fd;">${fmtNum(ev.trailingStop)}원<div class="sup-sub">고점 -${ev.trailPct}%</div></td>
            <td class="num">
              <div class="text-up">1차 ${fmtNum(ev.take1)}원</div>
              <div class="sup-sub text-amber">2차 ${fmtNum(ev.take2)}원</div>
            </td>
            <td class="num"><span class="score-pill ${scoreCls}">${ev.sellScore}</span></td>
            <td class="num"><button type="button" class="del-btn" data-del-idx="${idx}">삭제</button></td>
          </tr>`;
      })
      .join("");

    $("holdingsBody").innerHTML = rows;
  }

  function updatePresetCounts() {
    const mktItems = state.scannerItems.filter(
      (ev) => state.market === "ALL" || ev.stock.market === state.market
    );
    const counts = {
      overheat: mktItems.filter((ev) => ev.flags.overheat).length,
      guru_overvalued: mktItems.filter((ev) => ev.flags.guruOvervalued).length,
      trend_break: mktItems.filter((ev) => ev.flags.trendBreak).length,
      dual_sell: mktItems.filter((ev) => ev.flags.dualSellWeak).length,
      all_sell_risk: mktItems.length,
    };
    $("sellPresetStrip")
      .querySelectorAll(".preset-btn[data-spreset]")
      .forEach((btn) => {
        const key = btn.dataset.spreset;
        btn.textContent = `${PRESET_LABELS[key] || key} (${fmtNum(counts[key] ?? 0)})`;
        btn.classList.toggle("active", !state.search && key === state.preset);
      });
  }

  function renderHeaderSortIndicators() {
    $("sellScannerTable")
      .querySelectorAll("thead th.sortable")
      .forEach((th) => {
        const existing = th.querySelector(".sort-arrow");
        if (existing) existing.remove();
        const isActive = th.dataset.scol === state.colSort.col;
        th.classList.toggle("sort-active", isActive);
        if (isActive) {
          const span = document.createElement("span");
          span.className = "sort-arrow";
          span.textContent = state.colSort.dir === "desc" ? "▼" : "▲";
          th.appendChild(span);
        }
      });
  }

  function compareScannerItems(a, b) {
    const { col, dir } = state.colSort;
    const mul = dir === "asc" ? 1 : -1;
    let diff = 0;

    switch (col) {
      case "name":
        diff = a.stock.name.localeCompare(b.stock.name, "ko-KR");
        break;
      case "close":
        diff = (a.stock.close || 0) - (b.stock.close || 0);
        break;
      case "rsi14":
        diff = (a.stock.rsi14 ?? -1) - (b.stock.rsi14 ?? -1);
        break;
      case "distMa20Pct":
        diff = (a.stock.distMa20Pct ?? -999) - (b.stock.distMa20Pct ?? -999);
        break;
      case "posPct":
        diff = (a.stock.posPct ?? -1) - (b.stock.posPct ?? -1);
        break;
      case "sellScore":
      default:
        diff = a.sellScore - b.sellScore;
        break;
    }

    if (diff !== 0) return diff * mul;
    return (b.stock.rsi14 ?? 0) - (a.stock.rsi14 ?? 0) || b.stock.avgTv20Eok - a.stock.avgTv20Eok;
  }

  function applyScannerFilter() {
    updatePresetCounts();

    const q = state.search;
    const hasSearch = q.length > 0;

    let list = state.scannerItems.filter((ev) => {
      const s = ev.stock;
      if (state.market !== "ALL" && s.market !== state.market) return false;
      if (hasSearch) {
        return s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q);
      }
      if (state.preset === "overheat") return ev.flags.overheat;
      if (state.preset === "guru_overvalued") return ev.flags.guruOvervalued;
      if (state.preset === "trend_break") return ev.flags.trendBreak;
      if (state.preset === "dual_sell") return ev.flags.dualSellWeak;
      return true;
    });

    list.sort(compareScannerItems);
    state.filteredScanner = list;

    if (list.length === 0 && state.selectedHoldingIdx == null && state.selectedCode != null) {
      clearSelectedDetail();
    }

    const sortLabel = SORT_LABELS[state.colSort.col] || "매도점수";
    const dirLabel = state.colSort.dir === "desc" ? "높은순 ▼" : "낮은순 ▲";
    const scopeLabel = hasSearch
      ? `검색어 "${escapeHtml(state.search)}"`
      : PRESET_LABELS[state.preset] || state.preset;
    $("sellStatusBar").innerHTML = `
      <span>현재 표시: <b>${scopeLabel}</b> (${fmtNum(list.length)}종목)</span>
      <span>정렬 기준: <b>${sortLabel} ${dirLabel}</b> (열 제목 클릭으로 변경)</span>
    `;

    renderHeaderSortIndicators();
    renderScannerTable();
  }

  function renderScannerTable() {
    const total = state.filteredScanner.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * PAGE_SIZE;
    const slice = state.filteredScanner.slice(start, start + PAGE_SIZE);

    $("sellPageInfo").textContent =
      total === 0
        ? "해당 조건의 종목이 없습니다"
        : `총 ${fmtNum(total)}종목 중 ${start + 1}–${Math.min(start + PAGE_SIZE, total)} 표시 (${state.page}/${totalPages} 페이지)`;
    $("btnSellPrev").disabled = state.page <= 1;
    $("btnSellNext").disabled = state.page >= totalPages;

    if (!slice.length) {
      $("sellScannerBody").innerHTML = `
        <tr>
          <td colspan="7" class="empty-cell">
            <div>조건에 해당하는 종목이 없습니다.</div>
            ${state.search ? `<button type="button" id="btnSellSearchReset" class="bt-run-btn" style="margin-top:8px;">검색 초기화</button>` : ""}
          </td>
        </tr>`;
      return;
    }

    $("sellScannerBody").innerHTML = slice
      .map((ev) => {
        const s = ev.stock;
        const chgCls = s.changePct > 0 ? "text-up" : s.changePct < 0 ? "text-down" : "";
        const vMeta = VERDICT_META[ev.verdictKey] || VERDICT_META.hold;
        const selCls = s.code === state.selectedCode ? "selected" : "";
        const scoreCls =
          ev.sellScore >= 55 ? "sig-take_profit" : ev.sellScore >= 35 ? "sig-caution" : "sig-watch";

        return `
          <tr data-code="${s.code}" class="${selCls}">
            <td class="sticky-col">
              <div class="stock-name-cell">
                <div class="stock-name-top">
                  <span class="mkt-tag mkt-${s.market}">${s.market === "KOSPI" ? "KP" : "KQ"}</span>
                  <span class="stock-name">${escapeHtml(s.name)}</span>
                </div>
                <div class="stock-meta-sub"><span>${s.code} · ${ev.reasons.slice(0, 2).join("·") || "점검"}</span></div>
              </div>
            </td>
            <td class="num">
              <div class="price-main">${fmtNum(s.close)}원</div>
              <div class="price-sub ${chgCls}">${fmtPct(s.changePct)}</div>
            </td>
            <td class="num ${s.rsi14 >= 70 ? "text-up" : ""}">${s.rsi14 != null ? s.rsi14.toFixed(0) : "-"}</td>
            <td class="num ${s.distMa20Pct >= 15 ? "text-up" : s.distMa20Pct < 0 ? "text-down" : ""}">${fmtPct(s.distMa20Pct)}</td>
            <td class="num">${s.posPct.toFixed(0)}%</td>
            <td class="num"><span class="signal-badge ${vMeta.cls}">${vMeta.label}</span></td>
            <td class="num"><span class="signal-badge ${scoreCls}">${ev.sellScore}</span></td>
          </tr>`;
      })
      .join("");
  }

  async function loadCandles(stock) {
    if (!state.shardCache.has(stock.shard)) {
      const shardName = String(stock.shard).padStart(2, "0");
      const res = await fetch(`./data/charts/shard_${shardName}.json?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`shard_${shardName} HTTP ${res.status}`);
      state.shardCache.set(stock.shard, await res.json());
    }
    return state.shardCache.get(stock.shard)[stock.code] || [];
  }

  async function selectStock(code, holdingIdx = null, userInitiated = false) {
    const stock = state.stockByCode.get(code);
    if (!stock) return;

    // Immediately destroy previous chart before awaiting new shard load
    destroyChart();

    state.selectedCode = code;
    state.selectedHoldingIdx = holdingIdx;

    renderHoldingsTable();
    renderScannerTable();

    $("sellDetailEmpty").classList.add("hidden");
    $("sellDetailContent").classList.remove("hidden");

    const holding = holdingIdx != null ? state.holdings[holdingIdx] : null;
    renderInspectorDetails(evaluateSellSignals(stock, holding, null));

    if (userInitiated && window.innerWidth <= 1280) {
      $("sellDetailPanel").scrollIntoView({ behavior: "smooth", block: "start" });
    }

    $("sdChartLoading").classList.remove("hidden");
    try {
      const candles = await loadCandles(stock);
      if (state.selectedCode !== code) return;
      activeCandles = candles;
      const ev = evaluateSellSignals(stock, holding, candles);
      renderInspectorDetails(ev);
      renderHoldingsTable();
      renderSellChart(ev, candles);
    } catch (err) {
      if (state.selectedCode !== code) return;
      $("sdChartContainer").innerHTML = `<div class="chart-loading">차트 로드 실패 (${escapeHtml(err.message)})</div>`;
    } finally {
      if (state.selectedCode === code) {
        $("sdChartLoading").classList.add("hidden");
      }
    }
  }

  function renderInspectorDetails(ev) {
    const s = ev.stock;
    const mktEl = $("sdMarket");
    mktEl.textContent = s.market;
    mktEl.className = `market-badge mkt-${s.market}`;
    $("sdName").textContent = s.name;
    $("sdCode").textContent = `${s.code}.${s.market === "KOSPI" ? "KS" : "KQ"}`;

    $("sdPrice").textContent = fmtWon(s.close);
    const chgEl = $("sdChange");
    chgEl.textContent =
      ev.pnlPct != null
        ? `당일 ${fmtPct(s.changePct)} · 내 수익률 ${fmtPct(ev.pnlPct)}`
        : `당일 ${fmtPct(s.changePct)} · RSI ${s.rsi14 ?? "-"}`;
    chgEl.className = `detail-change ${
      (ev.pnlPct ?? s.changePct) > 0 ? "text-up" : (ev.pnlPct ?? s.changePct) < 0 ? "text-down" : ""
    }`;

    $("sdTags").innerHTML =
      ev.reasons.map((r) => `<span class="guru-mini">${escapeHtml(r)}</span>`).join("") ||
      `<span class="pattern-mini">매도 경계 낮음</span>`;

    const vMeta = VERDICT_META[ev.verdictKey] || VERDICT_META.hold;
    const vb = $("sdVerdictBadge");
    vb.textContent = vMeta.label;
    vb.className = `signal-badge ${vMeta.cls}`;
    $("sdSellScore").textContent = `매도 위험도 ${ev.sellScore} / 100`;
    $("sdVerdictDesc").textContent = ev.verdictDesc;

    $("sdAvgBadge").textContent = ev.avgPrice
      ? `내 평단가 ${fmtWon(ev.avgPrice)} (${fmtPct(ev.pnlPct)})`
      : "평단가 미입력 (위에서 보유종목 추가 가능)";

    const t1Pct = ((ev.take1 - s.close) / Math.max(1, s.close)) * 100;
    const t2Pct = ((ev.take2 - s.close) / Math.max(1, s.close)) * 100;
    const trPct = ((ev.trailingStop - s.close) / Math.max(1, s.close)) * 100;
    const slPct = ((ev.stopLoss - s.close) / Math.max(1, s.close)) * 100;

    $("sdTake1").textContent = fmtWon(ev.take1);
    $("sdTake1Sub").textContent =
      s.close >= ev.take1 ? "1차 익절가 도달 (절반 익절 권장)" : `현재가 대비 ${fmtPct(t1Pct)}`;
    $("sdTake2").textContent = fmtWon(ev.take2);
    $("sdTake2Sub").textContent =
      s.close >= ev.take2 ? "2차 목표가 도달 (전량/추가 익절)" : `현재가 대비 ${fmtPct(t2Pct)}`;
    $("sdTrail").textContent = fmtWon(ev.trailingStop);
    $("sdTrailSub").textContent = `${ev.peakBasis} ${fmtNum(ev.peakPrice)}원 대비 -${ev.trailPct}% (${fmtPct(trPct)})`;

    $("sdStop").textContent = fmtWon(ev.stopLoss);
    if (ev.avgPrice) {
      $("sdStopLabel").textContent = "기계적 손절선 (평단가 -8% 기준)";
      $("sdStopSub").textContent = `평단가 대비 -8.0% · 현재가 대비 ${fmtPct(slPct)}`;
    } else {
      const supBase = s.action?.buyLow ?? s.supLow;
      const slVsSup = supBase > 0 ? ((ev.stopLoss - supBase) / supBase) * 100 : -7.0;
      $("sdStopLabel").textContent = "기계적 손절선 (지지하단 -7% 기준)";
      $("sdStopSub").textContent = `지지하단 대비 ${slVsSup.toFixed(1)}% · 현재가 대비 ${fmtPct(slPct)}`;
    }

    const trigCount = ev.checks.filter((c) => c.status === "sell").length;
    const warnCount = ev.checks.filter((c) => c.status === "warn").length;
    $("sdCheckSummary").textContent = `매도신호 ${trigCount}개 · 주의 ${warnCount}개 / 총 6항목`;

    $("sdChecklist").innerHTML = ev.checks
      .map((c) => {
        const cls = c.status === "sell" ? "triggered" : c.status === "warn" ? "warn" : "";
        const tagCls = c.status === "sell" ? "tag-sell" : c.status === "warn" ? "tag-warn" : "tag-ok";
        const tagTxt = c.status === "sell" ? "매도 신호" : c.status === "warn" ? "주의" : "양호";
        return `
          <div class="sell-check-item ${cls}">
            <div class="sell-check-left">
              <div class="sell-check-title">${escapeHtml(c.title)}</div>
              <div class="sell-check-detail">${escapeHtml(c.detail)}</div>
            </div>
            <span class="sell-check-tag ${tagCls}">${tagTxt}</span>
          </div>`;
      })
      .join("");

    $("sdExtLinks").innerHTML = `
      <a class="ext-btn" href="./index.html?code=${s.code}">매수 차트 보기</a>
      <a class="ext-btn" href="https://finance.naver.com/item/main.naver?code=${s.code}" target="_blank" rel="noopener noreferrer">네이버 증권</a>
      <a class="ext-btn" href="https://finance.naver.com/item/news.naver?code=${s.code}" target="_blank" rel="noopener noreferrer">뉴스·공시</a>
      <a class="ext-btn" href="https://dart.fss.or.kr/dsab007/main.do?option=corp&textCrpNm=${encodeURIComponent(s.name)}" target="_blank" rel="noopener noreferrer">DART 공시</a>
    `;
  }

  function renderSellChart(ev, candles) {
    const container = $("sdChartContainer");
    if (chartResizeObserver) {
      chartResizeObserver.disconnect();
      chartResizeObserver = null;
    }
    if (chartInstance) {
      chartInstance.remove();
      chartInstance = null;
    }
    container.innerHTML = "";

    if (!candles || !candles.length || typeof window.LightweightCharts === "undefined") {
      container.innerHTML = `<div class="chart-loading">차트를 표시할 수 없습니다.</div>`;
      return;
    }

    const sliced = candles.slice(-state.chartDays);
    const chart = window.LightweightCharts.createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight || 300,
      layout: { background: { color: "#0d131f" }, textColor: "#94a3b8", fontSize: 11 },
      grid: {
        vertLines: { color: "rgba(148, 163, 184, 0.08)" },
        horzLines: { color: "rgba(148, 163, 184, 0.08)" },
      },
      rightPriceScale: {
        borderColor: "rgba(148, 163, 184, 0.16)",
        scaleMargins: { top: 0.08, bottom: 0.22 },
      },
      timeScale: { borderColor: "rgba(148, 163, 184, 0.16)", timeVisible: false },
      localization: { priceFormatter: (p) => `${Math.round(p).toLocaleString("ko-KR")}` },
    });
    chartInstance = chart;

    const candleSeries = chart.addCandlestickSeries({
      upColor: "#f04452",
      downColor: "#3182f6",
      borderUpColor: "#f04452",
      borderDownColor: "#3182f6",
      wickUpColor: "#f04452",
      wickDownColor: "#3182f6",
    });
    candleSeries.setData(
      sliced.map((r) => ({
        time: formatYmd(r[0]),
        open: r[1],
        high: r[2],
        low: r[3],
        close: r[4],
      }))
    );

    const volSeries = chart.addHistogramSeries({ priceFormat: { type: "volume" }, priceScaleId: "" });
    volSeries.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    volSeries.setData(
      sliced.map((r) => ({
        time: formatYmd(r[0]),
        value: r[5],
        color: r[4] >= r[1] ? "rgba(240, 68, 82, 0.3)" : "rgba(49, 130, 246, 0.3)",
      }))
    );

    const firstDate = formatYmd(sliced[0][0]);
    const addMa = (period, color, enabled) => {
      if (!enabled) return;
      const ma = calcSeriesSMA(candles, period).filter((d) => d.time >= firstDate);
      if (!ma.length) return;
      const s = chart.addLineSeries({
        color,
        lineWidth: 1.5,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      s.setData(ma);
    };
    addMa(20, "#f59e0b", state.showMa20);
    addMa(60, "#38bdf8", state.showMa60);

    if (state.showLines) {
      const LS = window.LightweightCharts.LineStyle;
      if (ev.avgPrice) {
        candleSeries.createPriceLine({
          price: ev.avgPrice,
          color: "#f8fafc",
          lineWidth: 1,
          lineStyle: LS.Dashed,
          axisLabelVisible: true,
          title: "내 평단가",
        });
      }
      candleSeries.createPriceLine({
        price: ev.take1,
        color: "#f04452",
        lineWidth: 1,
        lineStyle: LS.Dashed,
        axisLabelVisible: true,
        title: "1차 익절",
      });
      candleSeries.createPriceLine({
        price: ev.take2,
        color: "#f59e0b",
        lineWidth: 1,
        lineStyle: LS.Dotted,
        axisLabelVisible: true,
        title: "2차 익절",
      });
      candleSeries.createPriceLine({
        price: ev.trailingStop,
        color: "#a78bfa",
        lineWidth: 2,
        lineStyle: LS.Solid,
        axisLabelVisible: true,
        title: "트레일링",
      });
      candleSeries.createPriceLine({
        price: ev.stopLoss,
        color: "#3182f6",
        lineWidth: 1,
        lineStyle: LS.Solid,
        axisLabelVisible: true,
        title: "손절선",
      });
    }

    chart.timeScale().fitContent();

    chartResizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (chartInstance && entry.contentRect.width > 0) {
          chartInstance.applyOptions({
            width: Math.floor(entry.contentRect.width),
            height: Math.floor(entry.contentRect.height) || 300,
          });
        }
      }
    });
    chartResizeObserver.observe(container);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
