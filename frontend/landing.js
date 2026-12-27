/* The landing page: the phone, the slides for organisations, the mascot on its path, the plans.
   Uses helpers from script.js: t, currentLanguage. */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const press = (buttons, active) => buttons.forEach((button) => button.setAttribute("aria-pressed", String(button === active)));

  /* ===== Phone in the hero: three screens, a press shows the next one ===== */

  const phone = $("phone");
  const stage = $("phoneStage");
  const SCENES = 3;
  let sceneTimer = 0;

  const nextScene = () => { phone.dataset.scene = String((Number(phone.dataset.scene) + 1) % SCENES); };

  function playScenes(on) {
    clearInterval(sceneTimer);
    if (on && !calm.matches) sceneTimer = setInterval(nextScene, 6500);
  }

  phone.addEventListener("click", () => { nextScene(); playScenes(true); });
  phone.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    phone.click();
  });
  new IntersectionObserver(([entry]) => {
    stage.classList.toggle("is-playing", entry.isIntersecting);
    playScenes(entry.isIntersecting);
  }).observe(stage);

  stage.addEventListener("pointermove", (event) => {
    if (calm.matches || event.pointerType !== "mouse") return;
    const box = stage.getBoundingClientRect();
    stage.style.setProperty("--tilt-x", ((event.clientX - box.left) / box.width - 0.5).toFixed(3));
    stage.style.setProperty("--tilt-y", ((event.clientY - box.top) / box.height - 0.5).toFixed(3));
  });
  stage.addEventListener("pointerleave", () => {
    stage.style.removeProperty("--tilt-x");
    stage.style.removeProperty("--tilt-y");
  });

  /* ===== The mascot walks along the path as the page scrolls ===== */

  const box = $("pathBox");
  const line = $("pathLine");
  const mascot = $("mascot");
  const [dots, done] = line.querySelectorAll("path");
  const steps = [...box.querySelectorAll(".step")];
  const MOODS = ["calm", "calm", "happy", "alert", "happy"];
  let stops = [];
  let length = 0;
  let queued = false;

  function drawPath() {
    const top = box.getBoundingClientRect().top;
    const width = line.getBoundingClientRect().width;
    const middle = width / 2;
    const swing = Math.min(26, width / 4);

    stops = steps.map((step) => {
      const dot = step.querySelector(".step-dot").getBoundingClientRect();
      return dot.top + dot.height / 2 - top;
    });
    const points = [0, ...stops];
    let path = `M${middle} 0`;
    for (let i = 1; i < points.length; i++) {
      const bend = middle + (i % 2 ? swing : -swing);
      const step = (points[i] - points[i - 1]) / 3;
      path += `C${bend} ${points[i - 1] + step} ${bend} ${points[i] - step} ${middle} ${points[i]}`;
    }
    line.setAttribute("viewBox", `0 0 ${width} ${box.offsetHeight}`);
    dots.setAttribute("d", path);
    done.setAttribute("d", path);
    length = done.getTotalLength();
    moveMascot();
  }

  function moveMascot() {
    queued = false;
    if (!length) return;
    const rect = box.getBoundingClientRect();
    if (rect.top > innerHeight || rect.bottom < 0) return;

    const target = Math.max(0, Math.min(stops.at(-1), innerHeight * 0.52 - rect.top));
    // The path only goes down, so its length can be found by halving.
    let low = 0;
    let high = length;
    for (let i = 0; i < 14; i++) {
      const mid = (low + high) / 2;
      if (done.getPointAtLength(mid).y < target) low = mid; else high = mid;
    }
    const point = done.getPointAtLength(high);
    const at = line.getBoundingClientRect();
    done.style.strokeDasharray = `${high} ${length}`;
    mascot.style.transform = `translate(${at.left - rect.left + point.x}px, ${point.y}px) translate(-50%, -50%)`;

    let now = 0;
    steps.forEach((step, i) => {
      const reached = target >= stops[i] - 60;
      step.classList.toggle("is-reached", reached);
      if (reached) now = i;
    });
    mascot.dataset.mood = MOODS[now];
  }

  const queueMove = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(moveMascot);
  };

  // The dotted map belongs to the first screen only: below it would sit under the text.
  const markScroll = () => document.body.classList.toggle("is-scrolled", scrollY > innerHeight * 0.35);
  addEventListener("scroll", () => { queueMove(); markScroll(); }, { passive: true });
  markScroll();
  new ResizeObserver(drawPath).observe(box);

  box.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-answer]");
    if (!chip) return;
    const step = chip.closest(".step");
    const open = chip.getAttribute("aria-pressed") !== "true";
    step.querySelectorAll("[data-answer]").forEach((other) => other.setAttribute("aria-pressed", String(other === chip && open)));
    step.querySelector("[data-more]").textContent = open ? t(chip.dataset.answer) : "";
  });

  /* ===== Organisations: universities and companies ===== */

  const slides = [...$("orgTrack").children];
  const orgTabs = [...document.querySelectorAll("[data-org]")];
  let slide = 0;

  function showSlide(next) {
    slide = (next + slides.length) % slides.length;
    $("orgTrack").style.transform = `translateX(${-100 * slide}%)`;
    slides.forEach((item, i) => { item.inert = i !== slide; });
    press(orgTabs, orgTabs[slide]);
  }
  orgTabs.forEach((tab, i) => tab.addEventListener("click", () => showSlide(i)));
  document.querySelectorAll("[data-org-step]").forEach((arrow) => arrow.addEventListener("click", () => showSlide(slide + Number(arrow.dataset.orgStep))));

  let swipe = null;
  $("orgTrack").addEventListener("touchstart", (event) => { swipe = event.touches[0].clientX; }, { passive: true });
  $("orgTrack").addEventListener("touchend", (event) => {
    const moved = event.changedTouches[0].clientX - swipe;
    if (Math.abs(moved) > 60) showSlide(slide + (moved < 0 ? 1 : -1));
  });

  if (/Mac/.test(navigator.platform)) document.querySelectorAll("[data-alt]").forEach((key) => { key.textContent = "⌥ Option"; });

  /* ===== Plans ===== */

  const planTabs = [...document.querySelectorAll("[data-plans]")];
  planTabs.forEach((tab) => tab.addEventListener("click", () => {
    press(planTabs, tab);
    $("plansSelf").classList.toggle("hidden", tab.dataset.plans !== "self");
    $("plansOrg").classList.toggle("hidden", tab.dataset.plans !== "org");
  }));

  const counts = [...$("examCount").children];
  counts.forEach((button) => button.addEventListener("click", () => {
    press(counts, button);
    $("orgPrice").textContent = button.dataset.price;
  }));

  document.addEventListener("deepcheck:language", () => {
    box.querySelectorAll('[data-answer][aria-pressed="true"]').forEach((chip) => {
      chip.closest(".step").querySelector("[data-more]").textContent = t(chip.dataset.answer);
    });
    drawPath();
  });
  drawPath();
})();
