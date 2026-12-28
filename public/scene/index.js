// The view through the detective's eyes: walking, looking around, and picking people and things.
import { SCENES, clues } from './scenes.js';
import { THREE, clamp, coachLight, ease, isPhone, mix, readyWith, smooth, v } from './kit.js';
import { World, TIMES } from './world.js';
import { Coach, FLOOR, PLACES, TUBES, bayX, placeAt, seatOf } from './coach.js';
import { Person } from './people.js';
import { EffectComposer } from '/vendor/addons/postprocessing/EffectComposer.js';
import { N8AOPass } from '/vendor/n8ao.js';
import { OutputPass } from '/vendor/addons/postprocessing/OutputPass.js';
export { PLACES, placeAt };

const EYES = 1.56; const SPEED = 1.75;
const inside = (x, z) => FLOOR.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
const wrap = (r) => Math.atan2(Math.sin(r), Math.cos(r));
// Where to stand in each part of the coach, and which way to face, so that everything there is in front of you.
const STOPS = {
  back: { x: -8.35, z: 0.8, at: v(-8.4, 0.75, -1) }, wash: { x: -6.6, z: 0.36, at: v(-6.5, 0.8, 1.5) }, pantry: { x: 4.6, z: 0.6, at: v(4.65, 0.85, -0.8) }, front: { x: 6.1, z: 1.0, at: v(6.95, 1.05, -0.95) },
  ...Object.fromEntries([1, 2, 3, 4].map((n) => [`bay${n}`, { x: bayX(n), z: 0.88, at: v(bayX(n), 0.92, -0.9) }])),
};

