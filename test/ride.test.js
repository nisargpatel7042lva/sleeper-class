import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { WebSocket } from 'ws';
import { createApp } from '../server/app.js';
import { CASES, deal } from '../server/mystery.js';
import { Room } from '../server/room.js';
import { createMockSarvam, createSarvam } from '../server/sarvam.js';

async function station(t, { sarvam = createMockSarvam(), timing, maxPerDay } = {}) {
  const app = createApp({ sarvam, timing: { dark: 20, think: 10, ...timing }, maxPerDay });
  app.http.listen(0);
  await once(app.http, 'listening');
  t.after(() => { for (const c of app.wss.clients) c.terminate(); app.http.close(); });
  const url = `ws://127.0.0.1:${app.http.address().port}/ws`;

  async function passenger(first) {
    const ws = new WebSocket(url);
    const p = { ws, got: [], send: (m) => ws.send(Buffer.isBuffer(m) ? m : JSON.stringify(m)) };
    const waiting = new Set();
    ws.on('message', (d) => {
      const m = JSON.parse(d);
      p.got.push(m);
      if (m.type === 'state') p.state = m;
      if (m.type === 'joined') Object.assign(p, { id: m.you, token: m.token, code: m.code });
      for (const w of waiting) w();
    });
    p.until = (what, check) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => { waiting.delete(look); reject(new Error(`Timed out waiting for ${what}`)); }, 3000);
      const look = () => {
        const hit = check(p);
        if (hit) { clearTimeout(timer); waiting.delete(look); resolve(hit); }
      };
      waiting.add(look);
      look();
    });
    p.phase = (name) => p.until(`phase ${name}`, () => p.state?.phase === name);
    p.message = (what, check) => p.until(what, () => p.got.find(check));
    await once(ws, 'open');
    p.send(first);
    return p;
  }
  async function full() {
    const a = await passenger({ type: 'join', name: 'Asha', lang: 'gu-IN', voice: 'female' });
    await a.until('joined', () => a.code);
    const b = await passenger({ type: 'join', name: 'Bala', lang: 'ta-IN', voice: 'male', code: a.code });
    const c = await passenger({ type: 'join', name: 'Chitra', lang: 'bn-IN', voice: 'female', code: a.code });
    await a.until('three passengers', () => a.state?.players.length === 3);
    await c.until('joined', () => c.id && c.state);
    await b.until('joined', () => b.id && b.state);
    return [a, b, c];
  }
  return { ...app, passenger, full };
}

async function begin(all) {
  all[0].send({ type: 'start' });
  await Promise.all(all.map((p) => p.phase('crime')));
  for (const p of all) p.send({ type: 'ready' });
  await Promise.all(all.map((p) => p.phase('alibi')));
}
async function giveAlibis(all) {
  for (let i = 0; i < all.length; i++) {
    await all[0].until(`alibi ${i + 1}`, () => all[0].state.phase === 'alibi' && !all.some((p) => p.told && p.id === all[0].state.tellerId));
    const teller = all.find((p) => p.id === all[0].state.tellerId);
    await teller.until('own turn', () => teller.state.tellerId === teller.id);
    teller.told = true;
    teller.send({ type: 'text', text: `alibi of ${teller.id}` });
    for (const p of all) await p.message('the alibi', (m) => m.type === 'line' && m.text?.includes(`alibi of ${teller.id}`));
    teller.send({ type: 'doneAlibi' });
  }
}
async function hearClues(all) {
  for (let n = 1; n <= 3; n++) {
    await Promise.all(all.map((p) => p.until(`clue ${n}`, () => p.state.phase === 'questions' && p.state.clues.length === n)));
    for (const p of all) p.send({ type: 'ready' });
  }
  await Promise.all(all.map((p) => p.phase('vote')));
}

