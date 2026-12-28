// The live half of the game on Vercel. The page itself is served from `dist`, see tools/build.js.
import { createApp } from '../server/app.js';
import { createReviews } from '../server/reviews.js';
import { createSarvam } from '../server/sarvam.js';

const key = process.env.SARVAM_API_KEY?.trim() ?? '';
if (!key) console.error('SARVAM_API_KEY is missing. Add it to the project on Vercel and deploy again.');
const { http } = createApp({
  sarvam: createSarvam(key),
  path: null, // Vercel sends only /ws here
  secret: key || undefined,
  swapAfter: 200_000, // Vercel's free plan ends every connection after 300 seconds
  maxPerDay: Number(process.env.MAX_MESSAGES_PER_DAY) || 1000,
  reviews: createReviews({ key: process.env.NOTION_API_KEY?.trim(), database: process.env.NOTION_REVIEWS_ID?.trim() }),
  log: (...args) => console.log(...args),
});
export default http;
