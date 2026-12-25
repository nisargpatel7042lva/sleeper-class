// Passengers, the TTE and the chaiwala. Everything is built from code, so there are no model files to load.
// A person faces +z. Their right hand is on the -x side.
import { THREE, aim, bake, ball, box, clamp, ease, limb, limbShape, mesh, mix, paint, picture, smooth, tube, v } from './kit.js';

const TAU = Math.PI * 2;
const HEAD = 1.22;

// ---- cloth patterns ----

const checks = (base, a, b) => picture(128, 128, (c) => {
  c.fillStyle = base; c.fillRect(0, 0, 128, 128);
  c.globalAlpha = 0.55; c.fillStyle = a; c.fillRect(0, 0, 40, 128); c.fillRect(0, 0, 128, 40);
  c.globalAlpha = 0.9; c.fillStyle = b; c.fillRect(82, 0, 6, 128); c.fillRect(0, 82, 128, 6);
});
const dots = (base, dot) => picture(128, 128, (c) => {
  c.fillStyle = base; c.fillRect(0, 0, 128, 128); c.fillStyle = dot;
  for (const [x, y] of [[32, 32], [96, 96]]) for (let i = 0; i < 6; i++) {
    c.beginPath(); c.arc(x + Math.cos(i / 6 * TAU) * 13, y + Math.sin(i / 6 * TAU) * 13, 4, 0, TAU); c.fill();
  }
});
const argyle = (base, a, b) => picture(128, 128, (c) => {
  c.fillStyle = base; c.fillRect(0, 0, 128, 128); c.fillStyle = a;
  c.beginPath(); c.moveTo(64, 0); c.lineTo(128, 64); c.lineTo(64, 128); c.lineTo(0, 64); c.fill();
  c.strokeStyle = b; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 0); c.lineTo(128, 128); c.moveTo(128, 0); c.lineTo(0, 128); c.stroke();
});
function cloth(texture, repeatX, repeatY) {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9 });
}

// ---- who can sit in the compartment ----

const LOOKS = {
  female: [
    { skin: '#b97a50', top: '#c2185b', sleeve: 'short', bottom: '#c2185b', skirt: true, saree: ['#c2185b', '#f2b632'], hair: '#17110f', style: 'bun', gajra: true, bindi: true, earrings: true, bangles: '#f2b632', lips: '#a33a3f' },
    { skin: '#c68a5e', top: '#e0a526', jacket: '#3f6187', sleeve: 'long', bottom: '#27374d', hair: '#22150f', style: 'long', glasses: '#2a2a2e', earrings: true, lips: '#a8524e' },
    { skin: '#9c6140', top: '#0f8a7e', sleeve: 'half', bottom: '#f1e4cf', kurta: true, dupatta: ['#e8552d', '#ffd9a0'], hair: '#120d0c', style: 'braid', bindi: true, bangles: '#e8552d', lips: '#8f3d3a' },
    { skin: '#c08a63', top: '#7b2d43', sleeve: 'long', bottom: '#efe6d8', skirt: true, saree: ['#efe6d8', '#7b2d43'], hair: '#d9d6d2', style: 'bun', glasses: '#6b4a2f', bindi: true, bangles: '#d8b04a', old: true, lips: '#9a5550' },
  ],
  male: [
    { skin: '#a86c45', map: () => cloth(checks('#f3ead9', '#c8442f', '#26415f'), 5, 3), top: '#d9785f', sleeve: 'half', bottom: '#5a4a3b', hair: '#15100e', style: 'parted', moustache: '#15100e', watch: true, lips: '#8d4b3e' },
    { skin: '#b57d55', map: () => cloth(argyle('#6d3b2e', '#c98b3b', '#efe0bf'), 5, 3), top: '#6d3b2e', under: '#eef0ea', sleeve: 'long', sleeveColor: '#eef0ea', bottom: '#6c6f73', hair: '#8d8a86', style: 'cap', capColor: '#7d2332', moustache: '#9b9893', belly: 1, old: true, watch: true, lips: '#94554a' },
    { skin: '#c08457', top: '#2f8f5b', sleeve: 'long', hood: true, bottom: '#31435e', hair: '#1c1310', style: 'curly', headphones: '#f4f4f4', lips: '#9a5548' },
    { skin: '#8a5637', top: '#ece3d0', sleeve: 'long', vest: '#28406b', kurta: true, bottom: '#ece3d0', hair: '#0f0b0a', style: 'parted', glasses: '#1d1d1f', beard: '#1a1210', lips: '#7c4036' },
  ],
  tte: { skin: '#b0764d', top: '#f4f2ec', jacket: '#1d2026', sleeve: 'long', sleeveColor: '#1d2026', bottom: '#e9e6dd', hair: '#4a4744', style: 'parted', moustache: '#5a5653', bigMoustache: true, glasses: '#c9a24b', tie: '#8f1d23', badge: true, belly: 0.7, old: true, watch: true, clipboard: true, lips: '#90493f' },
  chai: { skin: '#94603d', map: () => cloth(checks('#dfe7ef', '#7aa0c4', '#335577'), 5, 3), top: '#a9c0d6', sleeve: 'half', bottom: '#4b5564', hair: '#14100e', style: 'curly', moustache: '#14100e', scarf: '#d2452c', lips: '#7e4436' },
};

// ---- head ----

