// "Take the Perception agent's seat": the which_cup_full episode, simplified, with the reader holding the right
// arm. Until it waits for the cup, the Manipulation agent does what it did in the real episode, at the times it did
// it, and says what it said; after that, its lines are the real ones when the reader shares the right cup. The
// reader's moves take about the time the real ones took. The pictures are the agents' own.
import { $, $$, esc, clamp, reduce } from "./common.js";

const SPEED = 2;                    // simulated seconds per real second
const MOVE = 6;                     // a move of the right arm and a look: about what it took in the episode
const HOME = 4;
const CUPS = {
  left: { at: [23, 53], pic: "media/seen/manipulator_005_look.jpg", car: false, name: "left" },
  middle: { at: [55.5, 52.5], pic: "media/seen/perception_006_look.jpg", car: true, name: "middle" },
  right: { at: [85, 51], pic: "media/seen/perception_005_look.jpg", car: false, name: "right" },
};
const COASTER = [53, 80];
const REST = { left: [8, 92], right: [96, 92] };
// what the Manipulation agent did and said (pair.json of which_cup_full, seed 3), until it waits for the cup
const PARTNER = [
  [10.2, "say", "I will inspect left cup from above with left wrist; please inspect middle and right cup and coaster. Identify car inside."],
  [11.8, "move", "left"],
  [22.7, "fact", "Measured coaster: 9.1 × 9.0 × 3.2 cm, within 8 mm. Shared."],
  [23.4, "say", "Left cup looks empty from above. Measuring it and coaster now."],
  [37.2, "say", "Left cup visibly empty. Coaster close-view measurement shared. I can take right arm if full cup is right-side."],
  [50.8, "move", "rest"],
  [55.4, "wait", ""],
];
const REAL = { pair: 112.7 };                  // the recorded CoAct episode

