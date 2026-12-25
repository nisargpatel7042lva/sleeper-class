import { trainSound } from './sound.js';

const $ = (id) => document.getElementById(id);
const store = {
  get() { try { return JSON.parse(sessionStorage.getItem('ride')); } catch { return null; } },
  set(value) { try { sessionStorage.setItem('ride', JSON.stringify(value)); } catch { /* private browsing */ } },
  clear() { try { sessionStorage.removeItem('ride'); } catch { /* private browsing */ } },
};

let ws = null;
let state = null;
let clockSkew = 0;
let retries = 0;
let leaving = false;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
}
let statusTimer = 0;
function status(text, bad = false) {
  clearTimeout(statusTimer);
  if (text && text !== 'Translating…') statusTimer = setTimeout(() => { $('status').textContent = ''; measure(); }, 6000);
  $('status').textContent = text;
  $('status').classList.toggle('bad', bad);
  measure();
}
const send = (message) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message)); };
const person = (id) => state?.players.find((p) => p.id === id);
const nameOf = (id) => (id === 'tte' ? 'TTE' : person(id)?.name ?? 'Passenger');

// ---- the 3D train. If it cannot load, the page falls back to a plain chat. ----

let stage = null;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
import('./scene/index.js').then(({ createStage }) => {
  stage = createStage($('scene'), { still });
  stage.onFrame = place;
  stage.onStorm = () => sound?.thunder();
  document.body.classList.add('has3d');
  if (state) { stage.enter(); render(); }
  measure();
}).catch((err) => console.warn('No 3D here, using the plain page', err));

// ---- speech bubbles, name tags and flying emoji sit on top of the 3D picture ----

const bubbles = new Map(); // passenger id -> { node, until }
function bubble(id, { text, original, kind = '', lineId }) {
  dropBubble(id);
  const who = person(id);
  const node = el('div', { className: `bubble ${kind}` });
  if (kind === 'dots') node.append(el('i'), el('i'), el('i'));
  else {
    if (kind !== 'stamp') node.append(el('b', { textContent: id === 'tte' ? 'TTE' : id === state?.you ? 'You' : `${who?.name ?? 'Passenger'} · ${who?.langName ?? ''}` }));
    const words = el('p');
    // Words light up as they are spoken.
    for (const word of text.split(/(?<=\s)/)) words.append(el('span', { textContent: word }));
    node.append(words);
    if (original) node.append(el('small', { textContent: original }));
    if (lineId && id !== 'tte' && id !== state?.you) node.append(askAgain(lineId, id));
  }
  $('overlay').append(node);
  const entry = { node, words: [...node.querySelectorAll('p span')], x: null };
  bubbles.set(id, entry);
  place();
  return entry;
}
function dropBubble(id) { bubbles.get(id)?.node.remove(); bubbles.delete(id); }
function sayProgress(entry, part) {
  const upTo = Math.ceil(entry.words.length * Math.min(1, part * 1.06));
  entry.words.forEach((w, i) => w.classList.toggle('said', i < upTo));
}
const flying = new Set();
let box = { top: 0, bottom: 0 };
function measure() {
  const top = $('top').getBoundingClientRect(); const bottom = $('bottom').getBoundingClientRect();
  box = { top: top.bottom, bottom: bottom.top, wide: innerWidth >= 900 };
  // On a wide screen the panel covers only the ceiling, so the picture can slide up under it.
  stage?.insets(state ? (box.wide ? Math.max(0, top.bottom - 90) : top.bottom) : 0, state ? (box.wide ? innerHeight - bottom.top - 30 : innerHeight - bottom.top) : joinInset(), !state && innerWidth >= 900 ? 500 : 0);
}
const joinInset = () => (innerWidth >= 900 ? 0 : innerHeight * 0.5);
function place() {
  if (!stage || !state) return;
  sound?.pace(stage.speed);
  for (const [id, { node }] of bubbles) {
    const w = node.offsetWidth; const h = node.offsetHeight;
    const beside = box.wide && !node.classList.contains('stamp') && !node.classList.contains('dots');
    node.classList.toggle('beside', beside);
    if (beside) {
      // Wide screens have room next to the head, on the side nearer the middle.
      const face = stage.face(id);
      if (!face) continue;
      const right = face.x < innerWidth * 0.55;
      const left = right ? Math.min(innerWidth - w - 8, face.x + face.r + 18) : Math.max(8, face.x - face.r - 18 - w);
      const top = Math.min(box.bottom - h - 14, Math.max(box.top + 8, face.y - h * 0.45));
      node.style.transform = `translate(${left}px, ${top}px)`;
      node.classList.toggle('left', !right);
      node.style.setProperty('--tail', `${Math.min(h - 20, Math.max(20, face.y - top))}px`);
      continue;
    }
    const at = stage.over(id);
    if (!at) continue;
    const left = Math.min(innerWidth - w - 8, Math.max(8, at.x - w / 2));
    const top = Math.min(box.bottom - h - 14, Math.max(box.top + 6, at.y - h - 12));
    node.style.transform = `translate(${left}px, ${top}px)`;
    node.style.setProperty('--tail', `${Math.min(w - 22, Math.max(22, at.x - left))}px`);
  }
  // Name tags: nearest passenger first, and one further back moves up if the two would touch.
  const placed = [];
  const tags = [...$('berths').children].map((tag) => ({ tag, at: stage.under(tag.dataset.player), w: tag.offsetWidth, h: tag.offsetHeight })).filter((t) => t.at).sort((a, b) => b.at.y - a.at.y);
  for (const { tag, at, w, h } of tags) {
    const x = Math.min(innerWidth - w / 2 - 6, Math.max(w / 2 + 6, at.x));
    let y = Math.min(box.bottom - h - 6, at.y);
    for (const o of placed) if (Math.abs(o.x - x) < (o.w + w) / 2 + 4 && y + h + 4 > o.y && y < o.y + o.h + 4) y = o.y - h - 4;
    placed.push({ x, y, w, h });
    tag.style.transform = `translate(${x - w / 2}px, ${y}px)`;
  }
  for (const pop of flying) { const at = stage.over(pop.from); if (at) { pop.node.style.left = `${at.x}px`; pop.node.style.top = `${at.y}px`; } }
}
addEventListener('resize', () => { measure(); place(); });

