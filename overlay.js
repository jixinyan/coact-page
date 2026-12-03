// What the agents say, measure and have refused, drawn over a 3D stage at the arm each agent holds.
import { AGENT_NAME, CLS, clamp, refusalText } from "./common.js";

export function makeOverlay(layer, items, { top = 16, bottom = 16 } = {}) {
  layer.innerHTML = "";
  const says = {};
  for (const who of ["manipulator", "perception"]) {
    const el = document.createElement("div");
    el.className = `say ${CLS[who]}`;
    el.style.opacity = 0;
    el.innerHTML = `<b>${AGENT_NAME[who]}</b><span></span>`;
    layer.appendChild(el);
    says[who] = el;
  }
  const no = document.createElement("div");
  no.className = "say no";
  no.style.opacity = 0;
  no.innerHTML = "<b>Motion refused</b><span></span>";
  layer.appendChild(no);
  const factEls = new Map();
  const msgs = items.filter((e) => e.kind === "message");
  const refusals = items.filter((e) => e.kind === "conflict");
  return (stage) => {
    const t = stage.t, W = layer.clientWidth, H = layer.clientHeight;
    const place = (el, x, y) => {
      const w = el.offsetWidth, h = el.offsetHeight;
      el.style.transform = `translate(${clamp(x, 8, W - w - 8)}px, ${clamp(y - h, top, H - h - bottom)}px)`;
    };
    for (const who of ["manipulator", "perception"]) {
      const el = says[who];
      let cur = null;
      for (const m of msgs) if (m.from === who && m.t <= t && t < m.t + 8) cur = m;
      if (!cur) { el.style.opacity = 0; continue; }
      if (el.dataset.id !== String(cur.t)) { el.dataset.id = String(cur.t); el.querySelector("span").textContent = cur.text; }
      const own = stage.ownersAt(t);
      const arm = own.left === who ? "left" : own.right === who ? "right" : who === "manipulator" ? "left" : "right";
      const s = stage.toScreen(stage.anchor(arm));
      el.style.opacity = s.behind ? 0 : 1;
      place(el, s.x + (arm === "left" ? 18 : -el.offsetWidth - 18), s.y - 18);
    }
    let r = null;
    for (const e of refusals) if (e.t <= t && t < e.t + 3) r = e;
    if (r) {
      no.querySelector("span").textContent = refusalText(r).replace(/^Refused: /, "");
      const a = stage.anchor("left").add(stage.anchor("right")).multiplyScalar(0.5);
      const s = stage.toScreen(a);
      no.style.opacity = 1;
      place(no, s.x - no.offsetWidth / 2, s.y - 60);
    } else no.style.opacity = 0;
    const seen = new Set();
    if (stage.factsOn !== false) {
      for (const f of stage.factScreens()) {
        seen.add(f.name);
        let el = factEls.get(f.name);
        if (!el) { el = document.createElement("div"); layer.appendChild(el); factEls.set(f.name, el); }
        el.className = `flabel ${CLS[f.from]}`;
        el.textContent = `${f.name.replace(/_/g, " ")} ±${f.err} mm`;
        el.style.opacity = f.behind ? 0 : 1;
        el.style.transform = `translate(${f.x - el.offsetWidth / 2}px, ${f.y - 26}px)`;
      }
    }
    for (const [k, el] of factEls) if (!seen.has(k)) el.style.opacity = 0;
  };
}
