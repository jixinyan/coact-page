// The opening: real episodes in 3D that the reader drives. Drag to turn the scene; point at an arm to see which agent
// holds it and what that agent last said; click it to follow its wrist; play, pause or scrub the episode on the
// timeline; switch to another task, one per area.
import { Stage } from "./stage.js";
import { $, $$, esc, reduce, webglOK, voiceItems, ownersOf, AGENT_NAME, CLS, clamp, taskName, ticksHTML } from "./common.js";
import { loadData, load3D } from "./episodes.js";
import { splitLetters } from "./motion.js";

const SHOWN = [
  ["P1", "which_cup_full_easy_s3"], ["P2", "lidded_pots_easy_s0"], ["P3", "pen_into_cup_easy_s0"],
  ["P4", "drawer_roll_retrieve_easy_s1"], ["P5", "catch_toycar_easy_s0"],
];
const FPS = 50;
const HOME = { eye: [1.25, 1.5, -1.95], target: [0.05, 0.84, 0.1] };

export function initHero() {
  const hero = $("#top"), canvas = $("#hero-canvas"), ticker = $("#hero-ticker"), bar = $("#hero-loading > span");
  const chips = $("#hero-eps"), track = $("#hero-track"), fill = $(".fill", track), clock = $("#hero-clock"), playB = $("#hero-play");
  const armTag = $("#hero-arm"), title = $("#hero-task");
  splitLetters($("#top h1"));
  requestAnimationFrame(() => hero.classList.add("intro"));
  const fallback = () => {
    hero.classList.add("still");
    const v = $("video.fallback", hero);
    if (v && !reduce) { v.src = v.dataset.src; v.hidden = false; v.play().catch(() => {}); }
  };
  if (!webglOK()) return fallback();

  chips.innerHTML = SHOWN.map(([a, id], i) => `<button data-id="${id}" aria-pressed="${i === 0}"><b>${a}</b>${esc(taskName(id.replace(/_easy_s\d+$/, "")))}</button>`).join("");
  let s = null, ep = null, items = [], t = 0, playing = !reduce, current = null, follow = null, lastSay = -1;

  const say = (e) => {
    ticker.classList.remove("on");
    if (!e) return;
    ticker.innerHTML = `<span class="who ${CLS[e.from] || ""}${e.kind === "conflict" ? " no" : ""}">${e.kind === "conflict" ? "Motion refused" : AGENT_NAME[e.from]}</span>
      <span class="t">${e.t.toFixed(0)} s</span><span class="text">${esc(e.kind === "conflict" ? e.text.replace(/^.*was refused: /, "").replace(/ \(.*$/, "") : e.text)}</span>`;
    requestAnimationFrame(() => ticker.classList.add("on"));
  };
  const setPlaying = (on) => { playing = on; playB.setAttribute("aria-label", on ? "Pause" : "Play"); playB.classList.toggle("paused", !on); };

  async function show(id) {
    if (current === id) return;
    current = id;
    $$("button", chips).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
    hero.classList.add("loading-ep");
    bar.style.width = "0%";
    const [data, three] = await Promise.all([loadData(id), load3D(id, (f) => { bar.style.width = `${(100 * f).toFixed(0)}%`; })]);
    if (current !== id) return;
    ep = data;
    items = voiceItems(ep).filter((e) => e.kind !== "fact");
    const opts = { events: ep.events, owners: ownersOf(ep) };
    if (!s) {
      s = new Stage(canvas, three, { ...opts, maxDpr: 1.25, shadow: 1024 });
      const c = s.controls;
      // a fine pointer turns the scene; on a touch screen the page must still scroll
      const fine = matchMedia("(pointer: fine)").matches;
      Object.assign(c, { enabled: true, enableZoom: false, enablePan: false, enableRotate: fine, autoRotate: !reduce, autoRotateSpeed: 0.55,
        minPolarAngle: 0.35, maxPolarAngle: 1.25 });
      if (!fine) canvas.style.touchAction = "pan-y";
      c.target.set(...HOME.target);
      // the intro: start far out and glide in
      s.camera.position.set(HOME.eye[0] * 1.7, HOME.eye[1] * 1.25, HOME.eye[2] * 1.7);
      s.intro = { t0: performance.now(), from: s.camera.position.clone() };
      c.addEventListener("start", () => { c.autoRotate = false; s.intro = null; hero.classList.add("touched"); clearTimeout(s.idle); });
      c.addEventListener("end", () => { clearTimeout(s.idle); s.idle = setTimeout(() => { if (!follow) c.autoRotate = !reduce; }, 4000); });
      addEventListener("resize", () => s.resize());
      hero.classList.add("live");
      requestAnimationFrame(loop);
    } else s.setEpisode(three, opts);
    s.showGaze(true);
    hero.classList.remove("loading-ep");
    $$("i", track).forEach((el) => el.remove());
    track.insertAdjacentHTML("beforeend", ticksHTML(voiceItems(ep), s.end, ep.success_time_s));
    track.setAttribute("aria-valuemax", String(s.end));
    title.textContent = `${taskName(ep.task)}: “${ep.instruction || ""}”`;
    t = 0; lastSay = -1; follow = null; armTag.classList.remove("on");
    setPlaying(!reduce);
  }

  // pointing at an arm: which agent holds it, and what that agent last said
  let hover = null;
  const ndc = (e) => { const r = canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1]; };
  canvas.addEventListener("pointermove", (e) => {
    if (!s || e.buttons) return;
    const arm = s.pickArm(...ndc(e));
    hover = arm;
    s.highlight(arm || follow);
    canvas.style.cursor = arm ? "pointer" : "";
    if (!arm) { if (!follow) armTag.classList.remove("on"); return; }
    tagArm(arm, e.clientX, e.clientY);
  });
  canvas.addEventListener("pointerleave", () => { hover = null; if (s) s.highlight(follow); if (!follow) armTag.classList.remove("on"); });
  let down = null;
  canvas.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener("click", (e) => {
    if (!s || (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6)) return;   // a drag, not a click
    const arm = s.pickArm(...ndc(e));
    follow = arm && arm !== follow ? arm : null;
    s.highlight(follow);
    s.controls.autoRotate = !follow && !reduce;
    if (follow) tagArm(follow, e.clientX, e.clientY); else armTag.classList.remove("on");
  });
  function tagArm(arm, x, y) {
    const who = s.ownersAt(t)[arm];
    const said = voiceItems(ep).filter((m) => m.from === who && m.kind === "message" && m.t <= t).pop();
    const key = `${arm}|${who}|${said?.t}|${follow === arm}`;
    armTag.className = `armtag on ${CLS[who] || ""}`;
    if (armTag.dataset.key !== key) armTag.dataset.key = key, armTag.innerHTML = `<b>${arm === "left" ? "Left" : "Right"} arm, held by the ${esc(AGENT_NAME[who] || who)}</b>${
      said ? `<span>“${esc(said.text.length > 150 ? `${said.text.slice(0, 150)}…` : said.text)}”</span>` : "<span>Nothing said yet.</span>"}<i>${
      follow === arm ? "Following its wrist. Click it again to let go." : "Click to follow its wrist"}</i>`;
    const r = hero.getBoundingClientRect();
    armTag.style.transform = `translate(${clamp(x - r.left + 16, 10, r.width - 340)}px, ${clamp(y - r.top + 16, 70, r.height - 200)}px)`;
  }

  // the timeline
  playB.addEventListener("click", () => { if (!s) return; if (!playing && t >= s.end) t = 0; setPlaying(!playing); });
  const fromX = (x) => { const r = track.getBoundingClientRect(); t = clamp((x - r.left) / r.width) * s.end; lastSay = -1; };
  track.addEventListener("pointerdown", (e) => { if (!s) return; fromX(e.clientX); track.setPointerCapture(e.pointerId); hero.classList.add("touched"); });
  track.addEventListener("pointermove", (e) => { if (s && e.buttons) fromX(e.clientX); });
  track.addEventListener("keydown", (e) => {
    if (!s) return;
    if (e.key === "ArrowRight") t = Math.min(s.end, t + 5);
    if (e.key === "ArrowLeft") t = Math.max(0, t - 5);
    if (e.key === " ") { e.preventDefault(); setPlaying(!playing); }
  });
  chips.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) show(b.dataset.id); });

  let visible = true, last = 0, prev = performance.now();
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible && s) requestAnimationFrame(loop); }).observe(hero);
  function loop(now) {
    if (!visible) return;
    requestAnimationFrame(loop);
    if (now - last < 1000 / FPS) return;
    last = now;
    const dt = Math.min(0.1, (now - prev) / 1000);
    prev = now;
    if (playing) { t += dt; if (t > s.end + 3) t = 0; }
    s.setTime(Math.min(t, s.end));
    const c = s.controls;
    if (s.intro) {
      const u = clamp((now - s.intro.t0) / 2600), k = 1 - (1 - u) ** 3;
      s.camera.position.lerpVectors(s.intro.from, { x: HOME.eye[0], y: HOME.eye[1], z: HOME.eye[2] }, k);
      if (u >= 1) s.intro = null;
    }
    if (follow) {   // ease the orbit's centre onto the followed wrist
      const w = s.anchor(follow);
      c.target.lerp(w, 0.08);
    } else c.target.lerp({ x: HOME.target[0], y: HOME.target[1], z: HOME.target[2] }, 0.04);
    c.update();
    s.render();
    fill.style.width = `${(100 * Math.min(t, s.end) / s.end).toFixed(2)}%`;
    track.setAttribute("aria-valuenow", t.toFixed(1));
    clock.textContent = ep.success && t >= ep.success_time_s ? `${Math.min(t, s.end).toFixed(0)} s, done` : `${Math.min(t, s.end).toFixed(0)} s`;
    let cur = -1;
    items.forEach((e, i) => { if (e.t <= t) cur = i; });
    if (cur !== lastSay) { lastSay = cur; say(items[cur]); }
    if (follow && !hover) tagArmFixed();
  }
  function tagArmFixed() {
    const p = s.toScreen(s.anchor(follow));
    const r = canvas.getBoundingClientRect(), h = hero.getBoundingClientRect();
    tagArm(follow, p.x + r.left, p.y + r.top - h.top + h.top);
  }
  show(SHOWN[0][1]).catch((err) => { console.warn("hero:", err); fallback(); });
}
