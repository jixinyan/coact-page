// "Whoever is free goes to look": which agent first saw the hidden information, task by task (one square each), who
// took the pictures, and how often the arms changed hands or a motion was refused. From the episode index only.
import { $, esc, taskName } from "./common.js";
import { loadIndex } from "./episodes.js";
import { tooltip, onVisible, countUp } from "./motion.js";

const NAME = { manipulator: "Manipulation agent", perception: "Perception agent" };
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };

export async function initRoles(openEpisode) {
  const index = await loadIndex();
  const hidden = index.filter((e) => e.first_seen && e.first_seen.t > 1);
  const units = $("#units"), tip = tooltip();

  units.innerHTML = ["manipulator", "perception"].map((who) => {
    const list = hidden.filter((e) => e.first_seen.who === who).sort((a, b) => a.first_seen.t - b.first_seen.t);
    return `<div class="unit-group ${who === "manipulator" ? "m" : "p"}">
      <div class="unit-head"><b data-count="${list.length}">${list.length}</b><span>${NAME[who]}</span></div>
      <div class="unit-cells">${list.map((e, k) => `<button class="unit" style="--k:${k}" data-id="${esc(e.id)}" ${e.has_3d ? "" : "disabled"}
        aria-label="${esc(taskName(e.task))}: the ${NAME[who]} first saw it at ${e.first_seen.t.toFixed(0)} s"></button>`).join("")}</div>
    </div>`;
  }).join("");
  const byId = Object.fromEntries(index.map((e) => [e.id, e]));
  units.addEventListener("pointerover", (ev) => {
    const b = ev.target.closest(".unit");
    if (!b) return;
    const e = byId[b.dataset.id];
    tip.show(b, `<b>${esc(taskName(e.task))}</b><span>${esc(e.area)}. The ${NAME[e.first_seen.who]} first saw it at ${e.first_seen.t.toFixed(0)} s;
      ${e.success ? `done at ${e.success_time_s.toFixed(0)} s` : "the task failed"}.</span>${e.has_3d ? "<i>Click to watch it in 3D</i>" : ""}`);
  });
  units.addEventListener("pointerout", (ev) => { if (ev.target.closest(".unit")) tip.hide(); });
  units.addEventListener("click", (ev) => { const b = ev.target.closest(".unit"); if (b && !b.disabled) openEpisode(b.dataset.id); });
  $("#units-total").textContent = String(hidden.length);

  // who took the pictures: one whole, two parts
  const pics = { perception: 0, manipulator: 0 };
  for (const e of index) for (const w of Object.keys(pics)) pics[w] += e.pictures?.[w] || 0;
  const all = pics.perception + pics.manipulator;
  $("#pics").innerHTML = ["perception", "manipulator"].map((w) => {
    const pct = Math.round(100 * pics[w] / all);
    return `<div class="part ${w === "perception" ? "p" : "m"}" style="--w:${pct}%"><b>${pct}%</b></div>`;
  }).join("");
  $("#pics-legend").innerHTML = ["perception", "manipulator"].map((w) =>
    `<span class="${w === "perception" ? "p" : "m"}">${NAME[w]}: ${pics[w].toLocaleString("en")} pictures</span>`).join("");

  $("#tile-hand").dataset.count = String(median(index.map((e) => e.handovers || 0)));
  $("#tile-refused").dataset.count = String(index.reduce((n, e) => n + (e.refusals || 0), 0));
  $("#tile-refused-eps").textContent = String(index.filter((e) => e.refusals).length);

  onVisible($("#roles-fig"), (el) => {
    el.classList.add("in");
    for (const b of el.querySelectorAll("[data-count]")) countUp(b);
  });
  onVisible($("#roles-side"), (el) => {
    el.classList.add("in");
    for (const b of el.querySelectorAll("[data-count]")) countUp(b);
  });
}
