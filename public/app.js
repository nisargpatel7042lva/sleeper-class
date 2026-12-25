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
function status(text, bad = false) {
  $('status').textContent = text;
  $('status').classList.toggle('bad', bad);
}
const send = (message) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message)); };
const person = (id) => state?.players.find((p) => p.id === id);
const nameOf = (id) => (id === 'tte' ? 'TTE' : person(id)?.name ?? 'Passenger');

// ---- sound out: clips play one after another, and wait while you are talking ----

const Audio = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;
let playing = false;
const queue = [];
function unlockAudio() {
  audioCtx ??= new Audio();
  if (audioCtx.state !== 'running') audioCtx.resume().catch(() => {});
}
async function playNext() {
  if (playing || talk.wanted || !queue.length || !audioCtx) return;
  playing = true;
  const { id, audio } = queue.shift();
  const line = document.querySelector(`[data-line="${id}"]`);
  try {
    const bytes = Uint8Array.from(atob(audio), (c) => c.charCodeAt(0));
    const buffer = await audioCtx.decodeAudioData(bytes.buffer);
    line?.classList.add('playing');
    await new Promise((done) => {
      const source = audioCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(audioCtx.destination);
      source.onended = done;
      source.start();
      // onended never fires if the phone suspends the audio, so do not wait for ever.
      setTimeout(done, buffer.duration * 1000 + 1500);
    });
  } catch (err) {
    console.warn('Could not play a clip', err);
  }
  line?.classList.remove('playing');
  playing = false;
  playNext();
}

// ---- voice in: hold to talk ----

const talk = { wanted: false, granted: false, recorder: null, stream: null, chunks: [], startedAt: 0 };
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
  queue.length = 0;
  ws?.close();
  talk.stream?.getTracks().forEach((t) => t.stop());
  talk.stream = null;
  $('ride').hidden = true;
  $('join').hidden = false;
  $('joinButton').disabled = false;
  $('log').replaceChildren();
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
      break;
    case 'expired': backToStart('That ride has ended. Start a new one.'); break;
    case 'state':
      state = msg;
      clockSkew = msg.now - Date.now();
      render();
      break;
    case 'floor':
      if (msg.ok) { talk.granted = true; break; }
      talk.granted = false;
      stopTalking();
      status('Someone else is talking. Wait a moment.', true);
      break;
    case 'line': addLine(msg); break;
    case 'audio': if (msg.audio) { queue.push(msg); playNext(); } break;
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

// ---- drawing ----

