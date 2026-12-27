// Small helpers shared by the train, the scenery and the passengers.
import * as THREE from '/vendor/three.module.js';
import { GLTFLoader } from '/vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '/vendor/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from '/vendor/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from '/vendor/addons/geometries/RoundedBoxGeometry.js';
import { again } from '../again.js';
export { THREE };

export const isPhone = matchMedia('(pointer: coarse)').matches;
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const files = new Map();
// Loads a ready-made model once, however often it is used.
export function model(path) {
  if (!files.has(path)) files.set(path, again(() => gltf.loadAsync(`/models/${path}.glb`)).then(lighten));
  return files.get(path);
}
// Real glass makes the whole train be drawn twice in every frame, and see-through hair is set up again each time it is drawn.
function lighten(file) {
  file.scene.traverse((o) => {
    if (!o.isMesh) return;
    const list = [o.material].flat().map((m) => {
      if (m.transmission) { m.transmission = 0; m.opacity = 0.16; m.transparent = true; m.depthWrite = false; }
      m.forceSinglePass = true;
      return isPhone && m.isMeshPhysicalMaterial ? new THREE.MeshStandardMaterial().copy(m) : m;
    });
    o.material = Array.isArray(o.material) ? list : list[0];
  });
  return file;
}
// Lets the graphics chip get new things ready in the background, so the picture never freezes when they appear.
let getReady = null;
export const readyWith = (fn) => { getReady = fn; };
export const warm = (object) => getReady?.(object);
// The light inside the coach, photographed once: every pixel is the square root of its brightness, up to 8.
export async function coachLight() {
  const { image } = await again(() => textures.loadAsync('/models/surfaces/coach_light.webp')); const { width: w, height: h } = image;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const ink = c.getContext('2d', { willReadFrequently: true }); ink.drawImage(image, 0, 0);
  const from = ink.getImageData(0, 0, w, h).data; const to = new Uint16Array(from.length); for (let i = 0; i < from.length; i++) to[i] = THREE.DataUtils.toHalfFloat(i % 4 === 3 ? 1 : (from[i] / 255) ** 2 * 8);
  const t = new THREE.DataTexture(to, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

const textures = new THREE.TextureLoader();
const texture = (name, color) => {
  const t = new THREE.Texture();
  again(() => textures.loadAsync(`/models/surfaces/${name}.webp`)).then((got) => { t.image = got.image; t.needsUpdate = true; }).catch((err) => console.warn('surface', name, err));
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = isPhone ? 2 : 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
// A photographed surface. `color` tints it, `photo: false` keeps only its bumps and shine.
export function surface(name, { color = '#ffffff', photo = true, rough = 1, metal = 1, bump = 1 } = {}) {
  const arm = texture(`${name}_arm`);
  return new THREE.MeshStandardMaterial({ color, map: photo ? texture(`${name}_Diffuse`, true) : null, normalMap: texture(`${name}_nor_gl`), normalScale: new THREE.Vector2(bump, bump), roughnessMap: arm, metalnessMap: arm, roughness: rough, metalness: metal });
}

// Collects boxes and joins everything that shares a material into one mesh.
export class Builder {
  constructor() { this.parts = new Map(); }
  add(material, geometry, x = 0, y = 0, z = 0, turn) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (turn) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(turn));
    g.translate(x, y, z);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(g);
  }
  // `tile` is how many metres one repeat of the picture covers.
  box(material, w, h, d, x, y, z, { tile = 1, round = 0, turn } = {}) {
    if (isPhone && Math.min(w, h, d) < 0.07) round = 0; // too thin to see its round edges on a small screen
    let g = round ? new RoundedBoxGeometry(w, h, d, Math.max(w, h, d) > 0.5 && !isPhone ? 3 : 1, Math.min(round, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d);
    if (g.index) g = g.toNonIndexed();
    const { position: p, normal: n, uv } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      const [ax, ay, az] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
      if (ay >= ax && ay >= az) uv.setXY(i, (p.getX(i) + x) / tile, (p.getZ(i) + z) / tile);
      else if (ax >= az) uv.setXY(i, (p.getZ(i) + z) / tile, (p.getY(i) + y) / tile);
      else uv.setXY(i, (p.getX(i) + x) / tile, (p.getY(i) + y) / tile);
    }
    this.add(material, g, x, y, z, turn);
  }
  rod(material, from, to, r, sides = isPhone ? 5 : r > 0.012 ? 10 : 6) {
    const length = from.distanceTo(to);
    const g = new THREE.CylinderGeometry(r, r, length, sides, 1, r < 0.012).toNonIndexed();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, to.clone().sub(from).normalize()));
    const mid = from.clone().add(to).multiplyScalar(0.5);
    this.add(material, g, mid.x, mid.y, mid.z);
  }
  build(group) {
    for (const [material, list] of this.parts) {
      const m = new THREE.Mesh(mergeGeometries(list), material);
      m.castShadow = !material.transparent && !material.isMeshBasicMaterial; m.receiveShadow = true;
      m.name = material.name; group.add(m);
    }
    this.parts.clear();
    return group;
  }
}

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
export const ball = (rx, ry, rz, color, x, y, z, detail = 18) => mesh(new THREE.SphereGeometry(1, Math.min(detail, isPhone ? 7 : 12), Math.ceil(Math.min(detail, isPhone ? 7 : 12) * 0.7)).scale(rx, ry, rz), color, x, y, z);
export const tube = (r, h, color, x, y, z, sides = 12) => mesh(new THREE.CylinderGeometry(r, r, h, sides), color, x, y, z);

// A rounded limb of length `length`, starting at the origin and going up.
export function limbShape(ra, rb, length, sides = 14) {
  const points = [];
  const n = isPhone ? 1 : 2;
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI / 2; points.push(new THREE.Vector2(Math.max(1e-4, Math.sin(a) * ra), -Math.cos(a) * ra)); }
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI / 2; points.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * rb), length + Math.sin(a) * rb)); }
  return new THREE.LatheGeometry(points, isPhone ? Math.min(sides, 5) : sides);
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
