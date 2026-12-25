// The countryside, the station and the sky. The train stands still and all of this moves past it.
import { THREE, bake, ball, box, clamp, glow, limb, mesh, mix, paint, picture, seeded, tube, v } from './kit.js';
import { Person } from './people.js';

const RAIL = -1.25; // height of the ground below the coach floor
const CHUNK = 84;
const CHUNKS = 4;

const cone = (r, h, color, x, y, z, sides = 10) => mesh(new THREE.ConeGeometry(r, h, sides), color, x, y, z);

const props = {
  neem(g, x, z, r) {
    const h = 2.6 + r() * 2; const greens = ['#4f7d34', '#5f8f3a', '#3f6f35', '#7a9a3e'];
    g.add(limb(v(x, RAIL, z), v(x + r() * 0.4, RAIL + h, z), 0.2, 0.12, '#6a4a32', 7));
    for (let i = 0; i < 5; i++) g.add(ball(1.1 + r() * 0.8, 0.8 + r() * 0.6, 1.1 + r() * 0.6, greens[Math.floor(r() * 4)], x + (r() - 0.5) * 2, RAIL + h + (r() - 0.2) * 1.4, z + (r() - 0.5) * 1.6, 9));
  },
  palm(g, x, z, r) {
    const h = 5 + r() * 3; const lean = (r() - 0.5) * 1.6;
    g.add(limb(v(x, RAIL, z), v(x + lean * 0.4, RAIL + h * 0.55, z), 0.17, 0.13, '#8a6a4a', 7), limb(v(x + lean * 0.4, RAIL + h * 0.55, z), v(x + lean, RAIL + h, z), 0.13, 0.11, '#8a6a4a', 7));
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2 + r(); const out = 1.7 + r() * 0.5;
      const mid = v(x + lean + Math.cos(a) * out * 0.55, RAIL + h + 0.45, z + Math.sin(a) * out * 0.55);
      g.add(limb(v(x + lean, RAIL + h, z), mid, 0.1, 0.16, '#5d8a35', 5), limb(mid, v(x + lean + Math.cos(a) * out, RAIL + h - 0.45, z + Math.sin(a) * out), 0.16, 0.03, '#6c9a3c', 5));
    }
    for (let i = 0; i < 3; i++) g.add(ball(0.15, 0.17, 0.15, '#a9742c', x + lean + (i - 1) * 0.2, RAIL + h - 0.18, z + 0.15, 7));
  },
  hut(g, x, z, r) {
    const color = ['#d9793f', '#3f8fa8', '#e2b04a', '#c95f6e', '#7fae6b', '#ece4d2'][Math.floor(r() * 6)];
    const w = 3 + r() * 2;
    g.add(box(w, 2.2, 2.6, color, x, RAIL + 1.1, z), box(0.7, 1.5, 0.08, '#5d3a24', x - w * 0.18, RAIL + 0.75, z + 1.32), box(0.7, 0.6, 0.08, '#2c3a44', x + w * 0.24, RAIL + 1.3, z + 1.32));
    if (r() > 0.5) { const roof = cone(1, 1.3, '#9c5436', x, RAIL + 2.8, z, 4); roof.rotation.y = Math.PI / 4; roof.scale.set(w * 0.78, 1, 2.1); g.add(roof); }
    else { g.add(box(w + 0.2, 0.14, 2.8, '#cfc8ba', x, RAIL + 2.27, z), tube(0.42, 0.8, '#22282d', x + w * 0.2, RAIL + 2.75, z, 14)); for (let i = 0; i < 4; i++) g.add(box(0.5, 0.6, 0.02, ['#e0526a', '#f2c23c', '#4aa3d8', '#ffffff'][i], x - w * 0.36 + i * 0.6, RAIL + 2.75, z + 1.2)); }
  },
  temple(g, x, z) {
    g.add(box(4, 1.8, 4, '#f0dcc0', x, RAIL + 0.9, z));
    for (let i = 0; i < 6; i++) g.add(box(2.9 - i * 0.42, 0.72, 2.9 - i * 0.42, i % 2 ? '#e8935a' : '#f3ead8', x, RAIL + 2.15 + i * 0.7, z));
    g.add(ball(0.42, 0.3, 0.42, '#e3b23c', x, RAIL + 6.4, z, 10), tube(0.03, 1.4, '#8a6a3a', x, RAIL + 7.2, z), box(0.7, 0.4, 0.02, '#f0701e', x + 0.36, RAIL + 7.6, z), box(0.9, 1.4, 0.1, '#4b2a1a', x, RAIL + 0.75, z + 2.02));
  },
  tower(g, x, z) {
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(limb(v(x + a * 1.1, RAIL, z + b * 1.1), v(x + a * 0.8, RAIL + 6.4, z + b * 0.8), 0.11, 0.11, '#b9b4a8', 6));
    g.add(tube(1.6, 1.8, '#d7d2c4', x, RAIL + 7.2, z, 18), cone(1.75, 0.7, '#a8564a', x, RAIL + 8.4, z, 18), tube(1.62, 0.3, '#4a86ad', x, RAIL + 7.2, z, 18));
  },
  cow(g, x, z, r) {
    const color = r() > 0.4 ? '#f1ece0' : '#8a5a3a';
    g.add(ball(0.72, 0.4, 0.33, color, x, RAIL + 0.95, z, 12), ball(0.26, 0.2, 0.18, color, x + 0.86, RAIL + 1.15, z, 10), ball(0.2, 0.24, 0.16, color, x + 0.2, RAIL + 1.32, z, 10));
    for (const [a, b] of [[-0.45, -0.16], [-0.45, 0.16], [0.45, -0.16], [0.45, 0.16]]) g.add(tube(0.07, 0.75, color, x + a, RAIL + 0.38, z + b, 6));
    for (const s of [-1, 1]) g.add(limb(v(x + 0.86, RAIL + 1.3, z + s * 0.1), v(x + 0.95, RAIL + 1.55, z + s * 0.2), 0.035, 0.012, '#4b4038', 5));
  },
  hay(g, x, z) { g.add(ball(1.2, 1.3, 1.2, '#d3ac52', x, RAIL + 0.6, z, 12), cone(1.15, 1.1, '#c39a43', x, RAIL + 2.0, z, 12)); },
  board(g, x, z, r) {
    const hue = r() > 0.5; const y = RAIL + 3;
    for (const s of [-1, 1]) g.add(tube(0.07, 3, '#50565c', x + s * 1.5, RAIL + 1.5, z, 6));
    g.add(box(4.2, 1.9, 0.1, '#30363c', x, y + 0.6, z));
    const art = mesh(new THREE.PlaneGeometry(4, 1.7), new THREE.MeshStandardMaterial({ map: picture(512, 218, (c, w, h) => {
      c.fillStyle = hue ? '#c5261f' : '#136b5a'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff3cf'; c.textAlign = 'center';
      c.font = '800 76px system-ui, "Noto Sans Devanagari"'; c.fillText(hue ? 'चाय पियो' : 'सच बोलो', w / 2, 96); c.font = '700 40px system-ui'; c.fillText(hue ? 'मस्त जियो  •  ₹10 only' : 'वरना TTE आ जाएगा', w / 2, 166, w - 40);
    }) }), x, y + 0.6, z + 0.06);
    art.castShadow = false; g.add(art);
  },
};

