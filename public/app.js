import { trainSound } from './sound.js';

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

let ws = null; let state = null; let skew = 0; let retries = 0; let leaving = false; let run = 0;
const send = (message) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message)); };
const suspect = (id) => state?.suspects.find((s) => s.id === id);
const player = (id) => state?.players.find((p) => p.id === id);
const nameOf = (id) => (id === 'tte' ? state.tte.name : suspect(id)?.name ?? player(id)?.name ?? 'Somebody');
const THING = { body: 'Look at the body', diary: 'Read the diary', bin: 'Search the bin', register: 'Read the pantry register', luggage: 'Search the bags', fuse: 'Check the fuse box', secret: 'Pick this up' };

let statusTimer = 0;
function status(text, bad = false, stay = false) { clearTimeout(statusTimer); $('status').textContent = text; $('status').classList.toggle('bad', bad); if (text && !stay) statusTimer = setTimeout(() => status(''), 6000); }
function toast(content, { image, onclick, ms = 6000 } = {}) {
  const node = el(onclick ? 'button' : 'div', { className: 'toast', onclick: () => { node.remove(); onclick?.(); } }, image && el('img', { src: image, alt: '' }), el('span', {}, content));
  $('toasts').append(node); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); setTimeout(() => node.remove(), ms);
}

// ---- the 3D train. Without it the notebook still plays the whole game. ----

let stage = null; let places = []; let near = null;
const loading = import('./scene/index.js').then(async ({ Stage, PLACES }) => {
  places = PLACES;
  stage = new Stage($('scene'), { near: showPrompt, place: showPlace, pick, move: (x, z, r) => { if (state && state.phase !== 'reveal') send({ type: 'move', x, z, r }); }, thunder: () => sound?.thunder() });
  window.stage = stage;
  await stage.ready; stage.attract();
  if (state) { stage.standAt(player(state.you).at); render(); }
}).catch((err) => { stage = null; console.warn('No 3D here, using the notebook only', err); document.body.classList.add('no3d'); }).finally(() => { $('loading').hidden = true; });

// Pictures of people and things for the cards, taken from the 3D models.
const pictures = new Map();
function photo(kind, name, className = '') {
  const img = el('img', { alt: '', className }); const key = `${kind}|${name}`;
  if (!pictures.has(key)) pictures.set(key, loading.then(() => stage?.snap(kind, name)).catch(() => null));
  pictures.get(key).then((src) => { if (src) img.src = src; });
  return img;
}
const cardPicture = (c) => (c.icon === 'body' ? photo('person', state.victim.model) : c.icon === 'person' ? icon('quote') : photo('prop', c.icon));

// ---- sound: clips play one after another, and wait while you are talking ----

const Audio = window.AudioContext || window.webkitAudioContext;
let audioCtx = null; let sound = null; let playing = null; let stopClip = null;
const queue = []; const lines = new Map();
let muted = false; try { muted = localStorage.getItem('muted') === '1'; } catch { /* private browsing */ }
function unlockAudio() { if (!audioCtx) { audioCtx = new Audio(); sound = trainSound(audioCtx); sound.mute(muted); } if (audioCtx.state !== 'running') audioCtx.resume().catch(() => {}); }
function follow(node) {
  const a = audioCtx.createAnalyser(); a.fftSize = 512; node.connect(a); const wave = new Float32Array(512);
  return () => { a.getFloatTimeDomainData(wave); let p = 0; for (const x of wave) p += x * x; return Math.min(1, Math.max(0, Math.sqrt(p / 512) * 6 - 0.05)); };
}
let mouth = null;
(function lips() { if (mouth) stage?.speaking(mouth.id, mouth.level()); requestAnimationFrame(lips); })();
function hush() { if (mouth) stage?.speaking(mouth.id, 0); mouth = null; }

