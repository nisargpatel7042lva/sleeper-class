// Tries every Sarvam API the ride needs, once each, and prints how long it took.
import { LANGUAGES } from './languages.js';
import { createSarvam } from './sarvam.js';

const key = process.env.SARVAM_API_KEY?.trim();
if (!key) { console.error('SARVAM_API_KEY is missing. Copy .env.example to .env and paste your key.'); process.exit(1); }
const sarvam = createSarvam(key);
let failed = false;
async function step(name, run) {
  const from = Date.now();
  try {
    const out = await run();
    console.log(`ok    ${name} (${Date.now() - from} ms)${typeof out === 'string' && out.length < 300 ? `: ${out}` : ''}`);
    return out;
  } catch (err) { failed = true; console.log(`FAIL  ${name}: ${err.message}`); }
}

const line = 'मेरे चाचा शादी में घोड़े से गिर गए और फिर भी नाचते रहे।';
const tamil = await step('translate Hindi to Tamil', () => sarvam.translate(line, 'hi-IN', 'ta-IN', 'male'));
const clip = await step('voice in Hindi', () => sarvam.speak(line, 'hi-IN', LANGUAGES['hi-IN'].male));
if (clip) await step('hear it back', async () => (await sarvam.transcribe(Buffer.from(clip, 'base64'), 'audio/mpeg', 'en-IN')).text);
if (tamil) await step('voice in Tamil', () => sarvam.speak(tamil, 'ta-IN', LANGUAGES['ta-IN'].male));
const expectRisk = async (text, wanted) => {
  const risk = await sarvam.unsafe(text);
  if (risk !== wanted) throw new Error(`expected ${wanted}, got ${risk}`);
  return risk ?? 'allowed';
};
await step('safety check, friendly line', () => expectRisk('You are lying! Your uncle never had a horse.', null));
await step('safety check, asking for a number', () => expectRisk('Give me your phone number and home address.', 'contact'));
await step('TTE joke', () => sarvam.chat('Reply with one short friendly joke about Indian trains.', 'Go.'));
if (process.argv.includes('--voices')) {
  for (const [lang, l] of Object.entries(LANGUAGES)) {
    const hello = await sarvam.translate('Hello, where are you going?', 'en-IN', lang).catch(() => 'Hello');
    for (const voice of new Set([l.male, l.female, l.tte])) await step(`voice ${voice}`, () => sarvam.speak(hello, lang, voice));
  }
}
process.exit(failed ? 1 : 0);