function chunk(seed) {
  const r = seeded(seed); const g = new THREE.Group();
  const scatter = (count, kind, near, far) => { for (let i = 0; i < count; i++) { const side = r() < 0.72 ? -1 : 1; props[kind](g, (r() - 0.5) * CHUNK, side * mix(near, far, r() ** 1.4), r); } };
  scatter(15, 'neem', 13, 62); scatter(11, 'palm', 11, 52); scatter(5, 'hut', 16, 40); scatter(5, 'cow', 8, 18); scatter(3, 'hay', 11, 26);
  if (seed % 2) props.temple(g, (r() - 0.5) * 50, -27); else props.tower(g, (r() - 0.5) * 50, -30);
  props.board(g, (r() - 0.5) * 60, -10.5, r);
  // Low bushes along the track
  for (let i = 0; i < 46; i++) { const s = 0.25 + r() * 0.5; g.add(ball(s * 1.3, s, s, ['#6d8f3f', '#88983f', '#587a38'][Math.floor(r() * 3)], (r() - 0.5) * CHUNK, RAIL + s * 0.4, (r() < 0.75 ? -1 : 1) * (5.6 + r() * 4), 7)); }
  // Electric masts and wires
  for (let i = 0; i < 4; i++) {
    const x = -CHUNK / 2 + 10 + i * CHUNK / 4;
    g.add(box(0.16, 7.4, 0.16, '#8d959b', x, RAIL + 3.7, -4.1), limb(v(x, RAIL + 6.6, -4.1), v(x, RAIL + 6.2, 0.1), 0.045, 0.045, '#7b848a', 6), limb(v(x, RAIL + 5.4, -4.1), v(x, RAIL + 6.2, -0.6), 0.035, 0.035, '#7b848a', 6));
  }
  g.add(box(CHUNK, 0.025, 0.025, '#30363b', 0, RAIL + 6.05, 0), box(CHUNK, 0.025, 0.025, '#30363b', 0, RAIL + 6.9, 0));
  g.traverse((o) => { o.castShadow = false; });
  return bake(g);
}

