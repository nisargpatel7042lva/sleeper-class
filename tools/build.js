// Copies every file the browser needs into `dist`, exactly as the local server sends it.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { FILES, load } from '../server/files.js';

const out = new URL('../dist/', import.meta.url);
await rm(out, { recursive: true, force: true });
await Promise.all(Object.entries(FILES).map(async ([path, [url]]) => {
  const to = new URL(path === '/' ? 'index.html' : path.slice(1), out);
  await mkdir(new URL('./', to), { recursive: true });
  await writeFile(to, (await load(url)).body);
}));
console.log(`${Object.keys(FILES).length} files in dist`);
