// Small helpers shared by the train, the scenery and the passengers.
import * as THREE from '/vendor/three.module.js';
export { THREE };

const UP = new THREE.Vector3(0, 1, 0);
export const v = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Moves a value towards a target at the same speed whatever the frame rate.
export const ease = (from, to, rate, dt) => mix(from, to, 1 - Math.exp(-rate * dt));

// The same "random" countryside every time.
export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const paints = new Map();
export function paint(color, rough = 0.8, metal = 0) {
  const key = `${color}|${rough}|${metal}`;
  if (!paints.has(key)) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    m.userData.bake = `${rough}|${metal}`;
    paints.set(key, m);
  }
  return paints.get(key);
}
export function glow(color, strength = 1) {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) });
}

export function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, typeof material === 'object' ? material : paint(material));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
export const box = (w, h, d, color, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), color, x, y, z);
export const ball = (rx, ry, rz, color, x, y, z, detail = 18) => mesh(new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.7)).scale(rx, ry, rz), color, x, y, z);
export const tube = (r, h, color, x, y, z, sides = 12) => mesh(new THREE.CylinderGeometry(r, r, h, sides), color, x, y, z);

// A rounded limb of length `length`, starting at the origin and going up.
export function limbShape(ra, rb, length, sides = 14) {
  const points = [];
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; points.push(new THREE.Vector2(Math.max(1e-4, Math.sin(a) * ra), -Math.cos(a) * ra)); }
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; points.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * rb), length + Math.sin(a) * rb)); }
  return new THREE.LatheGeometry(points, sides);
}
export function limb(from, to, ra, rb, color, sides) {
  const m = mesh(limbShape(ra, rb, from.distanceTo(to), sides), color);
  m.position.copy(from);
  aim(m, from, to);
  return m;
}
const dir = new THREE.Vector3();
export function aim(object, from, to) {
  dir.subVectors(to, from).normalize();
  object.quaternion.setFromUnitVectors(UP, dir);
}

export function picture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Joins every plain-painted mesh in a group into one or two meshes, so phones draw far fewer pieces.
// Anything marked `live` keeps moving on its own and is left alone.
export function bake(group) {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const buckets = new Map();
  const visit = (node) => {
    for (const child of [...node.children]) {
      if (child.userData.live) continue;
      visit(child);
      const key = child.isMesh && !child.isInstancedMesh && child.material.userData.bake;
      if (!key || child.children.length) continue;
      const bucket = `${key}|${child.castShadow}`;
      if (!buckets.has(bucket)) buckets.set(bucket, []);
      buckets.get(bucket).push(child);
    }
  };
  visit(group);
  for (const [key, meshes] of buckets) {
    let vertices = 0; let indices = 0;
    for (const { geometry: g } of meshes) { vertices += g.attributes.position.count; indices += g.index ? g.index.count : g.attributes.position.count; }
    const position = new Float32Array(vertices * 3);
    const normal = new Float32Array(vertices * 3);
    const color = new Float32Array(vertices * 3);
    const index = new Uint32Array(indices);
    let at = 0; let i = 0;
    const p = new THREE.Vector3(); const matrix = new THREE.Matrix4(); const turn = new THREE.Matrix3();
    for (const m of meshes) {
      const g = m.geometry; const c = m.material.color; const count = g.attributes.position.count;
      matrix.multiplyMatrices(inverse, m.matrixWorld);
      turn.getNormalMatrix(matrix);
      const flip = matrix.determinant() < 0;
      for (let n = 0; n < count; n++) {
        p.fromBufferAttribute(g.attributes.position, n).applyMatrix4(matrix).toArray(position, (at + n) * 3);
        p.fromBufferAttribute(g.attributes.normal, n).applyMatrix3(turn).normalize().toArray(normal, (at + n) * 3);
        c.toArray(color, (at + n) * 3);
      }
      const total = g.index ? g.index.count : count;
      for (let n = 0; n < total; n += 3) {
        const [a, b, d] = [0, flip ? 2 : 1, flip ? 1 : 2].map((o) => at + (g.index ? g.index.getX(n + o) : n + o));
        index[i++] = a; index[i++] = b; index[i++] = d;
      }
      at += count;
      m.removeFromParent();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    const [rough, metal, shadow] = key.split('|');
    const joined = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: +rough, metalness: +metal }));
    joined.castShadow = shadow === 'true';
    joined.receiveShadow = true;
    group.add(joined);
  }
  return group;
}