async function playNext() {
  if (playing || talk.wanted || !queue.length) return;
  const mine = run; const { from, text, audio, id } = queue.shift(); playing = id;
  let buffer = null;
  if (audio && audioCtx) try { buffer = await audioCtx.decodeAudioData(Uint8Array.from(atob(audio), (c) => c.charCodeAt(0)).buffer); } catch (err) { console.warn('Could not play a clip', err); }
  if (mine !== run) return;
  const length = buffer ? buffer.duration * 1000 : Math.min(8000, Math.max(1800, text.length * 60));
  sound?.quiet(true); showLine(id, length);
  await new Promise((done) => {
    stopClip = done;
    if (!buffer) { mouth = { id: from, level: () => Math.max(0, Math.sin(performance.now() / 60)) * 0.6 }; setTimeout(done, length); return; }
    const source = audioCtx.createBufferSource(); source.buffer = buffer;
    // Everybody speaks a little differently.
    const n = suspect(from) ? state.suspects.indexOf(suspect(from)) : 2; source.playbackRate.value = 1 + (n - 2) * 0.025;
    source.connect(audioCtx.destination); mouth = { id: from, level: follow(source) };
    source.onended = done; stopClip = () => { try { source.stop(); } catch { /* already over */ } done(); };
    source.start(); setTimeout(done, length * 1.1 + 1500); // a phone can suspend the sound for ever
  });
  if (mine !== run) return;
  stopClip = null; playing = null; hush();
  if (!queue.length) sound?.quiet(talk.wanted);
  playNext();
}

// ---- voice in: hold to talk ----

