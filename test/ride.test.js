import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { WebSocket } from 'ws';
import { createApp } from '../server/app.js';
import { serveFile } from '../server/files.js';
import { LANGUAGES } from '../server/languages.js';
import { MEANS, PHRASES, likeness } from '../public/phrases.js';
import { THINGS, answer, applyStory, clueCards, covered, leads, plot, questionsFor, quiz, solution, storiesOf, topicsFor } from '../server/mystery.js';
import { createReviews } from '../server/reviews.js';
import { createMockSarvam, createSarvam, languageOf } from '../server/sarvam.js';
import { createSeal } from '../server/seal.js';
import { ALIBIS, LIES, PAPERS, SPOTS, STORIES } from '../server/stories.js';
import * as scenes from '../public/scene/scenes.js';
import { collect, holes } from '../tools/words.js';

async function station(t, { sarvam = createMockSarvam(), timing, maxPerDay, ...more } = {}) {
  const app = createApp({ sarvam, timing: { intro: 3000, dark: 20, ...timing }, maxPerDay, serve: serveFile, ...more });
  app.http.listen(0);
  await once(app.http, 'listening');
  t.after(() => { for (const c of app.wss.clients) c.terminate(); app.http.close(); });
  const url = `ws://127.0.0.1:${app.http.address().port}/ws`;

  async function detective(first) {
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
      const look = () => { const hit = check(p); if (hit) { clearTimeout(timer); waiting.delete(look); resolve(hit); } };
      waiting.add(look);
      look();
    });
    p.phase = (name) => p.until(`phase ${name}`, () => p.state?.phase === name);
    p.message = (what, check) => p.until(what, () => p.got.find(check));
    await once(ws, 'open');
    p.send(first);
    return p;
  }
  async function crew(...langs) {
    const all = [];
    for (const [i, lang] of langs.entries()) {
      const p = await detective({ type: 'join', name: ['Asha', 'Bala', 'Chitra', 'Dev'][i], lang, voice: i % 2 ? 'male' : 'female', live: true, code: all[0]?.code });
      await p.until('joined', () => p.id && p.state);
      all.push(p);
    }
    await all[0].until('everybody on board', () => all[0].state.players.length === langs.length);
    return all;
  }
  async function investigate(all) {
    all[0].send({ type: 'start' });
    for (const phase of ['intro', 'brief']) { await Promise.all(all.map((p) => p.phase(phase))); for (const p of all) p.send({ type: 'ready', phase }); }
    await Promise.all(all.map((p) => p.phase('hunt')));
  }
  const caseOf = (p) => app.rooms.get(p.code).case;
  return { ...app, detective, crew, investigate, caseOf };
}
async function ask(p, to, topic) {
  const before = p.got.length;
  p.send({ type: 'ask', to, topic });
  const line = await p.until(`an answer about ${topic}`, () => p.got.slice(before).find((m) => m.type === 'line' && m.from === to && m.text));
  await p.until('finished', () => p.got.slice(before).find((m) => m.type === 'sent'));
  return line.text;
}
const both = (a, b) => a.filter((x) => b.includes(x));

