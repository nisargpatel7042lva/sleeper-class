// The inside of a sleeper coach bay, and the outside of the whole train.
import { THREE, bake, ball, box, glow, limb, mesh, paint, picture, tube, v } from './kit.js';

const CREAM = '#f1ecd9'; const PANEL = '#bfd8e0'; const BLUE = '#2c67a8'; const STEEL = '#9aa3aa';
export const HALF = 1.32; // half the width of a bay
export const WALL = -2;

function sign(w, h, px, py, draw) {
  const m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: picture(px, py, draw), roughness: 0.45 }));
  m.castShadow = false;
  return m;
}
const enamel = (text, bg, fg, size) => (c, w, h) => {
  c.fillStyle = bg; c.fillRect(0, 0, w, h);
  c.strokeStyle = fg; c.lineWidth = 4; c.strokeRect(6, 6, w - 12, h - 12);
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  text.forEach((line, i) => { c.font = `700 ${size}px system-ui, "Noto Sans Devanagari", sans-serif`; c.fillText(line, w / 2, h * (i + 0.5 + 0.06) / text.length * 0.92 + h * 0.03, w - 24); });
};

function berth(y, side, depth, thick) {
  const g = new THREE.Group();
  const x = side * (HALF - 0.05 - depth / 2);
  g.add(box(depth, 0.03, 1.86, STEEL, x, y - thick - 0.012, -1.0));
  // Stitched rexine cushions.
  for (let i = 0; i < 3; i++) {
    const c = mesh(new THREE.CapsuleGeometry(thick / 2, depth - thick, 4, 10), paint(BLUE, 0.42), x, y - thick / 2, -1.62 + i * 0.62);
    c.rotation.z = Math.PI / 2; c.scale.set(1, 1, 1);
    g.add(c, box(depth - 0.03, thick * 0.96, 0.58, paint(BLUE, 0.42), x, y - thick / 2, -1.62 + i * 0.62));
  }
  return g;
}

