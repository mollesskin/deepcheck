/* Service worker: hotkeys, screenshots for the page check, and starting and ending a recording. */
importScripts("texts.js", "common.js");

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function notify(title, message, id = "deepcheck") {
  chrome.notifications.create(id, { type: "basic", iconUrl: "icons/128.png", title, message, priority: 2 });
}

// The scripts are added to a page once, and only when the person asks for a check or a recording.
async function putOnPage(tabId) {
  const target = { tabId };
  const [{ result }] = await chrome.scripting.executeScript({ target, func: () => Boolean(window.deepcheckOnPage) });
  if (!result) await chrome.scripting.executeScript({ target, files: ["texts.js", "common.js", "heat.js", "content.js"] });
}

/* ===== Page check ===== */

async function checkPage(tab) {
  const settings = await DC.settings();
  try {
    await putOnPage(tab.id);
    await chrome.tabs.sendMessage(tab.id, { type: "page-check", lang: settings.lang });
  } catch (error) {
    console.warn("DeepCheck page check:", error.message);
    notify("DeepCheck", DC.t("errPage"));
  }
}

async function crop(bitmap, rect, scale, side) {
  const width = Math.max(1, Math.round(rect.width * scale));
  const height = Math.max(1, Math.round(rect.height * scale));
  const small = Math.min(1, side / Math.max(width, height));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(width * small)), Math.max(1, Math.round(height * small)));
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, rect.x * scale, rect.y * scale, width, height, 0, 0, canvas.width, canvas.height);
  return canvas.convertToBlob({ type: "image/jpeg", quality: 0.93 });
}

// The page sends the places of its photos and videos; the answer is one verdict for each.
async function checkMedia(message, tab) {
  const { server } = await DC.settings();
  const blobs = message.items.map(() => []);
  for (let shot = 0; shot < message.shots; shot++) {
    if (shot) await sleep(900);   // Chrome allows two screenshots a second
    const url = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
    const bitmap = await createImageBitmap(await (await fetch(url)).blob());
    const scale = bitmap.width / message.width;
    for (const [i, item] of message.items.entries()) {
      if (!shot || item.video) blobs[i].push(await crop(bitmap, item.rect, scale, 1024));
    }
    bitmap.close();
  }
  chrome.tabs.sendMessage(tab.id, { type: "page-captured" }).catch(() => {});

  const flat = blobs.flat();
  const answer = await DC.sendFrames(server, flat);
  let at = 0;
  const items = message.items.map((item, i) => {
    const frames = answer.frames.slice(at, at += blobs[i].length);
    const sorted = frames.map((f) => f.ai_probability).sort((a, b) => a - b);
    const middle = sorted[Math.floor(sorted.length / 2)];
    const typical = frames.find((f) => f.ai_probability === middle);
    return { video: item.video, probability: middle, prediction: typical.prediction, models: typical.models, blob: blobs[i][frames.indexOf(typical)], heat: null };
  });
  const report = { id: Date.now(), type: "page", host: new URL(tab.url).hostname, title: tab.title, items };
  await DC.saveReport(report);
  return { id: report.id, items: items.map(({ blob, ...rest }) => rest) };
}

async function heatFor({ id, index }) {
  const report = await DC.getReport(id);
  const item = report.items[index];
  if (!item.heat) {
    const map = await DC.sendHeat((await DC.settings()).server, item.blob);
    // Another map may have been saved while this one was being built.
    const fresh = (await DC.getReport(id)) || report;
    fresh.items[index].heat = map;
    await DC.store("readwrite", (s) => s.put(fresh));
    return map;
  }
  return item.heat;
}

/* ===== Recording a call ===== */

const getCall = async () => (await chrome.storage.session.get("call")).call || null;
const setCall = (call) => chrome.storage.session.set({ call });

async function badge(text, color) {
  await chrome.action.setBadgeText({ text });
  if (color) await chrome.action.setBadgeBackgroundColor({ color });
}

let starting = false;

async function startCall(tab) {
  if (starting || await getCall()) return;
  starting = true;
  const settings = await DC.settings();
  try {
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
    if (await chrome.offscreen.hasDocument()) await chrome.offscreen.closeDocument();
    await chrome.offscreen.createDocument({
      url: "offscreen.html", reasons: ["USER_MEDIA", "AUDIO_PLAYBACK"],
      justification: "Records the tab with the call and checks its picture and speech."
    });
    const answer = await chrome.runtime.sendMessage({ to: "offscreen", type: "begin", streamId, settings, title: tab.title });
    if (!answer?.ok) throw new Error(answer?.error || "no answer");
    await setCall({ tabId: tab.id, started: Date.now(), kind: settings.kind, count: 0, last: null });
    await badge("REC", "#d92d2d");
    await toast(tab.id, { title: DC.t("recOn"), text: DC.t("recOnText"), calm: true });
  } catch (error) {
    console.warn("DeepCheck recording:", error.message);
    await chrome.offscreen.closeDocument().catch(() => {});
    notify("DeepCheck", DC.t("errRecord"));
  } finally {
    starting = false;
  }
}

async function toast(tabId, note) {
  try {
    await putOnPage(tabId);
    await chrome.tabs.sendMessage(tabId, { type: "toast", ...note });
  } catch { /* the page has changed: the system notification still arrives */ }
}

async function onWarning({ key }) {
  const call = await getCall();
  if (!call) return;
  await DC.settings();
  await setCall({ ...call, count: call.count + 1, last: key });
  await badge(`${call.count + 1}!`, "#d92d2d");
  const title = `${DC.t("notifyTitle")}: ${DC.t("sig_" + key)}`;
  notify(title, DC.t("sigd_" + key), "warning-" + key);
  await toast(call.tabId, { title, text: DC.t("sigd_" + key) });
}

async function onFinished({ id }) {
  await chrome.storage.session.remove("call");
  await badge("");
  await chrome.offscreen.closeDocument().catch(() => {});
  if (id) chrome.tabs.create({ url: `report.html?id=${id}` });
}

const stopCall = () => chrome.runtime.sendMessage({ to: "offscreen", type: "finish" })
  .catch(() => onFinished({}));   // the recorder is gone, only the state is left

/* ===== Events ===== */

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command === "check-page") return checkPage(tab);
  if (command === "record-call") return (await getCall()) ? stopCall() : startCall(tab);
});

const ACTIONS = {
  "check-page": async ({ tab }) => { checkPage(tab); },
  "start-call": async ({ tab }) => { await startCall(tab); return await getCall(); },
  "stop-call": stopCall,
  "check-media": (message, sender) => checkMedia(message, sender.tab),
  "heat": heatFor,
  "open-report": async ({ id }) => { await chrome.tabs.create({ url: `report.html?id=${id}` }); },
  "warning": onWarning,
  "finished": onFinished
};

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.to === "offscreen" || !ACTIONS[message.type]) return;
  ACTIONS[message.type](message, sender).then(
    (value) => reply({ ok: true, value }),
    (error) => {
      console.warn("DeepCheck:", message.type, error.message);
      reply({ ok: false, error: /^err/.test(error.message) ? error.message : "errServer" });
    });
  return true;
});

// After the browser restarts there is no recording, so no badge either.
chrome.runtime.onStartup.addListener(() => badge(""));
chrome.runtime.onInstalled.addListener(() => badge(""));
