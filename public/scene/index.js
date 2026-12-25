// The stage: one renderer, one camera, and the calls the game makes to move people around.
import { THREE, clamp, ease, mix, v } from './kit.js';
import { buildCoach, buildTrain } from './coach.js';
import { Person } from './people.js';
import { TIMES, World } from './world.js';

// Where people sit: you first, then the others, so that conversations cross the compartment.
const SEATS = [
  { x: 0.95, z: -0.48, turn: -Math.PI / 2 + 0.85 },
  { x: -0.95, z: -0.48, turn: Math.PI / 2 - 0.85 },
  { x: -0.9, z: -1.32, turn: Math.PI / 2 - 0.62 },
  { x: 0.9, z: -1.32, turn: -Math.PI / 2 + 0.62 },
];
const CRUISE = 17;
const WHITE = new THREE.Color('#ffffff');

export function createStage(canvas, { still = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // redrawn every second frame, which nobody notices
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.05, 900);
  const world = new World(scene);
  const inside = buildCoach();
  const cabin = new THREE.Group();
  cabin.add(inside.coach);
  scene.add(cabin);
  const outside = buildTrain();
  scene.add(outside.train);

  // Light: the sun through the window, the tube light, and a soft fill so faces are always readable.
  const sun = new THREE.DirectionalLight('#ffffff', 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -3.4, right: 3.4, top: 3.2, bottom: -2.6, near: 1, far: 16 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.018;
  const sky = new THREE.HemisphereLight('#ffffff', '#886644', 1);
  const lamp = new THREE.PointLight('#ffdca8', 1, 7, 1.6); lamp.position.set(0, 2.1, 0.7);
  const front = new THREE.DirectionalLight('#fff3e4', 0.8); front.position.set(0.4, 1.9, 4);
  const spot = new THREE.PointLight('#ffb45c', 0, 2.6, 1.4);
  scene.add(sun, sun.target, sky, lamp, front, front.target, spot);

  const people = new Map();
  const tte = new Person({ role: 'tte', standing: true });
  tte.root.visible = false; cabin.add(tte.root);
  let tteIn = 0; let tteWanted = false; let tteLeaveAt = 0;

  let mode = 'outside'; let phase = 'lobby'; let speaker = null; let killer = null; let teller = null;
  let lightsOutAt = Infinity; let power = 1; let horrorUntil = 0; let nextFlash = 0; let onStorm = () => {};
  const clock = () => performance.now() / 1000; // real time, so the story keeps its pace on a slow phone
  const berth = v(0.72, 1.62, -0.8); // where the victim is
  let time = 0; let last = 0; let running = true; let insetTop = 0; let insetBottom = 0; let insetLeft = 0;
  let width = 1; let height = 1; let quality = 1; let slow = 0; let tick = false; let onFrame = () => {};
  const pointer = { x: 0, y: 0 };
  const eye = v(0, 1.4, 3); const aimAt = v(0, 1, -1); const wantEye = v(0, 0, 0); const wantAim = v(0, 0, 0);
  let fov = 48; let cut = true; let fanSpeed = 17; let clack = 0; let jolt = 0;
  const sway = { roll: 0, y: 0 };

  function resize() {
    width = canvas.clientWidth || innerWidth; height = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * quality);
    renderer.setSize(width, height, false);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  const headOf = (id, out) => (id === 'tte' ? tte : people.get(id)?.body)?.headPoint(out);

  // ---- camera ----

  const h = v(0, 0, 0);
  function direct(dt) {
    const freeW = Math.max(120, width - insetLeft); const freeH = Math.max(120, height - insetTop - insetBottom);
    const aspect = freeW / freeH; const tall = aspect < 0.95;
    if (mode === 'outside') {
      const a = still ? 0.5 : time * 0.035;
      wantEye.set(35 + Math.sin(a) * 6, 2.5 + Math.sin(a * 1.7) * 0.9, -9.4 - Math.cos(a) * 0.9);
      wantAim.set(tall ? 20 : 17 + Math.sin(a) * 3, 1.7, 0); fov = tall ? 58 : 46;
      if (cut) { eye.copy(wantEye); aimAt.copy(wantAim); }
    } else {
      fov = tall ? 54 : 46;
      // The whole canvas has this field of view, but only the free part between the panels counts.
      const half = Math.tan(fov * Math.PI / 360) * (freeH / height);
      const back = clamp(1.32 / (half * aspect) - 0.55, 1.55, 4.4);
      wantEye.set(0, 1.42, back); wantAim.set(0, 1.02, -0.9);
      const focus = tteIn > 0.25 && speaker === 'tte' ? 'tte' : phase === 'reveal' && killer && speaker !== 'tte' ? killer : speaker ?? (phase === 'alibi' ? teller : null);
      if (clock() < horrorUntil && speaker !== 'tte') { wantEye.set(-0.62, 1.42, tall ? 1.35 : 0.95); wantAim.copy(berth); }
      else if (focus === 'tte') { wantEye.set(-0.34, 1.5, Math.max(2.35, back * 0.86)); wantAim.set(0.05, tall ? 1.5 : 1.2, -0.3); }
      else if (focus && headOf(focus, h)) {
        const near = tall ? 0.72 : 0.55;
        const close = clamp(0.52 / (half * aspect), 1.15, 2.3);
        wantEye.lerp(v(-h.x * 0.55, h.y + 0.14, h.z + close), near);
        // On a phone the bubble goes above the head, so leave room for it.
        wantAim.lerp(v(h.x, h.y + (tall ? 0.1 : -0.12), h.z), tall ? 0.8 : 0.42);
      }
      if (!still) {
        wantEye.x += pointer.x * 0.22 + 0.03 * Math.sin(time * 0.33); wantEye.y += -pointer.y * 0.1 + 0.018 * Math.sin(time * 0.47);
        wantAim.x += pointer.x * 0.05;
      }
    }
    const rate = cut || still ? 1 : 1 - Math.exp(-dt * 2.1);
    eye.lerp(wantEye, rate); aimAt.lerp(wantAim, rate); cut = false;
    camera.fov = ease(camera.fov, fov, 3, dt); camera.aspect = width / height;
    camera.position.copy(eye);
    if (mode !== 'outside') camera.position.y += sway.y * 0.5;
    camera.lookAt(aimAt);
    if (mode !== 'outside') camera.rotation.z += sway.roll * 0.35;
    // Slide the picture so its middle sits between the panels.
    camera.setViewOffset(width, height, -insetLeft / 2, (insetBottom - insetTop) / 2, width, height);
    camera.updateProjectionMatrix();
  }

  // Draw fewer pixels when the phone cannot keep up. If that does not help, the screen itself is
  // capped (battery saver, for example), so go back to the sharp picture and stop trying.
  let trial = null; let settled = false;
  function setQuality(value) { quality = value; resize(); }
  function tune(real, dt) {
    slow = ease(slow, real, 0.8, dt);
    if (settled || time < 3) return;
    if (trial) {
      if (time < trial.until) return;
      if (slow > trial.slow * 0.88) { settled = true; setQuality(trial.from); }
      trial = null;
    } else if (slow > 0.027 && quality > 0.55) {
      trial = { from: quality, slow, until: time + 4 };
      setQuality(Math.max(0.55, quality - 0.2));
    }
  }

  // ---- every frame ----

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const real = (now - last) / 1000; last = now;
    const dt = clamp(real, 0.001, 0.05); time += dt;
    if (real < 0.5) tune(real, dt);

    const moving = mode === 'outside' ? CRUISE : phase === 'lobby' || !phase ? 0 : CRUISE;
    world.update(Math.min(real, 0.25), moving);
    // By the time the lights fail, the station is far behind, even on a slow phone.
    if (phase === 'dark' && world.station.visible && clock() > lightsOutAt) { world.station.visible = false; world.speed = CRUISE; world.settle(); }
    const pace = world.speed / CRUISE;
    // The coach rocks slowly and knocks at each rail joint.
    clack += world.speed * dt / 13;
    if (clack > 1) { clack -= 1; jolt = 1; }
    jolt = Math.max(0, jolt - dt * 5);
    const calm = still ? 0 : pace;
    sway.roll = calm * (0.009 * Math.sin(time * 1.55) + 0.005 * Math.sin(time * 2.7) + 0.004 * jolt * Math.sin(time * 40));
    sway.y = calm * (0.004 * Math.sin(time * 5.1) + 0.007 * jolt * Math.sin(time * 34));
    cabin.rotation.z = sway.roll; cabin.position.y = sway.y;
    inside.bag.rotation.z = -sway.roll * 7 + calm * 0.05 * Math.sin(time * 1.3);
    // The power fails in the tunnel of the night, and the fans run down.
    const wantPower = clock() > lightsOutAt ? 0 : clock() > lightsOutAt - 0.9 && !still ? (Math.sin(time * 47) > 0.1 ? 1 : 0.25) : 1;
    power = ease(power, wantPower, 22, dt); fanSpeed = ease(fanSpeed, wantPower * 17, 0.9, dt);
    for (const fan of inside.fans) fan.rotation.y += dt * fanSpeed;
    // Lightning now and then, never a rapid flicker.
    if (mode === 'inside' && world.now.rain > 0.5 && time > nextFlash) {
      if (nextFlash) { if (!still) world.flash.value = 1; onStorm(); }
      nextFlash = time + (clock() > lightsOutAt ? 2.2 : 7 + Math.random() * 6);
    }

    const { now: sky0 } = world;
    const flicker = mode === 'inside' && pace > 0.3 && !still ? 1 - 0.55 * Math.max(0, Math.sin(world.travelled / 21 * Math.PI * 2)) ** 24 : 1;
    if (mode === 'outside') { sun.position.set(20 - 30, 40, -45); sun.target.position.set(10, 0, 0); sun.castShadow = false; }
    else { sun.position.copy(sky0.sunAt).multiplyScalar(1.05); sun.target.position.set(0, 0.35, -0.9); sun.castShadow = true; }
    const bolt = world.flash.value;
    sun.color.copy(sky0.sun); sun.intensity = bolt * 5 +  sky0.sunPower * flicker * (mode === 'outside' ? 1 : 1.6);
    sky.color.copy(sky0.sky); sky.groundColor.copy(sky0.earth); sky.intensity = sky0.fill * (mode === 'outside' ? 1.3 : 1.2);
    if (mode === 'inside') { sky.color.lerp(WHITE, 0.55); sky.groundColor.lerp(WHITE, 0.45); }
    lamp.intensity = sky0.lamp * 5 * power; front.intensity = mode === 'outside' ? 0.2 : (0.55 + sky0.fill * 0.6) * mix(0.03, 1, power) + bolt * 0.5;
    if (mode === 'inside') sky.intensity = sky.intensity * mix(0.14, 1, power) + bolt * 0.7;
    inside.lamp.material.color.set('#fff3d6').multiplyScalar(0.06 + (0.29 + sky0.lamp * 0.75) * power);
    inside.night.material.color.set('#5b86ff').multiplyScalar(0.25 + sky0.night * 1.1);

    // The TTE walks in from the corridor when he has something to say.
    if (tteWanted && time > tteLeaveAt && speaker !== 'tte') tteWanted = false;
    tteIn = still ? +tteWanted : clamp(tteIn + (tteWanted ? dt / 1.0 : -dt / 0.9));
    tte.root.visible = tteIn > 0 && mode === 'inside';
    if (tte.root.visible) {
      const e = tteIn * tteIn * (3 - 2 * tteIn);
      tte.root.position.set(mix(2.5, 0.16, e), Math.abs(Math.sin(e * 14)) * 0.02, mix(0.75, -0.02, e));
      tte.root.rotation.y = mix(-1.5, -0.28, e);
      tte.lookAt(e > 0.7 && !still ? v(Math.sin(time * 0.9) * 1.1, 1.25, 1.6) : v(0, 1.3, 1));
      tte.update(dt, sway);
    }

    const focusId = speaker ?? (phase === 'reveal' ? killer : phase === 'alibi' ? teller : null);
    const horror = clock() < horrorUntil;
    for (const [id, p] of people) {
      if (p.away) { p.body.lookAt(h.set(p.seat.x * 0.4, 0.4, p.seat.z + 0.5)); }
      else if (horror) p.body.lookAt(berth);
      else if (focusId && focusId !== id && headOf(focusId, h)) p.body.lookAt(h);
      else {
        // The person talking looks from one listener to the next.
        const others = [...people.keys()].filter((o) => o !== id);
        const turn = Math.floor((time + p.seat.x * 3 + p.seat.z) / 2.6) % (others.length + 1);
        const target = others[turn];
        if (target && headOf(target, h)) p.body.lookAt(h); else p.body.lookAt(focusId === id ? camera.position : h.set(0, 1.25, -4));
      }
      if (mode === 'inside') p.body.update(dt, sway);
    }
    if (mode === 'inside' && world.station.visible) {
      world.chaiwala.lookAt(h.set(0, 1.2, -0.5));
      if (!world.chaiwala.act && Math.sin(time * 0.8) > 0.97) world.chaiwala.do('chai', 3);
      world.chaiwala.update(dt, { roll: 0 });
    }
    if (phase === 'reveal' && killer && headOf(killer, h)) { spot.position.set(h.x * 0.75, h.y + 0.75, h.z + 0.35); spot.intensity = ease(spot.intensity, 3.2, 2, dt); } else spot.intensity = ease(spot.intensity, 0, 4, dt);

    direct(dt);
    outside.train.visible = mode === 'outside'; cabin.visible = mode === 'inside';
    outside.train.position.y = still ? 0 : 0.012 * Math.sin(time * 9);
    if (mode === 'inside' && (tick = !tick)) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    onFrame();
  }
  world.speed = CRUISE; world.station.visible = false;
  requestAnimationFrame((t) => { last = t; frame(t); });
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
  addEventListener('pointermove', (e) => { pointer.x = e.clientX / innerWidth * 2 - 1; pointer.y = e.clientY / innerHeight * 2 - 1; }, { passive: true });

  const at = v(0, 0, 0);
  function screen(point) {
    point.project(camera);
    return { x: (point.x + 1) / 2 * width, y: (1 - point.y) / 2 * height, front: point.z < 1 };
  }

  return {
    enter() { if (mode === 'inside') return; mode = 'inside'; phase = null; world.arrive(); cut = true; },
    leave() { mode = 'outside'; phase = 'lobby'; speaker = killer = teller = null; inside.crime.visible = false; lightsOutAt = Infinity; world.goal = TIMES.morning; world.speed = CRUISE; world.station.visible = false; for (const id of [...people.keys()]) this.remove(id); tteWanted = false; tteIn = 0; cut = true; },
    remove(id) { const p = people.get(id); if (!p) return; cabin.remove(p.body.root); p.body.root.traverse((o) => { o.geometry?.dispose(); }); people.delete(id); },
    // players: [{ id, look, voice, online, me }]
    seat(players) {
      for (const id of [...people.keys()]) if (!players.some((p) => p.id === id)) this.remove(id);
      const free = SEATS.filter((s) => ![...people.values()].some((p) => p.seat === s));
      for (const p of [...players].sort((a, b) => b.me - a.me)) {
        if (!people.has(p.id)) {
          const seat = p.me ? SEATS[0] : free.find((s) => s !== SEATS[0]);
          free.splice(free.indexOf(seat), 1);
          const body = new Person(p);
          body.root.position.set(seat.x, 0, seat.z); body.root.rotation.y = seat.turn;
          cabin.add(body.root); people.set(p.id, { body, seat });
        }
        people.get(p.id).away = !p.online;
      }
    },
    // `left` is how many seconds this part of the ride still has.
    setPhase(next, { tellerId, killerId, votes = {}, left = 0, clues = 0, weapon } = {}) {
      if (next !== phase && next === 'lobby') world.arrive();
      // Coming back in the middle of a ride: the train is already on its way.
      const arriving = phase === null;
      if (arriving && next !== 'lobby') { world.station.visible = false; world.speed = CRUISE; }
      const changed = phase !== next; const wasDark = phase === 'dark';
      phase = next; teller = tellerId ?? null; killer = next === 'reveal' ? killerId : null;
      world.goal = TIMES[{ lobby: 'dusk', dark: 'storm', crime: 'storm', alibi: 'storm', questions: 'night', vote: 'storm', reveal: 'dawn' }[next]];
      if (arriving) world.settle();
      if (next !== 'dark') lightsOutAt = Infinity; else if (changed) lightsOutAt = clock() + Math.max(0, left - 4.6);
      // The lights come back, and everybody sees the berth.
      if (wasDark && next === 'crime') { horrorUntil = clock() + 5; for (const p of people.values()) p.body.do('gasp', 3.4); }
      inside.crime.visible = !['lobby', 'dark'].includes(next);
      for (const [name, prop] of Object.entries(inside.props)) prop.visible = name === weapon;
      inside.markers.forEach((m, i) => { m.visible = i < clues; });
      for (const [id, p] of people) {
        p.body.mood = next !== 'reveal' ? 'idle' : id === killer ? 'caught' : 'happy';
        const target = next === 'reveal' && votes[id] ? people.get(votes[id])?.body : null;
        p.body.pointAt(target ? target.headPoint(v(0, 0, 0)).add(v(0, -0.15, 0)) : null);
      }
    },
    speak(id, level) {
      if (speaker && speaker !== id) this.hush(speaker);
      speaker = id;
      if (id === 'tte') { tteWanted = true; tteLeaveAt = time + 1; } else tteWanted = false;
      (id === 'tte' ? tte : people.get(id)?.body)?.speak(level);
    },
    hush(id) { (id === 'tte' ? tte : people.get(id)?.body)?.speak(null); if (speaker === id) speaker = null; if (id === 'tte') tteLeaveAt = time + 0.8; },
    callTte() { if (speaker && speaker !== 'tte') return; tteWanted = true; tteLeaveAt = time + 9; },
    react(id, act) { people.get(id)?.body.do(act, { laugh: 2.6, clap: 2.4, doubt: 3.2, chai: 5, gasp: 2.6 }[act]); },
    // Screen positions, so the page can put bubbles over heads and name tags under them.
    over(id) { const head = headOf(id, at); return head ? screen(head.setY(head.y + 0.21)) : null; },
    face(id) {
      if (!headOf(id, at)) return null;
      const y = at.y; const middle = screen(at); const edge = screen(headOf(id, at).setY(y + 0.19));
      return { x: middle.x, y: middle.y, r: Math.abs(middle.y - edge.y) };
    },
    under(id) { const p = people.get(id); return p ? screen(p.body.torso.localToWorld(at.set(0, 0.02, 0.3))) : null; },
    pick(x, y) {
      let best = null; let near = Math.min(130, width * 0.2);
      for (const [id, p] of people) { const s = screen(p.body.headPoint(at).setY(at.y - 0.12)); const d = Math.hypot(s.x - x, (s.y - y) * 0.7); if (d < near) { near = d; best = id; } }
      return best;
    },
    insets(top, bottom, left = 0) { insetTop = top; insetBottom = bottom; insetLeft = left; },
    set onFrame(fn) { onFrame = fn; },
    set onStorm(fn) { onStorm = fn; },
    get dark() { return clock() > lightsOutAt; },
    get speed() { return world.speed / CRUISE; },
    info: () => ({ ...renderer.info.render, quality, frame: slow, gpu: renderer.getContext().getParameter(renderer.getContext().RENDERER) }),
  };
}
