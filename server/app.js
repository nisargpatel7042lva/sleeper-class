import { createServer } from 'node:http';
import { randomInt } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { WebSocketServer } from 'ws';
import { LANGUAGES } from './languages.js';
import { Room } from './room.js';

const PUBLIC = new URL('../public/', import.meta.url);
const THREE = new URL('../node_modules/three/build/', import.meta.url);
const JS = 'text/javascript; charset=utf-8';
// Only these files are ever served.
const FILES = {
  '/': [new URL('index.html', PUBLIC), 'text/html; charset=utf-8'],
  '/style.css': [new URL('style.css', PUBLIC), 'text/css; charset=utf-8'],
  ...Object.fromEntries(['app.js', 'sound.js', 'scene/index.js', 'scene/kit.js', 'scene/people.js', 'scene/coach.js', 'scene/world.js'].map((f) => [`/${f}`, [new URL(f, PUBLIC), JS]])),
  ...Object.fromEntries(['three.module.js', 'three.core.js'].map((f) => [`/vendor/${f}`, [new URL(f, THREE), JS]])),
};
const zip = promisify(gzip);
const ready = new Map();
// Compresses each file once, and again only if it changes on disk.
async function load(url) {
  const { mtimeMs } = await stat(url);
  const kept = ready.get(url.href);
  if (kept?.mtimeMs === mtimeMs) return kept;
  const body = await readFile(url);
  const file = { mtimeMs, body, zipped: await zip(body), tag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 20)}"` };
  ready.set(url.href, file);
  return file;
}
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const MAX_ROOMS = 200;
const MAX_AUDIO = 2_000_000;

export function createApp({ sarvam, timing, maxPerDay = 400, log = () => {} }) {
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
      const { body, zipped, tag } = await load(file[0]);
      res.setHeader('Content-Type', file[1]);
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data:; frame-ancestors 'none'");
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
    let mime = 'audio/webm';
    let allowance = 40;
    let refilled = Date.now();
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', (err) => log('socket error', err.message));

    const send = (message) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message)); };
    const problem = (text) => send({ type: 'problem', text });
    const joined = () => send({ type: 'joined', code: room.code, token: player.token, you: player.id });

    async function talk(input) {
      const result = await room.say(player, input);
      if (result.error) problem(result.error);
      send({ type: 'sent' });
    }

    ws.on('message', (data, isBinary) => {
      // Each connection may send 40 messages at once, refilled at 5 a second.
      const now = Date.now();
      allowance = Math.min(40, allowance + (now - refilled) / 200);
      refilled = now;
      if (allowance < 1) return;
      allowance -= 1;

      if (isBinary) {
        if (!player) return;
        const held = room.floor?.playerId === player.id;
        room.releaseFloor(player);
        if (!held) { problem('That was longer than 28 seconds, or someone else was talking. Try again.'); return send({ type: 'sent' }); }
        talk({ audio: data, mime });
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
        const result = target.add({ name, lang: msg.lang, voice }, send);
        if (result.error) return problem(result.error);
        room = target; player = result.player;
        joined();
        return send(room.view(player));
      }

      switch (msg.type) {
        case 'floor':
          mime = /^audio\/(webm|mp4|ogg|wav|mpeg)/.test(msg.mime) ? msg.mime : 'audio/webm';
          return send({ type: 'floor', ok: room.takeFloor(player) });
        case 'release': return room.releaseFloor(player);
        case 'text': {
          const text = String(msg.text ?? '').trim().slice(0, 500);
          return text ? talk({ text }) : undefined;
        }
        case 'start': return room.start();
        case 'fill': return room.addGuests();
        case 'doneAlibi': return room.nextAlibi(player);
        case 'ready': return room.markReady(player);
        case 'vote': return room.vote(player, String(msg.target));
        case 'confused': return room.confused(player, Number(msg.id));
        case 'react': return room.react(player, msg.emoji);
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
      if (!room.humans.length && Date.now() - room.touched > 10 * 60_000) { room.close(); rooms.delete(code); }
    }
  }, 25_000);

  http.on('close', () => {
    clearInterval(heartbeat);
    for (const room of rooms.values()) room.close();
  });
  return { http, wss, rooms };
}