const talk = { wanted: false, recorder: null, stream: null, startedAt: 0 };
const MIME = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((m) => window.MediaRecorder?.isTypeSupported(m));
async function startTalking(to, control) {
  if (talk.wanted || control.disabled) return;
  unlockAudio();
  if (!navigator.mediaDevices?.getUserMedia || !MIME) return status('This browser cannot record here. Voice needs a secure (https) page. You can type or tap a question.', true);
  talk.wanted = true;
  if (!talk.stream?.active) {
    try { talk.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch { talk.wanted = false; return status('The microphone is blocked. Allow it in your browser settings, or type instead.', true); }
    if (!talk.wanted) return status('Microphone ready. Hold the button and speak.');
  }
  const chunks = []; const recorder = new MediaRecorder(talk.stream, { mimeType: MIME, audioBitsPerSecond: 32000 });
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  recorder.onstop = async () => {
    if (Date.now() - talk.startedAt < 500) { status('Too short. Hold the button while you speak.', true); return playNext(); }
    if (ws?.readyState !== WebSocket.OPEN) return status('You are offline. That was not sent.', true);
    send({ type: 'voice', mime: MIME, to }); ws.send(await new Blob(chunks, { type: MIME }).arrayBuffer());
    status(to ? 'Asking…' : 'Translating…', false, true); playNext();
  };
  Object.assign(talk, { recorder, startedAt: Date.now(), control }); recorder.start(); stopClip?.(); sound?.quiet(true);
  clearTimeout(talk.limit); talk.limit = setTimeout(stopTalking, 26_000); control.classList.add('live'); status('Listening. Let go to send.', false, true);
}
function stopTalking() {
  if (!talk.wanted) return;
  talk.wanted = false; clearTimeout(talk.limit); talk.control?.classList.remove('live'); status('');
  if (talk.recorder?.state === 'recording') talk.recorder.stop(); talk.recorder = null; sound?.quiet(Boolean(playing));
}
function holdToTalk(control, to) {
  control.addEventListener('pointerdown', (e) => { e.preventDefault(); control.setPointerCapture(e.pointerId); startTalking(to(), control); });
  for (const type of ['pointerup', 'pointercancel']) control.addEventListener(type, stopTalking);
  control.addEventListener('contextmenu', (e) => e.preventDefault());
  control.addEventListener('keydown', (e) => { if (['Space', 'Enter'].includes(e.code)) { e.preventDefault(); if (!e.repeat) startTalking(to(), control); } });
  control.addEventListener('keyup', (e) => { if (['Space', 'Enter'].includes(e.code)) { e.preventDefault(); stopTalking(); } });
}
holdToTalk($('talk'), () => null); holdToTalk($('askTalk'), () => talkingTo); addEventListener('blur', stopTalking);

// ---- connection ----

function connect(first) {
  leaving = false;
  const socket = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  socket.onopen = () => { retries = 0; status(''); send(first); };
  socket.onmessage = (e) => receive(JSON.parse(e.data));
  socket.onclose = () => {
    if (ws !== socket || leaving) return;
    stopTalking(); const saved = store.get();
    if (!saved) { $('joinButton').disabled = false; return joinProblem('Could not reach the train. Check your internet and try again.'); }
    status('Connection lost. Getting you back on the train…', true, true);
    setTimeout(() => connect({ type: 'resume', ...saved }), Math.min(8000, 500 * 2 ** retries++));
  };
}
function joinProblem(text) { $('joinProblem').textContent = text ?? ''; $('joinProblem').hidden = !text; }
function backToStart(message) {
  leaving = true; store.clear(); state = null; run++; playing = null; stopClip?.(); queue.length = 0; lines.clear(); hush();
  sound?.pace(0); ws?.close(); talk.stream?.getTracks().forEach((t) => t.stop()); talk.stream = null;
  closeChat(); closeBook(); closeCard(); showVeil(null); $('ride').hidden = true; $('join').hidden = false; $('joinButton').disabled = false; document.body.className = 'at-join'; stage?.attract(); joinProblem(message);
}

function receive(msg) {
  switch (msg.type) {
    case 'joined': store.set({ code: msg.code, token: msg.token }); try { history.replaceState(null, '', `?ride=${msg.code}`); } catch { /* fine */ } return;
    case 'expired': return backToStart('That ride has ended. Board a new train.');
    case 'problem': if (!state) { $('joinButton').disabled = false; leaving = true; ws.close(); return joinProblem(msg.text); } setThinking(talkingTo, false); return status(msg.text, true);
    case 'state': {
      const before = state; state = msg; skew = msg.now - Date.now();
      if (!before) { $('join').hidden = true; $('ride').hidden = false; document.body.classList.remove('at-join'); $('rideCode').textContent = msg.code; stage?.standAt(player(msg.you).at); }
      if (before?.phase !== msg.phase || before?.round !== msg.round) changePhase(before?.phase, msg.phase);
      return render();
    }
    case 'pos': return stage?.moved(msg);
    case 'thinking': return setThinking(msg.id, msg.on);
    case 'line': return addLine(msg);
    case 'audio': { const line = lines.get(msg.id); if (line && !line.queued) { line.queued = true; queue.push({ ...line, audio: msg.audio }); playNext(); } return; }
    case 'clue': return foundClue(msg);
    case 'confused': return status(`${msg.name} did not understand you. Say it again in simpler words.`, true);
    case 'sent': if (/Asking|Translating/.test($('status').textContent)) status(''); return;
  }
}

// ---- walking, looking and picking ----

function showPrompt(target) {
  near = target; const box = $('prompt');
  const id = target?.id;
  if (!id || talkingTo || !$('found').hidden || !$('book').hidden || document.body.classList.contains('veiled')) { box.hidden = true; return; }
  if (box.dataset.id !== id) { box.dataset.id = id; box.replaceChildren(icon(THING[id] ? 'search' : 'message-circle'), THING[id] ?? (id === 'tte' ? 'Ask Sharma ji for help' : `Question ${nameOf(id)}`), el('kbd', {}, 'E')); }
  box.hidden = false;
  const w = box.offsetWidth; const x = Math.max(10, Math.min(innerWidth - w - 10, target.x - w / 2)); const y = Math.max(130, Math.min(innerHeight - 210, target.y + 34));
  box.style.transform = `translate(${x}px, ${y}px)`;
}
$('prompt').onclick = () => { if (near) go(near.id); };

// Walk there first, then use it.
function go(id) {
  if (!id) return;
  if (id === 'accuse') return openBook('people');
  closeBook(); closeCard();
  if (stage) stage.goTo(id, true); else pick(id);
}
function pick(id) {
  if (state?.phase !== 'hunt') return;
  if (suspect(id)) return openChat(id);
  if (id === 'tte') { stage?.focusOn('tte'); setTimeout(() => stage?.leaveFocus(), 7000); return send({ type: 'hint' }); }
  if (THING[id]) { stage?.focusOn(id); send({ type: 'look', thing: id }); }
}

const span = [-9.2, 7.8];
const across = (x) => `${Math.max(1.5, Math.min(98.5, (x - span[0]) / (span[1] - span[0]) * 100))}%`;
function drawPlan() {
  if (!places.length) return $('plan').replaceChildren();
  const plan = $('plan');
  if (!plan.querySelector('button')) {
    const edge = [-9.2, -7.4, -5.8, -3.5, -1.2, 1.1, 3.4, 5.6, 7.8]; const short = { back: 'Door', wash: 'WC', pantry: 'Pantry', front: isPhone ? 'Fuse' : 'Fuse box' };
    places.forEach((p, i) => { const b = button('', short[p.id] ?? p.name, () => stage.walkTo(p.x, p.z), null, { 'aria-label': `Walk to ${/^\d$/.test(p.name) ? `compartment ${p.name}` : p.name}` }); b.dataset.place = p.id; b.style.flexGrow = edge[i + 1] - edge[i]; plan.append(b); });
    plan.append(el('i', { className: 'me' }));
  }
  for (const n of plan.querySelectorAll('i:not(.me)')) n.remove();
  const dot = (x, top, kind) => { const i = el('i', { className: kind }); i.style.left = across(x); i.style.top = `${top}%`; plan.append(i); };
  if (['hunt', 'accuse'].includes(state.phase)) {
    for (const s of state.suspects) { const at = stage.viewOf(s.id); if (at) dot(at.x + (s.seat[1] === 'a' ? -0.55 : 0.55), 26, s.claim ? 'done' : ''); }
    dot(-2.35 - 0.7, 26, 'body'); dot(6.25, 26, 'tte');
    const goal = leadTarget(currentLead()); const at = goal && goal !== 'accuse' && (suspect(goal) ? { x: stage.viewOf(goal).x + (suspect(goal).seat[1] === 'a' ? -0.55 : 0.55), y: 26 } : { x: stage.viewOf(goal)?.x, y: 40 }); if (at?.x != null) dot(at.x, at.y, 'goal');
  }
  for (const p of state.players) if (p.id !== state.you && p.online) dot(p.at.x, 50, 'mate');
}
function showPlace(id, x) {
  const me = $('plan').querySelector('.me'); if (!me) return; me.style.left = across(x); me.style.top = '52%';
  for (const b of $('plan').querySelectorAll('button')) b.classList.toggle('here', b.dataset.place === id);
}

// The on-screen stick
{ const stick = $('stick'); let id = null; const knob = stick.firstElementChild;
  const set = (x, y) => { const l = Math.max(1, Math.hypot(x, y)); if (stage) stage.stick = { x: x / l, y: y / l }; knob.style.transform = `translate(${x / l * 33}px, ${y / l * 33}px)`; };
  const at = (e) => { const r = stick.getBoundingClientRect(); set((e.clientX - r.left - r.width / 2) / 40, (e.clientY - r.top - r.height / 2) / 40); };
  stick.addEventListener('pointerdown', (e) => { id = e.pointerId; stick.setPointerCapture(id); at(e); }); stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) at(e); });
  for (const t of ['pointerup', 'pointercancel']) stick.addEventListener(t, () => { id = null; set(0, 0); }); }

