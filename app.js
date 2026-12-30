(() => {
  "use strict";

  const PAGE_SIZE = 50;
  const RECENT_STORAGE_KEY = "krx_recent_viewed_v1";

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
    strong_buy: { label: "적극 매수권", cls: "sig-strong_buy", rank: 4 },
    buy_zone: { label: "분할 매수 관심", cls: "sig-buy_zone", rank: 3 },
    watch: { label: "보유·눌림 대기", cls: "sig-watch", rank: 2 },
    take_profit: { label: "1차 익절 고려", cls: "sig-take_profit", rank: 1 },
    caution: { label: "리스크 주의", cls: "sig-caution", rank: 0 },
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
      flowRule: null,
      colSort: { col: "score", dir: "desc" },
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
      flowRule: null,
      colSort: { col: "fromLowPct", dir: "asc" },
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
      flowRule: null,
      colSort: { col: "rrRatio", dir: "desc" },
    },
    guru_any: {
      market: "ALL",
      minDrawdown: 0,
      maxFromLow: 200,
      minAvgTv: 5,
      minMcap: 500,
      maxRsi: 100,
      tag: null,
      guru: "ANY",
      signal: null,
      flowRule: null,
      colSort: { col: "guru", dir: "desc" },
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
      colSort: { col: "fstreak", dir: "desc" },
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
      flowRule: null,
      colSort: { col: "score", dir: "desc" },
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
      flowRule: null,
      colSort: { col: "score", dir: "desc" },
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
      colSort: { col: "score", dir: "desc" },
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
      colSort: { col: "score", dir: "desc" },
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
      colSort: { col: "score", dir: "desc" },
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
      colSort: { col: "avgTv20Eok", dir: "desc" },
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
      colSort: { col: "score", dir: "desc" },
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
      flowRule: null,
      colSort: { col: "score", dir: "desc" },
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
      flowRule: null,
      colSort: { col: "score", dir: "desc" },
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
      flowRule: null,
      colSort: { col: "score", dir: "desc" },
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
      flowRule: null,
      colSort: { col: "score", dir: "desc" },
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
      colSort: { col: "fstreak", dir: "desc" },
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
      colSort: { col: "fstreak", dir: "desc" },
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
      colSort: { col: "fstreak", dir: "desc" },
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
      colSort: { col: "score", dir: "desc" },
    },
  };

  const DROPDOWN_TO_COLSORT = {
    score_desc: { col: "score", dir: "desc" },
    rr_desc: { col: "rrRatio", dir: "desc" },
    guru_desc: { col: "guru", dir: "desc" },
    tv_desc: { col: "avgTv20Eok", dir: "desc" },
    drawdown_asc: { col: "drawdownPct", dir: "asc" },
  };

  const DEFAULT_COL_DIR = {
    name: "asc",
    close: "desc",
    posPct: "asc",
    fstreak: "desc",
    drawdownPct: "asc",
    fromLowPct: "asc",
    rrRatio: "desc",
    signal: "desc",
    avgTv20Eok: "desc",
    score: "desc",
    guru: "desc",
  };

  const state = {
    meta: null,
    stocks: [],
    stockByCode: new Map(),
    newsMap: {},
    flowsMap: {},
    shardCache: new Map(),
    baseFiltered: [],
    filtered: [],
    page: 1,
    selectedCode: null,
    activePreset: "recommended",
    requiredTag: null,
    requiredGuru: null,
    requiredSignal: null,
    requiredFlow: null,
    kpiSignalFilter: null,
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
    showDetailCols: false,
    colSort: { col: "score", dir: "desc" },
    chartDays: 250,
    showSupport: true,
    showTargets: true,
    showMa20: true,
    showMa60: true,
    showMa120: false,
    flowTab: "daily",
    recentViewed: [],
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
  const fmtSignedQty = (q) => {
    if (q == null || Number.isNaN(q)) return "-";
    const sign = q > 0 ? "+" : "";
    return `${sign}${Math.round(q).toLocaleString("ko-KR")}`;
  };
  const fmtSignedEok = (v) => {
    if (v == null || Number.isNaN(v)) return "-";
    const sign = v > 0 ? "+" : "";
    return `${sign}${Number(v).toFixed(1)}억`;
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
    const container = $("chartContainer");
    if (container) container.innerHTML = "";
  }

  function clearSelectedDetail() {
    state.selectedCode = null;
    destroyChart();
    $("detailContent").classList.add("hidden");
    $("detailEmpty").classList.remove("hidden");
    document.querySelectorAll("#stockTableBody tr.selected").forEach((tr) => {
      tr.classList.remove("selected");
    });
  }

  // Recent viewed persistence
  function loadRecentViewed() {
    try {
      const raw = localStorage.getItem(RECENT_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      state.recentViewed = Array.isArray(parsed) ? parsed.slice(0, 6) : [];
    } catch {
      state.recentViewed = [];
    }
  }

  function pushRecentViewed(stock) {
    if (!stock) return;
    state.recentViewed = [
      { code: stock.code, name: stock.name },
      ...state.recentViewed.filter((r) => r.code !== stock.code),
    ].slice(0, 6);
    try {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(state.recentViewed));
    } catch {
      // ignore
    }
    renderRecentViewed();
  }

  function renderRecentViewed() {
    const wrap = $("recentViewedWrap");
    const listEl = $("recentViewedList");
    if (!wrap || !listEl) return;
    const valid = state.recentViewed.filter((r) => state.stockByCode.has(r.code));
    if (!valid.length) {
      wrap.classList.add("hidden");
      return;
    }
    wrap.classList.remove("hidden");
    listEl.innerHTML = valid
      .map(
        (r) =>
          `<button type="button" class="chip-link" data-jump="${r.code}">${escapeHtml(r.name)}</button>`
      )
      .join("");
  }

  function syncUrlCode(code) {
    try {
      const url = new URL(window.location.href);
      if (code) url.searchParams.set("code", code);
      else url.searchParams.delete("code");
      window.history.replaceState(null, "", url.pathname + url.search);
    } catch {
      // ignore in file:// or restricted environments
    }
  }

  async function init() {
    loadRecentViewed();
    bindControls();
    updateMorePresetsButtonLabel(false);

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
      renderRecentViewed();
      applyPreset("recommended");

      // Only open detail automatically when deep-linked via ?code=XXXXXX
      const urlCode = new URLSearchParams(window.location.search).get("code");
      if (urlCode && state.stockByCode.has(urlCode)) {
        selectStock(urlCode, false);
      }
    } catch (err) {
      $("metaBadge").textContent = "데이터 로드 실패";
      $("stockTableBody").innerHTML = `
        <tr>
          <td colspan="10" class="empty-cell">
            ${escapeHtml(err.message)}
          </td>
        </tr>`;
    }
  }

  function detectMarketSession(updatedLabel) {
    const m = String(updatedLabel || "").match(/\b(\d{2}):(\d{2})\b/);
    if (!m) return "시세";
    const mins = Number(m[1]) * 60 + Number(m[2]);
    // KRX regular session 09:00 ~ 15:30 KST
    return mins >= 540 && mins < 930 ? "장중 시세" : "마감 시세";
  }

  function renderMeta() {
    if (!state.meta) return;
    const sessionTag = detectMarketSession(state.meta.updatedLabel);
    const fundTxt = state.meta.fundamentalsCount
      ? ` · 재무·수급 ${fmtNum(state.meta.fundamentalsCount)}개`
      : "";
    $("metaBadge").textContent =
      `${sessionTag} ${state.meta.updatedLabel} · 전 종목 ${fmtNum(state.meta.totalStocks)}개${fundTxt}`;
  }

  function updateMorePresetsButtonLabel(isOpen) {
    const btn = $("btnToggleMorePresets");
    const drawer = $("morePresetsDrawer");
    if (!btn || !drawer) return;
    const extraCount = drawer.querySelectorAll(".preset-btn").length;
    btn.setAttribute("aria-expanded", String(isOpen));
    btn.textContent = isOpen ? "전략 접기 ▴" : `전략 더 보기 (+${extraCount}) ▾`;
  }

  function resetAllFilters() {
    state.search = "";
    $("searchInput").value = "";
    $("btnClearSearch").classList.add("hidden");
    state.noSpac = true;
    state.noHalted = true;
    state.noPref = true;
    state.onlyNews = false;
    state.kpiSignalFilter = null;
    applyPreset("recommended");
  }

  function bindControls() {
    // All preset buttons (primary + drawer)
    document.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyPreset(btn.dataset.preset);
      });
    });

    // Collapsible extra presets drawer
    $("btnToggleMorePresets").addEventListener("click", () => {
      const drawer = $("morePresetsDrawer");
      const nowOpen = drawer.classList.toggle("hidden") === false;
      updateMorePresetsButtonLabel(nowOpen);
    });

    // Recent viewed chips
    $("recentViewedList").addEventListener("click", (e) => {
      const btn = e.target.closest(".chip-link[data-jump]");
      if (!btn) return;
      const code = btn.dataset.jump;
      if (state.stockByCode.has(code)) {
        selectStock(code, true);
      }
    });

    // Market segmented
    $("marketSegmented").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.market = btn.dataset.market;
      state.page = 1;
      syncControlsFromState();
      applyFiltersAndRender();
    });

    // Search + clear button
    let searchTimer = null;
    const searchEl = $("searchInput");
    const clearBtn = $("btnClearSearch");
    searchEl.addEventListener("input", (e) => {
      const raw = e.target.value;
      clearBtn.classList.toggle("hidden", raw.length === 0);
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.search = raw.trim().toLowerCase();
        state.page = 1;
        applyFiltersAndRender();
      }, 120);
    });

    clearBtn.addEventListener("click", () => {
      searchEl.value = "";
      clearBtn.classList.add("hidden");
      state.search = "";
      state.page = 1;
      applyFiltersAndRender();
      searchEl.focus();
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
        state.kpiSignalFilter = null;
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

    // Detail columns toggle
    $("chkDetailCols").addEventListener("change", (e) => {
      state.showDetailCols = e.target.checked;
      syncColumnVisibility();
      renderTable();
    });

    // Sort dropdown (5 primary sorts)
    $("sortSelect").addEventListener("change", (e) => {
      const mapped = DROPDOWN_TO_COLSORT[e.target.value];
      if (mapped) {
        state.colSort = { ...mapped };
        state.page = 1;
        applyFiltersAndRender();
      }
    });

    // Clickable table column header sorting
    $("mainStockTable").querySelector("thead").addEventListener("click", (e) => {
      if (e.target.closest(".help-tip")) return;
      const th = e.target.closest("th.sortable[data-sort-col]");
      if (!th) return;
      const col = th.dataset.sortCol;
      if (state.colSort.col === col) {
        state.colSort.dir = state.colSort.dir === "desc" ? "asc" : "desc";
      } else {
        state.colSort = { col, dir: DEFAULT_COL_DIR[col] || "desc" };
      }
      state.page = 1;
      syncSortDropdown();
      applyFiltersAndRender();
    });

    // Clickable Signal KPI cards
    $("kpiCardStrongBuy").addEventListener("click", () => {
      state.kpiSignalFilter = state.kpiSignalFilter === "strong_buy" ? null : "strong_buy";
      state.page = 1;
      applyFiltersAndRender();
    });
    $("kpiCardBuyZone").addEventListener("click", () => {
      state.kpiSignalFilter = state.kpiSignalFilter === "buy_zone" ? null : "buy_zone";
      state.page = 1;
      applyFiltersAndRender();
    });

    // Reset
    $("btnReset").addEventListener("click", resetAllFilters);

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

    // Table row click + empty-state reset button
    $("stockTableBody").addEventListener("click", (e) => {
      if (e.target.closest("#btnEmptyReset")) {
        resetAllFilters();
        return;
      }
      const tr = e.target.closest("tr[data-code]");
      if (!tr) return;
      selectStock(tr.dataset.code, true);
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
    state.kpiSignalFilter = null;
    state.colSort = { ...(p.colSort || { col: "score", dir: "desc" }) };
    state.page = 1;
    syncControlsFromState();
    applyFiltersAndRender();
  }

  function syncSortDropdown() {
    const sel = $("sortSelect");
    if (!sel) return;
    for (const [optVal, cs] of Object.entries(DROPDOWN_TO_COLSORT)) {
      if (cs.col === state.colSort.col && cs.dir === state.colSort.dir) {
        sel.value = optVal;
        return;
      }
    }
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
      state.minDrawdown === 0
        ? "제한 없음 (전체)"
        : `고점에서 ${state.minDrawdown}%↑ 빠진 종목`;

    $("fromLowSlider").value = state.maxFromLow;
    $("fromLowVal").textContent =
      state.maxFromLow >= 200
        ? "제한 없음 (전체)"
        : `저점에서 +${state.maxFromLow}% 이내`;

    $("avgTvSlider").value = state.minAvgTv;
    $("avgTvVal").textContent =
      state.minAvgTv === 0 ? "제한 없음 (전체)" : `${state.minAvgTv}억 이상`;

    $("mcapSlider").value = state.minMcap;
    $("mcapVal").textContent =
      state.minMcap === 0 ? "제한 없음 (전체)" : `${fmtEok(state.minMcap)} 이상`;

    $("rsiSlider").value = state.maxRsi;
    $("rsiVal").textContent =
      state.maxRsi >= 100 ? "제한 없음 (전체)" : `RSI ${state.maxRsi} 이하`;

    $("chkNoSpac").checked = state.noSpac;
    $("chkNoHalted").checked = state.noHalted;
    $("chkNoPref").checked = state.noPref;
    $("chkOnlyNews").checked = state.onlyNews;
    $("chkDetailCols").checked = state.showDetailCols;
    syncSortDropdown();
  }

  function syncColumnVisibility() {
    const showFlowCol = Boolean(state.requiredFlow);
    const showDetail = Boolean(state.showDetailCols);
    $("mainStockTable")
      .querySelectorAll("thead th.detail-col")
      .forEach((th) => th.classList.toggle("hidden", !showDetail));
    $("mainStockTable")
      .querySelectorAll("thead th.flow-only-col")
      .forEach((th) => th.classList.toggle("hidden", !showFlowCol));
  }

  function renderHeaderSortIndicators() {
    const ths = $("mainStockTable").querySelectorAll("thead th.sortable");
    ths.forEach((th) => {
      const existing = th.querySelector(".sort-arrow");
      if (existing) existing.remove();
      const isActive = th.dataset.sortCol === state.colSort.col;
      th.classList.toggle("sort-active", isActive);
      if (isActive) {
        const span = document.createElement("span");
        span.className = "sort-arrow";
        span.textContent = state.colSort.dir === "desc" ? "▼" : "▲";
        th.appendChild(span);
      }
    });
  }

  function getFlowSortScore(s) {
    const fl = s.flow;
    if (!fl) return -999999;
    const sum5d = (fl.fAmt5d || 0) + (fl.iAmt5d || 0);
    if (state.requiredFlow === "foreign_3d") return (fl.fStreak || 0) * 10000 + (fl.fAmt5d || 0);
    if (state.requiredFlow === "inst_3d") return (fl.iStreak || 0) * 10000 + (fl.iAmt5d || 0);
    if (state.requiredFlow === "dual_3d") return (fl.dualStreak || 0) * 10000 + sum5d;
    return Math.max(fl.fStreak || 0, fl.iStreak || 0) * 10000 + sum5d;
  }

  function compareStocks(a, b) {
    const { col, dir } = state.colSort;
    const mul = dir === "asc" ? 1 : -1;
    let diff = 0;

    switch (col) {
      case "name":
        diff = a.name.localeCompare(b.name, "ko-KR");
        break;
      case "close":
        diff = (a.close || 0) - (b.close || 0);
        break;
      case "posPct":
        diff = (a.posPct ?? 999) - (b.posPct ?? 999);
        break;
      case "fstreak":
        diff = getFlowSortScore(a) - getFlowSortScore(b);
        break;
      case "drawdownPct":
        diff = (a.drawdownPct ?? 0) - (b.drawdownPct ?? 0);
        break;
      case "fromLowPct":
        diff = (a.fromLowPct ?? 999) - (b.fromLowPct ?? 999);
        break;
      case "rrRatio":
        diff = ((a.action && a.action.rrRatio) || 0) - ((b.action && b.action.rrRatio) || 0);
        break;
      case "signal": {
        const ra = SIGNAL_META[a.action?.signal]?.rank ?? -1;
        const rb = SIGNAL_META[b.action?.signal]?.rank ?? -1;
        diff = ra - rb || (a.score || 0) - (b.score || 0);
        break;
      }
      case "avgTv20Eok":
        diff = (a.avgTv20Eok || 0) - (b.avgTv20Eok || 0);
        break;
      case "guru":
        diff = (a.guruCount || 0) - (b.guruCount || 0) || (a.score || 0) - (b.score || 0);
        break;
      case "score":
      default:
        // Strictly monotonic on displayed `score`, tie-broken by 20d avg trading value
        diff = (a.score || 0) - (b.score || 0);
        break;
    }

    if (diff !== 0) return diff * mul;
    return (b.avgTv20Eok || 0) - (a.avgTv20Eok || 0);
  }

  function applyFiltersAndRender() {
    const q = state.search;
    const hasSearch = q.length > 0;

    const baseList = state.stocks.filter((s) => {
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
      if (state.requiredGuru) {
        if (state.requiredGuru === "ANY") {
          if (!s.guruTags || s.guruTags.length === 0) return false;
        } else if (!(s.guruTags && s.guruTags.includes(state.requiredGuru))) {
          return false;
        }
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

    state.baseFiltered = baseList;

    const list = state.kpiSignalFilter
      ? baseList.filter((s) => s.action && s.action.signal === state.kpiSignalFilter)
      : [...baseList];

    list.sort(compareStocks);
    state.filtered = list;

    // Trust fix: clear detail panel if filtered result is empty
    if (list.length === 0 && state.selectedCode !== null) {
      clearSelectedDetail();
    }

    syncColumnVisibility();
    renderHeaderSortIndicators();
    renderKpis();
    renderTable();
  }

  function renderKpis() {
    const base = state.baseFiltered;
    const total = state.filtered.length;
    const kospi = state.filtered.filter((s) => s.market === "KOSPI").length;
    const kosdaq = total - kospi;

    $("kpiMatched").textContent = `${fmtNum(total)}종목`;
    $("kpiMarketSplit").textContent = `KOSPI ${fmtNum(kospi)} · KOSDAQ ${fmtNum(kosdaq)}`;

    const strongCnt = base.filter((s) => s.action?.signal === "strong_buy").length;
    const buyCnt = base.filter((s) => s.action?.signal === "buy_zone").length;
    const guruCnt = base.filter((s) => (s.guruCount || 0) > 0).length;
    const flowCnt = base.filter(
      (s) => (s.flow?.fStreak || 0) >= 3 || (s.flow?.iStreak || 0) >= 3
    ).length;
    const guruOrFlowCnt = base.filter(
      (s) =>
        (s.guruCount || 0) > 0 ||
        (s.flow?.fStreak || 0) >= 3 ||
        (s.flow?.iStreak || 0) >= 3
    ).length;

    $("kpiStrongBuy").textContent = `${fmtNum(strongCnt)}종목`;
    $("kpiBuyZone").textContent = `${fmtNum(buyCnt)}종목`;
    $("kpiGuruFlow").textContent = `${fmtNum(guruOrFlowCnt)}종목`;
    $("kpiGuruFlowSub").textContent = `거장 ${fmtNum(guruCnt)}개 · 3일↑수급 ${fmtNum(flowCnt)}개`;

    $("kpiCardStrongBuy").classList.toggle("active-kpi", state.kpiSignalFilter === "strong_buy");
    $("kpiCardBuyZone").classList.toggle("active-kpi", state.kpiSignalFilter === "buy_zone");
  }

  function formatGuruBadgesForTable(s) {
    const gurus = s.guruTags || [];
    if (gurus.length === 0) return "";
    const fullNames = gurus.map((g) => GURU_META[g]?.full || g).join(", ");
    if (gurus.length <= 2) {
      return gurus
        .map(
          (g) =>
            `<span class="guru-mini" title="${escapeHtml(fullNames)}">${GURU_META[g]?.short || g}</span>`
        )
        .join("");
    }
    return `<span class="guru-mini" title="충족 거장: ${escapeHtml(fullNames)}">거장 ${gurus.length}/4</span>`;
  }

  function formatFlowCellHtml(s) {
    const fl = s.flow;
    if (!fl) return `<div class="sup-sub">-</div>`;
    const parts = [];
    if (fl.dualStreak >= 2) {
      parts.push(`<span class="flow-badge fb-dual">쌍끌이 ${fl.dualStreak}일</span>`);
    } else {
      if (fl.fStreak >= 2) parts.push(`<span class="flow-badge fb-buy">외인 ${fl.fStreak}일</span>`);
      if (fl.iStreak >= 2) parts.push(`<span class="flow-badge fb-buy">기관 ${fl.iStreak}일</span>`);
    }
    const sum5d =
      fl.fAmt5d != null && fl.iAmt5d != null
        ? Math.round((fl.fAmt5d + fl.iAmt5d) * 10) / 10
        : null;
    const sumCls = sum5d > 0 ? "text-up" : sum5d < 0 ? "text-down" : "";
    return `
      <div>${parts.join(" ") || `<span class="sup-sub">혼조</span>`}</div>
      <div class="sup-sub ${sumCls}">5일 ${fmtSignedEok(sum5d)}</div>`;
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

    const showDetail = Boolean(state.showDetailCols);
    const showFlowCol = Boolean(state.requiredFlow);
    const visibleColCount = 5 + (showDetail ? 4 : 0) + (showFlowCol ? 1 : 0);

    if (slice.length === 0) {
      $("stockTableBody").innerHTML = `
        <tr>
          <td colspan="${visibleColCount}" class="empty-cell">
            <div>현재 필터·검색 조건에 해당하는 종목이 없습니다.</div>
            <button type="button" id="btnEmptyReset" class="bt-run-btn" style="margin-top:10px;">필터 초기화</button>
          </td>
        </tr>`;
      return;
    }

    const detCls = showDetail ? "" : " hidden";
    const flowCls = showFlowCol ? "" : " hidden";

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
        if (!showFlowCol && fl) {
          if (fl.dualStreak >= 3) {
            flowBadgeHtml = `<span class="flow-badge fb-dual">쌍끌이 ${fl.dualStreak}일</span>`;
          } else if (fl.fStreak >= 3) {
            flowBadgeHtml = `<span class="flow-badge fb-buy">외인 ${fl.fStreak}일↑</span>`;
          } else if (fl.iStreak >= 3) {
            flowBadgeHtml = `<span class="flow-badge fb-buy">기관 ${fl.iStreak}일↑</span>`;
          }
        }
        const guruHtml = formatGuruBadgesForTable(s);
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
            <td class="sticky-col">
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
                <div class="range-track" title="52주 위치 ${s.posPct}% · 고점 대비 ${fmtPct(s.drawdownPct, false)} · 저점 대비 ${fmtPct(s.fromLowPct, true)}">
                  <div class="range-sup-band" style="left:${supStart.toFixed(1)}%;width:${Math.max(4, supEnd - supStart).toFixed(1)}%"></div>
                  <div class="range-dot" style="left:${curPos.toFixed(1)}%"></div>
                </div>
                <div class="range-labels">
                  <span>${fmtNum(s.low52w)}</span>
                  <span>${fmtNum(s.high52w)}</span>
                </div>
              </div>
            </td>
            <td class="num flow-only-col${flowCls}">${formatFlowCellHtml(s)}</td>
            <td class="num detail-col${detCls} text-down">${fmtPct(s.drawdownPct, false)}</td>
            <td class="num detail-col${detCls} text-emerald">${fmtPct(s.fromLowPct, true)}</td>
            <td class="num detail-col${detCls}">
              <div class="sup-text">${fmtNum(act.buyLow ?? s.supLow)}~${fmtNum(act.buyHigh ?? s.supHigh)}</div>
              <div class="sup-sub">${rrText}</div>
            </td>
            <td class="num">
              <span class="signal-badge ${sig.cls}">${sig.label}</span>
            </td>
            <td class="num detail-col${detCls}">
              <div>${fmtEok(s.avgTv20Eok)}</div>
              <div class="sup-sub">${fmtEok(s.marketCapEok)}</div>
            </td>
            <td class="num"><span class="score-pill ${scoreCls}">${s.score}</span></td>
          </tr>`;
      })
      .join("");

    $("stockTableBody").innerHTML = rowsHtml;
  }

  async function selectStock(code, userInitiated = false) {
    const stock = state.stockByCode.get(code);
    if (!stock) return;

    // Immediately clear previous stock's chart before awaiting shard load (prevents mismatch!)
    destroyChart();

    state.selectedCode = code;
    syncUrlCode(code);
    pushRecentViewed(stock);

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

    // Detail header shows chart pattern tags only (Guru Scorecard below is single source of truth)
    const tagBadges = (stock.tags || [])
      .map((t) => {
        const m = PATTERN_META[t];
        return m ? `<span class="pattern-mini ${m.cls}">${m.label}</span>` : "";
      })
      .join("");
    $("dTags").innerHTML = tagBadges || `<span class="pattern-mini">일반 구간</span>`;

    // Compact 1-line technical strip (replaces redundant 4-box repetition)
    const maParts = [
      stock.distMa20Pct != null ? `20일 ${fmtPct(stock.distMa20Pct, true)}` : null,
      stock.distMa60Pct != null ? `60일 ${fmtPct(stock.distMa60Pct, true)}` : null,
    ].filter(Boolean);
    $("dTechStrip").innerHTML = `
      <span>52주 최고 <b>${fmtWon(stock.high52w)}</b> (${stock.high52wDate.slice(5)}, ${fmtPct(stock.drawdownPct, false)})</span>
      <span>52주 최저 <b>${fmtWon(stock.low52w)}</b> (${stock.low52wDate.slice(5)}, ${fmtPct(stock.fromLowPct, true)})</span>
      <span>이평 <b>${maParts.join(" / ") || "-"}</b></span>
      <span>RSI <b>${stock.rsi14 ?? "-"}</b></span>
      <span>시총 <b>${fmtEok(stock.marketCapEok)}</b> · 거래대금 <b>${fmtEok(stock.avgTv20Eok)}</b></span>
    `;

    // Action Plan (Single source of truth for Buy / Stop / Target 1 / Target 2)
    renderActionPlan(stock);

    // Investor Flow & Volume Section
    renderFlowSection(stock);

    // 4-Guru Scorecard
    renderGuruScorecard(stock);

    // Concise Interpretation (without repeating price ranges)
    $("dDiagnosis").innerHTML = buildDiagnosis(stock);

    // External links
    const naverMain = `https://finance.naver.com/item/main.naver?code=${stock.code}`;
    const naverNews = `https://finance.naver.com/item/news.naver?code=${stock.code}`;
    const dartSearch = `https://dart.fss.or.kr/dsab007/main.do?option=corp&textCrpNm=${encodeURIComponent(stock.name)}`;
    const tvChart = `https://kr.tradingview.com/chart/?symbol=KRX:${stock.code}`;

    $("dExtLinks").innerHTML = `
      <a class="ext-btn" href="./sell.html?code=${stock.code}">매도 진단</a>
      <a class="ext-btn" href="${naverMain}" target="_blank" rel="noopener noreferrer">네이버 증권</a>
      <a class="ext-btn" href="${dartSearch}" target="_blank" rel="noopener noreferrer">DART 공시</a>
      <a class="ext-btn" href="${tvChart}" target="_blank" rel="noopener noreferrer">트레이딩뷰</a>
    `;
    $("dMoreNewsLink").href = naverNews;

    renderNews(stock, naverNews);

    if (userInitiated && window.innerWidth <= 1280) {
      $("detailPanel").scrollIntoView({ behavior: "smooth", block: "start" });
    }

    $("chartLoading").classList.remove("hidden");
    try {
      const candles = await loadCandles(stock);
      if (state.selectedCode !== code) return;
      activeCandles = candles;
      renderChart(stock, candles);
    } catch (err) {
      if (state.selectedCode !== code) return;
      $("chartContainer").innerHTML =
        `<div class="chart-loading">차트 데이터를 불러오지 못했습니다 (${escapeHtml(err.message)})</div>`;
    } finally {
      if (state.selectedCode === code) {
        $("chartLoading").classList.add("hidden");
      }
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

    const buyLow = a.buyLow ?? s.supLow;
    const buyHigh = a.buyHigh ?? s.supHigh;
    $("dSupLabel").textContent = `분할 매수 구간 (${s.supLabel})`;
    $("dBuyZone").textContent = `${fmtNum(buyLow)} ~ ${fmtNum(buyHigh)}원`;
    const inBuy = s.close <= buyHigh * 1.03;
    $("dBuySub").textContent = inBuy
      ? "현재가 분할 매수 가능 구간"
      : `매수상단 대비 ${fmtPct(((s.close - buyHigh) / Math.max(1, buyHigh)) * 100, true)} (눌림 대기)`;

    $("dStopLoss").textContent = fmtWon(a.stopLoss);
    const slVsBuy = buyLow > 0 ? ((a.stopLoss - buyLow) / buyLow) * 100 : -7.0;
    const slVsCur = s.close > 0 ? ((a.stopLoss - s.close) / s.close) * 100 : -(a.downsideSlPct ?? 0);
    $("dStopSub").textContent = `매수하단 대비 ${slVsBuy.toFixed(1)}% · 현재가 대비 ${slVsCur.toFixed(1)}%`;

    $("dTarget1").textContent = fmtWon(a.target1);
    $("dTarget1Sub").textContent = `현재가 대비 ${fmtPct(a.upsideT1Pct, true)} (1차 50% 익절)`;

    const t2Pct = ((a.target2 - s.close) / Math.max(1, s.close)) * 100;
    $("dTarget2").textContent = fmtWon(a.target2);
    $("dTarget2Sub").textContent = a.fairValue
      ? `현재가 대비 ${fmtPct(t2Pct, true)} · 추정 적정가 ${fmtWon(a.fairValue)}`
      : `현재가 대비 ${fmtPct(t2Pct, true)} (중기 추세 익절)`;
  }

  function streakBadgeHtml(streak, prefix) {
    if (!streak) return `<span class="pattern-mini">연속 없음</span>`;
    if (streak > 0) {
      return `<span class="flow-badge fb-buy">${prefix}${streak}일 연속순매수</span>`;
    }
    return `<span class="flow-badge fb-sell">${prefix}${Math.abs(streak)}일 연속순매도</span>`;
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
      hoverEl.textContent =
        "이 종목은 사전 수집 대상 외 종목입니다. 아래 네이버 증권 버튼에서 투자자별 매매동향을 확인하세요.";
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

    if (rows && rows.length) {
      const latestYmd = formatYmd(rows[rows.length - 1][0]);
      const marketDate = (state.meta?.updatedLabel || "").slice(0, 10);
      if (marketDate && latestYmd < marketDate) {
        subEl.textContent = `전일 확정 수급 기준 (${latestYmd} 마감 · 장중 당일 수급은 장후 집계)`;
      } else {
        subEl.textContent = `확정 수급 기준 (${formatYmd(rows[0][0]).slice(5)} ~ ${latestYmd.slice(5)} · ${rows.length}거래일)`;
      }
    } else {
      subEl.textContent = "확정 수급 기준 (최근 5~20거래일)";
    }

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

    renderFlowSvg(chartEl, rows, state.flowTab, renderHoverRow);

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

    const bPass = tags.has("buffett");
    const bMetric =
      f && (f.roe != null || f.opm != null)
        ? `ROE ${f.roe ?? "-"}% · 영업이익률 ${f.opm ?? "-"}% · 부채 ${f.debt ?? "-"}%`
        : "재무 수익성 데이터 부족";
    const bGuide =
      f && f.buffettFair
        ? `해자 추정가 ${fmtWon(f.buffettFair)} (할인 매수 ≤ ${fmtWon(Math.round(f.buffettFair * 0.82))})`
        : "기준: ROE≥13%, 영업이익률≥10%, 부채≤100%";

    const oPass = tags.has("oneil");
    let flowStr = "수급 데이터 없음";
    if (f && (f.foreignNet5d != null || f.instNet5d != null)) {
      const fDir = f.foreignNet5d > 0 ? "외인 순매수" : f.foreignNet5d < 0 ? "외인 순매도" : "외인 중립";
      const iDir = f.instNet5d > 0 ? "기관 순매수" : f.instNet5d < 0 ? "기관 순매도" : "기관 중립";
      flowStr = f.bothBuying ? "외인·기관 5일 쌍끌이 순매수" : `${fDir} · ${iDir}`;
    }
    const oMetric = `20일선 ${fmtPct(s.distMa20Pct, true)} · ${flowStr}`;
    const oGuide = `손절 ${fmtWon(s.action?.stopLoss)} (매수하단 기준 -7%) · 1차 익절 ${fmtWon(s.action?.target1)}`;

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
    const a = s.action;
    if (a) {
      if (a.signal === "strong_buy") {
        parts.push(
          `<strong>${escapeHtml(s.name)}</strong>은(는) 연중 레인지 하위 ${s.posPct}% 부근의 분할 매수 가능 구간이며 1차 익절 대비 손익비가 <strong>1:${a.rrRatio.toFixed(1)}</strong>로 유리합니다.`
        );
      } else if (a.signal === "buy_zone") {
        parts.push(
          `<strong>${escapeHtml(s.name)}</strong>은(는) 바닥 지지대 인근(연중 위치 ${s.posPct}%)에서 분할 매수 관심을 둘 만한 구간입니다.`
        );
      } else if (a.signal === "take_profit") {
        parts.push(
          `<strong>${escapeHtml(s.name)}</strong>은(는) 단기 과열(RSI ${s.rsi14 ?? "-"}) 또는 상단 구간에 진입해 신규 추격보다 보유자 중심의 분할 익절 점검이 적합합니다.`
        );
      } else if (s.close > (a.buyHigh ?? s.supHigh) * 1.12) {
        parts.push(
          `<strong>${escapeHtml(s.name)}</strong>은(는) 1차 지지대에서 이미 반등한 구간이므로 추격 매수보다 눌림 확인 후 분할 접근이 안전합니다.`
        );
      } else {
        parts.push(
          `<strong>${escapeHtml(s.name)}</strong>은(는) 현재 연중 레인지 ${s.posPct}% 위치에서 추세 및 지지선 유지 여부를 지켜볼 구간입니다.`
        );
      }
    }

    if (s.guruTags && s.guruTags.length > 0) {
      parts.push(`거장 4대 전략 중 <strong>${s.guruTags.length}개</strong>를 통과했습니다.`);
    }
    if (s.flow?.dualStreak >= 3) {
      parts.push(`최근 외국인·기관 <strong>${s.flow.dualStreak}일 연속 쌍끌이 순매수</strong>가 유입 중입니다.`);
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
      const res = await fetch(`./data/charts/shard_${shardName}.json?t=${Date.now()}`, {
        cache: "no-store",
      });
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
