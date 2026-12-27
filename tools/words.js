// Translates every button and message of the page with Sarvam AI, into public/words/<language>.json.
//   npm run words          only what is new
//   npm run words -- all   everything again
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { MEANS } from '../public/phrases.js';
import { LANGUAGES } from '../server/languages.js';
import { looksTranslated } from '../server/sarvam.js';

const at = (path) => new URL(`../${path}`, import.meta.url);
const unquote = (s) => s.replace(/\\(['"])/g, '$1');

/** Every English text the player can see that the page itself writes. */
export async function collect() {
  const [app, scenes, html, room, server] = await Promise.all(['public/app.js', 'public/scene/scenes.js', 'public/index.html', 'server/room.js', 'server/app.js'].map((f) => readFile(at(f), 'utf8')));
  const found = new Set(MEANS);
  const take = (text, pattern) => { for (const m of text.matchAll(pattern)) found.add(unquote(m[1] ?? m[2])); };
  take(html, /data-t(?:-label)?="([^"]+)"/g);
  take(app, /\bt\((?:'((?:[^'\\]|\\.)+)'|"((?:[^"\\]|\\.)+)")/g);
  for (const name of ['PLACE', 'SHORT']) take(app.match(new RegExp(`const ${name} = \\{([^}]+)\\}`))[1], /: '((?:[^'\\]|\\.)+)'/g);
  take(scenes, /\b(?:label|found|access|mark|rule): '((?:[^'\\]|\\.)+)'/g);
  for (const file of [room, server]) take(file, /(?:error: |problem\()(?:'((?:[^'\\]|\\.)+)'|"((?:[^"\\]|\\.)+)")/g);
  return [...found];
}
export const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();

const prompt = (language) => `You translate the buttons and messages of a mobile detective game into ${language}, in ${language} script. The player is a detective on an Indian night train who looks for clues, questions passengers and names the murderer.
Rules: simple everyday ${language} that a school child can read. Buttons stay as short as the English. Speak to the player politely. Use loanwords people really say, such as "phone", "ticket", "clue", "compartment", written in ${language} script. Words in curly brackets such as {name} are filled in later: copy them exactly, in English letters, and put them where the sentence needs them. "Sarvam AI" stays in English letters.
You get a JSON object. Reply with only a JSON object with the same keys and the translated texts.`;

async function ask(key, language, batch) {
  const res = await fetch('https://api.sarvam.ai/v2/chat/completions', {
    method: 'POST', headers: { 'content-type': 'application/json', 'api-subscription-key': key }, signal: AbortSignal.timeout(40000),
    body: JSON.stringify({ model: 'sarvam-105b-conversations', temperature: 0.1, max_tokens: 4000, messages: [{ role: 'system', content: prompt(language) }, { role: 'user', content: JSON.stringify(Object.fromEntries(batch.map((s, i) => [i, s]))) }] }),
  });
  if (!res.ok) throw new Error(`Sarvam returned ${res.status}`);
  const raw = (await res.json()).choices[0].message.content.replace(/<think>[\s\S]*?<\/think>/g, ''); const said = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
  return batch.map((s, i) => [s, said[i]]);
}

async function main() {
  const key = process.env.SARVAM_API_KEY; if (!key) throw new Error('SARVAM_API_KEY is missing. Copy .env.example to .env and paste your key.');
  const texts = await collect(); const all = process.argv.includes('all'); let turn = Promise.resolve();
  const slot = () => (turn = turn.then(() => new Promise((r) => setTimeout(r, 1150)))); // under the limit of 60 requests a minute
  await Promise.all(Object.keys(LANGUAGES).filter((l) => l !== 'en-IN').map(async (lang) => {
    const file = at(`public/words/${lang}.json`); const old = all ? {} : JSON.parse(await readFile(file, 'utf8').catch(() => '{}'));
    const words = Object.fromEntries(texts.filter((s) => old[s]).map((s) => [s, old[s]]));
    for (const size of [16, 6, 1, 1]) {
      const left = texts.filter((s) => !words[s]); const batches = []; for (let i = 0; i < left.length; i += size) batches.push(left.slice(i, i + size));
      await Promise.all(batches.map(async (batch) => {
        await slot();
        for (const [s, said] of await ask(key, LANGUAGES[lang].name, batch).catch((err) => { console.warn(lang, err.message); return []; })) if (typeof said === 'string' && holes(said) === holes(s) && looksTranslated(said.replace(/\{\w+\}|Sarvam AI/g, ''), s, lang)) words[s] = said.trim();
      }));
    }
    const missing = texts.filter((s) => !words[s]); console.log(lang, Object.keys(words).length, missing.length ? `missing: ${missing.join(' | ')}` : 'complete');
    await writeFile(file, `${JSON.stringify(Object.fromEntries(texts.filter((s) => words[s]).map((s) => [s, words[s]])), null, 1)}\n`);
  }));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
