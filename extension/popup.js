const $ = (id) => document.getElementById(id);
const KINDS = { call: "kindCall", exam: "kindExam", interview: "kindInterview" };
let settings;
let call = null;

const say = (key) => { $("message").textContent = key ? DC.t(key) : ""; $("message").classList.toggle("hidden", !key); };
const save = async (values) => { await chrome.storage.local.set(values); settings = await DC.settings(); draw(); };
const thisTab = async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0];

function draw() {
  document.documentElement.lang = DC.lang === "kz" ? "kk" : DC.lang;
  document.querySelectorAll("[data-t]").forEach((node) => { node.textContent = DC.t(node.dataset.t); });
  document.querySelectorAll("[data-kind]").forEach((node) => {
    node.textContent = DC.t(KINDS[node.dataset.kind]);
    node.setAttribute("aria-pressed", String(node.dataset.kind === settings.kind));
  });
  $("lang").value = settings.lang;
  $("server").value = settings.server;
  $("speech").checked = settings.speech;
  $("speechBox").classList.toggle("hidden", settings.kind !== "call");
  $("idle").classList.toggle("hidden", Boolean(call));
  $("live").classList.toggle("hidden", !call);
  if (!call) return;
  $("clock").textContent = DC.clock((Date.now() - call.started) / 1000);
  $("now").classList.toggle("bad", Boolean(call.last));
  $("nowTitle").textContent = DC.t(call.last ? "sig_" + call.last : "liveCalm");
  $("nowText").textContent = DC.t(call.last ? "sigd_" + call.last : "popLiveText");
}

$("lang").addEventListener("change", () => save({ lang: $("lang").value }));
$("speech").addEventListener("change", () => save({ speech: $("speech").checked }));
document.querySelector(".kinds").addEventListener("click", (event) => { if (event.target.dataset.kind) save({ kind: event.target.dataset.kind }); });

$("check").addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "check-page", tab: await thisTab() });
  window.close();
});
$("start").addEventListener("click", async () => {
  $("start").disabled = true;
  const answer = await chrome.runtime.sendMessage({ type: "start-call", tab: await thisTab() });
  $("start").disabled = false;
  if (answer?.value) return window.close();
  say("errRecord");
});
$("stop").addEventListener("click", async () => { await chrome.runtime.sendMessage({ type: "stop-call" }); window.close(); });

$("serverForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  let origin;
  try { origin = new URL($("server").value).origin; } catch { return say("errServer"); }
  if (!(await chrome.permissions.request({ origins: [origin.replace(/:\d+$/, "") + "/*"] }))) return;
  await save({ server: origin });
  ping();
});

async function ping() {
  try {
    const response = await fetch(settings.server + "/health", { signal: AbortSignal.timeout(4000) });
    say((await response.json()).service === "deepcheck-backend" ? "" : "errServer");
  } catch { say("errServer"); }
}

(async () => {
  settings = await DC.settings();
  ({ call = null } = await chrome.storage.session.get("call"));
  draw();
  setInterval(draw, 1000);
  chrome.storage.session.onChanged.addListener((changes) => { if (changes.call) { call = changes.call.newValue || null; draw(); } });
  for (const command of await chrome.commands.getAll()) {
    document.querySelectorAll(`[data-key="${command.name}"]`).forEach((node) => { node.textContent = command.shortcut; });
  }
  const ids = await DC.allKeys();
  if (ids.length) {
    $("last").classList.remove("hidden");
    $("last").addEventListener("click", () => chrome.tabs.create({ url: `report.html?id=${Math.max(...ids)}` }));
  }
  ping();
})();
