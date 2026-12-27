// End-to-end tests of the prototype in a real Chrome.
//   1. Start the site: ./start.sh  (or start.bat)
//   2. node --test tests/e2e/prototype.test.mjs
// Another address: SITE=http://127.0.0.1:8000. Speech recognition is replaced with a prepared phrase.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { openChrome, sleep } from "./browser.mjs";

const SITE = (process.env.SITE || "http://127.0.0.1:8000").replace(/\/$/, "");
const REAL = "/assets/photos/friend.jpg";
const AI = "/assets/deepfake.png";
let chrome;

before(async () => { chrome = await openChrome(); });
after(() => chrome.close());

const FAKE_SPEECH = `window.webkitSpeechRecognition = window.SpeechRecognition = class {
  start() { this.on = true; setTimeout(() => this.on && this.onresult({ results: [[{ transcript: window.PHRASE || "" }]] }), 1500); }
  abort() { this.on = false; }
};`;
/** The other side of the call: a moving photo, or a black picture when the camera is covered. */
const PRACTICE = (dark, photo = REAL) => `document.title = "PRACTICE CALL"; document.body.style = "margin:0;background:#000;overflow:hidden";
  document.body.innerHTML = '<img src="${photo}" style="height:100vh;display:block;margin:auto${dark ? ";opacity:0" : ""}">';
  setInterval(() => { document.querySelector("img").style.transform = "translate(" + Math.sin(Date.now() / 400) * 8 + "px," + Math.cos(Date.now() / 700) * 5 + "px)"; }, 40); 1`;

const choose = (input, url, name, type) => `(async () => {
  const blob = ${url ? `await (await fetch("${url}")).blob()` : `new Blob(["not a picture"])`};
  const list = new DataTransfer(); list.items.add(new File([blob], "${name}", { type: "${type}" }));
  const field = document.getElementById("${input}"); field.files = list.files; field.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`;
const shown = (id) => `document.getElementById("${id}").offsetParent !== null`;
const textOf = (id) => `document.getElementById("${id}").innerText`;

async function site(lang = "en") {
  const page = await chrome.open(SITE, FAKE_SPEECH);
  await page.run(`localStorage.clear(); localStorage.setItem("deepcheck-language", "${lang}"); 1`);
  await page.go(SITE);
  return page;
}
async function checkPhoto(page, url, name, type) {
  await page.run(`document.getElementById("tabImage").click(); 1`);
  await page.run(choose("fileInput", url, name, type));
  await page.run(`document.getElementById("analyzeButton").click(); 1`);
  await page.until(shown("resultCard"), 40);
}

test("AT-01 a real photo gets a verdict, three votes and a reminder that it is an estimate", async () => {
  const page = await site();
  await checkPhoto(page, REAL, "friend.jpg", "image/jpeg");
  assert.match(await page.run(textOf("resultTitle")), /real/i);
  assert.equal(await page.run(`document.getElementById("modelVotes").children.length`), 3);
  assert.match(await page.run(textOf("resultCard")), /estimate, not proof/i);
});

test("AT-01 an AI picture is recognised", async () => {
  const page = await site();
  await checkPhoto(page, AI, "face.png", "image/png");
  assert.match(await page.run(textOf("resultTitle")), /AI/);
});

test("AT-01 a text file is refused before upload", async () => {
  const page = await site();
  await page.run(`document.getElementById("tabImage").click(); 1`);
  await page.run(choose("fileInput", "", "notes.txt", "text/plain"));
  await page.until(`/JPG or PNG/.test(${textOf("statusMessage")})`, 3);
  assert.equal(await page.run(`document.getElementById("analyzeButton").disabled`), true);
});

test("AT-02 a video is checked by 10 frames and is not uploaded", async () => {
  const page = await site();
  await page.run(`document.getElementById("tabVideo").click(); 1`);
  await page.run(`(async () => {
    const img = new Image(); img.src = "${REAL}"; await img.decode();
    const canvas = document.createElement("canvas"); canvas.width = 640; canvas.height = 480;
    const draw = setInterval(() => canvas.getContext("2d").drawImage(img, Math.sin(Date.now() / 300) * 6, 0, 640, 640 * img.height / img.width), 40);
    const recorder = new MediaRecorder(canvas.captureStream(25), { mimeType: "video/webm" }), parts = [];
    recorder.ondataavailable = (e) => parts.push(e.data);
    const ended = new Promise((done) => { recorder.onstop = done; });
    recorder.start(); await new Promise((done) => setTimeout(done, 4000)); recorder.stop(); await ended; clearInterval(draw);
    window.clip = URL.createObjectURL(new Blob(parts, { type: "video/webm" }));
    window.sent = []; const original = window.fetch;
    window.fetch = (url, options) => { if (options?.body instanceof FormData) window.sent.push([String(url), [...options.body.values()].map((v) => v.type)]); return original(url, options); };
    return true; })()`);
  await page.run(choose("videoInput", "BLOB", "clip.webm", "video/webm").replace('"BLOB"', "window.clip"));
  await sleep(500);
  await page.run(`document.getElementById("videoButton").disabled || document.getElementById("videoButton").click(); 1`);
  await page.until(`${shown("videoReport")} && ${textOf("videoReport")}.length > 20`, 60);
  const sent = await page.run("window.sent");
  assert.equal(sent.flatMap(([, types]) => types).length, 10);
  assert.ok(sent.every(([url, types]) => url.endsWith("/predict-frames") && types.every((type) => type === "image/jpeg")));
});