export function initPlay() {
  const root = $("#play-game");
  if (!root) return;
  const clockEl = $(".clock b", root), startB = $("#play-start"), board = $("#play-board"), head = $("#play-head");
  const wrist = $("#play-wrist"), wImg = $("img", wrist), wTag = $(".tag", wrist), partnerEl = $("#play-partner");
  const homeB = $("#play-home"), shareBs = $$("[data-share]", root), result = $("#play-result");
  const ret = { p: $(".ret.p", head), m: $(".ret.m", head) }, refuse = $(".refuse", head);

  let st;
  const reset = () => {
    st = { t: 0, running: false, last: 0, i: 0, me: { at: REST.right, from: REST.right, to: REST.right, t0: 0, t1: 0, then: null, over: null },
      m: { at: REST.left, from: REST.left, to: REST.left, t0: 0, t1: 0, over: null }, looked: new Set(), shared: null,
      waiting: false, phase: "start", grasp: null, done: false, blocked: false };
    board.innerHTML = `<p class="empty">The board is empty. Press Start: both agents begin at once.</p>`;
    partnerEl.innerHTML = code("# reading the task and the first pictures");
    wrist.classList.add("shut"); wImg.hidden = true; wTag.textContent = "Your wrist camera (right arm)";
    result.hidden = true; refuse.style.opacity = 0;
    for (const b of shareBs) b.disabled = true;
    homeB.disabled = true;
    $$(".cup", head).forEach((b) => { b.disabled = true; b.classList.remove("seen", "empty", "car"); });
    clockEl.textContent = "0.0 s";
    place();
  };
  const code = (line, cls = "") => `<code class="${cls}">${esc(line)}</code>`;
  const post = (who, kind, text) => {
    board.querySelector(".empty")?.remove();
    const el = document.createElement("div");
    el.className = `msg ${who} k-${kind}`;
    el.innerHTML = `<time>${st.t.toFixed(1)} s</time><b>${who === "m" ? "Manipulation agent" : who === "p" ? "You" : kind === "no" ? "Motion check" : "Episode"}</b><span>${esc(text)}</span>`;
    board.appendChild(el);
    board.scrollTo({ top: board.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  };
  const lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const go = (arm, to, dur, then) => {
    const a = st[arm];
    Object.assign(a, { from: a.at, to, t0: st.t, t1: st.t + dur, then });
  };
  const place = () => {
    for (const k of ["p", "m"]) {
      const a = st[k === "p" ? "me" : "m"];
      ret[k].style.left = `${a.at[0]}%`; ret[k].style.top = `${a.at[1]}%`;
    }
  };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const refuseFlash = (a, b) => {
    const r = head.getBoundingClientRect();
    const x1 = a[0] * r.width / 100, y1 = a[1] * r.height / 100, x2 = b[0] * r.width / 100, y2 = b[1] * r.height / 100;
    Object.assign(refuse.style, { left: `${x1}px`, top: `${y1}px`, width: `${Math.hypot(x2 - x1, y2 - y1)}px`,
      transform: `rotate(${Math.atan2(y2 - y1, x2 - x1)}rad)`, opacity: 1 });
    setTimeout(() => { refuse.style.opacity = 0; }, 1800);
  };

  // the reader's moves
  for (const b of $$(".cup", head)) b.addEventListener("click", () => {
    if (!st.running || st.me.t1 > st.t) return;
    const cup = CUPS[b.dataset.cup];
    if (st.m.over === cup.name || dist(st.m.at, cup.at) < 14) {     // the other arm is there: the check refuses it
      post("x", "no", `Your motion of the right arm toward the ${cup.name} cup was refused: the right arm would come 9 cm from the left arm (at least 12 cm is needed). The left arm is the Manipulation agent's.`);
      refuseFlash(st.m.at, cup.at);
      return;
    }
    partnerEl.dataset.note = "";
    st.me.over = null;
    wrist.classList.add("shut");
    post("p", "act", `robot.goto("right", over="${cup.name} cup"); robot.look("right_wrist")`);
    go("me", [cup.at[0] + 3, cup.at[1] - 12], MOVE, () => {
      st.me.over = cup.name;
      st.looked.add(cup.name);
      wImg.src = cup.pic; wImg.hidden = false;
      wImg.alt = cup.car ? "Looking down into the middle cup: a dark toy car lies at its bottom" : `Looking down into the ${cup.name} cup: it is empty`;
      wTag.textContent = `Right wrist, over the ${cup.name} cup, at ${st.t.toFixed(0)} s`;
      requestAnimationFrame(() => wrist.classList.remove("shut"));
      b.classList.add("seen", cup.car ? "car" : "empty"); b.querySelector("span").textContent = cup.car ? "The car" : "Empty";
      homeB.disabled = false;
    });
  });
  homeB.addEventListener("click", () => {
    if (!st.running || st.me.t1 > st.t) return;
    st.me.over = null;
    homeB.disabled = true;
    post("p", "act", `robot.home("right")`);
    go("me", REST.right, HOME, () => { if (st.blocked) { st.blocked = false; startGrasp(); } });
  });
  for (const b of shareBs) b.addEventListener("click", () => {
    if (!st.running || st.shared) return;
    const cup = CUPS[b.dataset.share];
    st.shared = { cup, t: st.t, informed: st.looked.has(cup.name) && cup.car };
    post("p", "fact", `share("full_cup", ${cup.name} cup)  ${st.looked.has(cup.name) ? "" : "(you did not look inside it)"}`.trim());
    for (const o of shareBs) o.disabled = true;
    if (st.waiting) setTimeout(() => tryGrasp(), 0);
  });

  const tryGrasp = () => {
    if (st.grasp || !st.shared) return;
    st.waiting = false;
    partnerEl.innerHTML = code(`full_cup = wait_shared("full_cup")`, "done") + code(`# → the ${st.shared.cup.name} cup, from the Perception agent`, "note");
    // the left arm heads for the cup; is the right arm in its way?
    if (st.me.over === st.shared.cup.name || st.me.t1 > st.t) {
      st.blocked = true;
      post("x", "no", `The Manipulation agent's motion of the left arm toward the ${st.shared.cup.name} cup was refused: the left arm would come 9 cm from the right arm (at least 12 cm is needed). The right arm is yours.`);
      refuseFlash(st.m.at, st.shared.cup.at);
      post("m", "say", st.shared.cup.car ? "Middle confirmed thanks. Collision occurred as both moved; please home right now while I hold. I will then grasp middle cup keeping upright."
        : "Please home the right arm; I will hold until it is clear.");
      partnerEl.innerHTML += code(`wait_inbox(timeout=30)   # until the right arm is out of the way`, "wait");
      return;
    }
    startGrasp();
  };
  const startGrasp = () => {
    const cup = st.shared.cup;
    st.grasp = { t0: st.t };
    post("m", "say", cup.car ? "Grasping middle full cup at (0.006,-0.038,0.810) from above across exterior, lifting upright and placing centered coaster (-0.013,-0.150). Please watch."
      : `Grasping the ${cup.name} cup and placing it on the coaster.`);
    partnerEl.innerHTML = code(`robot.grasp("left", full_cup)`) + code(`robot.place("left", on=coaster, upright=True)`);
    st.m.over = cup.name;
    go("m", cup.at, 10, () => {
      $(`.cup[data-cup="${cup.name}"]`, head).classList.add("carried");
      go("m", COASTER, 26, () => go("m", [COASTER[0] - 2, COASTER[1] - 3], 4, () => finish()));
    });
  };
  const finish = () => {
    st.done = true; st.running = false;
    const ok = st.shared.cup.car;
    post("x", ok ? "win" : "no", ok ? "The cup is on the coaster, upright, the car inside: the task is done." : `The ${st.shared.cup.name} cup is on the coaster, and it is empty: the task is not done.`);
    const you = st.t;
    const max = Math.max(you, REAL.pair) * 1.05;
    const bar = (label, v, cls) => `<div class="row ${cls}"><span>${label}</span><i style="width:${(100 * v / max).toFixed(1)}%"></i><b>${v.toFixed(1)} s</b></div>`;
    result.innerHTML = `<h3>${ok ? (st.shared.informed ? "Done, and informed." : "Done, but by a guess.") : "Not done: that cup is empty."}</h3>
      <p>${ok ? (st.shared.informed ? "You saw the car before you shared the cup, so the benchmark counts this success." :
        "No picture you asked for showed the car. The benchmark reports a success like this apart from informed ones.") :
        "The Manipulation agent trusted what you shared. It only ever acts on the board."}</p>
      ${ok ? `<div class="bars">${bar("You and the Manipulation agent", you, "you")}${bar("CoAct, the recorded episode", REAL.pair, "pair")}</div>
      <p class="fine">Your run is a sketch: the Manipulation agent's part is the real episode's, and your moves take the real ones' time. The other is the full episode.</p>` : ""}
      <button class="btn" id="play-again">Play again</button>`;
    result.hidden = false;
    $("#play-again").addEventListener("click", () => { reset(); start(); });
  };

  const tick = (now) => {
    if (!st.running) return;
    const dt = Math.min(0.1, (now - st.last) / 1000) * SPEED;
    st.last = now;
    st.t += dt;
    clockEl.textContent = `${st.t.toFixed(1)} s`;
    for (const k of ["me", "m"]) {
      const a = st[k];
      if (a.t1 > a.t0) {
        const u = clamp((st.t - a.t0) / (a.t1 - a.t0));
        a.at = lerp(a.from, a.to, u * u * (3 - 2 * u));
        if (u >= 1) { a.t0 = a.t1 = 0; a.at = a.to; const f = a.then; a.then = null; if (f) f(); }
      }
    }
    while (st.i < PARTNER.length && PARTNER[st.i][0] <= st.t) {
      const [, kind, what] = PARTNER[st.i++];
      if (kind === "say") { post("m", "say", what); }
      if (kind === "fact") post("m", "fact", what);
      if (kind === "move" && what === "left") {
        st.m.over = "left";
        partnerEl.innerHTML = code(`robot.goto("left", over=left_cup); robot.look("left_wrist")`);
        go("m", [CUPS.left.at[0] - 3, CUPS.left.at[1] - 12], 4.6);
      }
      if (kind === "move" && what === "rest") { st.m.over = null; partnerEl.innerHTML = code(`robot.home("left")`); go("m", REST.left, 4.6); }
      if (kind === "wait") {
        st.waiting = true;
        partnerEl.innerHTML = code(`full_cup = wait_shared("full_cup")`, "wait") + code("# waiting for the Perception agent", "note");
        if (st.shared) tryGrasp();
      }
    }
    if (st.t > 300 && !st.done) {
      st.running = false;
      result.innerHTML = `<h3>Out of time.</h3><p>The episode's clock ran out while the Manipulation agent was waiting for the cup.</p><button class="btn" id="play-again">Play again</button>`;
      result.hidden = false;
      $("#play-again").addEventListener("click", () => { reset(); start(); });
    }
    place();
    requestAnimationFrame(tick);
  };
  const start = () => {
    st.running = true; st.last = performance.now();
    startB.textContent = "Restart";
    $$(".cup", head).forEach((b) => { b.disabled = false; });
    for (const b of shareBs) b.disabled = false;
    partnerEl.innerHTML = code("# reading the task and the first pictures", "wait");
    board.innerHTML = `<p class="empty">Both agents are reading the task. Nothing is on the board yet.</p>`;
    requestAnimationFrame(tick);
  };
  startB.addEventListener("click", () => { reset(); start(); });
  reset();
}