// ---- questioning ----

let talkingTo = null; let thinking = false; const talks = new Map(); // suspect -> [{ mine, text }]
function openChat(id) {
  talkingTo = id; thinking = false; closeBook(); stage?.focusOn(id); document.body.classList.add('talking'); $('chat').hidden = false; drawChat(); if (!isPhone) $('questions').querySelector('button')?.focus();
}
function closeChat() { if (!talkingTo) return; talkingTo = null; $('chat').hidden = true; document.body.classList.remove('talking'); stage?.leaveFocus(); if (state) render(); }
$('closeChat').onclick = closeChat;
function drawChat() {
  const s = suspect(talkingTo); if (!s) return;
  $('chatName').textContent = s.name; $('chatRole').textContent = `${sentence(s.role)} Compartment ${s.bay}.`;
  const log = talks.get(s.id) ?? [];
  const last = log.findLastIndex((l) => l.mine);
  $('chatLog').replaceChildren(...(log.length ? log.slice(-8).map((l, i, all) => el('p', { className: `${l.mine ? 'mine' : 'theirs'}${log.length - all.length + i < last ? ' old' : ''}`, textContent: l.text })) : [el('p', { className: 'old', textContent: `${s.name} looks up at you.` })]), ...(thinking ? [el('p', { className: 'theirs dots' })] : []));
  $('chatLog').scrollTop = 1e6;
  $('questions').replaceChildren(...s.questions.map((q) => { const b = button(q.asked ? 'asked' : '', q.text, () => { setThinking(s.id, true); send({ type: 'ask', to: s.id, topic: q.topic }); }); b.disabled = thinking; return b; }));
}
function setThinking(id, on) { if (id && id === talkingTo && thinking !== on) { thinking = on; if (!on && /Asking/.test($('status').textContent)) status(''); drawChat(); } }
$('askForm').onsubmit = (e) => { e.preventDefault(); unlockAudio(); const text = $('askText').value.trim(); if (!text || !talkingTo || thinking) return; $('askText').value = ''; setThinking(talkingTo, true); send({ type: 'text', to: talkingTo, text }); };