const fields = () => {
  const r = seeded(7);
  return picture(1024, 1024, (c, w, h) => {
    c.fillStyle = '#93a552'; c.fillRect(0, 0, w, h);
    const colors = ['#a9b356', '#7f9c45', '#c7b25a', '#6f9146', '#b7bd62', '#98793f', '#8aa84c'];
    for (let x = 0; x < 4; x++) for (let y = 0; y < 8; y++) {
      c.fillStyle = colors[Math.floor(r() * colors.length)]; c.fillRect(x * 256 + 5, y * 128 + 5, 246, 118);
      c.fillStyle = '#0000001c'; for (let k = 0; k < 15; k++) c.fillRect(x * 256 + 5, y * 128 + 9 + k * 8, 246, 3);
    }
  });
};

// Morning at the platform, a golden afternoon of stories, dusk for the questions, night for the vote.
export const TIMES = {
  morning: { top: '#6fb1de', low: '#fbe3bd', sun: '#ffe2b0', sunPower: 3.0, sky: '#cfe4f2', earth: '#a58d68', fill: 1.35, lamp: 0.35, night: 0, stars: 0, rain: 0, sunAt: [-3.2, 4.4, -6] },
  dusk: { top: '#4b4a86', low: '#ff9a55', sun: '#ff9550', sunPower: 3.0, sky: '#c9a7b2', earth: '#8a5a45', fill: 1.25, lamp: 1.0, night: 0, stars: 0.1, rain: 0, sunAt: [-3.4, 2.5, -6] },
  storm: { top: '#060a1c', low: '#1b2442', sun: '#8fa8ff', sunPower: 0.5, sky: '#6d7cab', earth: '#33303c', fill: 0.92, lamp: 1.15, night: 0.6, stars: 0, rain: 1, sunAt: [2.6, 4.2, -6] },
  night: { top: '#0a1230', low: '#27345f', sun: '#8fa8ff', sunPower: 0.7, sky: '#5566a0', earth: '#2a2a3c', fill: 0.95, lamp: 1.1, night: 0.8, stars: 1, rain: 0, sunAt: [2.6, 4.2, -6] },
  // Dawn, when the case is closed.
  dawn: { top: '#6d86bd', low: '#ffc18a', sun: '#ffc07a', sunPower: 2.8, sky: '#d8c6cf', earth: '#94705a', fill: 1.3, lamp: 0.6, night: 0, stars: 0, rain: 0, sunAt: [-3.2, 3.2, -6] },
};