const skullWidth = (h) => 0.098 * (h < 0 ? 1 - 0.3 * h * h * (1 + 0.25 * -h) : 1 - 0.05 * h);
const skullDepth = (h) => 0.114 * (h < 0 ? 1 - 0.16 * h * h : 1);
const skullPush = (h) => (h < 0 ? 0.014 * h * h : 0);
function skull(d, size = 1, out = new THREE.Vector3()) {
  return out.set(d.x * skullWidth(d.y) * size, d.y * 0.13 * size, d.z * skullDepth(d.y) * size * (d.z > 0 ? 0.94 : 1) + (d.z > -0.2 ? skullPush(d.y) : 0));
}
// How far forward the face is at this height and distance from the middle.
function faceZ(x, y) {
  const h = clamp(y / 0.13, -0.98, 0.98);
  const across = x / skullWidth(h);
  return Math.sqrt(Math.max(0, 1 - h * h - across * across)) * skullDepth(h) * 0.94 + skullPush(h);
}
function shaped(size, detail = 34) {
  const g = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.75));
  const p = g.attributes.position; const d = new THREE.Vector3(); const out = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    const s = typeof size === 'function' ? size(d) : size;
    skull(d, s, out);
    p.setXYZ(i, out.x, out.y, out.z);
  }
  g.computeVertexNormals();
  return g;
}
const hairline = (z, front, back) => (z > 0 ? mix(-0.02, front, z ** 0.6) : mix(-0.02, back, (-z) ** 0.7));
function hairShell({ front = 0.62, back = -0.62, thick = 0.09, side = 0, bumps = 0, strands = 0.008 }) {
  return shaped((d) => {
    const line = hairline(d.z, front, back) + (d.z > 0 ? side * d.x * 0.25 : 0);
    const on = smooth(line - 0.03, line + 0.09, d.y);
    const lump = bumps * (Math.sin(d.x * 21 + d.y * 9) * Math.sin(d.z * 19 - d.y * 13) * 0.5 + 0.5);
    const angle = Math.atan2(d.x - side * 0.4, d.z);
    return mix(0.9, 1 + thick + lump + strands * Math.sin(angle * 40) + (side ? 0.05 * smooth(0.5, 1, d.y) : 0), on);
  }, bumps ? 56 : 44);
}

const eyeTextures = new Map();
function eyeMaterial(color) {
  if (!eyeTextures.has(color)) {
    eyeTextures.set(color, new THREE.MeshStandardMaterial({
      roughness: 0.18,
      map: picture(256, 128, (c) => {
        c.fillStyle = '#f7f3ec'; c.fillRect(0, 0, 256, 128);
        const disc = (r, fill) => { c.fillStyle = fill; c.beginPath(); c.arc(64, 64, r, 0, TAU); c.fill(); };
        disc(30, '#1a0f0a'); disc(27, color); disc(15, '#050303');
        c.fillStyle = '#ffffff'; c.beginPath(); c.arc(71, 56, 5, 0, TAU); c.fill();
      }),
    }));
  }
  return eyeTextures.get(color);
}

// Lips, teeth and the dark inside, reshaped every frame to follow the voice.
class Mouth {
  constructor(parent, lipColor) {
    this.n = 22;
    const { n } = this;
    const index = [];
    for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) {
      const a = r * n + i; const b = r * n + (i + 1) % n;
      index.push(a, a + n, b, b, a + n, b + n);
    }
    const lips = new THREE.BufferGeometry();
    lips.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3));
    lips.setIndex(index);
    const inside = new THREE.BufferGeometry();
    inside.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 3), 3));
    inside.setIndex(Array.from({ length: n }, (_, i) => [n, i, (i + 1) % n]).flat());
    this.lips = new THREE.Mesh(lips, new THREE.MeshStandardMaterial({ color: lipColor, roughness: 0.55, side: THREE.DoubleSide }));
    this.inside = new THREE.Mesh(inside, new THREE.MeshBasicMaterial({ color: '#3a1012', side: THREE.DoubleSide }));
    this.teeth = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 1), new THREE.MeshBasicMaterial({ color: '#efe9df' }));
    for (const part of [this.lips, this.inside, this.teeth]) { part.frustumCulled = false; part.userData.live = true; parent.add(part); }
    this.set(0, 0, 0.3);
  }
  // open 0..1, round -1 (wide "ee") .. 1 (small "oo"), smile -1..1
  set(open, round, smile) {
    const key = `${open.toFixed(2)}${round.toFixed(2)}${smile.toFixed(2)}`;
    if (key === this.key) return;
    this.key = key;
    const w = 0.0265 * (1 - 0.32 * round * (0.3 + open) + 0.14 * Math.max(0, smile));
    const h = 0.0006 + 0.0165 * open;
    const cy = -0.0665 - 0.006 * open;
    const { n } = this;
    const lips = this.lips.geometry.attributes.position; const inside = this.inside.geometry.attributes.position;
    const rings = [[0, 0, 0.0014], [0.0018, 0.003, 0.0046], [0.0034, 0.006, 0.0036], [0.0042, 0.008, -0.002]];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU; const c = Math.cos(a); const s = Math.sin(a);
      const corner = Math.abs(c) ** 3;
      rings.forEach(([dx, dy, dz], r) => {
        const x = c * (w + dx);
        const thick = dy * (1 - 0.72 * corner) * (s > 0 ? 0.85 : 1.1);
        const cupid = s > 0 ? -0.0016 * Math.exp(-((x / 0.006) ** 2)) * (r > 0 ? 1 : 0) : 0;
        const y = cy + s * h + Math.sign(s) * thick * Math.min(1, Math.abs(s) * 2.2) + smile * 0.011 * ((x / w) ** 2 - 0.25) + cupid;
        lips.setXYZ(r * n + i, x, y, faceZ(x, y) + dz);
        if (r === 0) inside.setXYZ(i, x, y, faceZ(x, y) + 0.0012);
      });
    }
    inside.setXYZ(n, 0, cy, faceZ(0, cy) + 0.0014);
    lips.needsUpdate = inside.needsUpdate = true;
    this.lips.geometry.computeVertexNormals();
    const show = clamp((open - 0.12) * 3);
    this.teeth.visible = show > 0.05;
    // A strip of upper teeth, bent to the curve of the face.
    const teeth = this.teeth.geometry.attributes.position; const tall = Math.min(0.0065, h * 0.7) * show;
    for (let i = 0; i < teeth.count; i++) {
      const x = ((i % 9) / 8 - 0.5) * w * 1.25; const edge = Math.sqrt(Math.max(0, 1 - (x / w) ** 2));
      const upper = cy + h * edge * 0.96 + smile * 0.011 * ((x / w) ** 2 - 0.25);
      const y = i < 9 ? upper : Math.max(cy - h * edge * 0.6, upper - tall);
      teeth.setXYZ(i, x, y, faceZ(x, y) + 0.0019);
    }
    teeth.needsUpdate = true;
  }
}

