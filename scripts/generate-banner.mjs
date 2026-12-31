#!/usr/bin/env node
// Generates assets/banner.svg and assets/divider.svg for the profile README.
// Theme: pixel outer space. Everything is plain SVG + CSS, no external assets.
// Run: node scripts/generate-banner.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pixelTextRects, textWidth } from './lib/pixel-font.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'assets');
mkdirSync(ASSETS, { recursive: true });

// ---------- palette ----------
const C = {
  bgTop: '#050816',
  bgBottom: '#0C1230',
  border: '#2B3A7A',
  cyan: '#5EEAD4',
  cyanBright: '#22D3EE',
  sky: '#7DD3FC',
  pink: '#F472B6',
  pinkSoft: '#F9A8D4',
  purple: '#A78BFA',
  purpleDeep: '#7C3AED',
  yellow: '#FDE047',
  yellowSoft: '#FEF08A',
  white: '#F8FAFC',
  muted: '#94A3B8',
};

// ---------- helpers ----------
// Deterministic PRNG (seeded with the NIM in the repo names) so every run gives the same sky.
function mulberry32(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(((n >> 16) & 255) * factor);
  const g = clamp(((n >> 8) & 255) * factor);
  const b = clamp((n & 255) * factor);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1).toUpperCase()}`;
}

// Draw a character-map sprite as merged pixel rects. '.' is transparent.
function sprite(rows, x, y, cell, palette, attrs = '') {
  const parts = [];
  rows.forEach((row, ry) => {
    let rx = 0;
    while (rx < row.length) {
      const ch = row[rx];
      if (ch === '.' || !palette[ch]) {
        rx += 1;
        continue;
      }
      let run = 1;
      while (rx + run < row.length && row[rx + run] === ch) run += 1;
      parts.push(
        `<rect x="${x + rx * cell}" y="${y + ry * cell}" width="${run * cell}" height="${cell}" fill="${palette[ch]}"/>`,
      );
      rx += run;
    }
  });
  return `<g${attrs ? ` ${attrs}` : ''}>${parts.join('')}</g>`;
}

// Blocky planet: 5px blocks inside a circle, banded colours + top-left lighting + craters.
function pixelPlanet({ cx, cy, r, cell, bands, craters = [] }) {
  const parts = [];
  const startX = Math.floor((cx - r) / cell) * cell;
  const startY = Math.floor((cy - r) / cell) * cell;
  for (let y = startY; y < cy + r; y += cell) {
    for (let x = startX; x < cx + r; x += cell) {
      const dx = x + cell / 2 - cx;
      const dy = y + cell / 2 - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > r + cell * 0.25) continue;
      const nx = dx / r;
      const ny = dy / r;
      const band = Math.max(0, Math.min(bands.length - 1, Math.floor(((ny + 1) / 2) * bands.length)));
      let f = 0.88 + 0.34 * -(nx * 0.55 + ny * 0.65);
      for (const [ccx, ccy, ccr, cf = 0.8] of craters) {
        if ((nx - ccx) ** 2 + (ny - ccy) ** 2 <= ccr ** 2) f *= cf;
      }
      if (dist > r - cell * 1.2 && nx + ny < -0.55) f *= 1.14;
      parts.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${shade(bands[band], f)}"/>`);
    }
  }
  return parts.join('');
}

// Pixel ring built from 96 blocks along an ellipse; split into back/front halves.
function ringBlocks(cx, cy, a, b, angleDeg, cell) {
  const theta = (angleDeg * Math.PI) / 180;
  const back = [];
  const front = [];
  const count = 96;
  for (let i = 0; i < count; i += 1) {
    const t = (i / count) * Math.PI * 2;
    const ex = a * Math.cos(t);
    const ey = b * Math.sin(t);
    const rx = ex * Math.cos(theta) - ey * Math.sin(theta);
    const ry = ex * Math.sin(theta) + ey * Math.cos(theta);
    const px = Math.round((cx + rx - cell / 2) * 2) / 2;
    const py = Math.round((cy + ry - cell / 2) * 2) / 2;
    const isFront = ry >= 0;
    let color;
    if (isFront) color = i % 6 === 0 ? C.pink : i % 9 === 0 ? C.yellowSoft : C.yellow;
    else color = i % 5 === 0 ? '#A16207' : '#854D0E';
    const rect = `<rect x="${px}" y="${py}" width="${cell}" height="${cell}" fill="${color}"/>`;
    (isFront ? front : back).push(rect);
  }
  return { back: back.join(''), front: front.join('') };
}

// ---------- scene ----------
const W = 1200;
const H = 340;
const rand = mulberry32(223040149);

