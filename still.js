// "Whoever is free goes to look": in one episode, who held each arm and moved it, who took each picture, which
// pictures showed the hidden information, and where the motion check refused a move. All from the server's logs.
import { $, esc, taskName, AGENT_NAME } from "./common.js";
import { FEATURED, loadIndex, loadData } from "./episodes.js";

const W = 1200, L = 210, R = 18;
const COL = { manipulator: "var(--m)", perception: "var(--p)" };
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };

function ownerAt(ep, arm, t) {
  let who = ep.owners_start[arm];
  for (const c of ep.owner_changes || []) if (c.t <= t) who = c[arm];
  return who;
}
const firstSeen = (ep) => (ep.looks || []).find((l) => Object.keys(l.px).length);

function ribbon(ep) {
  const end = Math.max(ep.end_s || 1, 1);
  const x = (t) => L + (W - L - R) * t / end;
  const rows = ["Left arm", "Right arm", "Perception agent's pictures", "Manipulation agent's pictures"];
  const rowH = 28, top = 26;
  const Y = rows.map((_, i) => top + i * (rowH + 8));
  const H = Y[Y.length - 1] + rowH + 34;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Who moved each arm and who took each picture, over the episode">`;
  rows.forEach((r, i) => { s += `<text class="lanelabel" x="0" y="${Y[i] + rowH / 2 + 4}">${r}</text>`; });
  s += rows.map((_, i) => `<rect class="spanbg" x="${x(0)}" y="${Y[i]}" width="${x(end) - x(0)}" height="${rowH}" rx="3"/>`).join("");
  // who held each arm: a thin underline in the holder's colour; when it moved: a full bar
  for (const [i, arm] of [[0, "left"], [1, "right"]]) {
    const cuts = [0, ...(ep.owner_changes || []).map((c) => c.t), end];
    for (let k = 0; k + 1 < cuts.length; k++) {
      s += `<rect x="${x(cuts[k])}" y="${Y[i] + rowH - 3}" width="${Math.max(1, x(cuts[k + 1]) - x(cuts[k]))}" height="3" fill="${COL[ownerAt(ep, arm, cuts[k])]}" opacity=".55"/>`;
    }
    for (const c of ep.owner_changes || []) if (c.t < end - 0.5) s += `<path class="handover" d="M${x(c.t)} ${Y[i] - 1} l5 -6 h-10 z"><title>${c.t.toFixed(0)} s: the arms change hands</title></path>`;
    for (const [a, b] of ep.activity?.[arm] || []) {
      s += `<rect x="${x(a)}" y="${Y[i] + 4}" width="${Math.max(1.5, x(b) - x(a))}" height="${rowH - 10}" rx="2" fill="${COL[ownerAt(ep, arm, a)]}"/>`;
    }
  }
  for (const l of ep.looks || []) {
    const i = l.who === "perception" ? 2 : l.who === "manipulator" ? 3 : -1;
    if (i < 0) continue;
    const seen = Object.keys(l.px).length > 0;
    s += `<rect class="look${seen ? " seen" : ""}" x="${x(l.t) - 1}" y="${Y[i] + (seen ? 1 : 7)}" width="${seen ? 3 : 2}" height="${rowH - (seen ? 2 : 14)}" fill="${COL[l.who]}"/>`;
  }
  for (const e of ep.events) if (e.kind === "conflict") {
    const i = /the (\w+) arm/.exec(e.text)?.[1] === "right" ? 1 : 0;
    s += `<rect class="no" x="${x(e.t) - 2}" y="${Y[i] - 2}" width="4" height="${rowH + 4}" rx="1"><title>${e.t.toFixed(0)} s: a motion refused</title></rect>`;
  }
  const flag = (t, cls, text) => {
    const right = x(t) > W - 150;
    return `<line class="${cls}" x1="${x(t)}" x2="${x(t)}" y1="${top - 6}" y2="${Y[3] + rowH}"/><text class="${cls}" x="${right ? x(t) - 5 : x(t) + 5}" y="${top - 10}"${right ? ' text-anchor="end"' : ""}>${text}</text>`;
  };
  const f = firstSeen(ep);
  if (f && f.t > 1) s += flag(f.t, "saw", `the ${f.who === "perception" ? "Perception" : "Manipulation"} agent sees it, ${f.t.toFixed(0)} s`);
  s += ep.success ? flag(ep.success_time_s, "done", `done, ${ep.success_time_s.toFixed(0)} s`) : flag(end, "fail", "failed");
  const step = end > 400 ? 100 : end > 160 ? 50 : 20;
  for (let t = 0; t <= end; t += step) s += `<text class="axis" x="${x(t)}" y="${H - 6}" text-anchor="middle">${t} s</text>`;
  s += `<line class="cursor" x1="0" x2="0" y1="${top - 6}" y2="${H - 22}" visibility="hidden"/></svg>`;
  return { svg: s, x, end };
}

