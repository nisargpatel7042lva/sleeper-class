import { randomBytes } from 'node:crypto';
import { LANGUAGES } from './languages.js';
import { DETECTIVES, LINES, STATIONS, THINGS, TTE, answer, applyStory, claimOf, clueCards, hello, leads, pick, plot, questionsFor, solution, storyRequest } from './mystery.js';
import { chat, findTopic, perform } from './suspects.js';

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
  intro: 120_000, // meet the passengers
  dark: 9_000, // the lights fail, somebody screams
  brief: 45_000, // read the case file
  hunt: 600_000, // walk around, search, ask
  accuse: 45_000,
  goneAfter: 60_000,
};
const EARSHOT = 3.6; // metres
const START = [{ x: 3.1, z: 0.6 }, { x: 4.0, z: 0.45 }, { x: 5.0, z: 0.6 }, { x: 6.2, z: 0.5 }];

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
    this.lineId = 0;
    this.lines = new Map();
    this.translations = new Map(); // promises, so the same line is never paid for twice
    this.said = new Map(); // finished translations
    this.touched = Date.now();
    this.closed = false;
    this.newCase();
  }

  // A new solution at once, and Sarvam's story on top of it a second or two later.
  newCase() {
    this.case = plot();
    this.cards = clueCards(this.case);
    this.station = pick(STATIONS);
    this.has = new Set(); this.foundBy = new Map();
    this.claims = new Map(); this.asked = new Set(); this.talks = new Map();
    this.votes = new Map(); this.ready = new Set(); this.result = null; this.hellos = new Map();
    this.story = this.writeStory(this.case);
  }

  async writeStory(c) {
    for (let i = 0; i < 4 && this.budget(); i++) {
      const { system, user } = storyRequest(c);
      const raw = await this.sarvam.chat(system, user, { temperature: 0.9, max_tokens: 1600, timeout: 12000 }).catch((err) => { this.log('story failed', err.message); return ''; });
      if (!raw) break;
      // Once a ride has left, its story must not change.
      if (this.case !== c || this.phase !== 'lobby') return;
      if (applyStory(c, raw)) { this.cards = clueCards(c); this.log('new story', c.title); return; }
    }
    this.log('using a printed story', c.title);
  }

  // ---- detectives ----

  add({ name, lang, voice }, send) {
    if (this.players.length >= MAX_PLAYERS) return { error: 'This train already has four detectives.' };
    const looks = DETECTIVES[voice];
    const taken = this.players.filter((p) => p.voice === voice).map((p) => p.model);
    const player = {
      id: randomBytes(4).toString('hex'), token: randomBytes(16).toString('hex'),
      name, lang, voice, send, model: looks.find((m) => !taken.includes(m)) ?? looks[0],
      online: true, score: 0, solved: 0, at: { ...START[this.players.length], r: -Math.PI / 2 },
    };
    this.players.push(player);
    this.touched = Date.now();
    this.sync();
    if (this.phase !== 'lobby') this.showAll([player]);
    if (this.phase === 'intro') this.introduce([player]);
    return { player };
  }

  resume(token, send) {
    const player = this.players.find((p) => p.token === token);
    if (!player) return null;
    clearTimeout(player.goneTimer);
    player.send = send;
    player.online = true;
    this.sync();
    if (this.phase === 'intro') this.introduce([player]);
    return player;
  }

  disconnect(player, send) {
    // A newer connection may already have replaced this one.
    if (player.send !== send || this.closed) return;
    player.online = false;
    player.goneTimer = setTimeout(() => this.leave(player), this.timing.goneAfter);
    this.maybeFinishEarly();
    this.sync();
  }

  leave(player) {
    clearTimeout(player.goneTimer);
    player.online = false;
    this.players = this.players.filter((p) => p !== player);
    this.maybeFinishEarly();
    this.sync();
  }

  get online() { return this.players.filter((p) => p.online); }

  move(player, { x, z, r }) {
    if (![x, z, r].every(Number.isFinite)) return;
    player.at = { x: Math.max(-9.5, Math.min(9.5, x)), z: Math.max(-1.7, Math.min(1.7, z)), r };
    for (const p of this.online) if (p !== player) p.send({ type: 'pos', id: player.id, ...player.at });
  }

  // ---- messages out ----

  board() {
    const { has, claims, case: c } = this;
    const proves = { weapon: null, trace: null, clear: new Set(), doubt: new Set() };
    for (const id of has) {
      const p = this.cards[id].proves ?? {};
      if (p.weapon) proves.weapon = p.weapon;
      if (p.trace) proves.trace = p.trace;
      p.clear?.forEach((x) => proves.clear.add(x)); p.doubt?.forEach((x) => proves.doubt.add(x));
    }
    return c.suspects.map((s) => ({
      id: s.id, claim: claims.get(s.id) ?? null,
      alibi: proves.clear.has(s.id) ? 'true' : proves.doubt.has(s.id) ? 'lied' : claims.has(s.id) ? 'open' : null,
      weapon: proves.weapon ? proves.weapon.includes(s.id) : null,
      trace: proves.trace ? proves.trace.includes(s.id) : null,
    }));
  }

  view(me) {
    const c = this.case; const { has } = this;
    const tr = (text) => (text == null || me.lang === 'en-IN' ? text : this.said.get(`${me.lang}|${text}`) ?? text);
    const playing = this.phase !== 'lobby'; const searching = ['brief', 'hunt', 'accuse'].includes(this.phase);
    const board = new Map(this.board().map((b) => [b.id, b]));
    return {
      type: 'state', code: this.code, phase: this.phase, round: this.round, you: me.id,
      endsAt: this.endsAt ?? null, startedAt: this.startedAt ?? null, now: Date.now(), station: this.station,
      players: this.players.map((p) => ({ id: p.id, name: p.name, lang: p.lang, langName: LANGUAGES[p.lang].name, voice: p.voice, model: p.model, online: p.online, score: p.score, solved: p.solved, at: p.at, voted: this.votes.has(p.id), ...(this.phase === 'reveal' ? { votedFor: this.votes.get(p.id) ?? null } : {}) })),
      // Who is on the train. The solution is never sent before the end.
      suspects: c.suspects.map((s) => {
        const b = board.get(s.id);
        return { id: s.id, name: s.name, model: s.model, gender: s.gender, seat: s.seat, bay: s.bay, lang: s.lang, speaks: LANGUAGES[s.lang].native, ...(playing ? { role: tr(s.role), home: tr(s.home), tie: tr(s.tie), claim: tr(b.claim), alibi: b.alibi, weapon: b.weapon, trace: b.trace, questions: questionsFor(c, s, has, this.asked).map((q) => ({ ...q, text: tr(q.text) })) } : {}) };
      }),
      tte: TTE,
      victim: { name: c.victim.name, model: c.victim.model, ...(playing ? { who: tr(c.victim.who), nature: tr(c.victim.nature) } : {}) },
      title: playing ? tr(c.title) : null,
      secret: { model: c.secret.model, spot: c.lie.spot }, weapon: c.weapon.model, shelf: c.shelf,
      clues: [...has].map((id) => ({ id, title: tr(this.cards[id].title), text: tr(this.cards[id].text), means: tr(this.cards[id].means), about: this.cards[id].about, icon: this.cards[id].icon, by: this.foundBy.get(id) ?? null })),
      total: Object.keys(this.cards).length,
      leads: searching ? leads(c, has, this.claims.size).map((l) => ({ ...l, text: tr(l.text), why: tr(l.why) })) : [],
      myVote: this.votes.get(me.id) ?? null, ready: this.ready.has(me.id),
      result: this.phase === 'reveal' ? { ...this.result, who: tr(this.result.who), why: tr(this.result.why), proofs: this.result.proofs.map(tr) } : null,
    };
  }

  sync() { for (const p of this.online) p.send(this.view(p)); }
  toAll(message) { for (const p of this.online) p.send(message); }

  async translateCached(text, to) {
    if (to === 'en-IN') return text;
    await this.prepare([text], to);
    return this.said.get(`${to}|${text}`) ?? text;
  }

  // Translates many short texts in one request. Each text is only ever sent once per language.
  async prepare(texts, to) {
    if (to === 'en-IN') return;
    const missing = [...new Set(texts)].filter((t) => t && !this.translations.has(`${to}|${t}`));
    if (missing.length) {
      const job = this.sarvam.translateMany(missing, to).then((out) => missing.forEach((t, i) => this.said.set(`${to}|${t}`, out[i])))
        .catch((err) => { this.log('translate failed', err.message); missing.forEach((t) => this.translations.delete(`${to}|${t}`)); });
      for (const t of missing) this.translations.set(`${to}|${t}`, job);
    }
    await Promise.all(texts.map((t) => this.translations.get(`${to}|${t}`)));
  }

  // Every text on the screen now, in each detective's language.
  texts() {
    const c = this.case;
    return [c.title, c.victim.who, c.victim.nature, ...c.suspects.flatMap((s) => [s.role, s.home, s.tie]), ...this.claims.values(),
      ...[...this.has].flatMap((id) => [this.cards[id].title, this.cards[id].text, this.cards[id].means]),
      ...leads(c, this.has, this.claims.size).flatMap((l) => [l.text, l.why]),
      ...c.suspects.flatMap((s) => questionsFor(c, s, this.has, this.asked).map((q) => q.text)),
      ...(this.result ? [this.result.who, this.result.why, ...this.result.proofs] : [])];
  }

  async showAll(players = this.online) {
    const texts = this.texts();
    await Promise.all([...new Set(players.map((p) => p.lang))].map(async (lang) => {
      if (lang === 'en-IN') return;
      await this.prepare(texts, lang);
      if (!this.closed) for (const p of this.online) if (p.lang === lang) p.send(this.view(p));
    }));
  }

  // The ticket examiner speaks to each detective in their own language.
  async tte(text, players = this.online) {
    const id = ++this.lineId;
    await Promise.all([...new Set(players.map((p) => p.lang))].map(async (lang) => {
      const to = (message) => { for (const p of players) if (p.lang === lang && p.online) p.send(message); };
      const said = await this.translateCached(text, lang);
      to({ type: 'line', id, from: 'tte', text: said });
      const audio = await this.sarvam.speak(said, lang, LANGUAGES[lang].tte, { pace: 1.05 }).catch((err) => { this.log('TTE voice failed', err.message); return null; });
      to({ type: 'audio', id, from: 'tte', audio });
    }));
  }

  // Before anything happens, every passenger says hello in the language of their home state,
  // and the detective's phone translates it.
  introduce(players) {
    const c = this.case;
    for (const lang of new Set(players.map((p) => p.lang))) {
      const to = (message) => { if (this.case === c && this.phase === 'intro') for (const p of players) if (p.lang === lang && p.online) p.send(message); };
      for (const s of c.suspects) this.interpreted(s, hello(s), lang, (part) => to({ type: 'hello', id: s.id, ...part }), true).catch((err) => this.log('hello failed', err.message));
    }
  }

  // Something a passenger says, in their own words and voice, and then the phone's translation of it.
  // `tell` gets the pieces as soon as each one is ready: { native }, { text }, { part: 'native' | 'phone', audio }.
  async interpreted(s, script, lang, tell, keep = false) {
    const once = (key, make) => { if (!keep) return make(); if (!this.hellos.has(key)) this.hellos.set(key, make()); return this.hellos.get(key); };
    const native = await once(s.id, () => perform(this.sarvam, s, script, '', s.lang));
    await this.speakBoth(s, native, lang, tell, { meaning: script, once });
  }

  async speakBoth(s, native, lang, tell, { meaning, once = (_, make) => make(), timed = (_, p) => p, first } = {}) {
    const voice = (text, l) => this.sarvam.speak(text, l, LANGUAGES[l][s.gender]).catch((err) => { this.log('voice failed', err.message); return null; });
    if (lang === s.lang) {
      tell({ text: native });
      const audio = await once(`${s.id}|voice`, () => timed('voice', voice(native, s.lang)));
      await first;
      return tell({ part: 'native', audio });
    }
    tell({ native });
    await Promise.all([
      (async () => { const audio = await once(`${s.id}|voice`, () => timed('voice', voice(native, s.lang))); await first; tell({ part: 'native', audio }); })(),
      (async () => {
        const text = await once(`${s.id}|${lang}`, () => timed('translate', this.sarvam.translate(native, s.lang, lang, s.gender, meaning)));
        tell({ native, text });
        tell({ part: 'phone', audio: await once(`${s.id}|${lang}|voice`, () => timed('phone', voice(text, lang))) });
      })(),
    ]);
  }

  // ---- questioning a suspect ----

  async ask(player, suspectId, { topic, text, audio, mime }) {
    const c = this.case;
    const s = c.person(String(suspectId));
    if (this.phase !== 'hunt') return { error: 'You can question people once the investigation starts.' };
    if (!s) return { error: 'That person is not here.' };
    if (s.busyWith && s.busyWith !== player.id) return { error: `${s.name} is answering somebody else. Wait a moment.` };
    if (s.busyWith || player.busy) return { error: 'Wait for the answer first.' };
    if (!this.budget()) return { error: 'The train has reached its message limit for today.' };
    s.busyWith = player.id; player.busy = true; this.touched = Date.now();
    const started = Date.now(); const ms = {};
    const timed = async (name, promise) => { const from = Date.now(); try { return await promise; } finally { ms[name] = Date.now() - from; } };
    try {
      let question = text;
      const tapped = topic && questionsFor(c, s, this.has, this.asked).find((q) => q.topic === topic);
      if (topic && !tapped) return { error: 'You cannot ask that yet.' };
      if (tapped) question = tapped.text;
      if (audio) question = await timed('hear', this.sarvam.transcribe(audio, mime, player.lang));
      if (!question) return { error: 'I could not hear any words. Hold the button and speak a little longer.' };
      const id = ++this.lineId;
      const shown = tapped ? await this.translateCached(question, player.lang) : question;
      player.send({ type: 'line', id, from: player.id, to: s.id, own: true, text: shown });
      this.toAll({ type: 'thinking', id: s.id, on: true });
      // The phone says the question aloud in the passenger's language. Only the detective who asked hears it.
      const first = s.lang === player.lang ? null : (async () => {
        const native = tapped ? await this.translateCached(question, s.lang) : await this.sarvam.translate(question, player.lang, s.lang, player.voice);
        player.send({ type: 'line', id, from: player.id, to: s.id, own: true, text: shown, native, lang: s.lang });
        player.send({ type: 'audio', id, from: player.id, part: 'ask', audio: await this.sarvam.speak(native, s.lang, LANGUAGES[s.lang][player.voice]) });
      })().catch((err) => this.log('question not spoken', err.message));

      const key = `${player.id}|${s.id}`;
      const recent = this.talks.get(key) ?? [];
      const about = tapped ? topic : await timed('understand', findTopic(this.sarvam, c, s, this.has, question, recent.slice(-2)));
      const said = answer(c, s, about, this.has);
      let reply;
      if (said) reply = await timed('answer', perform(this.sarvam, s, said.say, tapped ? question : '', s.lang, player.voice));
      else {
        reply = await timed('answer', chat(this.sarvam, c, s, question, s.lang, recent.slice(-3), player.voice));
        // Small talk is the only thing the model writes freely, so it is checked before it is spoken.
        if (await this.sarvam.unsafe(reply, { ai: true }).catch(() => 'unknown')) reply = await perform(this.sarvam, s, 'I do not want to talk about that. Ask me about tonight.', '', s.lang, player.voice);
      }
      if (this.closed || this.phase !== 'hunt' || this.case !== c) return { ok: true };
      recent.push({ q: question, a: reply, topic: about }); this.talks.set(key, recent.slice(-4));
      this.asked.add(`${s.id}|${about}`);
      await this.sayAs(s, reply, player, { timed, meaning: said?.say, first });
      ms.total = Date.now() - started; this.log('answered', about, JSON.stringify(ms));
      this.learn(player, s, said);
      return { ok: true };
    } catch (err) {
      this.log('ask failed', err.message);
      return { error: this.explain(err) };
    } finally {
      s.busyWith = null; player.busy = false;
      this.toAll({ type: 'thinking', id: s.id, on: false });
    }
  }

  // The answer is heard by the detective who asked, and by any other detective standing close by.
  async sayAs(s, reply, player, options) {
    const id = ++this.lineId;
    const near = this.online.filter((p) => p === player || Math.hypot(p.at.x - player.at.x, p.at.z - player.at.z) < EARSHOT);
    await Promise.all([...new Set(near.map((p) => p.lang))].map((lang) => {
      const to = (message) => { for (const p of near) if (p.lang === lang && p.online) p.send(message); };
      return this.speakBoth(s, reply, lang, (part) => to({ type: 'audio' in part ? 'audio' : 'line', id, from: s.id, lang: s.lang, ...part }), options)
        .catch((err) => { this.log('not translated', err.message); to({ type: 'line', id, from: s.id, lang: s.lang, native: reply, text: reply, untranslated: true }); });
    }));
  }

  learn(player, s, said) {
    const c = this.case;
    if (said?.claim) this.claims.set(s.id, s.id === c.liar && (said.clue === 'truth' || this.has.has('truth')) ? `Really: ${c.lie.hid}` : this.claims.get(s.id) ?? claimOf(c, s).short);
    if (said?.clue) this.find(said.clue, player); else { this.sync(); this.showAll(); }
  }

  find(id, player) {
    if (this.has.has(id)) return this.toAll({ type: 'again', id }) ?? this.sync();
    this.has.add(id); this.foundBy.set(id, player.name);
    player.score += 5;
    this.sync();
    this.showAll().then(() => this.toAll({ type: 'clue', id, by: player.name }));
  }

  look(player, thing) {
    if (this.phase !== 'hunt' || !THINGS.includes(thing)) return;
    this.touched = Date.now();
    if (this.has.has(thing)) return player.send({ type: 'clue', id: thing, again: true });
    this.find(thing, player);
  }

  // Sharma ji tells one detective what to do next.
  hint(player) {
    if (this.phase !== 'hunt' || player.hinting) return;
    player.hinting = true;
    const [next] = leads(this.case, this.has, this.claims.size);
    this.tte(`${next.text} ${next.why}`, [player]).finally(() => { player.hinting = false; });
  }

  // ---- detectives talking to each other ----

  async say(player, { audio, mime, text }) {
    if (this.phase === 'dark') return { error: 'Wait for the lights to come back.' };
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
      const langs = [...new Set(this.online.filter((p) => p !== player).map((p) => p.lang))];
      const check = timed('check', this.sarvam.unsafe(heard));
      const jobs = langs.map((lang) => timed('translate', this.sarvam.translate(heard, player.lang, lang, player.voice)));
      // Nothing reaches the others until the safety check has passed.
      const settled = Promise.allSettled(jobs);
      const risk = await check;
      if (risk) return { error: BLOCKED[risk] };
      const results = await settled;
      if (results.some((r) => PHONE_LIKE.test(r.value ?? ''))) return { error: BLOCKED.contact };
      if (this.closed) return { error: 'This ride has ended.' };
      if (langs.length && results.every((r) => r.status === 'rejected')) throw results[0].reason;
      this.lines.set(id, { playerId: player.id });
      if (this.lines.size > 200) this.lines.delete(this.lines.keys().next().value);
      player.send({ type: 'line', id, from: player.id, text: heard, own: true });

      await Promise.all(langs.map(async (lang, i) => {
        const others = (message) => { for (const p of this.online) if (p.lang === lang && p !== player) p.send(message); };
        if (results[i].status === 'rejected') {
          this.log('translate failed', results[i].reason.message);
          others({ type: 'line', id, from: player.id, text: heard, untranslated: true });
          return;
        }
        const said = results[i].value;
        others({ type: 'line', id, from: player.id, text: said, original: lang === player.lang ? null : heard });
        const clip = await timed('voice', this.sarvam.speak(said, lang, LANGUAGES[lang][player.voice])).catch((err) => { this.log('voice failed', err.message); return null; });
        others({ type: 'audio', id, from: player.id, audio: clip });
      }));
      ms.total = Date.now() - started;
      this.log('delivered', JSON.stringify(ms));
      return { ok: true };
    } catch (err) {
      this.log('say failed', err.message);
      return { error: this.explain(err) };
    } finally {
      player.busy = false;
    }
  }

  explain(err) {
    if (err.status === 402) return 'The Sarvam account is out of credits.';
    if (err.status === 401 || err.status === 403) return 'The Sarvam API key was not accepted.';
    return 'That message got lost in a tunnel. Please say it again.';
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

  // ---- the ride ----

  setPhase(phase, ms, onEnd) {
    if (this.closed) return;
    clearTimeout(this.phaseTimer);
    this.phase = phase;
    this.startedAt = Date.now();
    this.endsAt = ms ? Date.now() + ms : null;
    if (ms) this.phaseTimer = setTimeout(onEnd, ms);
    this.sync();
  }

  async start() {
    if (!['lobby', 'reveal'].includes(this.phase) || this.starting) return;
    this.starting = true;
    if (this.phase === 'reveal') { this.newCase(); this.phase = 'lobby'; }
    // The story is nearly always ready long before anybody presses the button.
    let late; await Promise.race([this.story, new Promise((r) => { late = setTimeout(r, 6000); })]); clearTimeout(late);
    this.starting = false;
    if (this.closed || !this.online.length) return;
    this.round++;
    this.setPhase('intro', this.timing.intro, () => this.dark());
    this.showAll();
    this.tte(LINES.aboard(this.case.victim));
    this.introduce(this.online);
    for (const lang of new Set(this.online.map((p) => p.lang))) this.translateCached(LINES.welcome(this.case.victim, this.station), lang);
  }

  dark() {
    if (this.phase !== 'intro') return;
    this.ready.clear();
    this.setPhase('dark', this.timing.dark, () => this.brief());
  }

  brief() {
    this.setPhase('brief', this.timing.brief, () => this.hunt());
    this.tte(LINES.welcome(this.case.victim, this.station));
  }

  markReady(player, phase) {
    if (!['intro', 'brief'].includes(this.phase) || phase !== this.phase) return;
    this.ready.add(player.id);
    this.sync();
    this.maybeFinishEarly();
  }

  hunt() {
    if (this.phase !== 'brief') return;
    this.setPhase('hunt', this.timing.hunt, () => this.accuseNow());
    clearTimeout(this.halfTimer); clearTimeout(this.lastTimer);
    this.halfTimer = setTimeout(() => this.phase === 'hunt' && this.tte(LINES.half), this.timing.hunt / 2);
    if (this.timing.hunt > 120_000) this.lastTimer = setTimeout(() => this.phase === 'hunt' && this.tte(LINES.last(this.station)), this.timing.hunt - 60_000);
  }

  accuseNow() {
    if (this.phase !== 'hunt') return;
    this.setPhase('accuse', this.timing.accuse, () => this.reveal());
    this.tte(LINES.accuse(this.station));
  }

  vote(player, targetId) {
    if (!['hunt', 'accuse'].includes(this.phase) || !this.case.person(String(targetId))) return;
    this.votes.set(player.id, targetId);
    this.sync();
    this.maybeFinishEarly();
  }

  maybeFinishEarly() {
    const { online } = this;
    if (!online.length) return;
    const ready = online.every((p) => this.ready.has(p.id));
    if (this.phase === 'intro') { if (ready) this.dark(); } else if (this.phase === 'brief') { if (ready) this.hunt(); } else if (['hunt', 'accuse'].includes(this.phase) && online.every((p) => this.votes.has(p.id))) this.reveal();
  }

  reveal() {
    if (!['hunt', 'accuse'].includes(this.phase)) return;
    const c = this.case;
    const left = this.phase === 'hunt' ? Math.max(0, this.endsAt - Date.now()) / this.timing.hunt : 0;
    const voters = this.players.filter((p) => this.votes.has(p.id));
    const right = voters.filter((p) => this.votes.get(p.id) === c.killer);
    for (const p of right) { p.score += 100 + Math.round(left * 100); p.solved++; }
    const caught = right.length > 0 && right.length * 2 >= voters.length;
    this.result = { killer: c.killer, caught, ...solution(c) };
    this.setPhase('reveal');
    this.showAll();
    this.tte(LINES[caught ? 'caught' : 'escaped'](c));
  }

  close() {
    this.closed = true;
    for (const t of [this.phaseTimer, this.halfTimer, this.lastTimer]) clearTimeout(t);
    for (const p of this.players) clearTimeout(p.goneTimer);
  }
}