test("AT-05, AT-06 a scam call gives warnings with quotes, then a summary with the recording", async (t) => {
  const other = await chrome.open(SITE);
  await other.run(PRACTICE(false));
  const page = await site();
  await page.run(`window.PHRASE = "Hello, this is the bank security department. Read me the code we just texted you right now."; 1`);
  await page.run(`document.getElementById("tabCall").click(); document.getElementById("callStart").click(); 1`);
  await page.until(shown("callLiveBox"), 10);
  const seconds = await page.until(`document.querySelector("#callFeed q")`, 10);
  t.diagnostic(`first warning after ${seconds.toFixed(1)} s`);
  await page.until(`/[1-9]/.test(${textOf("callFrames")})`, 15);
  await sleep(6000);
  await page.run(`document.getElementById("callStop").click(); 1`);
  await page.until(`${shown("callReport")} && document.querySelector('#callReport a[download]')`, 10);
  const report = await page.run(textOf("callReport"));
  assert.match(report, /code/i);
  assert.ok(await page.run(`document.querySelectorAll("#callReport .moments q").length`) >= 1);
  const times = await page.run(`[...document.querySelectorAll("#callReport .moments time")].map((e) => e.textContent)`);
  assert.deepEqual(times, [...times].sort());
  await other.run("document.title = 'closed'; 1");
});

test("AT-04 an AI face in the call gives a picture warning", async (t) => {
  const other = await chrome.open(SITE);
  await other.run(PRACTICE(false, AI));
  const page = await site();
  await page.run(`document.getElementById("tabCall").click(); document.getElementById("callSpeech").checked = false; document.getElementById("callStart").click(); 1`);
  await page.until(shown("callLiveBox"), 10);
  const seconds = await page.until(`document.querySelector("#callFeed .moment")`, 30);
  t.diagnostic(`warning after ${seconds.toFixed(1)} s`);
  assert.equal(await page.run(`document.getElementById("pictureChip").classList.contains("is-ai")`), true);
  await page.run(`document.getElementById("callStop").click(); 1`);
  await other.run("document.title = 'closed'; 1");
});

test("AT-07 a covered camera in an exam is marked once, with a snapshot", async () => {
  const other = await chrome.open(SITE);
  await other.run(PRACTICE(true));
  const page = await site();
  await page.run(`document.getElementById("tabCall").click(); document.querySelector('[data-kind="exam"]').click(); document.getElementById("callStart").click(); 1`);
  await page.until(shown("callLiveBox"), 10);
  await sleep(19000);
  await page.run(`document.getElementById("callStop").click(); 1`);
  await page.until(shown("callReport"), 5);
  assert.equal(await page.run(`document.querySelectorAll("#callReport .moments > li").length`), 1);
  assert.equal(await page.run(`document.querySelectorAll("#callReport .moment-shots img").length`), 1);
  await other.run("document.title = 'closed'; 1");
});

test("AT-08 all texts exist in three languages and the choice is remembered", async () => {
  const page = await site("kz");
  const missing = await page.run(`Object.entries(window.DC_TEXTS).filter(([, v]) => v.length !== 3 || v.some((x) => !x)).map(([k]) => k)`);
  assert.deepEqual(missing, []);
  await page.go(SITE);
  assert.equal(await page.run("currentLanguage"), "kz");
});

test("AT-09 the fourth check opens the plans", async () => {
  const page = await site();
  await page.run(`localStorage.setItem("deepcheck-used", "3"); 1`);
  await page.go(SITE);
  await page.run(`document.getElementById("tabImage").click(); 1`);
  await page.run(choose("fileInput", REAL, "friend.jpg", "image/jpeg"));
  await page.run(`document.getElementById("analyzeButton").click(); 1`);
  await sleep(1500);
  assert.equal(await page.run(shown("resultCard")), false);
  assert.ok(await page.run(`Math.abs(document.getElementById("plans").getBoundingClientRect().top) < innerHeight || document.querySelector("dialog[open]") !== null`));
});