function addLine(msg) {
  lines.set(msg.id, msg); if (lines.size > 120) lines.delete(lines.keys().next().value);
  const s = msg.to ?? (suspect(msg.from) ? msg.from : null);
  if (s) {
    if (!talks.has(s)) talks.set(s, []);
    talks.get(s).push({ mine: msg.from !== s, text: msg.text });
    if (msg.from === s) thinking = false;
    if (talkingTo === s) drawChat();
    else if (msg.from === s) subtitle(msg);
    return;
  }
  subtitle(msg);
}
// Words of the ticket examiner and of the other detectives, at the bottom of the picture
function subtitle(msg) {
  const node = el('div', { className: 'say', data: { line: msg.id } }, el('b', {}, msg.own ? 'You' : nameOf(msg.from)), ' ', msg.text, msg.original && el('small', {}, msg.original), msg.untranslated && el('small', {}, 'This could not be translated.'));
  if (player(msg.from) && !msg.own) node.append(button('', 'I did not understand', (e) => { send({ type: 'confused', id: msg.id }); e.target.textContent = 'They were told'; e.target.disabled = true; }));
  $('speech').append(node); while ($('speech').children.length > 2) $('speech').firstChild.remove();
  setTimeout(() => node.remove(), Math.max(9000, msg.text.length * 110));
}
function showLine(id, ms) { const node = document.querySelector(`[data-line="${id}"]`); const line = lines.get(id); if (!node && line && !suspect(line.from) && !line.own) { subtitle(line); } if (node) setTimeout(() => node.remove(), ms + 2500); }

// ---- clue cards ----

function foundClue({ id, by, again }) {
  const c = state?.clues.find((x) => x.id === id); if (!c) return;
  const mine = again || by === player(state.you)?.name;
  if (!again) sound?.sting?.();
  if (mine && !talkingTo) return openCard(c);
  toast(`${mine ? 'New clue card' : `${by} found a clue`}: ${c.title}`, { onclick: () => openCard(c), ms: 9000 });
}
function openCard(c) {
  const next = !talkingTo && currentLead();
  $('found').replaceChildren(el('article', {}, el('div', { className: 'pic' }, cardPicture(c)), el('h2', {}, c.title), el('p', {}, c.text), button('primary', 'Keep it in the notebook', () => { closeCard(); }), next && next.where !== 'accuse' && el('small', {}, `Next: ${next.text}`), !c.by || c.by === player(state.you).name ? null : el('small', {}, `Found by ${c.by}`)));
  $('found').hidden = false; $('found').querySelector('button').focus();
}
function closeCard() { if ($('found').hidden) return; $('found').hidden = true; if (talkingTo) stage?.focusOn(talkingTo); else stage?.leaveFocus(); }
$('found').onclick = (e) => { if (e.target === $('found')) closeCard(); };

// ---- directions ----

let leadAt = 0;
const currentLead = () => state?.leads[leadAt % Math.max(1, state.leads.length)];
// "Ask everybody" means: go to the next person who has not answered yet.
const leadTarget = (l) => l && (l.where ?? state.suspects.find((s) => !s.claim)?.id);
function drawLead() {
  const box = $('lead'); let content = null;
  if (state.phase === 'lobby') {
    const alone = state.players.filter((p) => p.online).length < 2;
    content = [el('h2', {}, 'Look around the train'), el('p', {}, isPhone ? 'Move with the stick, drag to look, or tap the map below.' : 'Walk with W A S D or the arrow keys, drag to look, or click the map below.'), el('p', {}, alone ? 'You can solve this alone. Up to three friends can join with your ride code.' : 'Start when everybody is on board.'), el('div', { className: 'row' }, startButton('Start the journey'))];
  } else if (state.phase === 'hunt') {
    const l = currentLead();
    if (l) content = [el('h2', {}, l.count ? `${l.text} ${l.count}` : l.text), el('p', {}, l.why), el('div', { className: 'row' }, button('', l.where === 'accuse' ? 'Open the notebook' : 'Take me there', () => go(leadTarget(l)), l.where === 'accuse' ? 'book-open' : 'footprints'), state.leads.length > 1 && button('', 'Another idea', () => { leadAt++; drawLead(); drawPlan(); }))];
  }
  box.hidden = !content; if (content) box.replaceChildren(...content.filter(Boolean));
}
function startButton(text) { const b = el('button', { type: 'button', className: 'primary', textContent: text, onclick: () => { unlockAudio(); b.disabled = true; b.textContent = 'All aboard…'; send({ type: 'start' }); } }); b.style.color = '#fff'; return b; }

