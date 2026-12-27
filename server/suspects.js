// How a suspect answers. First the question is matched to one topic. The case file then says exactly what
// this person can tell you, and Sarvam puts it into their own words in the detective's language.
import { LANGUAGES } from './languages.js';
import { answer, topicsFor, claimOf } from './mystery.js';
import { looksTranslated } from './sarvam.js';

export async function findTopic(sarvam, c, s, has, question, recent) {
  const topics = topicsFor(c, s, has);
  const system = `A detective is questioning ${s.name} (${s.role}) about the murder of ${c.victim.name}. The detective may speak any Indian language or English. Decide what the detective's last words are about. Reply with one key from this list and nothing else:
${Object.entries(topics).map(([k, d]) => `${k} = ${d}`).join('\n')}

A short question like "really?", "why?" or "are you sure?" is about the same topic as before.`;
  const user = `${recent.length ? `Before:\n${recent.map((r) => `Detective: ${r.q}\n(topic: ${r.topic})`).join('\n')}\n\n` : ''}Last words of the detective: ${JSON.stringify(question)}\nKey:`;
  const out = await sarvam.chat(system, user, { temperature: 0, max_tokens: 20 }).catch(() => '');
  const key = out.trim().replace(/^[`"']+|[`"'.]+$/g, '').split(/\s/)[0];
  return Object.hasOwn(topics, key) ? key : 'chat';
}

const speech = (s, lang, part = 'a suspect in a murder mystery game on an Indian night train') => `You are the voice of ${s.name}, ${s.role}, ${part}. ${s.name} is a ${s.gender === 'female' ? 'woman' : 'man'} and speaks about ${s.gender === 'female' ? 'herself' : 'himself'} that way. Manner: ${s.manner}.
Write in ${LANGUAGES[lang].name}, in ${LANGUAGES[lang].name} script, the way people really talk: simple, everyday spoken words. Write people's names in ${LANGUAGES[lang].name} script too. Reply with only the spoken words: no quotation marks, no stage directions.`;

// Says something from the case file. `script` is the exact content, in English.
// `question` is only ever one of the game's own questions: what a player typed or said must not steer words that others hear.
// How to speak to this detective: "sir" is wrong for a woman.
const listener = (voice) => (voice ? ` The detective is a ${voice === 'female' ? 'woman: never call her sir, sahab or brother' : 'man: never call him madam or sister'}.` : '');
export async function perform(sarvam, s, script, question, lang, voice) {
  const system = `${speech(s, lang)}${listener(voice)}

The user gives you what ${s.name} says, in English, and sometimes the question before it. Say that in ${LANGUAGES[lang].name}. Keep every fact, name, number and place exactly. Do not add any new fact, person, object or place, and do not leave anything out. You may add one small word of feeling that suits the manner, like "oh" or "look", but never a statement of your own.`;
  const out = await sarvam.chat(system, `${question ? `Question: ${question}\n` : ''}Answer: ${script}`, { temperature: 0.3, max_tokens: 700 }).catch(() => '');
  if (looksTranslated(out, script, lang)) return out;
  return sarvam.translate(script, 'en-IN', lang, s.gender);
}

// The hello at the start of the journey. Nobody knows yet that anything bad will happen.
export async function greet(sarvam, s, script, lang) {
  const system = `${speech({ ...s, manner: 'friendly and relaxed' }, lang, 'a passenger who has just sat down on an Indian night train')}

It is a normal, quiet evening, and a stranger has said hello. The user gives you what ${s.name} answers, in English. Say exactly that in ${LANGUAGES[lang].name}: every name, place and fact, and nothing else. No fear, no worry, no age, no clothes, no comment.`;
  const out = await sarvam.chat(system, script, { temperature: 0.2, max_tokens: 500 }).catch(() => '');
  if (looksTranslated(out, script, lang)) return out;
  return sarvam.translate(script, 'en-IN', lang, s.gender);
}

// Small talk, where the case file has nothing to say.
export async function chat(sarvam, c, s, question, lang, recent, voice) {
  const facts = [answer(c, s, 'self', new Set()).say, s.motive, claimOf(c, s).say, `${s.name} looks like this: ${s.look}.`];
  const system = `${speech(s, lang)}${listener(voice)}

What ${s.name} knows:
${facts.map((f) => `- ${f}`).join('\n')}
- ${c.victim.name} was ${c.victim.who}, ${c.victim.nature}, and was murdered tonight on this train.

A detective is talking to ${s.name}. Answer the last words directly, in one or two short sentences, at most 25 words.
Use only the facts above. If the answer is not there, say honestly that you do not know, or that it has nothing to do with the murder. Never invent a fact, a person, an object, a place or a time. Never say who the murderer is. If asked whether you are a real person or an AI, say that you are an AI character in this game.`;
  const user = `${recent.map((r) => `Detective: ${r.q}\n${s.name}: ${r.a}`).join('\n')}\nDetective: ${question}\n${s.name}:`;
  const out = await sarvam.chat(system, user, { temperature: 0.4, max_tokens: 500 }).catch(() => '');
  if (out && looksTranslated(out, `${question}${'.'.repeat(200)}`, lang)) return out.replace(/^["“]|["”]$/g, '');
  return perform(sarvam, s, 'I do not know anything about that. Ask me about tonight.', '', lang, voice);
}
