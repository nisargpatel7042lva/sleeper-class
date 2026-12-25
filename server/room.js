import { randomBytes, randomInt } from 'node:crypto';
import { LANGUAGES } from './languages.js';
import { LINES, NUDGES, NUDGE_PROMPT, TOPICS } from './script.js';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 4;
const BLOCKED = {
  contact: 'Please do not share or ask for contact details or money here. That message was not sent.',
  sexual: 'That message was not sent. Please keep it friendly.',
  threat: 'That message was not sent, because it sounds like a threat.',
  vulgar: 'That message was not sent. Please leave the gaali on the platform.',
  hate: 'That message was not sent, because it may hurt a whole group of people.',
};
// Eight or more digits in a row, allowing separators, in any Indian script.
const PHONE_LIKE = /(?:\p{Nd}[\s\-.,]*){8,}/u;

const DEFAULT_TIMING = {
  story: 75_000,
  questions: 120_000,
  vote: 45_000,
  quiet: 14_000,
  floor: 28_000,
  goneAfter: 60_000,
};

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export class Room {
  constructor(code, { sarvam, timing = {}, budget = () => true, log = () => {} }) {
    this.code = code;
    this.sarvam = sarvam;
    this.timing = { ...DEFAULT_TIMING, ...timing };
    this.budget = budget;
    this.log = log;
    this.players = [];
    this.phase = 'lobby';
    this.round = 0;
    this.floor = null;
    this.lineId = 0;
    this.lines = new Map();
    this.translations = new Map();
    this.touched = Date.now();
    this.closed = false;
  }

  // ---- passengers ----

  // Each figure looks different: the first free look of the four for that voice.
  freeLook(voice) {
    const taken = this.players.filter((p) => p.voice === voice).map((p) => p.look);
    return [0, 1, 2, 3].find((n) => !taken.includes(n)) ?? 0;
  }

  add({ name, lang, voice }, send) {
    if (this.phase !== 'lobby') return { error: 'This ride has already left. Ask your friends to start a new one.' };
    if (this.players.length >= MAX_PLAYERS) return { error: 'This compartment is full.' };
    const player = {
      id: randomBytes(4).toString('hex'),
      token: randomBytes(16).toString('hex'),
      name, lang, voice, send,
      look: this.freeLook(voice),
      online: true,
      score: 0,
    };
    this.players.push(player);
    this.touched = Date.now();
    this.sync();
    return { player };
  }

  resume(token, send) {
    const player = this.players.find((p) => p.token === token);
    if (!player) return null;
    clearTimeout(player.goneTimer);
    player.send = send;
    player.online = true;
    this.sync();
    return player;
  }

  disconnect(player, send) {
    // A newer connection may already have replaced this one.
    if (player.send !== send || this.closed) return;
    player.online = false;
    if (this.floor?.playerId === player.id) this.releaseFloor(player);
    if (this.phase === 'lobby') {
      player.goneTimer = setTimeout(() => this.leave(player), this.timing.goneAfter);
    } else if (this.phase === 'story' && this.teller === player) {
      const turn = this.turn;
      player.goneTimer = setTimeout(() => {
        if (!player.online && this.phase === 'story' && this.turn === turn) this.nextStory(player);
      }, Math.min(12_000, this.timing.story));
    }
    this.maybeFinishEarly();
    this.sync();
  }

  leave(player) {
    clearTimeout(player.goneTimer);
    if (this.phase === 'lobby' || this.phase === 'reveal') {
      this.players = this.players.filter((p) => p !== player);
    } else {
      player.online = false;
      player.left = true;
      if (this.floor?.playerId === player.id) this.releaseFloor(player);
      if (this.phase === 'story' && this.teller === player) this.nextStory(player);
      else this.maybeFinishEarly();
    }
    this.sync();
  }

  get online() { return this.players.filter((p) => p.online); }

  // ---- messages out ----

  view(me) {
    const revealed = this.phase === 'reveal';
    return {
      type: 'state',
      code: this.code,
      phase: this.phase,
      round: this.round,
      endsAt: this.endsAt ?? null,
      now: Date.now(),
      you: me.id,
      minPlayers: MIN_PLAYERS,
      tellerId: this.phase === 'story' ? this.teller?.id : null,
      floorId: this.floor?.playerId ?? null,
      card: me.card ?? null,
      voted: this.votes?.get(me.id) ?? null,
      ready: this.ready?.has(me.id) ?? false,
      players: this.players.map((p) => ({
        id: p.id, name: p.name, lang: p.lang, langName: LANGUAGES[p.lang].name, voice: p.voice, look: p.look,
        online: p.online, score: p.score,
        done: this.phase === 'questions' ? this.ready.has(p.id) : this.phase === 'vote' ? this.votes.has(p.id) : false,
        ...(revealed ? { liar: p.id === this.liarId, votedFor: this.votes.get(p.id) ?? null } : {}),
      })),
    };
  }

  sync() { for (const p of this.online) p.send(this.view(p)); }

  toLang(lang, message) { for (const p of this.online) if (p.lang === lang) p.send(message); }

  async translateCached(text, to) {
    const key = `${to}|${text}`;
    if (!this.translations.has(key)) {
      this.translations.set(key, this.sarvam.translate(text, 'en-IN', to).catch((err) => {
        this.translations.delete(key);
        this.log('translate failed', err.message);
        return text;
      }));
    }
    return this.translations.get(key);
  }

  // The TTE speaks to every passenger in their own language.
  async tte(text) {
    const id = ++this.lineId;
    const langs = [...new Set(this.online.map((p) => p.lang))];
    await Promise.all(langs.map(async (lang) => {
      const said = await this.translateCached(text, lang);
      this.toLang(lang, { type: 'line', id, from: 'tte', text: said });
      try {
        const audio = await this.sarvam.speak(said, lang, LANGUAGES[lang].tte, { pace: 1.05 });
        this.toLang(lang, { type: 'audio', id, from: 'tte', audio });
      } catch (err) {
        this.log('TTE voice failed', err.message);
        this.toLang(lang, { type: 'audio', id, from: 'tte', audio: null });
      }
    }));
  }

  // ---- talking ----

  canTalk(player) {
    if (this.phase === 'story') return this.teller === player;
    return ['lobby', 'questions', 'reveal'].includes(this.phase);
  }

  takeFloor(player) {
    if (!this.canTalk(player)) return false;
    if (this.floor && this.floor.playerId !== player.id) return false;
    clearTimeout(this.floor?.timer);
    this.floor = { playerId: player.id, timer: setTimeout(() => this.releaseFloor(player), this.timing.floor) };
    clearTimeout(this.quietTimer);
    this.sync();
    return true;
  }

  releaseFloor(player) {
    if (this.floor?.playerId !== player.id) return;
    clearTimeout(this.floor.timer);
    this.floor = null;
    this.watchQuiet();
    this.sync();
  }

  // Takes speech or typed text from one passenger and delivers it to the others in their languages.
  async say(player, { audio, mime, text }) {
    const phase = this.phase;
    const turn = this.turn;
    if (!this.canTalk(player)) return { error: 'It is not your turn to talk.' };
    if (player.busy) return { error: 'Your last message is still on its way.' };
    if (!this.budget()) return { error: 'The train has reached its message limit for today.' };
    player.busy = true;
    this.touched = Date.now();
    const started = Date.now();
    const ms = {};
    const timed = async (name, promise) => {
      const from = Date.now();
      try { return await promise; } finally { ms[name] = Math.max(ms[name] ?? 0, Date.now() - from); }
    };
    try {
      const heard = audio ? await timed('hear', this.sarvam.transcribe(audio, mime, player.lang)) : text;
      if (!heard) return { error: 'I could not hear any words. Hold the button and speak a little longer.' };
      if (PHONE_LIKE.test(heard)) return { error: BLOCKED.contact };

      const id = ++this.lineId;
      const langs = [...new Set(this.players.filter((p) => p !== player && p.online).map((p) => p.lang))];
      const check = timed('check', this.sarvam.unsafe(heard));
      const jobs = langs.map((lang) => timed('translate', this.sarvam.translate(heard, player.lang, lang, player.voice)));
      // Nothing reaches the others until the safety check has passed.
      const settled = Promise.allSettled(jobs);
      const risk = await check;
      if (risk) return { error: BLOCKED[risk] };
      const results = await settled;
      if (results.some((r) => PHONE_LIKE.test(r.value ?? ''))) return { error: BLOCKED.contact };
      if (this.closed) return { error: 'This ride has ended.' };
      if (this.phase !== phase || this.turn !== turn) return { error: 'The round moved on before that message arrived.' };

      if (langs.length && results.every((r) => r.status === 'rejected')) throw results[0].reason;
      this.lines.set(id, { playerId: player.id });
      if (this.lines.size > 200) this.lines.delete(this.lines.keys().next().value);
      if (phase === 'story') this.spoke = true;
      if (phase === 'story' || phase === 'questions') this.transcript.push({ name: player.name, lang: player.lang, text: heard, phase });
      player.send({ type: 'line', id, from: player.id, text: heard, own: true });

      await Promise.all(langs.map(async (lang, i) => {
        const others = (message) => {
          for (const p of this.online) if (p.lang === lang && p !== player) p.send(message);
        };
        if (results[i].status === 'rejected') {
          this.log('translate failed', results[i].reason.message);
          others({ type: 'line', id, from: player.id, text: heard, untranslated: true });
          return;
        }
        const said = results[i].value;
        others({ type: 'line', id, from: player.id, text: said, original: lang === player.lang ? null : heard });
        try {
          const clip = await timed('voice', this.sarvam.speak(said, lang, LANGUAGES[lang][player.voice]));
          others({ type: 'audio', id, from: player.id, audio: clip });
        } catch (err) {
          this.log('voice failed', err.message);
          others({ type: 'audio', id, from: player.id, audio: null });
        }
      }));
      ms.total = Date.now() - started;
      for (const p of this.online) p.send({ type: 'timing', id, ms });
      this.log('delivered', JSON.stringify(ms));
      this.watchQuiet();
      return { ok: true };
    } catch (err) {
      this.log('say failed', err.message);
      if (err.status === 402) return { error: 'The Sarvam account is out of credits.' };
      if (err.status === 401 || err.status === 403) return { error: 'The Sarvam API key was not accepted.' };
      return { error: 'That message got lost in a tunnel. Please say it again.' };
    } finally {
      player.busy = false;
    }
  }

  // "Samajh nahi aaya": tells the speaker, privately, that someone could not follow.
  confused(player, lineId) {
    const line = this.lines.get(lineId);
    const speaker = line && this.players.find((p) => p.id === line.playerId);
    if (!speaker?.online || speaker === player) return;
    line.confused ??= new Set();
    if (line.confused.has(player.id)) return;
    line.confused.add(player.id);
    speaker.send({ type: 'confused', id: lineId, name: player.name });
  }

  react(player, emoji) {
    if (!['😂', '👏', '🤨', '☕'].includes(emoji)) return;
    for (const p of this.online) p.send({ type: 'reaction', from: player.id, emoji });
  }

  // ---- the game: Jhootha kaun? ----

  setPhase(phase, ms, onEnd) {
    if (this.closed) return;
    clearTimeout(this.phaseTimer);
    clearTimeout(this.quietTimer);
    if (this.floor) { clearTimeout(this.floor.timer); this.floor = null; }
    this.phase = phase;
    this.endsAt = ms ? Date.now() + ms : null;
    if (ms) this.phaseTimer = setTimeout(onEnd, ms);
    this.sync();
  }

  start() {
    if (!['lobby', 'reveal'].includes(this.phase)) return;
    for (const p of this.players.filter((p) => !p.online)) clearTimeout(p.goneTimer);
    this.players = this.online;
    if (this.players.length < MIN_PLAYERS) return this.sync();
    this.round++;
    this.turn = 0;
    this.transcript = [];
    this.nudges = 0;
    this.votes = new Map();
    this.ready = new Set();
    this.order = shuffle(this.players);
    this.liarId = this.order[randomInt(this.order.length)].id;
    const topics = shuffle(TOPICS);
    this.players.forEach((p, i) => { p.card = { lie: p.id === this.liarId, topic: topics[i], topicEn: topics[i] }; });
    this.players.forEach(async (p) => {
      const card = p.card;
      if (p.lang === 'en-IN') return;
      const topic = await this.translateCached(card.topicEn, p.lang);
      if (p.card !== card) return;
      card.topic = topic;
      this.sync();
    });
    this.beginStory(LINES.board(this.players.map((p) => p.name).join(', ')));
  }

  beginStory(before) {
    this.teller = this.order[this.turn];
    if (!this.teller) return this.beginQuestions(before);
    if (!this.teller.online) {
      this.turn++;
      return this.beginStory([before, LINES.skipped(this.teller.name)].filter(Boolean).join(' '));
    }
    this.spoke = false;
    this.setPhase('story', this.timing.story, () => this.nextStory());
    this.tte([before, LINES.turn(this.teller.name)].filter(Boolean).join(' '));
  }

  nextStory(player) {
    if (this.phase !== 'story' || (player && player !== this.teller)) return;
    // If a story is still being translated when the turn ends, let it arrive first.
    if (this.teller.busy && this.teller.online) {
      clearTimeout(this.phaseTimer);
      this.phaseTimer = setTimeout(() => this.nextStory(), 500);
      return;
    }
    const skipped = this.spoke ? null : LINES.skipped(this.teller.name);
    this.turn++;
    this.beginStory(skipped);
  }

  beginQuestions(before) {
    this.setPhase('questions', this.timing.questions, () => this.beginVote());
    this.tte([before, LINES.questions()].filter(Boolean).join(' '));
    this.watchQuiet();
  }

  markReady(player) {
    if (this.phase !== 'questions') return;
    this.ready.add(player.id);
    this.sync();
    this.maybeFinishEarly();
  }

  beginVote() {
    if (this.phase !== 'questions') return;
    this.setPhase('vote', this.timing.vote, () => this.reveal());
    this.tte(LINES.vote());
  }

  vote(player, targetId) {
    if (this.phase !== 'vote' || targetId === player.id) return;
    if (!this.players.some((p) => p.id === targetId)) return;
    this.votes.set(player.id, targetId);
    this.sync();
    this.maybeFinishEarly();
  }

  maybeFinishEarly() {
    if (!this.online.length) return;
    if (this.phase === 'questions' && this.online.every((p) => this.ready.has(p.id))) this.beginVote();
    else if (this.phase === 'vote' && this.online.every((p) => this.votes.has(p.id))) this.reveal();
  }

  reveal() {
    if (this.phase !== 'vote') return;
    const liar = this.players.find((p) => p.id === this.liarId);
    const guessers = this.players.filter((p) => p !== liar && this.votes.has(p.id));
    const right = guessers.filter((p) => this.votes.get(p.id) === liar.id);
    for (const p of right) p.score += 1;
    liar.score += guessers.length - right.length;
    this.setPhase('reveal');
    const line = right.length === 0 ? LINES.escaped : right.length === guessers.length ? LINES.caught : LINES.split;
    this.tte(line(liar.name));
  }

  watchQuiet() {
    clearTimeout(this.quietTimer);
    if (this.closed || this.phase !== 'questions' || this.nudges >= 3) return;
    this.quietTimer = setTimeout(() => this.nudge(), this.timing.quiet);
  }

  async nudge() {
    if (this.phase !== 'questions' || this.floor || this.players.some((p) => p.busy)) return this.watchQuiet();
    const fallback = NUDGES[this.nudges % NUDGES.length];
    this.nudges++;
    let line = '';
    if (this.transcript.length) {
      const said = this.transcript.slice(-12).map((t) => JSON.stringify(t)).join('\n');
      line = await this.sarvam.chat(NUDGE_PROMPT, said).catch((err) => { this.log('nudge failed', err.message); return ''; });
    }
    if (this.phase !== 'questions' || this.floor) return;
    await this.tte(line && line.length <= 300 ? line : fallback);
    this.watchQuiet();
  }

  close() {
    this.closed = true;
    clearTimeout(this.phaseTimer);
    clearTimeout(this.quietTimer);
    clearTimeout(this.floor?.timer);
    for (const p of this.players) clearTimeout(p.goneTimer);
  }
}
