// Builds departures.svg, the split-flap board at the top of the profile README.
// Run: node scripts/build-board.mjs
import { readFile, writeFile } from 'node:fs/promises';

const FEED = 'https://steekam.me/feed.xml';
const root = new URL('..', import.meta.url);

const rows = [
  { time: '09:00', dest: 'YOUR PRODUCT', gate: '/WORK', status: 'BOARDING', tone: 'go', blink: true },
  { time: '10:30', dest: 'FIELD NOTES', gate: 'HOME', status: 'ON TIME', tone: 'plain', feed: true },
  { time: '13:45', dest: 'THE CV', gate: 'PDF', status: 'ON TIME', tone: 'plain' },
  { time: 'SAT', dest: 'THE TRAILHEAD', gate: 'OUT', status: 'GONE HIKING', tone: 'away' },
  { time: 'FRI', dest: 'MOVIE NIGHT', gate: 'SOFA', status: 'DELAYED', tone: 'late' },
];
const columns = [
  { key: 'time', label: 'Time', chars: 5 },
  { key: 'dest', label: 'Destination', chars: 13 },
  { key: 'gate', label: 'Gate', chars: 5 },
  { key: 'status', label: 'Remarks', chars: 11 },
];
const tones = { plain: '#f2ede2', go: '#5fe08f', away: '#82c8ff', late: '#ffb02e' };

const PAD = 34, CW = 23, CH = 38, GAP = 3, COL_GAP = 20, ROW_H = CH + 12;
const TOP = 112, FLIPS = 6, STEP = 0.075;
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const H = TOP + rows.length * ROW_H + 66;

async function latestPost() {
  try {
    const xml = await (await fetch(FEED)).text();
    const date = xml.match(/<item>[\s\S]*?<pubDate>([^<]+)<\/pubDate>/)?.[1];
    return date ? new Date(date) : null;
  } catch {
    return null;
  }
}

const published = await latestPost();
if (published && Date.now() - published.getTime() < 14 * 864e5) {
  const row = rows.find((r) => r.feed);
  row.status = `NEW ${published.getUTCDate()} ${published.toLocaleString('en', { month: 'short', timeZone: 'UTC' }).toUpperCase()}`;
  row.tone = 'go';
}

const font = async (file) => (await readFile(new URL(`fonts/${file}`, root))).toString('base64');
const [flapFont, labelFont] = await Promise.all([font('flap.woff'), font('label.woff')]);

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/'/g, '&#39;');