function buildHead(look) {
  const head = new THREE.Group();
  const skin = paint(look.skin, 0.62);
  const dark = new THREE.Color(look.skin).multiplyScalar(0.8).getStyle();
  head.add(mesh(shaped(1), skin));
  for (const side of [-1, 1]) {
    const ear = ball(0.012, 0.028, 0.02, look.skin, side * 0.098, 0.0, -0.004); ear.material = skin; ear.rotation.y = side * 0.35;
    head.add(ear, ball(0.005, 0.016, 0.011, dark, side * 0.106, 0.001, 0.0));
    if (look.earrings) head.add(ball(0.007, 0.011, 0.007, paint('#e8b23a', 0.3, 0.7), side * 0.103, -0.036, 0.004));
  }
  // Nose: bridge, tip and nostrils.
  head.add(limb(v(0, 0.018, faceZ(0, 0.018) - 0.004), v(0, -0.026, faceZ(0, -0.026) + 0.008), 0.0075, 0.0125, skin, 12));
  for (const side of [-1, 1]) head.add(ball(0.0085, 0.007, 0.009, skin, side * 0.0105, -0.031, faceZ(0.01, -0.031) + 0.004));
  if (look.old) for (const side of [-1, 1]) {
    head.add(limb(v(side * 0.03, -0.034, faceZ(0.03, -0.034) - 0.0012), v(side * 0.04, -0.062, faceZ(0.04, -0.062) - 0.0014), 0.0022, 0.0018, dark, 6));
  }

  const eyes = []; const lids = [];
  const eyeR = 0.0228;
  for (const side of [-1, 1]) {
    const x = side * 0.0375; const y = 0.013; const z = faceZ(x, y) - 0.0115;
    const eye = mesh(new THREE.SphereGeometry(eyeR, 20, 14), eyeMaterial(look.old ? '#4a2f1d' : '#3a2115'), x, y, z);
    eye.castShadow = false; eye.userData.live = true;
    const lid = mesh(new THREE.SphereGeometry(eyeR * 1.09, 20, 8, 0, TAU, 0, Math.PI / 2), skin, x, y, z);
    lid.userData.live = true;
    const lash = mesh(new THREE.TorusGeometry(eyeR * 1.09, 0.0016, 5, 18, Math.PI), paint('#120b09'));
    lash.rotation.x = Math.PI / 2; lash.castShadow = false;
    lid.add(lash);
    const lower = mesh(new THREE.SphereGeometry(eyeR * 1.07, 20, 8, 0, TAU, Math.PI / 2, Math.PI / 2), skin, x, y, z);
    lower.rotation.x = 0.5;
    head.add(eye, lid, lower);
    eyes.push(eye); lids.push(lid);
  }
  const brows = [-1, 1].map((side) => {
    const brow = new THREE.Group();
    const color = look.style === 'bun' && look.old ? '#a8a39d' : look.old ? '#6f6a66' : look.hair;
    const p = (x, y) => v(side * x, y, faceZ(x, 0.05 + y) + 0.0015);
    brow.add(limb(p(0.019, 0.003), p(0.038, 0.007), 0.0036, 0.0036, color, 8), limb(p(0.038, 0.007), p(0.058, 0.0), 0.0036, 0.0018, color, 8));
    brow.position.y = 0.048; brow.userData.live = true;
    head.add(bake(brow));
    return brow;
  });

  if (look.moustache) {
    const big = look.bigMoustache ? 1.45 : 1;
    for (const side of [-1, 1]) {
      const p = (x, y, out) => v(side * x, y, faceZ(x, y) + out);
      head.add(limb(p(0.003, -0.0475, 0.005), p(0.02, -0.05, 0.004), 0.0058 * big, 0.0062 * big, look.moustache, 10),
        limb(p(0.02, -0.05, 0.004), p(0.036 * (big > 1 ? 1.12 : 1), big > 1 ? -0.044 : -0.058, 0.002), 0.0062 * big, 0.002, look.moustache, 10));
    }
  }
  if (look.beard) head.add(mesh(shaped((d) => {
    const jaw = smooth(-0.12, -0.34, d.y + (d.z > 0.75 ? 0.32 * smooth(0.75, 0.95, d.z) : 0)) * smooth(-0.25, 0.1, d.z);
    return mix(0.93, 1.045, jaw);
  }, 48), look.beard));
  if (look.bindi) head.add(ball(0.0055, 0.0055, 0.002, '#b3122b', 0, 0.056, faceZ(0, 0.056) + 0.001, 12));
  if (look.glasses) {
    const frame = paint(look.glasses, 0.35, 0.3);
    for (const side of [-1, 1]) {
      const rim = mesh(new THREE.TorusGeometry(0.0285, 0.0026, 8, 28), frame, side * 0.038, 0.01, faceZ(0.03, 0.01) + 0.0135);
      rim.rotation.y = side * 0.16; rim.scale.y = 0.88;
      head.add(rim, limb(v(side * 0.066, 0.016, faceZ(0.03, 0.01) + 0.007), v(side * 0.1, 0.012, -0.005), 0.0022, 0.0022, frame, 6));
    }
    head.add(limb(v(-0.011, 0.014, faceZ(0, 0.01) + 0.014), v(0.011, 0.014, faceZ(0, 0.01) + 0.014), 0.0022, 0.0022, frame, 6));
  }

  const hair = paint(look.hair, 0.55);
  if (look.style === 'cap') {
    // The monkey cap: a knitted balaclava, as worn by every uncle below 24 degrees.
    const wool = paint(look.capColor, 0.95);
    head.add(mesh(shaped((d) => {
      const face = ((d.x / 0.68) ** 2 + ((d.y + 0.06) / 0.66) ** 2);
      const open = d.z > 0 ? smooth(1.16, 1.0, face) : 0;
      return mix(1.1 + 0.012 * Math.sin(Math.atan2(d.x, d.z) * 34), 0.9, open);
    }, 64), wool));
    head.add(ball(0.03, 0.028, 0.03, '#e9dfc8', 0, 0.155, -0.005));
  } else if (look.style === 'curly') head.add(mesh(hairShell({ thick: 0.17, bumps: 0.15, front: 0.56, back: -0.5 }), hair));
  else if (look.style === 'parted') head.add(mesh(hairShell({ thick: 0.085, side: 1, front: 0.6, back: -0.5 }), hair));
  else head.add(mesh(hairShell({ thick: 0.075, front: 0.7, back: -0.75, strands: 0.01 }), hair));
  if (look.style === 'bun') {
    head.add(ball(0.056, 0.052, 0.048, hair, 0, -0.005, -0.138));
    if (look.gajra) for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      head.add(ball(0.0125, 0.0125, 0.0125, '#fffaf0', Math.cos(a) * 0.055, -0.005 + Math.sin(a) * 0.052, -0.122, 8));
    }
  }
  if (look.style === 'long') {
    head.add(ball(0.098, 0.15, 0.052, hair, 0, -0.075, -0.075, 22));
    for (const side of [-1, 1]) head.add(limb(v(side * 0.088, 0.045, -0.02), v(side * 0.094, -0.165, 0.004), 0.027, 0.02, hair, 12));
  }
  if (look.style === 'braid') for (let i = 0; i < 9; i++) {
    const t = i / 8;
    head.add(ball(0.026 - t * 0.008, 0.024, 0.024 - t * 0.007, hair, 0.05 + 0.055 * Math.sin(t * 2.2), -0.07 - t * 0.27, mix(-0.09, 0.075, smooth(0, 0.55, t)), 12));
  }
  if (look.headphones) {
    // Worn round the neck, so the face stays clear.
    const band = mesh(new THREE.TorusGeometry(0.083, 0.008, 8, 24, Math.PI * 1.25), paint(look.headphones, 0.4), 0, -0.165, -0.005);
    band.rotation.set(Math.PI / 2 - 0.25, 0, -Math.PI * 1.125 + Math.PI / 2 * 2);
    head.add(band);
  }

  bake(head);
  const mouth = new Mouth(head, look.lips);
  head.scale.setScalar(HEAD);
  return { head, eyes, lids, brows, mouth };
}