// ---- sound out: clips play one after another, and wait while you are talking ----

const Audio = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;
let sound = null;
let playing = false;
let stopClip = null; // ends the clip that is playing now
let run = 0; // goes up when you leave, so an old clip cannot touch a new ride
const queue = [];
const lines = new Map();
function unlockAudio() {
  if (!audioCtx) { audioCtx = new Audio(); sound = trainSound(audioCtx); sound.mute(muted); }
  if (audioCtx.state !== 'running') audioCtx.resume().catch(() => {});
}
let muted = false;
try { muted = localStorage.getItem('muted') === '1'; } catch { /* private browsing */ }

// Turns a sound into mouth shapes: how loud it is, and whether it is an "oo" or an "ee".
function follow(node) {
  const analyser = audioCtx.createAnalyser(); analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0.4;
  node.connect(analyser);
  const wave = new Float32Array(1024); const bins = new Uint8Array(512); const hz = audioCtx.sampleRate / 1024;
  const sum = (from, to) => { let n = 0; for (let i = Math.round(from / hz); i < to / hz; i++) n += bins[i]; return n / ((to - from) / hz); };
  return () => {
    analyser.getFloatTimeDomainData(wave); analyser.getByteFrequencyData(bins);
    let power = 0; for (const x of wave) power += x * x;
    const low = sum(250, 900); const high = sum(1600, 3800);
    return { loud: Math.min(1, Math.max(0, Math.sqrt(power / 1024) * 5.2 - 0.04)), round: Math.max(-1, Math.min(1, (low - high * 1.5) / 90)) };
  };
}
// Mouth movement when there is no sound to follow.
const pretend = (strength) => () => { const t = performance.now() / 1000; return { loud: strength * Math.max(0, Math.sin(t * 17) * 0.5 + Math.sin(t * 11.3) * 0.5 + 0.25), round: Math.sin(t * 5.1) }; };
const readingTime = (text) => Math.min(9000, Math.max(1800, text.length * 65));

