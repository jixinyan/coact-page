// Motion and the small shared interactions: reveals as sections come into view, numbers that count up, one tooltip.
import { reduce } from "./common.js";

// run fn(el) once, the first time el comes into view
export function onVisible(el, fn, margin = "0px 0px -15% 0px") {
  if (!el) return;
  if (reduce || !("IntersectionObserver" in window)) { fn(el); return; }
  const obs = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { obs.disconnect(); fn(el); }
  }, { rootMargin: margin });
  obs.observe(el);
}

// headings and blocks marked data-reveal rise into place as they come into view
export function initReveals() {
  for (const el of document.querySelectorAll("[data-reveal]")) onVisible(el, () => el.classList.add("in"));
}

// a number counts up from zero; keeps the element's final text (with any suffix) exact
export function countUp(el, ms = 1100) {
  const target = Number(el.dataset.count);
  const suffix = el.dataset.suffix || "";
  const digits = (el.dataset.count.split(".")[1] || "").length;
  if (!Number.isFinite(target) || reduce) { el.textContent = `${el.dataset.count}${suffix}`; return; }
  const t0 = performance.now();
  const step = (now) => {
    const u = Math.min(1, (now - t0) / ms), k = 1 - (1 - u) ** 3;
    el.textContent = `${(target * k).toFixed(digits)}${suffix}`;
    if (u < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// one tooltip for the whole page, placed above the element it describes
let tipEl = null;
export function tooltip() {
  if (!tipEl) {
    tipEl = document.createElement("div");
    tipEl.className = "tip";
    tipEl.setAttribute("role", "tooltip");
    document.body.appendChild(tipEl);
  }
  return {
    show(anchor, html) {
      tipEl.innerHTML = html;
      tipEl.classList.add("on");
      const r = anchor.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
      const x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
      const y = r.top - h - 10 < 8 ? r.bottom + 10 : r.top - h - 10;
      tipEl.style.transform = `translate(${x}px, ${y}px)`;
    },
    hide() { tipEl.classList.remove("on"); },
  };
}

// the hero's title: each letter rises in turn
export function splitLetters(el) {
  const text = el.textContent;
  el.setAttribute("aria-label", text);
  el.innerHTML = [...text].map((c, i) => `<span aria-hidden="true" style="--i:${i}">${c}</span>`).join("");
}
