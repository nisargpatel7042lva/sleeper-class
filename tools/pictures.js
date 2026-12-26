// Draws the train that runs along the top of the screen, and the land it runs through.
// 10 units are one metre. Run `node tools/pictures.js` after changing something.
import { writeFile } from 'node:fs/promises';

const r = (x, y, w, h, fill, more = '') => `<rect x="${+x.toFixed(2)}" y="${+y.toFixed(2)}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i)).join('');
let seed = 7; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const file = (name, w, h, body) => writeFile(new URL(`../public/pictures/${name}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>\n`);

// ---- the train ----
const RAIL = 56; // where the wheels touch
const wheel = (x, size = 4.6) => `<g transform="translate(${x} ${RAIL - size})"><circle r="${size}" fill="#1b1d20"/><circle r="${size}" fill="none" stroke="#9aa2a8" stroke-width=".9"/><g><path d="M0-${size - 1.2}V${size - 1.2}M-${size - 1.2} 0H${size - 1.2}" stroke="#6d757b" stroke-width="1"/><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur=".42s" repeatCount="indefinite"/></g><circle r="1.5" fill="#b9c0c4"/></g>`;
const bogie = (x, wheels, gap) => {
  const w = (wheels - 1) * gap;
  return r(x - w / 2 - 6, 45, w + 12, 3.4, 'url(#steel)', 'rx="1.2"') + many(wheels, (i) => wheel(x - w / 2 + i * gap))
    + many(wheels, (i) => r(x - w / 2 + i * gap - 2.6, 45.5, 5.2, 4.6, '#3a3f44', 'rx="1"')) + many(wheels - 1, (i) => many(3, (k) => r(x - w / 2 + (i + 0.5) * gap - 3 + k * 2.2, 46.5, 1.1, 5, '#868e94')));
};
const LEN = 213;
function coach(x, name) {
  const windows = many(18, (i) => {
    const at = x + 26 + i * 9.05; const lit = chance(); const glow = lit > 0.82 ? '#3b4650' : lit > 0.45 ? 'url(#lamp)' : 'url(#dim)';
    return r(at, 19.5, 6.6, 9, '#0d1826', 'rx=".9"') + r(at + 0.7, 20.2, 5.2, 7.6, glow, 'rx=".5"') + many(4, (k) => r(at + 0.7, 21.6 + k * 1.6, 5.2, 0.35, '#1a2430'))
      + (lit > 0.45 && lit < 0.6 ? `<path d="M${at + 1.8} 27.8c0-2.4.5-2.9 1.3-3.1a1.3 1.3 0 1 1 1 0c.9.2 1.4.8 1.4 3.1z" fill="#2a1b12"/>` : '');
  });
  const door = (at) => r(at, 17.5, 9, 23, '#122844', 'rx=".6"') + r(at + 0.8, 18.3, 7.4, 22.2, '#24528a') + r(at + 2.2, 20, 4.6, 7, 'url(#lamp)', 'rx=".5"') + r(at - 1.3, 21, 0.8, 16, '#d9d3bd') + r(at + 9.5, 21, 0.8, 16, '#d9d3bd') + r(at + 0.5, 41.6, 8, 1, '#59636b') + r(at + 0.5, 44, 8, 1, '#59636b');
  return `<g>${r(x + 30, 42, 153, 3, '#22262a')}${r(x + 74, 43, 26, 7, 'url(#steel)', 'rx="1"')}${r(x + 106, 43, 34, 6, '#2c3136', 'rx="1"')}${many(5, (i) => r(x + 109 + i * 6.2, 44, 4.4, 4, '#454c52'))}
  ${bogie(x + 32, 2, 29)}${bogie(x + LEN - 32, 2, 29)}
  <path d="M${x + 1} 42V13.5q0-6.5 8-6.8H${x + LEN - 9}q8 .3 8 6.8V42z" fill="url(#blue)"/><path d="M${x + 1} 14.5q0-7.5 8-7.8H${x + LEN - 9}q8 .3 8 7.8z" fill="url(#roof)"/>
  ${many(9, (i) => r(x + 21 + i * 21, 4.7, 5.4, 2.4, '#7b858c', 'rx="1"'))}${r(x + 1, 14.5, LEN - 2, 0.9, '#0f2543')}${r(x + 1, 17, LEN - 2, 13.6, '#6fa0cf')}${r(x + 1, 17, LEN - 2, 0.7, '#e8e2cd')}${r(x + 1, 30, LEN - 2, 0.7, '#e8e2cd')}
  ${windows}${door(x + 6)}${door(x + LEN - 15)}${r(x + 18, 20, 4.4, 4, '#c8d6dc', 'rx=".5"')}${r(x + LEN - 22.4, 20, 4.4, 4, '#c8d6dc', 'rx=".5"')}
  ${r(x + 1, 40.6, LEN - 2, 1.4, '#0d1c33')}<text x="${x + 25}" y="37.6" font-family="Arial,sans-serif" font-weight="700" font-size="6" fill="#f3ead0">${name}</text><text x="${x + LEN / 2}" y="37.4" text-anchor="middle" font-family="Arial,sans-serif" font-size="4.6" letter-spacing=".8" fill="#f3ead0">SLEEPER CLASS</text>
  ${r(x + 1, 30.7, LEN - 2, 9.9, 'url(#shade)')}</g>`;
}
function engine(x) {
  const w = 205;
  return `<g>${r(x + 62, 42, 82, 9, 'url(#steel)', 'rx="2"')}${many(4, (i) => r(x + 67 + i * 19, 44, 15, 5, '#3c4349', 'rx="1"'))}${bogie(x + 37, 3, 19)}${bogie(x + w - 37, 3, 19)}
  <path d="M${x + 3} 43V27l5-14q1.6-4.5 6-4.5H${x + w - 15}q4.5 0 6.3 4.5L${x + w - 2} 27v16z" fill="url(#white)"/>
  <path d="M${x + 3} 37V27.5H${x + w - 2}V37z" fill="url(#red)"/>${r(x + 3, 26.4, w - 5, 1, '#f7f3e6')}${r(x + 3, 37, w - 5, 0.9, '#2a2f34')}${r(x + 14, 6.6, w - 30, 2.6, '#59636b', 'rx="1"')}
  ${many(7, (i) => r(x + 44 + i * 16.6, 13.5, 13, 9.4, '#8f9aa0', 'rx=".6"') + many(5, (k) => r(x + 45 + i * 16.6, 14.8 + k * 1.7, 11, 0.7, '#4c565c')))}
  <path d="M${x + w - 25} 13h9.6l4.5 11.2h-14.1z" fill="#0e1720"/><path d="M${x + w - 24} 14h4l1.8 9.2h-5.8z" fill="#7fb0c8" opacity=".55"/><path d="M${x + 11.5} 13h9.6v11.2H${x + 7.2}z" fill="#0e1720"/>
  ${r(x + w - 36, 13.5, 7.5, 26, '#d8d4c6', 'rx=".6"')}${r(x + w - 34.6, 15, 4.7, 7.4, '#0e1720')}${r(x + 28.5, 13.5, 7.5, 26, '#d8d4c6', 'rx=".6"')}
  <text x="${x + 102}" y="34.6" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="7" letter-spacing="1" fill="#fff6e2">WAP-7 · 30412</text>
  ${r(x + w - 3, 39, 5, 3, '#30363b')}<path d="M${x + w - 14} 43h12l-3 8h-9z" fill="#c9342a"/><circle cx="${x + w - 5.6}" cy="25" r="2.1" fill="#fffbe0"/><circle cx="${x + w - 3.4}" cy="33" r="1.4" fill="#fffbe0"/>
  <g fill="none" stroke="#aab3b8" stroke-width="1.1"><path d="M${x + 48} 7l14-5.4L${x + 50}-5.6"/><path d="M${x + 43}-5.8h15" stroke-width="1.5"/></g>${r(x + 44, 5, 12, 2, '#a9553c')}
  ${r(x + 130, 4.4, 20, 2.6, '#7b858c', 'rx="1"')}</g>`;
}
const N = 4; const GAP = 5; const front = N * (LEN + GAP);
const grad = (id, stops, more = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}" ${more}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`;
await file('train', front + 206, 66, `<defs>${grad('blue', [[0, '#2f66a8'], [0.5, '#24528a'], [1, '#173a68']])}${grad('roof', [[0, '#aab4ba'], [0.55, '#7c878e'], [1, '#4d575e']])}${grad('steel', [[0, '#565e64'], [1, '#23282c']])}${grad('white', [[0, '#fffdf4'], [0.5, '#e9e5d8'], [1, '#b9b5a8']])}${grad('red', [[0, '#e0402f'], [1, '#a9241b']])}${grad('lamp', [[0, '#ffe9a8'], [1, '#f2b04c']])}${grad('dim', [[0, '#c98f45'], [1, '#7e5426']])}${grad('shade', [[0, '#000', 0], [1, '#000', 0.28]])}</defs>
<g transform="translate(0 8)">${many(N, (i) => coach(i * (LEN + GAP), `S${4 + i}`) + r((i + 1) * (LEN + GAP) - GAP - 1.5, 12, GAP + 3, 29, '#17191c') + many(4, (k) => r((i + 1) * (LEN + GAP) - GAP - 1 + k * 1.7, 12, 0.6, 29, '#33383c')))}${engine(front)}</g>`);