test('in 2000 random cases exactly one person fits, and every clue card is true', () => {
  for (let i = 0; i < 2000; i++) {
    const c = plot(); const ids = c.suspects.map((s) => s.id); const cards = clueCards(c);
    assert.equal(ids.length, 5);
    assert.deepEqual(JSON.parse(JSON.stringify(c)), (({ person, ...rest }) => rest)(c), 'a case can be saved'); assert.deepEqual(clueCards(c), cards, 'and gives the same cards again');
    assert.equal(new Set(c.suspects.map((s) => s.name)).size, 5, 'nobody shares a name');
    assert.equal(new Set(c.suspects.map((s) => s.model)).size, 5);
    assert.equal(new Set(c.suspects.map((s) => s.lang)).size, 5, 'everybody comes from another state');
    assert.equal(new Set(c.suspects.map((s) => s.home)).size, 5);
    for (const k of Object.values(cards)) { assert.ok(k.means); assert.deepEqual(k.about, ids.filter((x) => k.about.includes(x)), 'the order gives nothing away'); }
    assert.equal(new Set(c.suspects.map((s) => s.seat)).size, 5);
    assert.ok(c.suspects.every((s) => s.bay !== 2), 'nobody sits with the body');
    const cleared = new Set(Object.values(cards).flatMap((k) => k.proves?.clear ?? []));
    assert.ok(!cleared.has(c.killer), 'the murderer is never cleared');
    assert.deepEqual(ids.filter((x) => !cleared.has(x)), [c.killer], 'the alibis alone leave one person');
    assert.deepEqual(both(cards.register.proves.weapon, cards.luggage.proves.trace), [c.killer], 'so do the weapon and the trace');
    // No card names the murderer as the murderer.
    for (const [id, k] of Object.entries(cards)) assert.ok(!/undefined|null|\[object/.test(k.title + k.text), `${id}: ${k.text}`);
    assert.equal(solution(c).proofs.length, 3); for (const p of solution(c).proofs) assert.ok(!/undefined|null|\[object|\{\w/.test(p), p);
    assert.notEqual(c.person(c.pair[0]).bay, c.person(c.liar).bay, 'the witness did not sit next to the empty place');
  }
});

test('there are five storylines, each with its own crime scene, and none comes twice in a row', () => {
  const ids = Object.keys(STORIES); assert.equal(ids.length, 5);
  assert.equal(new Set(ids.map((id) => STORIES[id].at)).size, 5); assert.equal(new Set(ids.map((id) => scenes.SCENES[id].at)).size, 5);
  assert.deepEqual(Object.keys(scenes.SCENES), ids);
  assert.deepEqual([Object.keys(scenes.PROOFS), Object.keys(scenes.PAPERS), Object.keys(scenes.SPOTS).sort()], [Object.keys(ALIBIS), Object.keys(PAPERS), Object.keys(SPOTS).sort()]);
  let seen = []; const order = [];
  for (let i = 0; i < 400; i++) {
    const c = plot(seen); assert.ok(!seen.includes(c.story)); order.push(c.story); seen = [...seen, c.story].slice(-4);
    // Every clue has a place, and nobody was hiding where the murderer ran to or where the body was found.
    const where = scenes.clues({ scene: { story: c.story, proof: c.proof, paper: c.paper }, secret: { spot: c.lie.spot } });
    for (const id of THINGS) assert.ok(where[id]?.at && where[id].label && where[id].view, `${c.story} ${id}`);
    for (const spot of [c.lie.spot, Object.keys(LIES).find((k) => LIES[k].at === c.lie.at)]) assert.ok(![where.body.at, where.bin.at].includes(spot), `${c.story}: ${spot}`);
  }
  assert.equal(new Set(order.slice(0, 5)).size, 5, 'five journeys, five stories');
  assert.ok(STORIES[plot(['nonsense', 'toString']).story]);
});

test('following the directions always solves the case', () => {
  for (let i = 0; i < 300; i++) {
    const c = plot(); const has = new Set(); const claims = new Set(); const asked = new Set(); let steps = 0;
    const question = (s, topic) => { assert.ok(questionsFor(c, s, has, asked).some((q) => q.topic === topic)); asked.add(`${s.id}|${topic}`); const a = answer(c, s, topic, has); if (a.claim) claims.add(s.id); if (a.clue) has.add(a.clue); };
    for (;;) {
      const [next] = leads(c, has, claims.size);
      assert.ok(next && ++steps < 30, 'there is always a next step');
      if (next.id === 'accuse') break;
      if (next.id === 'claims') question(c.suspects.find((s) => !claims.has(s.id)), 'where');
      else if (next.id === 'saw') { const n = has.size; question(c.person(next.where), 'saw'); assert.ok(has.size > n, 'this person really saw something'); }
      else if (next.id === 'liar') question(c.person(c.liar), 'where');
      else has.add(next.where);
    }
    const cards = clueCards(c); const cleared = [...has].flatMap((id) => cards[id].proves?.clear ?? []);
    let left = c.suspects.map((s) => s.id).filter((id) => !cleared.includes(id));
    for (const id of has) for (const k of ['weapon', 'trace']) if (cards[id].proves?.[k]) left = both(left, cards[id].proves[k]);
    assert.deepEqual(left, [c.killer], 'what was found points to one person');
  }
});

test('a step gives nothing away until the detective pays for the hint', () => {
  for (let i = 0; i < 100; i++) {
    const c = plot(); const has = new Set(THINGS); has.delete('secret'); for (const id of ['pair', 'empty', 'ran', 'quarrel']) has.add(id);
    const liar = c.person(c.liar).name;
    for (const now of [has, new Set([...has, 'secret']), new Set([...has, 'truth'])]) for (const l of leads(c, now, 5)) {
      const shown = covered(l, new Set()); const paid = covered(l, new Set([l.id]));
      assert.ok(shown.text && !shown.open && !shown.why && paid.open && paid.why);
      assert.ok(shown.where === null || l.id === 'accuse'); assert.ok(!shown.text.includes(liar) && !shown.text.includes(c.lie.at) && !shown.text.includes(c.person(c.killer).name));
      if (l.id === 'accuse') assert.ok(!paid.text.includes(c.lie.at) && !paid.text.includes(c.person(c.killer).name));
    }
    assert.ok(leads(c, new Set(), 0).slice(0, 2).every((l) => covered(l, new Set()).open), 'the first steps are free');
    // Feelings and suspicions sound the same from everybody, so they never point to the murderer.
    for (const s of c.suspects) for (const topic of ['feel', 'suspect']) { const { say, clue } = answer(c, s, topic, now0); assert.ok(say && !clue); assert.ok(topicsFor(c, s, now0)[topic]); }
  }
});
const now0 = new Set();

test('a hint costs ten points once, and the passenger phrases can be practised', async (t) => {
  const { crew, investigate } = await station(t);
  const [a] = await crew('en-IN'); await investigate([a]);
  a.send({ type: 'look', thing: 'body' }); a.send({ type: 'look', thing: 'bin' }); a.send({ type: 'look', thing: 'fuse' });
  await a.until('three clues', () => a.state.clues.length === 3 && a.state.players[0].score === 15);
  const step = a.state.leads.find((l) => !l.open); assert.ok(step && step.where === null);
  a.send({ type: 'hint', id: step.id }); await a.until('the hint', () => a.state.leads.find((l) => l.id === step.id)?.open);
  assert.equal(a.state.players[0].score, 5);
  a.send({ type: 'hint', id: step.id }); a.send({ type: 'hint', id: 'nonsense' }); a.send({ type: 'phrase', key: 'ta-IN:0' }); a.send({ type: 'phrase', key: 'toString:0' });
  assert.equal((await a.message('phrase', (m) => m.type === 'phrase')).key, 'ta-IN:0');
  assert.equal(a.state.players[0].score, 5);
  for (const list of Object.values(PHRASES)) assert.equal(list.length, MEANS.length);
  assert.ok(likeness('வணக்கம்!', 'வணக்கம்') === 1 && likeness('நன்றி', 'வணக்கம்') < 0.4 && likeness('', 'x') === 0);
});

test('the listening bonus has one right meaning, and a wrong one never sounds like the case', () => {
  for (let i = 0; i < 300; i++) {
    const c = plot(Object.keys(STORIES).filter((_, n) => n !== i % 5)); const has = new Set(i % 2 ? ['truth', 'empty', 'secret'] : []);
    for (const s of c.suspects) for (const topic of ['where', 'saw', 'victim', 'weapon', 'trace']) {
      const q = quiz(c, s, topic, has); const wrong = q.options.filter((_, n) => n !== q.right);
      assert.equal(new Set(q.options).size, 3); assert.ok(q.options[q.right]);
      for (const w of wrong) { assert.ok(![c.victim, ...c.suspects].some((p) => w.includes(p.name)) && !/compartment|berth|pantry|washroom|back door|fuse|tape/i.test(w), w); assert.ok(!c.suspects.some((p) => p.motive === w)); }
    }
    assert.equal(quiz(c, c.suspects[0], 'human', has), null);
  }
});

test('understanding an answer before the translation gives points once, and the heard lines come back after the case', async (t) => {
  const { crew, investigate, caseOf, rooms } = await station(t);
  const [a] = await crew('en-IN'); a.send({ type: 'live', on: false }); await investigate([a]);
  const c = caseOf(a); const [s, o] = c.suspects; const room = rooms.get(a.code);
  const put = async (to, topic) => { a.got.length = 0; a.send({ type: 'ask', to, topic }); await a.message('finished', (m) => m.type === 'sent'); return a.got.find((m) => m.type === 'quiz'); };
  const first = await put(s.id, 'where'); assert.equal(first.options.length, 3); assert.ok(!('right' in first) && first.points === 10);
  assert.ok(!a.got.some((m) => m.type === 'line' && m.quiz)); assert.ok(a.got.findIndex((m) => m.type === 'line' && m.id === first.id) < a.got.indexOf(first));
  const right = room.speech.get(first.id).quiz.right; const before = a.state.players[0].score;
  a.send({ type: 'guess', id: first.id, choice: 7 }); a.send({ type: 'guess', id: first.id, choice: right }); a.send({ type: 'guess', id: first.id, choice: right });
  assert.equal((await a.message('the result', (m) => m.type === 'guessed')).right, right);
  await a.until('ten points', () => a.state.players[0].score === before + 10);
  assert.equal(await put(s.id, 'where'), undefined, 'the same answer is not worth points twice');
  const next = await put(o.id, 'where'); const score = a.state.players[0].score;
  a.send({ type: 'live', on: true, ids: [next.id] }); await a.message('the translation', (m) => m.type === 'line' && m.id === next.id && m.text);
  a.got.length = 0; a.send({ type: 'guess', id: next.id, choice: 0 }); a.send({ type: 'heard', from: s.id });
  assert.equal(await put(o.id, 'victim'), undefined, 'no bonus while Live translation is on');
  assert.ok(!a.got.some((m) => m.type === 'guessed' || m.type === 'heard')); assert.equal(a.state.players[0].score, score);
  a.send({ type: 'accuse', target: c.killer }); await a.phase('reveal');
  a.send({ type: 'heard', from: s.id }); const heard = await a.message('the heard lines', (m) => m.type === 'heard');
  assert.ok(heard.lines.length >= 2 && heard.lines.every((l) => l.native && l.text.startsWith('[en]')));
  a.got.length = 0; a.send({ type: 'phrase', key: `heard:${heard.lines.at(-1).id}` }); a.send({ type: 'phrase', key: 'heard:999' });
  await a.message('the line again', (m) => m.type === 'phrase' && m.key === `heard:${heard.lines.at(-1).id}`);
});

test('nobody pretends to be a real person', () => {
  const c = plot();
  for (const s of c.suspects) { assert.ok(topicsFor(c, s, new Set()).human); assert.match(answer(c, s, 'human', new Set()).say, /not a real person.* AI/); }
});

test('a story that breaks the rules is refused, and the facts stay the same', () => {
  const c = plot(); const { killer, title } = c;
  assert.ok(!applyStory(c, 'not json'));
  assert.ok(!applyStory(c, '{"title":"x"}'));
  assert.deepEqual([c.killer, c.title], [killer, title]);
});

test('one detective solves a ride, and never receives the answer early', async (t) => {
  const { crew, investigate, caseOf } = await station(t);
  const [a] = await crew('en-IN');
  await investigate([a]);
  const c = caseOf(a);
  for (const thing of ['body', 'bin', 'register', 'luggage', 'fuse']) { a.send({ type: 'look', thing }); await a.message(thing, (m) => m.type === 'clue' && m.id === thing); }
  for (const s of a.state.suspects) await ask(a, s.id, 'where');
  assert.ok(a.state.suspects.every((s) => s.claim));
  await ask(a, c.pair[0], 'saw');
  assert.match(await ask(a, c.liar, 'where'), /lied/);
  const board = Object.fromEntries(a.state.suspects.map((s) => [s.id, [s.alibi, s.weapon, s.trace]]));
  assert.deepEqual(board[c.killer], ['open', true, true]);
  for (const s of a.state.suspects) if (s.id !== c.killer) assert.equal(s.alibi, 'true');
  assert.equal(a.state.leads[0].id, 'accuse');
  for (const m of a.got) if (m.type === 'state') { assert.equal(m.result, null); assert.ok(!/"killer":|"liar":|"could":|"truth":/.test(JSON.stringify(m))); }
  a.send({ type: 'accuse', target: c.killer });
  await a.phase('reveal');
  assert.equal(a.state.result.killer, c.killer);
  assert.equal(a.state.result.caught, true);
  assert.equal(a.state.players[0].solved, 1);
  a.send({ type: 'start' });
  await a.until('the next ride', () => a.state.round === 2 && a.state.phase === 'intro');
  assert.deepEqual([a.state.clues.length, a.state.result], [0, null]);
});

test('accusing the wrong person lets the murderer escape', async (t) => {
  const { crew, investigate, caseOf } = await station(t);
  const all = await crew('en-IN', 'hi-IN');
  await investigate(all);
  const c = caseOf(all[0]);
  for (const p of all) p.send({ type: 'accuse', target: c.liar });
  await all[1].phase('reveal');
  assert.equal(all[1].state.result.caught, false);
});

test('two detectives share clues, each in their own language', async (t) => {
  const { crew, investigate } = await station(t);
  const [a, b] = await crew('gu-IN', 'ta-IN');
  await investigate([a, b]);
  a.send({ type: 'look', thing: 'body' });
  for (const [p, tag] of [[a, 'gu'], [b, 'ta']]) {
    await p.message('the clue', (m) => m.type === 'clue' && m.id === 'body' && m.by === 'Asha');
    assert.ok(p.state.clues[0].text.startsWith(`[${tag}]`), p.state.clues[0].text);
    assert.ok(p.state.leads.every((l) => l.text.startsWith(`[${tag}]`)));
  }
  a.send({ type: 'voice', mime: 'audio/webm;codecs=opus' });
  a.send(Buffer.alloc(1234));
  assert.equal((await b.message('Tamil line', (m) => m.type === 'line' && m.from === a.id && m.text)).text, '[ta] (1234 bytes of speech)');
});

test('with Live translation every line is heard once, translated, and the original stays on the screen', async (t) => {
  const { crew, investigate, caseOf } = await station(t);
  const [a] = await crew('en-IN');
  a.send({ type: 'start' });
  await a.phase('intro');
  const c = caseOf(a);
  for (const s of c.suspects) {
    const tag = `[${s.lang.slice(0, 2)}]`;
    const m = await a.message(`hello from ${s.name}`, (x) => x.type === 'hello' && x.id === s.id && x.text);
    assert.ok(m.native.startsWith(tag) && m.native.includes(s.home) && m.text.startsWith('[en]'), m.native);
    await a.message('the translated voice', (x) => x.type === 'hello' && x.id === s.id && x.part === 'phone');
  }
  assert.ok(!a.got.some((m) => m.part === 'native'), 'and only that one');
  await investigate([a]);
  const s = c.suspects[0]; const tag = `[${s.lang.slice(0, 2)}]`;
  a.got.length = 0;
  await ask(a, s.id, 'where');
  assert.ok((await a.message('the question on the phone', (m) => m.own && m.native)).native.startsWith(tag));
  assert.ok((await a.message('the answer', (m) => m.type === 'line' && m.from === s.id && m.text)).native.startsWith(tag));
  assert.deepEqual(a.got.filter((m) => m.type === 'audio' && m.from !== 'tte').map((m) => m.part), ['phone'], 'one voice for the whole exchange');
});

test('without Live translation everybody is heard in their own language, until a detective asks for it', async (t) => {
  const { crew, investigate, caseOf } = await station(t);
  const [a, b] = await crew('en-IN', 'hi-IN');
  for (const p of [a, b]) p.send({ type: 'live', on: false });
  await investigate([a, b]);
  const s = caseOf(a).suspects[0];
  a.send({ type: 'move', x: 0, z: 0, r: 0 }); b.send({ type: 'move', x: 8, z: 0, r: 0 });
  a.got.length = 0; b.got.length = 0;
  a.send({ type: 'ask', to: s.id, topic: 'where' });
  await a.message('the answer aloud', (m) => m.type === 'audio' && m.from === s.id && m.part === 'native');
  await a.message('finished', (m) => m.type === 'sent');
  const line = a.got.find((m) => m.type === 'line' && m.from === s.id);
  assert.ok(line.native.startsWith(`[${s.lang.slice(0, 2)}]`) && !line.text);
  assert.ok(!a.got.some((m) => m.part === 'phone' || m.part === 'ask'));
  b.send({ type: 'live', on: true, ids: [line.id] }); // b stood too far away to have heard it
  a.send({ type: 'live', on: true, ids: [`hello-${s.id}`, 999, null, line.id] });
  assert.ok((await a.message('the translation', (m) => m.type === 'line' && m.id === line.id && m.text)).text.startsWith('[en]'));
  await a.message('the hello, translated afterwards', (m) => m.type === 'hello' && m.id === s.id && m.text);
  await a.message('the translation aloud', (m) => m.type === 'audio' && m.id === line.id && m.part === 'phone');
  a.got.length = 0; a.send({ type: 'live', on: false, ids: [line.id] });
  await a.message('the own voice again', (m) => m.type === 'audio' && m.id === line.id && m.part === 'native');
  assert.ok(!b.got.some((m) => m.id === line.id));
});

test('a detective may speak any language, and friends hear the recording itself', async (t) => {
  const mock = createMockSarvam(); const asked = [];
  const sarvam = { ...mock, transcribe: async () => ({ text: 'તમે ક્યાં હતા?', lang: 'gu-IN' }), translate: async (x, from, to) => { asked.push([from, to]); return mock.translate(x, from, to); } };
  const { crew, investigate, caseOf } = await station(t, { sarvam });
  const [a, b] = await crew('en-IN', 'hi-IN');
  b.send({ type: 'live', on: false });
  await investigate([a, b]);
  a.send({ type: 'voice', mime: 'audio/webm' }); a.send(Buffer.from('a real voice'));
  const heard = await b.message('the recording', (m) => m.type === 'audio' && m.from === a.id);
  assert.equal(Buffer.from(heard.audio, 'base64').toString(), 'a real voice');
  const line = b.got.find((m) => m.type === 'line' && m.from === a.id);
  assert.deepEqual([line.native, line.text], ['તમે ક્યાં હતા?', undefined]);
  await a.message('sent', (m) => m.type === 'sent');
  const s = caseOf(a).suspects.find((x) => x.lang !== 'gu-IN');
  a.send({ type: 'voice', mime: 'audio/webm', to: s.id }); a.send(Buffer.from('a question'));
  assert.equal((await a.message('own words stay as they were', (m) => m.own && m.to === s.id)).text, 'તમે ક્યાં હતા?');
  await a.message('the phone asks', (m) => m.own && m.native);
  assert.ok(asked.some(([from, to]) => from === 'gu-IN' && to === s.lang));
});

test('typed words show their own language', () => {
  assert.equal(languageOf('तुम कहाँ थे?', 'en-IN'), 'hi-IN');
  assert.equal(languageOf('तुम्ही कुठे होतात?', 'mr-IN'), 'mr-IN');
  assert.equal(languageOf('tum kahan the?', 'hi-IN'), 'hi-IN');
  assert.equal(languageOf('નમસ્તે', 'hi-IN'), 'gu-IN');
});

test('nobody needs a translator for their own language', async (t) => {
  const { crew, investigate, caseOf } = await station(t);
  const [a] = await crew('ta-IN');
  await investigate([a]);
  const s = caseOf(a).suspects[0]; s.lang = 'ta-IN'; a.got.length = 0;
  await ask(a, s.id, 'where');
  assert.ok(a.got.filter((m) => m.type !== 'hello').every((m) => !m.native && m.part !== 'phone' && m.part !== 'ask'));
});

test('only a detective standing close by hears an answer', async (t) => {
  const { crew, investigate } = await station(t);
  const [a, b, c] = await crew('en-IN', 'hi-IN', 'ta-IN');
  await investigate([a, b, c]);
  a.send({ type: 'move', x: 0, z: 0.5, r: 0 }); b.send({ type: 'move', x: 1, z: 0.5, r: 0 }); c.send({ type: 'move', x: -8, z: 0.5, r: 0 });
  await c.message('b walked', (m) => m.type === 'pos' && m.id === b.id); await a.message('c walked', (m) => m.type === 'pos' && m.id === c.id);
  await ask(a, 's1', 'victim');
  assert.ok((await b.message('overheard', (m) => m.type === 'line' && m.from === 's1' && m.text)).text.startsWith('[hi]'));
  assert.ok(!c.got.some((m) => m.type === 'line' && m.from === 's1'));
});

test('a question that is not open yet is refused, and so is a crowd around one suspect', async (t) => {
  const { crew, investigate } = await station(t, { sarvam: createMockSarvam({ delay: 60 }) });
  const [a, b] = await crew('en-IN', 'en-IN');
  await investigate([a, b]);
  a.send({ type: 'ask', to: 's1', topic: 'weapon' });
  assert.match((await a.message('refusal', (m) => m.type === 'problem')).text, /cannot ask that yet/);
  a.send({ type: 'text', to: 's2', text: 'hello, how are you?' });
  await a.message('thinking', (m) => m.type === 'thinking' && m.on);
  b.send({ type: 'ask', to: 's2', topic: 'where' });
  assert.match((await b.message('busy', (m) => m.type === 'problem')).text, /somebody else/);
});

test('unsafe messages and phone numbers never reach the other detectives', async (t) => {
  const { crew } = await station(t);
  const [a, b] = await crew('en-IN', 'hi-IN');
  for (const text of ['blockme please', 'call me on 98765 43210', 'मेरा नंबर ९८७६५४३२१०']) {
    a.got.length = 0;
    a.send({ type: 'text', text });
    await a.message(`refusal of ${text}`, (m) => m.type === 'problem');
    await a.message('finished', (m) => m.type === 'sent');
  }
  a.send({ type: 'text', text: 'namaste' });
  await b.message('safe line', (m) => m.type === 'line' && m.text?.includes('namaste'));
  assert.equal(new Set(b.got.filter((m) => m.type === 'line').map((m) => m.id)).size, 1);
});

test('nothing is delivered when the safety check is down', async (t) => {
  const { crew } = await station(t, { sarvam: { ...createMockSarvam(), unsafe: async () => { throw new Error('down'); } } });
  const [a, b] = await crew('en-IN', 'hi-IN');
  a.send({ type: 'text', text: 'hello' });
  await a.message('problem', (m) => m.type === 'problem');
  assert.equal(b.got.filter((m) => m.type === 'line').length, 0);
});

test('small talk that fails the safety check is never spoken', async (t) => {
  const mock = createMockSarvam();
  const { crew, investigate } = await station(t, { sarvam: { ...mock, chat: async (system) => (/Answer the last words directly/.test(system) ? 'I am a real person!' : ''), unsafe: async (text, { ai } = {}) => (ai && /real person/.test(text) ? 'human' : null) } });
  const [a] = await crew('en-IN');
  await investigate([a]);
  a.send({ type: 'text', to: 's1', text: 'are you a robot?' });
  await a.message('finished', (m) => m.type === 'sent');
  assert.ok(!a.got.some((m) => m.type === 'line' && /real person/.test(m.text)));
});

test('a listener still sees the words when their voice or translation fails', async (t) => {
  const mock = createMockSarvam();
  const sarvam = { ...mock, translate: async (x, f, to, g) => { if (to === 'ta-IN') throw new Error('no Tamil'); return mock.translate(x, f, to, g); }, speak: async () => { throw new Error('no voice'); } };
  const { crew } = await station(t, { sarvam });
  const [a, b, c] = await crew('en-IN', 'ta-IN', 'bn-IN');
  a.send({ type: 'text', text: 'hello' });
  assert.equal((await b.message('line', (m) => m.type === 'line' && m.text)).untranslated, true);
  assert.equal((await c.message('line', (m) => m.type === 'line' && m.text)).text, '[bn] hello');
});

test('the train always arrives, even if nobody does anything', async (t) => {
  const { crew } = await station(t, { timing: { intro: 40, brief: 40, hunt: 80, accuse: 40 } });
  const [a] = await crew('en-IN');
  a.send({ type: 'start' });
  await a.phase('reveal');
  assert.equal(a.state.result.caught, false);
  assert.ok(a.got.filter((m) => m.type === 'line' && m.from === 'tte').length >= 3, 'Sharma ji kept everybody informed');
});

test('a dropped detective comes back to the same case', async (t) => {
  const { crew, detective, investigate } = await station(t);
  const [a, b] = await crew('en-IN', 'en-IN');
  await investigate([a, b]);
  b.send({ type: 'look', thing: 'body' });
  await a.message('clue', (m) => m.type === 'clue');
  b.ws.close();
  await a.until('b away', () => a.state.players.find((p) => p.id === b.id).online === false);
  const back = await detective({ type: 'resume', code: b.code, token: b.token });
  await back.until('same detective', () => back.state && back.id === b.id);
  assert.equal(back.state.clues.length, 1);
  const wrong = await detective({ type: 'resume', code: b.code, token: 'guess' });
  await wrong.message('refusal', (m) => m.type === 'expired');
});

test('a ride moves to another server with everything in it, and the sealed copy gives nothing away', async (t) => {
  const secret = 'the same secret'; const [one, two] = [await station(t, { secret }), await station(t, { secret })];
  const [a] = await one.crew('hi-IN'); await one.investigate([a]);
  const c = one.caseOf(a); const s = c.suspects.find((x) => x.lang !== 'hi-IN');
  await ask(a, s.id, 'where'); a.send({ type: 'look', thing: 'body' });
  await a.message('the clue', (m) => m.type === 'clue');
  await new Promise((r) => setTimeout(r, 400));
  const { save } = a.got.findLast((m) => m.type === 'save'); const before = a.state;
  const line = a.got.findLast((m) => m.type === 'line' && m.from === s.id);
  assert.ok(save.length < 40_000, `${save.length} letters`);
  for (const word of [c.killer, s.name, 'killer']) assert.ok(!Buffer.from(save, 'base64').toString('latin1').includes(`"${word}"`));

  const b = await two.detective({ type: 'resume', code: a.code, token: a.token, save });
  await b.until('the ride', () => b.state);
  const same = ({ now, players, ...v }) => v;
  assert.deepEqual(same(b.state), same(before));
  assert.equal(two.caseOf(b).killer, c.killer);
  b.send({ type: 'live', on: true, ids: [line.id] });
  await b.message('an old line can still be translated', (m) => m.type === 'line' && m.id === line.id && m.text);
  await ask(b, s.id, 'saw');
  b.send({ type: 'accuse', target: c.killer }); await b.phase('reveal'); assert.equal(b.state.result.caught, true);

  // Back on the first server, the newer copy wins over what it remembers.
  await new Promise((r) => setTimeout(r, 400));
  const back = await one.detective({ type: 'resume', code: a.code, token: a.token, save: b.got.findLast((m) => m.type === 'save').save });
  await back.phase('reveal');
  // An older copy does not undo anything.
  const again = await one.detective({ type: 'resume', code: a.code, token: a.token, save });
  await again.phase('reveal');
  for (const bad of ['', 'AAAA', save.slice(0, -8), `B${save.slice(1)}`, createSeal('another secret').close({ code: a.code, players: [{ token: a.token }] })]) {
    const p = await two.detective({ type: 'resume', code: 'ZZZZZ', token: a.token, save: bad }); await p.message('refusal', (m) => m.type === 'expired');
  }
});

test('what was lost with a dead connection is sent again, and nothing is done twice', async (t) => {
  let answers = 0; const mock = createMockSarvam({ delay: 120 }); const sarvam = { ...mock, speak: (...a) => { answers++; return mock.speak(...a); } };
  const { detective, crew, investigate, caseOf } = await station(t, { sarvam });
  const [a] = await crew('en-IN'); await investigate([a]); await new Promise((r) => setTimeout(r, 900));
  const to = caseOf(a).suspects.find((s) => s.lang !== 'en-IN').id; const back = (more) => detective({ type: 'resume', code: a.code, token: a.token, ...more });
  const seen = Math.max(...a.got.map((m) => m.s ?? 0)); const heard = answers; const question = { type: 'ask', to, topic: 'where', n: 7 };
  const done = (p) => p.message('done', (m) => m.type === 'save' && m.done.includes(7)); const lines = (p) => new Set(p.got.filter((m) => m.type === 'line' && m.from === to && m.native).map((m) => m.id));

  // The question arrives, but the answer goes nowhere: the browser never sees it.
  a.send(question); await a.message('received', (m) => m.type === 'pong');
  const b = await back({ seen }); b.send(question);
  await done(b); assert.equal(lines(b).size, 1); const cost = answers - heard;

  // Again on another connection, now after the answer was made. It comes back once, and costs nothing.
  const c = await back({ seen }); c.send(question); await done(c);
  assert.equal(lines(c).size, 1); assert.equal(answers - heard, cost);

  // A browser that saw everything gets nothing twice. A reloaded page does not either.
  const last = Math.max(...c.got.map((m) => m.s ?? 0));
  for (const more of [{ seen: last }, {}]) { const d = await back(more); await d.until('joined', () => d.id); d.send({ type: 'ping', seen: last }); await d.message('pong', (m) => m.type === 'pong'); assert.ok(!d.got.some((m) => m.s <= last)); assert.equal(d.got.find((m) => m.type === 'joined').seq, last); }
});

test('a host that cuts connections gets a new one in time, but never while somebody is speaking', async (t) => {
  const mock = createMockSarvam(); let slow = 0;
  const sarvam = { ...mock, speak: async (...a) => { if (slow) await new Promise((r) => setTimeout(r, slow)); return mock.speak(...a); } };
  const { crew, investigate, caseOf } = await station(t, { sarvam, swapAfter: 400 });
  const [a] = await crew('en-IN'); await investigate([a]);
  slow = 500; a.got.length = 0;
  a.send({ type: 'ask', to: caseOf(a).suspects[0].id, topic: 'where' });
  await a.message('finished', (m) => m.type === 'sent');
  assert.ok(!a.got.slice(0, a.got.findIndex((m) => m.type === 'audio')).some((m) => m.type === 'swap'));
  await a.message('the swap', (m) => m.type === 'swap' && m.save);
});

test('a full train and a wrong code are refused, and the daily limit holds', async (t) => {
  const { crew, detective } = await station(t, { maxPerDay: 1 });
  const [a] = await crew('en-IN', 'hi-IN', 'hi-IN', 'hi-IN');
  const fifth = await detective({ type: 'join', name: 'E', lang: 'hi-IN', code: a.code });
  assert.match((await fifth.message('full', (m) => m.type === 'problem')).text, /four detectives/);
  const lost = await detective({ type: 'join', name: 'F', lang: 'hi-IN', code: 'zzzz1' });
  assert.match((await lost.message('no ride', (m) => m.type === 'problem')).text, /No ride/);
  a.send({ type: 'text', text: 'one' });
  assert.match((await a.message('limit', (m) => m.type === 'problem')).text, /limit/);
});

test('the Sarvam client sends the documented requests and retries only when it helps', async () => {
  const calls = [];
  const said = (content) => ({ choices: [{ message: { content }, finish_reason: 'stop' }] });
  const replies = [
    [503, { error: 'busy' }], [200, { transcript: ' નમસ્તે ', language_code: 'gu-IN', language_probability: 0.97 }],
    [200, said('வணக்கம்')], [200, { audios: ['QUJD'] }], [403, { error: 'bad key' }],
  ];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const [status, body] = replies.shift();
    return new Response(JSON.stringify(body), { status });
  };
  const s = createSarvam('test-key', { fetchImpl });
  assert.deepEqual(await s.transcribe(Buffer.from('x'), 'audio/webm;codecs=opus', 'gu-IN'), { text: 'નમસ્તે', lang: 'gu-IN' });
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
test('the page and every script it needs are served, and nothing else', async (t) => {
  const { http } = createApp({ sarvam: createMockSarvam(), serve: serveFile });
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
  const picture = (await (await fetch(base)).text()).match(/og:image" content="https:\/\/[^/]+(\/[^"]+)/)[1];
  const shared = await fetch(base + picture);
  assert.equal(shared.headers.get('content-type'), 'image/jpeg');
  assert.ok((await shared.arrayBuffer()).byteLength < 300_000, 'chat apps skip big preview pictures');
  const tag = (await fetch(`${base}/app.js`)).headers.get('etag');
  assert.equal((await fetch(`${base}/app.js`, { headers: { 'If-None-Match': tag } })).status, 304);
  for (const path of ['/.env', '/server/app.js', '/vendor/three.cjs', '/scene/..%2f..%2f.env']) assert.equal((await fetch(base + path)).status, 404, path);
});
test('every button and message has words in all ten languages', async () => {
  const texts = await collect();
  assert.ok(texts.length > 150, String(texts.length));
  for (const lang of Object.keys(LANGUAGES)) {
    if (lang === 'en-IN') continue;
    const words = JSON.parse(await readFile(new URL(`../public/words/${lang}.json`, import.meta.url), 'utf8'));
    for (const text of texts) assert.equal(holes(words[text] ?? 'missing'), holes(text), `${lang}: ${text}`);
    assert.deepEqual(texts.filter((s) => !words[s]), [], lang);
  }
});

test('a review is asked for after the case, translated, and kept once', async (t) => {
  const kept = []; let broken = true; const reviews = { async save(r) { if (broken) { broken = false; throw new Error('away'); } kept.push(r); } };
  const { rooms, crew, investigate } = await station(t, { reviews }); const all = await crew('hi-IN'); const [a] = all; await investigate(all);
  a.send({ type: 'review', stars: 5, text: 'too early' }); assert.equal(a.state.reviews, true); assert.equal(a.state.reviewed, false);
  const c = rooms.get(a.code).case; a.send({ type: 'accuse', target: c.killer }); await a.phase('reveal');
  for (const stars of [0, 6, 2.5, '5', null]) a.send({ type: 'review', stars, text: 'no' });
  a.send({ type: 'voice', mime: 'audio/webm', to: 'review' }); a.send(Buffer.from('hello')); assert.match((await a.message('dictated words', (m) => m.type === 'dictated')).text, /5 bytes/);
  const words = 'खेल बहुत अच्छा है'; a.send({ type: 'review', stars: 4, text: ` ${words} `, phone: true });
  await a.message('the problem', (m) => m.type === 'problem' && /review could not be sent/.test(m.text)); assert.equal(kept.length, 0);
  a.send({ type: 'review', stars: 4, text: words, phone: true }); a.send({ type: 'review', stars: 1, text: 'twice' }); await a.until('thanks', () => a.state.reviewed);
  assert.deepEqual(kept, [{ name: 'Asha', stars: 4, words, english: `[en] ${words}`, language: 'Hindi', solved: true, score: a.state.players[0].score, story: c.title, device: 'Phone' }]);
});

test('without a place to keep reviews, the game does not ask for one', async (t) => {
  const { crew } = await station(t); const [a] = await crew('en-IN'); assert.equal(a.state.reviews, false);
  assert.equal(createReviews({ key: '', database: 'x' }), null); assert.equal(createReviews({ key: 'x' }), null);
});

test('a review becomes one row in Notion', async () => {
  const sent = []; const answers = [429, 200, 401]; const fetch = async (url, options) => { sent.push({ url, ...options, body: JSON.parse(options.body) }); const status = answers.shift(); return { status, ok: status < 300, json: async () => ({ message: 'API token is invalid.' }) }; };
  const store = createReviews({ key: 'k', database: 'd', fetch, wait: 1 }); const review = { name: 'Asha', stars: 5, words: 'x'.repeat(3000), english: '', language: 'Odia', solved: false, score: 90, story: 'S', device: 'Laptop' };
  await store.save(review); assert.equal(sent.length, 2); const { url, headers, body } = sent[1];
  assert.equal(url, 'https://api.notion.com/v1/pages'); assert.equal(headers.authorization, 'Bearer k'); assert.equal(body.parent.data_source_id, 'd');
  assert.equal(body.properties.Stars.number, 5); assert.equal(body.properties.Player.title[0].text.content, 'Asha'); assert.equal(body.properties.Review.rich_text[0].text.content.length, 2000); assert.ok(!('In English' in body.properties)); assert.equal(body.properties.Solved.checkbox, false);
  await assert.rejects(store.save(review), /401 API token is invalid/);
});

test('nothing at the start moves on by itself', async (t) => {
  const { crew, rooms } = await station(t, { timing: { intro: undefined } }); const [a] = await crew('en-IN'); const room = rooms.get(a.code);
  Object.assign(room.timing, { intro: null, brief: null });
  a.send({ type: 'start' }); await a.phase('intro'); assert.equal(a.state.endsAt, null); await new Promise((r) => setTimeout(r, 120)); assert.equal(a.state.phase, 'intro');
  a.send({ type: 'ready', phase: 'intro' }); await a.phase('brief'); assert.equal(a.state.endsAt, null); await new Promise((r) => setTimeout(r, 120)); assert.equal(a.state.phase, 'brief');
  a.send({ type: 'ready', phase: 'brief' }); await a.phase('hunt'); assert.ok(a.state.endsAt > Date.now());
});

test('the background page learns about a quarrel only after the question', async (t) => {
  const { crew, investigate, caseOf } = await station(t); const all = await crew('en-IN'); const [a] = all; await investigate(all);
  const s = caseOf(a).suspects[0]; const seen = () => a.state.suspects.find((x) => x.id === s.id).motive; assert.equal(seen(), null);
  await ask(a, s.id, 'victim'); await a.until('the quarrel', () => seen() === s.motive); assert.ok(a.state.suspects.filter((x) => x.id !== s.id).every((x) => x.motive === null));
});

test('everybody has an old story with somebody, and the stories never point to the murderer', () => {
  const told = { killer: 0, blamed: 0 };
  for (let i = 0; i < 600; i++) {
    const c = plot(); const cards = clueCards(c); const ids = c.suspects.map((s) => s.id);
    assert.deepEqual([c.ties.map((x) => x.from).sort(), c.ties.map((x) => x.to).sort()], [ids, ids], 'each of the five tells one story and is in another');
    assert.equal(new Set(c.ties.map((x) => x.tie)).size, 5); assert.ok(c.ties.every((x) => x.from !== x.to));
    for (const { from, to } of c.ties) {
      const [a, b] = [c.person(from), c.person(to)]; const card = `tie-${from}`; const none = new Set(); const has = new Set([card]);
      assert.ok(questionsFor(c, a, none, none).some((q) => q.topic === 'know'));
      const said = answer(c, a, 'know', none); assert.equal(said.clue, card); assert.ok(said.say.includes(b.name) && cards[card].text.includes(b.name)); assert.ok(!cards[card].proves, 'an old story proves nothing');
      // The other one only answers what has been told about them.
      assert.ok(!questionsFor(c, b, none, none).some((q) => q.topic === `about:${from}`)); assert.ok(questionsFor(c, b, has, none).some((q) => q.topic === `about:${from}`));
      const before = answer(c, b, `about:${from}`, none).say; const after = answer(c, b, `about:${from}`, has).say; assert.notEqual(before, after);
      for (const text of [said.say, before, after]) assert.ok(!/undefined|null|\[object|\{\w/.test(text), text);
      assert.deepEqual([storiesOf(c, a, none), storiesOf(c, b, has).map((x) => x.with)], [[], [a.name]]);
    }
    // The murderer has something to tell like the others, and sends the detective after somebody with a real alibi.
    const steps = answer(c, c.person(c.killer), 'saw', now0); assert.equal(steps.clue, 'steps'); assert.ok(c.pair.includes(c.blamed)); assert.ok(!cards.steps.proves && !/murderer/i.test(cards.steps.text + cards.steps.means));
    assert.ok(solution(c, new Set(['steps'])).proofs[0].includes(c.person(c.blamed).name)); assert.ok(!solution(c).proofs[0].includes('steps in the dark'));
    const next = c.ties.find((x) => x.from === c.killer).to; told[next === c.liar ? 'killer' : 'blamed']++;
  }
  assert.ok(told.killer > 90 && told.killer < 220, 'who has a story with whom is chance: one in four');
});

test('a ride saved before there were old stories can still be finished', () => {
  const c = plot(); delete c.ties; delete c.blamed; const s = c.person(c.killer);
  assert.ok(!('steps' in clueCards(c))); assert.ok(answer(c, s, 'saw', now0).say && answer(c, s, 'know', now0).say); assert.ok(!questionsFor(c, s, now0, now0).some((q) => q.topic === 'know')); assert.deepEqual(storiesOf(c, s, now0), []);
});
