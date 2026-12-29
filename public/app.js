import { SCENES, clues } from './scene/scenes.js';
import { MEANS, PHRASES } from './phrases.js';
import { trainSound } from './sound.js';
import { t, speak } from './words.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const { data, attrs, ...rest } = props; const n = Object.assign(document.createElement(tag), rest); Object.assign(n.dataset, data); for (const [k, v] of Object.entries(attrs ?? {})) n.setAttribute(k, v); n.append(...children.flat().filter((c) => c != null && c !== false)); return n; };
const icon = (name) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', `#i-${name}`); s.append(u); return s; };
const button = (className, text, onclick, name, attrs) => el('button', { type: 'button', className, onclick, attrs }, name && icon(name), text);
const store = {
  get() { try { return JSON.parse(sessionStorage.getItem('ride')); } catch { return null; } },
  set(value) { try { sessionStorage.setItem('ride', JSON.stringify(value)); } catch { /* private browsing */ } },
  clear() { try { sessionStorage.removeItem('ride'); } catch { /* private browsing */ } },
};
const sentence = (t) => (t ? t[0].toUpperCase() + t.slice(1) + (/[.!?।॥]$/.test(t) ? '' : '.') : '');
const isPhone = matchMedia('(pointer: coarse)').matches;
const sideways = matchMedia('(max-height: 520px) and (orientation: landscape)');
// A phone plays sideways or upright, as the player likes (see #turnPhone). Android can turn itself; an iPhone has to be turned by hand.
let hold = null; try { hold = localStorage.getItem('hold'); } catch { /* private browsing */ }
async function holdPhone() {
  document.body.classList.toggle('upright', hold === 'upright'); if (!isPhone || Math.min(screen.width, screen.height) > 600) return;
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); if (hold === 'sideways') await screen.orientation.lock('landscape'); } catch { /* not on this phone */ }
}
function chooseHold(how) { hold = how; try { localStorage.setItem('hold', how); } catch { /* private browsing */ } $('turnNow').hidden = how === 'upright'; holdPhone(); }
// How much of the screen, from the right, the open panel hides.
// Tells the camera which part of the screen a panel hides: the right side, or the bottom when it is as wide as the screen.
const cover = () => { const box = [$('chat'), $('meet')].find((x) => !x.hidden); if (stage) stage.covered = !box ? null : box.offsetWidth < innerWidth * 0.75 ? { x: 1 - box.offsetLeft / innerWidth } : { y: 1 - box.offsetTop / innerHeight }; };
for (const id of ['chat', 'meet']) new ResizeObserver(cover).observe($(id)); addEventListener('resize', cover);

let ws = null; let state = null; let skew = 0; let retries = 0; let leaving = false; let run = 0;
// A phone can lose its connection without noticing. So everything the player does is numbered and kept until the server has
// done it, and `seen` is the last thing the server said that arrived. After a new connection, both sides send what is missing.
const link = { n: Date.now(), out: [], seen: null, changing: false, asked: 0, patience: 5000 };
const open = () => ws?.readyState === WebSocket.OPEN && !link.changing;
function send(message, sound) {
  if (message.type === 'move') { if (open()) ws.send(JSON.stringify(message)); return; }
  if (['ask', 'text'].includes(message.type)) stopTalking(true); // you asked in another way
  const n = ++link.n; const parts = [JSON.stringify({ ...message, n }), ...(sound ? [sound] : [])]; link.out.push({ n, parts });
  if (open()) { for (const p of parts) ws.send(p); link.asked ||= Date.now(); }
}
const resume = () => { ws.send(JSON.stringify({ type: 'resume', ...store.get(), seen: link.seen ?? undefined })); for (const { parts } of link.out) for (const p of parts) ws.send(p); link.asked = Date.now(); };
let left = 0;
setInterval(() => {
  if (!open() || !state) return; const now = Date.now();
  if (ws.bufferedAmount && ws.bufferedAmount !== left) { left = ws.bufferedAmount; if (link.asked) link.asked = now; return; } // a recording is on its way
  if (!link.asked) { if (now - link.heard > 3000) { link.asked = now; ws.send(JSON.stringify({ type: 'ping', seen: link.seen ?? undefined })); } }
  else if (now - link.asked > link.patience) { link.patience = Math.min(20_000, link.patience * 1.6); changeConnection(); }
}, 1000);
const suspect = (id) => state?.suspects.find((s) => s.id === id);
const player = (id) => state?.players.find((p) => p.id === id);
const nameOf = (id) => (id === 'tte' ? state.tte.name : suspect(id)?.name ?? player(id)?.name ?? 'Somebody');
// The clues of this ride and where they are: id -> { at, label }. The names come from scene/scenes.js, and `npm run words` translates them.
let THING = {}; const story = () => SCENES[state.scene.story];

let statusTimer = 0;
function status(text, bad = false, stay = false) { clearTimeout(statusTimer); $('status').textContent = text; $('status').classList.toggle('bad', bad); if (text && !stay) statusTimer = setTimeout(() => status(''), 6000); }
function toast(content, { image, onclick, ms = 6000 } = {}) {
  const node = el(onclick ? 'button' : 'div', { className: 'toast', onclick: () => { node.remove(); onclick?.(); } }, image && el('img', { src: image, alt: '' }), el('span', {}, content));
  $('toasts').append(node); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); setTimeout(() => node.remove(), ms);
}

// ---- the 3D train. Without it the notebook still plays the whole game. ----

let stage = null; let places = []; let near = null;
// A script that did not arrive cannot be asked for again on the same page, so the page is loaded once more.
const scripts = import('./scene/index.js').catch((err) => {
  const tries = Number(sessionStorage.getItem('tries') ?? 0); if (tries >= 3) throw err;
  sessionStorage.setItem('tries', tries + 1); return new Promise(() => { setTimeout(() => location.reload(), 1200); });
});
const loading = scripts.then(async ({ Stage, PLACES }) => {
  sessionStorage.removeItem('tries'); places = PLACES;
  stage = new Stage($('scene'), { near: (id) => { near = id; }, marks: drawMarks, moved: () => { if (!$('map').hidden) closeMap(); }, place: showPlace, pick, move: (x, z, r) => { if (state && state.phase !== 'reveal') send({ type: 'move', x, z, r }); }, thunder: () => sound?.thunder() });
  window.stage = stage;
  await stage.ready; await stage.attract();
  if (state) { stage.standAt(player(state.you).at); render(); if (meet) turnPage(meet.at); }
}).catch((err) => { stage = null; console.warn('No 3D here, using the notebook only', err); document.body.classList.add('no3d'); }).finally(() => { $('loading').hidden = true; });

// Pictures of people and things for the cards, taken from the 3D models.
const pictures = new Map();
function photo(kind, name, className = '') {
  const img = el('img', { alt: '', className }); const key = `${kind}|${name}`;
  if (!pictures.has(key)) pictures.set(key, loading.then(() => stage?.snap(kind, name)).catch(() => { pictures.delete(key); return null; }));
  pictures.get(key).then((src) => { if (src) img.src = src; });
  return img;
}
const faces = (ids) => el('span', { className: 'faces' }, ids.map((id) => photo('person', suspect(id).model)));
const cardPicture = (c) => (c.icon === 'body' ? photo('person', state.victim.model) : c.icon === 'person' ? faces(c.about) : photo('prop', c.icon));

// ---- sound: clips play one after another, and wait while you are talking ----
// Every line is heard once. Everybody speaks their own language, or with Live translation on, they are dubbed into yours.

const Audio = window.AudioContext || window.webkitAudioContext;
let audioCtx = null; let sound = null; let playing = null;
const queue = []; const live = new Set(); const lines = new Map();
let translating = false; try { translating = localStorage.getItem('translating') === '1'; } catch { /* private browsing */ }
let muted = false; try { muted = localStorage.getItem('muted') === '1'; } catch { /* private browsing */ }
function unlockAudio() { if (!audioCtx) { audioCtx = new Audio(); sound = trainSound(audioCtx); sound.mute(muted); } if (audioCtx.state !== 'running') audioCtx.resume().catch(() => {}); }
function follow(node) {
  const a = audioCtx.createAnalyser(); a.fftSize = 512; node.connect(a); const wave = new Float32Array(512);
  return () => { a.getFloatTimeDomainData(wave); let p = 0; for (const x of wave) p += x * x; return Math.min(1, Math.max(0, Math.sqrt(p / 512) * 6 - 0.05)); };
}
let mouth = null;
(function lips() { if (mouth) stage?.speaking(mouth.id, mouth.level()); requestAnimationFrame(lips); })();
function closeMouth(m) { if (mouth && (!m || m === mouth)) { stage?.speaking(mouth.id, 0); mouth = null; } }
// Stops everything that is being said. With `onlySuspects`, what your team said still gets its turn.
function hush(onlySuspects) {
  const keep = onlySuspects ? queue.filter((x) => player(x.from)) : [];
  run++; playing = null; for (const c of [...live]) c.stop(); closeMouth(); queue.length = 0; queue.push(...keep); sound?.quiet(talk.wanted); playNext();
}

async function playNext() {
  if (playing || talk.wanted || !queue.length) return;
  const mine = run; const item = playing = queue.shift(); sound?.quiet(true); drawTalkers();
  await play(item, mine);
  if (mine !== run) return;
  playing = null; drawTalkers();
  if (queue.length) return playNext();
  sound?.quiet(talk.wanted);
}

