/* Video check, call recording with warnings and a summary.
   Uses helpers from script.js: t, fmt, icon, esc, setStatus, setMode, verdictChip, API_BASE. */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const LANG_INDEX = { en: 0, ru: 1, kz: 2 };
  const pick = (triple) => triple[LANG_INDEX[currentLanguage]];
  const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
  const LEVEL_VIEW = {
    high: ["is-ai", "alert"], medium: ["is-uncertain", "threat"], low: ["is-real", "check"]
  };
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

  /* ===== Call: recording, warnings, summary ===== */

  const analyzeTalk = (text) => api("/analyze-talk", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text })
  });

  const FRAME_EVERY = 4;        // seconds between frames
  const WINDOW = 4;             // the video is suspicious when 2 of the last 4 frames are
  const WINDOW_BAD = 2;
  const DARK_FRAMES = 3;        // about 12 seconds of a black picture
  const FROZEN_FRAMES = 8;      // about half a minute without any movement
  const JUMP = 26;              // average brightness change (0-255) that counts as a cut
  const MAX_SHOTS = 12;         // snapshots kept for the summary of an exam
  const TALK_LIMIT = 11000;     // characters sent to the server at once
  const WEIGHTS = {             // same weights as backend/talk_analyzer.py, plus the picture
    code: 3, money: 3, remote: 3, secrecy: 2, authority: 2, threat: 2, family: 2, prize: 2,
    urgency: 1, link: 1, face: 2
  };
  const CRITICAL = new Set(["code", "money", "remote"]);
  const ORDER = { low: 0, medium: 1, high: 2 };
  const SPEECH_LANG = { ru: "ru-RU", kz: "kk-KZ", en: "en-US" };
  const speechEngine = () => window.SpeechRecognition || window.webkitSpeechRecognition;
  const canCapture = Boolean(navigator.mediaDevices?.getDisplayMedia) &&
    !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

  const callVideo = $("callVideo");
  let kind = "call";            // "call", "exam" or "interview"
  let studentPhoto = "";
  let call = null;
  let summary = null;

  function levelOf(keys, exam) {
    if (exam) return keys.length >= 2 ? "high" : keys.length ? "medium" : "low";
    const score = keys.reduce((sum, key) => sum + WEIGHTS[key], 0);
    if ((keys.some((key) => CRITICAL.has(key)) && score >= 4) || score >= 6) return "high";
    return score >= 2 ? "medium" : "low";
  }

  // An interview works like an exam, only the words are about a candidate.
  const tk = (key, interview) => t(interview && window.DC_TEXTS[key + "_i"] ? key + "_i" : key);

  const uniqueKeys = (events) => [...new Set(events.map((e) => e.key))];
  const levelTexts = (level, keys, exam, interview) => exam
    ? [t("lvx_" + level), tk("lvxd_" + level, interview)]
    : [t(level === "low" && keys.length ? "lv_low_some" : "lv_" + level), t("lvd_" + level)];

  function beep(c) {
    try {
      const audio = c.audio;
      [0, 0.22].forEach((delay) => {
        const tone = audio.createOscillator();
        const gain = audio.createGain();
        tone.frequency.value = 740;
        gain.gain.setValueAtTime(0.12, audio.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + delay + 0.18);
        tone.connect(gain).connect(audio.destination);
        tone.start(audio.currentTime + delay);
        tone.stop(audio.currentTime + delay + 0.2);
      });
    } catch { /* the message on screen is enough */ }
  }

  function notify(key) {
    try {
      if (!("Notification" in window) || Notification.permission !== "granted") return;
      const note = new Notification(`${t("notifyTitle")}: ${t("sig_" + key)}`, {
        body: t("sigd_" + key), icon: "assets/favicon.png", tag: `deepcheck-${key}`
      });
      note.onclick = () => { window.focus(); note.close(); };
    } catch { /* some browsers allow notifications only from an installed app */ }
  }

  // One warning: it goes to the notification, the small window, the list and the summary.
  function warn(c, key, extra = {}) {
    c.events.push({ sec: c.seconds, key, ...extra });
    beep(c);
    notify(key);
    updateCall();
  }

  /* --- drawing --- */

  function eventList(events, full) {
    return events.map((e) => `
      <li class="moment">
        <time>${clock(e.sec)}</time>
        <span class="sign-icon">${icon(e.key)}</span>
        <div>
          <strong>${esc(t("sig_" + e.key))}</strong>
          ${e.quote ? `<q>${esc(e.quote)}</q>` : ""}
          ${full ? `<p>${esc(t("sigd_" + e.key))}</p>` : ""}
          ${full && e.shots?.length ? `<div class="moment-shots">${e.shots.map((src) => `<img src="${src}" alt="">`).join("")}</div>` : ""}
        </div>
      </li>`).join("");
  }

  function updateCall() {
    if (!call) return;
    const c = call;
    const keys = uniqueKeys(c.events);
    c.level = levelOf(keys, c.exam);

    const calm = !c.events.length;
    const [title, text] = calm ? [t("liveBack"), t("liveBackText")] : levelTexts(c.level, keys, c.exam, c.interview);
    const view = LEVEL_VIEW[c.level];
    $("callLevel").className = `call-level ${calm ? "is-calm" : view[0]}`;
    $("callLevel").innerHTML = `${icon(calm ? "phoneBig" : view[1])}<div><strong>${esc(title)}</strong><p>${esc(text)}</p></div>`;
    $("callFeed").innerHTML = calm ? `<li class="feed-calm">${esc(t("liveCalm"))}</li>` : eventList([...c.events].reverse(), false);
    document.title = c.events.length ? `(${c.events.length}) ${title}` : c.pageTitle;

    const pictures = {
      wait: ["is-neutral", "picWait"], ok: ["is-real", "picOk"], maybe: ["is-uncertain", "picMaybe"],
      bad: ["is-ai", "picBad"], dark: ["is-neutral", "picDark"], error: ["is-neutral", "picError"]
    };
    const [cls, key] = pictures[c.picture];
    $("pictureChip").className = `chip ${cls}`;
    $("pictureChip").textContent = t(key);
    $("callFrames").textContent = fmt("chkFrames", { n: c.frames.length, a: c.frames.filter((f) => f.prediction === "ai").length });
    renderHeard(c);
    $("notifyOff").classList.toggle("hidden", !("Notification" in window) || Notification.permission === "granted" || Boolean(c.float));
    renderFloat();
  }

  function renderHeard(c) {
    $("callHeard").textContent = c.transcript ? `…${c.transcript.slice(-110)}` : t(c.speechState);
  }

  /* --- picture --- */

  async function grabCanvas(c) {
    let source = callVideo;
    let width = callVideo.videoWidth;
    let height = callVideo.videoHeight;

    // grabFrame keeps working while this tab is in the background.
    if (c.capture) {
      try {
        source = await c.capture.grabFrame();
        width = source.width;
        height = source.height;
      } catch { source = callVideo; }
    }
    if (!width || !height) return null;

    const scale = Math.min(1, 1024 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
    source.close?.();
    return canvas;
  }

  // The models see the middle of the picture, where the speaker is. The menus and the dark
  // background around a call only confuse them: on test portraits they caused false alarms.
  function faceArea(canvas) {
    const side = Math.round(Math.min(canvas.width, canvas.height * 0.78));
    const area = document.createElement("canvas");
    area.width = area.height = side;
    area.getContext("2d").drawImage(canvas, (canvas.width - side) / 2, canvas.height * 0.06, side, side, 0, 0, side, side);
    return area;
  }

  function thumb(canvas, width = 360) {
    const small = document.createElement("canvas");
    small.width = Math.min(width, canvas.width);
    small.height = Math.max(1, Math.round((small.width * canvas.height) / canvas.width));
    small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height);
    return small.toDataURL("image/jpeg", 0.72);
  }

  // A tiny grey copy of the frame is enough to see darkness, stillness and cuts.
  function greyOf(canvas) {
    const small = document.createElement("canvas");
    small.width = 64;
    small.height = 36;
    const context = small.getContext("2d", { willReadFrequently: true });
    context.imageSmoothingQuality = "high";
    context.drawImage(canvas, 0, 0, 64, 36);
    const { data } = context.getImageData(0, 0, 64, 36);
    const grey = new Float32Array(64 * 36);
    for (let i = 0; i < grey.length; i++) grey[i] = 0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2];
    return grey;
  }

  function watchPicture(c, canvas) {
    const grey = greyOf(canvas);
    const dark = Float32Array.from(grey).sort()[Math.floor(grey.length * 0.95)] < 50;
    const before = c.grey;
    const lastShot = c.lastShot;
    const shot = c.exam ? thumb(canvas) : "";
    c.grey = grey;
    c.lastShot = shot;

    if (c.exam) {
      c.darkRun = dark ? c.darkRun + 1 : 0;
      if (c.darkRun === DARK_FRAMES) warn(c, "dark", { shots: [shot] });

      let total = 0;
      let most = 0;
      if (before) {
        for (let i = 0; i < grey.length; i++) {
          const change = Math.abs(grey[i] - before[i]);
          total += change;
          if (change > most) most = change;
        }
      }
      c.stillRun = before && !dark && most < 2 ? c.stillRun + 1 : 0;
      if (c.stillRun === FROZEN_FRAMES) warn(c, "frozen", { shots: [shot] });

      if (before && !dark && !c.wasDark && total / grey.length > JUMP && c.seconds - c.lastJump > 20) {
        c.lastJump = c.seconds;
        warn(c, "changed", { shots: [lastShot, shot] });
      }
      c.wasDark = dark;

      // Even snapshots of the whole exam: when there are too many, every second one goes.
      if (c.seconds >= c.nextShot) {
        c.shots.push({ sec: c.seconds, src: shot });
        if (c.shots.length > MAX_SHOTS) {
          c.shots = c.shots.filter((_, i) => i % 2 === 0);
          c.shotEvery *= 2;
        }
        c.nextShot = c.seconds + c.shotEvery;
      }
    }
    return dark;
  }

  async function checkFrame(c) {
    if (c.sending || !c.stream) return;
    c.sending = true;
    try {
      const canvas = await grabCanvas(c);
      if (!canvas || call !== c) return;
      if (watchPicture(c, canvas)) {
        c.picture = "dark";
        return;
      }
      const result = (await sendFrames([await toBlob(faceArea(canvas), 0.92)])).frames[0];
      if (call !== c) return;
      c.frames.push(result);
      const recent = c.frames.slice(-WINDOW);
      const bad = recent.filter((f) => f.prediction === "ai").length >= WINDOW_BAD;
      if (bad && c.picture !== "bad" && c.seconds - c.lastFace > 60) {
        c.lastFace = c.seconds;
        warn(c, "face", { shots: [thumb(canvas)] });
      }
      c.picture = bad ? "bad" : recent.some((f) => f.prediction !== "real") ? "maybe" : "ok";
    } catch (error) {
      console.error("DeepCheck call frame error:", error);
      if (call === c) c.picture = "error";
    } finally {
      c.sending = false;
      if (call === c) updateCall();
    }
  }

  /* --- conversation --- */

  // Words arrive one by one, so the text is checked every few seconds and not after each word.
  async function readTranscript(c) {
    if (c.reading || !c.unread) return;
    c.reading = true;
    c.unread = false;
    try {
      const result = await analyzeTalk(c.transcript.slice(-TALK_LIMIT));
      if (call !== c) return;
      result.signals.filter((s) => !c.events.some((e) => e.key === s.key))
        .sort((a, b) => a.spans[0][0] - b.spans[0][0])
        .forEach((s) => warn(c, s.key, { quote: s.quotes?.[0] }));
    } catch (error) {
      console.error("DeepCheck transcript error:", error);
    } finally {
      c.reading = false;
    }
  }

  function startSpeech(c) {
    const listener = new (speechEngine())();
    listener.lang = SPEECH_LANG[$("callLang").value];
    listener.continuous = true;
    listener.interimResults = true;

    const begin = () => {
      const track = c.stream?.getAudioTracks()[0];
      try {
        if (track && track.readyState === "live") listener.start(track);
        else listener.start();
      } catch {
        try { listener.start(); } catch { /* already started */ }
      }
    };

    listener.onresult = (event) => {
      if (call !== c) return;
      // The words of a fluent speaker stay unfinished for a long time, so they are read as they are.
      const phrase = [...event.results].map((result) => result[0].transcript.trim()).join(" ");
      c.transcript = `${c.earlier} ${phrase}`.trim();
      c.unread = true;
      renderHeard(c);
    };
    listener.onerror = (event) => {
      if (["not-allowed", "service-not-allowed", "audio-capture", "language-not-supported"].includes(event.error)) {
        c.speechState = "heardBlocked";
        c.speech = null;
        if (call === c) updateCall();
      }
    };
    // The browser stops listening after a pause, so start again while the call goes on.
    listener.onend = () => {
      c.earlier = c.transcript;
      setTimeout(() => { if (call === c && c.speech === listener) begin(); }, 400);
    };
    c.speech = listener;
    begin();
  }

  /* --- recording, kept only in this browser --- */

  function startRecorder(c) {
    if (!window.MediaRecorder) return;
    try {
      const type = ["video/webm;codecs=vp9,opus", "video/webm", "video/mp4"].find((name) => MediaRecorder.isTypeSupported(name));
      const recorder = new MediaRecorder(c.stream, { mimeType: type, videoBitsPerSecond: 600000 });
      const chunks = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        if (!c.result || !chunks.length) return;
        c.result.file = new Blob(chunks, { type: recorder.mimeType });
        c.result.url = URL.createObjectURL(c.result.file);
        if (summary === c.result) renderSummary();
      };
      recorder.start(5000);
      c.recorder = recorder;
    } catch (error) {
      console.warn("DeepCheck recorder:", error.name);
    }
  }

  // A worker keeps time: timers of a background tab are slowed down by the browser.
  function startTicker(onTick) {
    const url = URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 1000)"], { type: "text/javascript" }));
    try {
      const worker = new Worker(url);
      worker.onmessage = onTick;
      return () => { worker.terminate(); URL.revokeObjectURL(url); };
    } catch {
      const id = setInterval(onTick, 1000);
      return () => { clearInterval(id); URL.revokeObjectURL(url); };
    }
  }

  async function startCall() {
    if (call || $("callStart").disabled) return;
    if (!DCTrial.allow()) return;
    setStatus("");
    $("callReport").classList.add("hidden");
    $("callStart").disabled = true;

    const exam = kind !== "call";
    let stream;
    try {
      // The first time the browser asks about notifications: they are how we warn during the call.
      if ("Notification" in window && Notification.permission === "default") {
        await Notification.requestPermission().catch(() => {});
      }
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 10, max: 15 } }, audio: true, selfBrowserSurface: "exclude"
      });
    } catch (error) {
      console.warn("DeepCheck call capture:", error.name);
      return setStatus(t("callDenied"), "error");
    } finally {
      $("callStart").disabled = false;
    }

    const c = {
      stream, exam, interview: kind === "interview", events: [], frames: [], shots: [], transcript: "", earlier: "", level: "low", picture: "wait",
      seconds: 0, started: Date.now(), nextFrame: 1, nextShot: 1, shotEvery: 30, lastJump: -99, lastFace: -99,
      darkRun: 0, stillRun: 0, wasDark: false, sending: false, reading: false, speechState: "heardOff",
      pageTitle: document.title, name: $("examName").value.trim(), photo: exam ? studentPhoto : ""
    };
    call = c;
    DCTrial.spend();
    try { c.audio = new AudioContext(); } catch { c.audio = null; }

    const track = stream.getVideoTracks()[0];
    callVideo.srcObject = stream;
    callVideo.play().catch(() => {});
    track.addEventListener("ended", () => { if (call === c) stopCall(); });
    if (window.ImageCapture) {
      try { c.capture = new ImageCapture(track); } catch { c.capture = null; }
    }
    startRecorder(c);
    if (!exam && $("callSpeech").checked) {
      if (speechEngine()) {
        c.speechState = "heardWait";
        startSpeech(c);
      } else c.speechState = "heardNone";
    }

    $("callIdle").classList.add("hidden");
    $("callLiveBox").classList.remove("hidden");
    $("callFloat").classList.toggle("hidden", !window.documentPictureInPicture);
    $("callSpeechRow").classList.toggle("hidden", exam);
    $("callClock").textContent = "0:00";

    c.stopTicker = startTicker(() => {
      if (call !== c) return;
      c.seconds = Math.floor((Date.now() - c.started) / 1000);
      $("callClock").textContent = clock(c.seconds);
      if (c.float) c.float.document.getElementById("clock").textContent = clock(c.seconds);
      if (c.seconds % 2 === 0) readTranscript(c);
      if (c.seconds >= c.nextFrame) {
        c.nextFrame = c.seconds + FRAME_EVERY;
        checkFrame(c);
      }
    });
    updateCall();
    $("callLiveBox").scrollIntoView({ behavior: "smooth", block: "nearest" });
    if (navigator.userActivation?.isActive) openFloat();
  }

  function stopCall() {
    if (!call) return;
    const c = call;
    call = null;
    if (summary?.url) URL.revokeObjectURL(summary.url);
    summary = c.result = {
      exam: c.exam, interview: c.interview, events: c.events, seconds: c.seconds, started: c.started, shots: c.shots, photo: c.photo, name: c.name,
      text: c.transcript, listened: c.speechState !== "heardOff",
      total: c.frames.length, flagged: c.frames.filter((f) => f.prediction === "ai").length
    };
    c.stopTicker?.();
    const speech = c.speech;
    c.speech = null;
    speech?.abort();
    if (c.recorder?.state === "recording") c.recorder.stop();
    c.stream.getTracks().forEach((track) => track.stop());
    c.audio?.close?.();
    c.float?.close();
    callVideo.srcObject = null;
    document.title = c.pageTitle;
    $("callLiveBox").classList.add("hidden");
    $("callIdle").classList.remove("hidden");
    renderSummary();
    reveal($("callReport"));
  }

  /* --- small window that stays above the call (Chrome and Edge on a computer) --- */

  async function openFloat() {
    if (!call || call.float || !window.documentPictureInPicture) return;
    const c = call;
    try {
      const win = await window.documentPictureInPicture.requestWindow({ width: 340, height: 170 });
      if (call !== c) return win.close();
      const style = win.document.createElement("style");
      style.textContent = `body{margin:0;padding:16px;font:14px/1.45 Manrope,system-ui,sans-serif;color:#171a25;background:#fff}
        body.high{background:#c34848;color:#fff}body.medium{background:#fff3da}
        header{display:flex;gap:8px;align-items:center;margin-bottom:10px;font-size:13px;font-weight:700}
        header i{width:9px;height:9px;border-radius:50%;background:#e23d3d}body.high header i{background:#fff}
        header button{margin-left:auto;border:0;border-radius:9px;padding:7px 12px;font:inherit;background:#171a25;color:#fff;cursor:pointer}
        strong{display:block;font-size:18px;line-height:1.25;margin-bottom:5px}p{margin:0}`;
      win.document.head.append(style);
      win.document.body.innerHTML = `<header><i></i><span id="clock">${clock(c.seconds)}</span><button type="button"></button></header><div id="note"></div>`;
      win.document.querySelector("button").addEventListener("click", stopCall);
      win.addEventListener("pagehide", () => { c.float = null; if (call === c) updateCall(); });
      c.float = win;
      updateCall();
    } catch (error) {
      console.warn("DeepCheck floating window:", error.name);
    }
  }

  function renderFloat() {
    if (!call?.float) return;
    const doc = call.float.document;
    const last = call.events.at(-1);
    doc.body.className = last ? (call.level === "high" ? "high" : "medium") : "";
    doc.querySelector("button").textContent = t("callStop");
    doc.getElementById("note").innerHTML = last
      ? `<strong>${esc(t("sig_" + last.key))}</strong><p>${esc(t("sigd_" + last.key))}</p>`
      : `<strong>${esc(t("liveCalm"))}</strong><p>${esc(t("liveBackText"))}</p>`;
  }

  /* --- summary --- */

  function advice(keys, exam) {
    if (exam) return keys.length ? ["do_compare", "do_document", "do_fair"] : ["do_compare"];
    const list = ["code", "money", "remote", "link"].filter((key) => keys.includes(key)).map((key) => "do_" + key);
    return keys.length ? [...list, "do_back"] : ["do_calm"];
  }

  function renderSummary() {
    if (!summary) return;
    const s = summary;
    const keys = uniqueKeys(s.events);
    const level = levelOf(keys, s.exam);
    const [title, text] = levelTexts(level, keys, s.exam, s.interview);
    const locale = { en: "en-GB", ru: "ru-RU", kz: "kk-KZ" }[currentLanguage];
    const when = new Date(s.started).toLocaleString(locale, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
    const facts = [
      ["sumLength", clock(s.seconds)],
      ["sumCount", String(s.events.length)],
      ["sumFirst", s.events.length ? clock(s.events[0].sec) : "—"],
      ["sumFrames", s.total ? fmt("sumOf", { a: s.flagged, n: s.total }) : "—"]
    ];
    const shots = s.photo || s.shots.length ? `
      <h4>${esc(tk("sumShots", s.interview))}</h4>
      <div class="sum-shots">
        ${s.photo ? `<figure class="sum-student"><img src="${s.photo}" alt=""><figcaption>${esc(tk("examPhoto", s.interview))}</figcaption></figure>` : ""}
        ${s.shots.map((shot) => `<figure><img src="${shot.src}" alt=""><figcaption>${clock(shot.sec)}</figcaption></figure>`).join("")}
      </div>` : "";
    const talk = s.exam ? "" : s.text
      ? `<details class="sum-talk"><summary>${esc(t("sumText"))}</summary><p>${esc(s.text)}</p></details>`
      : `<p class="sum-note">${esc(t("sumNoSpeech"))}</p>`;

    $("callReport").innerHTML = `
      ${s.sample ? `<p class="sum-sample">${icon("info")}<span>${esc(t("sumSample"))}</span></p>` : ""}
      ${reportHead(LEVEL_VIEW[level], s.interview ? "sumExam_i" : s.exam ? "sumExam" : "sumCall", "call-again", "sumAgain", title, text)}
      <p class="report-host">${esc([s.name, when].filter(Boolean).join(" · "))}</p>
      <dl class="sum-facts">${facts.map(([key, value]) => `<div><dt>${esc(t(key))}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>
      <h4>${esc(t("sumWhat"))}</h4>
      ${s.events.length ? `<ol class="moments">${eventList(s.events, true)}</ol>` : `<p class="sum-note">${esc(t("sumNone"))}</p>`}
      <h4>${esc(t("sumDo"))}</h4>
      <ul class="sum-do">${advice(keys, s.exam).map((key) => `<li>${icon("tick")}<span>${esc(tk(key, s.interview))}</span></li>`).join("")}</ul>
      ${shots}${talk}
      <div class="sum-buttons">
        <button class="button button-primary" type="button" data-action="call-pdf">${esc(t("sumPdf"))}</button>
        ${s.url ? `<a class="button button-soft" href="${s.url}" download="deepcheck-${new Date(s.started).toISOString().slice(0, 10)}.${/mp4/.test(s.file.type) ? "mp4" : "webm"}">${esc(fmt("sumRecord", { size: formatBytes(s.file.size) }))}</a>` : ""}
      </div>
      <p class="result-disclaimer">${esc(tk(s.exam ? "sumLimitExam" : "sumLimit", s.interview))}</p>`;
  }

  // A ready summary to look at without a call. Marked as an example.
  function showSample() {
    const exam = kind !== "call";
    if (summary?.url) URL.revokeObjectURL(summary.url);
    const lines = ["smp1", "smp2", "smp3", "smp4"].map(t);
    summary = {
      sample: kind, exam, interview: kind === "interview", started: Date.now(), shots: [], photo: "", name: "", listened: true,
      seconds: exam ? 2400 : 200, total: exam ? 600 : 50, flagged: exam ? 0 : 2, text: exam ? "" : `${lines.join(". ")}.`,
      events: exam
        ? [{ sec: 250, key: "frozen" }, { sec: 842, key: "changed" }]
        : [{ sec: 12, key: "authority", quote: lines[0] }, { sec: 31, key: "threat", quote: lines[1] },
          { sec: 58, key: "secrecy", quote: lines[2] }, { sec: 84, key: "code", quote: lines[3] }]
    };
    renderSummary();
    reveal($("callReport"));
  }

  function printSummary() {
    const title = document.title;
    document.title = `DeepCheck ${new Date(summary.started).toISOString().slice(0, 10)}`;
    document.body.classList.add("print-summary");
    $("callReport").querySelector("details")?.setAttribute("open", "");
    window.print();
    document.body.classList.remove("print-summary");
    document.title = title;
  }

  /* --- controls --- */

  function setKind(next) {
    kind = next;
    const exam = kind !== "call";
    const interview = kind === "interview";
    document.querySelectorAll("[data-kind]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.kind === kind)));
    $("callTitle").textContent = t(interview ? "intTitle" : exam ? "examTitle" : "callTitle");
    $("callDescription").textContent = t(interview ? "intDescription" : exam ? "examDescription" : "callDescription");
    $("examPhotoLabel").textContent = tk("examPhoto", interview);
    $("examNameLabel").textContent = tk("examName", interview);
    $("examFields").classList.toggle("hidden", !exam || !canCapture);
    $("callOptions").classList.toggle("hidden", exam || !canCapture);
    $("callTip").classList.toggle("hidden", !canCapture);
    $("callConsent").classList.toggle("hidden", !canCapture);
  }

  document.querySelectorAll("[data-kind]").forEach((button) => button.addEventListener("click", () => setKind(button.dataset.kind)));

  $("examPhotoInput").addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      studentPhoto = reader.result;
      $("examPhotoView").innerHTML = `<img src="${studentPhoto}" alt="">`;
    };
    reader.readAsDataURL(file);
  });

  $("callStart").addEventListener("click", startCall);
  $("callSample").addEventListener("click", showSample);
  $("callToVideo").addEventListener("click", () => setMode("video"));
  $("callStop").addEventListener("click", stopCall);
  $("callFloat").addEventListener("click", openFloat);
  $("callStart").classList.toggle("hidden", !canCapture);
  $("callPhone").classList.toggle("hidden", canCapture);
  $("callToVideo").classList.toggle("hidden", canCapture);
  $("callSpeech").addEventListener("change", (event) => {
    $("callLangField").classList.toggle("hidden", !event.target.checked);
  });
  // Closing the page during a recording would lose it.
  addEventListener("beforeunload", (event) => { if (call) event.preventDefault(); });

  document.addEventListener("click", (event) => {
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (action === "video-again") { videoReport.classList.add("hidden"); videoInput.click(); }
    if (action === "call-again") { $("callReport").classList.add("hidden"); $("callIdle").scrollIntoView({ behavior: "smooth", block: "center" }); }
    if (action === "call-pdf") printSummary();
  });

  document.querySelectorAll("[data-open]").forEach((link) => link.addEventListener("click", () => {
    setMode(link.dataset.open);
    if (link.dataset.open === "call") setKind(link.dataset.callKind || "call");
  }));

  /* ===== Language ===== */

  function renderAll() {
    if (!call) $("callLang").value = currentLanguage;
    setKind(kind);
    renderVideo();
    if (summary?.sample && !$("callReport").classList.contains("hidden")) {
      const now = kind;
      kind = summary.sample;
      showSample();
      kind = now;
    } else renderSummary();
    updateCall();
    videoButton.querySelector("span").textContent = t(videoButton.disabled ? "buttonWorking" : "videoChoose");
  }

  document.addEventListener("deepcheck:language", renderAll);
  renderAll();
})();
