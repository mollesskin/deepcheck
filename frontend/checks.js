/* Video check. The browser cuts the frames, the server checks them.
   Uses helpers from script.js: t, fmt, icon, esc, setStatus, verdictChip, API_BASE. */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const LANG_INDEX = { en: 0, ru: 1, kz: 2 };
  const pick = (triple) => triple[LANG_INDEX[currentLanguage]];
  const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
  const VERDICT_VIEW = {
    ai: ["is-ai", "alert"], uncertain: ["is-uncertain", "help"], real: ["is-real", "check"]
  };

  class ApiFailure extends Error {
    constructor(status, code) { super(code || `HTTP ${status}`); this.status = status; }
  }

  async function api(path, options) {
    const response = await fetch(API_BASE + path, options);
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new ApiFailure(response.status, data?.detail?.code);
    }
    return response.json();
  }

  function apiMessage(error) {
    if (error instanceof ApiFailure) return t(error.status === 429 ? "errRate" : "apiError");
    return t("errNetwork");
  }

  function sendFrames(blobs) {
    const form = new FormData();
    blobs.forEach((blob, i) => form.append("frames", blob, `frame-${i}.jpg`));
    return api("/predict-frames", { method: "POST", body: form });
  }

  function toBlob(canvas, quality = 0.95) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no-frame"))), "image/jpeg", quality);
    });
  }

  function busy(button, on, key) {
    button.disabled = on;
    button.classList.toggle("is-loading", on);
    button.querySelector("span").textContent = t(on ? "buttonWorking" : key);
  }

  function reportHead(view, kicker, action, again, title, text) {
    return `
      <div class="result-topline">
        <span class="result-badge ${view[0]}">${esc(t(kicker))}</span>
        <button class="text-button" type="button" data-action="${action}">${esc(t(again))}</button>
      </div>
      <div class="result-main">
        <div class="result-symbol ${view[0]}">${icon(view[1])}</div>
        <div class="result-copy"><h3>${esc(title)}</h3><p>${esc(text)}</p></div>
      </div>`;
  }

  function reveal(element) {
    element.classList.remove("hidden");
    element.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  /* ===== Video ===== */

  const VIDEO_FRAMES = 10;
  const VIDEO_MAX = 200 * 1024 * 1024;
  const videoDrop = $("videoDrop");
  const videoInput = $("videoInput");
  const videoButton = $("videoButton");
  const videoReport = $("videoReport");
  let videoRun = 0;
  let videoData = null;

  function once(target, event, ms) {
    return new Promise((resolve, reject) => {
      const done = (fn, value) => {
        clearTimeout(timer);
        target.removeEventListener(event, ok);
        target.removeEventListener("error", bad);
        fn(value);
      };
      const ok = () => done(resolve);
      const bad = () => done(reject, new Error("unreadable"));
      const timer = setTimeout(bad, ms);
      target.addEventListener(event, ok);
      target.addEventListener("error", bad);
    });
  }

  async function seek(video, time) {
    const ready = once(video, "seeked", 12000);
    video.currentTime = time;
    await ready;
  }

  async function cutFrames(file, onStep) {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";

    try {
      const ready = once(video, "loadeddata", 20000);
      video.src = url;
      await ready;

      // Recordings made in a browser often have no duration until you seek to the end.
      if (!Number.isFinite(video.duration)) await seek(video, 1e7);
      const duration = Number.isFinite(video.duration) ? video.duration : video.currentTime;
      if (!video.videoWidth || !duration) throw new Error("unreadable");

      const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const context = canvas.getContext("2d");
      const small = document.createElement("canvas");
      small.width = 240;
      small.height = Math.max(1, Math.round((240 * canvas.height) / canvas.width));

      const frames = [];
      for (let i = 0; i < VIDEO_FRAMES; i++) {
        onStep(i + 1);
        const time = (duration * (i + 0.5)) / VIDEO_FRAMES;
        await seek(video, time);
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height);
        frames.push({ time, blob: await toBlob(canvas), thumb: small.toDataURL("image/jpeg", 0.75) });
      }
      return frames;
    } finally {
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    }
  }

  async function checkVideo(file) {
    if (!file || videoButton.disabled) return;
    videoReport.classList.add("hidden");

    if (!/^video\/(mp4|webm|quicktime)/.test(file.type) && !/\.(mp4|webm|mov|m4v)$/i.test(file.name)) {
      return setStatus(t("videoBadType"), "error");
    }
    if (file.size > VIDEO_MAX) return setStatus(t("videoTooLarge"), "error");
    if (!DCTrial.allow()) return;

    const run = ++videoRun;
    const show = (text, kind) => { if (run === videoRun) setStatus(text, kind); };
    busy(videoButton, true, "videoChoose");

    try {
      let frames;
      try {
        frames = await cutFrames(file, (i) => show(fmt("videoCutting", { i, n: VIDEO_FRAMES })));
      } catch (error) {
        console.error("DeepCheck video error:", error);
        return show(t("videoCannotRead"), "error");
      }
      show(t("videoChecking"));
      const data = await sendFrames(frames.map((f) => f.blob));
      if (run !== videoRun) return;
      videoData = { data, name: file.name, frames: frames.map(({ time, thumb }) => ({ time, thumb })) };
      setStatus("");
      DCTrial.spend();
      renderVideo();
      reveal(videoReport);
    } catch (error) {
      console.error("DeepCheck video error:", error);
      show(apiMessage(error), "error");
    } finally {
      busy(videoButton, false, "videoChoose");
      videoInput.value = "";
    }
  }

  function renderVideo() {
    if (!videoData) return;
    const { data, frames, name } = videoData;
    const view = VERDICT_VIEW[data.prediction];
    const percent = Math.round(data.ai_probability * 100);
    const shots = frames.map((frame, i) => {
      const result = data.frames[i];
      return `<figure class="shot"><img src="${frame.thumb}" alt="">
        <figcaption>${verdictChip(result.prediction)}
          <span class="shot-percent">${Math.round(result.ai_probability * 100)}%</span>
          <small>${clock(frame.time)}</small></figcaption></figure>`;
    }).join("");

    videoReport.innerHTML = `
      ${reportHead(view, "videoKicker", "video-again", "videoAnother", t("vv_" + data.prediction),
        fmt("videoSummary", { a: data.flagged, n: data.total }))}
      <p class="report-host">${esc(name)}</p>
      <div class="confidence-row"><span>${esc(t("videoScale"))}</span><strong>${percent}%</strong></div>
      <div class="spectrum" aria-hidden="true"><span class="spectrum-marker ${view[0]}" style="left:${percent}%"></span></div>
      <div class="gallery gallery-frames">${shots}</div>
      <p class="result-disclaimer">${esc(t("videoLimit"))}</p>`;
  }

  videoButton.addEventListener("click", (event) => { event.stopPropagation(); videoInput.click(); });
  videoDrop.addEventListener("click", (event) => {
    if (!event.target.closest("button, input") && !videoButton.disabled) videoInput.click();
  });
  videoInput.addEventListener("change", () => checkVideo(videoInput.files?.[0]));
  ["dragenter", "dragover"].forEach((name) => videoDrop.addEventListener(name, (event) => {
    event.preventDefault();
    videoDrop.classList.add("drag-over");
  }));
  ["dragleave", "drop"].forEach((name) => videoDrop.addEventListener(name, (event) => {
    event.preventDefault();
    videoDrop.classList.remove("drag-over");
  }));
  videoDrop.addEventListener("drop", (event) => checkVideo(event.dataTransfer?.files?.[0]));

  document.addEventListener("click", (event) => {
    if (event.target.closest('[data-action="video-again"]')) { videoReport.classList.add("hidden"); videoInput.click(); }
  });

  /* ===== Language ===== */

  function renderAll() {
    renderVideo();
    videoButton.querySelector("span").textContent = t(videoButton.disabled ? "buttonWorking" : "videoChoose");
  }

  document.addEventListener("deepcheck:language", renderAll);
  renderAll();
})();