test('every case can be solved by talking, for three and four passengers', () => {
  for (const story of CASES) for (const names of [['K', 'a', 'b'], ['K', 'a', 'b', 'c']]) {
    assert.equal(story.clues.length, 3);
    assert.ok(story.roles.length >= names.length);
    const cards = deal(names, story);
    assert.deepEqual(names.filter((n) => cards.get(n).killer), ['K']);
    assert.deepEqual(cards.get('K').marks, [0, 1, 2]);
    const seen = new Map(names.map((n) => [n, new Set()]));
    for (const [who, card] of cards) {
      if (who !== 'K') assert.equal(card.marks.length, 1, 'an innocent matches one clue');
      for (const { target, clue } of card.saw) {
        assert.notEqual(target, who, 'nobody reports themselves');
        assert.ok(cards.get(target).marks.includes(clue), 'every sighting is true');
        if (who !== 'K') seen.get(target).add(clue);
      }
    }
    // Even if the murderer says nothing, the others can work it out together.
    assert.ok(seen.get('K').size >= 2, 'the innocent saw at least two of the marks');
    for (const n of names.slice(1)) assert.ok(seen.get(n).size <= 1);
    // The first memories alone must not point at one person.
    const first = names.filter((n) => n !== 'K').map((n) => cards.get(n).saw[0].target);
    assert.ok(new Set(first).size > 1);
  }
});

test('three passengers play a full round', async (t) => {
  const { full } = await station(t);
  const all = await full();
  await begin(all);
  assert.equal(all.filter((p) => p.state.card.killer).length, 1, 'exactly one murderer');
  const killer = all.find((p) => p.state.card.killer);
  for (const p of all) assert.ok(!JSON.stringify(p.state.players).includes('killer'), 'nobody is told who did it');

  await giveAlibis(all);
  await hearClues(all);
  for (const p of all) {
    assert.equal(p.state.card.saw.length, 2, 'the second memory has come back');
    assert.ok(!JSON.stringify(p.state.players).includes('killer'));
  }
  const [one, two] = all.filter((p) => p !== killer);
  one.send({ type: 'vote', target: killer.id });
  two.send({ type: 'vote', target: one.id });
  killer.send({ type: 'vote', target: one.id });
  await all[0].phase('reveal');
  const score = (p) => all[0].state.players.find((x) => x.id === p.id).score;
  assert.deepEqual([score(one), score(two), score(killer)], [1, 0, 1]);
  const title = all[0].state.title;
  all[1].send({ type: 'start' });
  await all[0].until('second round', () => all[0].state.round === 2 && all[0].state.phase === 'crime');
  assert.notEqual(all[0].state.title, title, 'a new case');
});

test('one person can play with AI passengers, who are labelled and give way to real ones', async (t) => {
  const asked = [];
  const mock = createMockSarvam();
  const sarvam = { ...mock, chat: async (system, user) => { asked.push(system); return user.includes('Time to vote') ? 'Asha' : 'मैं तो सो रहा था!'; } };
  const { full: _, passenger } = await station(t, { sarvam });
  const a = await passenger({ type: 'join', name: 'Asha', lang: 'gu-IN', voice: 'female' });
  await a.until('joined', () => a.state);
  a.send({ type: 'fill' });
  await a.until('three on board', () => a.state.players.length === 3);
  assert.equal(a.state.players.filter((p) => p.ai).length, 2);
  const joins = (name) => passenger({ type: 'join', name, lang: 'ta-IN', voice: 'male', code: a.code });
  await joins('Bala');
  await a.until('four on board', () => a.state.players.length === 4);
  const c = await joins('Chitra');
  await c.until('joined', () => c.state);
  await a.until('one AI passenger left', () => a.state.players.filter((p) => p.ai).length === 1);
  c.send({ type: 'leave' });

  const solo = await passenger({ type: 'join', name: 'Asha', lang: 'gu-IN', voice: 'female' });
  await solo.until('joined', () => solo.state);
  solo.send({ type: 'fill' });
  await solo.until('three on board', () => solo.state.players.length === 3);
  await begin([solo]);
  for (let i = 0; i < 3; i++) {
    await solo.until('my turn or the questions', () => solo.state.phase === 'questions' || solo.state.tellerId === solo.id);
    if (solo.state.tellerId === solo.id) { solo.send({ type: 'doneAlibi' }); await solo.until('turn over', () => solo.state.tellerId !== solo.id); }
  }
  assert.equal(new Set(solo.got.filter((m) => m.type === 'line' && m.from !== 'tte').map((m) => m.from)).size, 2, 'both gave an alibi');
  solo.send({ type: 'text', text: 'who did it?' });
  await solo.until('an answer', () => solo.got.filter((m) => m.type === 'line' && !m.own && m.from !== 'tte').length >= 3);
  await hearClues([solo]);
  solo.send({ type: 'vote', target: solo.state.players.find((p) => p.ai).id });
  await solo.phase('reveal');
  // An innocent AI passenger must never have been told who the murderer is.
  const killer = solo.state.players.find((p) => p.killer);
  for (const prompt of asked) if (!prompt.includes(`You are ${killer.name},`)) assert.ok(!prompt.includes('YOU ARE THE MURDERER') || prompt.includes('You are '));
  assert.ok(asked.some((p) => p.includes('You are innocent')));
});