async function play(item, mine) {
  const { audio, from, text = '' } = item; let buffer = null;
  if (audio && audioCtx) try { buffer = await audioCtx.decodeAudioData(Uint8Array.from(atob(audio), (c) => c.charCodeAt(0)).buffer); } catch (err) { console.warn('Could not play a clip', err); }
  if (mine !== run) return;
  const length = buffer ? buffer.duration * 1000 : Math.min(9000, Math.max(1800, text.length * 60));
  showLine(item.id, length);
  await new Promise((done) => {
    const clip = { stop: () => { live.delete(clip); closeMouth(clip.mouth); done(); } }; live.add(clip);
    if (!buffer) { mouth = clip.mouth = { id: from, level: () => Math.max(0, Math.sin(performance.now() / 60)) * 0.6 }; setTimeout(clip.stop, length); }
    else {
      const source = audioCtx.createBufferSource(); source.buffer = buffer;
      // Everybody speaks a little differently.
      source.playbackRate.value = 1 + ((suspect(from) ? state.suspects.indexOf(suspect(from)) : 2) - 2) * 0.025;
      source.connect(audioCtx.destination); mouth = clip.mouth = { id: from, level: follow(source) };
      const stop = clip.stop; clip.stop = () => { source.onended = null; try { source.stop(); } catch { /* already over */ } stop(); };
      source.onended = stop; source.start(); setTimeout(stop, length * 1.1 + 1500); // a phone can suspend the sound for ever
    }
  });
}
const wordsOf = (line, part) => { const foreign = Boolean(line.native) && part === 'native'; return { text: foreign ? line.native : line.text, foreign }; };
// The one voice in which a line is heard now, if it has arrived. While a translation is on its way, there is none.
function partOf(line) {
  const { native, phone, solo } = line.clips ?? {}; if (solo !== undefined) return 'solo';
  if (translating && line.native && !line.untranslated) return phone === undefined ? null : 'phone';
  return native !== undefined ? 'native' : phone !== undefined ? 'phone' : null;
}
const clipOf = (line, part) => ({ id: line.id, from: line.from, part, audio: line.clips[part], ...wordsOf(line, part) });
function hear(line, msg) {
  (line.clips ??= {})[msg.part ?? 'solo'] = msg.audio; const part = partOf(line);
  if (part !== (msg.part ?? 'solo') || playing?.id === line.id || queue.some((x) => x.id === line.id)) return; // it has been switched since, or is being said already
  queue.push(clipOf(line, part)); playNext();
}
function sayAgain(line) { hush(true); const part = partOf(line) ?? (line.clips?.native === undefined ? null : 'native'); if (part) queue.push(clipOf(line, part)); playNext(); }

// ---- voice in: tap to talk and tap again to finish, or hold and let go ----

const talk = { wanted: false, recorder: null, stream: null, startedAt: 0 };
const MIME = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((m) => window.MediaRecorder?.isTypeSupported(m));
const inApp = /Twitter|FBA[NV]|Instagram|LinkedInApp|; wv\)/.test(navigator.userAgent); // the browser inside another app often has no microphone
function noMicrophone(why) {
  send({ type: 'mic', why });
  status(inApp ? t('The browser inside this app cannot use the microphone. Open the game in Chrome or Safari, or type instead.')
    : why === 'NotFoundError' ? t('No microphone was found. Connect one, or type instead.')
      : ['NotReadableError', 'AbortError'].includes(why) ? t('The microphone did not start. Close other apps that use it and try again, or type instead.')
        : t('The microphone is blocked. Allow it in your browser settings, or type instead.'), true);
}
// Shows on the button how loud you are, and remembers whether anything was heard at all.
function meter(control) {
  talk.peak = null; let node; const heard = new Float32Array(1024);
  try { node = audioCtx.createMediaStreamSource(talk.stream); } catch { return () => {}; }
  const a = audioCtx.createAnalyser(); a.fftSize = 1024; node.connect(a);
  const timer = setInterval(() => {
    if (audioCtx.state !== 'running') return;
    a.getFloatTimeDomainData(heard); let p = 0; for (const x of heard) p = Math.max(p, Math.abs(x));
    talk.peak = Math.max(talk.peak ?? 0, p); control.style.setProperty('--level', Math.min(1, p * 3).toFixed(2));
  }, 20);
  return () => { clearInterval(timer); node.disconnect(); control.style.removeProperty('--level'); };
}
async function startTalking(to, control) {
  if (talk.wanted || control.disabled) return;
  unlockAudio(); if (to) hush(true);
  if (!navigator.mediaDevices?.getUserMedia || !MIME) return inApp ? noMicrophone('unsupported') : status(t('This browser cannot record here. Voice needs a secure (https) page. You can type or tap a question.'), true);
  Object.assign(talk, { wanted: true, open: false, drop: false, to, control });
  const track = talk.stream?.getAudioTracks()[0];
  if (track?.readyState !== 'live' || track.muted) {
    talk.asking = true; talk.stream?.getTracks().forEach((x) => x.stop());
    try { talk.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (err) { talk.wanted = false; return noMicrophone(err.name); }
    finally { talk.asking = false; }
    if (!talk.wanted) return;
  }
  const chunks = []; const recorder = new MediaRecorder(talk.stream, { mimeType: MIME, audioBitsPerSecond: 32000 }); const unmeter = meter(control);
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  recorder.onstop = async () => {
    unmeter(); if (talk.drop) return playNext();
    if (Date.now() - talk.startedAt < 500) { status(t('Too short. Tap the microphone, speak, then tap it again.'), true); return playNext(); }
    if (talk.peak !== null && talk.peak < 0.003) { send({ type: 'mic', why: 'silent' }); status(t('Your microphone is on, but no sound came through. Check that it is not muted, or type instead.'), true); return playNext(); }
    const recording = await new Blob(chunks, { type: MIME }).arrayBuffer();
    send({ type: 'voice', mime: MIME, to }, recording);
    status(to === 'review' || to?.startsWith('phrase:') ? t('Checking what you said…') : to ? t('Listening to your question…') : t('Translating…'), false, true); playNext();
  };
  Object.assign(talk, { recorder, startedAt: Date.now() }); recorder.start(); for (const c of [...live]) c.stop(); sound?.quiet(true);
  clearTimeout(talk.limit); talk.limit = setTimeout(stopTalking, 26_000); control.classList.add('live'); showListening();
}
const showListening = () => status(talk.open ? t('Listening. Tap again when you are done.') : t('Listening. Let go to send.'), false, true);
function stopTalking(drop = false) {
  if (!talk.wanted) return;
  talk.wanted = false; talk.drop = drop === true; clearTimeout(talk.limit); talk.control?.classList.remove('live'); status('');
  if (talk.recorder?.state === 'recording') talk.recorder.stop(); talk.recorder = null; sound?.quiet(Boolean(playing));
}
// A short tap keeps the microphone open until the next tap. So does letting go to answer the browser's question about the microphone.
function press(to, control) { if (talk.wanted) return stopTalking(); talk.pressed = Date.now(); startTalking(to(), control); }
function release() {
  if (!talk.pressed) return; const short = Date.now() - talk.pressed < 400; talk.pressed = 0; if (!talk.wanted) return;
  if (!short && !talk.asking) return stopTalking();
  talk.open = true; if (!talk.asking) showListening();
}
function talkButton(control, to) {
  control.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); press(to, control); });
  control.addEventListener('contextmenu', (e) => e.preventDefault());
  control.addEventListener('keydown', (e) => { if (['Space', 'Enter'].includes(e.code)) { e.preventDefault(); if (!e.repeat) press(to, control); } });
  control.addEventListener('keyup', (e) => { if (['Space', 'Enter'].includes(e.code)) { e.preventDefault(); release(); } });
}
addEventListener('pointerup', release); // wherever the finger is by now
addEventListener('pointercancel', () => { if (!talk.pressed) return; const short = Date.now() - talk.pressed < 400; talk.pressed = 0; if (!talk.asking) stopTalking(short); });
talkButton($('askTalk'), () => talkingTo); addEventListener('blur', () => { if (!talk.asking) stopTalking(); });

// ---- connection ----

let boarding = null; // the detective who wants to board, until the train has answered
function connect(first) {
  leaving = false; boarding = first;
  const socket = listen(ws = new WebSocket(ADDRESS));
  socket.onopen = () => { status(''); if (first) socket.send(JSON.stringify(first)); else resume(); };
}
const ADDRESS = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
function listen(socket) {
  setTimeout(() => { if (socket.readyState === WebSocket.CONNECTING) socket.close(); }, 9000);
  socket.onmessage = (e) => {
    const msg = JSON.parse(e.data); link.heard = Date.now(); if (link.asked && link.heard - link.asked < 2000) link.patience = 5000; link.asked = 0;
    if (msg.s) { if (msg.s <= link.seen) return; link.seen = msg.s; }
    receive(msg);
  };
  socket.onclose = () => {
    if (ws !== socket || leaving || link.changing) return;
    stopTalking(); const saved = store.get();
    if (!saved && boarding && retries < 3) return void setTimeout(connect, 700 * 2 ** retries++, boarding);
    if (!saved) { retries = 0; $('joinButton').disabled = false; return joinProblem(t('Could not reach the train. Check your internet and try again.')); }
    status(t('Connection lost. Getting you back on the train…'), true, true);
    setTimeout(connect, Math.min(8000, 500 * 2 ** retries++));
  };
  return socket;
}
// Some hosts end every connection after a few minutes. Before that, the server asks for a new one, and nobody notices.
// The same happens when the server has not answered for a few seconds.
function changeConnection() {
  if (link.changing || leaving || !store.get()) return;
  link.changing = true; const old = ws; const next = listen(new WebSocket(ADDRESS));
  next.onopen = () => {
    link.changing = false; if (leaving) return next.close();
    old.onmessage = null; ws = next; resume(); old.close();
  };
  next.onclose = ((lost) => () => { if (!link.changing) return lost(); link.changing = false; if (leaving) return; ws = next; lost(); old.onmessage = null; old.close(); })(next.onclose);
}
function joinProblem(text) { $('joinProblem').textContent = text ?? ''; $('joinProblem').hidden = !text; }
function backToStart(message) {
  leaving = true; hush(); store.clear(); state = null; learning = null; veilKey = ''; link.out = []; link.seen = null; lines.clear(); hellos.clear();
  sound?.pace(0); ws?.close(); talk.stream?.getTracks().forEach((t) => t.stop()); talk.stream = null;
  closeChat(); closeBook(); closeMap(); closeCard(); showVeil(null); $('meet').hidden = true; meet = null; $('ride').hidden = true; $('join').hidden = false; $('joinButton').disabled = false; document.body.className = 'at-join'; stage?.attract(); joinProblem(message);
}

