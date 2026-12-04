// The teaser (16:9, or the vertical cut on a phone): its file is fetched only as the section comes near; it plays muted while in view and pauses when it leaves.
import { $ } from "./common.js";
import { onVisible } from "./motion.js";

export function initTeaser() {
  const v = $("#teaser-video");
  if (!v) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // a phone gets the vertical cut, whose text is sized for it
  const tall = matchMedia("(max-width: 700px)").matches;
  if (tall) { v.poster = v.dataset.posterTall; v.classList.add("tall"); }
  onVisible(v, () => { v.src = tall ? v.dataset.srcTall : v.dataset.src; v.preload = "auto"; }, "600px 0px 600px 0px");
  if (reduce || !("IntersectionObserver" in window)) return;
  new IntersectionObserver((es) => {
    for (const e of es) {
      if (e.isIntersecting && e.intersectionRatio > 0.5 && !v.dataset.userPaused) v.play().catch(() => {});
      else if (!e.isIntersecting || e.intersectionRatio < 0.2) v.pause();
    }
  }, { threshold: [0, 0.2, 0.5] }).observe(v);
  v.addEventListener("pause", () => { if (!document.hidden && v.getBoundingClientRect().top < innerHeight * 0.6) v.dataset.userPaused = "1"; });
  v.addEventListener("play", () => { delete v.dataset.userPaused; });
}
