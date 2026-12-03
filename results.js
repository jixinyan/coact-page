// Results. DAPM-Bench: a row per area, a square per task (solved or not), click one to watch it. ActiveArena: CoAct
// against the published policy of the reader's choice, category by category.
import { $, $$, esc, taskName, templateOf, getJSON } from "./common.js";
import { loadIndex } from "./episodes.js";
import { tooltip, onVisible, countUp } from "./motion.js";

const AREA_NAME = { P1: "Perceive to act", P2: "Act to perceive", P3: "Perceive while acting", P4: "Look again after acting", P5: "Act in a changing world" };

export async function initResults(openEpisode) {
  const [index, aa] = await Promise.all([loadIndex(), getJSON("data/activearena.json")]);
  const tip = tooltip();
  const solved = index.filter((e) => e.success);
  const informed = solved.filter((e) => e.informed === true).length;
  const na = solved.filter((e) => e.informed == null).length;
  $("#k-solved").dataset.count = String(solved.length);
  $("#k-total").textContent = String(index.length);
  $("#k-informed").dataset.count = String(informed);
  $("#k-guessed").dataset.count = String(solved.length - informed - na);
  $("#k-na").textContent = String(na);

  // a row per area
  const rows = Object.keys(AREA_NAME).map((a) => {
    const list = index.filter((e) => e.area === a).sort((p, q) => (q.success - p.success) || ((p.success_time_s || 0) - (q.success_time_s || 0)));
    const ok = list.filter((e) => e.success).length;
    return `<div class="arow"><div class="aname"><b>${a}</b>${esc(AREA_NAME[a])}</div>
      <div class="acells">${list.map((e, k) => `<button class="task ${e.success ? "ok" : "no"}" style="--k:${k}" data-id="${esc(e.id)}" ${e.has_3d ? "" : "data-no3d"}
        aria-label="${esc(taskName(e.task))}: ${e.success ? "solved" : "failed"}">${e.success ? "✓" : "✕"}</button>`).join("")}</div>
      <div class="afig"><b>${ok}</b>/${list.length}</div></div>`;
  }).join("");
  $("#areas-chart").innerHTML = rows;
  const byId = Object.fromEntries(index.map((e) => [e.id, e]));
  const chart = $("#areas-chart");
  chart.addEventListener("pointerover", (ev) => {
    const b = ev.target.closest(".task");
    if (!b) return;
    const e = byId[b.dataset.id];
    const tpl = templateOf(e.task);
    tip.show(b, `<b>${esc(taskName(e.task))}${tpl ? ` <small>${tpl}</small>` : ""}</b><span>${esc(e.instruction || "")}</span>
      <span>${e.success ? `Solved at ${e.success_time_s.toFixed(0)} s${e.informed === true ? ", informed" : ""}.` : "Failed."}</span>${
      e.has_3d ? "<i>Click to watch it in 3D</i>" : "<i>No 3D replay: its state log was lost</i>"}`);
  });
  chart.addEventListener("pointerout", (ev) => { if (ev.target.closest(".task")) tip.hide(); });
  chart.addEventListener("click", (ev) => { const b = ev.target.closest(".task"); if (b && !b.hasAttribute("data-no3d")) openEpisode(b.dataset.id); });
  onVisible($("#res-dapm"), (el) => { el.classList.add("in"); for (const b of el.querySelectorAll("[data-count]")) countUp(b); });

  // ActiveArena: CoAct against one published policy at a time
  const ours = aa.methods.find((m) => m.kind === "ours");
  const others = aa.methods.filter((m) => m.kind === "published");
  const pick = $("#aa-pick");
  pick.innerHTML = others.map((m, i) => `<button data-i="${i}" aria-pressed="${i === 0}">${esc(m.name)}</button>`).join("");
  const cats = [...aa.categories, { id: "Average", name: "All 35 tasks", tasks: 35 }];
  const val = (m, c) => (c.id === "Average" ? m.average : m.rates[c.id]);
  const draw = (other) => {
    $("#aa-chart").innerHTML = cats.map((c) => `<div class="brow${c.id === "Average" ? " avg" : ""}">
      <div class="bname"><b>${esc(c.id)}</b><span>${esc(c.name)}</span></div>
      <div class="abars">
        <div class="abar ours" style="--v:${val(ours, c)}"><span>${val(ours, c).toFixed(1)}</span></div>
        <div class="abar other" style="--v:${val(other, c)}"><span>${val(other, c).toFixed(1)}</span></div>
      </div></div>`).join("");
    $("#aa-legend").innerHTML = `<span class="ours">CoAct, ${ours.seeds} seeds per task</span><span class="other">${esc(other.name)}, ${other.seeds} seeds per task</span>`;
  };
  pick.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    $$("button", pick).forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    draw(others[+b.dataset.i]);
  });
  draw(others[0]);
  onVisible($("#aa-fig"), (el) => el.classList.add("in"));
}
