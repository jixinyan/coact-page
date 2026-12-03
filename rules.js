// The method's rules, each as something to try: a measurement reaching the other agent, arms changing hands, and
// the motion check. Lines and numbers follow the real ones (the board's message formats, the 12 cm limit, the
// which_cup_full table).
import { $, $$, esc, clamp, reduce, cellHTML } from "./common.js";
import { FEATURED, loadData } from "./episodes.js";

// -- what one measures, both know -------------------------------------------------------------------------------
function shareToy() {
  const root = $("#toy-share");
  if (!root) return;
  const go = $("button", root), m = $(".agent.m pre", root), p = $(".agent.p pre", root), lane = $(".lane", root);
  const FACT = "cup: (0.186, -0.032, 0.773) ±1 mm size 0.071×0.071×0.126 top 0.837 by perception at 31.9 s";
  const idle = () => {
    p.innerHTML = `robot.goto("right", over=cup)\n<span class="hot">robot.measure(("right_wrist", (318, 242)))</span>`;
    m.innerHTML = `<span class="k">wait_shared</span>("cup", timeout=60)\n<span class="pulse"># waiting…</span>`;
    lane.innerHTML = "";
    go.disabled = false;
  };
  go.addEventListener("click", () => {
    go.disabled = true;
    const chip = document.createElement("div");
    chip.className = "chip p";
    chip.textContent = FACT;
    lane.appendChild(chip);
    requestAnimationFrame(() => chip.classList.add("there"));
    setTimeout(() => {
      m.innerHTML = `<span class="k">wait_shared</span>("cup", timeout=60)\n<span class="got">→ ${esc(FACT)}</span>\nrobot.grasp("left", cup)`;
    }, reduce ? 0 : 900);
    setTimeout(idle, 6000);
  });
  idle();
}

// -- arms change hands -----------------------------------------------------------------------------------------------
function armsToy() {
  const root = $("#toy-arms");
  if (!root) return;
  const cols = { perception: $(".col.p .slots", root), manipulator: $(".col.m .slots", root) };
  const log = $(".log", root);
  const NAME = { perception: "perception", manipulator: "manipulator" };
  const other = (w) => (w === "perception" ? "manipulator" : "perception");
  const state = { left: { who: "manipulator", busy: true }, right: { who: "perception", busy: true } };
  const say = (html, cls = "") => {
    const el = document.createElement("div");
    el.className = `line ${cls}`;
    el.innerHTML = html;
    log.prepend(el);
    while (log.children.length > 5) log.lastElementChild.remove();
  };
  const draw = () => {
    for (const w of Object.keys(cols)) cols[w].innerHTML = "";
    for (const [arm, s] of Object.entries(state)) {
      const b = document.createElement("button");
      b.className = `arm ${s.who === "perception" ? "p" : "m"}${s.busy ? " busy" : ""}`;
      b.draggable = true;
      b.dataset.arm = arm;
      b.innerHTML = `<b>${arm === "left" ? "Left" : "Right"} arm</b><small>${s.busy ? "working" : "idle, empty"}</small>`;
      b.title = "Drag to the other agent to give it; click to switch working and idle";
      cols[s.who].appendChild(b);
    }
  };
  const give = (arm) => {
    const s = state[arm], from = s.who, to = other(from);
    s.who = to; s.busy = false;
    say(`<code>give("${arm}", "${NAME[to]}")</code> <span>${NAME[from]} gave you the ${arm} arm</span>`, from === "perception" ? "p" : "m");
    draw();
  };
  root.addEventListener("click", (e) => {
    const b = e.target.closest(".arm");
    if (b) { const s = state[b.dataset.arm]; s.busy = !s.busy; draw(); return; }
    const c = e.target.closest("[data-claim]");
    if (!c) return;
    const who = c.dataset.claim, arm = Object.keys(state).find((a) => state[a].who !== who);
    if (!arm) { say(`<span>${NAME[who]} holds both arms already</span>`); return; }
    const s = state[arm];
    if (!s.busy) {
      say(`<code>claim("${arm}")</code> <span>the ${arm} arm was idle and empty for 20 s: ${NAME[who]} takes it without asking</span>`, who === "perception" ? "p" : "m");
      s.who = who; s.busy = true; draw();
    } else {
      say(`<code>claim("${arm}")</code> <span>${NAME[who]} asks for the ${arm} arm; ${NAME[s.who]} is working with it and decides when to give it</span>`, who === "perception" ? "p" : "m");
    }
  });
  root.addEventListener("dragstart", (e) => { const b = e.target.closest(".arm"); if (b) e.dataTransfer.setData("text/plain", b.dataset.arm); });
  for (const [w, el] of Object.entries(cols)) {
    const col = el.closest(".col");
    col.addEventListener("dragover", (e) => { e.preventDefault(); col.classList.add("over"); });
    col.addEventListener("dragleave", () => col.classList.remove("over"));
    col.addEventListener("drop", (e) => {
      e.preventDefault(); col.classList.remove("over");
      const arm = e.dataTransfer.getData("text/plain");
      if (arm && state[arm] && state[arm].who !== w) give(arm);
    });
  }
  // keyboard and touch: a give button per column
  for (const b of $$("[data-give]", root)) b.addEventListener("click", () => {
    const from = b.dataset.give, arm = Object.keys(state).find((a) => state[a].who === from);
    if (arm) give(arm); else say(`<span>${NAME[from]} holds no arm</span>`);
  });
  draw();
  say(`<span>At the start the Manipulation agent holds the left arm and the Perception agent the right.</span>`);
}