// ---- the notebook ----

let tab = 'people';
function openBook(name = tab) { if (!state || ['lobby', 'dark'].includes(state.phase)) return; closeChat(); closeCard(); tab = name; $('book').hidden = false; $('bookCount').hidden = true; seen = state.clues.length; drawBook(); document.body.classList.add('reading'); }
function closeBook() { $('book').hidden = true; document.body.classList.remove('reading'); }
let seen = 0;
$('openBook').onclick = () => ($('book').hidden ? openBook() : closeBook()); $('closeBook').onclick = closeBook;
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => openBook(b.dataset.tab);

function marks(s) {
  const m = (text, kind) => el('span', { className: kind }, text); const c = state;
  const alibi = { true: ['Alibi is true', 'good'], lied: ['Lied about where they were', 'bad'], open: ['Alibi not checked', ''] }[s.alibi] ?? ['Not questioned yet', ''];
  return el('div', { className: 'marks' }, m(...alibi), m(s.weapon == null ? 'Pantry: unknown' : s.weapon ? 'Went to the pantry' : 'Never went to the pantry', s.weapon == null ? '' : s.weapon ? 'bad' : 'good'), m(s.trace == null ? 'Mark on the body: unknown' : s.trace ? 'Could have left the mark' : 'Did not leave the mark', s.trace == null ? '' : s.trace ? 'bad' : 'good'));
}
function drawBook() {
  for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  const page = $('page'); const top = page.scrollTop;
  if (tab === 'people') page.replaceChildren(el('h2', {}, 'Who did it?'), el('p', {}, 'The murderer has no true alibi, went to the pantry for the weapon, and left the mark on the body. Only one person fits all three.'),
    el('ul', { className: 'suspects' }, state.suspects.map((s) => el('li', {}, photo('person', s.model), el('div', {}, el('h3', {}, s.name), el('p', { className: 'role' }, `${sentence(s.role)} Compartment ${s.bay}.`), s.claim && el('p', { className: 'claim' }, s.claim), marks(s)),
      el('div', { className: 'do' }, state.phase === 'hunt' && button('second', 'Question', () => go(s.id)), ['hunt', 'accuse'].includes(state.phase) && button('second accuse', state.myVote === s.id ? 'Accused' : 'Accuse', () => confirmAccuse(s), null, { 'aria-pressed': String(state.myVote === s.id) }))))));
  if (tab === 'clues') page.replaceChildren(el('h2', {}, `${state.clues.length} of ${state.total} clue cards`), el('p', {}, 'You do not need all of them to name the murderer.'), el('div', { className: 'cards' }, state.clues.map((c) => { const b = button('card', null, () => openCard(c)); b.append(cardPicture(c), el('h3', {}, c.title), el('p', {}, c.text), c.by && state.players.length > 1 ? el('small', {}, `Found by ${c.by}`) : ''); return b; }), Array.from({ length: Math.min(3, state.total - state.clues.length) }, () => el('div', { className: 'card blank' }, 'Not found yet'))));
  if (tab === 'story') page.replaceChildren(el('h2', {}, state.title), caseText(), el('h2', {}, 'What to do next'), el('ul', { className: 'steps' }, state.leads.map((l) => el('li', {}, icon('footprints'), el('span', {}, el('b', {}, l.text), ' ', l.why)))));
  page.scrollTop = top;
}
const caseText = () => el('div', { className: 'two file-in' }, photo('person', state.victim.model, 'face'), el('div', {}, el('p', {}, el('b', {}, `${state.victim.name}. ${sentence(state.victim.who)}`)), el('p', {}, sentence(state.victim.nature))));

function confirmAccuse(s) {
  const alone = state.players.filter((p) => p.online).length < 2;
  $('found').replaceChildren(el('article', {}, el('div', { className: 'pic' }, photo('person', s.model)), el('h2', {}, `Accuse ${s.name}?`), el('p', {}, alone ? 'This ends the investigation. You only get one try.' : 'The case closes when every detective has accused somebody.'), el('div', { className: 'steps' }, button('primary', `Yes, it was ${s.name}`, () => { closeCard(); closeBook(); send({ type: 'accuse', target: s.id }); }), button('second', 'Not yet', closeCard))));
  $('found').hidden = false; $('found').querySelector('.second').focus();
}

// ---- the big moments ----