function receive(msg) {
  switch (msg.type) {
    case 'pong': return;
    case 'joined': { retries = 0; boarding = null; link.seen ??= msg.seq; const kept = store.get(); store.set({ code: msg.code, token: msg.token, save: kept?.code === msg.code ? kept.save : undefined }); return; }
    case 'save': case 'swap': { const kept = store.get(); if (kept) store.set({ ...kept, save: msg.save }); link.out = link.out.filter((x) => !msg.done.includes(x.n)); if (msg.type === 'swap' && !talk.wanted) changeConnection(); return; }
    case 'expired': return backToStart(t('That ride has ended. Board a new train.'));
    case 'problem': if (!state) { $('joinButton').disabled = false; leaving = true; ws.close(); return joinProblem(t(msg.text)); } setThinking(talkingTo, false); if (review.sending) { review.sending = false; drawReview(); } return status(t(msg.text), true);
    case 'state': {
      const before = state; state = msg; skew = msg.now - Date.now();
      if (!before) { speak(player(msg.you).lang).then(() => { showWords(); if (state) render(); }); $('join').hidden = true; $('ride').hidden = false; document.body.classList.remove('at-join'); stage?.standAt(player(msg.you).at); }
      if (before?.phase !== msg.phase || before?.round !== msg.round) changePhase(before?.phase, msg.phase);
      return render();
    }
    case 'pos': return stage?.moved(msg);
    case 'thinking': return setThinking(msg.id, msg.on);
    case 'line': return addLine(msg);
    case 'audio': { const line = lines.get(msg.id); if (line) hear(line, msg); return; }
    case 'hello': return heardHello(msg);
    case 'clue': return foundClue(msg);
    case 'quiz': { const line = lines.get(msg.id); if (line) { line.quiz = msg; if (talkingTo === line.from) drawChat(); } return; }
    case 'guessed': { const line = lines.get(msg.id); if (line?.quiz) { Object.assign(line.quiz, { choice: msg.choice, right: msg.right }); if (msg.choice === msg.right) sound?.chime?.(); showCard(line); if (talkingTo === line.from) drawChat(); } return; }
    case 'heard': heardLines.set(msg.from, msg.lines); if (learning === msg.from) drawLearn(); return;
    case 'phrase': return heardPhrase(msg);
    case 'said': return saidPhrase(msg);
    case 'dictated': { review.words = `${review.words} ${msg.text}`.trim().slice(0, 1000); return drawReview(); }
    case 'confused': return status(t('{name} did not understand you. Say it again in simpler words.', { name: msg.name }), true);
    case 'sent': if (!$('status').classList.contains('bad')) status(''); return;
  }
}

// ---- walking, looking and picking ----

// A label floats over everybody and everything you can use. The next step has the red one.
const labels = new Map();
const finished = (id) => (suspect(id) ? !suspect(id).questions?.some((q) => !q.asked) : state.clues.some((c) => c.id === id));
function drawMarks(list) {
  const busy = !state || talkingTo || ['book', 'map', 'found'].some((x) => !$(x).hidden) || document.body.classList.contains('veiled');
  const hunting = state?.phase === 'hunt'; const goal = hunting ? leadTarget(currentLead()) : null; const taken = []; const side = { '-1': 0, 1: 0 }; const used = new Set();
  const floor = innerHeight - (sideways.matches ? 64 : 96); ceiling ??= $('lead').getBoundingClientRect(); const top = sideways.matches ? 56 : 70; // labels stay below the card with the next step, and only where that card is
  if (!busy) for (const m of [...list.filter((x) => x.id === goal), ...list.filter((x) => x.id !== goal)]) {
    const next = m.id === goal; if (!hunting && THING[m.id]) continue;
    // A phone shows only what is in front of you in this part of the coach. The strip above has the way to the next step.
    if (isPhone ? !m.here || (m.side && !next) : m.side ? !m.here && !next : m.far > 6.5 && !next) continue;
    const done = hunting && m.id !== 'tte' && finished(m.id); const full = (m.here || next) && !(isPhone && done && m.id !== near); const active = m.id === near && !m.side;
    let node = labels.get(m.id); if (!node) { node = el('button', { type: 'button', onclick: () => go(m.id) }); labels.set(m.id, node); $('marks').append(node); }
    const key = [full, done, next, active, m.side, nameOf(m.id), document.documentElement.lang].join();
    if (node.key !== key) {
      node.key = key; const name = THING[m.id] ? t(THING[m.id].label) : nameOf(m.id);
      node.className = `mark${next ? ' next' : ''}${done ? ' done' : ''}${active ? ' active' : ''}`; node.setAttribute('aria-label', name);
      node.replaceChildren(...[m.side < 0 && icon('chevron-left'), icon(done ? 'check' : THING[m.id] ? 'search' : m.id === 'tte' ? 'circle-help' : 'message-circle'), full && el('span', {}, name), active && !isPhone && el('kbd', {}, 'E'), m.side > 0 && icon('chevron-right')].filter(Boolean));
      node.hidden = false; node.w = node.offsetWidth; node.h = node.offsetHeight;
    }
    const { w, h } = node; let x = m.side < 0 ? 8 : m.side > 0 ? innerWidth - w - 8 : Math.max(8, Math.min(innerWidth - w - 8, m.x - w / 2));
    let y = m.side ? innerHeight * 0.44 + side[m.side]++ * (h + 8) : Math.max((x < ceiling.right + 6 ? Math.max(top, ceiling.bottom) : top) + 6, Math.min(floor - h, m.y - h)); let tries = 0;
    const hit = () => taken.find((r) => x < r.x + r.w + 4 && x + w + 4 > r.x && y < r.y + r.h + 4 && y + h + 4 > r.y);
    for (let r = hit(); r && full && tries < 4; r = hit(), tries++) y = r.y + r.h + 6;
    if (hit()) continue;
    taken.push({ x, y, w, h }); used.add(m.id); node.hidden = false; node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
  for (const [id, node] of labels) if (!used.has(id)) node.hidden = true;
}
let ceiling = null; addEventListener('resize', () => { ceiling = null; });

// Walk there first, then use it.
function go(id) {
  if (!id) return;
  if (id === 'accuse') return openBook('people');
  closeBook(); closeMap(); closeCard();
  if (stage) stage.goTo(id, true); else pick(id);
}
function pick(id) {
  if (state?.phase === 'intro') return stage?.focusOn(id);
  if (state?.phase === 'lobby') return status(t('Start the journey, and everybody will introduce themselves.'));
  if (state?.phase !== 'hunt') return;
  if (suspect(id)) return openChat(id);
  if (id === 'tte') { stage?.focusOn('tte'); setTimeout(() => stage?.leaveFocus(), 7000); return send({ type: 'hint' }); }
  if (THING[id]) { stage?.focusOn(id); send({ type: 'look', thing: id }); }
}

// The coach along the bottom of the screen. On a phone it opens the big map.
const PLACE = { back: 'Back door', wash: 'Washroom', bay1: 'Compartment 1', bay2: 'Compartment 2', bay3: 'Compartment 3', bay4: 'Compartment 4', pantry: 'Pantry', front: 'Front of the coach' };
// t('Back door') t('Washroom') t('Compartment 1') t('Compartment 2') t('Compartment 3') t('Compartment 4') t('Pantry') t('Front of the coach') t('Door') t('Fuse box')
const EDGES = [-9.2, -7.4, -5.8, -3.5, -1.2, 1.1, 3.4, 5.6, 7.8]; const SHORT = { back: 'Door', front: 'Fuse box' }; const SIGN = { back: 'door-open', wash: 'droplet', pantry: 'coffee', front: 'zap' }; let here = 'bay4';
// Every place has a box of the same width, so a position in metres becomes a position in the boxes.
const across = (x) => { const i = Math.max(0, Math.min(EDGES.length - 2, EDGES.findLastIndex((e) => x >= e))); return `${(i + Math.max(0.12, Math.min(0.88, (x - EDGES[i]) / (EDGES[i + 1] - EDGES[i])))) / (EDGES.length - 1) * 100}%`; };
function drawPlan() {
  const plan = $('plan'); if (!places.length) return plan.replaceChildren();
  const lang = document.documentElement.lang; const playing = ['hunt', 'accuse'].includes(state.phase);
  if (plan.dataset.lang !== lang) {
    plan.dataset.lang = lang;
    plan.replaceChildren(...places.map((p) => { const b = button('', el('span', { className: 'who' }), () => (small.matches ? openMap() : visit(p.id)), null, { 'aria-label': t(PLACE[p.id]) }); b.append(el('span', { className: 'name' }, /^\d$/.test(p.name) ? p.name : t(SHORT[p.id] ?? PLACE[p.id]))); b.dataset.place = p.id; return b; }), el('i', { className: 'me' }), el('b', { className: 'here-name' }));
  }
  const goal = playing ? leadTarget(currentLead()) : null; const goalAt = goal && places.find((p) => inPlace(p.id).includes(goal))?.id;
  for (const b of plan.querySelectorAll('button')) {
    const id = b.dataset.place; const who = b.firstElementChild; const list = playing || state.phase === 'lobby' ? state.suspects.filter((s) => `bay${s.bay}` === id).sort((p, q) => seatX(p) - seatX(q)) : [];
    const key = [state.round, playing, ...list.map((s) => `${s.model}${s.claim ? 1 : 0}`), goalAt === id ? goal : ''].join(); if (who.dataset.key === key) continue; who.dataset.key = key;
    who.replaceChildren(...(SIGN[id] && !(playing && id === story().at) ? [icon(SIGN[id])] : []), ...list.map((s) => photo('person', s.model, `${s.claim ? 'done' : ''}${goal === s.id ? ' goal' : ''}`)),
      ...(playing && id === story().at ? [photo('person', state.victim.model, `dead${goal === 'body' ? ' goal' : ''}`)] : []), ...(id === 'front' ? [photo('person', state.tte.model, goal === 'tte' ? 'goal' : '')] : []),
      ...(goalAt === id && THING[goal] && !['body', 'tte'].includes(goal) ? [el('em', { className: 'goal' }, icon('search'))] : []));
  }
}
const seatX = (s) => -4.65 + (s.bay - 1) * 2.3 + (s.seat[1] === 'a' ? -0.55 : 0.55);
function showPlace(id, x) {
  const plan = $('plan'); const me = plan.querySelector('.me'); if (!me) return; me.style.left = across(x);
  here = id; const name = t(PLACE[id]); if (plan.querySelector('.here-name').textContent !== name) plan.querySelector('.here-name').textContent = name;
  for (const b of plan.querySelectorAll('button')) b.classList.toggle('here', b.dataset.place === id);
  const i = places.findIndex((p) => p.id === id); $('goBack').disabled = i <= 0; $('goOn').disabled = i >= places.length - 1;
}
let heading = null; let headingTimer = 0; // so that three quick taps go three places further
function visit(id) { closeMap(); closeBook(); heading = id; clearTimeout(headingTimer); headingTimer = setTimeout(() => { heading = null; }, 1600); const goal = state.phase === 'hunt' && leadTarget(currentLead()); const ids = inPlace(id); stage?.visit(id, ids.includes(goal) ? goal : ids.find((x) => x !== 'tte' && !(state.phase === 'hunt' && finished(x)))); }
const step = (n) => () => { const to = places[places.findIndex((p) => p.id === (heading ?? here)) + n]; if (to) visit(to.id); };
$('goBack').onclick = step(-1); $('goOn').onclick = step(1); $('turn').onclick = () => stage?.turnBack();

// The big map: every place, with everybody and everything in it.
function inPlace(id) {
  const known = (x) => x !== 'secret' || state.secretOpen;
  return [...state.suspects.filter((s) => `bay${s.bay}` === id).map((s) => s.id), ...(id === 'front' ? ['tte'] : []), ...(state.phase === 'hunt' ? Object.keys(THING).filter((x) => THING[x].at === id && known(x)) : [])];
}
function openMap() { if (!state) return; closeBook(); closeCard(); $('map').hidden = false; drawMap(); $('map').querySelector('.here button')?.focus(); }
function closeMap() { $('map').hidden = true; }
$('closeMap').onclick = closeMap; $('map').onclick = (e) => { if (e.target === $('map')) closeMap(); };
function drawMap() {
  const hunting = state.phase === 'hunt'; const goal = hunting ? leadTarget(currentLead()) : null;
  $('places').replaceChildren(...places.map((p) => {
    const ids = inPlace(p.id);
    return el('li', { className: p.id === here ? 'here' : '' }, button('place', t(PLACE[p.id]), () => visit(p.id), p.id === here ? 'map-pin' : 'footprints'),
      ids.length > 0 && el('div', { className: 'chips' }, ids.map((id) => button(`chip${id === goal ? ' next' : ''}${hunting && id !== 'tte' && finished(id) ? ' done' : ''}`, THING[id] ? t(THING[id].label) : nameOf(id), () => go(id), hunting && id !== 'tte' && finished(id) ? 'check' : THING[id] ? 'search' : 'message-circle'))));
  }));
}

// The on-screen stick
{ const stick = $('stick'); let id = null; const knob = stick.firstElementChild;
  const set = (x, y) => { const l = Math.max(1, Math.hypot(x, y)); if (stage) stage.stick = { x: x / l, y: y / l }; knob.style.transform = `translate(${x / l * 33}px, ${y / l * 33}px)`; };
  const at = (e) => { const r = stick.getBoundingClientRect(); set((e.clientX - r.left - r.width / 2) / 40, (e.clientY - r.top - r.height / 2) / 40); };
  stick.addEventListener('pointerdown', (e) => { id = e.pointerId; stick.setPointerCapture(id); at(e); }); stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) at(e); });
  for (const t of ['pointerup', 'pointercancel']) stick.addEventListener(t, () => { id = null; set(0, 0); }); }

