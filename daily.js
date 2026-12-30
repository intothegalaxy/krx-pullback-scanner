(() => {
  "use strict";

  const GEMINI_KEY_STORAGE = "krx_gemini_api_key_v1";
  const GEMINI_MODEL_STORAGE = "krx_gemini_model_v1";
  const GEMINI_CACHE_STORAGE = "krx_gemini_summary_cache_v1";

  const TAG_LABELS = {
    bottom_support: "바닥 지지 근접",
    early_rebound: "초기 반등",
    pullback_shelf: "지지대 눌림",
    oversold_rsi: "RSI 과매도",
    vcp_breakout: "VCP 돌파",
    shrink_pullback: "거래량감소 눌림목",
    bottom_volume: "바닥 거래량급증",
    bollinger_squeeze: "볼린저 스퀴즈",
  };

  const GURU_LABELS = {
    graham: "그레이엄",
    lynch: "린치",
    buffett: "버핏",
    oneil: "오닐",
  };

  const state = {
    data: null,
    marketFilter: "ALL",
    selectedKey: null, // "KOSPI:005930"
    itemByKey: new Map(),
    localAiCache: {},
    isCallingGemini: false,
  };

  const $ = (id) => document.getElementById(id);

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
    return `${Math.round(eok).toLocaleString("ko-KR")}억`;
  };

  function escapeHtml(str) {
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function loadLocalCache() {
    try {
      const raw = localStorage.getItem(GEMINI_CACHE_STORAGE);
      state.localAiCache = raw ? JSON.parse(raw) : {};
    } catch {
      state.localAiCache = {};
    }
  }

  function saveLocalCache() {
    try {
      localStorage.setItem(GEMINI_CACHE_STORAGE, JSON.stringify(state.localAiCache));
    } catch {
      // ignore quota error
    }
  }

  function getSavedKey() {
    try {
      return (localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim();
    } catch {
      return "";
    }
  }

  function getSavedModel() {
    try {
      return localStorage.getItem(GEMINI_MODEL_STORAGE) || "gemini-2.5-flash";
    } catch {
      return "gemini-2.5-flash";
    }
  }

  function cacheKeyFor(item) {
    const dateTag = (state.data?.meta?.marketDateLabel || "").slice(0, 10);
    return `${dateTag}:${item.code}`;
  }

  function getEffectiveAi(item) {
    const cached = state.localAiCache[cacheKeyFor(item)];
    if (cached && cached.source === "gemini") return cached;
    return item.ai;
  }

  function verdictBadgeClass(verdict) {
    if (!verdict) return "sig-watch";
    if (verdict.includes("적극")) return "sig-strong_buy";
    if (verdict.includes("분할")) return "sig-buy_zone";
    return "sig-watch";
  }

  async function init() {
    loadLocalCache();
    bindControls();

    const savedKey = getSavedKey();
    if (savedKey) $("inputGeminiKey").value = savedKey;
    $("selectGeminiModel").value = getSavedModel();

    try {
      const res = await fetch(`./data/daily_picks.json?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(
          "daily_picks.json을 불러올 수 없습니다. scripts/generate_daily_picks.py를 실행해 생성하세요."
        );
      }
      state.data = await res.json();

      state.itemByKey.clear();
      for (const item of [...state.data.kospi, ...state.data.kosdaq]) {
        state.itemByKey.set(`${item.market}:${item.code}`, item);
      }

      renderMeta();
      renderLists();

      const urlCode = new URLSearchParams(window.location.search).get("code");
      if (urlCode) {
        for (const k of state.itemByKey.keys()) {
          if (k.endsWith(`:${urlCode}`)) {
            selectItem(k, false);
            break;
          }
        }
      }
    } catch (err) {
      $("dailyMetaBadge").textContent = "데이터 로드 실패";
      $("kospiCards").innerHTML = `<div class="empty-cell">${escapeHtml(err.message)}</div>`;
      $("kosdaqCards").innerHTML = "";
    }
  }

  function renderMeta() {
    const m = state.data.meta;
    const dateLabel = m.marketDateLabel || m.generatedLabel || "-";
    $("dailyMetaBadge").textContent =
      `선정 기준: ${dateLabel} · 코스피 ${m.kospiCount}개 + 코스닥 ${m.kosdaqCount}개`;
    const dateBadge = $("dailyDateBadge");
    if (dateBadge) {
      dateBadge.textContent = `📅 선정 기준일: ${dateLabel}`;
    }

    if (m.geminiCount > 0) {
      $("bannerModeChip").textContent = `✨ Gemini AI 자동 요약 완료 (${m.geminiCount}/20 · ${m.geminiModel})`;
      $("bannerText").textContent =
        "매일 장 마감 후 복합 점수 상위 20종목(코스피 10 · 코스닥 10)을 자동 선정하고 Gemini AI로 차트·재무·수급·뉴스 요약을 미리 생성했습니다.";
    } else if (getSavedKey()) {
      $("bannerModeChip").textContent = "✨ 브라우저 Gemini 키 연결됨";
      $("bannerText").textContent =
        "메인 '추천 눌림목'과 달리 복합 랭킹으로 코스피 10·코스닥 10을 추린 리스트입니다. 종목을 누른 뒤 '✨ Gemini 실시간 요약'으로 즉시 AI 브리핑을 받을 수 있습니다.";
    } else {
      $("bannerModeChip").textContent = "📊 정량·뉴스 요약 모드 (Gemini 키 연결 가능)";
      $("bannerText").textContent =
        "메인 '추천 눌림목'과 달리 복합 랭킹(눌림목+거장+4대패턴+수급+손익비)으로 코스피 10·코스닥 10을 추린 리스트입니다. 우측 '🔑 Gemini 키 설정'으로 실시간 AI 요약을 켤 수 있습니다.";
    }
  }

  function bindControls() {
    $("dailyMarketSeg").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.marketFilter = btn.dataset.mkt;
      $("dailyMarketSeg")
        .querySelectorAll(".seg-btn")
        .forEach((b) => b.classList.toggle("active", b === btn));
      $("kospiPanel").classList.toggle("hidden", state.marketFilter === "KOSDAQ");
      $("kosdaqPanel").classList.toggle("hidden", state.marketFilter === "KOSPI");
    });

    $("btnToggleKeyBox").addEventListener("click", () => {
      $("geminiKeyBox").classList.toggle("hidden");
    });

    $("btnSaveGeminiKey").addEventListener("click", () => {
      const key = $("inputGeminiKey").value.trim();
      const model = $("selectGeminiModel").value;
      if (!key) {
        alert("Gemini API 키를 입력해 주세요.");
        return;
      }
      localStorage.setItem(GEMINI_KEY_STORAGE, key);
      localStorage.setItem(GEMINI_MODEL_STORAGE, model);
      $("geminiKeyBox").classList.add("hidden");
      if (state.data) renderMeta();
      alert("브라우저에 Gemini API 키가 저장되었습니다. 이제 종목에서 '✨ Gemini 실시간 요약'을 바로 실행할 수 있습니다.");
    });

    $("btnClearGeminiKey").addEventListener("click", () => {
      localStorage.removeItem(GEMINI_KEY_STORAGE);
      $("inputGeminiKey").value = "";
      if (state.data) renderMeta();
      alert("저장된 Gemini API 키를 삭제했습니다.");
    });

    $("dailyListCol").addEventListener("click", (e) => {
      const card = e.target.closest(".daily-card[data-key]");
      if (!card) return;
      selectItem(card.dataset.key, true);
    });

    $("btnRunGeminiNow").addEventListener("click", () => {
      if (!state.selectedKey) return;
      const item = state.itemByKey.get(state.selectedKey);
      if (item) runLiveGeminiForItem(item);
    });
  }

  function renderCardsHtml(items) {
    if (!items || !items.length) {
      return `<div class="empty-cell">선정된 종목이 없습니다.</div>`;
    }
    return items
      .map((item) => {
        const key = `${item.market}:${item.code}`;
        const selCls = key === state.selectedKey ? "selected" : "";
        const chgCls = item.changePct > 0 ? "text-up" : item.changePct < 0 ? "text-down" : "";
        const ai = getEffectiveAi(item);
        const vCls = verdictBadgeClass(ai?.verdict);
        const isGem = ai?.source === "gemini";

        const reasonsHtml = (item.reasons || [])
          .slice(0, 3)
          .map((r) => `<span class="pattern-mini">${escapeHtml(r)}</span>`)
          .join("");

        return `
          <div class="daily-card ${selCls}" data-key="${key}">
            <div class="dc-left">
              <div class="dc-top">
                <span class="rank-pill">#${item.rank}</span>
                <strong class="dc-name">${escapeHtml(item.name)}</strong>
                <span class="code-text">${item.code}</span>
                ${isGem ? `<span class="gemini-mini">✨ Gemini</span>` : ""}
              </div>
              <div class="dc-reasons">${reasonsHtml}</div>
              <div class="dc-headline">${escapeHtml(ai?.headline || "")}</div>
            </div>
            <div class="dc-right">
              <div class="price-main">${fmtNum(item.close)}원</div>
              <div class="price-sub ${chgCls}">${fmtPct(item.changePct)} · 낙폭 ${item.drawdownPct}%</div>
              <div class="dc-badges">
                <span class="signal-badge ${vCls}">${escapeHtml(ai?.verdict || "관심")}</span>
                <span class="score-pill score-high">${item.pickScore}점</span>
              </div>
            </div>
          </div>`;
      })
      .join("");
  }

  function renderLists() {
    if (!state.data) return;
    $("kospiCards").innerHTML = renderCardsHtml(state.data.kospi);
    $("kosdaqCards").innerHTML = renderCardsHtml(state.data.kosdaq);
  }

  function selectItem(key, userInitiated = false) {
    const item = state.itemByKey.get(key);
    if (!item) return;
    state.selectedKey = key;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("code", item.code);
      window.history.replaceState(null, "", url.pathname + url.search);
    } catch {
      // ignore
    }
    renderLists();

    $("dailyDetailEmpty").classList.add("hidden");
    $("dailyDetailContent").classList.remove("hidden");

    if (userInitiated && window.innerWidth <= 1280) {
      $("dailyDetailPanel").scrollIntoView({ behavior: "smooth", block: "start" });
    }

    $("dpRank").textContent = `${item.market} #${item.rank}`;
    const mktEl = $("dpMarket");
    mktEl.textContent = item.market;
    mktEl.className = `market-badge mkt-${item.market}`;
    $("dpName").textContent = item.name;
    $("dpCode").textContent = `${item.code}.${item.market === "KOSPI" ? "KS" : "KQ"}`;

    $("dpPrice").textContent = fmtWon(item.close);
    const chgEl = $("dpChange");
    chgEl.textContent = `${fmtPct(item.changePct)} · 추천 ${item.pickScore}점`;
    chgEl.className = `detail-change ${
      item.changePct > 0 ? "text-up" : item.changePct < 0 ? "text-down" : ""
    }`;

    const guruBadges = (item.guruTags || [])
      .map((g) => `<span class="guru-mini">✓ ${GURU_LABELS[g] || g}</span>`)
      .join("");
    const tagBadges = (item.tags || [])
      .map((t) => `<span class="pattern-mini">${TAG_LABELS[t] || t}</span>`)
      .join("");
    $("dpTags").innerHTML = guruBadges + tagBadges;

    renderAiCard(item);

    // Action plan & Flow
    const a = item.action || {};
    const fl = item.flow || {};
    const f = item.fund || {};
    $("dpRrBadge").textContent =
      a.rrRatio != null ? `손익비 1 : ${Number(a.rrRatio).toFixed(2)}` : "손익비 -";
    $("dpBuyZone").textContent = `${fmtNum(a.buyLow)} ~ ${fmtNum(a.buyHigh)}원`;
    $("dpFlowBrief").textContent = fl.fAmt5d != null
      ? `5일 외인 ${fl.fAmt5d >= 0 ? "+" : ""}${fl.fAmt5d}억 · 기관 ${fl.iAmt5d >= 0 ? "+" : ""}${fl.iAmt5d}억`
      : `20일 평균 거래대금 ${fmtEok(item.avgTv20Eok)}`;

    $("dpStopLoss").textContent = fmtWon(a.stopLoss);
    const slVsBuy = a.buyLow > 0 ? ((a.stopLoss - a.buyLow) / a.buyLow) * 100 : -7.0;
    const slVsCur = item.close > 0 ? ((a.stopLoss - item.close) / item.close) * 100 : -(a.downsideSlPct ?? 0);
    $("dpStopSub").textContent = `매수하단 대비 ${slVsBuy.toFixed(1)}% · 현재가 대비 ${slVsCur.toFixed(1)}%`;
    $("dpTarget1").textContent = fmtWon(a.target1);
    $("dpTarget1Sub").textContent = `현재가 대비 ${fmtPct(a.upsideT1Pct)}`;
    $("dpTarget2").textContent = fmtWon(a.target2);
    $("dpFundBrief").textContent = [
      f.per ? `PER ${f.per}` : null,
      f.pbr ? `PBR ${f.pbr}` : null,
      f.roe != null ? `ROE ${f.roe}%` : null,
    ]
      .filter(Boolean)
      .join(" · ") || `시총 ${fmtEok(item.marketCapEok)}`;

    const naverMain = `https://finance.naver.com/item/main.naver?code=${item.code}`;
    const naverNews = `https://finance.naver.com/item/news.naver?code=${item.code}`;
    const dartUrl = `https://dart.fss.or.kr/dsab007/main.do?option=corp&textCrpNm=${encodeURIComponent(item.name)}`;
    $("dpExtLinks").innerHTML = `
      <a class="ext-btn" href="./index.html?code=${item.code}">1년 차트·수급</a>
      <a class="ext-btn" href="./sell.html?code=${item.code}">매도 타이밍</a>
      <a class="ext-btn" href="${naverMain}" target="_blank" rel="noopener noreferrer">네이버 증권</a>
      <a class="ext-btn" href="${dartUrl}" target="_blank" rel="noopener noreferrer">DART 공시</a>
    `;
    $("dpMoreNews").href = naverNews;

    const arts = item.news || [];
    if (!arts.length) {
      $("dpNewsList").innerHTML = `<div class="news-empty">수집된 최근 뉴스가 없습니다. <a href="${naverNews}" target="_blank" rel="noopener noreferrer" style="color:var(--emerald);">네이버 뉴스 바로가기 →</a></div>`;
    } else {
      $("dpNewsList").innerHTML = arts
        .map(
          (n) => `
          <a class="news-item" href="${escapeHtml(n.url)}" target="_blank" rel="noopener noreferrer">
            <div class="news-title">${escapeHtml(n.title)}</div>
            ${n.summary ? `<div class="news-summary">${escapeHtml(n.summary)}</div>` : ""}
            <div class="news-meta">${escapeHtml(n.office)} · ${escapeHtml(n.date)}</div>
          </a>`
        )
        .join("");
    }
  }

  function renderAiCard(item) {
    const ai = getEffectiveAi(item) || {};
    const isGem = ai.source === "gemini";

    const srcEl = $("dpAiSourceBadge");
    srcEl.textContent = isGem
      ? `✨ Gemini AI 요약 (${ai.model || "gemini"})`
      : "📊 정량·뉴스 자동 요약";
    srcEl.className = isGem ? "gemini-chip gemini-active" : "gemini-chip";

    const vEl = $("dpVerdictBadge");
    vEl.textContent = ai.verdict || "분할 매수 관심";
    vEl.className = `signal-badge ${verdictBadgeClass(ai.verdict)}`;

    $("dpHeadline").textContent = ai.headline || "-";
    $("dpOverview").textContent = ai.overview || "-";

    $("dpBullList").innerHTML = (ai.bullPoints || [])
      .map((p) => `<li>${escapeHtml(p)}</li>`)
      .join("");
    $("dpRiskList").innerHTML = (ai.riskPoints || [])
      .map((p) => `<li>${escapeHtml(p)}</li>`)
      .join("");
    $("dpStrategy").textContent = ai.strategy || "-";
    $("dpNewsDigest").textContent = ai.newsDigest || "-";
  }

  async function runLiveGeminiForItem(item) {
    if (state.isCallingGemini) return;
    const apiKey = getSavedKey();
    if (!apiKey) {
      $("geminiKeyBox").classList.remove("hidden");
      $("inputGeminiKey").focus();
      return;
    }

    const model = getSavedModel();
    const btn = $("btnRunGeminiNow");
    state.isCallingGemini = true;
    btn.disabled = true;
    btn.textContent = "✨ Gemini 분석 중...";

    try {
      const a = item.action || {};
      const f = item.fund || {};
      const fl = item.flow || {};
      const tags = (item.tags || []).map((t) => TAG_LABELS[t] || t).join(", ") || "없음";
      const gurus = (item.guruTags || []).map((g) => GURU_LABELS[g] || g).join(", ") || "없음";
      const newsLines =
        (item.news || [])
          .slice(0, 5)
          .map((n) => `- [${n.date}] ${n.title} (${n.office}): ${n.summary || ""}`)
          .join("\n") || "- 최근 뉴스 없음";

      const prompt = `당신은 한국 주식시장(KOSPI/KOSDAQ) 전문 퀀트·펀더멘털 애널리스트입니다.
아래 실제 장 마감 데이터를 근거로 투자자가 30초 안에 핵심을 파악할 수 있도록 객관적이고 간결한 한국어 요약을 작성하세요. (과장 금지, 제공된 수치만 인용)

[종목 정보]
- 종목명: ${item.name} (${item.code}, ${item.market}) / ${item.market} 추천 ${item.rank}위 (종합 ${item.pickScore}점)
- 현재가: ${fmtNum(item.close)}원 (${fmtPct(item.changePct)}) / 시총 ${item.marketCapEok}억 / 20일 거래대금 ${item.avgTv20Eok}억
- 52주 고점 대비 ${item.drawdownPct}% / 52주 저점 대비 +${item.fromLowPct}% / RSI(14) ${item.rsi14 ?? "-"}
- 포착 전략: ${tags} / 충족 거장: ${gurus}
- 재무: PER ${f.per ?? "-"} / PBR ${f.pbr ?? "-"} / ROE ${f.roe ?? "-"}% / 영업이익률 ${f.opm ?? "-"}% / 부채 ${f.debt ?? "-"}% / PEG ${f.peg ?? "-"}
- 최근 수급: 외인 ${fl.fStreak ?? 0}일 연속(5일 ${fl.fAmt5d ?? 0}억) / 기관 ${fl.iStreak ?? 0}일 연속(5일 ${fl.iAmt5d ?? 0}억) / 쌍끌이 ${fl.dualStreak ?? 0}일
- 자동 타점: 분할매수 ${fmtNum(a.buyLow)}~${fmtNum(a.buyHigh)}원 / 손절 ${fmtNum(a.stopLoss)}원 / 1차익절 ${fmtNum(a.target1)}원 / 2차목표 ${fmtNum(a.target2)}원 / 손익비 1:${a.rrRatio ?? "-"}

[최신 뉴스]
${newsLines}

반드시 아래 JSON 스키마만 반환하세요:
{
  "verdict": "적극 매수 검토" | "분할 매수 관심" | "조건부 눌림 대기",
  "headline": "핵심 한 줄 요약 (45자 이내)",
  "overview": "차트·재무·수급·뉴스를 종합한 3문장 핵심 진단",
  "bullPoints": ["핵심 긍정 포인트 1", "핵심 긍정 포인트 2", "핵심 긍정 포인트 3"],
  "riskPoints": ["주의해야 할 리스크 1", "주의해야 할 리스크 2"],
  "strategy": "분할 매수 구간, 손절 기준, 1·2차 익절 전략 2문장",
  "newsDigest": "최신 뉴스 핵심 요약 1~2문장"
}`;

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.25,
            maxOutputTokens: 900,
            responseMimeType: "application/json",
          },
        }),
      });
      if (!res.ok) {
        const errTxt = await res.text();
        throw new Error(`HTTP ${res.status}: ${errTxt.slice(0, 140)}`);
      }
      const raw = await res.json();
      let text = raw?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      text = text.replace(/^```json\s*|\s*```$/g, "").trim();
      const parsed = JSON.parse(text);

      state.localAiCache[cacheKeyFor(item)] = {
        source: "gemini",
        model,
        verdict: parsed.verdict || "분할 매수 관심",
        headline: parsed.headline || "",
        overview: parsed.overview || "",
        bullPoints: (parsed.bullPoints || []).slice(0, 3),
        riskPoints: (parsed.riskPoints || []).slice(0, 2),
        strategy: parsed.strategy || "",
        newsDigest: parsed.newsDigest || "",
      };
      saveLocalCache();
      renderLists();
      renderAiCard(item);
    } catch (err) {
      alert(`Gemini API 호출에 실패했습니다: ${err.message}`);
    } finally {
      state.isCallingGemini = false;
      btn.disabled = false;
      btn.textContent = "✨ Gemini 실시간 요약";
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