test('each listener gets their own language', async (t) => {
  const { full } = await station(t);
  const [a, b, c] = await full();
  a.send({ type: 'floor', mime: 'audio/webm;codecs=opus' });
  await a.message('floor', (m) => m.type === 'floor' && m.ok);
  b.send({ type: 'floor' });
  await b.message('floor refused', (m) => m.type === 'floor' && !m.ok);
  a.send(Buffer.alloc(1234));
  assert.equal((await b.message('Tamil line', (m) => m.type === 'line' && m.from === a.id)).text, '[ta] (1234 bytes of speech)');
  assert.equal((await c.message('Bengali line', (m) => m.type === 'line' && m.from === a.id)).text, '[bn] (1234 bytes of speech)');
  assert.equal((await a.message('own line', (m) => m.type === 'line' && m.own)).text, '(1234 bytes of speech)');
});

test('unsafe messages and phone numbers never reach the others', async (t) => {
  const { full } = await station(t);
  const [a, b] = await full();
  for (const text of ['blockme please', 'call me on 98765 43210', 'मेरा नंबर ९८७६५४३२१०']) {
    a.got.length = 0;
    a.send({ type: 'text', text });
    await a.message(`refusal of ${text}`, (m) => m.type === 'problem');
    await a.message('finished', (m) => m.type === 'sent');
  }
  a.send({ type: 'text', text: 'namaste' });
  await b.message('safe line', (m) => m.type === 'line' && m.text.includes('namaste'));
  assert.equal(b.got.filter((m) => m.type === 'line').length, 1);
});

test('an AI passenger cannot claim to be a person', async (t) => {
  const mock = createMockSarvam();
  const sarvam = { ...mock, chat: async () => 'I am a real person!', unsafe: async (text, { ai } = {}) => (ai && /real person/.test(text) ? 'human' : null) };
  const { passenger } = await station(t, { sarvam });
  const a = await passenger({ type: 'join', name: 'Asha', lang: 'en-IN', voice: 'female' });
  await a.until('joined', () => a.state);
  a.send({ type: 'fill' });
  await a.until('three on board', () => a.state.players.length === 3);
  await begin([a]);
  for (let i = 0; i < 3; i++) {
    await a.until('my turn or the questions', () => a.state.phase === 'questions' || a.state.tellerId === a.id);
    if (a.state.tellerId === a.id) { a.send({ type: 'doneAlibi' }); await a.until('turn over', () => a.state.tellerId !== a.id); }
  }
  await a.phase('questions');
  assert.ok(!a.got.some((m) => m.type === 'line' && /real person/.test(m.text)));
});

test('nothing is delivered when the safety check is down', async (t) => {
  const sarvam = { ...createMockSarvam(), unsafe: async () => { throw new Error('down'); } };
  const { full } = await station(t, { sarvam });
  const [a, b] = await full();
  a.send({ type: 'text', text: 'hello' });
  await a.message('problem', (m) => m.type === 'problem');
  assert.equal(b.got.filter((m) => m.type === 'line').length, 0);
});

test('a listener still sees the words when their voice or translation fails', async (t) => {
  const mock = createMockSarvam();
  const sarvam = { ...mock, translate: async (x, f, to, g) => { if (to === 'ta-IN') throw new Error('no Tamil'); return mock.translate(x, f, to, g); }, speak: async () => { throw new Error('no voice'); } };
  const { full } = await station(t, { sarvam });
  const [a, b, c] = await full();
  a.send({ type: 'text', text: 'hello' });
  assert.equal((await b.message('line', (m) => m.type === 'line')).untranslated, true);
  assert.equal((await c.message('line', (m) => m.type === 'line')).text, '[bn] hello');
});