// ---- body ----

const PROFILE = [[0, 0.005], [0.12, 0.0], [0.158, 0.04], [0.156, 0.12], [0.146, 0.22], [0.156, 0.32], [0.168, 0.4], [0.158, 0.45], [0.118, 0.488], [0.062, 0.512], [0.045, 0.53]];
function torsoShape(width, belly, puff = 1) {
  const curve = new THREE.SplineCurve(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)));
  const g = new THREE.LatheGeometry(curve.getPoints(36).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), puff > 1 ? 96 : 32);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i); let x = p.getX(i) * width * puff; let z = p.getZ(i) * 0.66 * puff;
    if (z > 0) z += belly * 0.085 * Math.exp(-(((y - 0.15) / 0.12) ** 2)) * (z / 0.1);
    x *= 1 + belly * 0.08;
    p.setXYZ(i, x, y, z);
  }
  // Depth and half-width at each height, for cutting an open jacket.
  const rows = curve.getPoints(36).length; const quarter = (g.parameters.segments / 4) * rows;
  g.userData.depth = Array.from({ length: rows }, (_, r) => p.getZ(r));
  g.userData.wide = Array.from({ length: rows }, (_, r) => Math.abs(p.getX(quarter + r)));
  g.computeVertexNormals();
  return g;
}
// The front surface of the chest, used to lay sarees, ties and badges on it.
function chestZ(x, y, width, belly) {
  let r = 0.05;
  for (let i = 1; i < PROFILE.length; i++) if (y <= PROFILE[i][1] && y >= PROFILE[i - 1][1]) r = mix(PROFILE[i - 1][0], PROFILE[i][0], (y - PROFILE[i - 1][1]) / (PROFILE[i][1] - PROFILE[i - 1][1] || 1));
  const across = clamp(x / (r * width), -0.98, 0.98);
  const z = Math.sqrt(1 - across * across) * r * 0.66;
  return z + belly * 0.085 * Math.exp(-(((y - 0.15) / 0.12) ** 2)) * (z / 0.1);
}
// A band of cloth lying on the chest from one point to another.
function sash(from, to, wide, color, width, belly, lift = 0.012, steps = 18) {
  const points = []; const index = [];
  const across = new THREE.Vector2(to[1] - from[1], from[0] - to[0]).normalize().multiplyScalar(wide / 2);
  for (let i = 0; i <= steps; i++) for (let j = 0; j <= 6; j++) {
    const t = i / steps; const s = j / 3 - 1;
    const x = mix(from[0], to[0], t) + across.x * s; const y = clamp(mix(from[1], to[1], t) + across.y * s, 0.01, 0.52);
    points.push(x, y, chestZ(x, y, width, belly) + lift + 0.003 * Math.sin(s * 9));
    if (i < steps && j < 6) { const a = i * 7 + j; index.push(a, a + 7, a + 1, a + 1, a + 7, a + 8); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.7, side: THREE.DoubleSide }));
  return m;
}