// ---- questioning, through the detective's phone ----

let talkingTo = null; let thinking = false; const talks = new Map(); // suspect -> [line]
const mine = () => player(state.you); const LANGS = Object.fromEntries([...$('lang').options].map((o) => [o.value, o.textContent.split(' · ')[0]]));
const bars = () => el('span', { className: 'bars', attrs: { 'aria-hidden': 'true' } }, el('i'), el('i'), el('i'), el('i'));
// The bar at the top of the phone: the translator, and the switch that turns it on.
function phoneBar(s) {
  const same = s.lang === mine().lang;
  const toggle = button(`switch${translating ? ' on' : ''}`, t('Live translation'), () => setLive(!translating)); toggle.setAttribute('role', 'switch'); toggle.setAttribute('aria-checked', translating); toggle.append(el('i'));
  return [el('span', { className: 'app' }, icon('languages'), el('b', {}, 'Sarvam AI')), el('span', { className: 'pair' }, same ? t('You both speak {language}', { language: s.speaks }) : translating ? [el('b', {}, s.speaks), icon('arrow-left-right'), el('b', {}, LANGS[mine().lang])] : el('b', {}, s.speaks)), !same && toggle].flat().filter(Boolean);
}
// Everybody speaks their own language until you ask for a translation. Switching it on also translates what was just said.
function setLive(on, only) {
  unlockAudio(); translating = on; try { localStorage.setItem('translating', on ? '1' : '0'); } catch { /* private browsing */ }
  const foreign = (l) => l && l.native && !l.text && !l.own; let ids = only ?? [];
  if (on && !only) {
    const page = meet?.pages[meet.at];
    if (meet) ids = [...hellos.values()].filter(foreign).sort((p, q) => (p.from === page) - (q.from === page)).map((h) => h.id);
    else if (talkingTo) { ids = (talks.get(talkingTo) ?? []).filter(foreign).slice(-4).map((l) => l.id); const met = hellos.get(talkingTo); if (!talks.get(talkingTo)?.length && foreign(met)) ids = [met.id]; }
  }
  // Whoever is speaking now stops, and says it again in the other language.
  for (let i = queue.length; i--;) if (queue[i].part === (on ? 'native' : 'phone')) queue.splice(i, 1);
  if (playing?.part === (on ? 'native' : 'phone')) hush(true);
  if (meet) { clearTimeout(meet.timer); if (!on) ids = [...hellos.values()].filter((h) => h.native && h.clips?.native === undefined).map((h) => h.id); }
  send({ type: 'live', on, ids }); if (meet && hellos.has(meet.pages[meet.at])) queueHello(hellos.get(meet.pages[meet.at])); drawTalkers();
}
const translateButton = (onclick) => button('translate', t('Live translation'), onclick, 'languages');
function openChat(id) {
  talkingTo = id; thinking = false; closeBook(); closeMap(); stage?.focusOn(id); document.body.classList.add('talking'); $('chat').hidden = false; drawChat(); cover(); if (!isPhone) $('questions').querySelector('button')?.focus();
}
// A clue card that had to wait for the listening bonus is shown now.
function showCard(line) { const id = line?.quiz?.card; if (id) { line.quiz.card = null; const c = state?.clues.find((x) => x.id === id); if (c) toast(t('New clue card: {title}', { title: c.title }), { onclick: () => openCard(c), ms: 9000 }); } }
function closeChat() { if (!talkingTo) return; if (talk.to === talkingTo) stopTalking(true); showCard(talks.get(talkingTo)?.at(-1)); talkingTo = null; hush(true); $('chat').hidden = true; document.body.classList.remove('talking'); cover(); stage?.leaveFocus(); if (state) render(); }
$('closeChat').onclick = closeChat;
// One thing that was said: the passenger's own words, and the translation if the detective wants one.
function bubble(line, old) {
  const on = playing?.id === line.id && playing.part; const own = line.own; const s = suspect(own ? line.to : line.from);
  const native = line.native && el('p', { className: `native${on === 'native' ? ' on' : ''}`, lang: s?.lang ?? '' }, on === 'native' ? bars() : null, line.native);
  const text = el('p', { className: `text${on === 'phone' || (on === 'native' && !line.native) ? ' on' : ''}` }, on === 'phone' ? bars() : null, line.text ?? el('span', { className: 'dots' })); const shown = line.text || !line.native || (translating && !old); // an old line is only translated when you ask for it
  const box = el(own || !line.clips ? 'div' : 'button', { type: 'button', className: `${own ? 'mine' : 'theirs'}${old ? ' old' : ''}` }, own ? [text, native] : [native, shown && text], line.untranslated && el('small', {}, t('This could not be translated.')));
  if (box.tagName === 'BUTTON') { box.onclick = () => sayAgain(line); box.title = t('Hear it again'); }
  return box;
}
// The listening bonus: understand an answer in the passenger's own language before you translate it.
function listening(line) {
  const q = line?.quiz; if (!q || ((line.text || translating) && q.right === undefined)) return null;
  if (!q.open) return button('listen-up', t('What did they say? (+{count} points)', { count: q.points }), () => { q.open = true; drawChat(); }, 'lightbulb');
  const done = q.right !== undefined;
  return el('div', { className: 'quiz' }, el('p', {}, el('b', {}, !done ? t('What did they say?') : q.choice === q.right ? t('Well heard! +{count} points', { count: q.points }) : t('Not quite. This is what they said:'))),
    q.options.map((text, i) => { const b = button(!done ? '' : i === q.right ? 'right' : i === q.choice ? 'wrong' : 'off', text, () => { for (const x of b.parentNode.querySelectorAll('button')) x.disabled = true; send({ type: 'guess', id: line.id, choice: i }); }, done && (i === q.right ? 'check' : i === q.choice && 'x')); b.disabled = done; return b; }));
}
// Whoever is nearest and has not said yet where they were in the dark.
const nextToAsk = (s) => (state.phase === 'hunt' && s.claim ? state.suspects.filter((x) => !x.claim).sort((p, q) => Math.abs(seatX(p) - seatX(s)) - Math.abs(seatX(q) - seatX(s)))[0] : null);
function drawChat() {
  const s = suspect(talkingTo); if (!s) return;
  const then = !thinking && nextToAsk(s); $('askNext').hidden = !then;
  if (then) { const text = t('Ask {name}', { name: then.name }); $('askNext').replaceChildren(photo('person', then.model), el('span', {}, text), icon('chevron-right')); $('askNext').setAttribute('aria-label', text); $('askNext').onclick = () => { closeChat(); go(then.id); }; }
  $('phoneBar').replaceChildren(...phoneBar(s)); $('chatName').textContent = s.name; $('chatRole').textContent = `${sentence(s.role)} ${t('From {state}.', { state: s.home })}`;
  const log = (talks.get(s.id) ?? []).slice(-8); const newest = log.at(-1) ?? hellos.get(s.id); const last = log.findLastIndex((l) => l.own); const met = hellos.get(s.id);
  const choosing = !thinking && !translating && log.at(-1)?.quiz?.open && !log.at(-1).text && log.at(-1).quiz.right === undefined; $('chat').classList.toggle('choosing', Boolean(choosing)); // room for the three choices
  $('chatLog').replaceChildren(...(log.length ? log.map((l, i) => bubble(l, i < last)) : met?.id && (met.text || met.native) ? [bubble(met, true)] : []), ...(!thinking && listening(log.at(-1)) ? [listening(log.at(-1))] : []), ...((!translating || !log.length) && !thinking && !choosing && newest?.native && !newest.text && !newest.own ? [translateButton(() => (log.length ? setLive(true) : setLive(true, [newest.id])))] : []), ...(thinking ? [el('div', { className: 'theirs' }, el('p', { className: 'dots' }))] : []));
  $('chatLog').scrollTop = 1e6; const answers = $('chatLog').querySelectorAll('.theirs'); const latest = !choosing && !thinking && answers[answers.length - 1]; // a long answer is read from its first word
  if (latest) $('chatLog').scrollTop += Math.min(0, latest.getBoundingClientRect().top - $('chatLog').getBoundingClientRect().top - 6);
  if (!choosing) { const result = $('chatLog').querySelector('.quiz'); if (result) $('chatLog').scrollTop += result.getBoundingClientRect().top - $('chatLog').getBoundingClientRect().top - 6; } // the result of a guess stays in view
  const at = $('questions').scrollLeft;
  $('questions').replaceChildren(...s.questions.map((q, i) => { const b = button(q.asked ? 'asked' : '', q.text, () => { hush(true); setThinking(s.id, true); send({ type: 'ask', to: s.id, topic: q.topic }); $('questions').scrollLeft = 0; }, q.asked && 'check'); if (!isPhone && i < 9) b.prepend(el('kbd', { attrs: { 'aria-hidden': 'true' } }, String(i + 1))); b.disabled = thinking; return b; }));
  $('questions').scrollLeft = at;
}
function drawTalkers() { if (talkingTo) drawChat(); else if (meet) drawMeet(); else if (learning && !talk.wanted) drawLearn(); }
function setThinking(id, on) { if (id && id === talkingTo && thinking !== on) { thinking = on; if (!on) status(''); drawChat(); } }
$('askForm').onsubmit = (e) => { e.preventDefault(); unlockAudio(); const text = $('askText').value.trim(); if (!text || !talkingTo || thinking) return; $('askText').value = ''; hush(true); setThinking(talkingTo, true); send({ type: 'text', to: talkingTo, text }); };

