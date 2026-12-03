// DAPM-Bench, where CoAct was evaluated: its five areas, each with a scripted oracle's run, and the task library.
import { $, $$, esc, human, reduce, getJSON } from "./common.js";
import { onVisible } from "./motion.js";

const AREAS = {
  P1: { name: "Perceive to act", text: "The answer is out of view at the start: look from somewhere else first, inside, around or closer.", task: "read_label_pick" },
  P2: { name: "Act to perceive", text: "The answer is behind something the robot must move: open a drawer, lift a lid, take something off.", task: "drawer_fetch" },
  P3: { name: "Perceive while acting", text: "What matters shows only during the manipulation: a grasp that slips, a target the hand hides.", task: "hang_mug" },
  P4: { name: "Look again after acting", text: "The robot's own action changes the scene: things slide, roll or tip, so it must look again.", task: "pull_tray_retrieve" },
  P5: { name: "Act in a changing world", text: "Things move by themselves: track them, wait for the moment, then act.", task: "shell_game" },
};

export function initBench() {
  Promise.all([getJSON("data/tasks.json"), getJSON("data/r1.json")]).then(([tasks, r1]) => {
    const tabs = $("#areas"), view = $("#area-view");
    tabs.innerHTML = Object.entries(AREAS).map(([id, a], i) =>
      `<button role="tab" aria-selected="${i === 0}" data-a="${id}"><b>${id}</b>${esc(a.name)}</button>`).join("");
    const show = (id) => {
      const a = AREAS[id], t = tasks.find((x) => x.task === a.task);
      const n = tasks.filter((x) => x.area === id).length;
      view.innerHTML = `<video src="${esc(t.video)}" poster="${esc(t.poster)}" muted loop playsinline ${reduce ? "controls" : "autoplay"}></video>
        <div class="cap"><h3>${esc(a.name)}</h3><p>${esc(a.text)}</p><q>${esc(t.easy.instruction)}</q>
        <p class="fine">${esc(human(a.task))}, the scripted oracle's run: head, left wrist and right wrist cameras. ${n} hand-built tasks in this area.</p></div>`;
    };
    tabs.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      $$("button", tabs).forEach((o) => o.setAttribute("aria-selected", String(o === b)));
      show(b.dataset.a);
    });
    onVisible(view, () => show($("[aria-selected=\"true\"]", tabs)?.dataset.a || "P1"), "0px 0px 400px 0px");   // no video until the section is near
    const released = r1.filter((m) => m.included).length;
    const templates = new Set(r1.map((m) => m.task.split(".")[0])).size;
    $("#bench-facts").innerHTML = [
      [tasks.length, "hand-built tasks, each in an easy and a hard tier"],
      [5, "areas, by how perceiving and acting depend on each other"],
      [templates, "templates in the generator so far"],
      [released, "generated instances released, each solved by a scripted oracle first"],
    ].map(([n, s]) => `<div><b>${n}</b><span>${esc(s)}</span></div>`).join("");
  }).catch((err) => { $("#area-view").textContent = `The task data did not load (${err.message}).`; });
}
