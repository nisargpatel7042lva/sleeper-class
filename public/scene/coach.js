// The coach. x runs along the train: the back door is at -x, the ticket examiner and the fuse box at +x.
// Windows of the four compartments are at -z, the side berths at +z, the aisle in between.
import { THREE, Builder, isPhone, model, picture, surface, v, warm } from './kit.js';
import { made } from './made.js';
import { SCENES, SPOTS, bayX, clues } from './scenes.js';
export { bayX };

export const HALF = 1.6; // half the width of the coach
export const BACK = -9.2; export const FRONT = 7.8;
const WASH = [-7.4, -5.8]; const PANTRY = [3.4, 5.6];

// Where a detective can walk: [x from, x to, z from, z to]
export const FLOOR = [
  [BACK + 0.3, FRONT - 0.3, 0.32, 0.9],
  [BACK + 0.3, WASH[0] - 0.25, -1.2, 1.28],
  ...[1, 2, 3, 4].map((n) => [bayX(n) - 0.33, bayX(n) + 0.33, -1.1, 0.6]),
  [PANTRY[0] + 0.25, PANTRY[1] - 0.25, 0.08, 0.6],
  [PANTRY[1] + 0.25, FRONT - 0.3, -1.2, 1.28],
];
export const PLACES = [
  { id: 'back', name: 'Back door', x: -8.3, z: 0.55 }, { id: 'wash', name: 'Washroom', x: -6.6, z: 0.6 },
  { id: 'bay1', name: '1', x: bayX(1), z: 0.55 }, { id: 'bay2', name: '2', x: bayX(2), z: 0.55 },
  { id: 'bay3', name: '3', x: bayX(3), z: 0.55 }, { id: 'bay4', name: '4', x: bayX(4), z: 0.55 },
  { id: 'pantry', name: 'Pantry', x: 4.5, z: 0.5 }, { id: 'front', name: 'Fuse box', x: 6.7, z: 0.5 },
];
export const placeAt = (x) => PLACES.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)).id;
// Seats 1a, 1b, 3a ... : where a passenger sits and which way they face.
export const seatOf = (seat) => { const side = seat[1] === 'a' ? -1 : 1; return { x: bayX(+seat[0]) + side * 0.78, z: seat[0] === '1' ? -0.62 : seat[1] === 'a' ? -0.5 : -0.75, r: -side * Math.PI / 2 }; };

export const TUBES = [[-8.3, 0.1], [-6.6, 0.62], ...[1, 2, 3, 4].map((n) => [bayX(n), -0.45]), [4.5, -0.3], [6.7, 0.1]].map(([x, z]) => v(x, 2.26, z));

const sign = (w, h, draw) => { const m = new THREE.MeshStandardMaterial({ map: picture(w, h, draw), roughness: 0.55 }); return m; };

export class Coach {
  constructor(scene) {
    this.root = new THREE.Group(); scene.add(this.root);
    this.things = {}; // what can be looked at in this ride: id -> [group]
    this.named = {}; // what always stands in the coach and can become a clue
    const m = this.materials = {
      wall: surface('blue_metal_plate', { photo: false, color: '#c3c9b4', rough: 1.15, metal: 0.05, bump: 0.7 }),
      low: surface('blue_metal_plate', { photo: false, color: '#5f8178', rough: 1.1, metal: 0.05, bump: 0.7 }),
      roof: surface('painted_plaster_wall', { photo: false, color: '#dcdccf', rough: 0.85, metal: 0, bump: 0.06 }),
      floor: surface('linoleum_brown', { color: '#6f7a78', rough: 0.62, metal: 0, bump: 0.6 }),
      plate: surface('metal_plate', { color: '#b9bcbd', rough: 0.9, metal: 0.85 }),
      seat: surface('leather_white', { photo: false, color: '#1a4376', rough: 0.95, metal: 0, bump: 1.4 }),
      cream: new THREE.MeshStandardMaterial({ color: '#e6dfcb', roughness: 0.5 }),
      steel: new THREE.MeshStandardMaterial({ color: '#c3c8ca', roughness: 0.28, metalness: 0.95 }),
      dark: new THREE.MeshStandardMaterial({ color: '#23282b', roughness: 0.55, metalness: 0.5 }),
      red: new THREE.MeshStandardMaterial({ color: '#b3211c', roughness: 0.4, metalness: 0.2 }),
      sheet: surface('leather_white', { photo: false, color: '#d8d6cd', rough: 1.3, metal: 0, bump: 0.5 }),
      glass: new THREE.MeshStandardMaterial({ color: '#8fa6b8', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.07, envMapIntensity: 0.5 }),
      tube: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    };
    for (const [k, x] of Object.entries(m)) x.name = k;
    m.seat.envMapIntensity = 0.8;
    const b = new Builder();
    this.shell(b, m); for (const n of [1, 2, 3, 4]) this.bay(b, m, n);
    this.washroom(b, m); this.pantry(b, m); this.ends(b, m);
    b.build(this.root);
    this.signs(); this.cloth(m);
    this.ready = this.props();
  }

