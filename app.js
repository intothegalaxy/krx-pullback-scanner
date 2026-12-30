(() => {
  "use strict";

  const PAGE_SIZE = 50;

  const PATTERN_META = {
    bottom_support: { label: "바닥 지지 근접", cls: "pattern-bottom_support" },
    early_rebound: { label: "초기 반등", cls: "pattern-early_rebound" },
    pullback_shelf: { label: "지지대 눌림", cls: "pattern-pullback_shelf" },
    oversold_rsi: { label: "RSI 과매도", cls: "pattern-oversold_rsi" },
    vcp_breakout: { label: "VCP 돌파", cls: "pattern-vcp" },
    shrink_pullback: { label: "거래량감소 눌림", cls: "pattern-shrink" },
    bottom_volume: { label: "바닥 거래량급증", cls: "pattern-bvol" },
    bollinger_squeeze: { label: "볼린저 스퀴즈", cls: "pattern-bsqz" },
    other: { label: "일반", cls: "" },
  };

  const GURU_META = {
    graham: { short: "그레이엄", full: "벤저민 그레이엄" },
    lynch: { short: "린치", full: "피터 린치" },
    buffett: { short: "버핏", full: "워렌 버핏" },
    oneil: { short: "오닐", full: "오닐·와인스타인" },
  };

  const SIGNAL_META = {
    strong_buy: { label: "적극 매수권", cls: "sig-strong_buy" },
    buy_zone: { label: "분할 매수 관심", cls: "sig-buy_zone" },
    watch: { label: "보유·눌림 대기", cls: "sig-watch" },
    take_profit: { label: "1차 익절 고려", cls: "sig-take_profit" },
    caution: { label: "리스크 주의", cls: "sig-caution" },
  };

  const PRESETS = {
    recommended: {
      market: "ALL",
      minDrawdown: 35,
      maxFromLow: 60,
      minAvgTv: 10,
      minMcap: 500,
      maxRsi: 100,
      tag: null,
      guru: null,
      signal: null,
      sort: "score_desc",
    },
    bottom_support: {
      market: "ALL",
      minDrawdown: 40,
      maxFromLow: 25,
      minAvgTv: 5,
      minMcap: 300,
      maxRsi: 100,
      tag: "bottom_support",
      guru: null,
      signal: null,
      sort: "fromlow_asc",
    },
    early_rebound: {
      market: "ALL",
      minDrawdown: 45,
      maxFromLow: 65,
      minAvgTv: 10,
      minMcap: 500,
      maxRsi: 100,
      tag: "early_rebound",
      guru: null,
      signal: null,
      sort: "score_desc",
    },
    pullback_shelf: {
      market: "ALL",
      minDrawdown: 35,
      maxFromLow: 70,
      minAvgTv: 10,
      minMcap: 500,
      maxRsi: 100,
      tag: "pullback_shelf",
      guru: null,
      signal: null,
      sort: "sup_asc",
    },
    oversold_rsi: {
      market: "ALL",
      minDrawdown: 30,
      maxFromLow: 100,
      minAvgTv: 5,
      minMcap: 300,
      maxRsi: 36,
      tag: "oversold_rsi",
      guru: null,
      signal: null,
      flowRule: null,
      sort: "rsi_asc",
    },
    vcp_breakout: {
      market: "ALL",
      minDrawdown: 0,
      maxFromLow: 200,
      minAvgTv: 5,
      minMcap: 300,
      maxRsi: 100,
      tag: "vcp_breakout",
      guru: null,
      signal: null,
      flowRule: null,
      sort: "score_desc",
    },
    shrink_pullback: {
      market: "ALL",
      minDrawdown: 0,
      maxFromLow: 200,
      minAvgTv: 5,
      minMcap: 300,
      maxRsi: 100,
      tag: "shrink_pullback",
      guru: null,
      signal: null,
      flowRule: null,
      sort: "score_desc",
    },
    bottom_volume: {
      market: "ALL",
      minDrawdown: 0,
      maxFromLow: 200,
      minAvgTv: 5,
      minMcap: 300,
      maxRsi: 100,
      tag: "bottom_volume",
      guru: null,
      signal: null,
      flowRule: null,
      sort: "volratio_desc",
    },
    bollinger_squeeze: {
      market: "ALL",
      minDrawdown: 0,
      maxFromLow: 200,
      minAvgTv: 5,
      minMcap: 300,
      maxRsi: 100,
      tag: "bollinger_squeeze",
      guru: null,
      signal: null,
      flowRule: null,
      sort: "score_desc",
    },
    graham: {
      market: "ALL",
      minDrawdown: 0,
      maxFromLow: 200,
      minAvgTv: 3,
      minMcap: 500,
      maxRsi: 100,
      tag: null,
      guru: "graham",
      signal: null,
      sort: "graham_desc",
    },
    lynch: {
      market: "ALL",
      minDrawdown: 0,
      maxFromLow: 200,
      minAvgTv: 5,
      minMcap: 500,
      maxRsi: 100,
      tag: null,
      guru: "lynch",
      signal: null,
      sort: "peg_asc",
    },
    buffett: {
      market: "ALL",
      minDrawdown: 0,
      maxFromLow: 200,
      minAvgTv: 5,
      minMcap: 500,
      maxRsi: 100,
      tag: null,
      guru: "buffett",
      signal: null,
      sort: "roe_desc",
    },
    oneil: {
      market: "ALL",
      minDrawdown: 30,
      maxFromLow: 70,
      minAvgTv: 10,
      minMcap: 500,
      maxRsi: 100,
      tag: null,
      guru: "oneil",
      signal: null,
      sort: "score_desc",
    },
    strong_buy: {
      market: "ALL",
      minDrawdown: 25,
      maxFromLow: 60,
      minAvgTv: 5,
      minMcap: 500,
      maxRsi: 100,
      tag: null,
      guru: null,
      signal: "strong_buy",
      sort: "rr_desc",
    },
    take_profit: {
      market: "ALL",
      minDrawdown: 0,
      maxFromLow: 200,
      minAvgTv: 10,
      minMcap: 500,
      maxRsi: 100,
      tag: null,
      guru: null,
      signal: "take_profit",
      flowRule: null,
      sort: "change_desc",
    },
    foreign_3d: {
      market: "ALL",
      minDrawdown: 0,
      maxFromLow: 200,
      minAvgTv: 5,
      minMcap: 300,
      maxRsi: 100,
      tag: null,
      guru: null,
      signal: null,
      flowRule: "foreign_3d",
      sort: "fstreak_desc",
    },
    inst_3d: {
      market: "ALL",
      minDrawdown: 0,
      maxFromLow: 200,
      minAvgTv: 5,
      minMcap: 300,
      maxRsi: 100,
      tag: null,
      guru: null,
      signal: null,
      flowRule: "inst_3d",
      sort: "istreak_desc",
    },
    dual_3d: {
      market: "ALL",
      minDrawdown: 0,
      maxFromLow: 200,
      minAvgTv: 5,
      minMcap: 300,
      maxRsi: 100,
      tag: null,
      guru: null,
      signal: null,
      flowRule: "dual_3d",
      sort: "flow5d_desc",
    },
    streak_5d: {
      market: "ALL",
      minDrawdown: 0,
      maxFromLow: 200,
      minAvgTv: 5,
      minMcap: 300,
      maxRsi: 100,
      tag: null,
      guru: null,
      signal: null,
      flowRule: "streak_5d",
      sort: "flow5d_desc",
    },
    all: {
      market: "ALL",
      minDrawdown: 0,
      maxFromLow: 200,
      minAvgTv: 0,
      minMcap: 0,
      maxRsi: 100,
      tag: null,
      guru: null,
      signal: null,
      flowRule: null,
      sort: "score_desc",
    },
  };

  const state = {
    meta: null,
    stocks: [],
    stockByCode: new Map(),
    newsMap: {},
    flowsMap: {},
    shardCache: new Map(),
    filtered: [],
    page: 1,
    selectedCode: null,
    activePreset: "recommended",
    requiredTag: null,
    requiredGuru: null,
    requiredSignal: null,
    requiredFlow: null,
    market: "ALL",
    search: "",
    minDrawdown: 35,
    maxFromLow: 60,
    minAvgTv: 10,
    minMcap: 500,
    maxRsi: 100,
    noSpac: true,
    noHalted: true,
    noPref: true,
    onlyNews: false,
    sort: "score_desc",
    chartDays: 250,
    showSupport: true,
    showTargets: true,
    showMa20: true,
    showMa60: true,
    showMa120: false,
    flowTab: "daily",
  };

  let chartInstance = null;
  let chartResizeObserver = null;
  let activeCandles = null;

  const $ = (id) => document.getElementById(id);

  // Formatters
  const fmtNum = (n) =>
    n == null || Number.isNaN(n) ? "-" : Math.round(n).toLocaleString("ko-KR");
  const fmtWon = (n) => (n == null ? "-" : `${Math.round(n).toLocaleString("ko-KR")}원`);
  const fmtPct = (n, showPlus = true) => {
    if (n == null || Number.isNaN(n)) return "-";
    const sign = showPlus && n > 0 ? "+" : "";
    return `${sign}${Number(n).toFixed(1)}%`;
  };
  const fmtEok = (eok) => {
    if (eok == null || Number.isNaN(eok)) return "-";
    if (eok >= 10000) return `${(eok / 10000).toFixed(1)}조`;
    if (eok >= 100) return `${Math.round(eok).toLocaleString("ko-KR")}억`;
    return `${Number(eok).toFixed(1)}억`;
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

  function calcSeriesSMA(candles, period) {
    const out = [];
    let sum = 0;
    for (let i = 0; i < candles.length; i++) {
      sum += candles[i][4];
      if (i >= period) sum -= candles[i - period][4];
      if (i >= period - 1) {
        out.push({
          time: formatYmd(candles[i][0]),
          value: Math.round(sum / period),
        });
      }
    }
    return out;
  }

  async function init() {
    bindControls();
    try {
      const t = Date.now();
      const [metaRes, stocksRes, newsRes, flowsRes] = await Promise.all([
        fetch(`./data/meta.json?t=${t}`, { cache: "no-store" }),
        fetch(`./data/stocks.json?t=${t}`, { cache: "no-store" }),
        fetch(`./data/news.json?t=${t}`, { cache: "no-store" }),
        fetch(`./data/flows.json?t=${t}`, { cache: "no-store" }),
      ]);
      if (!metaRes.ok || !stocksRes.ok) {
        throw new Error(
          "데이터 파일을 불러올 수 없습니다. scripts/scan_krx.py를 실행해 데이터를 생성하세요."
        );
      }
      state.meta = await metaRes.json();
      state.stocks = await stocksRes.json();
      state.newsMap = newsRes.ok ? await newsRes.json() : {};
      state.flowsMap = flowsRes.ok ? await flowsRes.json() : {};

      state.stockByCode.clear();
      for (const s of state.stocks) {
        state.stockByCode.set(s.code, s);
      }

      renderMeta();
      applyPreset("recommended");

      const urlCode = new URLSearchParams(window.location.search).get("code");
      if (urlCode && state.stockByCode.has(urlCode)) {
        selectStock(urlCode);
      } else if (state.filtered.length > 0) {
        selectStock(state.filtered[0].code);
      }
    } catch (err) {
      $("metaBadge").textContent = "데이터 로드 실패";
      $("stockTableBody").innerHTML = `
        <tr>
          <td colspan="9" class="empty-cell">
            ${escapeHtml(err.message)}
          </td>
        </tr>`;
    }
  }

  function renderMeta() {
    if (!state.meta) return;
    const fundTxt = state.meta.fundamentalsCount
      ? ` · 재무 ${fmtNum(state.meta.fundamentalsCount)}`
      : "";
    $("metaBadge").textContent =
      `기준: ${state.meta.updatedLabel} · ${fmtNum(state.meta.totalStocks)}종목${fundTxt}`;
  }

  function bindControls() {
    // Both preset rows
    document.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyPreset(btn.dataset.preset);
      });
    });

    // Quick jumps
    document.querySelectorAll(".chip-link").forEach((btn) => {
      btn.addEventListener("click", () => {
        const code = btn.dataset.jump;
        if (state.stockByCode.has(code)) {
          selectStock(code);
          $("detailPanel").scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      });
    });

    // Market segmented
    $("marketSegmented").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.market = btn.dataset.market;
      syncControlsFromState();
      applyFiltersAndRender();
    });

    // Search
    let searchTimer = null;
    $("searchInput").addEventListener("input", (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.search = e.target.value.trim().toLowerCase();
        state.page = 1;
        applyFiltersAndRender();
      }, 120);
    });

    // Sliders
    const sliderBindings = [
      ["drawdownSlider", "minDrawdown"],
      ["fromLowSlider", "maxFromLow"],
      ["avgTvSlider", "minAvgTv"],
      ["mcapSlider", "minMcap"],
      ["rsiSlider", "maxRsi"],
    ];
    for (const [elId, key] of sliderBindings) {
      $(elId).addEventListener("input", (e) => {
        state[key] = Number(e.target.value);
        state.activePreset = null;
        state.requiredTag = null;
        state.requiredGuru = null;
        state.requiredSignal = null;
        state.requiredFlow = null;
        state.page = 1;
        syncControlsFromState();
        applyFiltersAndRender();
      });
    }

    // Checkboxes
    const chkBindings = [
      ["chkNoSpac", "noSpac"],
      ["chkNoHalted", "noHalted"],
      ["chkNoPref", "noPref"],
      ["chkOnlyNews", "onlyNews"],
    ];
    for (const [elId, key] of chkBindings) {
      $(elId).addEventListener("change", (e) => {
        state[key] = e.target.checked;
        state.page = 1;
        applyFiltersAndRender();
      });
    }

    // Sort
    $("sortSelect").addEventListener("change", (e) => {
      state.sort = e.target.value;
      state.page = 1;
      applyFiltersAndRender();
    });

    // Reset
    $("btnReset").addEventListener("click", () => {
      state.search = "";
      $("searchInput").value = "";
      state.noSpac = true;
      state.noHalted = true;
      state.noPref = true;
      state.onlyNews = false;
      applyPreset("recommended");
    });

    // CSV
    $("btnCsv").addEventListener("click", exportCsv);

    // Pagination
    $("btnPrevPage").addEventListener("click", () => {
      if (state.page > 1) {
        state.page -= 1;
        renderTable();
      }
    });
    $("btnNextPage").addEventListener("click", () => {
      const totalPages = Math.max(1, Math.ceil(state.filtered.length / PAGE_SIZE));
      if (state.page < totalPages) {
        state.page += 1;
        renderTable();
      }
    });

    // Table row click
    $("stockTableBody").addEventListener("click", (e) => {
      const tr = e.target.closest("tr[data-code]");
      if (!tr) return;
      selectStock(tr.dataset.code);
    });

    // Chart range switcher
    $("chartRanges").addEventListener("click", (e) => {
      const btn = e.target.closest(".mini-btn");
      if (!btn) return;
      state.chartDays = Number(btn.dataset.days);
      document.querySelectorAll("#chartRanges .mini-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      if (state.selectedCode && activeCandles) {
        renderChart(state.stockByCode.get(state.selectedCode), activeCandles);
      }
    });

    // Chart overlay toggles
    const togBindings = [
      ["togSupport", "showSupport"],
      ["togTargets", "showTargets"],
      ["togMa20", "showMa20"],
      ["togMa60", "showMa60"],
      ["togMa120", "showMa120"],
    ];
    for (const [elId, key] of togBindings) {
      $(elId).addEventListener("change", (e) => {
        state[key] = e.target.checked;
        if (state.selectedCode && activeCandles) {
          renderChart(state.stockByCode.get(state.selectedCode), activeCandles);
        }
      });
    }

    // Flow chart tabs (daily / volume / cum)
    const flowTabsEl = $("flowChartTabs");
    if (flowTabsEl) {
      flowTabsEl.addEventListener("click", (e) => {
        const btn = e.target.closest(".mini-btn");
        if (!btn) return;
        state.flowTab = btn.dataset.ftab;
        flowTabsEl.querySelectorAll(".mini-btn").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        if (state.selectedCode) {
          renderFlowSection(state.stockByCode.get(state.selectedCode));
        }
      });
    }
  }

  function applyPreset(presetKey) {
    const p = PRESETS[presetKey];
    if (!p) return;
    state.activePreset = presetKey;
    state.market = p.market;
    state.minDrawdown = p.minDrawdown;
    state.maxFromLow = p.maxFromLow;
    state.minAvgTv = p.minAvgTv;
    state.minMcap = p.minMcap;
    state.maxRsi = p.maxRsi;
    state.requiredTag = p.tag || null;
    state.requiredGuru = p.guru || null;
    state.requiredSignal = p.signal || null;
    state.requiredFlow = p.flowRule || null;
    state.sort = p.sort;
    state.page = 1;
    syncControlsFromState();
    applyFiltersAndRender();
  }

  function syncControlsFromState() {
    document.querySelectorAll(".preset-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.preset === state.activePreset);
    });
    document.querySelectorAll("#marketSegmented .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.market === state.market);
    });

    $("drawdownSlider").value = state.minDrawdown;
    $("drawdownVal").textContent =
      state.minDrawdown === 0 ? "전체 (제한 없음)" : `-${state.minDrawdown}% 이하`;

    $("fromLowSlider").value = state.maxFromLow;
    $("fromLowVal").textContent =
      state.maxFromLow >= 200 ? "전체 (+200% 이하)" : `+${state.maxFromLow}% 이하`;

    $("avgTvSlider").value = state.minAvgTv;
    $("avgTvVal").textContent =
      state.minAvgTv === 0 ? "전체 (0억 이상)" : `${state.minAvgTv}억 이상`;

    $("mcapSlider").value = state.minMcap;
    $("mcapVal").textContent =
      state.minMcap === 0 ? "전체 (0억 이상)" : `${fmtEok(state.minMcap)} 이상`;

    $("rsiSlider").value = state.maxRsi;
    $("rsiVal").textContent =
      state.maxRsi >= 100 ? "전체 (100 이하)" : `${state.maxRsi} 이하`;

    $("chkNoSpac").checked = state.noSpac;
    $("chkNoHalted").checked = state.noHalted;
    $("chkNoPref").checked = state.noPref;
    $("chkOnlyNews").checked = state.onlyNews;
    $("sortSelect").value = state.sort;
  }

  function applyFiltersAndRender() {
    const q = state.search;
    const hasSearch = q.length > 0;

    let list = state.stocks.filter((s) => {
      if (hasSearch) {
        const hit =
          s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q);
        if (!hit) return false;
        if (state.market !== "ALL" && s.market !== state.market) return false;
        return true;
      }

      if (state.market !== "ALL" && s.market !== state.market) return false;
      if (state.noSpac && s.isSpac) return false;
      if (state.noHalted && s.isHalted) return false;
      if (state.noPref && s.isPreferred) return false;
      if (state.onlyNews && !state.newsMap[s.code]) return false;

      if (state.requiredTag && !(s.tags && s.tags.includes(state.requiredTag))) {
        return false;
      }
      if (
        state.requiredGuru &&
        !(s.guruTags && s.guruTags.includes(state.requiredGuru))
      ) {
        return false;
      }
      if (
        state.requiredSignal &&
        (!s.action || s.action.signal !== state.requiredSignal)
      ) {
        return false;
      }
      if (state.requiredFlow) {
        const fl = s.flow;
        if (!fl) return false;
        if (state.requiredFlow === "foreign_3d" && (fl.fStreak || 0) < 3) return false;
        if (state.requiredFlow === "inst_3d" && (fl.iStreak || 0) < 3) return false;
        if (state.requiredFlow === "dual_3d" && (fl.dualStreak || 0) < 3) return false;
        if (
          state.requiredFlow === "streak_5d" &&
          (fl.fStreak || 0) < 5 &&
          (fl.iStreak || 0) < 5
        ) {
          return false;
        }
      }

      if (state.minDrawdown > 0 && s.drawdownPct > -state.minDrawdown) return false;
      if (state.maxFromLow < 200 && s.fromLowPct > state.maxFromLow) return false;
      if (state.minAvgTv > 0 && s.avgTv20Eok < state.minAvgTv) return false;
      if (state.minMcap > 0 && s.marketCapEok < state.minMcap) return false;
      if (state.maxRsi < 100 && (s.rsi14 == null || s.rsi14 > state.maxRsi)) return false;

      return true;
    });

    list.sort((a, b) => {
      switch (state.sort) {
        case "guru_desc":
          return (b.guruCount || 0) - (a.guruCount || 0) || b.score - a.score;
        case "rr_desc":
          return ((b.action && b.action.rrRatio) || 0) - ((a.action && a.action.rrRatio) || 0);
        case "graham_desc":
          return (
            ((b.fund && b.fund.grahamMos) ?? -9999) -
            ((a.fund && a.fund.grahamMos) ?? -9999)
          );
        case "peg_asc": {
          const pa = a.fund && a.fund.peg > 0 ? a.fund.peg : 9999;
          const pb = b.fund && b.fund.peg > 0 ? b.fund.peg : 9999;
          return pa - pb;
        }
        case "roe_desc":
          return (
            ((b.fund && b.fund.roe) ?? -9999) - ((a.fund && a.fund.roe) ?? -9999)
          );
        case "fstreak_desc":
          return (
            ((b.flow && b.flow.fStreak) ?? -99) - ((a.flow && a.flow.fStreak) ?? -99) ||
            ((b.flow && b.flow.fAmt5d) ?? -9999) - ((a.flow && a.flow.fAmt5d) ?? -9999)
          );
        case "istreak_desc":
          return (
            ((b.flow && b.flow.iStreak) ?? -99) - ((a.flow && a.flow.iStreak) ?? -99) ||
            ((b.flow && b.flow.iAmt5d) ?? -9999) - ((a.flow && a.flow.iAmt5d) ?? -9999)
          );
        case "flow5d_desc": {
          const ba = b.flow ? (b.flow.fAmt5d || 0) + (b.flow.iAmt5d || 0) : -99999;
          const aa = a.flow ? (a.flow.fAmt5d || 0) + (a.flow.iAmt5d || 0) : -99999;
          return ba - aa;
        }
        case "volratio_desc":
          return (b.volRatio || 0) - (a.volRatio || 0);
        case "drawdown_asc":
          return a.drawdownPct - b.drawdownPct;
        case "fromlow_asc":
          return a.fromLowPct - b.fromLowPct;
        case "sup_asc":
          return Math.abs(a.distSupPct) - Math.abs(b.distSupPct);
        case "tv_desc":
          return b.avgTv20Eok - a.avgTv20Eok;
        case "mcap_desc":
          return b.marketCapEok - a.marketCapEok;
        case "rsi_asc":
          return (a.rsi14 ?? 999) - (b.rsi14 ?? 999);
        case "change_desc":
          return b.changePct - a.changePct;
        case "score_desc":
        default:
          return (
            b.score +
            (b.guruCount || 0) * 5 -
            (a.score + (a.guruCount || 0) * 5) ||
            b.avgTv20Eok - a.avgTv20Eok
          );
      }
    });

    state.filtered = list;
    renderKpis();
    renderTable();
  }

  function renderKpis() {
    const list = state.filtered;
    const total = list.length;
    const kospi = list.filter((s) => s.market === "KOSPI").length;
    const kosdaq = total - kospi;

    $("kpiMatched").textContent = `${fmtNum(total)}종목`;
    $("kpiMarketSplit").textContent = `KOSPI ${fmtNum(kospi)} · KOSDAQ ${fmtNum(kosdaq)}`;

    if (total === 0) {
      $("kpiAvgDD").textContent = "-";
      $("kpiAvgFromLow").textContent = "-";
      $("kpiAvgTv").textContent = "-";
      return;
    }

    const avgDD = list.reduce((acc, s) => acc + s.drawdownPct, 0) / total;
    const avgLow = list.reduce((acc, s) => acc + s.fromLowPct, 0) / total;
    const avgTv = list.reduce((acc, s) => acc + s.avgTv20Eok, 0) / total;

    $("kpiAvgDD").textContent = fmtPct(avgDD, false);
    $("kpiAvgFromLow").textContent = fmtPct(avgLow, true);
    $("kpiAvgTv").textContent = fmtEok(avgTv);
  }

  function renderTable() {
    const total = state.filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;

    const start = (state.page - 1) * PAGE_SIZE;
    const slice = state.filtered.slice(start, start + PAGE_SIZE);

    $("pageInfo").textContent =
      total === 0
        ? "조건에 맞는 종목이 없습니다"
        : `총 ${fmtNum(total)}종목 중 ${start + 1}–${Math.min(start + PAGE_SIZE, total)} 표시 (${state.page}/${totalPages} 페이지)`;
    $("btnPrevPage").disabled = state.page <= 1;
    $("btnNextPage").disabled = state.page >= totalPages;

    if (slice.length === 0) {
      $("stockTableBody").innerHTML = `
        <tr>
          <td colspan="9" class="empty-cell">
            현재 필터 조건에 해당하는 종목이 없습니다. 슬라이더를 완화하거나 <strong>필터 초기화</strong>를 눌러보세요.
          </td>
        </tr>`;
      return;
    }

    const rowsHtml = slice
      .map((s) => {
        const chgCls = s.changePct > 0 ? "text-up" : s.changePct < 0 ? "text-down" : "";
        const scoreCls =
          s.score >= 75 ? "score-high" : s.score >= 55 ? "score-mid" : "score-low";
        const selectedCls = s.code === state.selectedCode ? "selected" : "";
        const act = s.action || {};
        const sig = SIGNAL_META[act.signal] || SIGNAL_META.watch;

        const span = Math.max(1, s.high52w - s.low52w);
        const curPos = Math.max(0, Math.min(100, ((s.close - s.low52w) / span) * 100));
        const supStart = Math.max(0, Math.min(100, ((s.supLow - s.low52w) / span) * 100));
        const supEnd = Math.max(
          supStart + 4,
          Math.min(100, ((s.supHigh - s.low52w) / span) * 100)
        );

        const fl = s.flow;
        let flowBadgeHtml = "";
        if (fl) {
          if (fl.dualStreak >= 3) {
            flowBadgeHtml = `<span class="flow-badge fb-dual">쌍끌이 ${fl.dualStreak}일</span>`;
          } else if (fl.fStreak >= 3) {
            flowBadgeHtml = `<span class="flow-badge fb-buy">외인 ${fl.fStreak}일↑</span>`;
          } else if (fl.iStreak >= 3) {
            flowBadgeHtml = `<span class="flow-badge fb-buy">기관 ${fl.iStreak}일↑</span>`;
          }
        }
        const guruHtml = (s.guruTags || [])
          .slice(0, 2)
          .map((g) => `<span class="guru-mini">${GURU_META[g]?.short || g}</span>`)
          .join("");
        const pat = PATTERN_META[s.pattern] || PATTERN_META.other;
        const badgeHtml =
          flowBadgeHtml +
          (guruHtml ||
            (s.pattern !== "other"
              ? `<span class="pattern-mini ${pat.cls}">${pat.label}</span>`
              : ""));

        const rrText = act.rrRatio != null ? `손익비 1:${act.rrRatio.toFixed(1)}` : "";

        return `
          <tr data-code="${s.code}" class="${selectedCls}">
            <td>
              <div class="stock-name-cell">
                <div class="stock-name-top">
                  <span class="mkt-tag mkt-${s.market}">${s.market === "KOSPI" ? "KP" : "KQ"}</span>
                  <span class="stock-name" title="${escapeHtml(s.name)}">${escapeHtml(s.name)}</span>
                </div>
                <div class="stock-meta-sub">
                  <span>${s.code}</span>
                  ${badgeHtml}
                </div>
              </div>
            </td>
            <td class="num">
              <div class="price-main">${fmtNum(s.close)}원</div>
              <div class="price-sub ${chgCls}">${fmtPct(s.changePct, true)}</div>
            </td>
            <td class="range-col">
              <div class="range-bar-wrap">
                <div class="range-track" title="52주 위치 ${s.posPct}% (초록 영역: 지지/매수 구간)">
                  <div class="range-sup-band" style="left:${supStart.toFixed(1)}%;width:${Math.max(4, supEnd - supStart).toFixed(1)}%"></div>
                  <div class="range-dot" style="left:${curPos.toFixed(1)}%"></div>
                </div>
                <div class="range-labels">
                  <span>${fmtNum(s.low52w)}</span>
                  <span>${fmtNum(s.high52w)}</span>
                </div>
              </div>
            </td>
            <td class="num text-down">${fmtPct(s.drawdownPct, false)}</td>
            <td class="num text-emerald">${fmtPct(s.fromLowPct, true)}</td>
            <td class="num">
              <div class="sup-text">${fmtNum(act.buyLow ?? s.supLow)}~${fmtNum(act.buyHigh ?? s.supHigh)}</div>
              <div class="sup-sub">${rrText}</div>
            </td>
            <td class="num">
              <span class="signal-badge ${sig.cls}">${sig.label}</span>
            </td>
            <td class="num">
              <div>${fmtEok(s.avgTv20Eok)}</div>
              <div class="sup-sub">${fmtEok(s.marketCapEok)}</div>
            </td>
            <td class="num"><span class="score-pill ${scoreCls}">${s.score}</span></td>
          </tr>`;
      })
      .join("");

    $("stockTableBody").innerHTML = rowsHtml;
  }

  async function selectStock(code) {
    const stock = state.stockByCode.get(code);
    if (!stock) return;
    state.selectedCode = code;

    document.querySelectorAll("#stockTableBody tr.selected").forEach((tr) => {
      tr.classList.remove("selected");
    });
    const activeRow = document.querySelector(`#stockTableBody tr[data-code="${code}"]`);
    if (activeRow) activeRow.classList.add("selected");

    $("detailEmpty").classList.add("hidden");
    $("detailContent").classList.remove("hidden");

    const mktEl = $("dMarket");
    mktEl.textContent = stock.market;
    mktEl.className = `market-badge mkt-${stock.market}`;
    $("dName").textContent = stock.name;
    $("dCode").textContent = `${stock.code}.${stock.market === "KOSPI" ? "KS" : "KQ"}`;

    $("dPrice").textContent = fmtWon(stock.close);
    const chgEl = $("dChange");
    chgEl.textContent = `${fmtPct(stock.changePct, true)} · 점수 ${stock.score}점`;
    chgEl.className = `detail-change ${
      stock.changePct > 0 ? "text-up" : stock.changePct < 0 ? "text-down" : ""
    }`;

    const guruBadges = (stock.guruTags || [])
      .map((g) => `<span class="guru-mini">✓ ${GURU_META[g]?.full || g}</span>`)
      .join("");
    const tagBadges = (stock.tags || [])
      .map((t) => {
        const m = PATTERN_META[t];
        return m ? `<span class="pattern-mini ${m.cls}">${m.label}</span>` : "";
      })
      .join("");
    $("dTags").innerHTML =
      guruBadges + tagBadges || `<span class="pattern-mini">일반 구간</span>`;

    // Render Action Plan (Buy / Stop / Target 1 / Target 2)
    renderActionPlan(stock);

    // Render Investor Flow & Volume Section
    renderFlowSection(stock);

    // Render 4-Guru Scorecard
    renderGuruScorecard(stock);

    // Diagnosis
    $("dDiagnosis").innerHTML = buildDiagnosis(stock);

    // Core Metrics
    $("dHigh52").textContent = `${fmtWon(stock.high52w)} (${fmtPct(stock.drawdownPct, false)})`;
    $("dHigh52Date").textContent = `${stock.high52wDate} (${stock.daysSinceHigh}거래일 전)`;
    $("dLow52").textContent = `${fmtWon(stock.low52w)} (${fmtPct(stock.fromLowPct, true)})`;
    $("dLow52Date").textContent = `${stock.low52wDate} (${stock.daysSinceLow}거래일 전)`;

    $("dSupLabel").textContent = `1차 지지구간 (${stock.supLabel})`;
    $("dSupRange").textContent = `${fmtNum(stock.supLow)} ~ ${fmtNum(stock.supHigh)}원`;
    $("dSupDist").textContent = `중단 대비 ${fmtPct(stock.distSupPct, true)} · 20일 거래대금 ${fmtEok(stock.avgTv20Eok)}`;

    const maParts = [
      stock.distMa20Pct != null ? `20일 ${fmtPct(stock.distMa20Pct, true)}` : null,
      stock.distMa60Pct != null ? `60일 ${fmtPct(stock.distMa60Pct, true)}` : null,
    ].filter(Boolean);
    $("dMaSummary").textContent = maParts.join(" / ") || "-";
    $("dRsiSummary").textContent =
      `RSI(14) ${stock.rsi14 ?? "-"} · 시가총액 ${fmtEok(stock.marketCapEok)}`;

    // External links
    const naverMain = `https://finance.naver.com/item/main.naver?code=${stock.code}`;
    const naverNews = `https://finance.naver.com/item/news.naver?code=${stock.code}`;
    const dartSearch = `https://dart.fss.or.kr/dsab007/main.do?option=corp&textCrpNm=${encodeURIComponent(stock.name)}`;
    const tvChart = `https://kr.tradingview.com/chart/?symbol=KRX:${stock.code}`;

    $("dExtLinks").innerHTML = `
      <a class="ext-btn" href="${naverMain}" target="_blank" rel="noopener noreferrer">네이버 증권</a>
      <a class="ext-btn" href="${naverNews}" target="_blank" rel="noopener noreferrer">뉴스·공시</a>
      <a class="ext-btn" href="${dartSearch}" target="_blank" rel="noopener noreferrer">DART 공시</a>
      <a class="ext-btn" href="${tvChart}" target="_blank" rel="noopener noreferrer">트레이딩뷰</a>
    `;
    $("dMoreNewsLink").href = naverNews;

    renderNews(stock, naverNews);

    $("chartLoading").classList.remove("hidden");
    try {
      const candles = await loadCandles(stock);
      if (state.selectedCode !== code) return;
      activeCandles = candles;
      renderChart(stock, candles);
    } catch (err) {
      $("chartContainer").innerHTML =
        `<div class="chart-loading">차트 데이터를 불러오지 못했습니다 (${escapeHtml(err.message)})</div>`;
    } finally {
      $("chartLoading").classList.add("hidden");
    }
  }

  function renderActionPlan(s) {
    const a = s.action || {};
    const sig = SIGNAL_META[a.signal] || SIGNAL_META.watch;
    const sigEl = $("dSignalBadge");
    sigEl.textContent = sig.label;
    sigEl.className = `signal-badge ${sig.cls}`;

    $("dRrBadge").textContent =
      a.rrRatio != null ? `손익비 1 : ${a.rrRatio.toFixed(2)}` : "손익비 -";

    $("dBuyZone").textContent = `${fmtNum(a.buyLow)} ~ ${fmtNum(a.buyHigh)}원`;
    const inBuy = s.close <= a.buyHigh * 1.03;
    $("dBuySub").textContent = inBuy
      ? "현재가 분할 매수 가능 구간"
      : `상단 대비 ${fmtPct(((s.close - a.buyHigh) / Math.max(1, a.buyHigh)) * 100, true)} (눌림 대기)`;

    $("dStopLoss").textContent = fmtWon(a.stopLoss);
    $("dStopSub").textContent = `현재가 대비 -${(a.downsideSlPct ?? 0).toFixed(1)}% (이탈 시 리스크 관리)`;

    $("dTarget1").textContent = fmtWon(a.target1);
    $("dTarget1Sub").textContent = `현재가 대비 ${fmtPct(a.upsideT1Pct, true)} (1차 50% 분할 익절)`;

    const t2Pct = ((a.target2 - s.close) / Math.max(1, s.close)) * 100;
    $("dTarget2").textContent = fmtWon(a.target2);
    $("dTarget2Sub").textContent = a.fairValue
      ? `현재가 대비 ${fmtPct(t2Pct, true)} · 추정 적정가 ${fmtWon(a.fairValue)}`
      : `현재가 대비 ${fmtPct(t2Pct, true)} (중기 추세 익절)`;
  }

  function fmtSignedQty(q) {
    if (q == null || Number.isNaN(q)) return "-";
    const sign = q > 0 ? "+" : "";
    return `${sign}${Math.round(q).toLocaleString("ko-KR")}`;
  }

  function fmtSignedEok(v) {
    if (v == null || Number.isNaN(v)) return "-";
    const sign = v > 0 ? "+" : "";
    return `${sign}${Number(v).toFixed(1)}억`;
  }

  function streakBadgeHtml(streak, prefix) {
    if (!streak) return `<span class="pattern-mini">연속 없음</span>`;
    if (streak > 0) {
      return `<span class="flow-badge fb-buy">${prefix} ${streak}일 연속순매수</span>`;
    }
    return `<span class="flow-badge fb-sell">${prefix} ${Math.abs(streak)}일 연속순매도</span>`;
  }

  function renderFlowSection(s) {
    const fl = s.flow;
    const rows = state.flowsMap[s.code];
    const kpiEl = $("dFlowKpis");
    const chartEl = $("dFlowChart");
    const hoverEl = $("dFlowHover");
    const tbodyEl = $("dFlowTableBody");
    const subEl = $("dFlowSub");

    if (!fl && (!rows || !rows.length)) {
      subEl.textContent = "수급 데이터 미수집 종목 (상위 1,200개 대상)";
      kpiEl.innerHTML = "";
      hoverEl.textContent = "이 종목은 사전 수집 대상 외 종목입니다. 아래 네이버 증권 버튼에서 투자자별 매매동향을 확인하세요.";
      chartEl.innerHTML = `<div class="chart-loading" style="position:static;height:100%;">수급 데이터 없음</div>`;
      tbodyEl.innerHTML = `<tr><td colspan="7" class="empty-cell" style="padding:16px !important;">수급 데이터 없음</td></tr>`;
      return;
    }

    const fStr = fl?.fStreak || 0;
    const iStr = fl?.iStreak || 0;
    const dStr = fl?.dualStreak || 0;
    const sum5dEok =
      fl && fl.fAmt5d != null && fl.iAmt5d != null
        ? Math.round((fl.fAmt5d + fl.iAmt5d) * 10) / 10
        : null;

    subEl.textContent =
      rows && rows.length
        ? `최근 ${rows.length}거래일 (${formatYmd(rows[0][0]).slice(5)} ~ ${formatYmd(rows[rows.length - 1][0]).slice(5)})`
        : "최근 5~20거래일 수급 요약";

    const latestRow = rows && rows.length ? rows[rows.length - 1] : null;
    const latestVol = latestRow ? latestRow[1] : null;

    kpiEl.innerHTML = `
      <div class="flow-kpi-box">
        <div class="flow-kpi-top">
          <span>🌐 외국인</span>
          ${streakBadgeHtml(fStr, "")}
        </div>
        <div class="flow-kpi-val ${(fl?.fAmt5d ?? 0) >= 0 ? "text-up" : "text-down"}">
          5일 ${fmtSignedEok(fl?.fAmt5d)} <small style="font-weight:400;color:var(--text-dim);">(${fmtSignedQty(fl?.fNet5d)}주)</small>
        </div>
        <div class="flow-kpi-sub">20일 누적 ${fmtSignedEok(fl?.fAmt20d)} · 지분율 ${s.fund?.foreignRate ?? "-"}%</div>
      </div>
      <div class="flow-kpi-box">
        <div class="flow-kpi-top">
          <span>🏛️ 기관</span>
          ${streakBadgeHtml(iStr, "")}
        </div>
        <div class="flow-kpi-val ${(fl?.iAmt5d ?? 0) >= 0 ? "text-up" : "text-down"}">
          5일 ${fmtSignedEok(fl?.iAmt5d)} <small style="font-weight:400;color:var(--text-dim);">(${fmtSignedQty(fl?.iNet5d)}주)</small>
        </div>
        <div class="flow-kpi-sub">20일 누적 ${fmtSignedEok(fl?.iAmt20d)} (${fmtSignedQty(fl?.iNet20d)}주)</div>
      </div>
      <div class="flow-kpi-box">
        <div class="flow-kpi-top">
          <span>⚡ 외인·기관 동반</span>
          ${
            dStr >= 2
              ? `<span class="flow-badge fb-dual">${dStr}일 연속 쌍끌이</span>`
              : dStr <= -2
                ? `<span class="flow-badge fb-sell">${Math.abs(dStr)}일 연속 쌍매도</span>`
                : `<span class="pattern-mini">혼조</span>`
          }
        </div>
        <div class="flow-kpi-val ${(sum5dEok ?? 0) >= 0 ? "text-up" : "text-down"}">
          5일 합산 ${fmtSignedEok(sum5dEok)}
        </div>
        <div class="flow-kpi-sub">외인+기관 20일 ${fmtSignedEok(fl?.fAmt20d != null && fl?.iAmt20d != null ? fl.fAmt20d + fl.iAmt20d : null)}</div>
      </div>
      <div class="flow-kpi-box">
        <div class="flow-kpi-top">
          <span>📊 전체 거래량</span>
          <span class="pattern-mini">20일 평균 대비 ${s.volRatio ? `${s.volRatio.toFixed(1)}x` : "-"}</span>
        </div>
        <div class="flow-kpi-val">${latestVol != null ? `${fmtNum(latestVol)}주` : "-"}</div>
        <div class="flow-kpi-sub">20일 평균 거래대금 ${fmtEok(s.avgTv20Eok)}</div>
      </div>
    `;

    if (!rows || !rows.length) {
      chartEl.innerHTML = `<div class="chart-loading" style="position:static;height:100%;">일별 그래프 데이터 없음</div>`;
      tbodyEl.innerHTML = "";
      return;
    }

    // Default hover bar shows latest trading day
    const renderHoverRow = (r) => {
      const fEok = ((r[2] * r[5]) / 1e8).toFixed(1);
      const iEok = ((r[3] * r[5]) / 1e8).toFixed(1);
      hoverEl.innerHTML = `
        <strong>${formatYmd(r[0])}</strong>
        <span>전체 <b>${fmtNum(r[1])}주</b></span>
        <span class="${r[2] >= 0 ? "text-up" : "text-down"}">외인 <b>${fmtSignedQty(r[2])}</b> (${r[2] >= 0 ? "+" : ""}${fEok}억)</span>
        <span class="${r[3] >= 0 ? "text-up" : "text-down"}">기관 <b>${fmtSignedQty(r[3])}</b> (${r[3] >= 0 ? "+" : ""}${iEok}억)</span>
        <span style="color:var(--text-muted);">개인 ${fmtSignedQty(r[4])}</span>
      `;
    };
    renderHoverRow(latestRow);

    // Draw interactive SVG graph for selected tab
    renderFlowSvg(chartEl, rows, state.flowTab, renderHoverRow);

    // Render recent 10 trading days table (newest first)
    const recent10 = [...rows].reverse().slice(0, 10);
    tbodyEl.innerHTML = recent10
      .map((r) => {
        const fCls = r[2] > 0 ? "text-up" : r[2] < 0 ? "text-down" : "";
        const iCls = r[3] > 0 ? "text-up" : r[3] < 0 ? "text-down" : "";
        const indCls = r[4] > 0 ? "text-up" : r[4] < 0 ? "text-down" : "";
        return `
          <tr>
            <td>${formatYmd(r[0]).slice(5)}</td>
            <td class="num">${fmtNum(r[5])}</td>
            <td class="num">${fmtNum(r[1])}</td>
            <td class="num ${fCls}" style="font-weight:600;">${fmtSignedQty(r[2])}</td>
            <td class="num ${iCls}" style="font-weight:600;">${fmtSignedQty(r[3])}</td>
            <td class="num ${indCls}">${fmtSignedQty(r[4])}</td>
            <td class="num">${r[6] != null ? `${r[6].toFixed(2)}%` : "-"}</td>
          </tr>`;
      })
      .join("");
  }

  function renderFlowSvg(container, rows, mode, onHover) {
    const W = 440;
    const H = 160;
    const padL = 8;
    const padR = 8;
    const padT = 18;
    const padB = 20;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const n = rows.length;
    const slotW = plotW / Math.max(1, n);

    let svgBody = "";
    let legendHtml = "";

    if (mode === "daily") {
      legendHtml = `<div class="flow-legend">
        <span><b style="color:#f04452;">■</b> 외인 순매수 / <b style="color:#3182f6;">■</b> 순매도 (좌)</span>
        <span><b style="color:#f59e0b;">■</b> 기관 순매수 / <b style="color:#38bdf8;">■</b> 순매도 (우)</span>
      </div>`;
      const maxAbs = Math.max(
        1,
        ...rows.map((r) => Math.max(Math.abs(r[2]), Math.abs(r[3])))
      );
      const midY = padT + plotH / 2;
      svgBody += `<line x1="${padL}" y1="${midY}" x2="${W - padR}" y2="${midY}" stroke="rgba(148,163,184,0.35)" stroke-width="1"/>`;

      const barW = Math.max(2, Math.min(8, slotW * 0.38));
      rows.forEach((r, i) => {
        const cx = padL + i * slotW + slotW / 2;
        const fH = (Math.abs(r[2]) / maxAbs) * (plotH / 2 - 2);
        const iH = (Math.abs(r[3]) / maxAbs) * (plotH / 2 - 2);
        const fY = r[2] >= 0 ? midY - fH : midY;
        const iY = r[3] >= 0 ? midY - iH : midY;
        const fColor = r[2] >= 0 ? "#f04452" : "#3182f6";
        const iColor = r[3] >= 0 ? "#f59e0b" : "#38bdf8";

        svgBody += `<rect x="${(cx - barW - 0.5).toFixed(1)}" y="${fY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, fH).toFixed(1)}" fill="${fColor}" rx="1"/>`;
        svgBody += `<rect x="${(cx + 0.5).toFixed(1)}" y="${iY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, iH).toFixed(1)}" fill="${iColor}" rx="1"/>`;
        // Invisible hover hitbox
        svgBody += `<rect class="flow-hit" data-fidx="${i}" x="${(padL + i * slotW).toFixed(1)}" y="${padT}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" style="cursor:crosshair;"/>`;
      });
    } else if (mode === "volume") {
      const avgVol = rows.reduce((a, r) => a + r[1], 0) / Math.max(1, n);
      legendHtml = `<div class="flow-legend">
        <span><b style="color:#10b981;">■</b> 전체 거래량 (주)</span>
        <span><b style="color:#f59e0b;">---</b> 20일 평균 (${fmtNum(avgVol)}주)</span>
      </div>`;
      const maxV = Math.max(1, ...rows.map((r) => r[1]));
      const avgY = padT + plotH - (avgVol / maxV) * plotH;
      const barW = Math.max(3, Math.min(14, slotW * 0.65));

      rows.forEach((r, i) => {
        const x = padL + i * slotW + (slotW - barW) / 2;
        const h = (r[1] / maxV) * plotH;
        const y = padT + plotH - h;
        const col = r[1] >= avgVol * 1.4 ? "#f04452" : "#10b981";
        svgBody += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" fill="${col}" fill-opacity="0.82" rx="1.5"/>`;
        svgBody += `<rect class="flow-hit" data-fidx="${i}" x="${(padL + i * slotW).toFixed(1)}" y="${padT}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" style="cursor:crosshair;"/>`;
      });
      svgBody += `<line x1="${padL}" y1="${avgY.toFixed(1)}" x2="${W - padR}" y2="${avgY.toFixed(1)}" stroke="#f59e0b" stroke-width="1.2" stroke-dasharray="4 3"/>`;
    } else {
      // 20-day cumulative net buy lines (foreign vs inst)
      legendHtml = `<div class="flow-legend">
        <span><b style="color:#f04452;">━</b> 외국인 20일 누적 (주)</span>
        <span><b style="color:#38bdf8;">━</b> 기관 20일 누적 (주)</span>
      </div>`;
      let fSum = 0;
      let iSum = 0;
      const fCum = [];
      const iCum = [];
      rows.forEach((r) => {
        fSum += r[2];
        iSum += r[3];
        fCum.push(fSum);
        iCum.push(iSum);
      });
      const allVals = [0, ...fCum, ...iCum];
      const minV = Math.min(...allVals);
      const maxV = Math.max(...allVals);
      const span = Math.max(1, maxV - minV);
      const yOf = (v) => padT + plotH - ((v - minV) / span) * plotH;
      const xOf = (i) => padL + i * slotW + slotW / 2;

      const zeroY = yOf(0);
      svgBody += `<line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${W - padR}" y2="${zeroY.toFixed(1)}" stroke="rgba(148,163,184,0.35)" stroke-dasharray="3 3"/>`;
      const fPts = fCum.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");
      const iPts = iCum.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");
      svgBody += `<polyline fill="none" stroke="#f04452" stroke-width="2" points="${fPts}"/>`;
      svgBody += `<polyline fill="none" stroke="#38bdf8" stroke-width="2" points="${iPts}"/>`;
      rows.forEach((_, i) => {
        svgBody += `<rect class="flow-hit" data-fidx="${i}" x="${(padL + i * slotW).toFixed(1)}" y="${padT}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" style="cursor:crosshair;"/>`;
      });
    }

    // X-axis date ticks (first, middle, last)
    const tickIdxs = [...new Set([0, Math.floor((n - 1) / 2), n - 1])];
    tickIdxs.forEach((ti) => {
      const tx = padL + ti * slotW + slotW / 2;
      const anchor = ti === 0 ? "start" : ti === n - 1 ? "end" : "middle";
      svgBody += `<text x="${tx.toFixed(1)}" y="${H - 4}" text-anchor="${anchor}" fill="#64748b" font-size="9.5">${formatYmd(rows[ti][0]).slice(5)}</text>`;
    });

    container.innerHTML = `${legendHtml}<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${svgBody}</svg>`;
    container.querySelectorAll(".flow-hit").forEach((el) => {
      el.addEventListener("mouseenter", () => {
        const idx = Number(el.dataset.fidx);
        if (rows[idx]) onHover(rows[idx]);
      });
    });
  }

  function renderGuruScorecard(s) {
    const f = s.fund;
    const tags = new Set(s.guruTags || []);

    if (!f) {
      $("dFundSummary").textContent = "재무 미수집 종목 (상위 1,200개 대상)";
    } else {
      const parts = [
        f.per != null ? `PER ${f.per}배` : null,
        f.pbr != null ? `PBR ${f.pbr}배` : null,
        f.roe != null ? `ROE ${f.roe}%` : null,
        f.debt != null ? `부채 ${f.debt}%` : null,
      ].filter(Boolean);
      $("dFundSummary").textContent = parts.join(" · ") || "재무 요약 정보 없음";
    }

    // 1. Graham
    const gPass = tags.has("graham");
    const gMetric =
      f && f.grahamNum
        ? `적정가 ${fmtWon(f.grahamNum)} · 안전마진 ${fmtPct(f.grahamMos, true)}`
        : f && f.eps != null && f.eps <= 0
          ? "적자(EPS≤0) — 그레이엄 공식 미적용"
          : "PER/PBR/EPS 데이터 부족";
    const gGuide =
      f && f.grahamNum
        ? `매수 ≤ ${fmtWon(Math.round(f.grahamNum * 0.78))} · 매도 ≥ ${fmtWon(Math.round(f.grahamNum * 1.05))}`
        : "기준: PER≤15, PBR≤1.5, 안전마진 20%+";

    // 2. Lynch
    const lPass = tags.has("lynch");
    const lMetric =
      f && f.peg != null
        ? `PEG ${f.peg.toFixed(2)} · EPS성장 ${fmtPct(f.epsGrowth, true)}`
        : f && f.epsGrowth != null
          ? `EPS성장 ${fmtPct(f.epsGrowth, true)} · PEG 산출 불가`
          : "지속 흑자 성장 데이터 부족";
    const lGuide =
      f && f.lynchFair
        ? `매수(PEG≤0.8) ${fmtWon(Math.round(f.lynchFair * 0.8))} · 매도 ${fmtWon(Math.round(f.lynchFair * 1.4))}`
        : "기준: PEG≤1.0, EPS성장 12%+, 부채≤130%";

    // 3. Buffett
    const bPass = tags.has("buffett");
    const bMetric =
      f && (f.roe != null || f.opm != null)
        ? `ROE ${f.roe ?? "-"}% · 영업이익률 ${f.opm ?? "-"}% · 부채 ${f.debt ?? "-"}%`
        : "재무 수익성 데이터 부족";
    const bGuide =
      f && f.buffettFair
        ? `해자 추정가 ${fmtWon(f.buffettFair)} (할인 매수 ≤ ${fmtWon(Math.round(f.buffettFair * 0.82))})`
        : "기준: ROE≥13%, 영업이익률≥10%, 부채≤100%";

    // 4. O'Neil / Weinstein
    const oPass = tags.has("oneil");
    let flowStr = "수급 데이터 없음";
    if (f && (f.foreignNet5d != null || f.instNet5d != null)) {
      const fDir = f.foreignNet5d > 0 ? "외인 순매수" : f.foreignNet5d < 0 ? "외인 순매도" : "외인 중립";
      const iDir = f.instNet5d > 0 ? "기관 순매수" : f.instNet5d < 0 ? "기관 순매도" : "기관 중립";
      flowStr = f.bothBuying ? "외인·기관 5일 쌍끌이 순매수" : `${fDir} · ${iDir}`;
    }
    const oMetric = `20일선 ${fmtPct(s.distMa20Pct, true)} · ${flowStr}`;
    const oGuide = `손절 -7~8%(${fmtWon(s.action?.stopLoss)}) · 1차 익절 ${fmtWon(s.action?.target1)}`;

    const cards = [
      { name: "🏛️ 벤저민 그레이엄", pass: gPass, metric: gMetric, guide: gGuide },
      { name: "🚀 피터 린치 (GARP)", pass: lPass, metric: lMetric, guide: lGuide },
      { name: "💎 워렌 버핏 (해자)", pass: bPass, metric: bMetric, guide: bGuide },
      { name: "📈 오닐·와인스타인", pass: oPass, metric: oMetric, guide: oGuide },
    ];

    $("dGuruGrid").innerHTML = cards
      .map(
        (c) => `
        <div class="guru-card ${c.pass ? "pass" : ""}">
          <div class="guru-card-top">
            <span class="guru-name">${c.name}</span>
            <span class="guru-status ${c.pass ? "pass" : "fail"}">${c.pass ? "조건 충족" : "미충족"}</span>
          </div>
          <div class="guru-metrics">${escapeHtml(c.metric)}</div>
          <div class="guru-guide">${escapeHtml(c.guide)}</div>
        </div>`
      )
      .join("");
  }

  function buildDiagnosis(s) {
    const parts = [];
    parts.push(
      `<strong>${escapeHtml(s.name)}</strong>은(는) 52주 최고가(${fmtWon(s.high52w)}) 대비 ` +
        `<strong>${fmtPct(s.drawdownPct, false)}</strong> 조정받았고, 52주 최저가(${fmtWon(s.low52w)}) 대비 ` +
        `<strong>${fmtPct(s.fromLowPct, true)}</strong> 구간(연중 레인지 하위 ${s.posPct}%)입니다.`
    );

    if (s.guruTags && s.guruTags.length > 0) {
      const names = s.guruTags.map((g) => GURU_META[g]?.full || g).join(", ");
      parts.push(`<strong>${escapeHtml(names)}</strong> 기준을 충족합니다.`);
    }

    const a = s.action;
    if (a) {
      if (a.signal === "strong_buy") {
        parts.push(
          `현재가는 분할 매수 구간(${fmtNum(a.buyLow)}~${fmtNum(a.buyHigh)}원) 부근이며 1차 목표가 대비 손익비가 <strong>1:${a.rrRatio.toFixed(1)}</strong>로 유리합니다.`
        );
      } else if (a.signal === "take_profit") {
        parts.push(
          `단기 과열(RSI ${s.rsi14 ?? "-"}) 또는 상단 구간에 진입해 신규 추격보다는 <strong>분할 익절·추세 보호</strong>가 유리합니다.`
        );
      } else if (s.close > a.buyHigh * 1.12) {
        parts.push(
          `이미 바닥 지지대(${fmtNum(a.buyLow)}~${fmtNum(a.buyHigh)}원)에서 반등한 상태이므로 추격 매수보다 눌림 시 분할 접근이 안전합니다.`
        );
      }
    }
    return parts.join(" ");
  }

  function renderNews(stock, naverNewsUrl) {
    const articles = state.newsMap[stock.code];
    if (!articles || articles.length === 0) {
      $("dNewsList").innerHTML = `
        <div class="news-empty">
          이 종목은 상위 250개 사전 수집 뉴스 대상에 포함되지 않았습니다.<br />
          <a href="${naverNewsUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--emerald);font-weight:600;">
            네이버 증권에서 ${escapeHtml(stock.name)} 최신 뉴스·공시 바로 보기 →
          </a>
        </div>`;
      return;
    }

    $("dNewsList").innerHTML = articles
      .map(
        (a) => `
        <a class="news-item" href="${escapeHtml(a.url)}" target="_blank" rel="noopener noreferrer">
          <div class="news-title">${escapeHtml(a.title)}</div>
          ${a.summary ? `<div class="news-summary">${escapeHtml(a.summary)}</div>` : ""}
          <div class="news-meta">${escapeHtml(a.office)} · ${escapeHtml(a.date)}</div>
        </a>`
      )
      .join("");
  }

  async function loadCandles(stock) {
    const shardId = stock.shard;
    if (!state.shardCache.has(shardId)) {
      const shardName = String(shardId).padStart(2, "0");
      const res = await fetch(`./data/charts/shard_${shardName}.json`);
      if (!res.ok) throw new Error(`shard_${shardName} HTTP ${res.status}`);
      const json = await res.json();
      state.shardCache.set(shardId, json);
    }
    return state.shardCache.get(shardId)[stock.code] || [];
  }

  function renderChart(stock, candles) {
    const container = $("chartContainer");
    if (chartResizeObserver) {
      chartResizeObserver.disconnect();
      chartResizeObserver = null;
    }
    if (chartInstance) {
      chartInstance.remove();
      chartInstance = null;
    }
    container.innerHTML = "";

    if (!candles || candles.length === 0) {
      container.innerHTML = `<div class="chart-loading">표시할 일봉 데이터가 없습니다.</div>`;
      return;
    }

    if (typeof window.LightweightCharts === "undefined") {
      renderFallbackSvgChart(container, stock, candles);
      return;
    }

    const sliced = candles.slice(-state.chartDays);
    const chart = window.LightweightCharts.createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight || 300,
      layout: {
        background: { color: "#0d131f" },
        textColor: "#94a3b8",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(148, 163, 184, 0.08)" },
        horzLines: { color: "rgba(148, 163, 184, 0.08)" },
      },
      crosshair: {
        mode: window.LightweightCharts.CrosshairMode.Normal,
      },
      rightPriceScale: {
        borderColor: "rgba(148, 163, 184, 0.16)",
        scaleMargins: { top: 0.08, bottom: 0.22 },
      },
      timeScale: {
        borderColor: "rgba(148, 163, 184, 0.16)",
        timeVisible: false,
      },
      localization: {
        priceFormatter: (p) => `${Math.round(p).toLocaleString("ko-KR")}`,
      },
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

    const volSeries = chart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
    });
    volSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });
    volSeries.setData(
      sliced.map((r) => ({
        time: formatYmd(r[0]),
        value: r[5],
        color: r[4] >= r[1] ? "rgba(240, 68, 82, 0.32)" : "rgba(49, 130, 246, 0.32)",
      }))
    );

    const firstDate = formatYmd(sliced[0][0]);
    const addMa = (period, color, enabled) => {
      if (!enabled) return;
      const maData = calcSeriesSMA(candles, period).filter((d) => d.time >= firstDate);
      if (maData.length === 0) return;
      const s = chart.addLineSeries({
        color,
        lineWidth: 1.5,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      s.setData(maData);
    };
    addMa(20, "#f59e0b", state.showMa20);
    addMa(60, "#38bdf8", state.showMa60);
    addMa(120, "#a78bfa", state.showMa120);

    const a = stock.action || {};

    if (state.showSupport) {
      candleSeries.createPriceLine({
        price: a.buyHigh ?? stock.supHigh,
        color: "#10b981",
        lineWidth: 1,
        lineStyle: window.LightweightCharts.LineStyle.Dashed,
        axisLabelVisible: true,
        title: "매수 상단",
      });
      candleSeries.createPriceLine({
        price: a.buyLow ?? stock.supLow,
        color: "#10b981",
        lineWidth: 2,
        lineStyle: window.LightweightCharts.LineStyle.Solid,
        axisLabelVisible: true,
        title: "매수·지지 하단",
      });
    }

    if (state.showTargets && a.target1 && a.stopLoss) {
      candleSeries.createPriceLine({
        price: a.target1,
        color: "#f04452",
        lineWidth: 1,
        lineStyle: window.LightweightCharts.LineStyle.Dashed,
        axisLabelVisible: true,
        title: "1차 익절",
      });
      candleSeries.createPriceLine({
        price: a.target2,
        color: "#f59e0b",
        lineWidth: 1,
        lineStyle: window.LightweightCharts.LineStyle.Dotted,
        axisLabelVisible: true,
        title: "2차 목표",
      });
      candleSeries.createPriceLine({
        price: a.stopLoss,
        color: "#3182f6",
        lineWidth: 1,
        lineStyle: window.LightweightCharts.LineStyle.Solid,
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

  function renderFallbackSvgChart(container, stock, candles) {
    const sliced = candles.slice(-state.chartDays);
    const closes = sliced.map((r) => r[4]);
    const minP = Math.min(...sliced.map((r) => r[3]), stock.supLow);
    const maxP = Math.max(...sliced.map((r) => r[2]), stock.supHigh);
    const w = container.clientWidth || 480;
    const h = 300;
    const pad = 16;
    const x = (i) => pad + (i / Math.max(1, closes.length - 1)) * (w - pad * 2);
    const y = (p) => h - pad - ((p - minP) / Math.max(1, maxP - minP)) * (h - pad * 2);
    const pts = closes.map((p, i) => `${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(" ");
    const supY1 = y(stock.supHigh).toFixed(1);
    const supY2 = y(stock.supLow).toFixed(1);
    container.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="100%">
        <rect x="${pad}" y="${supY1}" width="${w - pad * 2}" height="${Math.max(2, supY2 - supY1)}" fill="rgba(16,185,129,0.18)" />
        <polyline fill="none" stroke="#38bdf8" stroke-width="2" points="${pts}" />
      </svg>`;
  }

  function exportCsv() {
    if (state.filtered.length === 0) return;
    const headers = [
      "종목코드",
      "종목명",
      "시장",
      "현재가",
      "등락률(%)",
      "매매시그널",
      "거장통과",
      "분할매수하단",
      "분할매수상단",
      "기계적손절선",
      "1차익절가",
      "2차목표가",
      "손익비(R:R)",
      "고점대비(%)",
      "저점대비(%)",
      "PER",
      "PBR",
      "ROE(%)",
      "PEG",
      "그레이엄적정가",
      "외인연속일",
      "기관연속일",
      "쌍끌이연속일",
      "외인5일(억)",
      "기관5일(억)",
      "20일거래대금(억)",
      "시가총액(억)",
      "눌림목점수",
      "네이버증권링크",
    ];
    const rows = state.filtered.map((s) => {
      const a = s.action || {};
      const f = s.fund || {};
      const fl = s.flow || {};
      const sig = (SIGNAL_META[a.signal] || SIGNAL_META.watch).label;
      const gurus = (s.guruTags || []).map((g) => GURU_META[g]?.short || g).join("/");
      return [
        `="${s.code}"`,
        `"${s.name.replaceAll('"', '""')}"`,
        s.market,
        s.close,
        s.changePct,
        sig,
        `"${gurus}"`,
        a.buyLow ?? "",
        a.buyHigh ?? "",
        a.stopLoss ?? "",
        a.target1 ?? "",
        a.target2 ?? "",
        a.rrRatio ?? "",
        s.drawdownPct,
        s.fromLowPct,
        f.per ?? "",
        f.pbr ?? "",
        f.roe ?? "",
        f.peg ?? "",
        f.grahamNum ?? "",
        fl.fStreak ?? "",
        fl.iStreak ?? "",
        fl.dualStreak ?? "",
        fl.fAmt5d ?? "",
        fl.iAmt5d ?? "",
        s.avgTv20Eok,
        s.marketCapEok,
        s.score,
        `https://finance.naver.com/item/main.naver?code=${s.code}`,
      ];
    });
    const csv = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `krx_guru_pullback_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