// One bay. The same piece is repeated on both sides, as in a real coach.
function bay(detailed) {
  const g = new THREE.Group();
  const win = { x: 0.8, lo: 0.88, hi: 1.76 };
  // Window wall
  const wall = (w, h, x, y) => g.add(box(w, h, 0.07, PANEL, x, y, WALL));
  wall(HALF * 2, win.lo, 0, win.lo / 2);
  wall(HALF * 2, 2.5 - win.hi, 0, (2.5 + win.hi) / 2);
  for (const s of [-1, 1]) wall(HALF - win.x, win.hi - win.lo, s * (HALF + win.x) / 2, (win.hi + win.lo) / 2);
  const frame = paint('#c3ccd0', 0.35, 0.6);
  g.add(box(win.x * 2 + 0.1, 0.045, 0.12, frame, 0, win.lo, WALL + 0.02), box(win.x * 2 + 0.1, 0.045, 0.12, frame, 0, win.hi, WALL + 0.02));
  for (const x of [-win.x, 0, win.x]) g.add(box(x ? 0.045 : 0.035, win.hi - win.lo, 0.1, frame, x, (win.hi + win.lo) / 2, WALL + 0.02));
  for (let i = 1; i <= 4; i++) g.add(tubeX(0.0085, win.x * 2, paint('#d3d9dc', 0.3, 0.7), 0, win.lo + i * (win.hi - win.lo) / 5, WALL - 0.02));
  // The shutter, half pushed up
  for (let i = 0; i < 4; i++) g.add(box(0.76, 0.022, 0.012, '#8ea3ad', 0.4, win.hi - 0.03 - i * 0.028, WALL + 0.045));

  // Partitions with the back rests on them
  for (const s of [-1, 1]) {
    g.add(box(0.05, 2.5, 2.05, CREAM, s * HALF, 1.25, -1.0));
    g.add(box(0.02, 0.06, 2.0, STEEL, s * (HALF - 0.035), 0.42, -1.0));
    const back = mesh(new THREE.CapsuleGeometry(0.05, 0.42, 4, 10), paint(BLUE, 0.42), s * (HALF - 0.07), 0.83, 0);
    for (let i = 0; i < 3; i++) { const b = back.clone(); b.position.z = -1.62 + i * 0.62; b.scale.set(0.7, 1, 5.6); g.add(b); }
    g.add(berth(0.48, s, 0.56, 0.11), berth(1.78, s, 0.6, 0.09));
    // Chains and brackets for the upper berth
    for (const z of [-0.12, -1.85]) for (let i = 0; i < 9; i++) {
      const link = mesh(new THREE.TorusGeometry(0.013, 0.0035, 5, 10), paint(STEEL, 0.3, 0.8), s * (HALF - 0.62), 1.76 + i * 0.024 * 3.2 * 0.95, z);
      link.scale.y = 1.7; link.rotation.y = i % 2 ? Math.PI / 2 : 0;
      g.add(link);
    }
    g.add(box(0.05, 0.43, 0.05, STEEL, s * (HALF - 0.52), 0.18, -0.1), box(0.05, 0.43, 0.05, STEEL, s * (HALF - 0.52), 0.18, -1.9));
    // Ladder by the aisle
    const lx = s * (HALF + 0.0);
    g.add(tube(0.013, 1.5, paint(STEEL, 0.3, 0.7), lx - s * 0.1, 1.25, 0.055), tube(0.013, 1.5, paint(STEEL, 0.3, 0.7), lx + s * 0.1, 1.25, 0.055));
    for (let i = 0; i < 4; i++) g.add(tubeX(0.011, 0.2, paint(STEEL, 0.3, 0.7), lx, 0.7 + i * 0.32, 0.055));
  }

  // Floor and ceiling
  g.add(box(HALF * 2, 0.06, 7, '#6d7276', 0, -0.03, 1.45), box(HALF * 2, 0.06, 7, '#e6e8df', 0, 2.5, 1.45));
  for (let i = 0; i < 14; i++) g.add(box(HALF * 2, 0.004, 0.012, '#5b6064', 0, 0.002, -1.9 + i * 0.35));
  g.add(box(0.12, 0.05, 1.1, '#cfd3cb', 0, 2.45, 0.75));

  // Fan cages
  for (const x of [-0.42, 0.42]) {
    for (const r of [0.05, 0.1, 0.15, 0.19]) { const ring = mesh(new THREE.TorusGeometry(r, 0.0035, 5, 30), paint('#c9ced2', 0.4, 0.5), x, 2.24, -1.05); ring.rotation.x = Math.PI / 2; g.add(ring); }
    const rim = mesh(new THREE.TorusGeometry(0.19, 0.0045, 5, 30), paint('#c9ced2', 0.4, 0.5), x, 2.36, -1.05); rim.rotation.x = Math.PI / 2;
    g.add(rim, tube(0.05, 0.12, '#7d858b', x, 2.4, -1.05));
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; g.add(limb(v(x + Math.cos(a) * 0.05, 2.24, -1.05 + Math.sin(a) * 0.05), v(x + Math.cos(a) * 0.19, 2.24, -1.05 + Math.sin(a) * 0.19), 0.0025, 0.0025, '#c9ced2', 5)); }
  }

  if (detailed) {
    // Folding table with the usual things on it
    g.add(box(0.62, 0.025, 0.34, '#b98d5c', 0, 0.76, WALL + 0.21), box(0.03, 0.3, 0.03, STEEL, 0, 0.62, WALL + 0.08));
    const steel = paint('#cfd6da', 0.22, 0.85);
    for (let i = 0; i < 3; i++) g.add(tube(0.058, 0.046, steel, -0.17, 0.797 + i * 0.05, WALL + 0.19, 20));
    const handle = mesh(new THREE.TorusGeometry(0.055, 0.005, 6, 18, Math.PI), steel, -0.17, 0.915, WALL + 0.19); g.add(handle);
    g.add(tube(0.036, 0.17, paint('#8cc7e8', 0.15), 0.2, 0.86, WALL + 0.16), tube(0.017, 0.035, '#2a6fb5', 0.2, 0.965, WALL + 0.16), tube(0.0365, 0.06, '#e8f1f6', 0.2, 0.86, WALL + 0.16));
    for (const [x, z] of [[0.03, 0.25], [0.09, 0.17]]) g.add(mesh(new THREE.CylinderGeometry(0.024, 0.019, 0.055, 12), paint('#a65a2c', 0.25), x, 0.8, WALL + z));
    // Luggage under the berths
    g.add(box(0.42, 0.27, 0.62, paint('#2f6e55', 0.5, 0.2), -0.95, 0.14, -0.62), box(0.43, 0.02, 0.63, paint('#c8a13c', 0.35, 0.6), -0.95, 0.2, -0.62), box(0.03, 0.06, 0.05, paint('#d8b24a', 0.3, 0.7), -0.735, 0.2, -0.62));
    g.add(ball(0.2, 0.15, 0.3, '#b3402f', 0.96, 0.15, -0.6), limb(v(0.8, 0.27, -0.72), v(0.8, 0.27, -0.48), 0.012, 0.012, '#5b1f17', 8));
    g.add(ball(0.2, 0.16, 0.26, '#caa35d', 0.98, 0.16, -1.3), box(0.36, 0.24, 0.5, paint('#7a2c44', 0.6), -0.98, 0.13, -1.4));
    // Hawai chappals left on the floor
    for (const [x, z, r] of [[-0.2, -0.95, 0.3], [-0.08, -1.0, 0.1]]) {
      const sole = ball(0.045, 0.01, 0.115, '#f4f4ef', x, 0.014, z); sole.rotation.y = r;
      g.add(sole, limb(v(x - 0.032, 0.02, z), v(x, 0.036, z + 0.05), 0.005, 0.005, '#2d63b8', 6), limb(v(x + 0.032, 0.02, z), v(x, 0.036, z + 0.05), 0.005, 0.005, '#2d63b8', 6));
    }
    // Somebody is always asleep on the upper berth
    g.add(ball(0.21, 0.13, 0.62, '#8c3c4a', 0.98, 1.86, -0.8), ball(0.19, 0.12, 0.36, '#8c3c4a', 0.98, 1.85, -0.36), ball(0.17, 0.07, 0.15, '#efece2', 0.98, 1.84, -1.66));
    for (let i = 0; i < 4; i++) { const stripe = mesh(new THREE.TorusGeometry(0.19 - Math.abs(i - 1.5) * 0.008, 0.008, 5, 22, Math.PI), paint('#e8c886'), 0.98, 1.815, -1.1 + i * 0.22); stripe.scale.y = 0.93; g.add(stripe); }
    for (const x of [0.92, 1.05]) { g.add(limb(v(x, 1.835, -0.2), v(x, 1.835, 0.03), 0.042, 0.036, '#d9b48a'), ball(0.036, 0.075, 0.04, '#e7e2d6', x, 1.865, 0.055)); }
    // A towel on the other one
    g.add(box(0.28, 0.34, 0.012, '#d98f3a', -0.98, 1.6, -0.055), box(0.28, 0.02, 0.014, '#7f2d23', -0.98, 1.47, -0.055), box(0.28, 0.02, 0.014, '#7f2d23', -0.98, 1.5, -0.055));
  }
  return bake(g);
}
function tubeX(r, length, color, x, y, z) { const t = tube(r, length, color, x, y, z, 8); t.rotation.z = Math.PI / 2; return t; }