// Stars (twinkling pixels)
const starColors = [C.white, C.white, C.white, C.cyan, C.yellow, C.pink, C.purple];
let stars = '';
for (let i = 0; i < 110; i += 1) {
  const x = Math.round((24 + rand() * (W - 48)) / 2) * 2;
  const y = Math.round((24 + rand() * (H - 48)) / 2) * 2;
  // keep the headline readable and the rocket silhouette clean
  if (x > 236 && x < 964 && y > 80 && y < 236) continue;
  if (x > 66 && x < 206 && y > 62 && y < 248) continue;
  const size = 2 + Math.floor(rand() * 3);
  const color = starColors[Math.floor(rand() * starColors.length)];
  const twinkle = rand() < 0.55;
  const delay = (-rand() * 4).toFixed(2);
  const dur = (2.4 + rand() * 2.4).toFixed(2);
  const anim = twinkle ? ` class="tw" style="animation-delay:${delay}s;animation-duration:${dur}s"` : '';
  stars += `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${color}"${anim}/>`;
}

// Sparkles (pixel diamonds)
function sparkle(cx, cy, cell, color, delay, dur) {
  const map = ['00100', '01110', '11111', '01110', '00100'];
  return sprite(map, cx - 2 * cell, cy - 2 * cell, cell, { 1: color }, `class="tw" style="animation-delay:${delay}s;animation-duration:${dur}s"`);
}
const sparkles =
  sparkle(226, 70, 3, C.yellow, -0.4, 2.8) +
  sparkle(968, 140, 3, C.cyan, -1.6, 3.1) +
  sparkle(214, 256, 2, C.pink, -2.2, 3.4) +
  sparkle(950, 68, 2, C.white, -0.9, 2.6);

// Tiny shooting star (top-left)
let shooting = '';
for (let k = 0; k < 6; k += 1) {
  shooting += `<rect x="${104 + k * 7}" y="${46 + k * 4}" width="4" height="4" fill="${C.white}" opacity="${(0.12 + k * 0.16).toFixed(2)}"/>`;
}
shooting += `<rect x="${104 + 6 * 7}" y="${46 + 6 * 4}" width="6" height="6" fill="${C.cyanBright}"/>`;

// Small cratered moon (top-right)
const moon = pixelPlanet({
  cx: 1002,
  cy: 62,
  r: 20,
  cell: 4,
  bands: ['#F8FAFC', '#E2E8F0', '#CBD5E1', '#94A3B8'],
  craters: [
    [-0.3, -0.2, 0.3],
    [0.35, 0.25, 0.24],
    [-0.05, 0.5, 0.18],
    [0.22, -0.45, 0.15],
  ],
});

// Big ringed planet (bottom-right, slightly cropped by the frame)
const planetCx = 1066;
const planetCy = 268;
const planetR = 80;
const ring = ringBlocks(planetCx, planetCy, 136, 26, -16, 5);
const planet = pixelPlanet({
  cx: planetCx,
  cy: planetCy,
  r: planetR,
  cell: 5,
  bands: ['#EDE9FE', '#DDD6FE', '#C4B5FD', '#A78BFA', '#8B5CF6', '#7C3AED'],
  craters: [
    [-0.32, -0.3, 0.17],
    [0.12, -0.05, 0.2],
    [-0.05, 0.42, 0.13],
    [0.45, -0.36, 0.1],
    [-0.55, 0.18, 0.08],
  ],
});

// Rocket sprite (13 x 17 cells, 6px cells)
const ROCKET_X = 92;
const ROCKET_Y = 92;
const ROCKET_CELL = 6;
const rocketMap = [
  '......RR.....',
  '.....RRRR....',
  '.....RRRR....',
  '....WWWWWW...',
  '....WWCLWW...',
  '....WWCCWW...',
  '....WWCCWW...',
  '....WWCCWW...',
  '...WWWWWWWW..',
  '...WWWWWWWW..',
  '.RWWWWWWWWWR.',
  '.RWWWWWWWWWR.',
  'RRWWWWWWWWWRR',
  'RRWWWWWWWWWRR',
  '.RWWWWWWWWWR.',
  '..WWWWWWWWW..',
  '....GGGGGG...',
];
const rocket = sprite(rocketMap, ROCKET_X, ROCKET_Y, ROCKET_CELL, {
  R: C.pink,
  W: C.white,
  G: '#94A3B8',
  C: C.cyanBright,
  L: '#A5F3FC',
});

// Flame (rows below the nozzle, aligned with rocket columns 4..9)
const flameMap = [
  '....OOYYOO...',
  '.....OYYO....',
  '......YY.....',
];
const flame = sprite(flameMap, ROCKET_X, ROCKET_Y + 17 * ROCKET_CELL, ROCKET_CELL, {
  O: '#FB923C',
  Y: C.yellow,
}, 'class="flame"');

// HUD corner brackets
const brackets = [
  [20, 20, 28, 4],
  [20, 20, 4, 28],
  [W - 48, 20, 28, 4],
  [W - 24, 20, 4, 28],
  [20, H - 24, 28, 4],
  [20, H - 48, 4, 28],
  [W - 48, H - 24, 28, 4],
  [W - 24, H - 48, 4, 28],
].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.cyanBright}" opacity="0.75"/>`).join('');