function addLine(msg) {
  const known = lines.get(msg.id);
  if (known) { Object.assign(known, msg); if (msg.text) showCard(known); if (msg.from === talkingTo || msg.to === talkingTo) drawChat(); else if (msg.text && !msg.own) subtitle(known); return; }
  lines.set(msg.id, msg); if (lines.size > 60) lines.delete(lines.keys().next().value);
  const s = msg.to ?? (suspect(msg.from) ? msg.from : null);
  if (s) {
    if (!talks.has(s)) talks.set(s, []);
    talks.get(s).push(msg);
    if (msg.from === s) thinking = false;
    if (talkingTo === s) drawChat();
    else if (msg.from === s) subtitle(msg);
    return;
  }
  if (msg.from === 'tte' && state.phase === 'intro') { meetSharma = msg; return drawMeet(); }
  subtitle(msg);
}
// Words of the ticket examiner and of the other detectives, at the bottom of the picture
function subtitle(msg) {
  document.querySelector(`[data-line="${msg.id}"]`)?.remove(); const said = msg.text ?? msg.native;
  const node = el('div', { className: 'say', data: { line: msg.id } }, el('b', {}, msg.own ? t('You') : nameOf(msg.from)), ' ', said, msg.native && msg.text && !msg.untranslated && el('small', {}, msg.native), msg.untranslated && el('small', {}, t('This could not be translated.')));
  if (msg.native && !msg.text && !msg.own) node.append(translateButton(() => setLive(true, [msg.id])));
  if (player(msg.from) && !msg.own) node.append(button('', t('I did not understand'), (e) => { send({ type: 'confused', id: msg.id }); e.target.textContent = t('They were told'); e.target.disabled = true; }));
  node.onclick = (e) => { if (!e.target.closest('button')) node.remove(); };
  $('speech').append(node); while ($('speech').children.length > 2) $('speech').firstChild.remove();
  setTimeout(() => node.remove(), Math.max(9000, said.length * 110));
}
function showLine(id, ms) { const node = document.querySelector(`[data-line="${id}"]`); const line = lines.get(id); if (!node && line && !suspect(line.from) && !line.own && line !== meetSharma) { subtitle(line); } if (node) setTimeout(() => node.remove(), ms + 2500); }

// ---- the beginning: everybody says who they are ----

const hellos = new Map(); // passenger -> { native, text, clips }
let meet = null; let meetSharma = null; // meet = { at: which page, pages: ['victim', s1, …, 'all'] }. Only the player turns the page.
function heardHello({ type, ...msg }) {
  const id = msg.id; if (!hellos.has(id)) hellos.set(id, { from: id }); const h = hellos.get(id);
  if ('audio' in msg) { (h.clips ??= {})[msg.part] = msg.audio; if (meet?.pages[meet.at] === id && partOf(h) === msg.part) queueHello(h); } else { Object.assign(h, msg, { id: `hello-${id}` }); if (meet) drawMeet(); }
}
function queueHello(h) { const part = partOf(h); if (!part || playing?.id === h.id || queue.some((x) => x.id === h.id)) return; queue.push(clipOf(h, part)); playNext(); }
function openMeet() {
  meet = { at: 0, pages: ['victim', ...[...state.suspects].sort((p, q) => seatX(p) - seatX(q)).map((s) => s.id), 'all'] };
  $('meet').hidden = false; document.body.classList.add('meeting'); turnPage(0); cover();
}
function closeMeet() { if (!meet) return; meet = null; hush(); $('meet').hidden = true; document.body.classList.remove('meeting'); cover(); stage?.leaveFocus(); }
function turnPage(at) {
  if (meet.at !== at) hush(); meet.at = at; const id = meet.pages[at];
  // The picture catches up with the new state first.
  setTimeout(() => { if (meet?.pages[meet.at] === id) { if (id === 'all') stage?.visit('bay2'); else stage?.goTo(id, true); } }); drawMeet(); $('meet').scrollTop = 0;
  const h = hellos.get(id); if (h) queueHello(h);
}
function drawMeet() {
  if (!meet) return; const id = meet.pages[meet.at]; const s = suspect(id); const v = state.victim; const h = hellos.get(id); const box = $('meet');
  const skip = button('plainly', t('Skip'), done); function done() { hush(); send({ type: 'ready', phase: 'intro' }); }
  const dots = el('ol', { className: 'dotline', attrs: { 'aria-hidden': 'true' } }, meet.pages.map((_, i) => el('li', { className: i === meet.at ? 'on' : i < meet.at ? 'past' : '' })));
  const row = (label, onclick) => el('div', { className: 'row' }, meet.at > 0 && button('second', t('Back'), () => turnPage(meet.at - 1)), button('primary', label, onclick), id !== 'all' && skip);
  if (state.ready) return;
  if (id === 'all') return box.replaceChildren(dots, el('h2', {}, t('Who is on the train')), el('div', { className: 'gallery' }, meet.pages.slice(0, -1).map((x, i) => { const p = suspect(x) ?? v; const b = button('', null, () => turnPage(i)); b.append(photo('person', p.model), el('b', {}, p.name), el('span', {}, p.role ?? p.who)); return b; })), row(t('I have met everybody'), done));
  const next = row(t('Next'), () => turnPage(meet.at + 1));
  if (!s) return box.replaceChildren(dots, el('h2', {}, v.name), el('p', { className: 'role' }, `${sentence(v.who)} ${t('Compartment {number}.', { number: 2 })}`), el('p', { className: 'said' }, playing?.from === 'tte' ? bars() : null, el('b', {}, 'Sharma ji '), meetSharma?.text ?? el('span', { className: 'dots' })), next);
  box.replaceChildren(el('div', { className: 'phone-bar' }, phoneBar(s)), dots, el('h2', {}, s.name), el('p', { className: 'role' }, `${sentence(s.role)} ${t('From {state}.', { state: s.home })} ${t('Compartment {number}.', { number: s.bay })}`), h?.id ? bubble(h) : el('div', { className: 'theirs' }, el('p', { className: 'dots' })), h?.native && !h.text && !translating ? translateButton(() => setLive(true)) : '', next);
}

// ---- clue cards ----

function foundClue({ id, by, again }) {
  const c = state?.clues.find((x) => x.id === id); if (!c) return;
  const own = again || by === mine().name;
  if (!again) sound?.sting?.();
  if (own && !talkingTo) return openCard(c, !again);
  const pending = own && lines.get(talks.get(talkingTo)?.at(-1)?.id);
  if (pending?.quiz && pending.quiz.right === undefined && !pending.text && !translating) { pending.quiz.card = id; return; } // the card would give the answer away
  toast(own ? t('New clue card: {title}', { title: c.title }) : t('{name} found a clue: {title}', { name: by, title: c.title }), { onclick: () => openCard(c), ms: 9000 });
}
// Objects can be turned round with a finger.
function turntable(name) {
  const view = el('canvas', { className: 'turntable', width: 320, height: 320, attrs: { role: 'img' } }); const ink = view.getContext('2d'); let at = 0; let drag = null; let film = null; let last = 0;
  const page = /^(clipboard|made_(letter|telegram|fines|list))$/.test(name); let sways = page; // a page always faces the reader, until a finger turns it
  const draw = () => { if (!film) return; const { image, size, turns, cols } = film; const i = ((Math.floor(at) % turns) + turns) % turns; ink.drawImage(image, (i % cols) * size, Math.floor(i / cols) * size, size, size, 0, 0, 320, 320); };
  loading.then(() => stage?.spin(name)).then((f) => { film = f; if (!f) return; last = performance.now(); (function round(now = last) { if (!view.isConnected) return; if (sways) at = -1.4 + Math.sin(now / 1400) * 2; else if (!drag && !page) at += Math.min(100, now - last) * 0.0035; last = now; draw(); requestAnimationFrame(round); })(); }).catch(() => {});
  view.onpointerdown = (e) => { sways = false; drag = { x: e.clientX, at }; view.setPointerCapture(e.pointerId); }; view.onpointermove = (e) => { if (drag) at = drag.at - (e.clientX - drag.x) / 11; }; view.onpointerup = view.onpointercancel = () => { drag = null; };
  return view;
}
function openCard(c, fresh = false) {
  const i = state.clues.findIndex((x) => x.id === c.id); const turn = (n) => button('close', null, () => openCard(state.clues[(i + n + state.clues.length) % state.clues.length]), n < 0 ? 'chevron-left' : 'chevron-right', { 'aria-label': n < 0 ? t('Previous card') : t('Next card') });
  const object = !['body', 'person'].includes(c.icon); const hunting = state.phase === 'hunt'; const cards = state.clues.length > 1;
  $('found').replaceChildren(el('article', { data: { clue: c.id } },
    el('div', { className: `pic${c.icon === 'person' ? ' people' : ''}` }, object ? turntable(c.icon) : cardPicture(c), object && el('small', { className: 'hint' }, icon('rotate-3d'), t('Drag to turn it')), button('close shut', null, closeCard, 'x', { 'aria-label': t('Close') })),
    fresh && el('p', { className: 'stamp' }, t('New clue')), el('h2', {}, c.title), el('p', {}, c.text), el('p', { className: 'means' }, icon('lightbulb'), el('span', {}, c.means)),
    hunting && (c.about.length > 0 || THING[c.id]) && el('div', { className: 'chips' }, c.about.map((id) => { const b = button('chip', t('Ask {name}', { name: nameOf(id) }), () => { closeBook(); go(id); }); b.prepend(photo('person', suspect(id).model)); return b; }), !fresh && THING[c.id] && button('chip', t('Go back there'), () => { closeBook(); closeCard(); closeChat(); stage?.goTo(c.id, false); }, 'footprints')),
    el('div', { className: 'pages' }, cards && turn(-1), fresh ? button('primary', t('Keep this card'), closeCard) : el('span', {}, t('Card {number} of {total}', { number: i + 1, total: state.clues.length })), cards && turn(1)),
    !c.by || c.by === mine().name ? null : el('small', {}, t('Found by {name}', { name: c.by }))));
  $('found').hidden = false; $('found').querySelector('.primary, .shut').focus();
}
function closeCard() { if ($('found').hidden) return; $('found').hidden = true; if (talkingTo) stage?.focusOn(talkingTo); else if (!meet) stage?.leaveFocus(); }
$('found').onclick = (e) => { if (e.target === $('found')) closeCard(); };