function enqueue(id, audio) {
  const line = lines.get(id);
  if (!line || line.queued) return;
  line.queued = true;
  queue.push({ ...line, audio });
  playNext();
}
async function playNext() {
  if (playing || talk.wanted || !queue.length) return;
  playing = true;
  const mine = run;
  const { id, from, text, original, audio } = queue.shift();
  const row = document.querySelector(`[data-line="${id}"]`);
  let buffer = null;
  if (audio && audioCtx) {
    try { buffer = await audioCtx.decodeAudioData(Uint8Array.from(atob(audio), (c) => c.charCodeAt(0)).buffer); } catch (err) { console.warn('Could not play a clip', err); }
  }
  if (mine !== run) return;
  stopWaiting();
  const length = buffer ? buffer.duration * 1000 : readingTime(text);
  const entry = bubble(from, { text, original, lineId: id, kind: from === 'tte' ? 'tte' : '' });
  row?.classList.add('playing');
  sound?.quiet(true);
  const started = performance.now();
  const reveal = setInterval(() => sayProgress(entry, (performance.now() - started) / length), 90);
  await new Promise((done) => {
    stopClip = done;
    if (!buffer) { stage?.speak(from, pretend(0.8)); return setTimeout(done, length); }
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(audioCtx.destination);
    stage?.speak(from, follow(source));
    source.onended = done;
    stopClip = () => { source.stop(); done(); };
    source.start();
    // onended never fires if the phone suspends the audio, so do not wait for ever.
    setTimeout(done, length + 1500);
  });
  stopClip = null;
  clearInterval(reveal);
  if (mine !== run) return;
  sayProgress(entry, 1);
  row?.classList.remove('playing');
  stage?.hush(from);
  playing = false;
  // Leave the words up for a moment if nobody else is about to speak.
  setTimeout(() => { if (bubbles.get(from) === entry) { dropBubble(from); showKiller(); } }, queue.length ? 250 : 1600);
  if (!queue.length) sound?.quiet(talk.wanted);
  playNext();
}

// While someone is recording, or their words are being translated, their figure mumbles behind three dots.
let waitingFor = null; let waitTimer = 0;
function startWaiting(id) {
  clearTimeout(waitTimer);
  if (waitingFor === id || playing) return;
  stopWaiting();
  waitingFor = id;
  bubble(id, { kind: 'dots' });
  stage?.speak(id, pretend(0.3));
  waitTimer = setTimeout(stopWaiting, 9000);
}
function stopWaiting() {
  clearTimeout(waitTimer);
  if (!waitingFor) return;
  if (bubbles.get(waitingFor)?.node.classList.contains('dots')) dropBubble(waitingFor);
  stage?.hush(waitingFor);
  waitingFor = null;
}
function showKiller() {
  const killer = state?.phase === 'reveal' && state.players.find((p) => p.killer);
  if (killer && stage && !bubbles.has(killer.id)) bubble(killer.id, { kind: 'stamp', text: 'Khooni!' });
}

// ---- voice in: hold to talk ----

const talk = { wanted: false, granted: false, recorder: null, stream: null, source: null, startedAt: 0 };
const MIME = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((m) => window.MediaRecorder?.isTypeSupported(m));

async function startTalking() {
  if (talk.wanted || $('talk').disabled) return;
  unlockAudio();
  if (!navigator.mediaDevices?.getUserMedia || !MIME) {
    return status('This browser cannot record here. Voice needs a secure (https) page. You can type instead.', true);
  }
  talk.wanted = true;
  talk.granted = false;
  if (!talk.stream?.active) {
    talk.source = null;
    try {
      talk.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      talk.wanted = false;
      return status('The microphone is blocked. Allow it in your browser settings, or type instead.', true);
    }
    if (!talk.wanted) return status('Microphone ready. Hold the button and speak.');
  }
  const chunks = [];
  const recorder = new MediaRecorder(talk.stream, { mimeType: MIME, audioBitsPerSecond: 32000 });
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  recorder.onstop = async () => {
    const long = Date.now() - talk.startedAt > 500;
    if (!talk.granted || !long) {
      if (talk.granted) { send({ type: 'release' }); status('Too short. Hold the button while you speak.', true); }
      return playNext();
    }
    if (ws?.readyState !== WebSocket.OPEN) return status('You are offline. That message was not sent.', true);
    ws.send(await new Blob(chunks, { type: MIME }).arrayBuffer());
    status('Translating…');
    playNext();
  };
  talk.recorder = recorder;
  talk.startedAt = Date.now();
  recorder.start();
  send({ type: 'floor', mime: MIME });
  sound?.quiet(true);
  talk.source ??= audioCtx.createMediaStreamSource(talk.stream);
  stopWaiting();
  stage?.speak(state.you, follow(talk.source));
  clearTimeout(talk.limit);
  talk.limit = setTimeout(stopTalking, 26_000);
  $('talk').classList.add('live');
  $('talk').textContent = 'Listening… let go to send';
}
function stopTalking() {
  if (!talk.wanted) return;
  talk.wanted = false;
  clearTimeout(talk.limit);
  if (talk.recorder?.state === 'recording') talk.recorder.stop();
  talk.recorder = null;
  if (state) stage?.hush(state.you);
  sound?.quiet(playing);
  render();
}

