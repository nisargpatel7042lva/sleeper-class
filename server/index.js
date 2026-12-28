import { createApp } from './app.js';
import { serveFile } from './files.js';
import { createReviews } from './reviews.js';
import { createMockSarvam, createSarvam } from './sarvam.js';

const mock = process.argv.includes('--mock');
const key = process.env.SARVAM_API_KEY?.trim();
if (!mock && !key) {
  console.error('SARVAM_API_KEY is missing. Copy .env.example to .env and paste your key, or run "npm run mock" to play without one.');
  process.exit(1);
}
const port = Number(process.env.PORT) || 3000;
const { http } = createApp({
  sarvam: mock ? createMockSarvam({ delay: 300 }) : createSarvam(key),
  serve: serveFile,
  secret: key, // so that rides survive a restart
  maxPerDay: Number(process.env.MAX_MESSAGES_PER_DAY) || 1000,
  reviews: createReviews({ key: process.env.NOTION_API_KEY?.trim(), database: process.env.NOTION_REVIEWS_ID?.trim() }),
  log: (...args) => console.log(new Date().toISOString().slice(11, 19), ...args),
});
http.listen(port, () => console.log(`Sleeper Class is at http://localhost:${port}${mock ? ' (mock mode: no real translation or voice)' : ''}`));