function buildTorso(look, width) {
  const torso = new THREE.Group();
  const belly = look.belly ?? 0;
  const skin = paint(look.skin, 0.62);
  const shape = torsoShape(width, belly);
  const shirt = look.map ? look.map() : paint(look.top, 0.85);
  torso.add(mesh(shape, shirt));
  torso.add(limb(v(0, 0.48, -0.004), v(0, 0.6, 0.008), 0.05, 0.047, skin));
  const front = (x, y, lift = 0) => v(x, y, chestZ(x, y, width, belly) + lift);

  if (look.jacket || look.vest) {
    // An open jacket: a slightly larger body with the middle of the front pressed in.
    const g = torsoShape(width, belly, 1.09); const p = g.attributes.position;
    const columns = 96; const rows = p.count / (columns + 1); const open = 7;
    for (let c = 0; c <= columns; c++) {
      const away = Math.min(c, columns - c); // columns from the middle of the front
      if (away > columns / 4) continue;
      const side = c > columns / 2 ? -1 : 1;
      for (let r = 0; r < rows; r++) {
        const at = c * rows + r; const y = p.getY(at);
        const mid = r; // the front-centre column holds the full depth at this height
        const depth = Math.max(1e-3, g.userData.depth[mid]); const wide = Math.max(1e-3, g.userData.wide[mid]);
        const edge = Math.asin(clamp(((look.jacket ? 0.05 : 0.022) + Math.max(0, y - 0.25) * (look.vest ? 0.09 : 0.16)) / wide, 0, 0.9));
        const angle = away <= open ? edge * away / open : mix(edge, Math.PI / 2, (away - open) / (columns / 4 - open));
        p.setXYZ(at, side * Math.sin(angle) * wide, Math.min(y, 0.5), Math.cos(angle) * depth * (away <= open ? 0.8 : 1));
      }
    }
    g.computeVertexNormals();
    torso.add(mesh(g, paint(look.jacket ?? look.vest, 0.85)));
    if (look.jacket && look.sleeveColor) for (const side of [-1, 1]) torso.add(limb(front(side * 0.035, 0.485, 0.022), front(side * 0.055, 0.27, 0.024), 0.013, 0.008, '#2a2e36', 8));
    if (look.vest) for (let i = 0; i < 4; i++) torso.add(ball(0.007, 0.007, 0.004, paint('#d9b24c', 0.3, 0.6), 0.03, 0.12 + i * 0.075, chestZ(0.03, 0.12 + i * 0.075, width, belly) + 0.013, 8));
  }
  if (look.saree) {
    const [main, border] = look.saree;
    torso.add(sash([0.115, 0.485], [-0.105, 0.1], 0.17, main, width, belly, 0.014), sash([0.056, 0.487], [-0.16, 0.12], 0.03, border, width, belly, 0.019));
    torso.add(limb(v(0.115, 0.485, -0.02), v(0.13, 0.05, -0.115), 0.058, 0.075, main));
  }
  if (look.dupatta) {
    const [main, border] = look.dupatta;
    const map = cloth(dots(main, border), 0.09, 0.09);
    const arc = mesh(new THREE.TorusGeometry(0.108, 0.03, 10, 30, Math.PI), map, 0, 0.475, -0.005);
    arc.rotation.set(Math.PI / 2 + 0.5, 0, Math.PI); arc.scale.set(1.1, 0.95, 1);
    arc.material = paint(main, 0.8);
    torso.add(arc);
    for (const side of [-1, 1]) torso.add(limb(v(side * 0.122, 0.468, -0.02), v(side * 0.128, 0.16, 0.09), 0.036, 0.03, main), ball(0.034, 0.012, 0.03, border, side * 0.128, 0.145, 0.092));
  }
  if (look.hood) {
    const hood = mesh(new THREE.TorusGeometry(0.078, 0.036, 12, 26), paint(look.top, 0.9), 0, 0.515, -0.022);
    hood.rotation.x = Math.PI / 2 - 0.45; hood.scale.set(1, 1.15, 1);
    torso.add(hood);
    for (const side of [-1, 1]) torso.add(limb(front(side * 0.03, 0.46, 0.012), front(side * 0.032, 0.31, 0.006), 0.0035, 0.0035, '#f3efe6', 6));
    torso.add(ball(0.09, 0.05, 0.03, new THREE.Color(look.top).multiplyScalar(0.88).getStyle(), 0, 0.12, chestZ(0, 0.12, width, belly) - 0.008));
  }
  const collar = look.under ?? (look.sleeve !== 'long' || look.jacket || look.vest ? look.top : null);
  if (collar && !look.saree && !look.dupatta && !look.hood) for (const side of [-1, 1]) {
    const flap = box(0.055, 0.03, 0.01, collar, side * 0.036, 0.507, 0.052); flap.rotation.set(-0.7, side * 0.45, side * -0.62);
    torso.add(flap);
  }
  if (look.under) torso.add(ball(0.05, 0.045, 0.012, look.under, 0, 0.475, chestZ(0, 0.475, width, belly) + 0.004));
  if (look.tie) torso.add(limb(front(0, 0.485, 0.014), front(0, 0.47, 0.016), 0.014, 0.012, look.tie, 8), limb(front(0, 0.455, 0.012), front(0, 0.22, 0.014), 0.009, 0.019, look.tie, 8));
  if (look.badge) {
    torso.add(box(0.062, 0.02, 0.005, paint('#e6bd4b', 0.3, 0.7), 0.092, 0.36, chestZ(0.092, 0.36, width, belly) + 0.022));
    const plate = mesh(new THREE.PlaneGeometry(0.058, 0.017), new THREE.MeshStandardMaterial({ roughness: 0.4, map: picture(128, 38, (c) => { c.fillStyle = '#e6bd4b'; c.fillRect(0, 0, 128, 38); c.fillStyle = '#1b1206'; c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.fillText('T T E', 64, 30); }) }), 0.092, 0.36, chestZ(0.092, 0.36, width, belly) + 0.0255);
    torso.add(plate);
  }
  if (look.scarf) torso.add(limb(v(-0.1, 0.49, 0.0), v(0.1, 0.49, 0.0), 0.035, 0.035, look.scarf), limb(v(0.08, 0.48, 0.05), v(0.07, 0.24, 0.12), 0.03, 0.026, look.scarf));
  return bake(torso);
}

