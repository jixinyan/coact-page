// The opening: one real episode, replayed in 3D. The camera glides in on load, drifts with the pointer, turns when
// the reader drags, and pulls back as the page scrolls; the board's latest line sits beside the title.
import { Stage } from "./stage.js";
import { $, esc, reduce, webglOK, voiceItems, ownersOf, AGENT_NAME, CLS, clamp } from "./common.js";
import { FEATURED, loadData, load3D } from "./episodes.js";
import { splitLetters } from "./motion.js";

const FPS = 45;                      // enough for a slow camera; spares laptops

export function initHero() {
  const hero = $("#top"), canvas = $("#hero-canvas"), ticker = $("#hero-ticker"), bar = $("#hero-loading > span");
  splitLetters($("#top h1"));
  requestAnimationFrame(() => hero.classList.add("intro"));
  const fallback = () => {
    hero.classList.add("still");
    const v = $("video.fallback", hero);
    if (v && !reduce) { v.src = v.dataset.src; v.hidden = false; v.play().catch(() => {}); }
  };
  if (!webglOK()) return fallback();
  Promise.all([loadData(FEATURED), load3D(FEATURED, (f) => { bar.style.width = `${(100 * f).toFixed(0)}%`; })])
    .then(([ep, three]) => {
      const s = new Stage(canvas, three, { events: ep.events, owners: ownersOf(ep), maxDpr: 1.25, shadow: 1024 });
      hero.classList.add("live");
      const items = voiceItems(ep).filter((e) => e.kind !== "fact");
      const HOLD = 4, end = s.end + HOLD;
      const say = (e) => {
        ticker.classList.remove("on");
        if (!e) return;
        ticker.innerHTML = `<span class="who ${CLS[e.from] || ""}${e.kind === "conflict" ? " no" : ""}">${e.kind === "conflict" ? "Motion refused" : AGENT_NAME[e.from]}</span>
          <span class="t">${e.t.toFixed(0)} s</span><span class="text">${esc(e.kind === "conflict" ? e.text.replace(/^.*was refused: /, "").replace(/ \(.*$/, "") : e.text)}</span>`;
        requestAnimationFrame(() => ticker.classList.add("on"));
      };

      // the camera: an orbit angle the reader can drag, a pointer offset, an intro dolly, a scroll pull-back
      let yaw = 0.55, drag = null, px = 0, py = 0, spx = 0, spy = 0;
      const t0 = performance.now();
      hero.addEventListener("pointermove", (e) => {
        px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5;
        if (drag) { yaw = drag.yaw - (e.clientX - drag.x) / 300; }
      });
      canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, yaw }; canvas.setPointerCapture(e.pointerId); hero.classList.add("dragging"); });
      const up = () => { drag = null; hero.classList.remove("dragging"); };
      canvas.addEventListener("pointerup", up);
      canvas.addEventListener("pointercancel", up);
      addEventListener("resize", () => s.resize());

      let visible = true, last = 0, lastSay = -1;
      new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible) requestAnimationFrame(loop); }).observe(hero);
      function loop(now) {
        if (!visible) return;
        requestAnimationFrame(loop);
        if (now - last < 1000 / FPS) return;
        last = now;
        const t = reduce ? 70 : ((now - t0) / 1000) % end;
        s.setTime(Math.min(t, s.end));
        if (!drag && !reduce) yaw += 0.0009;
        spx += (px - spx) * 0.05; spy += (py - spy) * 0.05;
        const intro = reduce ? 1 : clamp((now - t0) / 2600), k = 1 - (1 - intro) ** 3;
        const scroll = clamp(scrollY / innerHeight);
        const r = (innerWidth < 700 ? 2.9 : 2.25) * (1.45 - 0.45 * k) + scroll * 0.8;
        const a = yaw + spx * 0.25;
        s.camera.position.set(Math.sin(a) * r * 0.55 + 0.1, 1.55 + spy * -0.25 + scroll * 0.35, -Math.cos(a) * r);
        s.camera.lookAt(0.05, 0.84 - scroll * 0.1, 0.1);
        s.render();
        let cur = -1;
        items.forEach((e, i) => { if (e.t <= t) cur = i; });
        if (cur !== lastSay) { lastSay = cur; say(items[cur]); }
      }
      requestAnimationFrame(loop);
    })
    .catch((err) => { console.warn("hero:", err); fallback(); });
}