  // A side wall with window holes in it.
  wall(b, m, z, windows) {
    const t = 0.05; const Y = [0.88, 1.56]; const top = 1.98;
    const slab = (x0, x1, y0, y1, mat) => b.box(mat, x1 - x0, y1 - y0, t, (x0 + x1) / 2, (y0 + y1) / 2, z, { tile: 1.6 });
    let at = BACK;
    for (const [x0, x1, low = Y[0], high = Y[1]] of [...windows].sort((p, q) => p[0] - q[0])) {
      slab(at, x0, 0, 0.8, m.low); slab(at, x0, 0.8, top, m.wall);
      if (low > 0) { slab(x0, x1, 0, Math.min(0.8, low), m.low); if (low > 0.8) slab(x0, x1, 0.8, low, m.wall); }
      slab(x0, x1, high, top, m.wall); at = x1;
      const inside = z - Math.sign(z) * 0.035;
      if (low > 0) {
        const w = x1 - x0; const cx = (x0 + x1) / 2;
        for (const y of [low, high]) b.box(m.steel, w + 0.08, 0.035, 0.05, cx, y, inside, { round: 0.01 });
        for (const x of [x0, x1]) b.box(m.steel, 0.035, high - low, 0.05, x, (low + high) / 2, inside, { round: 0.01 });
        for (let i = 1; i < 6; i++) b.rod(m.steel, v(x0, low + i * (high - low) / 6, z + Math.sign(z) * 0.02), v(x1, low + i * (high - low) / 6, z + Math.sign(z) * 0.02), 0.006, 6);
        b.box(m.glass, w, high - low, 0.006, cx, (low + high) / 2, z);
        b.box(m.cream, w, 0.12, 0.02, cx, high - 0.06, z - Math.sign(z) * 0.012); // the shutter, pushed up
      }
    }
    slab(at, FRONT, 0, 0.8, m.low); slab(at, FRONT, 0.8, top, m.wall);
    // The line between the two colours, and the rail along the bottom
    b.box(m.steel, FRONT - BACK, 0.02, 0.012, (BACK + FRONT) / 2, 0.8, z - Math.sign(z) * 0.03);
    b.box(m.dark, FRONT - BACK, 0.09, 0.02, (BACK + FRONT) / 2, 0.045, z - Math.sign(z) * 0.03);
  }

