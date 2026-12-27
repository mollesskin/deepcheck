/* Works on the page the person is looking at: labels over photos and videos, the panel and warnings. */
(() => {
  if (window.deepcheckOnPage) return;
  window.deepcheckOnPage = true;

  const MAX_ITEMS = 8;
  const MIN_SIDE = 120;
  const VIDEO_SHOTS = 3;
  const { t, fmt, esc } = DC;
  const WORDS = { ai: "chipAI", real: "chipReal", uncertain: "chipUnclear" };

  const host = document.createElement("deepcheck-layer");
  host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none";
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `<style>
    * { box-sizing: border-box; font-family: Manrope, "Segoe UI", system-ui, -apple-system, sans-serif; }
    .spot { position: fixed; overflow: hidden; border-radius: 10px; }
    .spot.wait { background: linear-gradient(100deg, transparent 30%, rgba(80,120,255,.35) 50%, transparent 70%) 0 0 / 220% 100%; animation: scan 1.3s linear infinite; box-shadow: inset 0 0 0 3px rgba(59,102,251,.75); }
    .spot.ai { box-shadow: inset 0 0 0 4px #c93636; } .spot.real { box-shadow: inset 0 0 0 4px #0f7a50; } .spot.uncertain { box-shadow: inset 0 0 0 4px #9a6400; }
    .spot canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
    .spot b { position: absolute; top: 9px; left: 9px; padding: 6px 11px; border-radius: 9px; background: #1f2a55; color: #fff; font-size: 14px; line-height: 1.2; font-weight: 800; }
    .ai b { background: #c93636; } .real b { background: #0f7a50; } .uncertain b { background: #8a5a00; }
    .panel, .toast { position: fixed; right: 16px; width: 340px; max-width: calc(100vw - 32px); padding: 18px; border-radius: 22px; background: #fff; color: #141a33; box-shadow: 0 18px 50px rgba(20,30,80,.34); pointer-events: auto; font-size: 14px; line-height: 1.5; }
    .panel { top: 16px; } .toast { top: 16px; display: flex; gap: 13px; animation: in .35s ease-out; }
    .toast.bad { background: #c93636; color: #fff; }
    header { display: flex; align-items: center; gap: 12px; }
    svg { flex: none; width: 46px; height: 46px; }
    h2 { flex: 1; margin: 0; font-size: 18px; line-height: 1.25; font-weight: 800; letter-spacing: -.02em; }
    p { margin: 0; } .panel > p { margin: 12px 0 0; color: #4b5570; }
    .counts { display: flex; gap: 7px; margin-top: 14px; }
    .counts span { flex: 1; padding: 9px 6px; border-radius: 13px; background: #f0f3fb; text-align: center; font-size: 12.5px; font-weight: 600; }
    .counts strong { display: block; font-size: 21px; line-height: 1.2; font-weight: 800; }
    .counts .c-ai { background: #ffe9e6; color: #a32626; } .counts .c-real { background: #e2f6ec; color: #0b613f; } .counts .c-unclear { background: #fff3da; color: #744b00; }
    .row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
    button { min-height: 42px; padding: 10px 15px; border: 0; border-radius: 13px; background: #e7edfd; color: #1f3fbf; font-size: 14px; font-weight: 700; cursor: pointer; }
    button.main { flex: 1; background: #315df5; color: #fff; } button:disabled { opacity: .6; cursor: default; }
    button.close { min-height: 34px; width: 34px; padding: 0; border-radius: 50%; background: #f0f3fb; color: #141a33; font-size: 19px; line-height: 1; }
    button:focus-visible { outline: 3px solid #ffc533; outline-offset: 2px; }
    .toast strong { display: block; margin-bottom: 3px; font-size: 16px; line-height: 1.3; } .toast button.close { margin-left: auto; flex: none; align-self: flex-start; height: 34px; }
    @keyframes scan { from { background-position: 160% 0; } to { background-position: -60% 0; } }
    @keyframes in { from { transform: translateY(-16px); opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .spot.wait, .toast { animation: none; } }
  </style><div id="spots"></div><div id="panel"></div><div id="toasts" role="alert"></div>`;
  const $ = (id) => root.getElementById(id);

  let run = null;   // the check on screen: { spots, state, id, heat }
  let busy = false;

  const ask = async (message) => {
    const answer = await chrome.runtime.sendMessage(message);
    if (!answer?.ok) throw new Error(answer?.error || "errServer");
    return answer.value;
  };

  /* ----- finding photos and videos on the screen ----- */

  function clip(element) {
    const box = element.getBoundingClientRect();
    const x = Math.max(0, box.left);
    const y = Math.max(0, box.top);
    const width = Math.min(innerWidth, box.right) - x;
    const height = Math.min(innerHeight, box.bottom) - y;
    return { x, y, width, height, share: (width * height) / (box.width * box.height || 1) };
  }

  function* everything(scope) {
    for (const element of scope.querySelectorAll("*")) {
      yield element;
      if (element.shadowRoot) yield* everything(element.shadowRoot);
    }
  }

  function findMedia() {
    const found = [];
    for (const element of everything(document)) {
      const video = element.tagName === "VIDEO";
      const picture = element.tagName === "IMG" || element.tagName === "CANVAS" ||
        /url\(/.test(getComputedStyle(element).backgroundImage);
      if (!video && !picture) continue;
      const rect = clip(element);
      if (rect.width < MIN_SIDE || rect.height < MIN_SIDE || rect.share < 0.35) continue;
      if (Math.max(rect.width / rect.height, rect.height / rect.width) > 5) continue;
      if (!element.checkVisibility?.({ opacityProperty: true, visibilityProperty: true })) continue;
      found.push({ element, video, rect, area: rect.width * rect.height });
    }
    found.sort((a, b) => Number(b.video) - Number(a.video) || b.area - a.area);
    const kept = [];
    for (const item of found) {
      // A page background behind the photos, or a poster under a video, is not a separate picture.
      const behind = !item.video && item.element.tagName !== "IMG" && item.element.querySelector("img, video, canvas, p, h1, h2, form");
      const same = kept.some(({ rect: r }) => {
        const w = Math.min(r.x + r.width, item.rect.x + item.rect.width) - Math.max(r.x, item.rect.x);
        const h = Math.min(r.y + r.height, item.rect.y + item.rect.height) - Math.max(r.y, item.rect.y);
        return w > 0 && h > 0 && w * h > 0.6 * Math.min(item.area, r.width * r.height);
      });
      if (!behind && !same) kept.push(item);
    }
    const videos = kept.filter((item) => item.video).slice(0, 2);
    return [...videos, ...kept.filter((item) => !item.video)].slice(0, MAX_ITEMS);
  }

  /* ----- drawing ----- */

  function follow() {
    if (!run) return;
    for (const spot of run.spots) {
      const box = spot.element.getBoundingClientRect();
      // The label belongs to the part that was checked, so it moves together with the element.
      Object.assign(spot.node.style, {
        left: `${box.left + spot.dx}px`, top: `${box.top + spot.dy}px`, width: `${spot.rect.width}px`, height: `${spot.rect.height}px`,
        display: spot.element.isConnected ? "" : "none"
      });
    }
    requestAnimationFrame(follow);
  }

  function label(spot) {
    const item = spot.result;
    spot.node.className = `spot ${item ? item.prediction : "wait"}`;
    let mark = spot.node.querySelector("b");
    if (!mark) spot.node.append(mark = document.createElement("b"));
    const part = item && fmt("aiPart", { n: Math.round(item.probability * 100) });
    mark.textContent = !item ? t("chipWait") : item.prediction === "ai" ? part : t(WORDS[item.prediction]) + (item.prediction === "real" ? "" : ` · ${part}`);
    const old = spot.node.querySelector("canvas");
    old?.remove();
    if (run.heat && spot.map?.clear) {
      const canvas = document.createElement("canvas");
      drawHeat(canvas, spot.map, Math.round(spot.rect.width), Math.round(spot.rect.height));
      spot.node.prepend(canvas);
    }
  }

  function panel() {
    if (!run) { $("panel").innerHTML = ""; return; }
    const { state, spots } = run;
    const count = (name) => spots.filter((s) => s.result?.prediction === name).length;
    const heads = { wait: "pageWait", none: "pageNone", error: "pageError" };
    const title = state !== "done" ? t(heads[state]) : count("ai") ? t("pageAI") : count("uncertain") ? t("pageUnclear") : t("pageReal");
    const text = { wait: fmt("pageWaitText", { n: spots.length }), none: t("pageNoneText"), error: t(run.error || "errServer"), done: t("pageNote") }[state];
    const note = run.heat && !run.building && spots.some((s) => s.map) ? t(spots.some((s) => s.map?.clear) ? "heatNote" : "heatFlat") : text;
    $("panel").innerHTML = `<section class="panel" role="status">
      <header>${window.DX_MASCOT}<h2>${esc(title)}</h2><button class="close" data-do="close" aria-label="${esc(t("close"))}">×</button></header>
      ${state === "done" ? `<div class="counts">
        <span class="c-ai"><strong>${count("ai")}</strong>${esc(t("chipAI"))}</span>
        <span class="c-real"><strong>${count("real")}</strong>${esc(t("chipReal"))}</span>
        <span class="c-unclear"><strong>${count("uncertain")}</strong>${esc(t("chipUnclear"))}</span></div>` : ""}
      <p>${esc(run.heatError ? t("heatFail") : note)}</p>
      ${state === "done" ? `<div class="row"><button class="main" data-do="report">${esc(t("openReport"))}</button>
        <button data-do="heat" ${run.building ? "disabled" : ""}>${esc(t(run.building ? "heatWait" : run.heat ? "heatHide" : "heatShow"))}</button></div>` : ""}
      ${state === "done" || state === "error" || state === "none" ? `<div class="row"><button data-do="again">${esc(t("again"))}</button></div>` : ""}
    </section>`;
  }

  /* ----- the check ----- */

  const painted = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 60))));

  async function check() {
    if (busy) return;
    busy = true;
    $("spots").innerHTML = "";
    $("toasts").innerHTML = "";
    document.documentElement.append(host);
    const items = findMedia();
    const mine = run = { state: items.length ? "wait" : "none", spots: [], heat: false };
    run.spots = items.map(({ element, video, rect }) => {
      const box = element.getBoundingClientRect();
      const node = document.createElement("div");
      $("spots").append(node);
      return { element, video, rect, node, dx: rect.x - box.left, dy: rect.y - box.top, result: null, map: null };
    });
    if (!items.length) { panel(); busy = false; return; }

    try {
      // Our own labels must not get into the screenshot.
      host.style.visibility = "hidden";
      await painted();
      const job = ask({
        type: "check-media", width: innerWidth, shots: items.some((i) => i.video) ? VIDEO_SHOTS : 1,
        items: items.map(({ video, rect: { x, y, width, height } }) => ({ video, rect: { x, y, width, height } }))
      });
      const answer = await job;
      if (run !== mine) return;
      run.spots.forEach((spot, i) => { spot.result = answer.items[i]; });
      Object.assign(run, { state: "done", id: answer.id });
    } catch (error) {
      if (run !== mine) return;
      Object.assign(run, { state: "error", error: error.message, spots: [] });
      $("spots").innerHTML = "";
    } finally {
      host.style.visibility = "";
      busy = false;
    }
    run.spots.forEach(label);
    follow();
    panel();
    // The map appears by itself where the answer is "AI".
    if (run.spots.some((s) => s.result?.prediction === "ai")) heat((s) => s.result.prediction === "ai");
  }

  function captured() {
    if (!run || run.state !== "wait") return;
    host.style.visibility = "";
    run.spots.forEach(label);
    follow();
    panel();
  }

  async function heat(filter = () => true) {
    const mine = run;
    Object.assign(run, { heat: true, building: true, heatError: false });
    panel();
    const order = run.spots.map((spot, index) => ({ spot, index })).filter(({ spot }) => !spot.map && filter(spot))
      .sort((a, b) => b.spot.result.probability - a.spot.result.probability).slice(0, 4);
    for (const { spot, index } of order) {
      try {
        spot.map = await ask({ type: "heat", id: mine.id, index });
      } catch { mine.heatError = true; }
      if (run !== mine) return;
      label(spot);
    }
    run.building = false;
    panel();
  }

  function close() {
    run = null;
    $("spots").innerHTML = "";
    panel();
    if (!$("toasts").children.length) host.remove();
  }

  $("panel").addEventListener("click", (event) => {
    const action = event.target.closest("[data-do]")?.dataset.do;
    if (action === "close") close();
    if (action === "again") check();
    if (action === "report") ask({ type: "open-report", id: run.id }).catch(() => {});
    if (action === "heat") {
      if (run.heat || run.spots.some((s) => s.map)) {
        run.heat = !run.heat;
        run.spots.forEach(label);
        panel();
      } else heat();
    }
  });
  addEventListener("keydown", (event) => { if (event.key === "Escape" && run && !busy) close(); });

  /* ----- warnings during a call ----- */

  function toast({ title, text, calm }) {
    document.documentElement.append(host);
    const node = document.createElement("section");
    node.className = `toast ${calm ? "" : "bad"}`;
    node.innerHTML = `${window.DX_MASCOT}<div><strong>${esc(title)}</strong><p>${esc(text)}</p></div><button class="close" aria-label="${esc(t("close"))}">×</button>`;
    const gone = () => { node.remove(); if (!run && !$("toasts").children.length) host.remove(); };
    node.querySelector("button").addEventListener("click", gone);
    setTimeout(gone, calm ? 5000 : 12000);
    $("toasts").replaceChildren(node);
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message.lang) DC.lang = message.lang;
    if (message.type === "page-check") check();
    if (message.type === "page-captured") captured();
    if (message.type === "toast") DC.settings().then(() => toast(message));
  });
})();