function seatedLegs(look, width) {
  const legs = new THREE.Group();
  const shoe = look.skirt || look.kurta ? '#6b4128' : look.old ? '#2a2320' : '#e9e6e0';
  for (const side of [-1, 1]) {
    const hip = v(side * 0.078, 0.055, 0.02); const knee = v(side * 0.1, 0.075, 0.41); const ankle = v(side * 0.1, -0.385, 0.42);
    legs.add(limb(hip, knee, 0.078, 0.06, look.bottom), limb(knee, ankle, 0.058, 0.042, look.bottom));
    legs.add(ball(0.044, 0.036, 0.1, shoe, side * 0.102, -0.42, 0.465));
    if (!look.skirt && !look.kurta) legs.add(ball(0.046, 0.016, 0.104, '#3a3532', side * 0.102, -0.442, 0.465));
  }
  if (look.skirt) {
    legs.add(limb(v(0, 0.06, 0.06), v(0, 0.075, 0.38), 0.125, 0.085, look.bottom), limb(v(0, 0.05, 0.4), v(0, -0.36, 0.42), 0.095, 0.1, look.bottom));
    for (const side of [-1, 1]) legs.add(limb(v(side * 0.07, 0.05, 0.42), v(side * 0.09, -0.37, 0.43), 0.075, 0.07, look.bottom));
    if (look.saree) legs.add(tube(0.17, 0.035, look.saree[1], 0, -0.375, 0.42, 24));
  } else if (look.kurta) {
    // The kurta falls over the lap, almost to the knees.
    legs.add(limb(v(0, 0.07, 0.03), v(0, 0.075, 0.27), 0.12, 0.11, look.top, 24));
    for (const side of [-1, 1]) legs.add(limb(v(side * 0.08, 0.06, 0.03), v(side * 0.1, 0.077, 0.3), 0.093, 0.082, look.top, 20));
  }
  return bake(legs);
}
function standingLegs(look) {
  const legs = new THREE.Group();
  for (const side of [-1, 1]) {
    legs.add(limb(v(side * 0.072, 0.06, 0), v(side * 0.085, -0.78, 0), 0.092, 0.066, look.bottom, 18));
    legs.add(ball(0.045, 0.036, 0.105, '#17130f', side * 0.092, -0.845, 0.04));
  }
  return bake(legs);
}

function buildHand(look, side) {
  const hand = new THREE.Group();
  const skin = paint(look.skin, 0.62);
  hand.add(ball(0.033, 0.042, 0.016, skin, 0, 0.034, 0, 14));
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.0145; const long = [0.036, 0.043, 0.04, 0.03][i];
    hand.add(limb(v(x, 0.062, 0), v(x * 1.15, 0.062 + long, 0.008), 0.0082, 0.0068, skin, 8));
  }
  hand.add(limb(v(side * 0.024, 0.024, 0.004), v(side * 0.05, 0.056, 0.014), 0.0105, 0.0078, skin, 8));
  return bake(hand);
}

// Two bones and an elbow: put the hand anywhere and the arm follows.
class Arm {
  constructor(torso, look, side, width) {
    this.side = side;
    this.shoulder = v(side * 0.163 * width, 0.436, -0.004);
    this.a = 0.265; this.b = 0.235;
    this.hand = v(side * 0.1, 0.1, 0.3); // where it is now
    this.goal = this.hand.clone();
    const sleeve = paint(look.sleeveColor ?? look.jacket ?? look.top, 0.85);
    const skin = paint(look.skin, 0.62);
    this.upper = new THREE.Group(); this.lower = new THREE.Group();
    const reach = { long: 1, half: 0.72, short: 0.5 }[look.sleeve];
    this.upper.add(mesh(limbShape(0.044, 0.036, this.a), look.sleeve === 'long' ? sleeve : skin));
    if (look.sleeve !== 'long') this.upper.add(mesh(limbShape(0.053, 0.048, this.a * reach), sleeve));
    this.lower.add(mesh(limbShape(0.037, 0.026, this.b), look.sleeve === 'long' ? sleeve : skin));
    if (look.sleeve === 'long') this.lower.add(tube(0.031, 0.018, new THREE.Color(look.sleeveColor ?? look.jacket ?? look.top).multiplyScalar(0.85).getStyle(), 0, this.b - 0.005, 0));
    if (look.bangles) for (let i = 0; i < 4; i++) { const b = mesh(new THREE.TorusGeometry(0.031, 0.0032, 6, 20), paint(look.bangles, 0.3, 0.5), 0, this.b - 0.012 - i * 0.011, 0); b.rotation.x = Math.PI / 2; this.lower.add(b); }
    if (look.watch && side > 0) this.lower.add(tube(0.032, 0.02, paint('#2b2622', 0.4), 0, this.b - 0.026, 0), ball(0.016, 0.016, 0.008, paint('#e8e2d2', 0.2, 0.5), 0, this.b - 0.026, 0.032));
    bake(this.upper); bake(this.lower);
    this.palm = buildHand(look, -side);
    this.palm.position.y = this.b + 0.01;
    this.lower.add(this.palm);
    this.upper.position.copy(this.shoulder);
    torso.add(this.upper, this.lower);
    this.elbow = v(0, 0, 0); this.pole = v(0, 0, 0); this.to = v(0, 0, 0);
  }
  update(dt, speed = 9) {
    for (const k of ['x', 'y', 'z']) this.hand[k] = ease(this.hand[k], this.goal[k], speed, dt);
    const { shoulder, elbow, pole, to, a, b } = this;
    to.subVectors(this.hand, shoulder);
    const d = clamp(to.length(), 0.08, a + b - 0.004);
    to.normalize();
    pole.set(this.side * 0.75, -1, -0.45);
    pole.addScaledVector(to, -pole.dot(to)).normalize();
    const along = (a * a - b * b + d * d) / (2 * d);
    elbow.copy(shoulder).addScaledVector(to, along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
    aim(this.upper, shoulder, elbow);
    this.lower.position.copy(elbow);
    aim(this.lower, elbow, to.multiplyScalar(d).add(shoulder));
  }
}

function chaiGlass() {
  const glass = new THREE.Group();
  glass.add(mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.062, 12), paint('#a8562a', 0.25), 0, 0.031, 0), mesh(new THREE.CylinderGeometry(0.0265, 0.025, 0.016, 12), new THREE.MeshStandardMaterial({ color: '#e9f1f3', transparent: true, opacity: 0.45, roughness: 0.1 }), 0, 0.068, 0));
  return glass;
}