  shell(b, m) {
    const mid = (BACK + FRONT) / 2; const long = FRONT - BACK;
    b.box(m.floor, long, 0.04, HALF * 2, mid, -0.02, 0, { tile: 1.4 });
    b.box(m.plate, WASH[0] - BACK, 0.006, HALF * 2, (BACK + WASH[0]) / 2, 0.003, 0, { tile: 0.9 });
    b.box(m.plate, FRONT - PANTRY[1], 0.006, HALF * 2, (PANTRY[1] + FRONT) / 2, 0.003, 0, { tile: 0.9 });
    // The rounded roof
    const curve = [];
    for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI; curve.push([-Math.cos(a) * HALF, 1.96 + Math.sin(a) ** 0.62 * 0.5]); }
    for (let i = 0; i < 14; i++) {
      const [z0, y0] = curve[i]; const [z1, y1] = curve[i + 1];
      b.box(m.roof, long, 0.03, Math.hypot(z1 - z0, y1 - y0) + 0.01, mid, (y0 + y1) / 2 + 0.012, (z0 + z1) / 2, { tile: 1.5, turn: new THREE.Euler(-Math.atan2(y1 - y0, z1 - z0), 0, 0) });
    }
    for (let x = BACK + 1.15; x < FRONT; x += 1.15) for (let i = 0; i < 14; i++) {
      const [z0, y0] = curve[i]; const [z1, y1] = curve[i + 1];
      b.box(m.steel, 0.025, 0.008, Math.hypot(z1 - z0, y1 - y0), x, (y0 + y1) / 2 - 0.008, (z0 + z1) / 2, { turn: new THREE.Euler(-Math.atan2(y1 - y0, z1 - z0), 0, 0) });
    }
    const pairs = [1, 2, 3, 4].flatMap((n) => [[bayX(n) - 0.72, bayX(n) - 0.06], [bayX(n) + 0.06, bayX(n) + 0.72]]);
    this.wall(b, m, -HALF, [...pairs, [-8.68, -7.92, 0, 1.92], [6.3, 7.06]]);
    this.wall(b, m, HALF, [...pairs, [4.1, 4.9], [6.3, 7.06], [-8.68, -7.92]]);
    // Tube lights: a steel tray, two caps and the tube
    for (const p of TUBES) {
      b.box(m.cream, 0.94, 0.03, 0.13, p.x, p.y + 0.07, p.z, { round: 0.012 });
      for (const s of [-1, 1]) b.box(m.steel, 0.03, 0.05, 0.05, p.x + s * 0.45, p.y + 0.04, p.z);
      b.rod(m.tube, v(p.x - 0.43, p.y + 0.03, p.z), v(p.x + 0.43, p.y + 0.03, p.z), 0.016, 10);
      b.rod(m.steel, v(p.x - 0.3, p.y + 0.08, p.z), v(p.x - 0.3, p.y + 0.24, p.z), 0.008, 6); b.rod(m.steel, v(p.x + 0.3, p.y + 0.08, p.z), v(p.x + 0.3, p.y + 0.24, p.z), 0.008, 6);
    }
    // The aisle handrails
    b.rod(m.steel, v(WASH[1], 2.06, 0.3), v(PANTRY[0], 2.06, 0.3), 0.013); b.rod(m.steel, v(WASH[1], 2.06, 0.95), v(PANTRY[0], 2.06, 0.95), 0.013);
  }

  partition(b, m, x, z0 = -HALF, z1 = 0.24) { b.box(m.wall, 0.05, 2.36, z1 - z0, x, 1.18, (z0 + z1) / 2, { tile: 1.6 }); b.box(m.steel, 0.062, 2.36, 0.02, x, 1.18, z1, { round: 0.006 }); }

  berth(b, m, x, y, z, w, d, thick = 0.085) {
    b.box(m.steel, w + 0.02, 0.03, d + 0.02, x, y - thick - 0.012, z, { round: 0.008 });
    b.box(m.seat, w, thick, d, x, y - thick / 2, z, { tile: 0.55, round: 0.035 });
  }

  bay(b, m, n) {
    const cx = bayX(n);
    this.partition(b, m, cx - 1.15);
    for (const s of [-1, 1]) {
      const x = cx + s * 0.83;
      this.berth(b, m, x, 0.47, -0.68, 0.6, 1.8);
      b.box(m.dark, 0.5, 0.34, 0.03, x, 0.17, 0.17); // the end of the bench
      for (const z of [-1.4, 0.12]) b.box(m.steel, 0.035, 0.36, 0.035, cx + s * 0.57, 0.18, z);
      b.box(m.seat, 0.065, 0.5, 1.8, cx + s * 1.075, 0.86, -0.68, { tile: 0.55, round: 0.028, turn: undefined });
      b.box(m.steel, 0.02, 0.02, 1.8, cx + s * 1.05, 0.6, -0.68);
      this.berth(b, m, x + s * 0.02, 1.72, -0.68, 0.58, 1.8, 0.07);
      for (const z of [-1.3, 0.05]) {
        b.rod(m.steel, v(cx + s * 0.58, 1.66, z), v(cx + s * 0.72, 2.32, z), 0.006, 5);
        for (let i = 0; i < 7; i++) b.box(m.steel, 0.02, 0.045, 0.012, cx + s * (0.59 + i * 0.02), 1.72 + i * 0.09, z, { round: 0.005 });
      }
      // The ladder on the partition edge
      for (const dz of [0]) { b.rod(m.steel, v(cx + s * 1.02, 0.5, 0.29 + dz), v(cx + s * 1.02, 1.95, 0.29 + dz), 0.011); b.rod(m.steel, v(cx + s * 0.8, 0.5, 0.29 + dz), v(cx + s * 0.8, 1.95, 0.29 + dz), 0.011); for (let i = 0; i < 4; i++) b.rod(m.steel, v(cx + s * 1.02, 0.75 + i * 0.32, 0.29), v(cx + s * 0.8, 0.75 + i * 0.32, 0.29), 0.009); }
      // Side berths: two single seats that face each other, and the berth above
      this.berth(b, m, cx + s * 0.78, 0.47, 1.28, 0.6, 0.56);
      b.box(m.seat, 0.06, 0.52, 0.52, cx + s * 1.09, 0.86, 1.28, { tile: 0.55, round: 0.028 });
      b.box(m.dark, 0.04, 0.38, 0.52, cx + s * 0.55, 0.19, 1.28);
      b.box(m.wall, 0.045, 1.35, 0.6, cx + s * 1.14, 0.68, 1.29, { tile: 1.6 }); b.box(m.steel, 0.055, 1.35, 0.018, cx + s * 1.14, 0.68, 0.99);
      b.rod(m.steel, v(cx + s * 1.0, 1.62, 1.02), v(cx + s * 1.0, 2.3, 1.02), 0.009);
    }
    this.berth(b, m, cx, 1.72, 1.29, 2.1, 0.56, 0.07);
    // The folding table under the window
    b.box(m.steel, 0.44, 0.02, 0.36, cx, 0.74, -1.39, { round: 0.008 }); b.rod(m.steel, v(cx, 0.73, -1.28), v(cx, 0.42, -1.55), 0.01);
    this.fan(b, m, cx - 0.42, -1.12); this.fan(b, m, cx + 0.42, -1.12); this.fan(b, m, cx, 0.6);
  }

  // The caged fan of every Indian sleeper coach
  fan(b, m, x, z) {
    const y = 2.2;
    b.rod(m.dark, v(x, y, z), v(x, y + 0.2, z), 0.02); b.add(m.dark, new THREE.SphereGeometry(0.05, 12, 8), x, y, z);
    for (const r of [0.05, 0.1, 0.15, 0.185]) b.add(m.steel, new THREE.TorusGeometry(r, 0.0035, 5, 26).rotateX(Math.PI / 2), x, y - 0.075 + (r > 0.16 ? 0.035 : r > 0.12 ? 0.012 : 0), z);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.rod(m.steel, v(x + Math.cos(a) * 0.05, y - 0.075, z + Math.sin(a) * 0.05), v(x + Math.cos(a) * 0.185, y - 0.04, z + Math.sin(a) * 0.185), 0.0028, 4); }
    for (let i = 0; i < 3; i++) b.box(m.cream, 0.13, 0.006, 0.07, x + Math.cos(i * 2.094) * 0.09, y - 0.02, z + Math.sin(i * 2.094) * 0.09, { turn: new THREE.Euler(0.3, -i * 2.094, 0) });
  }

  door(b, m, x, z, face) { // a closed door in a wall along x
    b.box(m.low, 0.74, 1.92, 0.05, x, 0.97, z, { tile: 1.2, round: 0.012 });
    b.box(m.steel, 0.82, 0.04, 0.07, x, 1.95, z); for (const s of [-1, 1]) b.box(m.steel, 0.04, 1.95, 0.07, x + s * 0.4, 0.975, z);
    b.rod(m.steel, v(x + 0.29, 0.9, z + face * 0.06), v(x + 0.29, 1.12, z + face * 0.06), 0.012); b.box(m.steel, 0.5, 0.18, 0.055, x, 0.14, z);
  }

  washroom(b, m) {
    this.partition(b, m, WASH[0]);
    const mid = (WASH[0] + WASH[1]) / 2;
    for (const [x0, x1] of [[WASH[0], mid - 0.4], [mid + 0.4, WASH[1]]]) b.box(m.wall, x1 - x0, 2.36, 0.05, (x0 + x1) / 2, 1.18, 0.215, { tile: 1.6 });
    b.box(m.wall, 0.8, 0.4, 0.05, mid, 2.16, 0.215, { tile: 1.6 });
    this.door(b, m, mid, 0.215, 1);
    // The basin and mirror opposite
    b.box(m.steel, 0.5, 0.07, 0.34, mid, 0.84, 1.42, { round: 0.03 }); b.box(m.steel, 0.52, 0.5, 0.03, mid, 1.08, 1.565, { round: 0.01 });
    b.box(new THREE.MeshStandardMaterial({ color: '#cfd8dc', roughness: 0.04, metalness: 1, name: 'mirror' }), 0.46, 0.5, 0.012, mid, 1.62, 1.555);
    b.rod(m.steel, v(mid, 0.88, 1.53), v(mid, 1.02, 1.53), 0.014); b.rod(m.steel, v(mid, 1.02, 1.53), v(mid, 0.99, 1.42), 0.012);
    b.rod(m.steel, v(mid, 0.05, 1.5), v(mid, 0.8, 1.5), 0.02);
  }

  pantry(b, m) {
    const [x0, x1] = PANTRY; const mid = (x0 + x1) / 2;
    this.partition(b, m, x0); this.partition(b, m, x1);
    b.box(m.low, x1 - x0 - 0.1, 0.86, 0.5, mid, 0.43, -0.46, { tile: 1.2, round: 0.012 });
    b.box(m.steel, x1 - x0 - 0.04, 0.035, 0.58, mid, 0.88, -0.45, { round: 0.012 });
    for (let i = 0; i < 4; i++) b.box(m.steel, 0.46, 0.6, 0.015, x0 + 0.33 + i * 0.51, 0.45, -0.205, { round: 0.006 });
    for (const y of [1.18, 1.62]) { b.box(m.steel, x1 - x0 - 0.12, 0.022, 0.3, mid, y, -1.42, { round: 0.006 }); b.rod(m.steel, v(x0 + 0.08, y + 0.07, -1.27), v(x1 - 0.08, y + 0.07, -1.27), 0.006, 6); }
    b.box(m.steel, x1 - x0 - 0.1, 0.03, 0.4, mid, 0.86, -1.38, { round: 0.008 }); b.box(m.low, x1 - x0 - 0.1, 0.84, 0.36, mid, 0.42, -1.4, { tile: 1.2 });
    b.box(m.cream, x1 - x0 - 0.1, 0.3, 0.03, mid, 2.12, 0.16, { round: 0.008 });
    // The big steel tea urn
    const urn = (x, z, r, h) => { b.add(m.steel, new THREE.CylinderGeometry(r, r, h, 28), x, 0.9 + h / 2, z); b.add(m.steel, new THREE.SphereGeometry(r, 24, 8, 0, 6.3, 0, 1.2).scale(1, 0.45, 1), x, 0.88 + h, z); b.add(m.dark, new THREE.SphereGeometry(0.02, 10, 8), x, 0.92 + h + r * 0.42, z); b.rod(m.dark, v(x, 0.98, z + r), v(x, 0.98, z + r + 0.07), 0.014); };
    urn(3.78, -1.38, 0.13, 0.32); urn(4.12, -1.4, 0.1, 0.22);
  }

  ends(b, m) {
    for (const [x, s] of [[BACK, 1], [FRONT, -1]]) {
      b.box(m.wall, 0.06, 2.5, HALF * 2, x, 1.25, 0, { tile: 1.6 });
      b.box(m.plate, 0.05, 1.95, 0.84, x + s * 0.045, 0.98, 0.35, { tile: 0.8 });
      for (const z of [-0.09, 0.79]) b.box(m.steel, 0.09, 2.0, 0.05, x + s * 0.045, 1.0, z);
      for (let y = 0.2; y < 1.9; y += 0.16) b.box(m.dark, 0.012, 0.012, 0.82, x + s * 0.074, y, 0.35);
    }
    // Rails beside the open back door, and its step
    for (const x of [-8.78, -7.82]) b.rod(m.steel, v(x, 0.7, -1.5), v(x, 1.7, -1.5), 0.016);
    b.box(m.plate, 0.76, 0.04, 0.3, -8.3, -0.02, -1.72, { tile: 0.6 });
    b.box(m.low, 0.05, 1.9, 0.72, -7.86, 0.97, -1.18, { tile: 1.2, round: 0.012 }); // the door itself, folded in
    b.box(m.steel, 0.06, 0.06, 0.2, -7.9, 1.0, -0.95, { round: 0.01 });
    // The fuse box: a cabinet with its door open
    const x = FRONT - 0.13; const z = -0.95;
    b.box(m.cream, 0.18, 0.92, 0.6, x, 1.3, z, { round: 0.01 }); b.box(m.dark, 0.02, 0.84, 0.52, x - 0.085, 1.3, z);
    b.box(m.cream, 0.42, 0.9, 0.025, x - 0.3, 1.3, z - 0.31, { round: 0.008 });
    const glowing = new THREE.MeshBasicMaterial({ color: '#43e06f', name: 'led' }); const alert = new THREE.MeshBasicMaterial({ color: '#ff4030', name: 'alert' });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) { b.box(m.cream, 0.04, 0.15, 0.065, x - 0.11, 1.56 - r * 0.25, z - 0.19 + i * 0.095, { round: 0.008 }); b.box(r === 1 && i === 2 ? m.red : m.dark, 0.035, 0.05, 0.025, x - 0.135, 1.57 - r * 0.25 + (r === 1 && i === 2 ? -0.03 : 0.02), z - 0.19 + i * 0.095); b.box(r === 1 && i === 2 ? alert : glowing, 0.01, 0.012, 0.012, x - 0.132, 1.49 - r * 0.25, z - 0.19 + i * 0.095); }
    b.rod(m.dark, v(x, 1.76, z), v(x, 2.4, z), 0.02); b.rod(m.dark, v(x, 1.76, z + 0.12), v(x, 2.4, z + 0.12), 0.014);
    b.box(m.steel, 0.3, 0.02, 0.62, x - 0.05, 0.8, z, { round: 0.006 });
    // The ticket examiner's folding seat
    this.berth(b, m, 5.88, 0.47, -1.25, 0.42, 0.5, 0.07);
  }

  // Small printed plates
  signs() {
    const plate = (mat, w, h, x, y, z, turn = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); p.position.set(x, y, z); p.rotation.y = turn; p.receiveShadow = true; this.root.add(p); };
    const text = (lines, bg, fg, w = 512, h = 256) => sign(w, h, (c) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = 8; c.strokeRect(12, 12, w - 24, h - 24); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; lines.forEach(([t, size, y]) => { c.font = `800 ${size}px system-ui, "Noto Sans Devanagari"`; c.fillText(t, w / 2, y * h, w - 50); }); });
    for (const n of [1, 2, 3, 4]) {
      const label = text([[String(n), 190, 0.54]], '#12315a', '#fff3cf', 256, 256);
      plate(label, 0.16, 0.16, bayX(n) - 1.15, 1.72, 0.256); plate(label, 0.16, 0.16, bayX(n) + 0.62, 2.05, HALF - 0.09, Math.PI);
      const berths = text([[`${n * 8 - 7}  ${n * 8 - 6}  ${n * 8 - 5}`, 110, 0.36], ['LB  MB  UB', 60, 0.74]], '#e8e4d6', '#24303a');
      plate(berths, 0.2, 0.1, bayX(n) - 1.12, 1.48, -0.2, Math.PI / 2);
      const chain = text([['खतरे की जंजीर', 62, 0.3], ['TO STOP TRAIN PULL CHAIN', 34, 0.62], ['₹1000 जुर्माना', 34, 0.84]], '#b3211c', '#ffffff');
      plate(chain, 0.26, 0.13, bayX(n), 1.76, -HALF + 0.035);
    }
    plate(text([['शौचालय', 90, 0.36], ['WASHROOM', 60, 0.72]], '#12315a', '#ffffff'), 0.3, 0.15, -6.6, 1.5, 0.246);
    plate(text([['रसोई  •  PANTRY', 100, 0.36], ['CHAI   COFFEE   KHAANA', 50, 0.74]], '#8c1c13', '#ffe9b8', 1024, 200), 1.5, 0.27, 4.5, 2.12, 0.178);
    plate(text([['बिजली  DANGER', 70, 0.36], ['440 VOLTS', 60, 0.72]], '#f2c230', '#1a1a1a'), 0.24, 0.12, FRONT - 0.036, 1.95, -0.95, -Math.PI / 2);
    plate(text([['टिकट निरीक्षक', 80, 0.36], ['TICKET EXAMINER', 50, 0.72]], '#12315a', '#ffffff'), 0.34, 0.17, 5.626, 1.7, -1.1, Math.PI / 2);
    plate(text([['चलती गाड़ी में न चढ़ें', 56, 0.36], ['DO NOT LEAN OUT', 52, 0.72]], '#f5f1e4', '#a51d18'), 0.36, 0.18, -7.43, 1.62, -0.35, -Math.PI / 2);
  }

  // The sheet over the body, and the page on the pantry's clipboard
  cloth(m) {
    m.sheet.side = THREE.DoubleSide;
    const page = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.235), sign(340, 470, (c) => {
      c.fillStyle = '#f3eedd'; c.fillRect(0, 0, 340, 470); c.fillStyle = '#7c1a13'; c.font = '700 30px system-ui'; c.textAlign = 'center'; c.fillText('PANTRY REGISTER', 170, 48); c.strokeStyle = '#a9a18a'; c.lineWidth = 1.5;
      for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(22, 84 + i * 30); c.lineTo(318, 84 + i * 30); c.stroke(); c.fillStyle = '#2a3c66'; c.globalAlpha = 0.75; for (let x = 30; x < 280 - (i * 53) % 90; x += 14) c.fillRect(x, 96 + i * 30 + (x * 7 + i * 5) % 5, 9, 3); c.globalAlpha = 1; } }));
    page.rotation.set(-Math.PI / 2, 0, 0.25); page.position.set(4.63, 0.9165, -0.4); this.root.add(page); this.named.page = page;
  }

  // Lays the sheet over the body: finds how high the body is at every point, then smooths it like cloth.
  // Everything is measured from the body's feet, so that it can lie anywhere and point anywhere.
  cover(body) {
    this.sheet?.geometry.dispose(); this.sheet?.removeFromParent();
    const [w, d, nx, nz] = [0.66, 1.34, 36, 72]; const x0 = -w / 2; const z0 = -1.26; const row = nx + 1; const bed = -0.095;
    let h = new Float32Array(row * (nz + 1)).fill(bed);
    body.root.updateMatrixWorld(true); const home = body.root.matrixWorld.clone().invert();
    const put = (x, y, z) => { const k = Math.round((x - x0) / w * nx); const j = Math.round((z - z0) / d * nz); if (k >= 0 && k <= nx && j >= 0 && j <= nz) h[j * row + k] = Math.max(h[j * row + k], y); };
    body.body.traverse((o) => {
      if (!o.isMesh) return; const { index, attributes } = o.geometry; const at = []; const to = home.clone().multiply(o.matrixWorld);
      for (let i = 0; i < attributes.position.count; i++) at.push(o.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(to));
      const n = index ? index.count : at.length; const get = (i) => at[index ? index.getX(i) : i];
      for (let i = 0; i < n; i += 3) { // points spread over every triangle
        const [a, b, c] = [get(i), get(i + 1), get(i + 2)]; const parts = Math.min(12, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.012));
        for (let u = 0; u <= parts; u++) for (let t = 0; t <= parts - u; t++) { const [p1, p2, p3] = [u / parts, t / parts, (parts - u - t) / parts]; put(a.x * p1 + b.x * p2 + c.x * p3, a.y * p1 + b.y * p2 + c.y * p3, a.z * p1 + b.z * p2 + c.z * p3); }
      }
    });
    for (let n = 0; n < 9; n++) { const t = h.slice(); for (let j = 0; j <= nz; j++) for (let k = 0; k <= nx; k++) { let sum = 0; let c = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const q = h[(j + y) * row + k + x]; if (k + x >= 0 && k + x <= nx && j + y >= 0 && j + y <= nz) { sum += q; c++; } } t[j * row + k] = Math.max(h[j * row + k] - (n < 7 ? 0 : 0.004), sum / c); } h = t; }
    const g = new THREE.PlaneGeometry(w, d, nx, nz).rotateX(-Math.PI / 2); const at = g.attributes.position;
    for (let i = 0; i < at.count; i++) at.setXYZ(i, at.getX(i) + x0 + w / 2, h[i] + 0.016 + Math.sin(at.getX(i) * 55 + Math.sin(at.getZ(i) * 8) * 2.6) * 0.004, at.getZ(i) + z0 + d / 2);
    g.computeVertexNormals();
    this.sheet = new THREE.Mesh(g, this.materials.sheet); this.sheet.castShadow = this.sheet.receiveShadow = true; this.sheet.visible = body.root.visible;
    this.sheet.position.copy(body.root.position); this.sheet.rotation.copy(body.root.rotation); this.root.add(this.sheet);
  }

  // Ready-made objects from Poly Haven
  async place(name, x, y, z, { size, turn = 0, tilt = 0, only = { bananas: /bunch/, binder_notebook: /^binder_notebook$/, vintage_suitcase: /_01_/ }[name], key, squash } = {}) {
    const o = made[name] ? made[name]() : (await model(`props/${name}`)).scene.clone(true);
    if (only) for (const c of [...o.children]) if (!only.test(c.name)) c.removeFromParent();
    // Kits lay their pieces out side by side; bring them to one point and rest them on the surface.
    const holder = new THREE.Group(); holder.add(o);
    let b = new THREE.Box3().setFromObject(o); const s = b.getSize(new THREE.Vector3());
    if (size) o.scale.setScalar(size / Math.max(s.x, s.y, s.z));
    o.rotation.x = tilt; o.updateMatrixWorld(true);
    b = new THREE.Box3().setFromObject(o); const mid = b.getCenter(new THREE.Vector3());
    o.position.sub(new THREE.Vector3(mid.x, b.min.y, mid.z));
    holder.position.set(x, y, z); holder.rotation.y = turn; if (squash) holder.scale.y = squash;
    holder.traverse((c) => { if (c.isMesh) { c.castShadow = !isPhone || Boolean(key); c.receiveShadow = true; } });
    await warm(holder); this.root.add(holder);
    if (key) this.named[key] = holder;
    (this.small ??= new Set()).add(holder);
    return holder;
  }

  props() {
    const p = (...a) => this.place(...a).catch((err) => console.warn('prop', a[0], err));
    const [b1, b2, b3, b4] = [1, 2, 3, 4].map(bayX);
    return Promise.all([
      // Compartment 1 side seats: the pile of bags to search
      p('vintage_suitcase', b1 - 0.75, 0.47, 1.3, { only: /_01_/, turn: 1.45, key: 'bag1' }), p('vintage_suitcase', b1 + 0.7, 0.47, 1.32, { only: /_02_/, turn: 1.7, key: 'bag2' }),
      p('vintage_suitcase', b1 + 0.02, 0, 1.3, { only: /_02_/, turn: 0.1, key: 'bag3' }), p('cardboard_box_01', b1 - 0.8, 1.72, 1.3, { size: 0.36, turn: 0.4 }),
      p('wicker_basket_01', b1 + 0.8, 0, -1.2, { size: 0.42, turn: 1.4 }), p('throw_pillows_01', b1 - 0.85, 1.72, -1.2, { only: /pillow01/, size: 0.42, tilt: -1.3 }),
      // Compartment 2: the victim's place
      p('plastic_thermos', b2 + 0.16, 0.75, -1.5, { size: 0.24, key: 'flask' }),
      p('round_spectacles', b2 - 0.16, 0.75, -1.33, { size: 0.13, turn: 0.6 }), p('vintage_suitcase', b2 + 0.8, 0, -0.55, { only: /_01_/, turn: 1.57 }),
      p('throw_pillows_01', b2 - 0.83, 0.455, -1.4, { only: /pillow02/, size: 0.44, tilt: -1.32, squash: 0.62 }),
      // The other compartments
      p('bananas', b3 - 0.05, 0.75, -1.42, { only: /bunch/, size: 0.24 }), p('cardboard_box_01', b3 + 0.85, 1.72, -1.2, { size: 0.42 }), p('boombox', b3 - 0.75, 0.47, 1.32, { size: 0.42, turn: 1.4, key: 'recorder' }),
      p('trashbag', b3 + 0.82, 0, -0.9, { size: 0.36 }), p('plastic_thermos', b4 + 0.05, 0.75, -1.45, { size: 0.24, turn: 2 }), p('vintage_suitcase', b4 - 0.85, 1.72, -0.7, { only: /_02_/, turn: 1.57 }),
      p('wicker_basket_01', b4 + 0.75, 0.47, 1.3, { size: 0.4, turn: 0.2 }), p('throw_pillows_01', b4 + 0.85, 1.72, -1.2, { only: /pillow01/, size: 0.42, tilt: -1.35, turn: 2 }), p('plastic_crate_01', b4 - 0.8, 0, 1.3, { size: 0.36, key: 'crate4' }),
      // The pantry
      p('clipboard', 4.62, 0.9, -0.42, { size: 0.31, turn: 0.25, tilt: 0, key: 'clipboard' }), p('metal_trash_can', 5.25, 0, 0.0, { only: /^metal_trash_can(_handle_left|_handle_right)?$/, size: 0.5, key: 'dustbin' }),
      p('tea_set_01', 4.05, 0.9, -0.45, { only: /teapot/, size: 0.2 }), p('tea_set_01', 4.28, 0.9, -0.36, { only: /cup_small_01/, size: 0.1 }), p('tea_set_01', 4.95, 0.9, -0.32, { only: /cup_small_01/, size: 0.1, turn: 2 }), p('metal_jug', 5.2, 0.88, -1.38, { size: 0.36 }), p('plastic_crate_01', 3.75, 0, 0.0, { size: 0.36, turn: 0.1, key: 'crate' }),
      // The front of the coach
      p('vintage_flashlight', FRONT - 0.2, 0.81, -0.9, { size: 0.26, turn: -1.9, key: 'torch' }), p('cardboard_box_01', 7.4, 0, 1.25, { size: 0.45, turn: 0.3, key: 'lost' }), p('medical_box', 5.95, 0, 1.3, { size: 0.4, turn: 0.2, key: 'medicine' }),
      p('trashbag', -9.0, 0, 1.35, { size: 0.42, key: 'rubbish' }), p('metal_jug', -7.62, 0, 1.38, { size: 0.44, key: 'can' }),
    ]);
  }

  // The things that differ from ride to ride: the crime scene, the clues, the pantry shelf and the forgotten object.
  async dress(state) {
    const { scene, secret } = state; const key = [state.round, ...Object.values(scene).slice(0, 3), state.weapon, secret.model, secret.spot].join('|');
    if (key === this.dressed) return this.leaveMark(state); this.dressed = key; this.things = {}; this.spotted = null;
    for (const o of this.moved ?? []) o.removeFromParent(); this.moved = [];
    const jobs = []; const put = (thing, name, x, y, z, more) => jobs.push(this.place(name, x, y, z, more).then((o) => { if (this.dressed !== key) return o.removeFromParent(); this.moved.push(o); if (thing) (this.things[thing] ??= []).push(o); }));
    const sizes = { brass_vase_01: 0.3, cross_pein_hammer: 0.3, carved_wooden_elephant: 0.26, brass_pot_01: 0.22, modified_thermos: 0.29 };
    state.shelf.forEach((name, i) => { if (name !== state.weapon) put(null, name, 3.72 + i * 0.4, i % 2 ? 1.63 : 1.19, -1.42, { size: sizes[name], tilt: name === 'cross_pein_hammer' ? 1.35 : 0, turn: 0.4 }); });
    const size = { cigarette_pack: 0.11, cassette_player: 0.2, vintage_pocket_watch: 0.09, fishermans_hat: 0.34, bananas: 0.24, made_letter: 0.24, small_plastic_torch: 0.2, vintage_lighter: 0.08 }[secret.model];
    put('secret', secret.model, ...SPOTS[secret.spot].put, { size, turn: 0.7, tilt: ['cassette_player', 'vintage_pocket_watch'].includes(secret.model) ? -Math.PI / 2 : 0 });
    await this.ready; if (this.dressed !== key) return;
    // What always stands in the coach becomes a clue in some stories, and is out of the way in others.
    for (const [name, o] of Object.entries(this.named)) o.visible = !SCENES[scene.story].hide?.includes(name) && !(['clipboard', 'page'].includes(name) && !Object.values(SCENES[scene.story].things).some((x) => x.use?.includes('clipboard')));
    for (const [id, { use = [], add }] of Object.entries(clues(state))) { for (const name of use) if (this.named[name]) (this.things[id] ??= []).push(this.named[name]); if (add) put(id, ...add); }
    this.leaveMark(state); await Promise.allSettled(jobs);
  }

  // What the murderer left at the crime scene: shoe marks, a word on the mirror, or a note.
  leaveMark({ scene: { story, mark } }) {
    const key = `${story}|${mark}`; if (key === this.marked) return; this.marked = key;
    for (const o of this.left ?? []) { o.geometry.dispose(); o.material.map.dispose(); o.material.dispose(); o.removeFromParent(); } this.left = []; if (!mark) return;
    const flat = (w, h, map, more) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, ...more })); this.root.add(o); this.left.push(o); return o; };
    if (story === 'mirror') { const o = flat(0.44, 0.22, picture(512, 256, (c) => { c.fillStyle = '#f4f1e6'; c.font = '700 150px "Comic Sans MS", "Segoe Print", cursive'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.translate(256, 134); c.rotate(-0.06); c.fillText(mark, 0, 0, 470); c.fillRect(120, 84, 7, 40); c.fillRect(300, 80, 6, 34); }), { roughness: 0.9, emissive: '#8b887c', emissiveIntensity: 0.35 }); o.position.set(-6.6, 1.49, 1.545); o.rotation.y = Math.PI; }
    if (story === 'trap') { const o = flat(0.17, 0.22, picture(340, 440, (c) => { c.fillStyle = mark; c.fillRect(0, 0, 340, 440); c.fillStyle = '#26221f'; c.font = '700 44px "Segoe Print", "Comic Sans MS", cursive'; c.textAlign = 'center'; ['Come to', 'the fuse box', 'at 11.', 'Come alone.'].forEach((x, i) => c.fillText(x, 170, 100 + i * 78, 310)); }), { roughness: 0.85 }); o.rotation.set(-Math.PI / 2, 0, 0.5); o.position.set(6.62, 0.012, -0.28); }
    if (story === 'door') {
      const sole = (left) => picture(128, 300, (c) => {
        c.fillStyle = 'rgba(176,146,98,.85)'; if (left) { c.translate(128, 0); c.scale(-1, 1); }
        c.beginPath(); c.ellipse(62, 96, 46, 84, 0.06, 0, 7); c.fill(); c.beginPath(); c.ellipse(58, 246, 34, 44, 0, 0, 7); c.fill(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.strokeStyle = '#000'; c.lineWidth = 11;
        if (mark === 'stripes') for (const y of [56, 92, 128]) c.fillRect(10, y, 110, 15);
        if (mark === 'star') { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const r = i % 2 ? 14 : 35; c.lineTo(62 + Math.cos(a) * r, 94 + Math.sin(a) * r); } c.fill(); }
        if (mark === 'fish') { c.beginPath(); c.ellipse(58, 94, 26, 15, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(78, 94); c.lineTo(102, 74); c.lineTo(102, 114); c.fill(); }
      });
      // From the body towards the washroom
      [[-8.05, -0.12, 2.5], [-7.86, 0.2, 2.3], [-7.6, 0.33, 1.95], [-7.33, 0.55, 1.7], [-7.0, 0.52, 1.57], [-6.7, 0.7, 1.57]].forEach(([x, z, turn], i) => { const o = flat(0.115, 0.27, sole(i % 2), { roughness: 0.75 }); o.rotation.set(-Math.PI / 2, 0, -turn); o.position.set(x, 0.009, z); });
    }
  }

  // `on` is 1 when the lights work and 0 in the blackout.
  // On a phone, small things far down the coach are left out.
  near(x) { for (const h of this.small ?? []) { if (h.parent !== this.root) this.small.delete(h); else h.children[0].visible = Math.abs(h.position.x - x) < 5.5; } }

  light(on) { this.materials.tube.color.setRGB(1, 0.97, 0.9).multiplyScalar(0.02 + on * 2.6); }
}