const button = $('talk');
button.addEventListener('pointerdown', (e) => { e.preventDefault(); button.focus(); button.setPointerCapture(e.pointerId); startTalking(); });
button.addEventListener('pointerup', stopTalking);
button.addEventListener('pointercancel', stopTalking);
button.addEventListener('contextmenu', (e) => e.preventDefault());
button.addEventListener('keydown', (e) => { if (['Space', 'Enter'].includes(e.code)) { e.preventDefault(); if (!e.repeat) startTalking(); } });
button.addEventListener('keyup', (e) => { if (['Space', 'Enter'].includes(e.code)) { e.preventDefault(); stopTalking(); } });
window.addEventListener('blur', stopTalking);
// The space bar works anywhere on the page, except while typing or on another button.
const spare = (e) => e.code === 'Space' && !$('ride').hidden && e.target === document.body;
addEventListener('keydown', (e) => { if (spare(e)) { e.preventDefault(); if (!e.repeat) startTalking(); } });
addEventListener('keyup', (e) => { if (spare(e)) stopTalking(); });

// ---- connection ----

function connect(first) {
  leaving = false;
  const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws = socket;
  socket.onopen = () => { retries = 0; send(first); };
  socket.onmessage = (e) => receive(JSON.parse(e.data));
  socket.onclose = () => {
    if (ws !== socket || leaving) return;
    stopTalking();
    const saved = store.get();
    if (!saved) { $('joinButton').disabled = false; return joinProblem('Could not reach the train. Check your internet and try again.'); }
    status('Connection lost. Getting you back on the train…', true);
    setTimeout(() => connect({ type: 'resume', ...saved }), Math.min(8000, 500 * 2 ** retries++));
  };
}
function joinProblem(text) {
  document.querySelector('.join-problem')?.remove();
  $('joinButton').before(el('p', { className: 'join-problem', role: 'alert', textContent: text, style: 'color:#b3261e;margin:0;font-weight:600' }));
}
function backToStart(message) {
  leaving = true;
  store.clear();
  state = null;
  run++;
  playing = false;
  queue.length = 0;
  lines.clear();
  stopWaiting();
  for (const id of [...bubbles.keys()]) dropBubble(id);
  stage?.leave();
  sound?.pace(0);
  ws?.close();
  talk.stream?.getTracks().forEach((t) => t.stop());
  talk.stream = null;
  talk.source = null;
  $('ride').hidden = true;
  $('join').hidden = false;
  $('joinButton').disabled = false;
  $('log').replaceChildren();
  $('berths').replaceChildren();
  for (const name of Object.keys(openers)) toggleDrawer(name, false);
  clearTimeout(screamTimer);
  document.body.classList.remove('night');
  measure();
  if (message) joinProblem(message);
}

function receive(msg) {
  switch (msg.type) {
    case 'joined':
      store.set({ code: msg.code, token: msg.token });
      history.replaceState(null, '', `?ride=${msg.code}`);
      $('join').hidden = true;
      $('ride').hidden = false;
      status('');
      stage?.enter();
      sound?.chime();
      break;
    case 'expired': backToStart('That ride has ended. Start a new one.'); break;
    case 'state':
      changePhase(state?.phase, msg.phase, msg);
      state = msg;
      clockSkew = msg.now - Date.now();
      render();
      break;
    case 'thinking': if (msg.id) startWaiting(msg.id); else stopWaiting(); break;
    case 'floor':
      if (msg.ok) { talk.granted = true; break; }
      talk.granted = false;
      stopTalking();
      status('Someone else is talking. Wait a moment.', true);
      break;
    case 'line': addLine(msg); break;
    case 'audio': enqueue(msg.id, msg.audio); break;
    case 'timing': addTiming(msg); break;
    case 'sent': if ($('status').textContent === 'Translating…') status(''); break;
    case 'confused': status(`${msg.name} did not understand your last message. Try saying it another way.`, true); break;
    case 'reaction': popReaction(msg); break;
    case 'problem':
      if (state) status(msg.text, true);
      else { joinProblem(msg.text); $('joinButton').disabled = false; leaving = true; ws.close(); }
      break;
  }
}

