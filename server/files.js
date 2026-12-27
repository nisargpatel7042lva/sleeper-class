// Everything the browser may load, and how it is sent. Vercel gets the same files from tools/build.js.
import { createHash } from 'node:crypto';
import { createReadStream, readdirSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';

const PUBLIC = new URL('../public/', import.meta.url);
const THREE = new URL('../node_modules/three/', import.meta.url);
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', json: 'application/json; charset=utf-8', glb: 'model/gltf-binary', webp: 'image/webp', jpg: 'image/jpeg', woff2: 'font/woff2', mp3: 'audio/mpeg' };
export const BIG = new Set(['glb', 'webp', 'jpg', 'woff2', 'mp3']); // already compressed, so sent straight from the disk
// Only these files are ever served.
export const FILES = { '/': [new URL('index.html', PUBLIC), 'html'] };
for (const entry of readdirSync(PUBLIC, { recursive: true, withFileTypes: true })) {
  const type = entry.name.split('.').at(-1);
  if (!entry.isFile() || !TYPES[type] || type === 'html') continue;
  const path = relative(fileURLToPath(PUBLIC), join(entry.parentPath, entry.name)).replaceAll('\\', '/');
  FILES[`/${path}`] = [new URL(path, PUBLIC), type];
}
for (const f of ['three.module.js', 'three.core.js']) FILES[`/vendor/${f}`] = [new URL(`build/${f}`, THREE), 'js'];
for (const f of ['loaders/GLTFLoader', 'utils/BufferGeometryUtils', 'utils/SkeletonUtils', 'libs/meshopt_decoder.module', 'geometries/RoundedBoxGeometry',
  ...['EffectComposer', 'Pass', 'ShaderPass', 'MaskPass', 'OutputPass'].map((n) => `postprocessing/${n}`),
  ...['CopyShader', 'OutputShader'].map((n) => `shaders/${n}`)]) FILES[`/vendor/addons/${f}.js`] = [new URL(`examples/jsm/${f}.js`, THREE), 'js'];
FILES['/vendor/n8ao.js'] = [new URL('../node_modules/n8ao/dist/N8AO.js', import.meta.url), 'js'];
const zip = promisify(gzip);
const ready = new Map();
// Compresses each file once, and again only if it changes on disk.
export async function load(url) {
  const { mtimeMs } = await stat(url);
  const kept = ready.get(url.href);
  if (kept?.mtimeMs === mtimeMs) return kept;
  let body = await readFile(url);
  // The three.js add-ons import 'three' by name. Browsers need the address.
  if (/\/(examples\/jsm|n8ao)\//.test(url.pathname)) body = Buffer.from(body.toString().replace(/from ?(['"])three\1/g, "from '/vendor/three.module.js'").replace(/from ?(['"])three\/examples\/jsm\//g, 'from $1/vendor/addons/').replace('from "postprocessing"', 'from "/vendor/addons/postprocessing/Pass.js"'));
  const file = { mtimeMs, body, zipped: await zip(body), tag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 20)}"` };
  ready.set(url.href, file);
  return file;
}

export async function serveFile(req, res, path, log = () => {}) {
  const file = FILES[path];
  if (req.method !== 'GET' || !file) { res.statusCode = 404; return res.end('Not found'); }
  try {
    res.setHeader('Content-Type', TYPES[file[1]]);
    if (BIG.has(file[1])) {
      const { size, mtimeMs } = await stat(file[0]);
      const tag = `"${size.toString(36)}-${Math.round(mtimeMs).toString(36)}"`;
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('ETag', tag);
      if (req.headers['if-none-match'] === tag) { res.statusCode = 304; return res.end(); }
      res.setHeader('Content-Length', size);
      return createReadStream(file[0]).on('error', () => res.destroy()).pipe(res);
    }
    const { body, zipped, tag } = await load(file[0]);
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' ws: wss: blob: data:; img-src 'self' data: blob:; frame-ancestors 'none'");
    res.setHeader('ETag', tag);
    res.setHeader('Vary', 'Accept-Encoding');
    if (req.headers['if-none-match'] === tag) { res.statusCode = 304; return res.end(); }
    if (!/\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) return res.end(body);
    res.setHeader('Content-Encoding', 'gzip');
    res.end(zipped);
  } catch (err) {
    log('static file failed', err.message);
    res.statusCode = 500;
    res.end('Error');
  }
}