// ---- directions ----

// Laptops and desktops: a tip shows the walking keys until the player has used them for a second.
let walked = 0; try { walked = localStorage.getItem('walked') === '1' ? Infinity : 0; } catch { /* private browsing */ }
const showKeys = () => { $('keys').hidden = isPhone || !stage || walked > 1000 || !['lobby', 'hunt'].includes(state?.phase); };
if (!isPhone) {
  const down = new Map(); const cap = (code, on) => $('keys').querySelector(`[data-key="${code}"]`)?.classList.toggle('down', on);
  addEventListener('keydown', (e) => { if (!/^Key[WASD]$/.test(e.code) || e.repeat || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('keys').hidden) return; down.set(e.code, performance.now()); cap(e.code, true); });
  addEventListener('keyup', (e) => { if (!down.has(e.code)) return; walked += performance.now() - down.get(e.code); down.delete(e.code); cap(e.code, false); if (walked > 1000) { try { localStorage.setItem('walked', '1'); } catch { /* private browsing */ } showKeys(); } });
}

let leadAt = 0;
const currentLead = () => state?.leads[leadAt % Math.max(1, state.leads.length)];
// "Ask everybody" means: go to the next person who has not answered yet.
const leadTarget = (l) => (l?.id === 'claims' ? state.suspects.find((s) => !s.claim)?.id : l?.where);
function drawLead() {
  const box = $('lead'); let content = null; showKeys();
  if (state.phase === 'lobby') {
    content = [el('h2', {}, t('Look around the train')), el('p', {}, isPhone ? t('Tap the arrows below or any spot on the floor to walk. Drag to look around.') : t('Click the floor or the arrows below to walk, or use W A S D. Drag to look around.')), el('div', { className: 'row' }, startButton(t('Start the journey')))];
  } else if (state.phase === 'hunt') {
    const l = currentLead();
    if (l) content = [el('h2', {}, l.count ? `${l.text} ${l.count}` : l.text), l.why && el('p', {}, l.why), el('div', { className: 'row' }, leadTarget(l) && button('go', l.where === 'accuse' ? t('Open the notebook') : t('Take me there'), () => go(leadTarget(l)), l.where === 'accuse' ? 'book-open' : 'footprints'),
      !l.open && button('ask-hint', t('Hint (−10 points)'), (e) => { e.currentTarget.disabled = true; unlockAudio(); send({ type: 'hint', id: l.id }); }, 'lightbulb', { 'aria-label': t('Hint (−10 points)') }), state.leads.length > 1 && button('', t('Another idea'), () => { leadAt++; drawLead(); drawPlan(); }, 'rotate-ccw'))];
  }
  if (content && state.phase === 'hunt') content[0].onclick = () => sideways.matches && box.querySelector('.go')?.click(); // the whole strip works as the button
  ceiling = null; box.hidden = !content; if (content) box.replaceChildren(...content.filter(Boolean));
}
function startButton(text) { const b = el('button', { type: 'button', className: 'primary', textContent: text, onclick: () => { unlockAudio(); b.disabled = true; b.textContent = t('All aboard…'); send({ type: 'start' }); } }); return b; }

// ---- the notebook ----

let tab = 'people';
function openBook(name = tab) { if (!state || ['lobby', 'intro', 'dark'].includes(state.phase)) return; closeChat(); closeMap(); closeCard(); tab = name; $('book').hidden = false; if (name === 'clues') { seen = state.clues.length; $('bookCount').hidden = true; } drawBook(); $('page').scrollTop = 0; document.body.classList.add('reading'); }
function closeBook() { $('book').hidden = true; document.body.classList.remove('reading'); }
let seen = 0; const toggleBook = (name) => () => ($('book').hidden || tab !== name ? openBook(name) : closeBook());
$('openBook').onclick = toggleBook('people'); $('openClues').onclick = toggleBook('clues'); $('closeBook').onclick = closeBook;
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => openBook(b.dataset.tab);

// The detective's own notes. The game never fills them in: working out who fits is the game.
let notes = {}; try { notes = JSON.parse(sessionStorage.getItem('notes')) ?? {}; } catch { /* private browsing */ }
function note(key, value) { if (key) notes[key] = value; else notes = {}; try { sessionStorage.setItem('notes', JSON.stringify(notes)); } catch { /* private browsing */ } }
// Red always points to a person, green always clears them.
function marks(s) {
  const fact = (kind, name, points, clears) => {
    const key = `${s.id}|${kind}`; const pick = (value, text) => button(value, text, () => { note(key, notes[key] === value ? null : value); drawBook(); $('page').querySelector(`[data-note="${key}|${value}"]`)?.focus(); }, null, { 'data-note': `${key}|${value}`, 'aria-pressed': String(notes[key] === value) });
    return el('div', { className: 'fact', attrs: { role: 'group', 'aria-label': `${s.name}: ${t(name)}` } }, el('span', {}, t(name)), pick('red', points), pick('green', clears));
  };
  const mine = ['where', 'access', 'mark'].map((kind) => notes[`${s.id}|${kind}`]);
  return el('div', { className: 'marks' }, fact('where', 'Where they were in the dark', t('No proof'), t('Proved')), fact('access', story().access, t('Yes'), t('No')), fact('mark', story().mark, t('Yes'), t('No')),
    mine.includes('green') ? el('p', { className: 'sum green' }, icon('check'), t('You cleared this person.')) : mine.every((x) => x === 'red') && el('p', { className: 'sum red' }, icon('gavel'), t('All three marks point to this person.')));
}
// t('Where they were in the dark')
let guiding = true; try { guiding = localStorage.getItem('guided') !== '1'; } catch { /* private browsing */ }
function setGuide(on) { guiding = on; if (!on) try { localStorage.setItem('guided', '1'); } catch { /* private browsing */ } drawBook(); if (on) $('page').scrollTop = 0; }
function guide() {
  if (!guiding) return button('second how', t('How to use this notebook'), () => setGuide(true), 'lightbulb');
  const step = (...content) => el('li', {}, el('div', {}, ...content));
  return el('section', { className: 'guide' }, el('h3', {}, t('How to use this notebook')), el('ol', {},
    step(t('Question the passengers and collect clue cards. People can lie. Clue cards never do.')),
    step(t('Each person has three questions. When a clue gives you the answer, tap red or green.')),
    step(el('b', { className: 'key red' }, t('Red')), ' ', t('points to this person.'), ' ', el('b', { className: 'key green' }, t('Green')), ' ', t('clears this person.')),
    step(t('One green mark is enough to clear somebody. Only the murderer has three red marks.'))),
    el('div', { className: 'row' }, button('primary', t('Got it'), () => setGuide(false)), state.phase === 'hunt' && button('plainly', t('Show me the buttons again'), () => { closeBook(); openTour(); })));
}
// Who everybody is, and what connects them to the victim.
function background() {
  const v = state.victim; const row = (name, ...content) => el('div', {}, el('dt', {}, name), el('dd', {}, ...content)); const quote = (text) => `\u201c${text}\u201d`;
  return [el('h2', {}, t('Who is who')), el('p', {}, t('Everything you know about the people on this train. It grows when you question them.')), el('ul', { className: 'people' },
    el('li', { className: 'dead' }, photo('person', v.model), el('div', {}, el('h3', {}, v.name), el('p', { className: 'role' }, t('The victim')), el('p', {}, `${sentence(v.who)} ${sentence(v.nature)}`))),
    state.suspects.map((s) => el('li', {}, photo('person', s.model), el('div', {}, el('h3', {}, s.name), el('p', { className: 'role' }, sentence(s.role)), el('dl', {},
      row(t('Home'), s.home), row(t('Language'), s.langName === s.speaks ? s.speaks : `${s.langName} · ${s.speaks}`), row(t('Seat'), t('Compartment {number}.', { number: s.bay })),
      row(t('How they knew {name}', { name: v.name }), quote(s.tie)),
      row(t('Their trouble with {name}', { name: v.name }), s.motive ? quote(s.motive) : state.phase === 'hunt' ? button('ask-them', t('Ask {name}', { name: s.name }), () => go(s.id), 'message-circle') : '?'),
      row(t('Where they were in the dark'), s.claim ? quote(s.claim) : '?'),
      row(t('Old stories'), s.stories?.length ? s.stories.map((x) => el('p', {}, el('b', {}, x.with), `: ${x.title}`)) : '?'))))))];
}
function drawBook() {
  for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  const page = $('page'); const top = page.scrollTop; const left = state.total - state.clues.length;
  if (tab === 'people') page.replaceChildren(el('h2', {}, t('Who did it?')), guide(), el('p', {}, t(story().rule)),
    el('ul', { className: 'suspects' }, state.suspects.map((s) => el('li', {}, photo('person', s.model), el('div', {}, el('h3', {}, s.name), el('p', { className: 'role' }, `${sentence(s.role)} ${t('From {state}.', { state: s.home })} ${t('Compartment {number}.', { number: s.bay })}`), s.claim && el('p', { className: 'claim' }, el('b', {}, t('In the dark:')), ' ', s.claim), marks(s)),
      el('div', { className: 'do' }, state.phase === 'hunt' && button('second', t('Question'), () => go(s.id), 'message-circle'), ['hunt', 'accuse'].includes(state.phase) && button('second accuse', state.myVote === s.id ? t('Accused') : t('Accuse'), () => confirmAccuse(s), 'gavel', { 'aria-pressed': String(state.myVote === s.id) }))))));
  if (tab === 'background') page.replaceChildren(...background());
  if (tab === 'clues') page.replaceChildren(el('h2', {}, t('{found} of {total} clue cards', { found: state.clues.length, total: state.total })), el('p', {}, state.clues.length ? t('Tap a card to look at it closely. You do not need all of them to name the murderer.') : t('Search the train and question people. Every find becomes a card here.')), state.phase === 'hunt' ? nextClues() : '', el('div', { className: 'cards' }, [...state.clues].reverse().map((c) => { const b = button('card', null, () => openCard(c)); b.append(cardPicture(c), el('h3', {}, c.title), el('p', {}, c.text)); if (c.by && state.players.length > 1) b.append(el('small', {}, t('Found by {name}', { name: c.by }))); return b; }), left > 0 && el('div', { className: 'card blank' }, t('{count} more to find', { count: left }))));
  if (tab === 'story') page.replaceChildren(el('h2', {}, state.title), caseText(), el('h2', {}, t('What to do next')), el('ul', { className: 'steps' }, state.leads.map((l) => el('li', {}, icon('footprints'), el('span', {}, el('b', {}, l.text), ' ', l.why)))));
  page.scrollTop = top;
}
// The clue page also says where the next cards are.
function nextClues() {
  const to = state.leads.filter((l) => l.where !== 'accuse' && leadTarget(l)).slice(0, 2);
  return to.length ? el('section', { className: 'next-clues' }, el('h3', {}, t('Where to look next')), to.map((l) => el('div', {}, el('p', {}, el('b', {}, l.text), ' ', l.why), button('go', t('Take me there'), () => { closeBook(); go(leadTarget(l)); }, 'footprints')))) : '';
}
const caseText = () => el('div', { className: 'two file-in' }, photo('person', state.victim.model, 'face'), el('div', {}, el('p', {}, el('b', {}, `${state.victim.name}. ${sentence(state.victim.who)}`)), el('p', {}, sentence(state.victim.nature))));