// ---- the whole person ----

const scratch = new THREE.Vector3(); const scratch2 = new THREE.Vector3();
export class Person {
  constructor({ look = 0, voice = 'male', standing = false, role }) {
    const style = role ? LOOKS[role] : LOOKS[voice === 'female' ? 'female' : 'male'][look % 4];
    const female = !role && voice === 'female';
    const width = female ? 0.88 : 1.03;
    this.standing = standing;
    this.root = new THREE.Group();
    this.hips = new THREE.Group();
    this.hips.position.y = standing ? 0.885 : 0.5;
    this.torso = buildTorso(style, width);
    const built = buildHead(style);
    Object.assign(this, built);
    this.neck = new THREE.Group();
    this.neck.position.set(0, 0.575, 0.006);
    this.head.position.y = 0.145;
    this.neck.add(this.head);
    this.torso.add(this.neck);
    this.right = new Arm(this.torso, style, -1, width);
    this.left = new Arm(this.torso, style, 1, width);
    this.hips.add(this.torso, standing ? standingLegs(style) : seatedLegs(style, width));
    this.root.add(this.hips);
    this.chai = chaiGlass(); this.chai.visible = false; this.chai.position.set(0.012, 0.055, 0.03); this.chai.rotation.x = -1.35;
    this.right.palm.add(this.chai);
    if (style.clipboard) {
      const board = new THREE.Group();
      board.add(box(0.17, 0.23, 0.008, '#7a4d2a'), box(0.15, 0.2, 0.003, '#fbf8ee', 0, -0.006, 0.006), box(0.06, 0.02, 0.014, paint('#b9bec4', 0.3, 0.7), 0, 0.105, 0.006));
      for (let i = 0; i < 7; i++) board.add(box(0.12, 0.003, 0.001, '#8b93a1', 0, 0.06 - i * 0.022, 0.008));
      bake(board); board.position.set(-0.02, 0.09, 0.03); board.rotation.set(-0.5, 0, 0.2);
      this.left.palm.add(board);
      this.clipboard = true;
    }
    this.phase = Math.random() * 100;
    this.t = this.phase;
    this.blinkIn = 1 + Math.random() * 3; this.blink = 0;
    this.look = v(0, 1.2, 1); this.lookGoal = v(0, 1.2, 1);
    this.open = 0; this.round = 0; this.smile = style.old ? 0.15 : 0.35; this.brow = 0;
    this.talk = 0; this.level = null; this.act = null; this.actLeft = 0; this.mood = 'idle';
    this.lean = 0; this.twist = 0; this.yaw = 0; this.pitch = 0;
  }
  // Give a function that returns how loud the voice is right now, or null when they stop.
  speak(level) { this.level = level; this.gesture = 0; }
  do(act, seconds) { this.act = act; this.actLeft = seconds; }
  lookAt(worldPoint) { this.lookGoal.copy(worldPoint); }
  pointAt(worldPoint) { this.pointing = worldPoint ? worldPoint.clone() : null; }
  headPoint(out = new THREE.Vector3()) { return this.head.getWorldPosition(out); }