// The crime happens in the dark, a few seconds before the lights come back.
let screamTimer = 0; let shockUntil = 0;
function changePhase(from, to, msg) {
  if (from === to) return;
  clearTimeout(screamTimer);
  // Old talk must not run on into the accusation or the reveal.
  if (from && ['dark', 'vote', 'reveal'].includes(to)) { queue.length = 0; stopClip?.(); }
  if (to === 'dark') {
    sound?.horn();
    ticks.clear();
    screamTimer = setTimeout(() => sound?.scream(), Math.max(0, msg.endsAt - msg.now - 3000));
  }
  // Everybody looks at the berth first. The secret cards come after that.
  if (to === 'crime' && from === 'dark') { sound?.sting(); shockUntil = Date.now() + 5000; screamTimer = setTimeout(render, 5050); }
}

// ---- drawing ----

function askAgain(id, from) {
  const ask = el('button', { type: 'button', textContent: 'Samajh nahi aaya' });
  ask.title = 'I did not understand';
  ask.onclick = () => { send({ type: 'confused', id }); ask.disabled = true; ask.textContent = `Asked ${nameOf(from)} to say it again`; };
  return ask;
}
function addLine(msg) {
  const { id, from, text, original, own, untranslated } = msg;
  lines.set(id, msg);
  if (lines.size > 200) lines.delete(lines.keys().next().value);
  if (from === 'tte') stage?.callTte();
  if (own) {
    const entry = bubble(from, { text, kind: 'own' });
    sayProgress(entry, 1);
    setTimeout(() => { if (bubbles.get(from) === entry) dropBubble(from); }, 3200);
  }
  if (untranslated) enqueue(id, null);
  const log = $('log');
  const line = el('div', { className: `line${own ? ' own' : ''}${from === 'tte' ? ' tte' : ''}` },
    el('div', { className: 'who', textContent: own ? 'You' : nameOf(from) }),
    el('p', { textContent: text }),
    original ? el('div', { className: 'original', textContent: original }) : null,
    untranslated ? el('div', { className: 'original', textContent: 'Translation failed, so this is the original.' }) : null);
  line.dataset.line = id;
  if (!own && from !== 'tte') line.append(askAgain(id, from));
  log.append(line);
  while (log.children.length > 80) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
}
function addTiming({ id, ms }) {
  const line = document.querySelector(`[data-line="${id}"]`);
  if (!line || line.querySelector('.ms')) return;
  const seconds = (n) => `${(n / 1000).toFixed(1)}s`;
  const parts = [['hear', 'heard'], ['translate', 'translated'], ['voice', 'voiced']].filter(([k]) => ms[k] != null).map(([k, label]) => `${label} ${seconds(ms[k])}`);
  line.append(el('div', { className: 'ms', textContent: `${seconds(ms.total)} in total: ${parts.join(', ')}` }));
}
const ACTS = { '😂': 'laugh', '👏': 'clap', '🤨': 'doubt', '☕': 'chai' };
function popReaction({ from, emoji }) {
  stage?.react(from, ACTS[emoji]);
  const node = el('span', { className: 'pop', textContent: emoji });
  if (stage) $('overlay').append(node); else document.querySelector(`[data-player="${from}"]`)?.append(node);
  const pop = { node, from };
  flying.add(pop);
  place();
  setTimeout(() => { node.remove(); flying.delete(pop); }, 1700);
}

