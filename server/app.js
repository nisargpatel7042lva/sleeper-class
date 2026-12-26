import { createServer } from 'node:http';
import { randomBytes, randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { LANGUAGES } from './languages.js';
import { Room } from './room.js';
import { createSeal } from './seal.js';

const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const MAX_ROOMS = 200;
const MAX_AUDIO = 2_000_000;
const IDLE = 15 * 60_000;

// `serve` sends the page itself. `path` is where the live connection is, or null for any address.
// `swapAfter` is for hosts that cut every connection after a while: the browser is asked to move to a new one before that.
export function createApp({ sarvam, timing, maxPerDay = 1000, log = () => {}, serve, path = '/ws', secret = randomBytes(32), swapAfter = 0 }) {
  const seal = createSeal(secret);
  const rooms = new Map();
  let day = '';
  let used = 0;
  const budget = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== day) { day = today; used = 0; }
    return ++used <= maxPerDay;
  };

  const http = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (path === '/health') return res.end('ok');
    if (serve) return serve(req, res, path, log);
    res.statusCode = 404; res.end('Not found');
  });

  const wss = new WebSocketServer({ server: http, path, maxPayload: MAX_AUDIO });

  function newRoom() {
    if (rooms.size >= MAX_ROOMS) return null;
    let code;
    do { code = Array.from({ length: 5 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join(''); } while (rooms.has(code));
    const room = new Room(code, options(code));
    rooms.set(code, room);
    return room;
  }
  const options = (code) => ({ sarvam, timing, budget, seal: seal.close, log: (...a) => log(code, ...a) });

  // The browser keeps a sealed copy of its ride. If this server does not know the ride, or knows an older version of it, the copy is used.
  function resume(msg, send) {
    const code = String(msg.code); const token = String(msg.token); let room = rooms.get(code);
    const save = msg.save ? seal.open(msg.save) : null;
    const mine = save?.code === code && save.players[0].token === token;
    const known = room?.players.some((p) => p.token === token);
    if (mine && (!known || save.rev > room.rev) && (room || rooms.size < MAX_ROOMS)) {
      room?.close(); room = new Room(code, { ...options(code), save }); rooms.set(code, room); log(code, 'ride brought back');
    }
    const player = room?.resume(token, send);
    return player ? { room, player } : null;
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
          const back = resume(msg, send);
          if (!back) return send({ type: 'expired' });
          ({ room, player } = back);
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

      room.touched = now;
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

    // In the lobby it moves early, so that the introductions and the murder fit into one connection.
    const born = Date.now();
    const mover = swapAfter && setInterval(() => {
      const age = Date.now() - born;
      if (!player) return age > swapAfter && ws.close();
      if (Date.now() - room.touched > IDLE) { send({ type: 'expired' }); room.leave(player); player = null; return ws.close(); }
      if (age > (room.phase === 'lobby' ? swapAfter / 4 : swapAfter) && room.calm) send({ type: 'swap', save: room.pack() });
    }, Math.min(1500, swapAfter / 4));

    ws.on('close', () => { clearInterval(mover); if (player) room.disconnect(player, send); });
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