export function buildCoach() {
  const coach = new THREE.Group();
  const main = bay(true); coach.add(main);
  const side = bay(false);
  for (const s of [-1, 1]) { const copy = side.clone(); copy.position.x = s * HALF * 2; coach.add(copy); }

  const fans = [-0.42, 0.42].map((x) => {
    const fan = new THREE.Group(); fan.userData.live = true;
    for (let i = 0; i < 3; i++) { const blade = box(0.15, 0.006, 0.06, '#5f6b74', 0.085, 0, 0); blade.rotation.x = 0.35; const arm = new THREE.Group(); arm.rotation.y = i / 3 * Math.PI * 2; arm.add(blade); fan.add(arm); }
    bake(fan); fan.position.set(x, 2.3, -1.05); coach.add(fan);
    return fan;
  });

  const lamp = mesh(new THREE.BoxGeometry(0.075, 0.02, 0.95), glow('#fff3d6', 1), 0, 2.42, 0.75);
  lamp.castShadow = false; coach.add(lamp);
  const night = mesh(new THREE.SphereGeometry(0.035, 14, 10), glow('#5b86ff', 1), 0, 2.4, -1.75);
  night.castShadow = false; coach.add(night);

  // Painted notices
  const chain = sign(0.44, 0.13, 512, 150, enamel(['गाड़ी खड़ी करने के लिए ज़ंजीर खींचिए', 'TO STOP TRAIN PULL CHAIN'], '#b8261d', '#fff6e2', 34));
  chain.position.set(0, 1.96, WALL + 0.045); coach.add(chain);
  coach.add(box(0.2, 0.022, 0.022, paint('#c4281e', 0.35), 0, 1.85, WALL + 0.07));
  [['17', 'LB', -1, 0.62], ['20', 'LB', 1, 0.62], ['19', 'UB', -1, 1.68], ['22', 'UB', 1, 1.68]].forEach(([n, type, s, y]) => {
    const plate = sign(0.1, 0.1, 128, 128, enamel([n, type], '#17375e', '#fff6e2', 46));
    plate.position.set(s * (HALF - 0.012), y + 0.33, 0.032); coach.add(plate);
  });
  const swachh = sign(0.26, 0.16, 384, 236, enamel(['कृपया झूठ न बोलें', 'NO LYING', 'Fine: 4 chai'], '#f2c23c', '#1b1a17', 50));
  swachh.position.set(1.07, 1.32, WALL + 0.045); coach.add(swachh);
  const seat = sign(0.26, 0.16, 384, 236, enamel(['शयनयान', 'SLEEPER CLASS', 'S7'], '#17375e', '#fff6e2', 50));
  seat.position.set(-1.07, 1.32, WALL + 0.045); coach.add(seat);

  // Hanging handbag that shows how the coach is swaying
  const bag = new THREE.Group(); bag.userData.live = true;
  bag.add(limb(v(0, 0, 0), v(-0.05, -0.2, 0), 0.005, 0.005, '#4b2c1c', 6), limb(v(0, 0, 0), v(0.05, -0.2, 0), 0.005, 0.005, '#4b2c1c', 6), ball(0.09, 0.08, 0.045, '#7d4a2b', 0, -0.26, 0), box(0.1, 0.05, 0.012, '#96603a', 0, -0.24, 0.042));
  bake(bag); bag.position.set(-1.1, 1.62, -1.86); coach.add(bag);

  // What is left after the murder: a hand hanging from the upper berth, police tape, and what did it.
  const crime = new THREE.Group(); crime.userData.live = true;
  const arm = new THREE.Group();
  arm.add(limb(v(0.8, 1.87, -0.9), v(0.645, 1.83, -0.9), 0.055, 0.05, '#efe6cf', 14), limb(v(0.645, 1.83, -0.9), v(0.628, 1.7, -0.9), 0.05, 0.043, '#efe6cf', 14), limb(v(0.628, 1.72, -0.9), v(0.624, 1.6, -0.89), 0.03, 0.024, '#c08a5c', 12), ball(0.022, 0.038, 0.032, '#c08a5c', 0.624, 1.572, -0.888));
  for (let i = 0; i < 4; i++) arm.add(limb(v(0.622, 1.552, -0.912 + i * 0.016), v(0.612, 1.494 - (i % 3) * 0.004, -0.914 + i * 0.017), 0.008, 0.006, '#c08a5c', 8));
  const tape = (length) => { const t = sign(length, 0.085, 1024, 1024 * 0.085 / length, (c, w, h) => { c.fillStyle = '#f7c81e'; c.fillRect(0, 0, w, h); c.fillStyle = '#14120c'; c.font = `800 ${h * 0.62}px system-ui, "Noto Sans Devanagari", sans-serif`; c.textBaseline = 'middle'; for (let x = 12; x < w; x += h * 6.6) c.fillText('CRIME SCENE  ✕  ', x, h * 0.55); }); t.material.side = THREE.DoubleSide; return t; };
  const long = tape(1.8); long.position.set(0.655, 1.73, -1); long.rotation.y = -Math.PI / 2; long.rotation.z = 0.02;
  const short = tape(0.62); short.position.set(0.965, 1.73, -0.055); short.rotation.z = -0.03;
  const weapons = {
    laddu: [ball(0.045, 0.04, 0.045, '#e8901f', 0.28, 0.045, -0.42), ball(0.017, 0.012, 0.017, '#d97b14', 0.36, 0.012, -0.36), ball(0.012, 0.01, 0.012, '#f0a53a', 0.21, 0.01, -0.35)],
    syrup: [tubeX(0.032, 0.12, paint('#7a2c1a', 0.15), 0.28, 0.034, -0.42), tubeX(0.014, 0.04, '#efe6cf', 0.355, 0.034, -0.42), ball(0.09, 0.004, 0.06, paint('#8e1f2b', 0.1), 0.4, 0.006, -0.4)],
    tiffin: [tube(0.07, 0.055, paint('#cfd6da', 0.22, 0.85), 0.26, 0.03, -0.45, 20), tube(0.07, 0.055, paint('#cfd6da', 0.22, 0.85), 0.42, 0.03, -0.3, 20), ball(0.13, 0.005, 0.08, paint('#e2b21c', 0.3), 0.36, 0.006, -0.42)],
  };
  const props = Object.fromEntries(Object.entries(weapons).map(([name, parts]) => { const g = new THREE.Group(); g.add(...parts); g.visible = false; crime.add(g); return [name, g]; }));
  // Numbered markers, one for each clue the TTE has found.
  const markers = [[0.12, 0.075, -0.55], [-0.26, 0.85, WALL + 0.27], [-0.12, 0.075, -1.2]].map(([x, y, z], i) => {
    const m = sign(0.12, 0.13, 128, 138, enamel([String(i + 1)], '#f7c81e', '#14120c', 104)); m.material.side = THREE.DoubleSide;
    m.position.set(x, y, z); m.rotation.x = -0.3; m.visible = false; crime.add(m); return m;
  });
  crime.add(arm, long, short); crime.visible = false; coach.add(crime);

  return { coach, fans, lamp, night, bag, crime, props, markers, arm };
}

