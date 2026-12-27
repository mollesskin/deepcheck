/* Hidden page that records the tab with the call. The rules are the same as in frontend/checks.js. */

const FRAME_EVERY = 4;
const WINDOW = 4;
const WINDOW_BAD = 2;
const DARK_FRAMES = 3;
const FROZEN_FRAMES = 8;
const JUMP = 26;
const MAX_SHOTS = 12;
const TALK_LIMIT = 11000;
const SPEECH_LANG = { ru: "ru-RU", kz: "kk-KZ", en: "en-US" };

const video = document.getElementById("video");
let call = null;

async function begin({ streamId, settings, title }) {
  const source = { chromeMediaSource: "tab", chromeMediaSourceId: streamId };
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: source },
    video: { mandatory: { ...source, maxWidth: 1280, maxHeight: 720, maxFrameRate: 12 } }
  });
  const c = call = {
    stream, settings, title, exam: settings.kind !== "call", started: Date.now(), seconds: 0, nextFrame: 1, nextShot: 1, shotEvery: 30,
    events: [], frames: 0, flagged: 0, recent: [], shots: [], transcript: "", earlier: "", bad: false, lastFace: -99, lastJump: -99,
    darkRun: 0, stillRun: 0, wasDark: false, errors: 0, unread: false
  };
  // Capturing a tab silences it, so its sound is played back to the person.
  c.audio = new AudioContext();
  c.audio.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(c.audio.destination);
  video.srcObject = stream;
  await video.play();
  stream.getVideoTracks()[0].addEventListener("ended", () => finish());

  const type = ["video/webm;codecs=vp9,opus", "video/webm"].find((name) => MediaRecorder.isTypeSupported(name));
  c.recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 700000 });
  c.chunks = [];
  c.recorder.ondataavailable = (event) => { if (event.data.size) c.chunks.push(event.data); };
  c.recorder.start(5000);

  if (!c.exam && settings.speech) startSpeech(c);
  c.timer = setInterval(() => {
    c.seconds = Math.floor((Date.now() - c.started) / 1000);
    if (c.seconds % 2 === 0) readTranscript(c);
    if (c.seconds >= c.nextFrame) {
      c.nextFrame = c.seconds + FRAME_EVERY;
      checkFrame(c);
    }
  }, 1000);
}

