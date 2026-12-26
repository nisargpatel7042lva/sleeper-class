// The words of the page itself, in the player's language. Sarvam AI translated them: see tools/words.js.
import { download } from './again.js';
let words = {}; let now = 'en-IN'; const kept = {};
export const t = (text, values = {}) => (words[text] ?? text).replace(/\{(\w+)\}/g, (all, k) => values[k] ?? all);
export async function speak(lang) {
  now = lang; if (lang !== 'en-IN') kept[lang] ??= download(`/words/${lang}.json`).then((r) => r.json()).catch(() => { delete kept[lang]; return {}; });
  const list = await kept[lang] ?? {}; if (now !== lang) return; words = list; document.documentElement.lang = lang;
}
