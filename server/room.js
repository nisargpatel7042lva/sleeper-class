import { randomBytes } from 'node:crypto';
import { PHRASES, likeness } from '../public/phrases.js';
import { LANGUAGES } from './languages.js';
import { DETECTIVES, LINES, STATIONS, THINGS, TTE, answer, applyStory, claimOf, clueCards, covered, hello, leads, pick, plot, questionsFor, quiz, secretOpen, solution, storiesOf, storyRequest } from './mystery.js';
import { languageOf } from './sarvam.js';
import { chat, findTopic, greet, perform } from './suspects.js';

export const MAX_PLAYERS = 4;
const REVIEW_LOST = { error: 'Your review could not be sent. Please try again.' };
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
  intro: null, // meet the passengers, for as long as the player likes
  dark: 9_000, // the lights fail, somebody screams
  brief: null, // read the case file: the player starts the investigation
  hunt: 600_000, // walk around, search, ask
  accuse: 45_000,
  goneAfter: 60_000,
};
const EARSHOT = 3.6; // metres
const HINT = 10; // points that a hint costs
const HEARD = 10; // points for understanding an answer without the translation
const START = [{ x: 3.1, z: 0.6 }, { x: 4.0, z: 0.45 }, { x: 5.0, z: 0.6 }, { x: 6.2, z: 0.5 }];

export class Room {
  constructor(code, { sarvam, timing = {}, budget = () => true, reviews = null, log = () => {}, seal = null, save = null, seen = [] }) {
    this.played = seen; // the storylines this detective had on earlier journeys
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
    this.phraseVoices = new Map();
    this.seal = seal;
    this.reviews = reviews;
    this.rev = 0; // goes up with every saved copy
    this.pending = 0; // things being said or translated right now
    if (save) this.restore(save); else this.newCase();
  }

  // ---- a copy of the ride for the browser to keep, in case this server goes away ----

  pack() {
    const [me] = this.players; const { send, raw, out, doing, goneTimer, busy, hinting, online, ...player } = me;
    const { person, ...c } = this.case;
    return this.seal({
      code: this.code, rev: ++this.rev, played: this.played, touched: this.touched, phase: this.phase, round: this.round, lineId: this.lineId, startedAt: this.startedAt, endsAt: this.endsAt, station: this.station,
      case: { ...c, suspects: c.suspects.map(({ busyWith, ...s }) => s) }, has: [...this.has], foundBy: [...this.foundBy], claims: [...this.claims], hinted: [...this.hinted], guessed: [...this.guessed], asked: [...this.asked], talks: [...this.talks],
      votes: [...this.votes], ready: [...this.ready], result: this.result, players: [player],
      said: [...this.said].filter(([k]) => k.startsWith(`${me.lang}|`)),
      speech: [...this.speech.values()].filter((r) => r.native && r.from).slice(-14).map(({ id, from, lang, voice, native, meaning, quiz: q, heardBy }) => ({ id, from, lang, voice, native, meaning, quiz: q, heardBy: [...heardBy] })),
    });
  }

  // Sends the copy a moment after the last change. Only for a detective who rides alone.
  keep() {
    if (!this.seal || this.keeping) return;
    this.keeping = setTimeout(() => { this.keeping = null; const [me] = this.players; if (!this.closed && this.players.length === 1 && me.online) me.raw({ type: 'save', save: this.pack(), done: me.done }); }, 250);
  }

  restore(save) {
    for (const k of ['rev', 'played', 'touched', 'phase', 'round', 'lineId', 'startedAt', 'endsAt', 'station', 'result', 'players']) this[k] = save[k];
    const c = this.case = save.case; c.person = (id) => c.suspects.find((s) => s.id === id);
    this.cards = clueCards(c);
    for (const k of ['has', 'asked', 'ready', 'hinted', 'guessed']) this[k] = new Set(save[k]);
    for (const k of ['foundBy', 'claims', 'talks', 'votes', 'said']) this[k] = new Map(save[k]);
    for (const k of this.said.keys()) this.translations.set(k, Promise.resolve());
    this.speech = new Map(save.speech.map((r) => [r.id, this.record({ ...r, heardBy: new Set(r.heardBy), ready: Promise.resolve() })]));
    this.story = this.phase === 'lobby' && !c.written ? this.writeStory(c) : Promise.resolve();
    const next = { intro: () => this.dark(), dark: () => this.brief(), brief: () => this.hunt(), hunt: () => this.accuseNow(), accuse: () => this.reveal() }[this.phase];
    if (!this.timing[this.phase]) this.endsAt = null; // the player decides when to go on
    if (next && this.endsAt) this.phaseTimer = setTimeout(next, Math.max(0, this.endsAt - Date.now()));
    if (this.phase === 'hunt') this.reminders();
  }