function confirmAccuse(s) {
  $('found').replaceChildren(el('article', {}, el('div', { className: 'pic' }, photo('person', s.model)), el('h2', {}, t('Accuse {name}?', { name: s.name })), el('p', {}, t('This ends the investigation. You only get one try.')), el('div', { className: 'steps' }, button('primary', t('Yes, accuse {name}', { name: s.name }), () => { closeCard(); closeBook(); send({ type: 'accuse', target: s.id }); }), button('second', t('Not yet'), closeCard))));
  $('found').hidden = false; $('found').querySelector('.second').focus();
}

// ---- the first look round: where each button is ----

let tour = null; // which step
const TOUR = () => [
  ['lead', t('What to do next'), t('This card always knows a good next step. Tap the red button and you walk there.')],
  ['openClues', t('Clue cards'), t('Every clue you find is kept here, and it shows where to look next.')],
  ['openBook', t('Notebook'), t('Read about the passengers, note what you found out, and accuse the murderer.')],
  ['plan', t('The train'), t('Tap a part of the coach to walk there.')],
].filter(([id]) => $(id).getClientRects().length);
function openTour() { tour = 0; drawTour(); }
function closeTour() { if (tour === null) return; tour = null; $('tour').hidden = true; try { localStorage.setItem('toured', '1'); } catch { /* private browsing */ } }
function drawTour() {
  if (tour === null) return; const steps = TOUR(); const step = steps[tour]; if (!step || state?.phase !== 'hunt') return closeTour();
  const [id, name, text] = step; const last = tour === steps.length - 1; const box = $('tour'); box.hidden = false;
  const card = el('article', {}, el('h2', {}, name), el('p', {}, text), el('div', { className: 'row' }, button('primary', last ? t('Start searching') : t('Next'), () => { tour++; drawTour(); }), !last && button('plainly', t('Skip'), closeTour), el('span', { className: 'of' }, `${tour + 1} / ${steps.length}`)));
  const ring = el('i'); box.replaceChildren(ring, card);
  const at = $(id).getBoundingClientRect(); const base = box.getBoundingClientRect(); const gap = 7; const below = at.top + at.height / 2 < base.top + base.height / 2;
  Object.assign(ring.style, { left: `${at.left - base.left - gap}px`, top: `${at.top - base.top - gap}px`, width: `${at.width + gap * 2}px`, height: `${at.height + gap * 2}px` });
  const left = Math.max(10, Math.min(base.width - card.offsetWidth - 10, at.left - base.left + at.width / 2 - card.offsetWidth / 2)); const top = below ? at.bottom - base.top + gap + 12 : at.top - base.top - gap - 12 - card.offsetHeight;
  Object.assign(card.style, { left: `${left}px`, top: `${Math.max(8, Math.min(base.height - card.offsetHeight - 8, top))}px` }); card.querySelector('.primary').focus({ preventScroll: true });
}
addEventListener('resize', () => setTimeout(drawTour, 60));

// ---- the big moments ----

function showVeil(content, plain = false) { const v = $('veil'); v.hidden = !content; v.classList.toggle('plain', plain); document.body.classList.toggle('veiled', Boolean(content)); if (content) v.replaceChildren(...[content].flat()); }
let veilKey = '';
function drawVeil() {
  const { phase } = state; if (phase === 'reveal' && learning) return veilKey === 'learn' ? null : drawLearn();
  const key = JSON.stringify([phase, document.documentElement.lang, state.round, state.ready, state.myVote, state.title, state.victim.who, state.result, state.reviewed, state.players.map((p) => [p.voted, p.online])]);
  if (key === veilKey) return; veilKey = key;
  if (phase === 'dark') return showVeil([el('div', {}, el('h2', {}, t('11 at night. The lights go out.')), el('p', {}, t('Lightning has hit the train. Stay where you are.')))], true);
  if (phase === 'brief') {
    const step = (name, text) => el('li', {}, icon(name), el('span', {}, text));
    return showVeil(el('div', { className: 'file' }, el('h1', {}, state.title), el('div', { className: 'two' }, photo('person', state.victim.model), el('div', {}, el('h2', {}, t('{name} has been murdered', { name: state.victim.name })), el('p', {}, sentence(state.victim.who)), el('p', {}, el('b', {}, t(story().found)), ' ', t('It happened in the six minutes when the lights were out. All the doors are locked, so the murderer is still on this train.')))),
      el('ul', { className: 'steps' }, step('search', t('Search the train. A label floats over everything you can use. Tap it.')), step('languages', t('Question the five passengers. Each speaks another language. Tap Live translation to understand them.')), step('footprints', t('Not sure? The card at the top always tells you what to try next.')), step('gavel', t('Accuse the murderer in your notebook before {station}.', { station: state.station }))),
      el('div', { className: 'row' }, !state.ready && button('primary', t('Start the investigation'), () => { unlockAudio(); send({ type: 'ready', phase: 'brief' }); }))));
  }
  if (phase === 'accuse') {
    return showVeil(el('div', { className: 'file' }, el('h1', {}, t('Who is the murderer?')), el('p', {}, t('{station} is just ahead. The police are waiting for one name.', { station: state.station })), el('div', { className: 'pick' }, state.suspects.map((s) => el('button', { type: 'button', onclick: () => send({ type: 'accuse', target: s.id }), attrs: { 'aria-pressed': String(state.myVote === s.id) } }, photo('person', s.model), s.name))), !state.myVote && button('second', t('Look at the notebook'), () => openBook('people'))));
  }
  if (phase === 'reveal') {
    const r = state.result; const k = suspect(r.killer); const me = player(state.you); const right = me.votedFor === r.killer;
    return showVeil(el('div', { className: 'file' }, el('h1', {}, r.caught ? t('Case solved') : t('The murderer got away')), el('div', { className: 'two' }, photo('person', k.model), el('div', {}, el('h2', {}, r.who), el('p', {}, r.why), el('p', {}, el('b', {}, me.votedFor ? (right ? t('You named the right person.') : t('You accused {name}, who is innocent.', { name: nameOf(me.votedFor) })) : t('You did not name anybody in time.'))))),
      el('ol', { className: 'proofs' }, r.proofs.map((p) => el('li', {}, el('span', {}, p)))), el('ul', { className: 'scores' }, [...state.players].sort((a, b) => b.score - a.score).map((p) => el('li', {}, el('span', {}, p.name + (p.votedFor ? ` · ${nameOf(p.votedFor)}` : '')), el('b', {}, t('{count} points', { count: p.score }))))), reviewCard(), learnCard(), el('div', { className: 'row' }, startButton(t('Next train, new mystery')))));
  }
  showVeil(null);
}

// ---- after the case: what the player thinks of the game ----

let review = { round: null, stars: 0, words: '', sending: false }; const reviewBox = el('section', { className: 'review' });
const reviewMic = button('mic', null, null, 'mic'); talkButton(reviewMic, () => 'review');
function reviewCard() { if (!state.reviews) return null; if (review.round !== state.round) review = { round: state.round, stars: 0, words: '', sending: false }; drawReview(); return reviewBox; }
function drawReview() {
  if (state.reviewed) return reviewBox.replaceChildren(el('p', { className: 'thanks' }, icon('check'), t('Thank you! Your review has been sent.')));
  const stars = el('div', { className: 'stars', attrs: { role: 'group', 'aria-label': t('Your stars') } }, [1, 2, 3, 4, 5].map((n) => button(n <= review.stars ? 'on' : '', null, () => { review.stars = n; drawReview(); }, 'star', { 'aria-label': `${n} / 5`, 'aria-pressed': String(n === review.stars) })));
  const top = el('div', { className: 'ask-stars' }, el('b', {}, t('How was your journey?')), stars); if (!review.stars) return reviewBox.replaceChildren(top);
  const words = el('textarea', { rows: 2, maxLength: 1000, value: review.words, placeholder: t('What did you like? What should be better?'), oninput: () => { review.words = words.value; }, attrs: { 'aria-label': t('What did you like? What should be better?') } });
  const speak = reviewMic; speak.setAttribute('aria-label', t('Tap and say it'));
  const post = button('primary', review.sending ? t('Sending…') : t('Send my review'), () => { if (talk.wanted) return stopTalking(); status(''); review.sending = true; drawReview(); send({ type: 'review', stars: review.stars, text: review.words, phone: isPhone }); }); post.disabled = review.sending;
  reviewBox.replaceChildren(top, el('div', { className: 'words' }, words, speak), el('div', { className: 'row' }, post, el('small', {}, t('Your detective name, your stars and your words go to the makers of this game.'))));
}

// ---- after the case: a few words in the languages of the five passengers ----

