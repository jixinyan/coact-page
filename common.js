// What every part of the page shares: small DOM helpers, the agents' names, and how board events read.
import { parseFact } from "./stage.js";

export const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const human = (t) => t.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
export const AGENT_NAME = { manipulator: "Manipulation agent", perception: "Perception agent", single: "One agent" };
export const CLS = { manipulator: "m", perception: "p", single: "s" };

const cache = new Map();
export const getJSON = (url) => {
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); }));
  return cache.get(url);
};

// "T03_choose_by_marking.in_drawer_basket" reads "In drawer basket"; the template goes in a note
export function taskName(task) {
  const i = task.indexOf(".");
  return human(i < 0 ? task : task.slice(i + 1));
}
export const templateOf = (task) => (task.includes(".") ? task.split("_")[0] : null);

export function ownersOf(ep) {
  const out = [{ t: 0, ...ep.owners_start }];
  for (const c of ep.owner_changes || []) out.push({ t: c.t, left: c.left, right: c.right });
  return out;
}

// what each agent said, measured, or had refused, in time order
export function voiceItems(ep) {
  return ep.events.filter((e) => (e.from === "perception" || e.from === "manipulator") && ["message", "fact", "conflict"].includes(e.kind));
}

// "the left arm would come 9 cm from the right arm (0% of the way; at least 12 cm is needed)"
export function refusalText(e) {
  const m = /motion of the (\w+) arm .* was refused: (.*?) \(/.exec(e.text || "");
  return m ? `Refused: ${m[2]}; at least 12 cm is needed.` : e.text;
}

export function factLine(e) {
  const f = parseFact(e.text);
  if (!f) return e.text;
  const cm = (x) => (x * 100).toFixed(1);
  return `Measured ${f.name.replace(/_/g, " ")}: ${cm(f.size[0])} × ${cm(f.size[1])} × ${cm(f.size[2])} cm, within ${f.err_mm} mm. Shared.`;
}

export function ticksHTML(items, end, success) {
  return items.map((e) => {
    if (e.kind === "fact") return "";
    const cls = e.kind === "conflict" ? "no" : CLS[e.from];
    return `<i class="${cls}" style="left:${(100 * e.t / end).toFixed(2)}%" title="${e.t.toFixed(1)} s"></i>`;
  }).join("") + (success ? `<i class="win" style="left:${(100 * success / end).toFixed(2)}%" title="Success at ${success} s"></i>` : "");
}

export function webglOK() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}

// run fn on every animation frame while el is near the viewport
export function whileVisible(el, fn) {
  let on = false, raf = 0;
  const loop = (now) => { fn(now); raf = on ? requestAnimationFrame(loop) : 0; };
  new IntersectionObserver((es) => {
    for (const e of es) {
      on = e.isIntersecting;
      if (on && !raf) raf = requestAnimationFrame(loop);
    }
  }, { rootMargin: "120px" }).observe(el);
}

// one code cell, one statement per line, the board's calls marked
export function cellHTML(code) {
  const out = []; let cur = "", depth = 0, q = null;
  for (const ch of code) {
    if (q) { cur += ch; if (ch === q) q = null; continue; }
    if (ch === "'" || ch === '"') { q = ch; cur += ch; continue; }
    if ("([{".includes(ch)) depth++;
    if (")]}".includes(ch)) depth--;
    if (ch === ";" && depth === 0) { out.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return esc(out.join("\n")).replace(/\b(say|inbox|wait_inbox|wait_shared|shared|share|claim|give|release|owners|alert)\(/g, '<span class="k">$1</span>(');
}