function build() {
const W = PAD * 2 + columns.reduce((w, col) => w + col.chars * (CW + GAP) - GAP, 0) + COL_GAP * (columns.length - 1);
const colX = [];
columns.reduce((x, col) => (colX.push(x), x + col.chars * (CW + GAP) - GAP + COL_GAP), PAD);

function cell(ch, x, y, delay, color, blink) {
  const layers = [''];
  for (let i = 1; i < FLIPS - 1; i++) layers.push(GLYPHS[Math.floor(rand() * GLYPHS.length)]);
  layers.push(ch.trim());
  const letters = layers
    .map((c, i) => (c ? `<text class="l${i}${i === FLIPS - 1 && blink ? ' bl' : ''}" x="${CW / 2}" y="${CH / 2 + 11}" fill="${i === FLIPS - 1 ? color : '#d8d3c8'}">${esc(c)}</text>` : ''))
    .join('');
  return `<g transform="translate(${x} ${y})" style="--d:${delay.toFixed(2)}s"><use href="#tile"/>${letters}<rect class="fl" width="${CW}" height="${CH / 2}" rx="3" fill="url(#flap)"/><rect class="sh" y="${CH / 2}" width="${CW}" height="${CH / 2}" fill="#000"/><use href="#hinge"/></g>`;
}

const cells = rows
  .flatMap((row, r) =>
    columns.flatMap((col, c) =>
      [...row[col.key].padEnd(col.chars)].map((ch, i) => {
        const delay = 0.3 + r * 0.22 + c * 0.1 + i * 0.04 + rand() * 0.12;
        return cell(ch, colX[c] + i * (CW + GAP), TOP + r * ROW_H, delay, col.key === 'status' ? tones[row.tone] : tones.plain, col.key === 'status' && row.blink);
      }),
    ),
  )
  .join('\n');

const span = FLIPS * STEP;
const layerKeyframes = Array.from({ length: FLIPS }, (_, k) => {
  const on = ((k / FLIPS) * 100).toFixed(2), off = (((k + 1) / FLIPS) * 100).toFixed(2);
  return k === FLIPS - 1
    ? `@keyframes l${k}{0%{opacity:0}${on}%{opacity:1}100%{opacity:1}}`
    : `@keyframes l${k}{0%{opacity:${k === 0 ? 1 : 0}}${k === 0 ? '' : `${on}%{opacity:1}`}${off}%{opacity:0}100%{opacity:0}}`;
}).join('');
const layerRules = Array.from({ length: FLIPS }, (_, k) => `.l${k}{opacity:${k === 0 ? 1 : 0};animation:l${k} ${span}s steps(1,end) var(--d) both}`).join('');
const settle = (Math.max(...rows.map((_, r) => 0.3 + r * 0.22)) + 2).toFixed(2);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t">
<title id="t">${esc(describe())}</title>
<defs>
<style>
@font-face{font-family:Flap;src:url(data:font/woff;base64,${flapFont}) format('woff')}
@font-face{font-family:Label;src:url(data:font/woff;base64,${labelFont}) format('woff')}
.f text{font-family:Flap,'Barlow Condensed','Arial Narrow',sans-serif;font-weight:600;font-size:31px;text-anchor:middle}
.lb{font-family:Label,"Barlow",system-ui,sans-serif;font-weight:600;text-anchor:start}
${layerKeyframes}${layerRules}
.fl{transform-origin:0 ${CH / 2}px;transform:scaleY(0);animation:fl ${STEP}s ease-in var(--d) ${FLIPS - 1} forwards}
@keyframes fl{0%{transform:scaleY(1)}100%{transform:scaleY(0)}}
.sh{opacity:0;animation:sh ${STEP}s ease-out var(--d) ${FLIPS - 1} forwards}
@keyframes sh{0%{opacity:.45}100%{opacity:0}}
.bl{animation:l${FLIPS - 1} ${span}s steps(1,end) var(--d) both,bl 1.6s ease-in-out ${settle}s 3}
@keyframes bl{0%,60%{opacity:1}75%,90%{opacity:.25}100%{opacity:1}}
@media (prefers-reduced-motion:reduce){[class^=l],.fl,.sh,.bl{animation:none}.l0,.l1,.l2,.l3,.l4{opacity:0}.l${FLIPS - 1}{opacity:1}}
</style>
<linearGradient id="top" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#303034"/><stop offset="1" stop-color="#232326"/></linearGradient>
<linearGradient id="bot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1b1e"/><stop offset="1" stop-color="#141416"/></linearGradient>
<linearGradient id="flap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3b40"/><stop offset="1" stop-color="#28282c"/></linearGradient>
<linearGradient id="case" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#151517"/><stop offset="1" stop-color="#0b0b0c"/></linearGradient>
<g id="tile"><rect width="${CW}" height="${CH}" rx="3" fill="url(#bot)"/><rect width="${CW}" height="${CH / 2}" rx="3" fill="url(#top)"/></g>
<g id="hinge"><rect y="${CH / 2 - 0.75}" width="${CW}" height="1.5" fill="#050505"/><rect x="-1" y="${CH / 2 - 3}" width="2.5" height="5" rx="1" fill="#3a3a3f"/><rect x="${CW - 1.5}" y="${CH / 2 - 3}" width="2.5" height="5" rx="1" fill="#3a3a3f"/></g>
</defs>
<rect width="${W}" height="${H}" rx="16" fill="url(#case)"/>
<rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="12" fill="none" stroke="#26262a"/>
<g transform="translate(${PAD} 30)">
<path d="M3 21l1.6-1.4 6 .8 6.2-6.3-9.5-5.6L9 6.9l11.6 3.3 4.5-4.6c1-1 2.6-1.1 3.3-.4.7.7.6 2.3-.4 3.3l-4.6 4.5 3.3 11.6-1.6 1.7-5.6-9.5-6.3 6.2.8 6-1.4 1.6-2.7-4.8z" fill="#ffcf3f" transform="scale(1.05)"/>
<text class="lb" x="42" y="24" font-size="28" fill="#ffcf3f">Departures<tspan dx="14" font-size="21" fill="#7d7b75">Kuondoka</tspan></text>
</g>
<text class="lb" x="${W - PAD}" y="54" font-size="21" fill="#8d8a83" style="text-anchor:end">Terminal steekam.me</text>
${columns.map((col, c) => `<text class="lb" x="${colX[c]}" y="${TOP - 14}" font-size="19" fill="#8d8a83">${col.label}</text>`).join('')}
<rect x="${PAD}" y="${TOP - 8}" width="${W - PAD * 2}" height="1" fill="#26262a"/>
<g class="f">
${cells}
</g>
<rect x="${PAD}" y="${H - 50}" width="${W - PAD * 2}" height="1" fill="#26262a"/>
<text class="lb" x="${PAD}" y="${H - 22}" font-size="21" fill="#c9c5bb">Stephen Wanyee<tspan fill="#7d7b75">  ·  Product engineer</tspan></text>
<text class="lb" x="${W - PAD}" y="${H - 22}" font-size="21" fill="#7d7b75" style="text-anchor:end">All flights depart from <tspan fill="#ffcf3f">steekam.me</tspan></text>
</svg>
`;

  return svg;
}

function describe() {
  const dest = (s) => (s.charAt(0) + s.slice(1).toLowerCase()).replace(/\bcv\b/, 'CV');
  return `Departures board. ${rows.map((r) => `${dest(r.dest)}, ${r.status.toLowerCase()}`).join('. ')}. All flights depart from steekam.me.`;
}

const svg = build();
await writeFile(new URL('departures.svg', root), svg);
console.log(`departures.svg: ${(svg.length / 1024).toFixed(0)} KB`);
const readme = new URL('README.md', root);
const text = await readFile(readme, 'utf8');
await writeFile(readme, text.replace(/(<img src="\.\/departures\.svg"[^>]*alt=")[^"]*"/, `$1${describe()}"`));
console.log(`Field notes: ${rows[1].status}`);
console.log(describe());