export async function initStill() {
  const fig = $("#still-fig"), body = $("#still-body"), pick = $("#still-pick"), read = $("#still-read"), stats = $("#still-stats");
  const index = await loadIndex();
  const all = await Promise.all(index.map((e) => loadData(e.id)));
  // tasks where the answer was out of view at the start
  const hidden = all.filter((ep) => (ep.key_seen_s ?? 0) > 1 && firstSeen(ep));
  pick.innerHTML = all.map((ep) => `<option value="${esc(ep.id)}"${ep.id === FEATURED ? " selected" : ""}>${esc(taskName(ep.task))}${
    ep.success ? "" : " (failed)"}</option>`).join("");
  const show = (id) => {
    const ep = all.find((e) => e.id === id);
    const { svg, x, end } = ribbon(ep);
    body.innerHTML = svg;
    const svgEl = body.firstElementChild, cursor = svgEl.querySelector(".cursor");
    const rest = () => { read.textContent = ep.instruction ? `“${ep.instruction}”` : ""; };
    rest();
    svgEl.addEventListener("pointermove", (ev) => {
      const r = svgEl.getBoundingClientRect(), sx = (ev.clientX - r.left) * W / r.width;
      if (sx < L) return;
      const t = Math.min(end, (sx - L) / (W - L - R) * end);
      cursor.setAttribute("x1", x(t)); cursor.setAttribute("x2", x(t)); cursor.setAttribute("visibility", "visible");
      const said = ep.events.filter((e) => e.kind === "message" && e.t <= t).pop();
      read.innerHTML = `<b>${t.toFixed(0)} s.</b> Left arm: ${esc(AGENT_NAME[ownerAt(ep, "left", t)])}; right arm: ${esc(AGENT_NAME[ownerAt(ep, "right", t)])}.${
        said ? ` Last on the board, the ${esc(AGENT_NAME[said.from])}: “${esc(said.text.length > 140 ? `${said.text.slice(0, 140)}…` : said.text)}”` : ""}`;
    });
    svgEl.addEventListener("pointerleave", () => { cursor.setAttribute("visibility", "hidden"); rest(); });
  };
  pick.addEventListener("change", () => show(pick.value));
  show(pick.value || FEATURED);

  const count = (who) => hidden.filter((ep) => firstSeen(ep).who === who).length;
  const pics = (who) => all.reduce((n, ep) => n + (ep.looks || []).filter((l) => l.who === who).length, 0);
  // hand-overs during the episode, not the arms an agent leaves when it stops at the end
  const handovers = all.map((ep) => ep.events.filter((e) => e.kind === "arm" && e.t < (ep.end_s ?? 1e9) - 1).length);
  const refused = all.reduce((n, ep) => n + ep.events.filter((e) => e.kind === "conflict").length, 0);
  stats.innerHTML = [
    [`${count("manipulator")} : ${count("perception")}`, `tasks where the Manipulation agent, or the Perception agent, first saw the hidden information (of ${hidden.length} where it was out of view at the start)`],
    [`${pics("perception").toLocaleString("en")} : ${pics("manipulator").toLocaleString("en")}`, `pictures taken by the Perception agent and by the Manipulation agent, over all ${all.length} episodes`],
    [`${median(handovers)}`, "times an arm changed hands during an episode, the median"],
    [`${refused}`, `motions refused by the check before they started, in ${all.filter((ep) => ep.events.some((e) => e.kind === "conflict")).length} episodes`],
  ].map(([n, t]) => `<div><b>${n}</b><span>${esc(t)}</span></div>`).join("");
  fig.classList.add("ready");
}
