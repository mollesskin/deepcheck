const { t, fmt, tk, esc, clock } = DC;
const $ = (id) => document.getElementById(id);
const id = Number(new URLSearchParams(location.search).get("id"));

// The same weights as in frontend/checks.js.
const WEIGHTS = { code: 3, money: 3, remote: 3, secrecy: 2, authority: 2, threat: 2, family: 2, prize: 2, urgency: 1, link: 1, face: 2 };
function levelOf(keys, exam) {
  if (exam) return keys.length >= 2 ? "high" : keys.length ? "medium" : "low";
  const score = keys.reduce((sum, key) => sum + (WEIGHTS[key] || 0), 0);
  if ((keys.some((key) => WEIGHTS[key] === 3) && score >= 4) || score >= 6) return "high";
  return score >= 2 ? "medium" : "low";
}

const when = (time) => new Date(time).toLocaleString({ en: "en-GB", ru: "ru-RU", kz: "kk-KZ" }[DC.lang], { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
const top_ = (cls, title, text, small) => `<section class="top ${cls}"><img src="icons/${["ai", "high", "medium"].includes(cls) ? "mascot-alert" : "mascot"}.webp" alt=""><div><h1>${esc(title)}</h1><p>${esc(text)}</p><small>${esc(small)}</small></div></section>`;
const facts = (rows) => `<dl class="facts">${rows.map(([name, value]) => `<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>`;

/* ----- photos and videos of a page ----- */

const WORDS = { ai: "chipAI", real: "chipReal", uncertain: "chipUnclear" };

function drawMap(card, map) {
  const image = card.querySelector("img");
  const canvas = card.querySelector("canvas") || card.querySelector(".shot").appendChild(document.createElement("canvas"));
  // The photo keeps its shape inside the frame, so the map covers only the photo.
  const scale = Math.min(image.clientWidth / image.naturalWidth, image.clientHeight / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  drawHeat(canvas, map, image.naturalWidth, image.naturalHeight);
  Object.assign(canvas.style, { width: `${width}px`, height: `${height}px`, left: `${(image.clientWidth - width) / 2}px`, top: `${(image.clientHeight - height) / 2}px` });
  card.querySelector(".heat-text").textContent = t(map.clear ? "heatNote" : "heatFlat");
}

async function toggleHeat(card, item, index) {
  const button = card.querySelector("button");
  const canvas = card.querySelector("canvas");
  if (canvas) {
    canvas.remove();
    card.querySelector(".heat-text").textContent = "";
    button.textContent = t("heatShow");
    return;
  }
  button.disabled = true;
  button.textContent = t("heatWait");
  try {
    if (!item.heat) {
      const answer = await chrome.runtime.sendMessage({ type: "heat", id, index });
      if (!answer.ok) throw new Error(answer.error);
      item.heat = answer.value;
    }
    drawMap(card, item.heat);
    button.textContent = t("heatHide");
  } catch {
    card.querySelector(".heat-text").textContent = t("heatFail");
    button.textContent = t("heatShow");
  }
  button.disabled = false;
}

async function pageReport(report) {
  const count = (name) => report.items.filter((item) => item.prediction === name).length;
  const main = count("ai") ? "ai" : count("uncertain") ? "uncertain" : "real";
  $("body").innerHTML = `
    ${top_(main, t({ ai: "pageAI", uncertain: "pageUnclear", real: "pageReal" }[main]), fmt("repText", { n: report.items.length, a: count("ai"), r: count("real"), u: count("uncertain") }), `${report.title} · ${report.host} · ${when(report.id)}`)}
    <h2>${esc(t("repItems"))}</h2>
    <div class="cards">${report.items.map((item) => `
      <article class="card"><div class="shot"><img src="${URL.createObjectURL(item.blob)}" alt=""></div>
        <h3 class="${item.prediction}"><span>${esc(t(WORDS[item.prediction]))}</span><span>${esc(fmt("aiPart", { n: Math.round(item.probability * 100) }))}</span></h3>
        <div class="bar"><i style="left:${Math.round(item.probability * 100)}%"></i></div>
        <p class="votes">${esc(t(item.video ? "repVideo" : "repPhoto"))} · ${esc(t("repVotes"))}: ${item.models.map((m) => `${Math.round(m.ai_probability * 100)}%`).join(", ")}</p>
        <button type="button">${esc(t("heatShow"))}</button><p class="heat-text"></p></article>`).join("")}</div>
    <p class="note">${esc(t("pageNote"))}</p>`;
  const cards = [...document.querySelectorAll(".card")];
  await Promise.all(cards.map((card) => card.querySelector("img").decode().catch(() => {})));
  cards.forEach((card, index) => {
    const item = report.items[index];
    card.querySelector("button").addEventListener("click", () => toggleHeat(card, item, index));
    if (item.heat) toggleHeat(card, item, index);
  });
}

/* ----- a recorded call ----- */

function callReport(report) {
  const exam = report.kind !== "call";
  const keys = [...new Set(report.events.map((event) => event.key))];
  const level = levelOf(keys, exam);
  const title = exam ? t("lvx_" + level) : t(level === "low" && keys.length ? "lv_low_some" : "lv_" + level);
  const todo = exam ? (keys.length ? ["do_compare", "do_document", "do_fair"] : ["do_compare"])
    : keys.length ? [...["code", "money", "remote", "link"].filter((key) => keys.includes(key)).map((key) => "do_" + key), "do_back"] : ["do_calm"];
  const url = URL.createObjectURL(report.file);
  const name = `deepcheck-${new Date(report.started).toISOString().slice(0, 10)}.webm`;
  $("body").innerHTML = `
    ${top_(level, title, exam ? tk("lvxd_" + level, report.kind) : t("lvd_" + level), `${t({ call: "kindCall", exam: "kindExam", interview: "kindInterview" }[report.kind])} · ${report.title} · ${when(report.started)}`)}
    ${facts([[t("sumLength"), clock(report.seconds)], [t("sumCount"), report.events.length], [t("sumFirst"), report.events.length ? clock(report.events[0].sec) : "—"], [t("sumFrames"), report.total ? fmt("sumOf", { a: report.flagged, n: report.total }) : "—"]])}
    ${report.failed ? `<p class="message">${esc(t("repFailed"))}</p>` : ""}
    <h2>${esc(t("sumWhat"))}</h2>
    ${report.events.length ? `<ol class="moments">${report.events.map((event) => `<li><time>${clock(event.sec)}</time><div><strong>${esc(t("sig_" + event.key))}</strong>${event.quote ? `<q>${esc(event.quote)}</q>` : ""}<p>${esc(t("sigd_" + event.key))}</p>${(event.shots || []).map((src) => `<img src="${src}" alt="">`).join("")}</div></li>`).join("")}</ol>` : `<p>${esc(t("sumNone"))}</p>`}
    <h2>${esc(t("sumDo"))}</h2>
    <ul class="todo">${todo.map((key) => `<li>${esc(tk(key, report.kind))}</li>`).join("")}</ul>
    ${report.shots.length ? `<h2>${esc(tk("sumShots", report.kind))}</h2><div class="shots">${report.shots.map((shot) => `<figure><img src="${shot.src}" alt=""><figcaption>${clock(shot.sec)}</figcaption></figure>`).join("")}</div>` : ""}
    <h2 class="no-print">${esc(t("repRecord"))}</h2>
    <video src="${url}" controls></video>
    <p><a class="button" href="${url}" download="${name}">${esc(fmt("sumRecord", { size: `${(report.file.size / 1048576).toFixed(1)} MB` }))}</a></p>
    ${exam ? "" : `<h2>${esc(t("sumText"))}</h2><p class="talk">${esc(report.text || t("sumNoSpeech"))}</p>`}
    <p class="note">${esc(exam ? tk("sumLimitExam", report.kind) : t("sumLimit"))}</p>`;
}

(async () => {
  await DC.settings();
  document.documentElement.lang = DC.lang === "kz" ? "kk" : DC.lang;
  $("pdf").textContent = t("sumPdf");
  $("remove").textContent = t("repDelete");
  const report = await DC.getReport(id);
  if (!report) {
    $("body").innerHTML = `<p>${esc(t("repMissing"))}</p>`;
    $("pdf").remove();
    return $("remove").remove();
  }
  document.title = `DeepCheck · ${report.title}`;
  $("pdf").addEventListener("click", () => print());
  $("remove").addEventListener("click", async () => { await DC.removeReport(id); location.reload(); });
  if (report.type === "page") await pageReport(report); else callReport(report);
})();