// ---- outside ----

function sideArt(kind) {
  return picture(2048, 256, (c, w, h) => {
    const loco = kind === 'loco';
    c.fillStyle = loco ? '#c23a2b' : '#234f8d'; c.fillRect(0, 0, w, h);
    c.fillStyle = loco ? '#f3e3b8' : '#a9c4dd'; c.fillRect(0, h * 0.2, w, h * (loco ? 0.12 : 0.36));
    if (loco) {
      c.fillStyle = '#f3e3b8'; c.fillRect(0, h * 0.74, w, 14);
      c.fillStyle = '#1c2530'; for (let i = 0; i < 7; i++) { c.fillRect(420 + i * 180, h * 0.42, 110, 60); c.fillStyle = '#39434f'; for (let k = 0; k < 6; k++) c.fillRect(424 + i * 180, h * 0.42 + 6 + k * 9, 102, 3); c.fillStyle = '#1c2530'; }
      c.fillStyle = '#fff6e2'; c.font = '700 44px system-ui'; c.fillText('WAP-7   30625', 170, h * 0.69);
      for (const x of [60, w - 130]) { c.fillStyle = '#10161d'; c.fillRect(x, h * 0.16, 70, 74); }
    } else {
      for (let i = 0; i < 18; i++) {
        const x = 170 + i * 97;
        c.fillStyle = '#e8eef2'; c.fillRect(x - 3, h * 0.24 - 3, 72, h * 0.27 + 6);
        const lit = c.createLinearGradient(0, h * 0.24, 0, h * 0.5); lit.addColorStop(0, '#ffe2a0'); lit.addColorStop(1, '#c78d43');
        c.fillStyle = i % 5 === 3 ? '#3a4652' : lit; c.fillRect(x, h * 0.24, 66, h * 0.27);
        if (i % 3 !== 1) { c.fillStyle = '#5b3a24'; c.beginPath(); c.arc(x + 20 + (i * 13) % 26, h * 0.45, 13, 0, 7); c.fill(); c.fillRect(x + 6 + (i * 13) % 26, h * 0.46, 30, 14); }
        c.fillStyle = '#54626d'; for (let k = 1; k < 5; k++) c.fillRect(x, h * 0.24 + k * 14, 66, 3);
      }
      for (const x of [60, w - 140]) { c.fillStyle = '#173a6b'; c.fillRect(x, h * 0.16, 80, h * 0.78); c.fillStyle = '#20303f'; c.fillRect(x + 16, h * 0.24, 48, 60); c.fillStyle = '#f0c93d'; c.fillRect(x - 8, h * 0.3, 4, 130); c.fillRect(x + 84, h * 0.3, 4, 130); }
      c.fillStyle = '#fff6e2'; c.font = '700 40px system-ui'; c.textAlign = 'center';
      c.fillText('शयनयान  SLEEPER CLASS', w / 2, h * 0.76); c.font = '700 46px system-ui'; c.fillText('S7', 420, h * 0.77); c.fillText('S7', w - 420, h * 0.77);
    }
  });
}

