// Keeps the reviews of the players in a Notion database. Each review becomes one row.
const text = (content) => [{ text: { content: String(content).slice(0, 2000) } }];

/** Without a Notion key there is nowhere to keep reviews, and the game does not ask for them. */
export function createReviews({ key, database, fetch = globalThis.fetch, wait = 1200 }) {
  if (!key || !database) return null;
  const add = (properties) => fetch('https://api.notion.com/v1/pages', {
    method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'notion-version': '2026-12-01' },
    body: JSON.stringify({ parent: { type: 'data_source_id', data_source_id: database }, properties }),
  });
  return {
    async save({ name, stars, words, english, language, solved, score, story, device }) {
      const row = {
        Player: { title: text(name) }, Stars: { number: stars }, Language: { select: { name: language } }, Solved: { checkbox: solved }, Score: { number: score }, Story: { rich_text: text(story) }, Device: { select: { name: device } },
        ...(words ? { Review: { rich_text: text(words) } } : {}), ...(english ? { 'In English': { rich_text: text(english) } } : {}),
      };
      let res = await add(row);
      if (res.status === 429 || res.status >= 500) { await new Promise((r) => setTimeout(r, wait)); res = await add(row); }
      if (!res.ok) { const why = await res.json().catch(() => null); throw new Error(`Notion returned ${res.status} ${String(why?.message ?? '').slice(0, 300)}`.trim()); }
    },
  };
}
