import { createServer } from 'node:http';
import { createHash, randomInt } from 'node:crypto';
import { createReadStream, readdirSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { WebSocketServer } from 'ws';
import { LANGUAGES } from './languages.js';
import { Room } from './room.js';

const PUBLIC = new URL('../public/', import.meta.url);
const THREE = new URL('../node_modules/three/', import.meta.url);
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', json: 'application/json; charset=utf-8', glb: 'model/gltf-binary', webp: 'image/webp', woff2: 'font/woff2', mp3: 'audio/mpeg' };
const BIG = new Set(['glb', 'webp', 'woff2', 'mp3']); // already compressed, so sent straight from the disk
// Only these files are ever served.
const FILES = { '/': [new URL('index.html', PUBLIC), 'html'] };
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
async function load(url) {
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
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const MAX_ROOMS = 200;
const MAX_AUDIO = 2_000_000;

export function createApp({ sarvam, timing, maxPerDay = 1000, log = () => {} }) {
  const rooms = new Map();
  let day = '';
  let used = 0;
  const budget = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== day) { day = today; used = 0; }
    return ++used <= maxPerDay;
  };

  const http = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (path === '/health') return res.end('ok');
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
  });

  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: MAX_AUDIO });

  function newRoom() {
    if (rooms.size >= MAX_ROOMS) return null;
    let code;
    do { code = Array.from({ length: 5 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join(''); } while (rooms.has(code));
    const room = new Room(code, { sarvam, timing, budget, log: (...a) => log(code, ...a) });
    rooms.set(code, room);
    return room;
  }

  wss.on('connection', (ws) => {
    let room = null;
    let player = null;
    let voice = { mime: 'audio/webm', to: null }; // announced just before the recording arrives
    let allowance = 60;
    let refilled = Date.now();
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', (err) => log('socket error', err.message));

    const send = (message) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message)); };
    const problem = (text) => send({ type: 'problem', text });
    const joined = () => send({ type: 'joined', code: room.code, token: player.token, you: player.id });

    async function talk(input, to) {
      const result = await (to ? room.ask(player, to, input) : room.say(player, input));
      if (result.error) problem(result.error);
      send({ type: 'sent' });
    }

    ws.on('message', (data, isBinary) => {
      // Each connection may send 60 messages at once, refilled at 20 a second. Walking alone sends 8.
      const now = Date.now();
      allowance = Math.min(60, allowance + (now - refilled) / 50);
      refilled = now;
      if (allowance < 1) return;
      allowance -= 1;

      if (isBinary) {
        if (!player) return;
        talk({ audio: data, mime: voice.mime }, voice.to);
        return;
      }
      let msg;
      try { msg = JSON.parse(data); } catch { return; }
      if (!msg || typeof msg !== 'object') return;

      if (!player) {
        if (msg.type === 'resume') {
          const found = rooms.get(String(msg.code));
          const back = found?.resume(String(msg.token), send);
          if (!back) return send({ type: 'expired' });
          room = found; player = back;
          joined();
          return send(room.view(player));
        }
        if (msg.type !== 'join') return;
        const name = String(msg.name ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 20);
        if (!name) return problem('Please enter your name.');
        if (!Object.hasOwn(LANGUAGES, msg.lang)) return problem('Please choose your language.');
        const voice = msg.voice === 'female' ? 'female' : 'male';
        const target = msg.code ? rooms.get(String(msg.code).trim().toUpperCase()) : newRoom();
        if (!target) return problem(msg.code ? 'No ride has that code. Check it and try again.' : 'All trains are full right now. Try again soon.');
        const result = target.add({ name, lang: msg.lang, voice, live: msg.live === true }, send);
        if (result.error) return problem(result.error);
        room = target; player = result.player;
        joined();
        return send(room.view(player));
      }

      switch (msg.type) {
        case 'move': return room.move(player, msg);
        case 'voice':
          voice = { mime: /^audio\/(webm|mp4|ogg|wav|mpeg)/.test(msg.mime) ? msg.mime : 'audio/webm', to: msg.to ? String(msg.to) : null };
          return;
        case 'text': {
          const text = String(msg.text ?? '').trim().slice(0, 500);
          return text ? talk({ text }, msg.to) : undefined;
        }
        case 'ask': return talk({ topic: String(msg.topic) }, String(msg.to));
        case 'look': return room.look(player, String(msg.thing));
        case 'live': return room.setLive(player, msg.on === true, Array.isArray(msg.ids) ? msg.ids : []);
        case 'hint': return room.hint(player);
        case 'start': return room.start();
        case 'ready': return room.markReady(player, String(msg.phase));
        case 'accuse': return room.vote(player, String(msg.target));
        case 'confused': return room.confused(player, Number(msg.id));
        case 'leave': room.leave(player); player = null; room = null; return;
      }
    });

    ws.on('close', () => { if (player) room.disconnect(player, send); });
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
    for (const [code, room] of rooms) {
      if (!room.online.length && Date.now() - room.touched > 10 * 60_000) { room.close(); rooms.delete(code); }
    }
  }, 25_000);

  http.on('close', () => {
    clearInterval(heartbeat);
    for (const room of rooms.values()) room.close();
  });
  return { http, wss, rooms };
}