export function buildTrain(cars = 7) {
  const train = new THREE.Group();
  const LONG = 21; const GAP = 0.9; const W = 3; const H = 2.7;
  const wheels = [];
  const wheel = new THREE.CylinderGeometry(0.46, 0.46, 0.12, 18).rotateX(Math.PI / 2);
  const car = (loco) => {
    const g = new THREE.Group();
    const art = new THREE.MeshStandardMaterial({ map: sideArt(loco ? 'loco' : 'coach'), roughness: 0.55 });
    const long = loco ? 19 : LONG;
    for (const s of [-1, 1]) {
      const side = mesh(new THREE.PlaneGeometry(long, H), art, 0, 1.25, s * (W / 2 + 0.01)); if (s < 0) side.rotation.y = Math.PI;
      g.add(side);
    }
    g.add(box(long, H, W, loco ? '#c23a2b' : '#1d4379', 0, 1.25, 0));
    const roof = mesh(new THREE.CylinderGeometry(1, 1, long, 22, 1, false, 0, Math.PI), loco ? '#7b8288' : '#a5adb2', 0, 2.6, 0);
    roof.rotation.set(0, 0, Math.PI / 2); roof.rotation.order = 'ZXY'; roof.scale.set(0.62, 1, W / 2);
    roof.geometry.rotateY(0); g.add(roof);
    if (!loco) for (let i = 0; i < 8; i++) g.add(ball(0.22, 0.13, 0.22, '#8b9399', -8.4 + i * 2.4, 3.2, 0, 10));
    g.add(box(long - 1, 0.35, W - 0.4, '#23282e', 0, -0.25, 0), box(5, 0.6, W - 0.7, '#2c3238', 0, -0.55, 0));
    for (const b of [-1, 1]) {
      const x = b * (long / 2 - 3.1);
      for (const s of [-1, 1]) {
        g.add(box(3.4, 0.4, 0.16, '#30373e', x, -0.62, s * 1.12));
        for (const o of [-1.25, 1.25]) { const w = mesh(wheel, paint('#59626a', 0.4, 0.5), x + o, -0.75, s * 0.95); g.add(w); }
      }
    }
    if (loco) {
      for (const s of [-1, 1]) {
        g.add(box(0.5, 1.15, W - 0.1, '#f3e3b8', s * (long / 2 + 0.05), 0.55, 0), box(0.06, 0.85, W - 0.55, '#131a22', s * (long / 2 + 0.03), 1.92, 0));
        g.add(box(0.5, 0.35, W - 0.4, '#d9a21f', s * (long / 2 + 0.1), -0.45, 0));
      }
      for (const [a, b2] of [[v(-3, 3.2, 0), v(-1.6, 4.1, 0)], [v(-1.6, 4.1, 0), v(-3, 4.75, 0)]]) g.add(limb(a, b2, 0.05, 0.05, '#383f46', 8));
      g.add(limb(v(-3, 4.75, -0.9), v(-3, 4.75, 0.9), 0.05, 0.05, '#383f46', 8));
      const head = mesh(new THREE.SphereGeometry(0.2, 14, 10), glow('#fff2c4', 1.6), long / 2 + 0.05, 2.75, 0); head.castShadow = false; g.add(head);
    }
    return bake(g);
  };
  const loco = car(true); loco.position.x = LONG + 0.2; train.add(loco);
  const coach = car(false);
  for (let i = 0; i < cars; i++) {
    const copy = i ? coach.clone() : coach;
    copy.position.x = -i * (LONG + GAP); train.add(copy);
    train.add(box(GAP + 0.3, 2.1, 1.3, '#22272c', LONG / 2 + GAP / 2 - i * (LONG + GAP), 1.1, 0));
  }
  return { train, wheels };
}
