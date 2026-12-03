// The episode stage: the simulator's scene, replayed from its pose track (coact_bench/tools/export_scene.py), with
// each arm tinted in the colour of the agent that holds it, the wrist cameras' view, the measurements the agents
// shared and the motions that were refused.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export const AGENT = { perception: 0x5aa9ff, manipulator: 0xf0a43c };
const REFUSED = 0xff5d52;
const STAGE_BG = 0x13171c;
const ARMS = {
  left: ["fl_base_link", "fl_link1", "fl_link2", "fl_link3", "fl_link4", "fl_link5", "fl_link6", "fl_link7", "fl_link8", "left_camera"],
  right: ["fr_base_link", "fr_link1", "fr_link2", "fr_link3", "fr_link4", "fr_link5", "fr_link6", "fr_link7", "fr_link8", "right_camera"],
};

// fetch a binary file, reporting progress when the server gives its length. A server that compresses the file
// (GitHub Pages does) gives the compressed length, while the stream yields the uncompressed bytes: the progress
// is then only an estimate, and the chunks are kept whole until the end.
async function fetchBytes(url, onProgress = () => {}) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const total = +r.headers.get("content-length") || 0;
  if (!r.body || !total) return r.arrayBuffer();
  const reader = r.body.getReader(), chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onProgress(Math.min(0.99, got / total));
  }
  onProgress(1);
  return new Blob(chunks).arrayBuffer();
}

// an episode exported by coact_bench/tools/export_scene.py: scene.json, track.bin (int16) and scene.glb
export async function loadEpisode(base, onProgress = () => {}) {
  const [meta, track, glb] = await Promise.all([
    fetch(`${base}scene.json`).then((r) => { if (!r.ok) throw new Error(`scene.json: ${r.status}`); return r.json(); }),
    fetchBytes(`${base}track.bin`),
    fetchBytes(`${base}scene.glb`, onProgress),
  ]);
  const gltf = await new GLTFLoader().parseAsync(glb, "");
  return { meta, track: new Int16Array(track), gltf };
}

// "cup: (0.186, -0.032, 0.773) ±1 mm size 0.071×0.071×0.126 top 0.837 by perception at 31.9 s"
export function parseFact(text) {
  const m = /^(\S+): \(([-\d.]+), ([-\d.]+), ([-\d.]+)\) ±(\d+) mm size ([\d.]+)×([\d.]+)×([\d.]+)/.exec(text || "");
  if (!m) return null;
  return { name: m[1], p: [+m[2], +m[3], +m[4]], err_mm: +m[5], size: [+m[6], +m[7], +m[8]] };
}

const smooth = (x) => x * x * (3 - 2 * x);