// ---- the land, in tiles that repeat ----
const ridge = (w, base, height, bumps) => { const pts = many(w / 10 + 1, (i) => { const a = i * 10 / w * Math.PI * 2; const y = base - height * (0.5 + bumps.reduce((s, [f, k, p]) => s + Math.sin(a * f + p) * k, 0)); return `L${i * 10} ${y.toFixed(1)}`; }); return `M0 60${pts}V60z`; };
await file('hills', 480, 60, `<path d="${ridge(480, 48, 26, [[1, 0.25, 0], [3, 0.16, 1], [7, 0.05, 2]])}" fill="#1b3044"/><path d="${ridge(480, 54, 18, [[2, 0.25, 2], [5, 0.12, 0]])}" fill="#152838"/>${many(9, () => { const x = 20 + chance() * 440; return r(x, 50 + chance() * 4, 1.3, 1.3, '#ffcf7a'); })}`);
const tree = (x, h, tone) => many(6, (i) => { const a = i / 6 * 6.3; return `<circle cx="${(x + Math.cos(a) * h * 0.23).toFixed(1)}" cy="${(60 - h * 0.7 + Math.sin(a) * h * 0.16).toFixed(1)}" r="${(h * (0.17 + chance() * 0.08)).toFixed(1)}" fill="${tone}"/>`; }) + r(x - h * 0.035, 60 - h * 0.55, +(h * 0.07).toFixed(2), +(h * 0.55).toFixed(2), '#0a130f');
const palm = (x, h) => `<path d="M${x} 60q2-${h * 0.5} ${h * 0.08}-${h}" stroke="#0a130f" stroke-width="1.5" fill="none"/>` + many(8, (i) => { const a = -3.5 + i * 0.52; const l = h * 0.34; const px = x + h * 0.08; const py = 60 - h; return `<path d="M${px.toFixed(1)} ${py.toFixed(1)}q${(Math.cos(a) * l * 0.6).toFixed(1)} ${(Math.sin(a) * l * 0.7 - 2).toFixed(1)} ${(Math.cos(a) * l).toFixed(1)} ${(Math.sin(a) * l * 0.4 + 3).toFixed(1)}" stroke="#0e1f17" stroke-width="1.7" fill="none"/>`; });
await file('trees', 360, 60, `<path d="M0 60V54q30-5 60-1t70-2 80 2 70-3 80 4V60z" fill="#0f2019"/>${tree(28, 34, '#12271e')}${palm(70, 44)}${palm(84, 35)}${tree(140, 26, '#10231b')}${tree(162, 38, '#14291f')}<path d="M218 60V47l11-7 11 7V60z" fill="#1c2322"/><rect x="226" y="50" width="5" height="5" fill="#ffc565"/>${tree(262, 30, '#11251c')}${palm(304, 40)}${tree(338, 24, '#12271e')}`);
await file('track', 64, 11, `<rect width="64" height="11" fill="#2b2a28"/>${many(70, () => r(chance() * 63, 4 + chance() * 6.4, 1.1, 0.9, ['#4a4743', '#3b3936', '#5a5650'][Math.floor(chance() * 3)]))}${many(8, (i) => r(i * 8 + 1.6, 4, 4.4, 2.4, '#8b857a'))}<rect width="64" height="1.5" y="2.4" fill="#aeb7bd"/><rect width="64" height=".9" y="3.9" fill="#4e565c"/>`);
await file('wires', 150, 62, `<path d="M0 6.4q75 7 150 0" stroke="#93a0a8" stroke-width=".55" fill="none" opacity=".8"/><path d="M0 14.2h150" stroke="#93a0a8" stroke-width=".55" opacity=".8"/>${many(5, (i) => `<path d="M${25 + i * 25} ${(6.4 + 14 * ((25 + i * 25) / 150) * (1 - (25 + i * 25) / 150)).toFixed(1)}V14.2" stroke="#93a0a8" stroke-width=".35" opacity=".7"/>`)}<path d="M7 62V2M7 5h9M7 14.2l9-7" stroke="#6b777f" stroke-width="1.3" fill="none"/>`);
await file('station', 100, 112, `<defs>${grad('g', [[0, '#ffe3a0', 0.75], [1, '#ffe3a0', 0]])}</defs><path d="M66 22L30 104H98z" fill="url(#g)"/><rect x="10" y="96" width="90" height="16" fill="#6c6a64"/><rect x="10" y="96" width="90" height="3.4" fill="#e9c23f"/><path d="M66 98V18h-9" stroke="#3a444b" stroke-width="3" fill="none"/><rect x="50" y="16" width="14" height="5" rx="2" fill="#fff3c4"/><path d="M24 98V62M52 98V62" stroke="#3a444b" stroke-width="3"/><rect x="17" y="52" width="42" height="20" rx="1.5" fill="#f4c81e" stroke="#2a2410" stroke-width="1.6"/><path d="M23 59h30M27 65h22" stroke="#2a2410" stroke-width="2.6"/><path d="M76 98V46h24M100 40L72 48v4l28-7z" stroke="#2f383e" stroke-width="2.4" fill="#7a3a2c"/>`);