function addLine({ id, from, text, original, own, untranslated }) {
  const log = $('log');
  const line = el('div', { className: `line${own ? ' own' : ''}${from === 'tte' ? ' tte' : ''}` },
    el('div', { className: 'who', textContent: own ? 'You' : nameOf(from) }),
    el('p', { textContent: text }),
    original ? el('div', { className: 'original', textContent: original }) : null,
    untranslated ? el('div', { className: 'original', textContent: 'Translation failed, so this is the original.' }) : null);
  line.dataset.line = id;
  if (!own && from !== 'tte') {
    const ask = el('button', { type: 'button', textContent: 'Samajh nahi aaya' });
    ask.title = 'I did not understand';
    ask.onclick = () => { send({ type: 'confused', id }); ask.disabled = true; ask.textContent = `Asked ${nameOf(from)} to say it again`; };
    line.append(ask);
  }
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
function popReaction({ from, emoji }) {
  const berth = document.querySelector(`[data-player="${from}"]`);
  if (!berth) return;
  const pop = el('span', { className: 'pop', textContent: emoji });
  berth.append(pop);
  setTimeout(() => pop.remove(), 1700);
}

function render() {
  if (!state) return;
  const me = person(state.you);
  if (!me) return backToStart('You have left the ride.');
  const { phase, players } = state;
  const teller = person(state.tellerId);
  const missing = Math.max(0, state.minPlayers - players.filter((p) => p.online).length);

  $('rideCode').textContent = state.code;
  const pops = new Map([...document.querySelectorAll('.pop')].map((p) => [p.parentNode.dataset.player, p]));
  $('berths').replaceChildren(
    ...players.map((p) => {
      const berth = el('div', { className: `berth${p.id === state.floorId ? ' talking' : ''}${p.online ? '' : ' away'}${p.liar ? ' liar' : ''}` },
        el('b', { textContent: p.id === me.id ? 'You' : p.name }),
        el('span', { textContent: p.langName }),
        el('span', { textContent: !p.online ? 'Away' : p.id === state.floorId ? 'Talking' : p.liar ? 'The liar' : p.done ? 'Ready' : state.round ? `${p.score} ${p.score === 1 ? 'point' : 'points'}` : 'On board' }));
      berth.dataset.player = p.id;
      if (pops.has(p.id)) berth.append(pops.get(p.id));
      return berth;
    }),
    ...(phase === 'lobby' ? Array.from({ length: missing }, () => el('div', { className: 'berth empty' }, el('b', { textContent: 'Empty' }), el('span', { textContent: 'berth' }))) : []));

  const say = (title, text) => { $('phaseTitle').textContent = title; $('phaseText').textContent = text; };
  const actions = [];
  const action = (label, run, className = '', disabled = false) => {
    const b = el('button', { type: 'button', textContent: label, className, disabled });
    b.onclick = run;
    b.dataset.key = label;
    actions.push(b);
  };

  if (phase === 'lobby') {
    say('Waiting at the platform', missing ? `Send the ride code to your friends. ${missing} more ${missing === 1 ? 'person needs' : 'people need'} to board.` : 'Everyone tells a story, but one of you must lie. Find out who.');
    action('Start the ride', () => send({ type: 'start' }), 'primary', missing > 0);
  } else if (phase === 'story') {
    const mine = teller?.id === me.id;
    say(mine ? 'Your turn to tell a story' : `Listen to ${teller?.name ?? 'the story'}`, mine ? 'Hold the button and tell it in your language. Two or three sentences is enough.' : 'Is it true? Remember the details for later.');
    if (mine) action('My story is done', () => send({ type: 'doneStory' }), 'primary');
  } else if (phase === 'questions') {
    say('Jhootha kaun? Ask questions', 'Hold the button and ask anyone about their story.');
    action(state.ready ? 'Waiting for the others' : 'I am ready to vote', () => send({ type: 'ready' }), 'primary', state.ready);
  } else if (phase === 'vote') {
    say('Who is the liar?', state.voted ? 'You can still change your mind.' : 'Tap a name.');
    for (const p of players) if (p.id !== me.id) action(p.name, () => send({ type: 'vote', target: p.id }), state.voted === p.id ? 'chosen' : '');
  } else if (phase === 'reveal') {
    const liar = players.find((p) => p.liar);
    const won = me.id === liar?.id
      ? `You fooled ${players.filter((p) => p.votedFor && p.votedFor !== liar.id && p.id !== liar.id).length} of them.`
      : !me.votedFor ? 'You did not vote.' : me.votedFor === liar?.id ? 'You got it right.' : `You blamed ${nameOf(me.votedFor)}.`;
    say(me.id === liar?.id ? 'You were the liar' : `${liar?.name} was the liar`, won);
    action('Play again', () => send({ type: 'start' }), 'primary', missing > 0);
  }
  const focused = document.activeElement?.dataset?.key;
  $('actions').replaceChildren(...actions);
  if (focused) actions.find((b) => b.dataset.key === focused)?.focus();

  const card = $('card');
  card.hidden = !state.card || !['story', 'questions'].includes(phase);
  if (!card.hidden) {
    const { lie } = state.card;
    const heading = phase === 'questions' ? (lie ? 'You are the liar. Your made-up story was about:' : 'Your true story was about:')
      : teller?.id === me.id ? (lie ? 'You are the liar. Make up a story about:' : 'Tell a true story about:')
        : lie ? 'You are the liar. Your made-up story will be about:' : 'Your true story will be about:';
    card.className = `card${lie ? ' lie' : ''}`;
    card.replaceChildren(
      el('strong', { textContent: heading }),
      el('span', { textContent: state.card.topic }));
  }

  const floorTaken = state.floorId && state.floorId !== me.id;
  const allowed = phase === 'story' ? teller?.id === me.id : phase !== 'vote';
  button.disabled = !talk.wanted && (!allowed || Boolean(floorTaken));
  $('typed').disabled = !allowed;
  if (!talk.wanted) {
    button.classList.remove('live');
    button.textContent = floorTaken ? `${nameOf(state.floorId)} is talking` : phase === 'story' && !allowed ? 'Listen to the story' : phase === 'vote' ? 'Vote now' : 'Hold to talk';
  }
}

setInterval(() => {
  const left = state?.endsAt ? Math.max(0, Math.ceil((state.endsAt - Date.now() - clockSkew) / 1000)) : null;
  $('clock').textContent = left == null ? '' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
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
    if (navigator.share) await navigator.share({ title: 'Sleeper Class', text: `Join my train ride. Code: ${state.code}`, url });
    else { await navigator.clipboard.writeText(url); status('Invite link copied.'); }
  } catch (err) { if (err.name !== 'AbortError') status(`Share this link: ${url}`); }
};
document.addEventListener('pointerdown', () => { if (audioCtx) unlockAudio(); });

const invited = new URLSearchParams(location.search).get('ride');
if (invited) $('code').value = invited.slice(0, 5).toUpperCase();
const saved = store.get();
if (saved) { unlockAudio(); connect({ type: 'resume', ...saved }); }