function render() {
  if (!state) return;
  const me = person(state.you);
  if (!me) return backToStart('You have left the ride.');
  const { phase, players } = state;
  const teller = person(state.tellerId);
  const missing = Math.max(0, state.minPlayers - players.filter((p) => p.online).length);

  $('rideCode').textContent = state.code;
  const tags = new Map([...$('berths').children].map((t) => [t.dataset.player, t]));
  const note = (p) => (!p.online ? 'Away' : p.id === state.floorId ? 'Talking' : p.killer ? 'The murderer' : phase === 'vote' && p.done ? 'Voted' : p.done ? 'Ready' : ['dark', 'crime', 'alibi'].includes(phase) && !p.role ? 'Suspect' : p.role && phase !== 'reveal' ? p.role.replace(/[.।]$/, '') : state.round ? `${p.score} ${p.score === 1 ? 'point' : 'points'}` : 'On board');
  for (const p of players) {
    const tag = tags.get(p.id) ?? el('div', {}, el('b'), el('span'));
    tag.dataset.player = p.id;
    tag.className = `berth${p.id === state.floorId ? ' talking' : ''}${p.online ? '' : ' away'}${p.killer ? ' killer' : ''}${state.voted === p.id && phase === 'vote' ? ' suspect' : ''}`;
    tag.children[0].textContent = p.id === me.id ? 'You' : p.ai ? `${p.name} (AI)` : p.name;
    tag.children[1].textContent = `${p.langName} · ${note(p)}`;
    if (!tags.delete(p.id)) $('berths').append(tag);
  }
  for (const gone of tags.values()) gone.remove();
  if (stage) {
    stage.enter();
    stage.seat(players.map((p) => ({ ...p, me: p.id === me.id })));
    stage.setPhase(phase, { tellerId: state.tellerId, killerId: players.find((p) => p.killer)?.id, votes: Object.fromEntries(players.map((p) => [p.id, p.votedFor])), left: state.endsAt ? (state.endsAt - state.now) / 1000 : 0, clues: state.clues.length, weapon: state.weapon });
  }
  if (phase !== 'reveal') { for (const [id, b] of bubbles) if (b.node.classList.contains('stamp')) dropBubble(id); } else if (!playing) showKiller();
  if (state.floorId && state.floorId !== me.id) startWaiting(state.floorId);
  else if (waitingFor) { clearTimeout(waitTimer); waitTimer = setTimeout(stopWaiting, 5000); }

  const say = (title, text) => { $('phaseTitle').textContent = title; $('phaseText').textContent = text; };
  const actions = [];
  const action = (label, run, className = '', disabled = false) => {
    const b = el('button', { type: 'button', textContent: label, className, disabled });
    b.onclick = run;
    b.dataset.key = label;
    actions.push(b);
  };

  const { card, clues } = state;
  let secret = null; // what the card in the panel shows
  if (phase === 'lobby') {
    say('Waiting at the platform', missing ? `A murder mystery for 3 or 4. Invite ${missing} more, or let AI passengers fill the empty berths.` : 'Tonight, one of you will commit a murder. The others must find out who.');
    action('Start the ride', () => send({ type: 'start' }), 'primary', missing > 0);
    if (missing) action('Add AI passengers', () => send({ type: 'fill' }));
  } else if (phase === 'dark') {
    say('The night train leaves', 'Get comfortable. Nothing ever happens on this train.');
  } else if (phase === 'crime' && Date.now() < shockUntil) {
    say('Murder!', `Victim: ${state.victim}`);
  } else if (phase === 'crime') {
    say(state.title, 'This is your secret card. Do not show it to anyone.');
    secret = [card.killer ? 'You are the murderer' : 'You are innocent', `${card.role} ${card.motive}`, ...card.marks, ...card.saw];
    action(state.ready ? 'Waiting for the others' : 'I have read it', () => send({ type: 'ready' }), 'primary', state.ready);
  } else if (phase === 'alibi') {
    const mine = teller?.id === me.id;
    say(mine ? 'The TTE is questioning you' : `Listen to ${teller?.name ?? 'the answer'}`, mine ? 'Say who you are, how you knew the victim, and where you were in the dark.' : 'Does the story fit? You can question everyone soon.');
    if (mine) {
      secret = [card.killer ? 'You did it. Invent an alibi.' : 'You are innocent', `${card.role} ${card.motive}`];
      action('That is my answer', () => send({ type: 'doneAlibi' }), 'primary');
    }
  } else if (phase === 'questions') {
    say(`Clue ${clues.length} of 3`, clues.at(-1));
    secret = [card.saw.length > 1 ? 'You remember something else' : 'What you saw', card.saw.at(-1)];
    action(state.ready ? 'Waiting for the others' : clues.length < 3 ? 'Next clue' : 'I am ready to accuse', () => send({ type: 'ready' }), 'primary', state.ready);
  } else if (phase === 'vote') {
    say('Who is the murderer?', state.voted ? 'You can still change your mind.' : stage ? 'Tap the passenger you suspect, or tap a name.' : 'Tap a name.');
    for (const p of players) if (p.id !== me.id) action(p.name, () => send({ type: 'vote', target: p.id }), state.voted === p.id ? 'chosen' : '');
  } else if (phase === 'reveal') {
    const killer = players.find((p) => p.killer);
    const won = me.id === killer?.id
      ? `You fooled ${players.filter((p) => p.votedFor && p.votedFor !== killer.id && p.id !== killer.id).length} of them.`
      : !me.votedFor ? 'You did not vote.' : me.votedFor === killer?.id ? 'You solved the case.' : `You blamed ${nameOf(me.votedFor)}.`;
    say(me.id === killer?.id ? 'You were the murderer' : `${killer?.name} was the murderer`, won);
    action('Next case', () => send({ type: 'start' }), 'primary', missing > 0);
  }
  const focused = document.activeElement?.dataset?.key;
  $('actions').replaceChildren(...actions);
  if (focused) actions.find((b) => b.dataset.key === focused)?.focus();

  $('card').hidden = !secret;
  if (secret) {
    $('card').className = `card${card.killer ? ' killer' : ''}`;
    $('card').replaceChildren(el('strong', { textContent: secret[0] }), ...secret.slice(1).map((text) => el('span', { textContent: text })));
  }
  document.body.classList.toggle('night', phase === 'dark');
  drawNotebook();

  const floorTaken = state.floorId && state.floorId !== me.id;
  const allowed = phase === 'alibi' ? teller?.id === me.id : !['vote', 'dark', 'crime'].includes(phase);
  button.disabled = !talk.wanted && (!allowed || Boolean(floorTaken));
  $('typed').disabled = !allowed;
  if (!talk.wanted) {
    button.classList.remove('live');
    button.textContent = floorTaken ? `${nameOf(state.floorId)} is talking` : phase === 'alibi' && !allowed ? `Listen to ${teller?.name ?? 'the answer'}` : phase === 'vote' ? 'Accuse somebody' : phase === 'crime' ? (secret ? 'Read your card' : 'Nobody move') : phase === 'dark' ? 'Good night' : 'Hold to talk';
  }
  measure();
}

