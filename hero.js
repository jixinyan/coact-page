// The opening: one real episode, replayed in 3D on a slow turn, with the board's latest line beneath the title.
import { Stage } from "./stage.js";
import { $, esc, reduce, webglOK, whileVisible, ownersOf, voiceItems, AGENT_NAME, CLS } from "./common.js";
import { FEATURED, loadData, load3D } from "./episodes.js";

export function initHero() {
  const hero = $("#top"), canvas = $("#hero-canvas"), ticker = $("#hero-ticker"), bar = $("#hero-loading > span");
  const fallback = () => { hero.classList.add("still"); };
  if (!webglOK()) return fallback();
  Promise.all([loadData(FEATURED), load3D(FEATURED, (f) => { bar.style.width = `${(100 * f).toFixed(0)}%`; })])
    .then(([ep, three]) => {
      hero.classList.add("live");
      const s = new Stage(canvas, three, { events: ep.events, owners: ownersOf(ep) });
      s.showGaze(true);
      const items = voiceItems(ep).filter((e) => e.kind !== "fact");
      const HOLD = 4, end = s.end + HOLD;
      let t0 = performance.now(), last = -1;
      const say = (e) => {
        ticker.innerHTML = e ? `<span class="who ${CLS[e.from] || "no"}">${e.kind === "conflict" ? "Motion refused" : AGENT_NAME[e.from]}</span>
          <span class="t">${e.t.toFixed(0)} s</span><span class="text">${esc(e.kind === "conflict" ? e.text.replace(/^.*was refused: /, "").replace(/ \(.*$/, "") : e.text)}</span>` : "";
      };
      addEventListener("resize", () => s.resize());
      whileVisible(hero, (now) => {
        const t = reduce ? 70 : ((now - t0) / 1000) % end;
        s.setTime(Math.min(t, s.end));
        const a = (reduce ? 0.6 : 0.55 + 0.07 * Math.sin(now / 9000) + now / 60000) % (2 * Math.PI);
        const r = innerWidth < 700 ? 2.9 : 2.25;
        s.camera.position.set(Math.sin(a) * r * 0.55 + 0.1, 1.55 + 0.08 * Math.sin(now / 7000), -Math.cos(a) * r);
        s.camera.lookAt(0.05, 0.84, 0.1);
        s.render();
        let cur = -1;
        items.forEach((e, i) => { if (e.t <= t) cur = i; });
        if (cur !== last) { last = cur; say(items[cur]); }
      });
    })
    .catch((err) => { console.warn("hero:", err); fallback(); });
}