export class World {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.now = {}; this.flash = { value: 0 }; // lightning
    for (const [k, value] of Object.entries(TIMES.morning)) this.now[k] = typeof value === 'string' ? new THREE.Color(value) : Array.isArray(value) ? v(...value) : value;
    this.goal = TIMES.morning;

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: this.now.top }, low: { value: this.now.low }, flash: this.flash },
      vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 low; uniform float flash; varying float h; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(-0.02, 0.42, h)) + vec3(0.42, 0.47, 0.62) * flash, 1.0);\n#include <colorspace_fragment>\n}',
    }));
    this.sky.renderOrder = -10;
    scene.add(this.sky);
    scene.fog = new THREE.Fog('#fbe3bd', 45, 190);

    const r = seeded(3); const dots = [];
    for (let i = 0; i < 420; i++) { const a = r() * Math.PI * 2; const e = 0.06 + r() * 1.2; dots.push(Math.cos(a) * Math.cos(e) * 380, Math.sin(e) * 380, Math.sin(a) * Math.cos(e) * 380); }
    this.stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(dots, 3)), new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    scene.add(this.stars);
    this.moon = new THREE.Mesh(new THREE.CircleGeometry(13, 32), new THREE.MeshBasicMaterial({ color: '#fdf6dc', transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.moon.position.set(40, 78, -330); this.moon.lookAt(0, 0, 0); scene.add(this.moon);
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(17, 32), new THREE.MeshBasicMaterial({ color: '#fff0c0', transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.disc.position.set(-28, 32, -330); this.disc.lookAt(0, 0, 0); scene.add(this.disc);

    // Ground
    const map = fields(); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(12, 12);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(720, 720).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 1 }));
    this.ground.position.y = RAIL - 0.12; this.ground.receiveShadow = true; this.root.add(this.ground);
    const stones = picture(256, 64, (c) => { const s = seeded(9); c.fillStyle = '#9a8f80'; c.fillRect(0, 0, 256, 64); for (let i = 0; i < 900; i++) { c.fillStyle = ['#7f766a', '#b1a695', '#8d8375', '#c0b6a5'][i % 4]; c.fillRect(s() * 256, s() * 64, 4, 3); } });
    stones.wrapS = THREE.RepeatWrapping; stones.repeat.set(160, 1);
    this.stones = stones;
    this.root.add(Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(720, 4.4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: stones, roughness: 1 })), { receiveShadow: true }));
    this.root.children.at(-1).position.y = RAIL - 0.06;
    for (const z of [-0.84, 0.84]) this.root.add(box(720, 0.12, 0.07, paint('#8c8178', 0.35, 0.7), 0, RAIL, z));
    const river = mesh(new THREE.PlaneGeometry(720, 9).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6fa9b8', roughness: 0.15, metalness: 0.2 }), 0, RAIL - 0.05, -47);
    river.castShadow = false; this.root.add(river);

    // Far hills, moving slowly
    this.hills = new THREE.Group(); const h = seeded(21);
    for (let i = 0; i < 46; i++) {
      const back = i % 2; const side = i % 5 ? -1 : 1;
      this.hills.add(ball(24 + h() * 34, 7 + h() * (back ? 19 : 10), 14, back ? '#7f98a2' : '#7d9468', (h() - 0.5) * 560, RAIL - 2, side * (back ? 165 : 125), 14));
    }
    this.hills.traverse((o) => { o.castShadow = false; }); bake(this.hills); this.root.add(this.hills);

    this.chunks = Array.from({ length: CHUNKS }, (_, i) => { const c = chunk(i * 11 + 4); c.position.x = (i - 1.5) * CHUNK; this.root.add(c); return c; });
    this.lights = this.buildLights();
    this.rain = this.buildRain();
    this.buildStation();
    this.speed = 0; this.travelled = 0;
  }

  // Village lights, seen only after dark
  buildLights() {
    const r = seeded(5); const at = [];
    for (let i = 0; i < 90; i++) at.push((r() - 0.5) * CHUNK * CHUNKS, RAIL + 1 + r() * 2.5, -(20 + r() * 70));
    const points = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)), new THREE.PointsMaterial({ color: '#ffcf7a', size: 4, sizeAttenuation: false, transparent: true, opacity: 0, fog: false }));
    points.frustumCulled = false; this.root.add(points);
    return points;
  }

  // Streaks of rain just outside the window. Two copies of one block fall past in a loop.
  buildRain() {
    const r = seeded(17); const at = [];
    for (let i = 0; i < 260; i++) {
      const x = (r() - 0.5) * 7; const y = r() * 5; const z = -2.3 - r() * 5; const long = 0.16 + r() * 0.2;
      for (const up of [0, 5]) at.push(x, y + up, z, x + long * 0.75, y + up + long, z);
    }
    const rain = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)), new THREE.LineBasicMaterial({ color: '#c3d2ee', transparent: true, opacity: 0, fog: false, depthWrite: false }));
    rain.frustumCulled = false; this.root.add(rain);
    return rain;
  }

  buildStation() {
    const s = new THREE.Group(); const floor = -0.12;
    s.add(box(150, 1.2, 7.4, '#b3aa9b', 0, floor - 0.6, -6.6), box(150, 0.02, 0.35, '#f0cf3e', 0, floor + 0.012, -3.35));
    for (let i = -6; i <= 6; i++) s.add(tube(0.13, 3.5, '#2f6a86', i * 7 + 2.2, floor + 1.75, -7.4), tube(0.145, 0.5, '#e9e4d6', i * 7 + 2.2, floor + 0.25, -7.4));
    const roof = box(112, 0.12, 6, '#8e4a38', 0, floor + 3.55, -7); roof.rotation.x = 0.06; s.add(roof);
    s.add(box(150, 2.6, 0.2, '#e6cf9f', 0, floor + 1.3, -10.2), box(150, 0.5, 0.22, '#a5482f', 0, floor + 0.25, -10.18));
    // The chai stall
    s.add(box(2, 0.95, 0.8, '#1f7a6d', 2.55, floor + 0.47, -6.2), box(2.1, 0.05, 0.95, '#d9c7a2', 2.55, floor + 0.97, -6.2), box(2.3, 0.08, 1.3, '#d8432f', 2.55, floor + 2.45, -6.2));
    for (const x of [1.6, 3.5]) s.add(tube(0.03, 1.5, '#8f979c', x, floor + 1.7, -5.75));
    const steel = paint('#c9d1d5', 0.25, 0.8);
    s.add(ball(0.2, 0.17, 0.2, steel, 2.1, floor + 1.14, -6.1), tube(0.13, 0.22, steel, 2.6, floor + 1.1, -6.2));
    for (let i = 0; i < 6; i++) s.add(tube(0.03, 0.07, '#a65a2c', 2.95 + (i % 3) * 0.09, floor + 1.03, -5.95 - Math.floor(i / 3) * 0.1));
    for (let i = 0; i < 9; i++) s.add(ball(0.05, 0.12, 0.03, ['#f0c23b', '#d8432f', '#3a9b62', '#3f7fd0'][i % 4], 1.7 + i * 0.21, floor + 2.25, -5.6, 8));
    // Benches and luggage
    for (const x of [-4.2, -11, 9]) s.add(box(1.8, 0.06, 0.45, '#7a4a2d', x, floor + 0.45, -8.4), box(1.8, 0.4, 0.05, '#7a4a2d', x, floor + 0.75, -8.62), box(0.08, 0.45, 0.4, '#5a6268', x - 0.7, floor + 0.22, -8.4), box(0.08, 0.45, 0.4, '#5a6268', x + 0.7, floor + 0.22, -8.4));
    s.add(box(0.7, 0.45, 0.35, '#8b2f3d', -3.9, floor + 0.72, -8.35), box(0.5, 0.7, 0.3, '#2e5f8a', -5.6, floor + 0.35, -8.0));
    s.traverse((o) => { o.castShadow = false; }); bake(s);

    const board = mesh(new THREE.PlaneGeometry(2.1, 0.78), new THREE.MeshStandardMaterial({ roughness: 0.6, map: picture(1024, 380, (c, w, h) => {
      c.fillStyle = '#f7c81e'; c.fillRect(0, 0, w, h); c.fillStyle = '#14120c'; c.fillRect(0, 0, w, 8); c.fillRect(0, h - 8, w, 8); c.textAlign = 'center';
      c.font = '800 118px system-ui, "Noto Sans Devanagari"'; c.fillText('गपशप जंक्शन', w / 2, 128); c.font = '800 82px system-ui'; c.fillText('GUPSHUP JN', w / 2, 234); c.font = '800 76px system-ui, "Noto Sans Tamil"'; c.fillText('குப்ஷப் ஜங்ஷன்', w / 2, 336, w - 60);
    }) }), -0.78, floor + 1.72, -7.1);
    board.castShadow = false; s.add(board);
    s.add(tube(0.05, 2.1, '#5a6268', -1.75, floor + 1.05, -7.14), tube(0.05, 2.1, '#5a6268', 0.19, floor + 1.05, -7.14));
    this.chaiwala = new Person({ role: 'chai', standing: true });
    this.chaiwala.root.position.set(0.72, floor, -4.6);
    s.add(this.chaiwala.root);
    this.station = s; this.root.add(s);
  }

  arrive() { this.station.position.x = 0; this.station.visible = true; this.speed = 0; }

  // Jumps straight to the right time of day.
  settle() { this.jump = true; }

  update(dt, target) {
    this.speed = mix(this.speed, target, 1 - Math.exp(-dt * (target > this.speed ? 0.42 : 1.2)));
    if (this.speed < 0.01) this.speed = 0;
    const move = this.speed * dt;
    this.travelled += move;
    const wrap = (o, half) => { if (o.position.x < -half) o.position.x += half * 2; };
    for (const c of this.chunks) { c.position.x -= move; wrap(c, CHUNK * CHUNKS / 2); }
    this.lights.position.x = -(this.travelled * 0.7 % 60);
    this.hills.position.x = -40 * Math.sin(this.travelled * 0.0006);
    this.ground.material.map.offset.x = (this.travelled / 60) % 1;
    this.stones.offset.x = (this.travelled / 4.5) % 1;
    if (this.station.visible) { this.station.position.x -= move; if (this.station.position.x < -95) this.station.visible = false; }

    const k = this.jump ? 1 : 1 - Math.exp(-dt * 0.8); this.jump = false; const { now, goal } = this;
    for (const key of Object.keys(goal)) {
      if (now[key].isColor) now[key].lerp(new THREE.Color(goal[key]), k);
      else if (now[key].isVector3) now[key].lerp(v(...goal[key]), k);
      else now[key] = mix(now[key], goal[key], k);
    }
    this.scene.fog.color.copy(now.low);
    this.stars.material.opacity = clamp(now.stars * 0.9);
    this.rain.visible = now.rain > 0.02 && this.speed > 1; this.rain.material.opacity = now.rain * 0.5;
    this.fall = ((this.fall ?? 0) + dt * 9) % 5; this.rain.position.y = -1 - this.fall;
    this.flash.value = Math.max(0, this.flash.value - dt * 3.2);
    this.moon.material.opacity = clamp(now.night * 1.2);
    this.disc.material.opacity = clamp(1 - now.stars * 1.6) * 0.9;
    this.disc.material.color.copy(now.sun).lerp(new THREE.Color('#ffffff'), 0.25);
    this.lights.material.opacity = clamp((now.stars - 0.2) * 1.2);
  }
}