export class Stage {
  constructor(canvas, on) {
    this.on = on; // { near(id|null), marks(list), place(id), pick(id), move(x,z,r), moved() }
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: isPhone, powerPreference: 'high-performance' });
    this.ratio = Math.min(devicePixelRatio, isPhone ? 1.4 : 1.5); r.setPixelRatio(this.ratio);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.92;
    r.debug.checkShaderErrors = false; // asking for errors makes the page wait for the graphics chip
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    const s = this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.05, 900);
    this.me = { x: 6.7, z: 0.6, r: Math.PI / 2, pitch: -0.04 }; this.good = { ...this.me }; this.t = 0; this.keys = new Set(); this.stick = { x: 0, y: 0 };
    this.world = new World(s); this.coach = new Coach(s);
    this.people = new Map(); this.watch = v(0, 0, 0);
    this.sky = new THREE.HemisphereLight('#cfe0ff', '#4a4038', 0.2); this.moon = new THREE.DirectionalLight('#8fa8ff', 0.3); this.moon.position.set(2, 5, -7);
    s.add(this.sky, this.moon);
    // A few real lights follow the detective from one tube light to the next.
    this.lamps = Array.from({ length: isPhone ? 2 : 5 }, () => { const l = new THREE.PointLight('#fff0d8', 0, 6.5, 1.7); s.add(l); return l; });
    const key = this.key = new THREE.SpotLight('#fff0d8', 0, 7, 1.15, 0.7, 1.5); key.castShadow = true; key.shadow.mapSize.setScalar(isPhone ? 512 : 1024); key.shadow.bias = -0.0012; key.shadow.normalBias = 0.02; key.shadow.radius = 5; key.shadow.camera.near = 0.15; key.shadow.camera.far = 7;
    s.add(key, key.target);
    // Every light makes every pixel slower, so on a phone the lamp overhead becomes the torch when the lights go out.
    if (!isPhone) { this.torch = new THREE.SpotLight('#ffe9c4', 0, 12, 0.42, 0.6, 1.2); s.add(this.torch, this.torch.target); }
    this.on1 = 1; this.phase = 'lobby'; this.time('lobby');
    if (!isPhone) {
      this.composer = new EffectComposer(r); this.ao = new N8AOPass(s, this.camera, innerWidth, innerHeight);
      Object.assign(this.ao.configuration, { aoRadius: 0.45, distanceFalloff: 0.6, intensity: 2.6, halfRes: true, gammaCorrection: false }); this.ao.setQualityMode('Medium');
      this.composer.addPass(this.ao); this.composer.addPass(new OutputPass());
    }
    // Shows where a tap on the floor will take you.
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.17, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f0b43c', transparent: true, depthWrite: false })); this.ring.visible = false; s.add(this.ring);
    this.input(canvas); this.resize(); addEventListener('resize', () => this.resize());
    this.timer = new THREE.Timer(); this.frames = 0; this.slow = 0;
    readyWith((o) => this.warm(o));
    this.ready = Promise.all([this.reflections(), this.coach.ready]);
    r.setAnimationLoop(() => this.frame());
  }

  // Lets steel and leather reflect the real coach.
  async reflections() {
    const light = await coachLight(); const p = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = p.fromEquirectangular(light).texture; p.dispose(); light.dispose();
  }

  // Gets the shaders and pictures of something ready before it is shown.
  async warm(object, scene = this.scene, camera = this.camera) {
    const r = this.renderer; const pictures = new Set();
    object.traverse((o) => { for (const m of o.isMesh ? [o.material].flat() : []) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) if (m[k]?.image && !r.properties.get(m[k]).__webglTexture) pictures.add(m[k]); });
    try {
      r.setRenderTarget(this.composer && scene === this.scene ? this.composer.readBuffer : null); const made = r.compileAsync(object, camera, scene); r.setRenderTarget(null);
      await Promise.race([made, new Promise((done) => { setTimeout(done, 4000); })]);
      for (const t of pictures) { r.initTexture(t); await new Promise((done) => { setTimeout(done, 0); }); }
    } catch (err) { console.warn('not ready', err); }
  }

  resize() {
    const w = innerWidth; const h = innerHeight; const c = this.camera;
    c.aspect = w / h;
    // Portrait phones need a taller view to keep the same width.
    c.fov = this.fov = w > h ? 62 : clamp(2 * Math.atan(Math.tan(0.42) / c.aspect) * 180 / Math.PI, 62, 84);
    c.updateProjectionMatrix(); this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(this.ratio); this.composer?.setSize(w, h);
  }

  // ---- input ----

  input(canvas) {
    const codes = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', ArrowRight: 'tr' };
    const typing = (ev) => /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName);
    addEventListener('keydown', (ev) => { const k = codes[ev.code]; if (!k || typing(ev) || ev.ctrlKey || ev.metaKey) return; this.keys.add(k); this.route = null; ev.preventDefault(); });
    addEventListener('keyup', (ev) => this.keys.delete(codes[ev.code])); addEventListener('blur', () => this.keys.clear());
    let drag = null;
    canvas.addEventListener('pointerdown', (ev) => { drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, moved: 0, at: performance.now() }; canvas.setPointerCapture(ev.pointerId); });
    canvas.addEventListener('pointermove', (ev) => {
      if (drag?.id !== ev.pointerId) { if (!drag && !isPhone) canvas.style.cursor = this.pickAt(ev.clientX, ev.clientY) ? 'pointer' : 'grab'; return; }
      const dx = ev.clientX - drag.x; const dy = ev.clientY - drag.y; drag.x = ev.clientX; drag.y = ev.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      if (this.focus) return;
      const k = isPhone ? 0.0062 : 0.0042;
      this.me.r = wrap(this.me.r + dx * k); this.me.pitch = clamp(this.me.pitch + dy * k * 0.8, -1.1, 0.9);
      if (drag.moved > 8) this.route = null;
    });
    const up = (ev) => {
      if (drag?.id !== ev.pointerId) return;
      const tap = drag.moved < 9 && performance.now() - drag.at < 450; drag = null;
      if (!tap || this.still) return;
      const hit = this.pickAt(ev.clientX, ev.clientY);
      if (hit) this.goTo(hit, true); else if (!this.focus) this.tapFloor(ev.clientX, ev.clientY);
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', () => { drag = null; });
  }

  ray(x, y) { const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.camera); return ray; }

  // Everybody and everything has a generous invisible target, so that it is easy to tap on a phone.
  // `top` is where its label floats.
  targets() {
    const ready = `${this.coach.dressed}|${Object.values(this.coach.things).flat().length}`;
    if (this.spotted?.key !== ready) {
      const list = [];
      for (const [id, group] of Object.entries(this.coach.things)) for (const [i, o] of group.entries()) { const box = new THREE.Box3().setFromObject(o); const c = box.getCenter(v(0, 0, 0)); list.push({ id, c, r: Math.max(0.17, box.getSize(v(0, 0, 0)).length() * 0.45), top: i ? null : v(c.x, box.max.y + 0.13, c.z) }); }
      this.spotted = { key: ready, list };
    }
    const list = [...this.spotted.list];
    for (const p of this.people.values()) if (p.loaded && !p.player && p.root.visible && p.id !== 'victim') {
      const chest = p.pose === 'dead' && this.chest(); const head = p.headAt(v(0, 0, 0));
      list.push(chest ? { id: p.id, c: chest, r: 0.62, top: v(chest.x, chest.y + 0.36, chest.z) } : { id: p.id, c: v(head.x, head.y - 0.32, head.z), r: 0.42, top: v(head.x, head.y + 0.25, head.z) });
    }
    return list;
  }

  // Where to draw the floating labels: { id, x, y, far, here, side }. `side` is set for things that are here but out of view.
  marks() {
    if (this.idling || this.focus || this.still || !['hunt', 'lobby'].includes(this.phase)) return [];
    const { me } = this; const place = placeAt(me.x); const out = [];
    for (const t of this.targets()) {
      if (!t.top) continue;
      const far = Math.hypot(t.top.x - me.x, t.top.z - me.z); const here = placeAt(t.c.x) === place;
      const p = t.top.clone().project(this.camera); const seen = p.z < 1 && Math.abs(p.x) < 0.97 && Math.abs(p.y) < 0.97;
      const turn = wrap(Math.atan2(t.top.x - me.x, t.top.z - me.z) - me.r);
      out.push({ id: t.id, far, here, x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, side: seen ? 0 : turn > 0 ? -1 : 1 });
    }
    return out.sort((a, b) => a.far - b.far);
  }

  pickAt(x, y) {
    if (!['hunt', 'lobby'].includes(this.phase)) return null;
    const { ray } = this.ray(x, y); let best = null;
    for (const t of this.targets()) {
      const d = ray.distanceSqToPoint(t.c); const far = t.c.distanceTo(ray.origin);
      if (d < t.r * t.r && far < 7 && t.c.clone().sub(ray.origin).dot(ray.direction) > 0 && (!best || far < best.far)) best = { id: t.id, far };
    }
    return best?.id ?? null;
  }

  tapFloor(x, y) {
    const { ray } = this.ray(x, y); if (ray.direction.y > -0.05) return;
    const p = ray.origin.clone().addScaledVector(ray.direction, -ray.origin.y / ray.direction.y);
    this.walkTo(clamp(p.x, -8.9, 7.5), p.z); const [rx, rz] = this.route.at(-1); this.ring.position.set(rx, 0.02, rz); this.ringed = 1;
  }

  // ---- walking by itself ----

  // The middle of the body, wherever it lies. The feet are at its origin.
  chest() { const { position: p, rotation: r } = this.people.get('body').root; return v(p.x - Math.sin(r.y) * 0.95, p.y + 0.06, p.z - Math.cos(r.y) * 0.95); }

  viewOf(id) {
    const clue = this.clues?.[id]; if (clue) return { x: clue.view[0], z: clue.view[1], at: clue.look ? v(...clue.look) : this.chest() };
    const p = this.people.get(id); if (!p) { const s = PLACES.find((x) => x.id === id); return s && { x: s.x, z: s.z }; }
    const { x, z } = p.root.position; const at = p.headAt(v(0, 0, 0));
    if (p.pose === 'sit') { const side = Math.sign(Math.sin(p.root.rotation.y)); return { x: x + side * 1.08, z: z + 0.42, at, person: p }; }
    return { x: x + Math.sin(p.root.rotation.y) * 1.05, z: z + Math.cos(p.root.rotation.y) * 1.05, at, person: p };
  }

  // Walks to a part of the coach and turns to what is there.
  // A phone held upright shows too little to see a whole compartment, so it faces `first`, what matters most there.
  visit(id, first) { const s = this.playing && this.story?.at === id && this.story.stop ? { ...this.story.stop, at: this.story.stop.look ? v(...this.story.stop.look) : this.chest() } : STOPS[id]; const at = innerWidth < innerHeight && first && this.viewOf(first)?.at; this.leaveFocus(); this.walkTo(s.x, s.z, { at: at || s.at }); }
  turnBack() { if (this.still || this.focus) return; this.route = null; this.aim = { r: wrap(this.me.r + Math.PI), pitch: -0.06 }; }

  goTo(id, use) { const view = this.viewOf(id); if (!view) return; this.leaveFocus(); this.walkTo(view.x, view.z, { id, use, at: view.at }); }

  walkTo(x, z, end = {}) {
    const [cx, cz] = this.nearest(x, z);
    // Step into the aisle, along it, and out again.
    const route = []; const { me } = this;
    if (Math.abs(cx - me.x) > 0.5) { if (me.z < 0.32 || me.z > 0.9) route.push([me.x, 0.55]); route.push([cx, clamp(cz, 0.45, 0.75)]); }
    route.push([cx, cz]); this.route = route; this.end = end; this.ringed = 0; this.on.moved?.();
  }

  nearest(x, z) {
    if (inside(x, z)) return [x, z];
    let best = null; for (const [x0, x1, z0, z1] of FLOOR) { const px = clamp(x, x0, x1); const pz = clamp(z, z0, z1); const d = (px - x) ** 2 + (pz - z) ** 2; if (!best || d < best[2]) best = [px, pz, d]; }
    return best;
  }

  arrive() {
    const { id, use, at } = this.end ?? {}; this.route = null;
    if (at) this.lookAt(at);
    if (id && use) this.on.pick(id);
  }
  lookAt(p) { const { me } = this; const eye = v(me.x, EYES, me.z); const d = p.clone().sub(eye); this.aim = { r: Math.atan2(d.x, d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) }; }

  // Holds the camera on one person or thing while a panel is open.
  focusOn(id) { const view = this.viewOf(id); this.focus = view?.at ? { id, person: view.person, at: view.at } : null; this.route = null; }
  leaveFocus() { if (this.focus) { this.focus = null; this.aim = null; } }

  standAt({ x, z, r }) { Object.assign(this.me, { x, z, r, pitch: -0.05 }); this.aim = null; this.route = null; }

  // The empty train behind the first screen, with a few passengers in it.
  attract() {
    for (const p of this.people.values()) p.remove(); this.people.clear(); this.cast = null; if (this.coach.sheet) this.coach.sheet.visible = false;
    for (const [i, [name, gender, seat]] of [['Male_Adult_15', 'male', '4a'], ['Female_Adult_05', 'female', '4b'], ['Business_Male_04', 'male', '3b']].entries()) {
      const at = seatOf(seat); const p = new Person(this.scene, { id: `guest${i}`, model: name, gender, pose: 'sit', level: 'low' }); p.root.position.set(at.x, 0, at.z); p.root.rotation.y = at.r; this.people.set(p.id, p);
    }
    this.leaveFocus(); this.phase = 'lobby'; this.time('dusk'); this.world.goal = TIMES.night; this.world.settle(); this.speed = 14; this.still = true; Object.assign(this.me, { x: bayX(4) + 0.3, z: 0.72, r: Math.PI + 0.62, pitch: -0.1 }); this.aim = null; this.route = null; this.idling = true;
    // Nothing is drawn until everything on the first screen is ready.
    return Promise.race([Promise.allSettled([...this.people.values()].map((p) => p.ready)).then(() => this.shown || this.warm(this.scene)), new Promise((done) => { setTimeout(done, 9000); })]).then(() => { this.shown = true; });
  }

  // ---- pictures for the cards ----

  snap(kind, name) { return new Promise((done) => { (this.shots ??= []).push({ kind, name, done }); }); }
  // An object seen from all sides, so that it can be turned round on its clue card.
  spin(name) { return new Promise((done) => { (this.shots ??= []).push({ kind: 'spin', name, done }); }); }
  async takePicture({ kind, name, done }) {
    let subject; let person; let round;
    try {
      const room = new THREE.Scene(); room.environment = this.scene.environment; room.environmentIntensity = 0.55;
      const front = new THREE.DirectionalLight('#fff3df', 2.6); front.position.set(1.5, 2.4, 3); front.target.position.set(0, 0, 0); const back = new THREE.DirectionalLight('#a9c8ff', 1.4); back.position.set(-2, 2, -2); room.add(front, back);
      const cam = new THREE.PerspectiveCamera(24, kind === 'person' ? 0.86 : 1, 0.01, 20);
      if (kind === 'person') {
        person = new Person(room, { id: 'photo', model: name, gender: /Female/.test(name) ? 'female' : 'male' }); await person.ready; person.blink = 5; person.update(0.02); person.root.updateMatrixWorld(true);
        const head = person.headAt(new THREE.Vector3()); cam.position.set(head.x + 0.16, head.y + 0.02, head.z + 1.28); cam.lookAt(head.x, head.y - 0.045, head.z);
      } else {
        subject = await this.coach.place(name, 0, 0, 0, { size: 1, only: { vintage_suitcase: /_01_/, bananas: /bunch/, binder_notebook: /^binder_notebook$/ }[name], tilt: /^(clipboard|binder_notebook|made_(letter|telegram|fines|list|wire))$/.test(name) ? 0.9 : 0, turn: 0.5 });
        room.add(subject); const c = new THREE.Box3().setFromObject(subject).getCenter(new THREE.Vector3()); cam.position.set(c.x, c.y + 0.75, c.z + 2.75); cam.lookAt(c);
        if (kind === 'spin') { round = new THREE.Group(); round.position.copy(c); room.add(round, front.target, back.target); round.attach(cam); for (const l of [front, back]) { round.attach(l); round.attach(l.target); } }
      }
      cam.updateProjectionMatrix(); await this.warm(room, room, cam);
      const r = this.renderer; const size = Math.min(320, innerHeight, innerWidth); const w = kind === 'person' ? Math.round(size * 0.86) : size; const turns = round ? 24 : 1; const cols = round ? 6 : 1; const batch = isPhone ? 2 : 8;
      const out = document.createElement('canvas'); out.width = w * cols; out.height = size * turns / cols; const ink = out.getContext('2d');
      for (let i = 0; i < turns;) {
        await new Promise((next) => { this.before = next; }); // draw it inside a frame, and paint the train over it before that frame is shown
        const k = r.getPixelRatio(); const shadows = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
        r.setRenderTarget(null); r.setViewport(0, innerHeight - size, w, size); r.setScissor(0, innerHeight - size, w, size); r.setScissorTest(true); r.setClearColor(kind === 'person' ? '#aebfb4' : '#235246', 1);
        for (const end = Math.min(turns, i + batch); i < end; i++) {
          if (round) round.rotation.y = -i / turns * Math.PI * 2;
          room.updateMatrixWorld(); cam.updateMatrixWorld(); r.render(room, cam);
          ink.drawImage(r.domElement, 0, 0, w * k, size * k, (i % cols) * w, Math.floor(i / cols) * size, w, size);
        }
        r.setScissorTest(false); r.setViewport(0, 0, innerWidth, innerHeight); r.setClearColor(0, 1); this.paint(0); r.shadowMap.autoUpdate = shadows;
      }
      if (round) done({ image: out, size, turns, cols }); else out.toBlob((b) => done(b && URL.createObjectURL(b)), 'image/webp', 0.86);
    } catch (err) { console.warn('picture', name, err); done(null); } finally { person?.remove(); subject?.removeFromParent(); this.shooting = false; }
  }

  // ---- the state of the game ----

  time(phase) {
    const goal = { lobby: 'dusk', intro: 'night', dark: 'storm', brief: 'storm', hunt: 'storm', accuse: 'night', reveal: 'dawn' }[phase];
    this.world.goal = TIMES[goal];
    this.speed = { lobby: 0, accuse: 6, reveal: 0 }[phase] ?? 19;
    if (phase === 'lobby') this.world.arrive();
  }

  setPhase(phase) {
    if (phase === this.phase) return; if (this.idling) return; const was = this.phase; this.phase = phase; this.time(phase);
    if (phase === 'dark') { this.darkAt = performance.now(); this.leaveFocus(); }
    if (phase === 'reveal') { this.world.arrive(); this.world.settle(); }
    if (was === 'lobby' && phase !== 'intro') this.world.settle();
    this.still = ['intro', 'dark', 'brief', 'reveal'].includes(phase);
    if (this.still) { this.route = null; this.keys.clear(); }
    if (phase === 'dark') Object.assign(this.me, { x: bayX(3) - 0.2, z: 0.6, r: -Math.PI / 2, pitch: -0.05 }), this.aim = null;
    if (['dark', 'brief', 'hunt', 'accuse'].includes(phase) && this.world.station.visible) { this.world.station.visible = false; this.world.speed = this.speed; this.world.settle(); }
    if (phase === 'brief') { const { x, z, r, pitch, to } = this.story.first; Object.assign(this.me, { x, z, r, pitch }); this.aim = null; if (to) { this.lookAt(v(...to)); Object.assign(this.me, this.aim); this.aim = null; } }
    if (phase === 'hunt') { this.aim = { r: this.me.r, pitch: -0.12 }; }
  }

  // Puts everybody in place. Called on every update from the server.
  sync(state) {
    if (this.idling) { this.idling = false; this.still = false; for (const p of this.people.values()) p.remove(); this.people.clear(); this.phase = null; }
    this.story = SCENES[state.scene.story]; this.clues = clues(state); this.playing = ['brief', 'hunt', 'accuse'].includes(state.phase); this.coach.dress(state);
    const cast = `${state.round}|${state.victim.model}|${state.suspects.map((s) => s.id + s.model + s.seat)}`;
    if (cast !== this.cast) {
      this.cast = cast;
      for (const [id, p] of this.people) if (!p.player) { p.remove(); this.people.delete(id); }
      for (const s of state.suspects) {
        const seat = seatOf(s.seat); const p = new Person(this.scene, { id: s.id, model: s.model, gender: s.gender, pose: 'sit' });
        p.root.position.set(seat.x, 0, seat.z); p.root.rotation.y = seat.r; this.people.set(s.id, p);
      }
      const t = new Person(this.scene, { id: 'tte', model: state.tte.model, gender: 'male' }); t.root.position.set(6.5, 0, -1.08); t.root.rotation.y = 0.2; t.idle = 'idle_look_around'; this.people.set('tte', t);
      const d = new Person(this.scene, { id: 'body', model: state.victim.model, gender: /Female/.test(state.victim.model) ? 'female' : 'male', pose: 'dead' });
      const lies = this.story.body; d.root.position.set(lies.x, lies.y, lies.z); d.root.rotation.y = lies.turn; this.people.set('body', d);
      // Until the lights go out, the victim is sitting there alive.
      const seat = seatOf('2a'); const a = new Person(this.scene, { id: 'victim', model: state.victim.model, gender: d.gender, pose: 'sit' }); a.root.position.set(seat.x, 0, seat.z); a.root.rotation.y = seat.r; this.people.set('victim', a); d.ready.then(() => { if (!d.gone) this.coach.cover(d); });
    }
    const body = this.people.get('body'); if (body) body.root.visible = this.playing; if (body && this.coach.sheet) this.coach.sheet.visible = body.root.visible;
    this.alive = ['lobby', 'intro'].includes(state.phase);
    for (const p of state.players) if (p.id !== state.you) {
      let q = this.people.get(p.id);
      if (!q || q.name !== p.model) { q?.remove(); q = new Person(this.scene, { id: p.id, model: p.model, gender: p.voice }); q.player = true; q.root.position.set(p.at.x, 0, p.at.z); q.goal = p.at; this.people.set(p.id, q); }
      q.root.visible = p.online;
    }
    for (const [id, p] of this.people) if (p.player && !state.players.some((x) => x.id === id)) { p.remove(); this.people.delete(id); }
    this.setPhase(state.phase);
  }

  moved({ id, x, z, r }) { const p = this.people.get(id); if (p) p.goal = { x, z, r }; }
  speaking(id, level) { const p = this.people.get(id); if (p) { p.voice = level; p.talkUntil = level > 0.02 ? performance.now() + 350 : p.talkUntil; } }

  // ---- every frame ----

  step(dt) {
    const { me } = this; let f = 0; let s = 0;
    if (!this.still && !this.focus) {
      // One thumb is enough: the stick walks forwards and backwards, and turns.
      f = (this.keys.has('f') - this.keys.has('b')) - (Math.abs(this.stick.y) > 0.18 ? this.stick.y : 0); s = this.keys.has('r') - this.keys.has('l');
      const turn = this.keys.has('tl') - this.keys.has('tr') - (Math.abs(this.stick.x) > 0.18 ? this.stick.x : 0); if (turn) { me.r = wrap(me.r + turn * dt * 1.9); this.aim = null; this.route = null; }
    }
    const push = Math.hypot(f, s);
    if (push > 0.05) {
      if (!this.pushing) { this.pushing = true; this.on.moved?.(); }
      this.route = null; this.aim = null; const k = SPEED * dt / Math.max(1, push);
      const dx = (Math.sin(me.r) * f - Math.cos(me.r) * s) * k; const dz = (Math.cos(me.r) * f + Math.sin(me.r) * s) * k;
      if (inside(me.x + dx, me.z)) me.x += dx; else this.slip(dx, 0);
      if (inside(me.x, me.z + dz)) me.z += dz;
    } else if ((this.pushing = false) || this.route) {
      const [tx, tz] = this.route[0]; const dx = tx - me.x; const dz = tz - me.z; const d = Math.hypot(dx, dz);
      // Long walks go faster, and the last steps are slow again.
      const pace = SPEED * (this.route.length > 1 ? clamp(d, 1.6, 2.7) : 1.5) * dt;
      if (d <= pace) { me.x = tx; me.z = tz; this.route.shift(); if (!this.route.length) this.arrive(); }
      else {
        me.x += dx / d * pace; me.z += dz / d * pace;
        const last = this.route.length === 1 && this.end?.at && d < 0.9;
        if (last) this.lookAt(this.end.at); else if (d > 0.25) this.aim = { r: Math.atan2(dx, dz), pitch: -0.08 };
      }
    }
    if (this.aim) { me.r = wrap(me.r + wrap(this.aim.r - me.r) * (1 - Math.exp(-5 * dt))); me.pitch = ease(me.pitch, this.aim.pitch, 5, dt); if (!this.route && Math.abs(wrap(this.aim.r - me.r)) < 0.004) this.aim = null; }
    this.walking = ease(this.walking ?? 0, push > 0.05 || this.route ? 1 : 0, 7, dt); this.paces = (this.paces ?? 0) + this.walking * dt * 8.6;
  }
  // Slides round the corner of a seat instead of stopping dead.
  slip(dx) { const { me } = this; for (const n of [0.02, -0.02]) if (inside(me.x + dx, me.z + n * 8)) { me.z += n; return; } }

  view(dt) {
    // While a panel covers the right side or the bottom of the screen, the picture slides away from it, so the person stays in the open part.
    const slide = (now, to) => (Math.abs(to - now) < 0.002 ? to : ease(now, to, 5, dt)); const slid = (this.slid ??= { x: 0, y: 0 }); slid.x = slide(slid.x, (this.covered?.x ?? 0) / 2); slid.y = slide(slid.y, (this.covered?.y ?? 0) / 2);
    if (slid.x || slid.y) this.camera.setViewOffset(innerWidth, innerHeight, slid.x * innerWidth, slid.y * innerHeight, innerWidth, innerHeight); else if (this.camera.view?.enabled) this.camera.clearViewOffset();
    const { me, camera } = this; const t = this.t;
    const bob = Math.sin(this.paces) * 0.018 * this.walking; const moving = this.world.speed / 19;
    const eye = v(me.x + Math.sin(t * 1.7) * 0.004 * moving, EYES + bob + Math.sin(t * 11) * 0.0022 * moving, me.z + Math.sin(t * 2.3) * 0.007 * moving);
    let fov = this.fov;
    if (this.focus) {
      // Lean in to about the height of the other person's eyes.
      const at = this.focus.person ? this.focus.person.headAt(this.focus.at) : this.focus.at;
      const goal = at.clone().add(eye.clone().sub(at).setY(0).normalize().multiplyScalar(this.focus.person ? 0.92 : 0.62)); goal.y = this.focus.person ? at.y + 0.05 : at.y + 0.62;
      this.lean = ease(this.lean ?? 0, 1, 3.2, dt); this.leanTo = goal; this.leanAt = at.clone(); if (this.focus.person) this.leanAt.y -= 0.1;
      const d = at.clone().sub(eye); me.r = wrap(me.r + wrap(Math.atan2(d.x, d.z) - me.r) * (1 - Math.exp(-4 * dt))); me.pitch = ease(me.pitch, Math.atan2(d.y, Math.hypot(d.x, d.z)), 4, dt); fov = Math.min(this.fov, innerWidth < innerHeight ? 70 : 50);
    } else this.lean = ease(this.lean ?? 0, 0, 5, dt);
    camera.position.copy(eye); camera.rotation.set(me.pitch, me.r + Math.PI, Math.sin(t * 1.3) * 0.0022 * moving, 'YXZ');
    if (this.lean > 0.002 && this.leanTo) {
      const k = smooth(0, 1, this.lean); const plain = camera.quaternion.clone(); camera.position.lerp(this.leanTo, k); camera.lookAt(this.leanAt); camera.quaternion.slerpQuaternions(plain, camera.quaternion.clone(), k);
    }
    const f = mix(this.fov, fov, this.focus ? smooth(0, 1, this.lean) : 0); this.zoom = ease(this.zoom ?? this.fov, f, 5, dt); if (Math.abs(camera.fov - this.zoom) > 0.02) { camera.fov = this.zoom; camera.updateProjectionMatrix(); }
  }

  light(on) {
    const c = this.camera.position; const near = TUBES.map((p) => ({ p, d: Math.abs(p.x - this.me.x) })).sort((p, q) => p.d - q.d);
    this.lamps.forEach((l, i) => { const { p, d } = near[i]; l.position.set(p.x, 2.12, p.z); const edge = near[this.lamps.length].d; l.intensity = 2.5 * on * smooth(0, 0.8, edge - d); });
    const k = near[0].p; this.key.position.lerp(v(k.x + 0.12, 2.28, k.z), this.key.intensity ? 0.08 : 1); this.key.target.position.set(this.key.position.x, 0, this.key.position.z * 0.6); this.key.intensity = 9 * on;
    this.sky.intensity = 0.08 + 0.16 * on + this.world.flash.value * 0.8; this.moon.color.copy(this.world.now.sun); this.moon.intensity = this.world.now.sunPower * 0.25 + this.world.flash.value * 3;
    this.scene.environmentIntensity = 0.03 + 0.34 * on;
    const dark = isPhone && on < 0.3; const torch = this.torch ?? (dark && this.key);
    if (isPhone && dark !== this.dark) { this.dark = dark; Object.assign(this.key, dark ? { distance: 12, angle: 0.42, penumbra: 0.6, decay: 1.2 } : { distance: 7, angle: 1.15, penumbra: 0.7, decay: 1.5 }); if (!dark) this.key.position.set(k.x + 0.12, 2.28, k.z); }
    if (torch) { torch.intensity = (1 - on) * 14; torch.position.copy(c).add(v(0, -0.12, 0)); torch.target.position.copy(c).add(this.camera.getWorldDirection(v(0, 0, 0)).multiplyScalar(3)); }
  }

  // How bright the tubes are. In the blackout they flicker, die, and come back.
  power() {
    if (this.phase === 'dark') {
      const s = (performance.now() - this.darkAt) / 1000;
      if (s < 1.6) return Math.sin(s * 37) * Math.sin(s * 13) > -0.25 ? 1 : 0.12;
      return s < 7.6 ? 0 : Math.sin(s * 41) > 0 ? 0.8 : 0.05;
    }
    const f = this.phase === 'hunt' && Math.sin(this.t * 0.37) > 0.985 ? 0.65 + 0.35 * Math.sin(this.t * 50) : 1;
    return this.phase === 'accuse' ? 0.75 * f : f;
  }

  paint(dt) { if (this.composer && !this.plain) this.composer.render(dt); else this.renderer.render(this.scene, this.camera); }

  frame() {
    if (!this.shown) return;
    this.timer.update(); const real = this.timer.getDelta(); const dt = Math.min(0.1, real); this.t += dt; const now = performance.now();
    if (this.before) { const f = this.before; this.before = null; f(); return; }
    if (this.shots?.length && !this.shooting) { this.shooting = true; this.takePicture(this.shots.shift()); }
    this.step(dt); this.view(dt);
    if (!Number.isFinite(this.me.r + this.me.pitch + this.me.x)) { console.warn('lost the view', dt, JSON.stringify([this.me, this.good, this.aim, this.end, this.focus?.id, this.focus?.at])); Object.assign(this.me, this.good); this.aim = null; } else this.good = { ...this.me };
    this.world.update(dt, this.speed); this.world.rain.position.x = this.me.x;
    if (this.world.now.rain > 0.5 && Math.random() < dt * 0.09) { this.world.flash.value = 1; this.on.thunder?.(); }
    this.on1 = ease(this.on1, this.power(), 24, dt); this.coach.light(this.on1); this.light(this.on1);
    const eye = this.camera.position;
    for (const p of this.people.values()) {
      if (p.player && p.goal) {
        const o = p.root.position; const dx = p.goal.x - o.x; const dz = p.goal.z - o.z; const d = Math.hypot(dx, dz); const go = Math.min(d, Math.max(SPEED * 1.35, d * 4) * dt);
        if (d > 0.01) { o.x += dx / d * go; o.z += dz / d * go; }
        p.root.rotation.y += wrap(p.goal.r - p.root.rotation.y) * (1 - Math.exp(-8 * dt)); p.walkSpeed = SPEED; p.want({ walking: d > 0.06, talking: now < (p.talkUntil ?? 0) });
      } else p.want({ talking: now < (p.talkUntil ?? 0) });
      const far = Math.abs(p.root.position.x - this.me.x);
      if (p.id === 'victim') p.root.visible = far < 9 && this.alive; else if (p.id !== 'body') p.root.visible = far < 9;
      if (far < 9) p.update(dt, far < 2.6 || this.focus?.id === p.id ? eye : null);
    }
    if (isPhone) this.spare();
    this.ringed = Math.max(0, (this.ringed ?? 0) - dt * (this.route ? 0.25 : 2.5)); this.ring.visible = this.ringed > 0; this.ring.material.opacity = this.ringed; this.ring.scale.setScalar(1.25 - this.ringed * 0.25);
    this.on.marks(this.marks());
    this.paint(dt); this.report(now); this.pace(real);
  }

  // A phone does not draw people behind you or small things far away, and draws the shadows in every third frame.
  spare() {
    const n = this.count = (this.count ?? 0) + 1; const { camera } = this; const shadows = this.renderer.shadowMap; shadows.autoUpdate = false; if (n % 3 === 0) shadows.needsUpdate = true;
    camera.updateMatrixWorld(); const seen = (this.seen ??= new THREE.Frustum()).setFromProjectionMatrix((this.lens ??= new THREE.Matrix4()).multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const ball = this.ball ??= new THREE.Sphere();
    for (const p of this.people.values()) if (p.loaded && p.root.visible) { ball.center.copy(p.root.position); ball.center.y += p.pose === 'dead' ? 0.2 : 0.9; ball.radius = p.pose === 'dead' ? 2 : 1.15; p.body.visible = seen.intersectsSphere(ball); }
    if (n % 15 === 1) this.coach.near(this.me.x);
  }

  // Tells the page what is within reach, and the server where we are.
  report(now) {
    if (now - (this.told ?? 0) < 120) return; this.told = now; const { me } = this;
    const key = `${me.x.toFixed(2)}|${me.z.toFixed(2)}|${me.r.toFixed(1)}`; if (key !== this.sent) { this.sent = key; this.on.move(me.x, me.z, me.r); }
    this.on.place(placeAt(me.x), me.x);
    let best = null;
    if (this.phase === 'hunt' && !this.focus && !this.still) {
      const dir = this.camera.getWorldDirection(v(0, 0, 0)); const eye = this.camera.position;
      for (const t of this.targets()) { const d = t.c.clone().sub(eye); const far = d.length(); if (far > 2.5) continue; const score = d.normalize().dot(dir) - far * 0.06; if (score > 0.6 && (!best || score > best.score)) best = { id: t.id, score }; }
    }
    this.on.near(best?.id ?? null);
  }

  // Lowers the sharpness by itself on a slow machine, until the picture moves smoothly.
  pace(real) {
    if (document.hidden || real > 0.6 || this.shooting || this.keep) { this.frames = this.slow = 0; return; } this.frames++; this.slow += real;
    if (this.slow < 1.5) return; const fps = this.fps = this.frames / this.slow; this.frames = this.slow = 0; const low = isPhone ? 0.75 : 0.8;
    this.lagging = fps < (isPhone ? 42 : 30) ? (this.lagging ?? 0) + 1 : 0; if (this.lagging < 2) return; this.lagging = 0;
    if (this.composer && !this.plain) this.plain = true; else if (this.ratio > low) { this.ratio = Math.max(low, this.ratio * (fps < 24 ? 0.7 : 0.85)); this.resize(); }
  }
}
