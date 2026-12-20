(() => {
  "use strict";

  const PAGE_SIZE = 50;

  const GROUP_META = {
    chart: { label: "차트 눌림목", cls: "bt-grp-chart" },
    guru: { label: "거장·매매타점", cls: "bt-grp-guru" },
    sell: { label: "매도 시그널 검증", cls: "bt-grp-sell" },
  };

  const state = {
    raw: null,
    mode: "hold", // "hold" | "plan"
    market: "ALL", // "ALL" | "KOSPI" | "KOSDAQ"
    period: "all", // "all" | "nov1" | "nov2" | "dec"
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
  const fmtWon = (n) => (n == null ? "-" : `${Math.round(n).toLocaleString("ko-KR")}원`);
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

  function median(arr) {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  function filterByGlobal(trades) {
    return trades.filter((t) => {
      if (state.market !== "ALL" && t.market !== state.market) return false;
      const ymd = t.entryYmd;
      if (state.period === "nov1" && !(ymd >= 20261101 && ymd <= 20261115)) return false;
      if (state.period === "nov2" && !(ymd >= 20261116 && ymd <= 20261130)) return false;
      if (state.period === "dec" && !(ymd >= 20261201 && ymd <= 20261218)) return false;
      return true;
    });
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
    const pnlMan = rets.reduce((a, b) => a + b, 0); // 100만원 * r% = r 만원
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

  async function init() {
    bindControls();
    try {
      const res = await fetch("./data/backtest.json");
      if (!res.ok) {
        throw new Error(
          "backtest.json을 불러올 수 없습니다. scripts/backtest_krx.py를 실행해 데이터를 생성하세요."
        );
      }
      state.raw = await res.json();
      const m = state.raw.meta;
      $("btMetaBadge").textContent =
        `검증 기간: ${m.startDate} ~ ${m.endDate} · 스캔 ${fmtNum(m.scannedStocks)}종목`;
      recomputeAndRender();
    } catch (err) {
      $("btMetaBadge").textContent = "데이터 로드 실패";
      $("btSummaryBody").innerHTML = `
        <tr><td colspan="9" class="empty-cell">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  function bindControls() {
    $("btModeSeg").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.mode = btn.dataset.mode;
      $("btModeSeg").querySelectorAll(".seg-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      state.page = 1;
      recomputeAndRender();
    });

    $("btMarketSeg").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.market = btn.dataset.market;
      $("btMarketSeg").querySelectorAll(".seg-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      state.page = 1;
      recomputeAndRender();
    });

    $("btPeriodSeg").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.period = btn.dataset.period;
      $("btPeriodSeg").querySelectorAll(".seg-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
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

    $("btModeDesc").textContent =
      state.mode === "hold"
        ? `평가 기준: 최초 조건 일치일 종가 매수 → ${state.raw.meta.endDate} 종가 보유 평가`
        : `평가 기준: 최초 조건 일치일 종가 매수 → 장중 손절선/1차 익절가 자동 청산 (미도달 시 ${state.raw.meta.endDate} 종가)`;

    $("thPlanOrBest").textContent =
      state.mode === "plan" ? "익절 / 손절 건수" : "최고 / 최저 종목";
    $("thExitPrice").textContent =
      state.mode === "plan" ? "청산가 (또는 12/18)" : "12/18 종가";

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
    const maxAbs = Math.max(
      8,
      ...list.map((s) => Math.abs(s.avgRet || 0))
    );

    const html = list
      .map((s) => {
        const grp = GROUP_META[s.group] || GROUP_META.chart;
        const selectedCls = s.id === state.selectedId ? "selected" : "";
        const retCls = s.avgRet > 0 ? "text-up" : s.avgRet < 0 ? "text-down" : "";
        const medCls = s.medRet > 0 ? "text-up" : s.medRet < 0 ? "text-down" : "";
        const pnlCls = s.pnlMan > 0 ? "text-up" : s.pnlMan < 0 ? "text-down" : "";

        // Diverging center bar for avgRet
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
      `${strat.desc} | 현재 모드 평균 수익률 ${fmtPct(strat.avgRet)} · 승률 ${strat.winRate.toFixed(1)}%`;

    let list = [...strat.trades];
    if (state.tradeSearch) {
      const q = state.tradeSearch;
      list = list.filter(
        (t) => t.name.toLowerCase().includes(q) || t.code.includes(q)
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
        const pnlWon = Math.round(ret * 10000); // 1,000,000 * ret%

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
    const headers = [
      "전략",
      "종목코드",
      "종목명",
      "시장",
      "최초진입일",
      "진입가",
      "12/18종가",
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
    a.download = `krx_backtest_${state.selectedId}_202611_1218.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