  update(dt, sway) {
    this.t += dt;
    const { t } = this;
    if (this.actLeft > 0 && (this.actLeft -= dt) <= 0) this.act = null;
    const heard = this.level ? this.level() : null;
    const loud = heard?.loud ?? 0;
    this.talk = ease(this.talk, this.level ? 1 : 0, 5, dt);
    this.open = ease(this.open, this.act === 'laugh' ? 0.55 + 0.35 * Math.abs(Math.sin(t * 13)) : this.act === 'gasp' ? 0.75 : loud, 26, dt);
    this.round = ease(this.round, this.act === 'gasp' ? 0.9 : heard?.round ?? 0, 14, dt);

    // Face
    const act = this.act;
    const smileGoal = act === 'laugh' ? 1 : act === 'doubt' ? -0.5 : this.mood === 'happy' ? 0.9 : this.mood === 'caught' ? -0.55 : 0.3;
    this.smile = ease(this.smile, smileGoal, 5, dt);
    this.mouth.set(clamp(this.open), this.round, this.smile);
    this.blinkIn -= dt;
    if (this.blinkIn < 0) { this.blink = 1; this.blinkIn = 1.6 + Math.random() * 3.6; }
    this.blink = Math.max(0, this.blink - dt * 7);
    const closed = Math.max(Math.sin(this.blink * Math.PI), act === 'laugh' ? 0.72 : 0, this.mood === 'caught' ? 0.25 : 0);
    const browGoal = act === 'gasp' ? 1.9 : act === 'doubt' ? 1 : this.talk * (0.25 + 0.5 * Math.sin(t * 1.7) * Math.sin(t * 0.9)) + (act === 'laugh' ? 0.4 : 0);
    this.brow = ease(this.brow, browGoal, 8, dt);
    this.brows[0].position.y = 0.048 + this.brow * (act === 'doubt' ? -0.004 : 0.007);
    this.brows[1].position.y = 0.048 + this.brow * (act === 'doubt' ? 0.013 : 0.007);
    const worried = this.mood === 'caught' ? 0.28 : 0;
    this.brows[0].rotation.z = act === 'doubt' ? -0.12 : worried * 0.5; this.brows[1].rotation.z = -worried * 0.5;

    // Look at whoever is talking: the eyes arrive first, then the head, then the shoulders.
    this.look.lerp(this.lookGoal, 1 - Math.exp(-6 * dt));
    this.neck.updateWorldMatrix(true, false);
    const local = this.torso.worldToLocal(scratch.copy(this.look)).sub(this.neck.position); local.y -= 0.15;
    const yaw = clamp(Math.atan2(local.x, Math.max(0.05, local.z)), -1.25, 1.25);
    const pitch = clamp(-Math.atan2(local.y, Math.hypot(local.x, local.z)), -0.5, 0.5);
    this.yaw = ease(this.yaw, yaw * (this.standing ? 0.8 : 0.52), 5, dt); this.pitch = ease(this.pitch, pitch * 0.7, 5, dt);
    const nod = this.talk * (0.05 * Math.sin(t * 3.1) + 0.06 * loud) + (act === 'laugh' ? 0.12 * Math.sin(t * 13) - 0.18 : 0) + (this.mood === 'caught' ? 0.32 : 0);
    this.neck.rotation.set(this.pitch + nod + 0.012 * Math.sin(t * 0.9), this.yaw, this.talk * 0.07 * Math.sin(t * 2.3) + (act === 'doubt' ? 0.16 : 0) - sway.roll * 1.6 + 0.02 * Math.sin(t * 0.6));
    for (const [i, eye] of this.eyes.entries()) {
      eye.rotation.set(clamp(pitch - this.pitch, -0.35, 0.35), clamp((yaw - this.yaw) * 0.9, -0.44, 0.44) + 0.02 * Math.sin(t * 2.7), 0);
      this.lids[i].rotation.x = mix(-0.5 + clamp(pitch, -0.3, 0.3) * 0.4 - this.brow * 0.08, 0.52, closed);
    }

    // Body
    this.lean = ease(this.lean, this.level ? 0.13 : act === 'laugh' ? 0.1 + 0.05 * Math.sin(t * 13) : act === 'doubt' ? 0.12 : act === 'gasp' ? -0.1 : 0.015, act === 'gasp' ? 9 : 3.5, dt);
    this.twist = ease(this.twist, yaw * 0.14, 2.5, dt);
    this.torso.rotation.set(this.standing ? this.lean * 0.5 : this.lean, this.twist, sway.roll * 1.2 + 0.012 * Math.sin(t * 1.1));
    const breath = 1 + 0.008 * Math.sin(t * 1.9);
    this.torso.scale.set(1, 1, breath);
    this.torso.position.y = act === 'laugh' ? 0.008 * Math.abs(Math.sin(t * 13)) : 0;

    this.hands(dt, loud);
  }

  hands(dt, loud) {
    const { t, act, left, right } = this;
    const rest = this.standing ? [[-0.2, -0.02, 0.1], [0.12, 0.2, 0.26]] : [[-0.105, 0.135, 0.27], [0.105, 0.135, 0.29]];
    let r = [...rest[0]]; let l = [...rest[1]];
    let speed = 7;
    if (this.talk > 0.05) {
      // Nobody in this compartment talks without their hands.
      const k = this.talk; const wave = (f, o) => Math.sin(t * f + o + this.phase);
      const big = 0.6 + 0.8 * loud;
      r = [mix(r[0], -0.19 + 0.09 * wave(2.1, 0) * big, k), mix(r[1], 0.29 + 0.1 * wave(2.9, 1) * big, k), mix(r[2], 0.33 + 0.06 * wave(1.7, 2), k)];
      const both = smooth(-0.2, 0.5, Math.sin(t * 0.55 + this.phase)) * k * (this.clipboard ? 0 : 1);
      l = [mix(l[0], 0.19 + 0.08 * wave(2.3, 3) * big, both), mix(l[1], 0.28 + 0.09 * wave(2.6, 4) * big, both), mix(l[2], 0.33 + 0.05 * wave(1.9, 5), both)];
    }
    if (act === 'clap') { const gap = 0.02 + 0.075 * Math.abs(Math.sin(t * 15)); r = [-gap, 0.32, 0.33]; l = [gap, 0.32, 0.33]; speed = 30; }
    if (act === 'laugh') { r = [-0.05, 0.16, 0.2]; l = this.standing ? l : [0.13, 0.14, 0.3]; }
    if (act === 'gasp') { r = [-0.1, 0.4, 0.2]; l = this.standing ? l : [0.1, 0.4, 0.2]; speed = 14; }
    if (act === 'doubt') { r = [-0.035, 0.52, 0.17]; speed = 9; }
    if (act === 'chai') { const sip = smooth(0.2, 0.9, Math.sin(this.actLeft * 1.5)); r = [mix(-0.12, -0.05, sip), mix(0.28, 0.5, sip), mix(0.3, 0.2, sip)]; speed = 6; }
    if (this.pointing && !act) {
      const p = this.torso.worldToLocal(scratch2.copy(this.pointing)).sub(right.shoulder).normalize().multiplyScalar(0.47).add(right.shoulder);
      r = [p.x, p.y, p.z];
    }
    if (this.mood === 'caught' && !act) { r = [-0.03, 0.2, 0.2]; l = [0.03, 0.19, 0.22]; }
    this.chai.visible = act === 'chai';
    right.goal.set(...r); left.goal.set(...l);
    right.update(dt, speed); left.update(dt, speed);
  }
}