// ---- the notebook: clues, a grid to tick, and your own secrets ----

const ticks = new Set(); // only on this device
function drawNotebook() {
  const { card, clues, players, you, phase } = state;
  const ready = Boolean(card);
  $('openNotes').hidden = !ready;
  if (!ready) return toggleDrawer('notes', false);
  const focused = document.activeElement?.dataset?.tick;
  const parts = [el('h3', { textContent: state.title }), el('p', { textContent: `Victim: ${state.victim}` })];
  parts.push(el('h3', { textContent: 'Clues' }));
  parts.push(clues.length ? el('ol', {}, ...clues.map((c) => el('li', { textContent: c }))) : el('p', { textContent: 'The TTE is still looking.' }));
  if (clues.length) {
    const row = (p) => {
      const cells = clues.map((_, i) => {
        const key = `${p.id}:${i}`;
        const b = el('button', { type: 'button', textContent: ticks.has(key) ? '✓' : '' });
        b.dataset.tick = key;
        b.setAttribute('aria-pressed', String(ticks.has(key)));
        b.setAttribute('aria-label', `${p.name} matches clue ${i + 1}`);
        b.onclick = () => { if (!ticks.delete(key)) ticks.add(key); drawNotebook(); };
        return el('td', {}, b);
      });
      return el('tr', {}, el('th', { scope: 'row', textContent: p.name }), ...cells);
    };
    const head = el('tr', {}, el('th', { scope: 'col', textContent: 'Who matches?' }), ...clues.map((_, i) => el('th', { scope: 'col', textContent: String(i + 1) })));
    parts.push(el('table', {}, el('thead', {}, head), el('tbody', {}, ...players.filter((p) => p.id !== you).map(row))));
    parts.push(el('p', { className: 'hint', textContent: 'The murderer matches all three. An innocent person matches only one.' }));
  }
  parts.push(el('h3', { textContent: 'What you saw' }), el('ul', {}, ...card.saw.map((text) => el('li', { textContent: text }))));
  parts.push(el('h3', { textContent: phase === 'reveal' ? 'Your card' : 'Your secret card' }), el('p', { textContent: `${card.killer ? 'You are the murderer. ' : 'You are innocent. '}${card.role} ${card.motive}` }), el('ul', {}, ...card.marks.map((text) => el('li', { textContent: text }))));
  $('notesBody').replaceChildren(...parts);
  if (focused) $('notesBody').querySelector(`[data-tick="${focused}"]`)?.focus();
}