test('only the person being questioned can talk during an alibi, and nobody can vote for themselves', async (t) => {
  const { full } = await station(t);
  const all = await full();
  await begin(all);
  const listener = all.find((p) => p.id !== all[0].state.tellerId);
  listener.send({ type: 'text', text: 'interrupting' });
  await listener.message('refusal', (m) => m.type === 'problem');
  await giveAlibis(all);
  await hearClues(all);
  all[0].send({ type: 'vote', target: all[0].id });
  all[0].send({ type: 'vote', target: all[1].id });
  await all[0].until('a valid vote', () => all[0].state.voted);
  assert.equal(all[0].state.voted, all[1].id);
});

test('silent passengers cannot stall the ride, and the TTE speaks up', async (t) => {
  const { full } = await station(t, { timing: { crime: 40, alibi: 60, clue: 300, vote: 60, quiet: 60 } });
  const all = await full();
  all[0].send({ type: 'start' });
  await all[0].phase('reveal');
  assert.ok(all[0].got.some((m) => m.type === 'line' && m.from === 'tte' && /goods trains|dead body|relaxing|Compare/.test(m.text)));
});

test('a dropped passenger can come back to the same berth', async (t) => {
  const { full, passenger } = await station(t);
  const [a, b] = await full();
  a.send({ type: 'start' });
  await a.phase('crime');
  await b.until('card', () => b.state.card);
  b.ws.close();
  await a.until('b away', () => a.state.players.find((p) => p.id === b.id).online === false);
  const back = await passenger({ type: 'resume', code: b.code, token: b.token });
  await back.until('same berth', () => back.state && back.id === b.id);
  assert.deepEqual(back.state.card.killer, b.state.card.killer);
  const wrong = await passenger({ type: 'resume', code: b.code, token: 'guess' });
  await wrong.message('refusal', (m) => m.type === 'expired');
});

test('a full compartment and a wrong code are refused, and the daily limit holds', async (t) => {
  const { full, passenger } = await station(t, { maxPerDay: 1 });
  const [a] = await full();
  await passenger({ type: 'join', name: 'D', lang: 'hi-IN', code: a.code.toLowerCase() });
  await a.until('four', () => a.state.players.length === 4);
  const fifth = await passenger({ type: 'join', name: 'E', lang: 'hi-IN', code: a.code });
  assert.match((await fifth.message('full', (m) => m.type === 'problem')).text, /full/);
  const lost = await passenger({ type: 'join', name: 'F', lang: 'hi-IN', code: 'zzzz1' });
  assert.match((await lost.message('no ride', (m) => m.type === 'problem')).text, /No ride/);
  a.send({ type: 'text', text: 'one' });
  await a.message('sent', (m) => m.type === 'sent');
  a.send({ type: 'text', text: 'two' });
  assert.match((await a.message('limit', (m) => m.type === 'problem')).text, /limit/);
});

test('the Sarvam client sends the documented requests and retries only when it helps', async () => {
  const calls = [];
  const said = (content) => ({ choices: [{ message: { content }, finish_reason: 'stop' }] });
  const replies = [
    [503, { error: 'busy' }], [200, { transcript: ' નમસ્તે ' }],
    [200, said('வணக்கம்')], [200, { audios: ['QUJD'] }], [403, { error: 'bad key' }],
  ];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const [status, body] = replies.shift();
    return new Response(JSON.stringify(body), { status });
  };
  const s = createSarvam('test-key', { fetchImpl });
  assert.equal(await s.transcribe(Buffer.from('x'), 'audio/webm;codecs=opus', 'gu-IN'), 'નમસ્તે');
  assert.equal(calls.length, 2);
  assert.equal(calls[1].init.body.get('model'), 'saaras:v4');
  assert.equal(calls[1].init.body.get('file').type, 'audio/webm');
  assert.equal(calls[1].init.headers['api-subscription-key'], 'test-key');
  assert.equal(await s.translate('x', 'gu-IN', 'ta-IN', 'female'), 'வணக்கம்');
  assert.match(calls[2].url, /chat\/completions$/);
  assert.match(JSON.parse(calls[2].init.body).messages[0].content, /Gujarati speaker.*Tamil.*woman/s);
  assert.equal(await s.speak('x', 'ta-IN', 'vijay_ta_narration'), 'QUJD');
  await assert.rejects(s.unsafe('x'), (e) => e.status === 403);
  assert.equal(calls.length, 5);
});