let learning = null; const attempts = new Map(); // which passenger, and what was heard: "ta-IN:2" -> { text, good }
let learnt = new Set(); try { learnt = new Set(JSON.parse(localStorage.getItem('learnt')) ?? []); } catch { /* private browsing */ }
const heardLines = new Map(); // what each passenger said tonight, with the meaning
const neighbours = () => state.suspects.filter((s) => s.lang !== mine().lang && PHRASES[s.lang]);
function learnCard() {
  const list = neighbours(); const b = button('learn-card', null, () => { unlockAudio(); hush(); learning = list[0].id; drawVeil(); $('veil').scrollTop = 0; });
  b.append(el('span', { className: 'faces' }, list.map((s) => photo('person', s.model))), el('span', {}, el('b', {}, t('Say hello to your neighbours')), el('span', {}, t('You met {count} languages tonight. Learn a few words of each, and let Sarvam AI check how you say them.', { count: list.length }))), icon('chevron-right'));
  return b;
}
function drawLearn() {
  const s = suspect(learning); if (!heardLines.has(s.id)) { heardLines.set(s.id, []); send({ type: 'heard', from: s.id }); }
  const tonight = heardLines.get(s.id); const count = [...learnt].length; const top = $('veil').scrollTop; veilKey = 'learn';
  const row = (i) => {
    const key = `${s.lang}:${i}`; const [say, sound] = PHRASES[s.lang][i]; const tried = attempts.get(key); const on = playing?.key === key;
    const listen = button('hear', null, () => { unlockAudio(); hush(); send({ type: 'phrase', key }); }, 'volume-2', { 'aria-label': t('Listen') });
    const speakUp = button('try', null, null, 'mic', { 'aria-label': t('Tap and say it') }); talkButton(speakUp, () => `phrase:${key}`);
    return el('li', { className: learnt.has(key) ? 'known' : '' }, listen, el('div', {}, el('p', { className: 'say-it', lang: s.lang }, on && bars(), say), el('p', { className: 'sounds' }, el('i', {}, sound), ' · ', t(MEANS[i])),
      tried && el('p', { className: tried.good ? 'good' : 'again' }, tried.good ? t('Well said! {name} understood you.', { name: s.name }) : t('I heard: {text}. Listen once more and try again.', { text: tried.text }))), speakUp);
  };
  showVeil(el('div', { className: `file learn${!$('veil').hidden && $('veil').querySelector('.learn') ? ' still' : ''}` }, el('h1', {}, t('Say hello to your neighbours')), el('p', {}, t('Tap the speaker to listen. Then tap the microphone and say it yourself.')),
    el('div', { className: 'neighbours', attrs: { role: 'tablist' } }, neighbours().map((n) => { const b = button('', null, () => { learning = n.id; hush(); drawLearn(); }, null, { role: 'tab', 'aria-selected': String(n.id === s.id) }); b.append(photo('person', n.model), el('span', {}, n.speaks)); return b; })),
    el('ul', { className: 'phrases' }, PHRASES[s.lang].map((_, i) => row(i))),
    tonight.length > 0 && el('h2', {}, t('What {name} told you tonight', { name: s.name })), tonight.length > 0 && el('ul', { className: 'phrases heard' }, tonight.map((l) => { const key = `heard:${l.id}`; return el('li', {}, button('hear', null, () => { unlockAudio(); hush(); send({ type: 'phrase', key }); }, 'volume-2', { 'aria-label': t('Listen') }), el('div', {}, el('p', { className: 'say-it', lang: s.lang }, playing?.key === key && bars(), l.native), l.text && el('p', { className: 'sounds' }, l.text))); })),
    el('p', { className: 'count' }, t('Phrases you can say: {count}. Every new train brings new languages.', { count })),
    el('div', { className: 'row' }, startButton(t('Next train, new mystery')), button('second', t('Back to the case'), () => { learning = null; hush(); drawVeil(); $('veil').scrollTop = 0; }))));
  $('veil').scrollTop = top;
}
function heardPhrase({ key, audio }) { if (!learning) return; queue.push({ id: `phrase-${key}`, key, from: learning, audio, text: '' }); playNext(); }
function saidPhrase({ key, text, good }) {
  attempts.set(key, { text, good }); if (good) { learnt.add(key); sound?.chime(); try { localStorage.setItem('learnt', JSON.stringify([...learnt])); } catch { /* private browsing */ } }
  if (learning) drawLearn();
}

// The last storylines on this device, so that the next journey is a different one.
function played() { try { return JSON.parse(localStorage.getItem('played')) ?? []; } catch { return []; } }
function remember(id) { try { localStorage.setItem('played', JSON.stringify([...played().filter((x) => x !== id), id].slice(-4))); } catch { /* private browsing */ } }

function changePhase(from, to) {
  if (to === 'intro') { talks.clear(); hellos.clear(); meetSharma = null; leadAt = 0; note(null); learning = null; heardLines.clear(); seen = 0; sound?.horn(); }
  if (to === 'intro') openMeet(); else closeMeet();
  if (to === 'dark') { $('toasts').replaceChildren(); $('speech').replaceChildren(); setTimeout(() => state?.phase === 'dark' && sound?.thunder(), 600); setTimeout(() => state?.phase === 'dark' && sound?.scream(), 5200); }
  if (to === 'intro') remember(state.scene.story);
  if (to === 'hunt') $('speech').replaceChildren(); // they have just heard it
  if (to === 'hunt') { let toured = null; try { toured = localStorage.getItem('toured'); } catch { /* private browsing */ } if (!toured) setTimeout(() => state?.phase === 'hunt' && !talkingTo && $('book').hidden && openTour(), 700); }
  if (to !== 'hunt') { closeTour(); closeChat(); closeBook(); closeMap(); closeCard(); }
  if (to === 'accuse' || to === 'reveal') sound?.chime();
  sound?.pace({ lobby: 0, accuse: 0.45, reveal: 0 }[to] ?? 1);
}

// ---- drawing everything ----

function render() {
  if (!state) return;
  THING = clues(state); stage?.sync(state); document.body.dataset.phase = state.phase;
  if (state.phase === 'lobby') for (const p of [state.victim, ...state.suspects]) photo('person', p.model); // ready before they are needed
  drawVeil(); drawLead(); drawPlan(); if (talkingTo) drawChat(); if (!$('book').hidden) drawBook(); if (!$('map').hidden) drawMap(); if (meet) drawMeet();
  $('openBook').hidden = $('openClues').hidden = ['lobby', 'intro', 'dark', 'brief'].includes(state.phase); $('foot').hidden = !['lobby', 'hunt'].includes(state.phase);
  const fresh = state.clues.length - seen; $('bookCount').hidden = fresh <= 0; $('bookCount').textContent = fresh;
  tick();
}
function tick() {
  if (!state) return; const { phase } = state; const now = Date.now() + skew; const left = state.endsAt ? Math.max(0, state.endsAt - now) : 0;
  $('lineLabel').textContent = phase === 'lobby' ? t('At the platform') : state.station;
  $('clock').textContent = ['hunt', 'accuse'].includes(phase) ? `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}` : '';
  const done = phase === 'hunt' ? (now - state.startedAt) / (state.endsAt - state.startedAt) : ['accuse', 'reveal'].includes(phase) ? 1 : 0; 
  $('line').style.setProperty('--done', Math.min(1, Math.max(0, done))); $('line').classList.toggle('late', phase === 'hunt' && left < 60_000); $('line').classList.toggle('still', ['lobby', 'reveal'].includes(phase));
}
setInterval(tick, 500);
// Puts the page itself into the player's language.
const small = matchMedia('(max-width: 760px)');
function showWords() {
  for (const n of document.querySelectorAll('[data-t]')) n.textContent = t(n.dataset.t);
  for (const n of document.querySelectorAll('[data-t-label]')) n.setAttribute(n.tagName === 'INPUT' ? 'placeholder' : 'aria-label', t(n.dataset.tLabel));
  showMute(); ceiling = null;
}
$('lang').onchange = () => speak($('lang').value).then(showWords); addEventListener('load', () => $('lang').onchange());

// ---- buttons and keys ----

function showMute() { const text = muted ? t('Turn the train sound on') : t('Turn the train sound off'); $('mute').replaceChildren(icon(muted ? 'volume-x' : 'volume-2'), el('span', {}, text)); $('mute').setAttribute('aria-label', text); } showMute();
$('mute').onclick = () => { muted = !muted; try { localStorage.setItem('muted', muted ? '1' : '0'); } catch { /* private browsing */ } sound?.mute(muted); showMute(); };
$('leave').onclick = () => { if (['lobby', 'reveal'].includes(state?.phase) || confirm(t('Leave the train? Your case will be lost.'))) { send({ type: 'leave' }); backToStart(); } };
$('upright').onclick = () => chooseHold('upright'); $('lay').onclick = () => chooseHold('sideways'); document.body.classList.toggle('upright', hold === 'upright');
// The keyboard hides half of a sideways phone: keep the question box right above it.
const typing = () => { const v = visualViewport; const up = document.activeElement === $('askText') ? Math.max(0, innerHeight - v.height - v.offsetTop) : 0; document.body.classList.toggle('typing', up > 80); $('chat').style.setProperty('--keys', `${up}px`); };
if (isPhone && window.visualViewport) { visualViewport.addEventListener('resize', typing); visualViewport.addEventListener('scroll', typing); $('askText').addEventListener('blur', () => setTimeout(typing, 100)); }
$('more').onclick = () => $('menu').classList.toggle('open'); addEventListener('pointerdown', (e) => { if (!e.target.closest('#menu, #more')) $('menu').classList.remove('open'); });
addEventListener('keydown', (e) => {
  if (!state) return;
  if (e.key === 'Escape') return !$('found').hidden ? closeCard() : talkingTo ? closeChat() : (closeBook(), closeMap());
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.repeat) return;
  // The number keys pick a question, or an answer of the listening bonus. Enter turns the page of the introductions.
  if (talkingTo && $('found').hidden && /^(Digit|Numpad)[1-9]$/.test(e.code)) return ($('chatLog').querySelector('.quiz button:not(:disabled)') ? $('chatLog').querySelectorAll('.quiz button') : $('questions').children)[e.code.at(-1) - 1]?.click();
  if (e.key === 'Enter' && e.target === document.body) return (meet ? $('meet') : state.phase === 'brief' ? $('veil') : null)?.querySelector('.primary')?.click();
  if (e.code === 'KeyE' && near && !talkingTo && $('found').hidden && $('book').hidden) go(near);
  if (e.code === 'KeyM' && ['lobby', 'hunt'].includes(state.phase)) $('map').hidden ? openMap() : closeMap();
  if (e.code === 'KeyN') $('book').hidden ? openBook() : closeBook();
});
$('joinForm').onsubmit = (e) => {
  e.preventDefault(); unlockAudio(); holdPhone(); joinProblem(''); $('joinButton').disabled = true;
  const me = { name: $('name').value.trim(), lang: $('lang').value, voice: document.querySelector('[name=voice]:checked').value };
  try { localStorage.setItem('me', JSON.stringify(me)); } catch { /* private browsing */ }
  store.clear(); connect({ type: 'join', live: translating, played: played(), ...me });
};
try { const me = JSON.parse(localStorage.getItem('me')); if (me) { $('name').value = me.name; $('lang').value = me.lang; document.querySelector(`[name=voice][value=${me.voice}]`).checked = true; } } catch { /* first visit */ }
addEventListener('pointerdown', () => { if (audioCtx) unlockAudio(); });
const saved = store.get(); if (saved) { $('joinButton').disabled = true; connect(); }

// Counts visits with Vercel Web Analytics, on the live site only. It uses no cookies and never sees what you say or type.
if (location.hostname.endsWith('.vercel.app')) document.head.append(el('script', { defer: true, src: '/_vercel/insights/script.js' }));
