// Small things that are built here instead of being loaded: papers, a bottle of poison and a coil of wire.
import { THREE, picture } from './kit.js';

const mesh = (geometry, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); return m; };
const matte = (color, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const scribble = (c, x, y, width, lines, gap, color) => { c.fillStyle = color; for (let i = 0; i < lines; i++) for (let at = x; at < x + width - (i % 3 === 2 ? width * 0.4 : (i * 37) % 60);) { const w = 14 + (at * 7 + i * 31) % 40; c.fillRect(at, y + i * gap, w, 4); at += w + 11; } };

function paper(w, h, color, draw, sheets = 1) {
  const g = new THREE.Group(); const page = picture(Math.round(w * 2000), Math.round(h * 2000), (c, x, y) => { c.fillStyle = color; c.fillRect(0, 0, x, y); draw(c, x, y); });
  for (let i = 0; i < sheets; i++) {
    const top = i === sheets - 1; const side = matte(color); const o = mesh(new THREE.BoxGeometry(w, 0.002, h), top ? [side, side, new THREE.MeshStandardMaterial({ map: page, roughness: 0.85 }), side, side, side] : side, 0, 0.001 + i * 0.0025, 0);
    o.rotation.y = top ? 0 : (i % 2 ? 0.05 : -0.06); g.add(o);
  }
  return g;
}
const heading = (c, text, x, y, size, color) => { c.fillStyle = color; c.font = `800 ${size}px system-ui`; c.textAlign = 'center'; c.fillText(text, x, y); };

export const made = {
  made_letter: () => paper(0.17, 0.235, '#efe4c8', (c, w) => scribble(c, 38, 60, w - 76, 11, 33, '#2a3c66'), 2),
  made_telegram: () => paper(0.22, 0.15, '#e6cf9c', (c, w) => { heading(c, 'TELEGRAM', w / 2, 58, 44, '#7c1a13'); c.fillRect(24, 78, w - 48, 4); scribble(c, 34, 112, w - 68, 5, 32, '#1f1c18'); }),
  made_fines: () => paper(0.15, 0.21, '#f0b9a8', (c, w) => { heading(c, 'FINE  ₹', w / 2, 62, 48, '#7c1a13'); c.fillRect(24, 84, w - 48, 4); scribble(c, 30, 124, w - 60, 8, 34, '#22314f'); }, 7),
  made_list: () => {
    const g = new THREE.Group(); const page = paper(0.2, 0.27, '#f5f0e0', (c, w, h) => { c.fillStyle = '#7c1a13'; c.fillRect(24, 30, w - 48, 34); c.strokeStyle = '#a9a18a'; c.lineWidth = 2; for (let y = 96; y < h - 20; y += 38) { c.beginPath(); c.moveTo(24, y); c.lineTo(w - 24, y); c.stroke(); } for (const x of [96, 280]) { c.beginPath(); c.moveTo(x, 80); c.lineTo(x, h - 24); c.stroke(); } scribble(c, 110, 108, 160, 11, 38, '#2a3c66'); scribble(c, 294, 108, 80, 11, 38, '#2a3c66'); scribble(c, 34, 108, 50, 11, 38, '#7c1a13'); }, 3);
    page.position.set(0, 0.005, 0.012); g.add(mesh(new THREE.BoxGeometry(0.23, 0.005, 0.32), matte('#8a5a30', 0.7), 0, 0.0025, 0), page, mesh(new THREE.BoxGeometry(0.1, 0.012, 0.03), matte('#c3c8ca', 0.3, 0.95), 0, 0.016, -0.135));
    return g;
  },
  made_poison: () => {
    const g = new THREE.Group(); const shape = [[0, 0], [0.034, 0], [0.037, 0.004], [0.037, 0.085], [0.033, 0.098], [0.014, 0.11], [0.013, 0.13], [0.016, 0.132], [0.016, 0.138]].map(([x, y]) => new THREE.Vector2(x, y));
    g.add(mesh(new THREE.LatheGeometry(shape, 28), new THREE.MeshPhysicalMaterial({ color: '#5a2c0c', roughness: 0.12, clearcoat: 1, side: THREE.DoubleSide })), mesh(new THREE.CylinderGeometry(0.012, 0.011, 0.02, 14), matte('#b08a5a'), 0, 0.144, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.0376, 0.0376, 0.052, 28, 1, true, -1.15, 2.3), new THREE.MeshStandardMaterial({ roughness: 0.8, map: picture(256, 170, (c) => { c.fillStyle = '#efe6cf'; c.fillRect(0, 0, 256, 170); c.strokeStyle = '#a51d18'; c.lineWidth = 9; c.strokeRect(8, 8, 240, 154); heading(c, 'ज़हर', 128, 76, 56, '#a51d18'); heading(c, 'POISON', 128, 136, 46, '#1c1a17'); }) }), 0, 0.046, 0));
    return g;
  },
  made_wire: () => {
    const g = new THREE.Group(); const copper = matte('#c9702e', 0.32, 0.9);
    for (let i = 0; i < 8; i++) { const r = mesh(new THREE.TorusGeometry(0.075 + (i * 7 % 5) * 0.0024, 0.0034, 6, 44), copper, (i % 3 - 1) * 0.003, 0.006 + i * 0.0052, (i % 2) * 0.003); r.rotation.x = Math.PI / 2 + (i % 3 - 1) * 0.05; g.add(r); }
    const end = new THREE.CatmullRomCurve3([[0.075, 0.03, 0], [0.11, 0.036, 0.03], [0.135, 0.02, 0.075], [0.15, 0.012, 0.11]].map((p) => new THREE.Vector3(...p)));
    g.add(mesh(new THREE.TubeGeometry(end, 16, 0.0034, 6), copper), mesh(new THREE.SphereGeometry(0.008, 10, 8), matte('#17130f'), 0.15, 0.012, 0.11));
    return g;
  },
};