  // Nothing is on its way to the detective, so this is a good moment to change the connection.
  get calm() { return this.players.length === 1 && !['intro', 'dark'].includes(this.phase) && !this.starting && !this.pending && !this.players[0].busy; }
  async while(job) { this.pending++; try { return await job; } finally { this.pending--; } }

  // Something said aloud. Everybody hears it in `lang`; the rest is made when somebody asks for it.
  record({ id, from, ...rec }) {
    const hi = String(id).startsWith('hello-'); const c = this.case;
    return { id, from, heardBy: new Set(), kept: new Map(), open: () => !this.closed && (!hi || this.case === c), wrap: (part) => (hi ? { type: 'hello', id: from, ...part } : { type: 'audio' in part ? 'audio' : 'line', id, from, lang: rec.lang, ...part }), ...rec };
  }

  // A new solution at once, and Sarvam's story on top of it a second or two later.
  newCase() {
    this.case = plot(this.played); this.played = [...this.played, this.case.story].slice(-4);
    this.cards = clueCards(this.case);
    this.station = pick(STATIONS);
    this.has = new Set(); this.foundBy = new Map();
    this.claims = new Map(); this.hinted = new Set(); this.guessed = new Set(); this.asked = new Set(); this.talks = new Map();
    this.votes = new Map(); this.ready = new Set(); this.result = null;
    this.speech = new Map(); // what was said aloud, so that it can still be translated afterwards
    this.story = this.writeStory(this.case);
  }

  async writeStory(c) {
    for (let i = 0; i < 4 && this.budget(); i++) {
      const { system, user } = storyRequest(c);
      const raw = await this.sarvam.chat(system, user, { temperature: 0.9, max_tokens: 1600, timeout: 12000 }).catch((err) => { this.log('story failed', err.message); return ''; });
      if (!raw) break;
      // Once a ride has left, its story must not change.
      if (this.case !== c || this.phase !== 'lobby') return;
      if (applyStory(c, raw)) { this.cards = clueCards(c); this.log('new story', c.title); this.keep(); return; }
    }
    this.log('using a printed story', c.title);
  }

  // ---- detectives ----

  add({ name, lang, voice, live = false }, send) {
    if (this.players.length >= MAX_PLAYERS) return { error: 'This train already has four detectives.' };
    const looks = DETECTIVES[voice];
    const taken = this.players.filter((p) => p.voice === voice).map((p) => p.model);
    const player = {
      id: randomBytes(4).toString('hex'), token: randomBytes(16).toString('hex'),
      name, lang, voice, live, model: looks.find((m) => !taken.includes(m)) ?? looks[0],
      online: true, score: 0, solved: 0, at: { ...START[this.players.length], r: -Math.PI / 2 },
    };
    this.connect(player, send);
    this.players.push(player);
    this.touched = Date.now();
    this.sync();
    if (this.phase !== 'lobby') this.showAll([player]);
    if (this.phase === 'intro') this.introduce([player]);
    return { player };
  }

  // A connection can die without telling anybody. So everything important is numbered and kept for a while, and sent again
  // on the next connection if the browser says it has not `seen` it. The browser does the same with what the player does.
  connect(player, raw) {
    player.raw = raw; player.out ??= []; player.seq ??= 0; player.done ??= []; player.doing ??= new Set();
    player.send = (message) => {
      if (!['state', 'pos'].includes(message.type)) { message = { ...message, s: ++player.seq }; player.out.push(message); if (player.out.length > 40) player.out.shift(); }
      player.raw(message);
    };
  }
  seen(player, s) { if (Number.isInteger(s)) player.out = player.out.filter((m) => m.s > s); }

