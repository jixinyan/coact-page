// The page: each part is its own module; this file starts them and runs the navigation.
import { $, $$ } from "./common.js";
import { initHero } from "./hero.js";
import { initRoles } from "./roles.js";
import { initPlay } from "./play.js";
import { initRules } from "./rules.js";
import { initResults } from "./results.js";
import { initExplorer } from "./explorer.js";
import { initBench } from "./bench.js";
import { initReveals } from "./motion.js";
import { initTeaser } from "./teaser.js";

const nav = $("nav.bar");
const links = $$("nav.bar .links a");
addEventListener("scroll", () => nav.classList.toggle("solid", scrollY > innerHeight * 0.6), { passive: true });
const obs = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) for (const a of links) a.classList.toggle("on", a.getAttribute("href") === `#${e.target.id}`);
}, { rootMargin: "-45% 0px -50% 0px" });
for (const a of links) { const s = $(a.getAttribute("href")); if (s) obs.observe(s); }

const run = (name, f) => { try { const r = f(); if (r?.catch) r.catch((e) => console.warn(name, e)); return r; } catch (e) { console.warn(name, e); } };
run("reveals", initReveals);
run("hero", initHero);
run("teaser", initTeaser);
const openEpisode = run("explorer", initExplorer) || (() => {});
run("roles", () => initRoles((id) => openEpisode(id)));
run("play", initPlay);
run("rules", initRules);
run("results", () => initResults((id) => openEpisode(id)));
run("bench", initBench);

$("#copy")?.addEventListener("click", async (e) => {
  try { await navigator.clipboard.writeText($("#cmd").textContent); e.target.textContent = "Copied"; }
  catch { e.target.textContent = "Select the text to copy it"; }
  setTimeout(() => { e.target.textContent = "Copy"; }, 2000);
});
