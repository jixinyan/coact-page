// Every episode in 3D: pick one, turn it, play it, scrub it; both agents' lines beside it, the pictures they asked
// for beneath, and a band on the timeline where a picture showed the hidden information.
import { Stage } from "./stage.js";
import { makeOverlay } from "./overlay.js";
import { $, $$, esc, clamp, reduce, webglOK, whileVisible, taskName, templateOf, ownersOf, voiceItems, refusalText, factLine,
  ticksHTML, AGENT_NAME, CLS } from "./common.js";
import { FEATURED, loadIndex, loadData, load3D } from "./episodes.js";

const AREA_NAME = { P1: "Perceive to act", P2: "Act to perceive", P3: "Perceive while acting", P4: "Look again after acting", P5: "Act in a changing world" };
const VIEWS = {
  wide: [[1.3, 1.5, -1.35], [0, 0.8, 0.12]],
  table: [[0.02, 1.72, -0.36], [0, 0.76, 0.02]],
  side: [[-1.25, 1.25, 0.2], [0, 0.82, 0.1]],
};

export function initExplorer() {
  const view = $("#ex-view"), canvas = $("#ex-canvas"), tags = $("#ex-tags"), picker = $("#ex-pick"), info = $("#ex-info");
  const track = $("#ex-track"), fill = $(".fill", track), clock = $("#ex-clock"), play = $("#ex-play"), speedB = $("#ex-speed");
  const logs = { manipulator: $("#log-manipulator"), perception: $("#log-perception") };
  const seen = $("#ex-seen"), loading = $("#ex-loading");
  let s = null, ep = null, items = [], overlay = null, t = 0, playing = false, speed = 2, last = performance.now(), tween = null, current = null;

  const setPlaying = (on) => { playing = on; play.textContent = on ? "Pause" : "Play"; play.setAttribute("aria-label", on ? "Pause" : "Play"); };
  const seek = (x) => { t = clamp(x, 0, s ? s.end : 0); };

  // the picker, by area
  loadIndex().then((index) => {
    const byArea = {};
    for (const e of index) (byArea[e.area || "?"] ||= []).push(e);
    picker.innerHTML = Object.keys(byArea).sort().map((a) => `<div class="area"><h4><b>${esc(a)}</b>${esc(AREA_NAME[a] || "")}</h4><div class="eps">${
      byArea[a].map((e) => `<button data-id="${esc(e.id)}" ${e.has_3d ? "" : "disabled title=\"No replay: its state log was lost when the episode ended\""}
        class="${e.success ? "ok" : "fail"}" aria-pressed="false"><span class="n">${esc(taskName(e.task))}</span><span class="r">${
        e.success ? `${e.success_time_s.toFixed(0)} s` : "failed"}${templateOf(e.task) ? ` · ${templateOf(e.task)}` : ""}</span></button>`).join("")}</div></div>`).join("");
    picker.addEventListener("click", (ev) => { const b = ev.target.closest("button[data-id]"); if (b && !b.disabled) open(b.dataset.id); });
  });

  const buildLogs = () => {
    for (const who of Object.keys(logs)) {
      logs[who].innerHTML = items.map((e, i) => e.from !== who ? "" :
        `<div class="msg ${esc(e.kind)}" data-i="${i}" data-t="${e.t}"><time>${e.t.toFixed(1)} s</time><span>${esc(
          e.kind === "fact" ? factLine(e) : e.kind === "conflict" ? refusalText(e) : e.text)}</span></div>`).join("") || `<p class="none">Nothing said.</p>`;
    }
    lastNow = -2;
  };
  for (const log of Object.values(logs)) log.addEventListener("click", (ev) => { const m = ev.target.closest(".msg"); if (m) seek(+m.dataset.t); });
  let lastNow = -2;
  const updateLogs = () => {
    let now = -1;
    for (let i = 0; i < items.length; i++) if (items[i].t <= t) now = i;
    if (now === lastNow) return;
    lastNow = now;
    for (const m of $$(".msg", view.closest(".explorer"))) {
      const i = +m.dataset.i;
      m.classList.toggle("past", i <= now);
      m.classList.toggle("now", i <= now && items.slice(i + 1, now + 1).every((x) => x.from !== items[i].from));
    }
    for (const log of Object.values(logs)) {
      const cur = $$(".msg.now", log).pop();
      if (cur) log.scrollTo({ top: cur.offsetTop - log.offsetTop - 40, behavior: reduce ? "auto" : "smooth" });
    }
  };

  const buildTrack = () => {
    $$("i, .inview", track).forEach((el) => el.remove());
    const end = s.end;
    // where a picture showed the hidden information: a band from each such picture to the next picture by the same agent
    const looks = ep.looks || [];
    const bands = [];
    looks.forEach((l, k) => {
      if (!Object.keys(l.px).length) return;
      const next = looks.slice(k + 1).find((o) => o.who === l.who);
      bands.push(`<span class="inview ${CLS[l.who] || ""}" style="left:${(100 * l.t / end).toFixed(2)}%;width:${Math.max(0.4, 100 * ((next ? next.t : l.t + 1) - l.t) / end).toFixed(2)}%"></span>`);
    });
    track.insertAdjacentHTML("beforeend", bands.join("") + ticksHTML(items, end, ep.success_time_s));
    track.setAttribute("aria-valuemax", String(end));
  };

  const buildSeen = () => {
    const pics = ["manipulator", "perception"].flatMap((who) => (ep.seen?.[who] || []).filter((p) => p.src).map((p) => ({ ...p, who })));
    seen.innerHTML = pics.length ? pics.map((p) => `<figure class="${CLS[p.who]}"><img loading="lazy" src="media/${esc(p.src)}" alt="A picture the ${AGENT_NAME[p.who]} asked for: ${esc(p.label)}">
      <figcaption>${AGENT_NAME[p.who]}, ${esc(p.label.replace(/_/g, " "))}</figcaption></figure>`).join("") : `<p class="none">No pictures were kept for this episode.</p>`;
  };

  async function open(id, { scroll = false } = {}) {
    if (current === id) { if (scroll) view.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" }); return; }
    current = id;
    $$("button[data-id]", picker).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
    if (scroll) view.closest("section").scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
    loading.hidden = false; loading.firstElementChild.style.width = "0%";
    const [data, three] = await Promise.all([loadData(id), load3D(id, (f) => { loading.firstElementChild.style.width = `${(100 * f).toFixed(0)}%`; })]);
    if (current !== id) return;
    loading.hidden = true;
    ep = data;
    items = voiceItems(ep);
    const opts = { events: ep.events, owners: ownersOf(ep) };
    if (!s) {
      s = new Stage(canvas, three, { ...opts, maxDpr: 1.5 });
      s.controls.enabled = true;
      s.controls.addEventListener("start", () => { tween = null; $$(".views button", view).forEach((o) => o.setAttribute("aria-pressed", "false")); });
      const [e0, g0] = VIEWS.wide;
      s.camera.position.set(...e0); s.controls.target.set(...g0);
      addEventListener("resize", () => s.resize());
      whileVisible(view, tick);
    } else s.setEpisode(three, opts);
    s.showFacts($('[data-show="facts"]', view).getAttribute("aria-pressed") === "true");
    s.showGaze($('[data-show="gaze"]', view).getAttribute("aria-pressed") === "true");
    s.resize();
    overlay = makeOverlay(tags, items, { top: 60, bottom: 60 });
    t = 0; setPlaying(!reduce);

    const seen = (ep.looks || []).find((l) => Object.keys(l.px).length);
    info.innerHTML = `<h3>${esc(taskName(ep.task))}${templateOf(ep.task) ? ` <small>${templateOf(ep.task)}</small>` : ""}</h3>
      <q>${esc(ep.instruction || "")}</q>
      <dl><div><dt>Result</dt><dd>${ep.success ? `done at ${ep.success_time_s.toFixed(1)} s` : "failed"}${ep.informed === true ? ", informed" : ""}</dd></div>
      ${seen && seen.t > 1 ? `<div><dt>First saw the hidden information</dt><dd>the ${seen.who === "perception" ? "Perception" : "Manipulation"} agent, at ${seen.t.toFixed(1)} s</dd></div>` : ""}
      <div><dt>Tokens</dt><dd>${ep.tokens ? `${Math.round(ep.tokens / 1000)}k` : "not recorded"}</dd></div></dl>`;
    buildLogs();
    buildTrack();
    buildSeen();
  }

  function tick(now) {
    if (!s) return;
    if (playing) { t += (now - last) / 1000 * speed; if (t >= s.end) { t = s.end; setPlaying(false); } }
    last = now;
    if (tween) {
      const a = clamp((now - tween.t0) / 900), k = a * a * (3 - 2 * a);
      s.camera.position.fromArray(tween.e0.map((v, i) => v + (tween.e1[i] - v) * k));
      s.controls.target.fromArray(tween.g0.map((v, i) => v + (tween.t1[i] - v) * k));
      if (a >= 1) tween = null;
    }
    s.setTime(t);
    fill.style.width = `${(100 * t / s.end).toFixed(2)}%`;
    track.setAttribute("aria-valuenow", t.toFixed(1));
    clock.textContent = ep.success && t >= ep.success_time_s ? `${t.toFixed(1)} s, done` : `${t.toFixed(1)} s`;
    updateLogs();
    s.render();
    overlay(s);
  }

  play.addEventListener("click", () => { if (!s) return; if (!playing && t >= s.end) t = 0; setPlaying(!playing); });
  speedB.addEventListener("click", () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : speed === 4 ? 8 : 1; speedB.textContent = `${speed}×`; });
  const fromX = (x) => { const r = track.getBoundingClientRect(); seek(s.end * (x - r.left) / r.width); };
  track.addEventListener("pointerdown", (e) => { if (!s) return; fromX(e.clientX); track.setPointerCapture(e.pointerId); });
  track.addEventListener("pointermove", (e) => { if (s && e.buttons) fromX(e.clientX); });
  track.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") seek(t + 5);
    if (e.key === "ArrowLeft") seek(t - 5);
    if (e.key === " ") { e.preventDefault(); setPlaying(!playing); }
  });
  for (const b of $$(".views button", view)) b.addEventListener("click", () => {
    if (!s) return;
    $$(".views button", view).forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    const [e1, t1] = VIEWS[b.dataset.view];
    tween = { t0: performance.now(), e0: s.camera.position.toArray(), g0: s.controls.target.toArray(), e1, t1 };
  });
  for (const b of $$(".toggles button", view)) b.addEventListener("click", () => {
    const on = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", String(on));
    if (!s) return;
    if (b.dataset.show === "facts") s.showFacts(on); else s.showGaze(on);
  });

  if (!webglOK()) {
    view.innerHTML = `<p class="none">This view needs WebGL, which this browser does not offer.</p>`;
    return () => {};
  }
  // load the featured episode when the section comes near
  new IntersectionObserver((es, obs) => { if (es.some((e) => e.isIntersecting)) { obs.disconnect(); if (!current) open(FEATURED); } }, { rootMargin: "600px" }).observe(view);
  return (id) => open(id, { scroll: true });
}