function showVeil(content, plain = false) { const v = $('veil'); v.hidden = !content; v.classList.toggle('plain', plain); document.body.classList.toggle('veiled', Boolean(content)); if (content) v.replaceChildren(...[content].flat()); }
let veilKey = '';
function drawVeil() {
  const { phase } = state; const key = JSON.stringify([phase, state.round, state.ready, state.myVote, state.title, state.victim.who, state.result, state.players.map((p) => [p.voted, p.online])]);
  if (key === veilKey) return; veilKey = key;
  if (phase === 'dark') return showVeil([el('div', {}, el('h2', {}, '11 at night. The lights go out.'), el('p', {}, 'Lightning has hit the train. Stay where you are.'))], true);
  if (phase === 'brief') {
    const step = (name, text) => el('li', {}, icon(name), el('span', {}, text));
    return showVeil(el('div', { className: 'file' }, el('h1', {}, state.title), el('div', { className: 'two' }, photo('person', state.victim.model), el('div', {}, el('h2', {}, `${state.victim.name} is dead`), el('p', {}, sentence(state.victim.who)), el('p', {}, sentence(state.victim.nature)), el('p', {}, 'It happened in the six minutes when the lights were out. All the doors are locked, so the murderer is still on this train.'))),
      el('ul', { className: 'steps' }, step('search', 'Walk through the coach and search it. Every find is a clue card.'), step('message-circle', 'Question five passengers. Tap a question, or ask anything in your own language.'), step('footprints', 'The card in the corner always tells you what to try next.'), step('gavel', `Accuse the murderer in your notebook before ${state.station}.`)),
      el('div', { className: 'row' }, state.ready ? el('p', {}, 'Waiting for the other detectives…') : button('primary', 'Start the investigation', () => { unlockAudio(); send({ type: 'ready' }); }))));
  }
  if (phase === 'accuse') {
    return showVeil(el('div', { className: 'file' }, el('h1', {}, 'Who is the murderer?'), el('p', {}, `${state.station} is just ahead. The police are waiting for one name.`), el('div', { className: 'pick' }, state.suspects.map((s) => el('button', { type: 'button', onclick: () => send({ type: 'accuse', target: s.id }), attrs: { 'aria-pressed': String(state.myVote === s.id) } }, photo('person', s.model), s.name))), state.myVote ? el('p', {}, 'Waiting for the other detectives…') : button('second', 'Look at the notebook', () => openBook('people'))));
  }
  if (phase === 'reveal') {
    const r = state.result; const k = suspect(r.killer); const me = player(state.you); const right = me.votedFor === r.killer;
    return showVeil(el('div', { className: 'file' }, el('h1', {}, r.caught ? 'Case solved' : 'The murderer got away'), el('div', { className: 'two' }, photo('person', k.model), el('div', {}, el('h2', {}, r.who), el('p', {}, r.why), el('p', {}, el('b', {}, me.votedFor ? (right ? 'You named the right person.' : `You accused ${nameOf(me.votedFor)}, who is innocent.`) : 'You did not name anybody in time.')))),
      el('ol', { className: 'proofs' }, r.proofs.map((p) => el('li', {}, el('span', {}, p)))), el('ul', { className: 'scores' }, [...state.players].sort((a, b) => b.score - a.score).map((p) => el('li', {}, el('span', {}, `${p.name}${p.votedFor ? (p.votedFor === r.killer ? ', named the murderer' : `, accused ${nameOf(p.votedFor)}`) : ''}`), el('b', {}, `${p.score} points`)))), el('div', { className: 'row' }, startButton('Next train, new mystery'))));
  }
  showVeil(null);
}

function changePhase(from, to) {
  if (to === 'dark') { talks.clear(); leadAt = 0; seen = 0; $('toasts').replaceChildren(); sound?.horn(); setTimeout(() => state?.phase === 'dark' && sound?.thunder(), 600); setTimeout(() => state?.phase === 'dark' && sound?.scream(), 5200); }
  if (to !== 'hunt') { closeChat(); closeBook(); closeCard(); }
  if (to === 'accuse' || to === 'reveal') sound?.chime();
  sound?.pace({ lobby: 0, accuse: 0.45, reveal: 0 }[to] ?? 1);
}

// ---- drawing everything ----