// -- no arm moves into the other ----------------------------------------------------------------------------------------
function guardToy() {
  const root = $("#toy-guard");
  if (!root) return;
  const svg = $("svg", root), read = $(".read", root);
  // the table seen from above, in metres (x to the right, y away from the robot), which_cup_full seed 3
  const X0 = -0.45, X1 = 0.45, Y0 = -0.32, Y1 = 0.12, W = 900, H = 440;
  const sx = (x) => (x - X0) / (X1 - X0) * W, sy = (y) => (Y1 - y) / (Y1 - Y0) * H, px = 1 / ((X1 - X0) / W);
  const LIMIT = 0.12;
  const cups = [[-0.186, -0.03], [0.006, -0.038], [0.186, -0.032]];
  const wrist = { left: [-0.301, -0.171], right: [0.305, -0.17] };
  let s = `<rect class="table" x="${sx(-0.42)}" y="${sy(0.1)}" width="${sx(0.42) - sx(-0.42)}" height="${sy(-0.3) - sy(0.1)}" rx="10"/>`;
  s += `<circle class="coaster" cx="${sx(-0.013)}" cy="${sy(-0.15)}" r="${0.05 * px}"/>`;
  s += cups.map(([x, y]) => `<circle class="cupc" cx="${sx(x)}" cy="${sy(y)}" r="${0.036 * px}"/>`).join("");
  s += `<line class="refuseseg" x1="0" y1="0" x2="0" y2="0" visibility="hidden"/><line class="ghostpath" x1="0" y1="0" x2="0" y2="0" visibility="hidden"/>`;
  for (const arm of ["left", "right"]) {
    s += `<g class="hand ${arm === "left" ? "m" : "p"}" data-arm="${arm}" tabindex="0" role="slider" aria-label="${arm} wrist">
      <circle class="halo" r="${(LIMIT / 2) * px}"/><circle class="dot" r="9"/><text y="-${(LIMIT / 2) * px + 8}" text-anchor="middle">${arm === "left" ? "Left wrist, Manipulation agent" : "Right wrist, Perception agent"}</text></g>`;
  }
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = s;
  const hands = Object.fromEntries($$(".hand", svg).map((g) => [g.dataset.arm, g]));
  const seg = $(".refuseseg", svg), ghost = $(".ghostpath", svg);
  const put = () => { for (const [arm, g] of Object.entries(hands)) g.setAttribute("transform", `translate(${sx(wrist[arm][0])} ${sy(wrist[arm][1])})`); };
  put();
  const fromEvent = (e) => {
    const r = svg.getBoundingClientRect();
    return [X0 + (e.clientX - r.left) / r.width * (X1 - X0), Y1 - (e.clientY - r.top) / r.height * (Y1 - Y0)];
  };
  // the straight motion from a to b, against the other wrist at o: the closest it comes, and where
  const closest = (a, b, o) => {
    const d = [b[0] - a[0], b[1] - a[1]], L2 = d[0] ** 2 + d[1] ** 2 || 1e-9;
    let best = { dist: Infinity, u: 0 };
    for (let k = 0; k <= 50; k++) {
      const u = k / 50, p = [a[0] + d[0] * u, a[1] + d[1] * u], dist = Math.hypot(p[0] - o[0], p[1] - o[1]);
      if (dist < best.dist) best = { dist, u, p };
    }
    void L2;
    return best;
  };
  let drag = null;
  const msg = (arm, to, c) => {
    const who = arm === "left" ? "manipulator" : "perception", oth = arm === "left" ? "right" : "left";
    return `${who}'s motion of the ${arm} arm toward [${to[0].toFixed(2)}, ${to[1].toFixed(2)}] was refused: the ${arm} arm would come ${Math.round(c.dist * 100)} cm from the ${oth} arm (${Math.round(c.u * 100)}% of the way; at least 12 cm is needed)`;
  };
  svg.addEventListener("pointerdown", (e) => {
    const g = e.target.closest(".hand");
    if (!g) return;
    drag = { arm: g.dataset.arm, to: wrist[g.dataset.arm] };
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const to = fromEvent(e);
    to[0] = clamp(to[0], -0.42, 0.42); to[1] = clamp(to[1], -0.3, 0.1);
    drag.to = to;
    const a = wrist[drag.arm], o = wrist[drag.arm === "left" ? "right" : "left"], c = closest(a, to, o);
    ghost.setAttribute("x1", sx(a[0])); ghost.setAttribute("y1", sy(a[1])); ghost.setAttribute("x2", sx(to[0])); ghost.setAttribute("y2", sy(to[1]));
    ghost.setAttribute("visibility", "visible");
    ghost.classList.toggle("bad", c.dist < LIMIT);
    read.textContent = c.dist < LIMIT ? `This motion would bring the wrists ${Math.round(c.dist * 100)} cm apart. Let go to send it.` : `Closest the wrists would come: ${Math.round(c.dist * 100)} cm. Let go to send it.`;
  });
  svg.addEventListener("pointerup", () => {
    if (!drag) return;
    const { arm, to } = drag;
    drag = null;
    ghost.setAttribute("visibility", "hidden");
    const a = wrist[arm], o = wrist[arm === "left" ? "right" : "left"], c = closest(a, to, o);
    if (c.dist < LIMIT) {
      seg.setAttribute("x1", sx(c.p[0])); seg.setAttribute("y1", sy(c.p[1])); seg.setAttribute("x2", sx(o[0])); seg.setAttribute("y2", sy(o[1]));
      seg.setAttribute("visibility", "visible");
      hands[arm].classList.add("refused");
      read.innerHTML = `<b>Refused before it started.</b> Both agents read: “${esc(msg(arm, to, c))}”`;
      setTimeout(() => { seg.setAttribute("visibility", "hidden"); hands[arm].classList.remove("refused"); }, 1800);
    } else {
      const from = [...a], t0 = performance.now();
      const step = (now) => {
        const u = clamp((now - t0) / 600), k = u * u * (3 - 2 * u);
        wrist[arm] = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
        put();
        if (u < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      read.textContent = `Allowed: the wrists stay ${Math.round(c.dist * 100)} cm apart or more.`;
    }
  });
}

export function initRules() {
  shareToy();
  armsToy();
  guardToy();
  loadData(FEATURED).then((ep) => {
    $("#cell-m").innerHTML = cellHTML(ep.cells.manipulator[5]);
    $("#cell-p").innerHTML = cellHTML(ep.cells.perception[2]);
  });
}
