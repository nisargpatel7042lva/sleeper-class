// A small client for the five Sarvam APIs the ride uses.
const BASE = 'https://api.sarvam.ai';

export class SarvamError extends Error {
  constructor(status, path, detail) {
    super(`Sarvam ${path} returned ${status}: ${detail}`);
    this.status = status;
  }
}

export function createSarvam(apiKey, { fetchImpl = fetch } = {}) {
  async function call(path, body, { timeout = 15000, retry = 1 } = {}) {
    const isForm = body instanceof FormData;
    for (let attempt = 0; ; attempt++) {
      let res;
      try {
        res = await fetchImpl(BASE + path, {
          method: 'POST',
          headers: { 'api-subscription-key': apiKey, ...(isForm ? {} : { 'Content-Type': 'application/json' }) },
          body: isForm ? body : JSON.stringify(body),
          signal: AbortSignal.timeout(timeout),
        });
      } catch (err) {
        if (attempt < retry) continue;
        throw new SarvamError(0, path, err.message);
      }
      if (res.ok) return res.json();
      const detail = (await res.text()).slice(0, 300);
      // 4xx answers (bad key, no credits, bad input) will not improve on a retry.
      if (attempt < retry && (res.status === 429 || res.status >= 500)) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      throw new SarvamError(res.status, path, detail);
    }
  }

  return {
    async transcribe(audio, mime, lang) {
      const form = new FormData();
      const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : mime.includes('wav') ? 'wav' : mime.includes('mpeg') ? 'mp3' : 'webm';
      form.append('file', new Blob([audio], { type: mime.split(';')[0] }), `speech.${ext}`);
      form.append('model', 'saaras:v4');
      form.append('mode', 'transcribe');
      form.append('language_code', lang);
      return (await call('/speech-to-text', form)).transcript?.trim() ?? '';
    },

    async translate(text, from, to, gender) {
      if (from === to) return text;
      const out = await call('/translate', {
        input: text.slice(0, 1000),
        source_language_code: from,
        target_language_code: to,
        model: 'mayura:v1',
        mode: 'modern-colloquial',
        ...(gender ? { speaker_gender: gender === 'female' ? 'Female' : 'Male' } : {}),
      });
      return out.translated_text;
    },

    async speak(text, lang, speaker, { pace = 1 } = {}) {
      const out = await call('/text-to-speech', {
        text: text.slice(0, 2500),
        language_code: lang,
        speaker,
        model: 'bulbul:v4-flash',
        output_audio_codec: 'mp3',
        speech_sample_rate: 24000,
        pace,
      });
      return out.audios[0];
    },

    // Returns the probability that a message is not safe to pass on to strangers.
    async unsafe(text) {
      const out = await call('/v2/systemone', {
        model: 'sarvam-prism',
        state: text,
        questions: {
          unsafe: {
            type: 'noul',
            instructions: 'Someone said this to strangers in a friendly party game, in an Indian language or English. Should it be blocked?',
            criteria: {
              true: 'It has sexual content, a threat, hate or abuse aimed at a person or community, or shares or asks for a phone number, address, social media handle or money',
              false: 'It is ordinary conversation, a joke, teasing, an accusation of lying in the game, or a personal story',
            },
          },
        },
      }, { timeout: 8000 });
      return out.answers.unsafe.noul;
    },

    async chat(system, user) {
      const out = await call('/v2/chat/completions', {
        model: 'sarvam-105b-conversations',
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        temperature: 0.8,
        max_tokens: 400,
      }, { timeout: 9000, retry: 0 });
      return (out.choices?.[0]?.message?.content ?? '').replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();
    },
  };
}

// Stands in for Sarvam so the game can be played and tested without a key.
export function createMockSarvam({ delay = 0 } = {}) {
  const wait = () => new Promise((r) => setTimeout(r, delay));
  return {
    mock: true,
    async transcribe(audio) { await wait(); return `(${audio.length} bytes of speech)`; },
    async translate(text, from, to) { await wait(); return from === to ? text : `[${to.slice(0, 2)}] ${text}`; },
    async speak() { await wait(); return null; },
    async unsafe(text) { await wait(); return /blockme/i.test(text) ? 0.95 : 0.02; },
    async chat() { await wait(); return 'Why so quiet? I have seen goods trains with more gossip.'; },
  };
}