  resume(token, send, seen) {
    const player = this.players.find((p) => p.token === token);
    if (!player) return null;
    clearTimeout(player.goneTimer);
    this.connect(player, send);
    player.online = true;
    if (Number.isInteger(seen)) { this.seen(player, seen); player.seq = Math.max(player.seq, seen); for (const m of player.out) send(m); } else player.out = [];
    this.sync();
    if (this.phase === 'intro') this.introduce([player]);
    return player;
  }

  disconnect(player, send) {
    // A newer connection may already have replaced this one.
    if (player.raw !== send || this.closed) return;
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
        return { id: s.id, name: s.name, model: s.model, gender: s.gender, seat: s.seat, bay: s.bay, lang: s.lang, speaks: LANGUAGES[s.lang].native, langName: LANGUAGES[s.lang].name, ...(playing ? { role: tr(s.role), home: tr(s.home), tie: tr(s.tie), motive: this.asked.has(`${s.id}|victim`) ? tr(s.motive) : null, stories: storiesOf(c, s, has).map((x) => ({ ...x, title: tr(x.title) })), claim: tr(b.claim), alibi: b.alibi, weapon: b.weapon, trace: b.trace, questions: questionsFor(c, s, has, this.asked).map((q) => ({ ...q, text: tr(q.text) })) } : {}) };
      }),
      tte: TTE,
      victim: { name: c.victim.name, model: c.victim.model, ...(playing ? { who: tr(c.victim.who), nature: tr(c.victim.nature) } : {}) },
      title: playing ? tr(c.title) : null,
      // How to dress the coach. What the murderer left behind is only sent once the body can be seen.
      scene: { story: c.story, proof: c.proof, paper: c.paper, mark: searching || this.phase === 'reveal' ? c.trace.look ?? null : null },
      secret: { model: c.secret.model, spot: c.lie.spot }, weapon: c.weapon.model, shelf: c.shelf,
      clues: [...has].map((id) => ({ id, title: tr(this.cards[id].title), text: tr(this.cards[id].text), means: tr(this.cards[id].means), about: this.cards[id].about, icon: this.cards[id].icon, by: this.foundBy.get(id) ?? null })),
      total: Object.keys(this.cards).length,
      leads: searching ? this.steps().map((l) => ({ ...l, text: tr(l.text), why: tr(l.why) })) : [], secretOpen: secretOpen(has, this.claims.size),
      myVote: this.votes.get(me.id) ?? null, ready: this.ready.has(me.id), reviews: Boolean(this.reviews), reviewed: me.reviewed === this.round,
      result: this.phase === 'reveal' ? { ...this.result, who: tr(this.result.who), why: tr(this.result.why), proofs: this.result.proofs.map(tr) } : null,
    };
  }

  steps() { return leads(this.case, this.has, this.claims.size).map((l) => covered(l, this.hinted)); }
  sync() { for (const p of this.online) p.send(this.view(p)); this.keep(); }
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
    return [c.title, c.victim.who, c.victim.nature, ...c.suspects.flatMap((s) => [s.role, s.home, s.tie, this.asked.has(`${s.id}|victim`) && s.motive]), ...this.claims.values(),
      ...[...this.has].flatMap((id) => [this.cards[id].title, this.cards[id].text, this.cards[id].means]),
      ...leads(c, this.has, this.claims.size).flatMap((l) => [l.ask, l.text, l.why]), // the hint too, so that it is there at once
      ...c.suspects.flatMap((s) => questionsFor(c, s, this.has, this.asked).map((q) => q.text)),
      ...(this.result ? [this.result.who, this.result.why, ...this.result.proofs] : [])];
  }

  showAll(players) { return this.while(this.show(players)).finally(() => this.keep()); }
  async show(players = this.online) {
    const texts = this.texts();
    await Promise.all([...new Set(players.map((p) => p.lang))].map(async (lang) => {
      if (lang === 'en-IN') return;
      await this.prepare(texts, lang);
      if (!this.closed) for (const p of this.online) if (p.lang === lang) p.send(this.view(p));
    }));
  }

  // The ticket examiner speaks to each detective in their own language.
  tte(text, players) { return this.while(this.announce(text, players)); }
  async announce(text, players = this.online) {
    const id = ++this.lineId;
    await Promise.all([...new Set(players.map((p) => p.lang))].map(async (lang) => {
      const to = (message) => { for (const p of players) if (p.lang === lang && p.online) p.send(message); };
      const said = await this.translateCached(text, lang);
      to({ type: 'line', id, from: 'tte', text: said });
      const audio = await this.sarvam.speak(said, lang, LANGUAGES[lang].tte, { pace: 1.05 }).catch((err) => { this.log('TTE voice failed', err.message); return null; });
      to({ type: 'audio', id, from: 'tte', audio });
    }));
  }

  // Before anything happens, every passenger says hello in the language of their home state.
  introduce(players) {
    for (const s of this.case.suspects) {
      const id = `hello-${s.id}`;
      if (!this.speech.has(id)) {
        const rec = this.record({ id, from: s.id, lang: s.lang, voice: s.gender, meaning: hello(s) });
        rec.ready = greet(this.sarvam, s, hello(s), s.lang).then((text) => { rec.native = text; });
        this.speech.set(id, rec);
      }
      const rec = this.speech.get(id);
      rec.ready.then(() => this.deliver(rec, players)).catch((err) => this.log('hello failed', err.message));
    }
  }

  // ---- things said aloud, and the detective's phone that can translate them ----
  // Every line is heard once, in one voice. Without Live translation that is the speaker's own language. With it, the
  // speaker is dubbed into the detective's language, and the original words stay on the screen.

  once(rec, key, make) {
    if (!rec.kept.has(key)) { const job = make(); rec.kept.set(key, job); job.catch(() => rec.kept.delete(key)); }
    return rec.kept.get(key);
  }
  translated(rec, lang) { return this.once(rec, lang, () => this.sarvam.translate(rec.native, rec.lang, lang, rec.voice, rec.meaning)); }
  spoken(rec, lang, text) {
    return this.once(rec, `${lang}|voice`, () => this.sarvam.speak(text, lang, LANGUAGES[lang][rec.voice])).catch((err) => { this.log('voice failed', err.message); return null; });
  }

  async deliver(rec, players, { timed = (_, job) => job } = {}) {
    const say = (part, to = players) => { if (rec.open()) for (const p of to) if (p.online) p.send(rec.wrap(part)); };
    const foreign = players.filter((p) => p.lang !== rec.lang);
    for (const p of players) rec.heardBy.add(p.id);
    say({ text: rec.native }, players.filter((p) => p.lang === rec.lang)); say({ native: rec.native }, foreign);
    const dubbed = foreign.filter((p) => p.live); const plain = players.filter((p) => !dubbed.includes(p));
    await Promise.all([plain.length && this.original(rec, plain, timed), ...dubbed.map((p) => this.interpret(rec, p, { timed }))]);
  }
  async original(rec, players, timed = (_, job) => job) {
    const audio = rec.recording ?? await timed('voice', this.spoken(rec, rec.lang, rec.native));
    if (rec.open()) for (const p of players) if (p.online) p.send(rec.wrap({ part: 'native', audio }));
  }

  interpret(rec, player, options) { return this.while(this.explained(rec, player, options)); }
  async explained(rec, player, { voice = true, timed = (_, job) => job } = {}) {
    const say = (part) => { if (rec.open() && player.online) player.send(rec.wrap(part)); };
    rec.quiz = null;
    try {
      const text = await timed('translate', this.translated(rec, player.lang));
      if (rec.byPlayer && PHONE_LIKE.test(text)) throw new Error('looks like a phone number');
      say({ native: rec.native, text });
      if (!voice) return;
      const audio = await timed('phone', this.spoken(rec, player.lang, text));
      say({ part: 'phone', audio });
    } catch (err) {
      this.log('not translated', err.message);
      say({ native: rec.native, text: rec.native, untranslated: true });
      if (voice) await this.original(rec, [player], timed);
    }
  }

  // The Live translation switch. `ids` are the lines on the screen that are not translated yet, the newest one last.
  // When it is switched off, they are the lines that have only been heard as a translation.
  setLive(player, on, ids) {
    player.live = on; this.keep();
    const wanted = ids.slice(-8).map((id) => this.speech.get(id)).filter((rec) => rec?.native && rec.lang !== player.lang && rec.heardBy.has(player.id));
    if (!on) { for (const rec of wanted) this.while(this.original(rec, [player])).catch((err) => this.log('voice failed', err.message)); return; }
    for (const rec of wanted) this.interpret(rec, player, { voice: rec === wanted.at(-1) || String(rec.id).startsWith('hello') });
  }

  remember(rec) {
    this.speech.set(rec.id, rec);
    if (this.speech.size > 90) this.speech.delete([...this.speech.keys()].find((id) => typeof id === 'number'));
    return rec;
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
      let spoken = question ? languageOf(question, player.lang) : player.lang; // the detective may speak any language too
      if (audio) ({ text: question, lang: spoken } = await timed('hear', this.sarvam.transcribe(audio, mime, player.lang)));
      if (!question) this.log('no words heard', 'question'); if (!question) return { error: 'I could not hear any words. Speak a little louder and try again.' };
      const id = ++this.lineId;
      const shown = tapped ? await this.translateCached(question, player.lang) : question;
      player.send({ type: 'line', id, from: player.id, to: s.id, own: true, text: shown });
      this.toAll({ type: 'thinking', id: s.id, on: true });
      // With Live translation on, the phone shows the passenger the question in their own language. It is not read aloud.
      if (player.live && s.lang !== (tapped ? player.lang : spoken)) this.while((async () => {
        const native = tapped ? await this.translateCached(question, s.lang) : await this.sarvam.translate(question, spoken, s.lang, player.voice);
        player.send({ type: 'line', id, from: player.id, to: s.id, own: true, text: shown, native, lang: s.lang });
      })()).catch((err) => this.log('question not translated', err.message));

      const key = `${player.id}|${s.id}`;
      const recent = this.talks.get(key) ?? [];
      const about = tapped ? topic : await timed('understand', findTopic(this.sarvam, c, s, this.has, question, recent.slice(-2)));
      const said = answer(c, s, about, this.has);
      let reply;
      // An old story is told without the question: the model would repeat it, or answer it a second time.
      if (said) reply = await timed('answer', perform(this.sarvam, s, said.say, tapped && !/^(know|about)/.test(topic) ? question : '', s.lang, player.voice));
      else {
        reply = await timed('answer', chat(this.sarvam, c, s, question, s.lang, recent.slice(-3), player.voice));
        // Small talk is the only thing the model writes freely, so it is checked before it is spoken.
        if (await this.sarvam.unsafe(reply, { ai: true }).catch(() => 'unknown')) reply = await perform(this.sarvam, s, 'I do not want to talk about that. Ask me about tonight.', '', s.lang, player.voice);
      }
      if (this.closed || this.phase !== 'hunt' || this.case !== c) return { ok: true };
      recent.push({ q: question, a: reply, topic: about }); this.talks.set(key, recent.slice(-4));
      this.asked.add(`${s.id}|${about}`);
      const listen = !player.live && s.lang !== player.lang && said ? quiz(c, s, about, this.has) : null; const heard = listen && `${s.id}|${listen.options[listen.right]}`;
      await this.sayAs(s, reply, player, { timed, meaning: said?.say, quiz: listen && !this.guessed.has(heard) ? { ...listen, key: heard } : null });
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
  async sayAs(s, reply, player, { meaning, quiz: q, ...options }) {
    const id = ++this.lineId;
    const near = this.online.filter((p) => p === player || Math.hypot(p.at.x - player.at.x, p.at.z - player.at.z) < EARSHOT);
    const rec = this.remember(this.record({ id, from: s.id, lang: s.lang, voice: s.gender, native: reply, meaning, quiz: q }));
    const told = this.deliver(rec, near, options); // the line itself goes out first, then the bonus question about it
    if (q) this.while(this.offer(rec, player)).catch((err) => this.log('no listening bonus', err.message));
    await told;
  }

  // The listening bonus: once for each answer, and only while the detective has not seen the translation.
  async offer(rec, player) {
    await this.prepare(rec.quiz.options, player.lang);
    if (rec.open() && rec.quiz) player.send({ type: 'quiz', id: rec.id, options: rec.quiz.options.map((x) => this.said.get(`${player.lang}|${x}`) ?? x), points: HEARD });
  }
  guess(player, id, choice) {
    const rec = this.speech.get(id); const q = rec?.quiz; if (!q || !rec.heardBy.has(player.id) || ![0, 1, 2].includes(choice)) return;
    rec.quiz = null; const again = this.guessed.has(q.key); this.guessed.add(q.key);
    if (choice === q.right && !again) player.score += HEARD;
    player.send({ type: 'guessed', id, choice, right: q.right }); this.sync();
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

  // Sharma ji says what to do next. With an `id`, the detective has asked for the hint behind that step, which costs points once.
  hint(player, id) {
    if (this.phase !== 'hunt' || player.hinting) return;
    if (id && this.steps().some((l) => l.id === id && !l.open)) { this.hinted.add(id); player.score = Math.max(0, player.score - HINT); this.sync(); }
    const steps = this.steps(); const next = steps.find((l) => l.id === id) ?? steps[0];
    player.hinting = true;
    this.tte(`${next.text} ${next.why}`.trim(), [player]).finally(() => { player.hinting = false; });
  }

  // ---- learning to greet the passengers, after the case ----

  // `key` is "ta-IN:2": the third phrase in Tamil.
  phrase(key) {
    const [lang, i] = String(key).split(':'); const say = Object.hasOwn(PHRASES, lang) ? PHRASES[lang][Number(i)]?.[0] : null;
    return say ? { lang, say, voice: this.case.suspects.find((s) => s.lang === lang)?.gender ?? 'female' } : null;
  }
  // What one passenger said to this detective tonight, with the meaning: the hello, and the last two answers.
  async heardFrom(player, from) {
    const all = [...this.speech.values()].filter((r) => r.from === from && r.native && r.lang !== player.lang && r.heardBy.has(player.id));
    const lines = [...new Set([...all.filter((r) => String(r.id).startsWith('hello-')), ...all.slice(-2)])];
    const texts = await Promise.all(lines.map((r) => this.translated(r, player.lang).catch(() => '')));
    player.send({ type: 'heard', from, lines: lines.map((r, i) => ({ id: r.id, native: r.native, text: texts[i] })) });
  }
  async sayPhrase(player, key) {
    if (key.startsWith('heard:')) {
      const id = key.slice(6); const rec = this.speech.get(id) ?? this.speech.get(Number(id));
      if (rec?.native && rec.heardBy.has(player.id) && this.budget()) player.send({ type: 'phrase', key, audio: await this.spoken(rec, rec.lang, rec.native) });
      return;
    }
    const p = this.phrase(key); if (!p || !this.budget()) return;
    const id = `${key}|${p.voice}`;
    if (!this.phraseVoices.has(id)) this.phraseVoices.set(id, this.sarvam.speak(p.say, p.lang, LANGUAGES[p.lang][p.voice], { pace: 0.85 }).catch((err) => { this.phraseVoices.delete(id); this.log('phrase failed', err.message); return null; }));
    player.send({ type: 'phrase', key, audio: await this.phraseVoices.get(id) });
  }
  // The detective says it, Saaras writes down what it heard in that language, and the two are compared.
  async practise(player, key, { audio, mime }) {
    const p = this.phrase(key); if (!p) return { error: 'You cannot ask that yet.' };
    if (!this.budget()) return { error: 'The train has reached its message limit for today.' };
    try {
      const { text } = await this.sarvam.transcribe(audio, mime, p.lang, true);
      if (!text) return { error: 'I could not hear any words. Speak a little louder and try again.' };
      player.send({ type: 'said', key, text, good: likeness(text, p.say) >= 0.6 });
      return { ok: true };
    } catch (err) { this.log('practice failed', err.message); return { error: this.explain(err) }; }
  }

  // ---- what the player thinks of the game ----

  async review(player, { stars, text, phone }) {
    if (!this.reviews || this.phase !== 'reveal' || player.reviewed === this.round || !(Number.isInteger(stars) && stars >= 1 && stars <= 5)) return;
    const round = this.round; const words = String(text ?? '').trim().slice(0, 1000); const lang = words ? languageOf(words, player.lang) : player.lang; const c = this.case; const solved = Boolean(this.result?.caught);
    player.reviewed = round; // a second tap while this one is on its way does nothing
    try {
      const english = words && lang !== 'en-IN' && this.budget() ? await this.sarvam.translate(words, lang, 'en-IN', player.voice).catch((err) => { this.log('review not translated', err.message); return ''; }) : words;
      await this.reviews.save({ name: player.name, stars, words, english, language: LANGUAGES[lang].name, solved, score: player.score, story: c.title, device: phone === true ? 'Phone' : 'Laptop' });
    } catch (err) {
      this.log('review not saved', err.message); if (player.reviewed === round) player.reviewed = null;
      player.send({ type: 'problem', text: REVIEW_LOST.error });
    }
    if (!this.closed) player.send(this.view(player));
  }
  // A review can be spoken. Saaras writes it down, and the player can still change it before it is sent.
  async dictate(player, { audio, mime }) {
    if (!this.reviews || this.phase !== 'reveal') return { error: 'You cannot ask that yet.' };
    if (!this.budget()) return { error: 'The train has reached its message limit for today.' };
    try {
      const { text } = await this.sarvam.transcribe(audio, mime, player.lang);
      if (!text) this.log('no words heard', 'review'); if (!text) return { error: 'I could not hear any words. Speak a little louder and try again.' };
      player.send({ type: 'dictated', text });
      return { ok: true };
    } catch (err) { this.log('dictation failed', err.message); return { error: this.explain(err) }; }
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
      const { text: heard, lang } = audio ? await timed('hear', this.sarvam.transcribe(audio, mime, player.lang)) : { text, lang: languageOf(text, player.lang) };
      if (!heard) return { error: 'I could not hear any words. Speak a little louder and try again.' };
      if (PHONE_LIKE.test(heard)) return { error: BLOCKED.contact };

      // The others hear the real recording, or with Live translation on, a voice in their own language.
      const id = ++this.lineId;
      const rec = this.record({ id, from: player.id, lang, voice: player.voice, native: heard, recording: audio ? Buffer.from(audio).toString('base64') : null, byPlayer: true });
      const others = () => this.online.filter((p) => p !== player);
      const langs = [...new Set(others().filter((p) => p.live && p.lang !== lang).map((p) => p.lang))];
      const jobs = Promise.allSettled(langs.map((to) => timed('translate', this.translated(rec, to))));
      // Nothing reaches the others until the safety check has passed.
      const risk = await timed('check', this.sarvam.unsafe(heard));
      if (risk) return { error: BLOCKED[risk] };
      if ((await jobs).some((r) => PHONE_LIKE.test(r.value ?? ''))) return { error: BLOCKED.contact };
      if (this.closed) return { error: 'This ride has ended.' };
      this.lines.set(id, { playerId: player.id });
      if (this.lines.size > 200) this.lines.delete(this.lines.keys().next().value);
      player.send({ type: 'line', id, from: player.id, text: heard, own: true });
      await this.deliver(this.remember(rec), others(), { timed });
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
    for (const lang of new Set(this.online.map((p) => p.lang))) this.translateCached(LINES.welcome(this.case, this.station), lang);
  }

  dark() {
    if (this.phase !== 'intro') return;
    this.ready.clear();
    this.setPhase('dark', this.timing.dark, () => this.brief());
  }

  brief() {
    this.setPhase('brief', this.timing.brief, () => this.hunt());
    this.tte(LINES.welcome(this.case, this.station));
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
    this.reminders();
  }

  reminders() {
    clearTimeout(this.halfTimer); clearTimeout(this.lastTimer);
    const at = (ms, text) => { const wait = this.startedAt + ms - Date.now(); return wait > 0 ? setTimeout(() => this.phase === 'hunt' && this.tte(text), wait) : null; };
    this.halfTimer = at(this.timing.hunt / 2, LINES.half);
    if (this.timing.hunt > 120_000) this.lastTimer = at(this.timing.hunt - 60_000, LINES.last(this.station));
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
    this.result = { killer: c.killer, caught, ...solution(c, this.has) };
    this.setPhase('reveal');
    this.showAll();
    this.tte(LINES[caught ? 'caught' : 'escaped'](c));
  }

  close() {
    this.closed = true;
    for (const t of [this.phaseTimer, this.halfTimer, this.lastTimer, this.keeping]) clearTimeout(t);
    for (const p of this.players) clearTimeout(p.goneTimer);
  }
}
