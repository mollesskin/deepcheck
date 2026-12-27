/* Shared by every part of the extension: language, settings, server calls and saved reports. */

const DC_DEFAULT_SERVER = "http://127.0.0.1:8000";

const DC = {
  lang: "en",
  t(key) {
    const row = self.DX_TEXTS[key];
    return row ? row[{ en: 0, ru: 1, kz: 2 }[DC.lang]] ?? row[0] : key;
  },
  fmt: (key, values) => DC.t(key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? ""),
  // Interviews use the words of an exam, except where the text is about a candidate.
  tk: (key, kind) => DC.t(kind === "interview" && self.DX_TEXTS[key + "_i"] ? key + "_i" : key),
  esc: (text) => String(text ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`),
  clock: (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`,

  async settings() {
    const saved = await chrome.storage.local.get(["lang", "server", "kind", "speech"]);
    const ui = chrome.i18n.getUILanguage().slice(0, 2);
    const result = {
      lang: saved.lang || { ru: "ru", kk: "kz" }[ui] || "en",
      server: saved.server || DC_DEFAULT_SERVER,
      kind: saved.kind || "call",
      speech: saved.speech !== false
    };
    DC.lang = result.lang;
    return result;
  },

  async post(server, path, body) {
    const json = !(body instanceof FormData);
    const response = await fetch(server + path, {
      method: "POST",
      headers: json ? { "Content-Type": "application/json" } : undefined,
      body: json ? JSON.stringify(body) : body
    });
    if (!response.ok) throw new Error(response.status === 429 ? "errLimit" : "errServer");
    return response.json();
  },

  sendFrames(server, blobs) {
    const body = new FormData();
    blobs.forEach((blob, i) => body.append("frames", blob, `frame-${i}.jpg`));
    return DC.post(server, "/predict-frames", body);
  },

  sendHeat(server, blob) {
    const body = new FormData();
    body.append("image", blob, "image.jpg");
    return DC.post(server, "/heatmap", body);
  },

  // Reports stay in this browser. The ten latest are kept.
  async store(mode, action) {
    const db = await new Promise((ok, no) => {
      const open = indexedDB.open("deepcheck", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("reports", { keyPath: "id" });
      open.onsuccess = () => ok(open.result);
      open.onerror = () => no(open.error);
    });
    try {
      return await new Promise((ok, no) => {
        const work = db.transaction("reports", mode);
        const request = action(work.objectStore("reports"));
        work.oncomplete = () => ok(request?.result);
        work.onerror = () => no(work.error);
      });
    } finally { db.close(); }
  },
  getReport: (id) => DC.store("readonly", (s) => s.get(id)),
  allKeys: () => DC.store("readonly", (s) => s.getAllKeys()),
  removeReport: (id) => DC.store("readwrite", (s) => s.delete(id)),
  async saveReport(report) {
    await DC.store("readwrite", (s) => s.put(report));
    const old = (await DC.allKeys()).sort((a, b) => a - b).slice(0, -10);
    for (const id of old) await DC.removeReport(id);
  }
};