// Title: PEBRY (yellow) ANDRIAN (cyan), purple drop shadow
const titleScale = 9;
const titleY = 94;
const titleText = 'PEBRY ANDRIAN';
const titleX = Math.round((W - textWidth(titleText, titleScale)) / 2);
const titleShadow = pixelTextRects(titleText, titleX + 6, titleY + 6, titleScale, C.purpleDeep, { opacity: 0.9 });
const titleMain =
  pixelTextRects('PEBRY', titleX, titleY, titleScale, C.yellow) +
  pixelTextRects('ANDRIAN', titleX + 36 * titleScale, titleY, titleScale, C.cyan);

// Subtitle: FULL-STACK DEVELOPER • BANDUNG, ID (extra tracking so it spans like the title)
const subScale = 3;
const subTracking = 1;
const subAdvance = 6 + subTracking;
const subY = 198;
const subSegments = [
  ['FULL-STACK DEVELOPER', C.sky],
  [' • ', C.yellow],
  ['BANDUNG, ID', C.pinkSoft],
];
const subChars = subSegments.reduce((n, [text]) => n + text.length, 0);
const subW = (subChars * subAdvance - (1 + subTracking)) * subScale;
let subCursor = Math.round((W - subW) / 2);
let subtitle = '';
for (const [text, color] of subSegments) {
  subtitle += pixelTextRects(text, subCursor, subY, subScale, color, { tracking: subTracking });
  subCursor += text.length * subAdvance * subScale;
}

const banner = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="bannerTitle bannerDesc" shape-rendering="crispEdges">
  <title id="bannerTitle">Pebry Andrian Jr — pixel outer space banner</title>
  <desc id="bannerDesc">Pixel art outer space with a rocket, twinkling stars, a small moon and a ringed planet. Text: Pebry Andrian, Full-Stack Developer, Bandung, ID.</desc>
  <style>
    .tw { animation: twinkle 3s ease-in-out infinite; }
    .rocket-group { animation: bob 2.4s steps(3, end) infinite alternate; }
    .flame { transform-box: view-box; transform-origin: 131px 194px; animation: flame 0.42s linear infinite; }
    @keyframes twinkle { 0%, 100% { opacity: 1; } 50% { opacity: 0.18; } }
    @keyframes bob { from { transform: translateY(0); } to { transform: translateY(-9px); } }
    @keyframes flame { 0%, 49% { transform: scaleY(1); } 50%, 100% { transform: scaleY(0.58); } }
    @media (prefers-reduced-motion: reduce) { .tw, .rocket-group, .flame { animation: none; } }
  </style>
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${C.bgTop}"/>
      <stop offset="1" stop-color="${C.bgBottom}"/>
    </linearGradient>
    <radialGradient id="glowCyan" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#22D3EE" stop-opacity="0.18"/>
      <stop offset="1" stop-color="#22D3EE" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowPurple" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#7C3AED" stop-opacity="0.4"/>
      <stop offset="1" stop-color="#7C3AED" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="frame">
      <rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="18"/>
    </clipPath>
  </defs>
  <g clip-path="url(#frame)">
    <rect x="2" y="2" width="${W - 4}" height="${H - 4}" fill="url(#sky)"/>
    <rect x="2" y="2" width="${W - 4}" height="${H - 4}" fill="url(#glowCyan)"/>
    <ellipse cx="1050" cy="285" rx="310" ry="230" fill="url(#glowPurple)"/>
    ${stars}
    ${shooting}
    ${sparkles}
    ${moon}
    ${ring.back}
    ${planet}
    ${ring.front}
    <g class="rocket-group">${rocket}${flame}</g>
    ${brackets}
    ${titleShadow}
    ${titleMain}
    ${subtitle}
  </g>
  <rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="18" fill="none" stroke="${C.border}" stroke-width="4"/>
</svg>
`;

// ---------- divider ----------
function buildDivider() {
  const w = 800;
  const h = 24;
  const cx = w / 2;
  const parts = [];
  for (let x = 0; x + 8 <= w; x += 16) {
    const d = Math.abs(x + 4 - cx);
    if (d < 40) continue;
    const opacity = Math.max(0.22, 1 - (d / (w / 2)) * 0.82).toFixed(2);
    parts.push(`<rect x="${x}" y="10" width="8" height="4" fill="${C.border}" opacity="${opacity}"/>`);
  }
  parts.push(sprite(['00100', '01110', '11111', '01110', '00100'], cx - 10, 2, 4, { 1: C.yellow }));
  parts.push(`<rect x="${cx - 30}" y="8" width="6" height="6" fill="${C.cyan}"/>`);
  parts.push(`<rect x="${cx + 24}" y="8" width="6" height="6" fill="${C.pink}"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true" shape-rendering="crispEdges">${parts.join('')}</svg>\n`;
}

writeFileSync(join(ASSETS, 'banner.svg'), banner, 'utf8');
writeFileSync(join(ASSETS, 'divider.svg'), buildDivider(), 'utf8');
console.log('Wrote assets/banner.svg and assets/divider.svg');