function warn(c, key, extra = {}) {
  c.events.push({ sec: c.seconds, key, ...extra });
  [0, 0.22].forEach((delay) => {
    const tone = c.audio.createOscillator();
    const gain = c.audio.createGain();
    tone.frequency.value = 740;
    gain.gain.setValueAtTime(0.12, c.audio.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(0.001, c.audio.currentTime + delay + 0.18);
    tone.connect(gain).connect(c.audio.destination);
    tone.start(c.audio.currentTime + delay);
    tone.stop(c.audio.currentTime + delay + 0.2);
  });
  chrome.runtime.sendMessage({ type: "warning", key }).catch(() => {});
}

/* ----- picture ----- */

function draw(width, height, box) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = "high";
  context.drawImage(video, box.x, box.y, box.width, box.height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const whole = () => ({ x: 0, y: 0, width: video.videoWidth, height: video.videoHeight });
const thumb = () => draw(360, (360 * video.videoHeight) / video.videoWidth, whole()).toDataURL("image/jpeg", 0.72);

function watchPicture(c) {
  const { data } = draw(64, 36, whole()).getContext("2d").getImageData(0, 0, 64, 36);
  const grey = new Float32Array(64 * 36);
  for (let i = 0; i < grey.length; i++) grey[i] = 0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2];
  const dark = Float32Array.from(grey).sort()[Math.floor(grey.length * 0.95)] < 50;
  const { grey: before, lastShot } = c;
  const shot = c.exam ? thumb() : "";
  Object.assign(c, { grey, lastShot: shot });
  if (!c.exam) return dark;

  c.darkRun = dark ? c.darkRun + 1 : 0;
  if (c.darkRun === DARK_FRAMES) warn(c, "dark", { shots: [shot] });
  let total = 0;
  let most = 0;
  if (before) grey.forEach((value, i) => {
    const change = Math.abs(value - before[i]);
    total += change;
    most = Math.max(most, change);
  });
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
  return dark;
}

async function checkFrame(c) {
  if (c.sending || call !== c || !video.videoWidth) return;
  c.sending = true;
  try {
    if (watchPicture(c)) return;
    // The middle of the picture, where the speaker is: page edges cause false alarms.
    const { videoWidth: w, videoHeight: h } = video;
    const side = Math.min(w, h * 0.78);
    const area = draw(side, side, { x: (w - side) / 2, y: h * 0.06, width: side, height: side });
    const picture = thumb();
    const blob = await new Promise((done) => area.toBlob(done, "image/jpeg", 0.92));
    const result = (await DC.sendFrames(c.settings.server, [blob])).frames[0];
    if (call !== c) return;
    c.frames++;
    if (result.prediction === "ai") c.flagged++;
    c.recent = [...c.recent, result.prediction].slice(-WINDOW);
    const bad = c.recent.filter((p) => p === "ai").length >= WINDOW_BAD;
    if (bad && !c.bad && c.seconds - c.lastFace > 60) {
      c.lastFace = c.seconds;
      warn(c, "face", { shots: [picture] });
    }
    c.bad = bad;
  } catch (error) {
    c.errors++;
    console.warn("DeepCheck frame:", error.message);
  } finally {
    c.sending = false;
  }
}

/* ----- conversation ----- */

// Words arrive one by one, so the text is checked every few seconds and not after each word.
async function readTranscript(c) {
  if (c.reading || !c.unread) return;
  c.reading = true;
  c.unread = false;
  try {
    const result = await DC.post(c.settings.server, "/analyze-talk", { text: c.transcript.slice(-TALK_LIMIT) });
    if (call === c) {
      result.signals.filter((s) => !c.events.some((e) => e.key === s.key))
        .sort((a, b) => a.spans[0][0] - b.spans[0][0])
        .forEach((s) => warn(c, s.key, { quote: s.quotes?.[0] }));
    }
  } catch (error) {
    console.warn("DeepCheck conversation:", error.message);
  } finally {
    c.reading = false;
  }
}

function startSpeech(c) {
  const Engine = self.SpeechRecognition || self.webkitSpeechRecognition;
  if (!Engine) return;
  const listener = new Engine();
  listener.lang = SPEECH_LANG[c.settings.lang];
  listener.continuous = true;
  listener.interimResults = true;   // a fluent speaker gets no final words for a long time
  // Only the sound of the tab. Without this track Chrome would listen to the microphone.
  const listen = () => { try { listener.start(c.stream.getAudioTracks()[0]); } catch (error) { console.warn("DeepCheck speech:", error.message); } };
  listener.onresult = (event) => {
    const phrase = [...event.results].map((result) => result[0].transcript.trim()).join(" ");
    c.transcript = `${c.earlier} ${phrase}`.trim();
    c.unread = true;
  };
  listener.onerror = (event) => {
    c.speechError = event.error;
    if (["not-allowed", "service-not-allowed", "audio-capture", "language-not-supported"].includes(event.error)) c.speech = null;
  };
  listener.onend = () => {
    c.earlier = c.transcript;
    setTimeout(() => { if (call === c && c.speech === listener) listen(); }, 400);
  };
  c.speech = listener;
  listen();
}

/* ----- end ----- */

async function finish() {
  if (!call) return;
  const c = call;
  call = null;
  clearInterval(c.timer);
  const { speech } = c;
  c.speech = null;
  speech?.abort();
  if (c.recorder.state !== "inactive") {
    await new Promise((done) => { c.recorder.onstop = done; c.recorder.stop(); });
  }
  c.stream.getTracks().forEach((track) => track.stop());
  const report = {
    id: Date.now(), type: "call", kind: c.settings.kind, title: c.title, started: c.started, seconds: Math.floor((Date.now() - c.started) / 1000),
    events: c.events, shots: c.shots, text: c.transcript, total: c.frames, flagged: c.flagged, failed: c.errors > 0 && !c.frames,
    file: new Blob(c.chunks, { type: c.recorder.mimeType })
  };
  await DC.saveReport(report);
  chrome.runtime.sendMessage({ type: "finished", id: report.id });
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.to !== "offscreen") return;
  if (message.type === "begin") {
    begin(message).then(() => reply({ ok: true }), (error) => reply({ ok: false, error: `${error.name}: ${error.message}` }));
    return true;
  }
  if (message.type === "finish") {
    reply({ ok: true });
    finish();
  }
});