export class Stage {
  constructor(canvas, ep, opts = {}) {
    this.canvas = canvas;
    this.t = 0;

    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.maxDpr ?? 1.5));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(STAGE_BG);
    scene.fog = new THREE.Fog(STAGE_BG, 3.2, 9);
    this.camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.02, 40);

    scene.add(new THREE.HemisphereLight(0xdfe6ee, 0x1a1410, 0.9));
    const key = new THREE.DirectionalLight(0xfff3e4, 2.4);
    key.position.set(1.6, 3.2, 1.4);
    key.castShadow = true;
    key.shadow.mapSize.set(opts.shadow ?? 1024, opts.shadow ?? 1024);
    Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 8 });
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x9db8ff, 0.9);
    rim.position.set(-2.4, 1.6, -2.2);
    scene.add(rim);

    // the floor: a pool of light under the table, falling off into the fog
    const pool = document.createElement("canvas");
    pool.width = pool.height = 512;
    const g = pool.getContext("2d");
    const grad = g.createRadialGradient(256, 256, 10, 256, 256, 256);
    grad.addColorStop(0, "#3a3e44"); grad.addColorStop(0.55, "#1d2127"); grad.addColorStop(1, "#13171c");
    g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
    const floorTex = new THREE.CanvasTexture(pool);
    floorTex.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 96), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // a refused motion: a red line between the two wrists for two seconds
    const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.refuseLine = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: REFUSED, transparent: true, opacity: 0, depthTest: false, fog: false }));
    this.refuseLine.renderOrder = 6;
    scene.add(this.refuseLine);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.5;
    this.controls.maxDistance = 4;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.target.set(0, 0.78, 0.02);
    this.controls.enabled = false;

    this._tmp = { p: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), v: new THREE.Vector3() };
    this.setEpisode(ep, opts);
    this.resize();
  }

  // put another episode on the stage (the lights, floor, camera and controls stay)
  setEpisode(ep, { events = [], owners = [] } = {}) {
    if (this.world) this._clear();
    this.ep = ep;
    this.meta = ep.meta;
    this.track = ep.track;
    this.times = ep.meta.times;
    this.end = this.times[this.times.length - 1];
    this.owners = owners;           // [{t, left, right}] sorted by t
    this.factsOn = this.factsOn ?? true;

    // the simulator's world is z up: one rotation turns it into three's y up
    const world = (this.world = new THREE.Group());
    world.rotation.x = -Math.PI / 2;
    this.scene.add(world);
    this._own = [];                 // what this episode made, to free when the next one comes

    const bodies = ep.meta.bodies.map((b) => {
      const grp = new THREE.Group();
      grp.name = b.name;
      world.add(grp);
      return { ...b, group: grp };
    });
    this.bodies = bodies;
    const nodes = [];
    ep.gltf.scene.clone(true).traverse((o) => { if (o.isMesh) nodes.push(o); });   // a stage of its own
    for (const o of nodes) {
      const id = /^b(\d+)_\d+/.exec(o.userData?.name || o.name);
      if (!id) continue;
      const body = bodies[+id[1]];
      if (!body) continue;
      if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      const col = o.geometry.attributes.color;
      if (col && !o.geometry.userData.linear) {          // baked vertex colours are sRGB
        const c = new THREE.Color(), lin = new Float32Array(col.count * 3);
        for (let i = 0; i < col.count; i++) {
          c.setRGB(col.getX(i), col.getY(i), col.getZ(i), THREE.SRGBColorSpace);
          lin[3 * i] = c.r; lin[3 * i + 1] = c.g; lin[3 * i + 2] = c.b;
        }
        o.geometry.setAttribute("color", new THREE.BufferAttribute(lin, 3));
        o.geometry.userData.linear = true;
      }
      if (o.material.metalness !== undefined) o.material.metalness = Math.min(o.material.metalness, 0.1);
      if (o.material.roughness !== undefined) o.material.roughness = Math.max(o.material.roughness, 0.45);
      o.castShadow = true;
      o.receiveShadow = true;
      o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1);
      body.group.add(o);
    }
    // the wall is the room's, not the task's: it would hide the robot from most angles
    for (const b of bodies) if (b.name === "wall") b.group.visible = false;

    let k = 0;
    for (const b of bodies) {
      if (b.moving) b.slot = k++;
      else this._applyPose(b.group, b.pose);
    }
    this.M = k;
    this.byName = Object.fromEntries(bodies.map((b) => [b.name, b]));

    // the arms' materials, to tint
    this.arms = {};
    this.armMeshes = [];
    for (const [arm, names] of Object.entries(ARMS)) {
      this.arms[arm] = [];
      for (const n of names) {
        const b = this.byName[n];
        if (!b) continue;
        b.group.traverse((o) => {
          if (!o.isMesh) return;
          o.material = o.material.clone();
          o.userData.arm = arm;
          this.armMeshes.push(o);
          this._own.push({ material: o.material });
          this.arms[arm].push({ mat: o.material, base: o.material.color.clone() });
        });
      }
    }

    // where each wrist camera looks: a faint cone along the camera's forward axis (x)
    this.gaze = {};
    for (const [arm, cam] of [["left", "left_camera"], ["right", "right_camera"]]) {
      const b = this.byName[cam];
      if (!b) continue;
      const h = 0.32;
      const geo = new THREE.ConeGeometry(Math.tan(THREE.MathUtils.degToRad(21)) * h, h, 32, 1, true);
      geo.translate(0, -h / 2, 0);
      geo.rotateZ(Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, side: THREE.DoubleSide,
        depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const cone = new THREE.Mesh(geo, mat);
      cone.visible = this.gazeOn !== false;
      this._own.push(cone);
      b.group.add(cone);
      this.gaze[arm] = cone;
    }

    // the measurements the agents shared, as boxes where they were measured
    this.facts = [];
    for (const e of events) {
      if (e.kind !== "fact") continue;
      const f = parseFact(e.text);
      if (!f) continue;
      const box = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(...f.size)),
        new THREE.LineBasicMaterial({ color: AGENT[e.from] || 0xffffff, transparent: true, opacity: 0, fog: false, depthTest: false }));
      box.position.set(...f.p);
      box.renderOrder = 5;
      this._own.push(box);
      world.add(box);
      this.facts.push({ ...f, t: e.t, from: e.from, box });
    }
    // superseded measurements fade: keep only the latest of each name at full strength
    for (const f of this.facts) f.until = Math.min(...this.facts.filter((o) => o.name === f.name && o.t > f.t).map((o) => o.t), Infinity);

    this.refusals = events.filter((e) => e.kind === "conflict").map((e) => e.t);
    this.tint = { left: null, right: null };
    this.setTime(0);
  }

  // free the GPU side of what the last episode made (its gltf may be shared with another stage: only clones go)
  _clear() {
    this.scene.remove(this.world);
    for (const o of this._own) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    }
    this._own = [];
    this.world = null;
  }

  _applyPose(grp, pose) {
    grp.position.set(pose[0], pose[1], pose[2]);
    grp.quaternion.set(pose[4], pose[5], pose[6], pose[3]);
  }

  ownersAt(t) {
    let cur = this.owners[0] || { left: "manipulator", right: "perception" };
    for (const o of this.owners) if (o.t <= t) cur = o;
    return cur;
  }

  setTime(t) {
    t = Math.max(0, Math.min(this.end, t));
    this.t = t;
    const times = this.times;
    let lo = 0, hi = times.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (times[mid] <= t) lo = mid; else hi = mid; }
    const a = hi > lo ? (t - times[lo]) / (times[hi] - times[lo]) : 0;
    const { track, M } = this;
    const PU = this.meta.pos_unit_m, QS = this.meta.quat_scale;
    const { p, q, q2 } = this._tmp;
    for (const b of this.bodies) {
      if (!b.moving) continue;
      let i0 = (lo * M + b.slot) * 7, i1 = (hi * M + b.slot) * 7;
      const gone0 = !track[i0 + 3] && !track[i0 + 4] && !track[i0 + 5] && !track[i0 + 6];
      b.group.visible = !gone0;
      if (gone0) continue;
      if (!track[i1 + 3] && !track[i1 + 4] && !track[i1 + 5] && !track[i1 + 6]) i1 = i0;
      p.set(track[i0] * PU, track[i0 + 1] * PU, track[i0 + 2] * PU);
      p.lerp(this._tmp.v.set(track[i1] * PU, track[i1 + 1] * PU, track[i1 + 2] * PU), a);
      q.set(track[i0 + 4] / QS, track[i0 + 5] / QS, track[i0 + 6] / QS, track[i0 + 3] / QS).normalize();
      q2.set(track[i1 + 4] / QS, track[i1 + 5] / QS, track[i1 + 6] / QS, track[i1 + 3] / QS).normalize();
      q.slerp(q2, a);
      b.group.position.copy(p);
      b.group.quaternion.copy(q);
    }
    // the arms in their holders' colours
    const own = this.ownersAt(t);
    for (const arm of ["left", "right"]) {
      const who = own[arm];
      if (this.tint[arm] === who) continue;
      this.tint[arm] = who;
      const col = new THREE.Color(AGENT[who] ?? 0xffffff);
      for (const { mat, base } of this.arms[arm]) {
        mat.color.copy(base).lerp(col, 0.62);
        if (mat.emissive) { mat.emissive.copy(col); mat.emissiveIntensity = this.lit === arm ? 0.6 : 0.16; }
      }
      if (this.gaze[arm]) this.gaze[arm].material.color.set(col);
    }
    for (const f of this.facts) {
      const age = t - f.t;
      let o = age < 0 ? 0 : Math.min(1, age / 0.6);
      if (t >= f.until) o *= 0.18;
      f.box.material.opacity = 0.95 * o;
      f.box.visible = o > 0 && this.factsOn !== false;
    }
    let flash = 0;
    for (const rt of this.refusals) { const d = t - rt; if (d >= 0 && d < 2.2) flash = Math.max(flash, 1 - d / 2.2); }
    this.refuseLine.material.opacity = flash;
    this.refuseLine.visible = flash > 0;
    this.world.updateMatrixWorld(true);
    if (flash > 0) {
      const a1 = this.anchor("left"), a2 = this.anchor("right");
      this.refuseLine.geometry.setFromPoints([a1, a2]);
    }
  }

  showFacts(on) { this.factsOn = on; this.setTime(this.t); }

  // which arm is under a point of the canvas (normalized device coordinates), or null
  pickArm(x, y) {
    this._ray ||= new THREE.Raycaster();
    this._ray.setFromCamera(new THREE.Vector2(x, y), this.camera);
    const hit = this._ray.intersectObjects(this.armMeshes, false)[0];
    return hit ? hit.object.userData.arm : null;
  }

  // make one arm glow (or none)
  highlight(arm) {
    if (this.lit === arm) return;
    this.lit = arm;
    for (const a of ["left", "right"]) for (const { mat } of this.arms[a] || []) if (mat.emissive) mat.emissiveIntensity = a === arm ? 0.6 : 0.16;
  }

  showGaze(on) { this.gazeOn = on; for (const c of Object.values(this.gaze)) c.visible = on; }

  // where a wrist is, in the scene (three's frame)
  anchor(arm) {
    const b = this.byName[arm === "left" ? "fl_link6" : "fr_link6"];
    return b ? b.group.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
  }

  toScreen(v) {
    const p = v.clone().project(this.camera);
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    return { x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h, behind: p.z > 1 };
  }

  factScreens() {
    return this.facts.filter((f) => f.box.visible && this.t < f.until).map((f) => {
      const v = new THREE.Vector3(f.p[0], f.p[1], f.p[2] + f.size[2] / 2);
      v.applyMatrix4(this.world.matrixWorld);
      return { ...this.toScreen(v), name: f.name, err: f.err_mm, from: f.from };
    });
  }

  // a camera path: keyframes of [t (0..1), eye, target] in three's frame
  setPath(u, keys) {
    let i = 0;
    while (i < keys.length - 2 && keys[i + 1][0] <= u) i++;
    const [u0, e0, t0] = keys[i], [u1, e1, t1] = keys[i + 1];
    const a = smooth(Math.max(0, Math.min(1, (u - u0) / Math.max(1e-6, u1 - u0))));
    const lerp = (x, y) => x.map((v, k) => v + (y[k] - v) * a);
    this.camera.position.set(...lerp(e0, e1));
    this.controls.target.set(...lerp(t0, t1));
    this.camera.lookAt(this.controls.target);
  }

  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? 48 : 32;
    this.camera.updateProjectionMatrix();
  }

  render() {
    if (this.controls.enabled) this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
