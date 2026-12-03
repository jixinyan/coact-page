// Results: CoAct on DAPM-Bench task by task (when an agent first saw the hidden information, and when the task was
// done), and on ActiveArena by category beside the published policies.
import { $, esc, taskName, templateOf, getJSON } from "./common.js";
import { loadIndex, loadData } from "./episodes.js";

const AREA_NAME = { P1: "Perceive to act", P2: "Act to perceive", P3: "Perceive while acting", P4: "Look again after acting", P5: "Act in a changing world" };
const COL = { manipulator: "var(--m)", perception: "var(--p)" };
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
const firstSeen = (ep) => (ep.looks || []).find((l) => Object.keys(l.px).length);

function timeline(eps, areaOf) {
  const max = Math.max(...eps.map((ep) => ep.end_s || 0)) * 1.02;
  const W = 1200, L = 250, R = 20, rowH = 24, gap = 26;
  const x = (t) => L + (W - L - R) * t / max;
  const groups = Object.keys(AREA_NAME).map((a) => [a, eps.filter((ep) => areaOf(ep) === a)
    .sort((p, q) => (p.success ? p.success_time_s : 9e9) - (q.success ? q.success_time_s : 9e9))]).filter(([, l]) => l.length);
  let y = 10, rows = "";
  for (const [a, list] of groups) {
    rows += `<text class="area" x="0" y="${y + 14}"><tspan class="id">${a}</tspan> ${esc(AREA_NAME[a])}</text>`;
    y += gap;
    for (const ep of list) {
      const cy = y + rowH / 2, f = firstSeen(ep);
      const end = ep.success ? ep.success_time_s : ep.end_s;
      rows += `<g class="row${ep.has3d ? " link" : ""}" data-id="${esc(ep.id)}" tabindex="${ep.has3d ? 0 : -1}">
        <rect class="hit" x="0" y="${y}" width="${W}" height="${rowH}"/>
        <text class="name" x="${L - 14}" y="${cy + 4}" text-anchor="end">${esc(taskName(ep.task))}${templateOf(ep.task) ? ` <tspan class="tpl">${templateOf(ep.task)}</tspan>` : ""}</text>
        <line class="run${ep.success ? "" : " failed"}" x1="${x(0)}" x2="${x(end)}" y1="${cy}" y2="${cy}"/>`;
      if (f && f.t > 1) rows += `<line class="toact" x1="${x(f.t)}" x2="${x(end)}" y1="${cy}" y2="${cy}" style="stroke:${COL[f.who]}"/>
        <circle class="seen" cx="${x(f.t)}" cy="${cy}" r="6" style="fill:${COL[f.who]}"><title>The ${f.who === "perception" ? "Perception" : "Manipulation"} agent first saw the hidden information at ${f.t.toFixed(1)} s</title></circle>`;
      rows += ep.success
        ? `<rect class="done" x="${x(end) - 1.5}" y="${cy - 8}" width="3" height="16"><title>Done at ${end.toFixed(1)} s</title></rect>`
        : `<text class="failed" x="${x(end) + 6}" y="${cy + 4}">failed${ep.end_s >= 595 ? " (time limit)" : ""}</text>`;
      rows += `</g>`;
      y += rowH;
    }
    y += 8;
  }
  const H = y + 26;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Every DAPM-Bench task: when an agent first saw the hidden information and when the task was done">`;
  const step = max > 400 ? 100 : 50;
  for (let t = 0; t <= max; t += step) s += `<line class="grid" x1="${x(t)}" x2="${x(t)}" y1="0" y2="${H - 22}"/><text class="axis" x="${x(t)}" y="${H - 6}" text-anchor="middle">${t} s</text>`;
  return s + rows + "</svg>";
}

export async function initResults(openEpisode) {
  const [index, aa] = await Promise.all([loadIndex(), getJSON("data/activearena.json")]);
  const eps = await Promise.all(index.map((e) => loadData(e.id).then((ep) => ({ ...ep, area: e.area, has3d: e.has_3d }))));
  const solved = eps.filter((ep) => ep.success);
  const informed = solved.filter((ep) => ep.informed === true).length;
  const na = solved.filter((ep) => ep.informed == null).length;
  const byArea = Object.keys(AREA_NAME).map((a) => { const l = eps.filter((ep) => ep.area === a); return `${a} ${l.filter((ep) => ep.success).length}/${l.length}`; });
  const tokens = median(eps.map((ep) => ep.tokens).filter(Boolean));
  $("#res-totals").innerHTML = [
    [`${solved.length}/${eps.length}`, `tasks solved: ${byArea.join(", ")}`],
    [`${informed}`, `of the successes informed by a picture an agent asked for; ${solved.length - informed - na} guessed; ${na} where the check does not apply`],
    [`${median(solved.map((ep) => ep.success_time_s)).toFixed(0)} s`, "to finish a task, the median over the successes, in simulated time"],
    [`${Math.round(tokens / 1000)}k`, "tokens per episode for both agents together, the median"],
  ].map(([n, s]) => `<div><b>${n}</b><span>${esc(s)}</span></div>`).join("");

  const fig = $("#res-chart");
  fig.innerHTML = timeline(eps, (ep) => ep.area);
  const open = (g) => { if (g?.classList.contains("link")) openEpisode(g.dataset.id); };
  fig.addEventListener("click", (e) => open(e.target.closest(".row")));
  fig.addEventListener("keydown", (e) => { if (e.key === "Enter") open(e.target.closest(".row")); });

  // ActiveArena
  const cats = aa.categories;
  $("#aa-table").innerHTML = `<thead><tr><th scope="col">Method</th>${cats.map((c) => `<th scope="col" title="${esc(c.name)}, ${c.tasks} tasks">${c.id}</th>`).join("")}<th scope="col">Average</th><th scope="col">Seeds per task</th></tr></thead>
    <tbody>${aa.methods.map((m) => `<tr class="${m.kind}"><th scope="row">${esc(m.name)}</th>${cats.map((c) => {
      const v = m.rates[c.id], best = Math.max(...aa.methods.filter((o) => o.kind === "published").map((o) => o.rates[c.id]));
      return `<td><span class="bar" style="--v:${v}"></span><b>${v.toFixed(1)}</b>${m.kind === "ours" && v > best ? '<i title="above every published policy">▲</i>' : ""}</td>`;
    }).join("")}<td class="avg">${m.average.toFixed(1)}</td><td class="seeds">${m.seeds}</td></tr>`).join("")}</tbody>`;
  $("#aa-cats").innerHTML = cats.map((c) => `<span><b>${c.id}</b> ${esc(c.name)}, ${c.tasks} tasks</span>`).join("");
}