function render() {
  if (!state) return;
  stage?.sync(state); document.body.dataset.phase = state.phase;
  drawVeil(); drawLead(); drawPlan(); if (talkingTo) drawChat(); if (!$('book').hidden) drawBook();
  $('openBook').hidden = ['lobby', 'dark', 'brief'].includes(state.phase); $('foot').hidden = ['dark', 'brief', 'accuse', 'reveal'].includes(state.phase);
  const fresh = state.clues.length - seen; $('bookCount').hidden = fresh <= 0; $('bookCount').textContent = fresh;
  const mates = state.players.filter((p) => p.id !== state.you);
  $('talk').hidden = !mates.some((p) => p.online); $('talk').lastElementChild.textContent = 'Hold to talk to your team';
  $('crew').replaceChildren(...mates.map((p) => el('li', { className: p.online ? '' : 'off' }, el('b', {}, p.name), ` · ${p.langName}${p.voted && state.phase !== 'reveal' ? ' · has accused somebody' : ''}`)));
  tick();
}
function tick() {
  if (!state) return; const { phase } = state; const now = Date.now() + skew; const left = state.endsAt ? Math.max(0, state.endsAt - now) : 0;
  $('lineLabel').textContent = phase === 'lobby' ? 'At the platform' : phase === 'reveal' ? `Arrived at ${state.station}` : phase === 'hunt' ? `${state.station} in` : phase === 'accuse' ? 'Name the murderer' : `Next stop ${state.station}`;
  $('clock').textContent = ['hunt', 'accuse'].includes(phase) ? `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}` : '';
  const done = phase === 'hunt' ? (now - state.startedAt) / (state.endsAt - state.startedAt) : ['accuse', 'reveal'].includes(phase) ? 1 : 0; const p = `${Math.min(1, Math.max(0, done)) * 97}%`;
  $('trackDone').style.width = p; $('trackTrain').style.left = p; $('line').classList.toggle('late', phase === 'hunt' && left < 60_000);
}
setInterval(tick, 500);

// ---- buttons and keys ----

function showMute() { $('mute').replaceChildren(icon(muted ? 'volume-x' : 'volume-2')); $('mute').setAttribute('aria-label', muted ? 'Turn the train sound on' : 'Turn the train sound off'); } showMute();
$('mute').onclick = () => { muted = !muted; try { localStorage.setItem('muted', muted ? '1' : '0'); } catch { /* private browsing */ } sound?.mute(muted); showMute(); };
$('leave').onclick = () => { if (['lobby', 'reveal'].includes(state?.phase) || confirm('Leave the train? Your case will be lost.')) { send({ type: 'leave' }); try { history.replaceState(null, '', '/'); } catch { /* fine */ } $('code').value = ''; backToStart(); } };
$('invite').setAttribute('aria-label', 'Invite a friend');
$('invite').onclick = async () => {
  const url = `${location.origin}/?ride=${state.code}`;
  try { if (navigator.share && isPhone) await navigator.share({ title: 'Sleeper Class', text: 'Help me find a murderer on a night train.', url }); else { await navigator.clipboard.writeText(url); toast('Invite link copied. Send it to a friend.'); } } catch { toast(`Your ride code is ${state.code}`); }
};
addEventListener('keydown', (e) => {
  if (!state) return;
  if (e.key === 'Escape') return $('found').hidden ? (talkingTo ? closeChat() : closeBook()) : closeCard();
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.repeat) return;
  if (e.code === 'KeyE' && !$('prompt').hidden && near) go(near.id);
  if (e.code === 'KeyN') $('book').hidden ? openBook() : closeBook();
});
$('joinForm').onsubmit = (e) => {
  e.preventDefault(); unlockAudio(); joinProblem(''); $('joinButton').disabled = true;
  const me = { name: $('name').value.trim(), lang: $('lang').value, voice: document.querySelector('[name=voice]:checked').value };
  try { localStorage.setItem('me', JSON.stringify(me)); } catch { /* private browsing */ }
  store.clear(); connect({ type: 'join', ...me, code: $('code').value.trim() || undefined });
};
try { const me = JSON.parse(localStorage.getItem('me')); if (me) { $('name').value = me.name; $('lang').value = me.lang; document.querySelector(`[name=voice][value=${me.voice}]`).checked = true; } } catch { /* first visit */ }
const invited = new URLSearchParams(location.search).get('ride'); if (invited) $('code').value = invited.slice(0, 5).toUpperCase();
addEventListener('pointerdown', () => { if (audioCtx) unlockAudio(); });
const saved = store.get(); if (saved && (!invited || invited === saved.code)) { $('joinButton').disabled = true; connect({ type: 'resume', ...saved }); }