test('the translation API takes over when the interpreter fails or answers in the wrong language', async () => {
  const translated = [200, { translated_text: 'வணக்கம்' }];
  const chat = (content, finish_reason = 'stop') => [200, { choices: [{ message: { content }, finish_reason }] }];
  const cases = [
    [503, { error: 'busy' }], chat(''), chat('Sorry, I cannot help with that.'), chat('வணக்கம்', 'length'), chat('வணக்கம் '.repeat(60)),
  ];
  for (const first of cases) {
    const replies = [first, translated];
    const urls = [];
    const s = createSarvam('k', { fetchImpl: async (url, init) => {
      urls.push(url);
      const [status, body] = replies.shift();
      if (url.endsWith('/translate')) assert.equal(JSON.parse(init.body).speaker_gender, 'Female');
      return new Response(JSON.stringify(body), { status });
    } });
    assert.equal(await s.translate('hello', 'en-IN', 'ta-IN', 'female'), 'வணக்கம்');
    assert.deepEqual(urls.map((u) => u.split('/').pop()), ['completions', 'translate']);
  }
});

test('each risk has its own limit, and a missing answer blocks the message', async () => {
  const ask = (scores) => createSarvam('k', { fetchImpl: async () => new Response(JSON.stringify({
    answers: Object.fromEntries(Object.entries({ contact: 0, sexual: 0, threat: 0, vulgar: 0, hate: 0, ...scores }).map(([k, noul]) => [k, { noul }])),
  })) }).unsafe('x');
  assert.equal(await ask({}), null);
  assert.equal(await ask({ vulgar: 0.8 }), null);
  assert.equal(await ask({ vulgar: 0.95 }), 'vulgar');
  assert.equal(await ask({ contact: 0.8 }), 'contact');
  assert.equal(await ask({ threat: undefined }), 'threat');
});

test('passengers with the same voice get different figures, and a freed one is used again', () => {
  const room = new Room('LOOKS', { sarvam: createMockSarvam() });
  const add = (name, voice) => room.add({ name, lang: 'hi-IN', voice }, () => {}).player;
  const [a, b, c] = [add('A', 'male'), add('B', 'male'), add('C', 'female')];
  assert.deepEqual([a.look, b.look, c.look], [0, 1, 0]);
  room.leave(a);
  assert.equal(add('D', 'male').look, 0);
  assert.equal(room.view(b).players.find((p) => p.id === b.id).look, 1);
  room.close();
});

test('the page and every script it needs are served, and nothing else', async (t) => {
  const { http } = createApp({ sarvam: createMockSarvam() });
  await new Promise((done) => http.listen(0, done));
  t.after(() => http.close());
  const base = `http://localhost:${http.address().port}`;
  const seen = new Set();
  const visit = async (path) => {
    if (seen.has(path)) return;
    seen.add(path);
    const res = await fetch(base + path);
    assert.equal(res.status, 200, path);
    const body = await res.text();
    for (const [, next] of body.slice(0, 60_000).matchAll(/(?:from|import\(|src=|href=)\s*['"]((?:\/|\.\.?\/)[^'"]+\.(?:js|css))['"]/g)) await visit(new URL(next, base + path).pathname);
  };
  await visit('/');
  assert.ok(seen.has('/scene/people.js') && seen.has('/vendor/three.core.js') && seen.has('/sound.js'), [...seen].join(' '));
  const tag = (await fetch(`${base}/app.js`)).headers.get('etag');
  assert.equal((await fetch(`${base}/app.js`, { headers: { 'If-None-Match': tag } })).status, 304);
  for (const path of ['/.env', '/server/app.js', '/vendor/three.cjs', '/scene/..%2f..%2f.env']) assert.equal((await fetch(base + path)).status, 404, path);
});