setInterval(() => {
  const left = state?.endsAt ? Math.max(0, Math.ceil((state.endsAt - Date.now() - clockSkew) / 1000)) : null;
  if (state?.phase === 'dark' && stage?.dark && $('phaseTitle').textContent !== 'The lights are out!') { $('phaseTitle').textContent = 'The lights are out!'; $('phaseText').textContent = 'What was that noise?'; }
  $('clock').textContent = left == null || state.phase === 'dark' ? '' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}, 250);

// ---- buttons ----

$('joinForm').addEventListener('submit', (e) => {
  e.preventDefault();
  unlockAudio();
  document.querySelector('.join-problem')?.remove();
  $('joinButton').disabled = true;
  store.clear();
  connect({ type: 'join', name: $('name').value, lang: $('lang').value, voice: document.querySelector('[name=voice]:checked').value, code: $('code').value.trim() });
});
$('typeForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('typed').value.trim();
  if (!text) return;
  send({ type: 'text', text });
  $('typed').value = '';
  status('Translating…');
});
document.querySelectorAll('[data-react]').forEach((b) => { b.onclick = () => send({ type: 'react', emoji: b.dataset.react }); });
$('leave').onclick = () => { send({ type: 'leave' }); history.replaceState(null, '', '/'); backToStart(); };
$('share').onclick = async () => {
  const url = `${location.origin}/?ride=${state.code}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Sleeper Class', text: `There will be a murder on this train. Join my ride. Code: ${state.code}`, url });
    else { await navigator.clipboard.writeText(url); status('Invite link copied.'); }
  } catch (err) { if (err.name !== 'AbortError') status(`Share this link: ${url}`); }
};
document.addEventListener('pointerdown', () => { if (audioCtx) unlockAudio(); });
$('overlay').addEventListener('click', (e) => {
  if (state?.phase !== 'vote' || e.target !== $('overlay')) return;
  const target = stage?.pick(e.clientX, e.clientY);
  if (target && target !== state.you) send({ type: 'vote', target });
});
const openers = { chat: 'openChat', notes: 'openNotes' };
function toggleDrawer(name, open) {
  // One drawer at a time.
  if (open) for (const other of Object.keys(openers)) if (other !== name) toggleDrawer(other, false);
  $(name).classList.toggle('open', open);
  $(openers[name]).setAttribute('aria-expanded', String(open));
  if (open && name === 'chat') $('log').scrollTop = $('log').scrollHeight;
}
for (const [name, opener] of Object.entries(openers)) $(opener).onclick = () => toggleDrawer(name, !$(name).classList.contains('open'));
$('closeChat').onclick = () => toggleDrawer('chat', false);
$('closeNotes').onclick = () => toggleDrawer('notes', false);
$('openType').onclick = () => {
  const open = $('typeForm').hidden;
  $('typeForm').hidden = !open;
  $('openType').setAttribute('aria-expanded', String(open));
  if (open) $('typed').focus();
  measure();
};
function showMute() { $('mute').textContent = muted ? 'Train sound' : 'Mute train'; $('mute').setAttribute('aria-pressed', String(muted)); }
$('mute').onclick = () => {
  muted = !muted; showMute(); sound?.mute(muted);
  try { localStorage.setItem('muted', muted ? '1' : '0'); } catch { /* private browsing */ }
};
showMute();

const invited = new URLSearchParams(location.search).get('ride');
if (invited) $('code').value = invited.slice(0, 5).toUpperCase();
const saved = store.get();
if (saved) { unlockAudio(); connect({ type: 'resume', ...saved }); }
