// Mobile internet on a train, or anywhere in India, drops now and then. Downloads are tried again before giving up.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function again(job, times = 7) {
  for (let i = 1; ; i++) {
    try { return await job(); } catch (err) { if (i >= times) throw err; await wait(Math.min(8000, 400 * 2 ** i)); }
  }
}
export const download = (url) => again(async () => { const r = await fetch(url); if (!r.ok) throw new Error(`${url} ${r.status}`); return r; });
