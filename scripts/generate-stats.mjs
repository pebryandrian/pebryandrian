#!/usr/bin/env node
// Generates assets/stats.svg — a pixel-art "mission telemetry" panel built from live GitHub data.
// The repo's GitHub Action runs this daily and commits the refreshed SVG.
// Run locally: node scripts/generate-stats.mjs
// Set GITHUB_TOKEN to raise the API rate limit (the anonymous limit is fine for a single run).

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pixelTextRects } from './lib/pixel-font.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'assets');
const USERNAME = process.env.PROFILE_USER || 'pebryandrian';
const API = 'https://api.github.com';

const C = {
  bgTop: '#050816',
  bgBottom: '#0C1230',
  border: '#2B3A7A',
  panel: '#111A3A',
  cyan: '#5EEAD4',
  cyanBright: '#22D3EE',
  sky: '#7DD3FC',
  pink: '#F472B6',
  purple: '#A78BFA',
  purpleDeep: '#7C3AED',
  yellow: '#FDE047',
  white: '#F8FAFC',
  text: '#E2E8F0',
  muted: '#94A3B8',
};

const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";

const LANG_ALIASES = { PLpgSQL: 'SQL', TSQL: 'SQL' };
const LANG_COLORS = {
  SQL: '#5EEAD4',
  TypeScript: '#38BDF8',
  JavaScript: '#FDE047',
  PHP: '#A78BFA',
  Java: '#FB923C',
  CSS: '#F472B6',
  HTML: '#FB7185',
  Blade: '#F87171',
  SCSS: '#F472B6',
  Shell: '#4ADE80',
  Vue: '#4ADE80',
  Python: '#4ADE80',
  C: '#94A3B8',
  'C++': '#94A3B8',
  'C#': '#4ADE80',
  Dart: '#38BDF8',
  Kotlin: '#A78BFA',
};
const FALLBACK_COLORS = ['#5EEAD4', '#FDE047', '#F472B6', '#FB923C', '#A78BFA', '#4ADE80', '#38BDF8'];

// ---------- GitHub data ----------
const headers = {
  Accept: 'application/vnd.github+json',
  'User-Agent': `${USERNAME}-pixel-stats`,
  'X-GitHub-Api-Version': '2022-11-28',
};
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function gh(path) {
  const res = await fetch(API + path, { headers });
  if (!res.ok) throw new Error(`GitHub API ${res.status} ${res.statusText} for ${path}`);
  return res.json();
}

async function fetchOwnedRepos() {
  const repos = [];
  for (let page = 1; page <= 10; page += 1) {
    const batch = await gh(`/users/${USERNAME}/repos?per_page=100&page=${page}&type=owner&sort=updated`);
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  return repos.filter((repo) => !repo.fork);
}

async function fetchLanguageBytes(repos) {
  const totals = new Map();
  const queue = [...repos];
  const workers = Array.from({ length: 6 }, async () => {
    while (queue.length) {
      const repo = queue.shift();
      const languages = await gh(`/repos/${USERNAME}/${repo.name}/languages`);
      for (const [rawName, bytes] of Object.entries(languages)) {
        const name = LANG_ALIASES[rawName] ?? rawName;
        totals.set(name, (totals.get(name) || 0) + bytes);
      }
    }
  });
  await Promise.all(workers);
  return [...totals.entries()].sort((a, b) => b[1] - a[1]);
}

const [user, repos] = await Promise.all([gh(`/users/${USERNAME}`), fetchOwnedRepos()]);
const languages = await fetchLanguageBytes(repos);
const totalBytes = languages.reduce((sum, [, bytes]) => sum + bytes, 0) || 1;
const topLanguages = languages.slice(0, 5).map(([name, bytes]) => ({ name, share: bytes / totalBytes }));
const liveDemos = repos.filter((repo) => repo.homepage && repo.homepage.trim()).length;

// ---------- SVG ----------
const W = 900;
const H = 326;
const PAD = 32;

const escapeXml = (value) =>
  String(value).replace(/[<>&"']/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[ch]);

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

const ICONS = {
  repo: [
    '1111100',
    '1111111',
    '1000001',
    '1000001',
    '1000001',
    '1000001',
    '1111111',
  ],
  live: [
    '0001000',
    '0011100',
    '0111110',
    '1111111',
    '0111110',
    '0011100',
    '0001000',
  ],
  person: [
    '0011100',
    '0011100',
    '0011100',
    '0000000',
    '0111110',
    '0111110',
    '1111111',
  ],
};

const tiles = [
  { label: 'PUBLIC REPOS', value: user.public_repos, color: C.cyan, icon: 'repo' },
  { label: 'LIVE DEMOS', value: liveDemos, color: C.yellow, icon: 'live' },
  { label: 'FOLLOWERS', value: user.followers, color: C.pink, icon: 'person' },
  { label: 'FOLLOWING', value: user.following, color: C.purple, icon: 'person' },
];

const parts = [];

// Header
const heading = 'MISSION TELEMETRY';
parts.push(pixelTextRects(heading, PAD + 2, 26, 3, C.purpleDeep, { opacity: 0.9 }));
parts.push(pixelTextRects(heading, PAD, 24, 3, C.cyan));
const synced = `SYNCED ${new Date().toISOString().slice(0, 10)}`;
parts.push(`<rect class="led" x="712" y="33" width="8" height="8" fill="#4ADE80"/>`);
parts.push(
  `<text x="${W - PAD}" y="42" text-anchor="end" fill="${C.muted}" font-family="${MONO}" font-size="11" letter-spacing="1.5">${escapeXml(synced)}</text>`,
);

// Stat tiles
const tileY = 64;
const tileH = 84;
const tileW = 200;
const tileGap = 12;
tiles.forEach((tile, index) => {
  const x = PAD + index * (tileW + tileGap);
  parts.push(
    `<rect x="${x}" y="${tileY}" width="${tileW}" height="${tileH}" rx="10" fill="${C.panel}" stroke="${C.border}" stroke-width="2"/>`,
  );
  parts.push(pixelTextRects(String(tile.value), x + 16, tileY + 16, 5, tile.color));
  parts.push(
    `<text x="${x + 16}" y="${tileY + 70}" fill="${C.muted}" font-family="${MONO}" font-size="11" letter-spacing="1.5">${escapeXml(tile.label)}</text>`,
  );
  parts.push(sprite(ICONS[tile.icon], x + tileW - 16 - 21, tileY + 14, 3, { 1: tile.color }, 'opacity="0.9"'));
});

// Languages
const langHeadingY = 170;
parts.push(pixelTextRects('TOP LANGUAGES', PAD, langHeadingY, 2, C.sky));
parts.push(
  `<text x="212" y="${langHeadingY + 12}" fill="${C.muted}" font-family="${MONO}" font-size="11" letter-spacing="1.2">// BY CODE BYTES · PUBLIC REPOS</text>`,
);

const rowsTop = 198;
const rowH = 23;
const barX = 140;
const barMaxBlocks = 38;
const blockW = 12;
const blockGap = 4;
const blockH = 10;
topLanguages.forEach((lang, index) => {
  const rowTop = rowsTop + index * rowH;
  const color = LANG_COLORS[lang.name] || FALLBACK_COLORS[index % FALLBACK_COLORS.length];
  const blocks = Math.min(barMaxBlocks, Math.max(1, Math.round(lang.share * barMaxBlocks)));
  let bar = '';
  for (let b = 0; b < blocks; b += 1) {
    bar += `<rect x="${barX + b * (blockW + blockGap)}" y="${rowTop + 3}" width="${blockW}" height="${blockH}" fill="${color}"/>`;
  }
  const percent = `${(lang.share * 100).toFixed(1)}%`;
  parts.push(
    `<text x="${PAD}" y="${rowTop + 13}" fill="${C.text}" font-family="${MONO}" font-size="13">${escapeXml(lang.name)}</text>` +
      bar +
      `<text x="${W - PAD}" y="${rowTop + 13}" text-anchor="end" fill="${C.muted}" font-family="${MONO}" font-size="12">${percent}</text>`,
  );
});

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="statsTitle statsDesc" shape-rendering="crispEdges">
  <title id="statsTitle">Mission telemetry — GitHub stats for ${escapeXml(USERNAME)}</title>
  <desc id="statsDesc">Public repos: ${user.public_repos}. Live demos: ${liveDemos}. Followers: ${user.followers}. Following: ${user.following}. Top languages: ${escapeXml(topLanguages.map((l) => `${l.name} ${(l.share * 100).toFixed(1)}%`).join(', '))}.</desc>
  <style>
    .led { animation: blink 1.8s steps(1, end) infinite; }
    @keyframes blink { 0%, 60% { opacity: 1; } 61%, 100% { opacity: 0.25; } }
    @media (prefers-reduced-motion: reduce) { .led { animation: none; } }
  </style>
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${C.bgTop}"/>
      <stop offset="1" stop-color="${C.bgBottom}"/>
    </linearGradient>
    <radialGradient id="glowPurple" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#7C3AED" stop-opacity="0.32"/>
      <stop offset="1" stop-color="#7C3AED" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="frame">
      <rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="18"/>
    </clipPath>
  </defs>
  <g clip-path="url(#frame)">
    <rect x="2" y="2" width="${W - 4}" height="${H - 4}" fill="url(#sky)"/>
    <ellipse cx="820" cy="40" rx="320" ry="200" fill="url(#glowPurple)"/>
    ${parts.join('\n    ')}
  </g>
  <rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="18" fill="none" stroke="${C.border}" stroke-width="4"/>
</svg>
`;

mkdirSync(ASSETS, { recursive: true });
writeFileSync(join(ASSETS, 'stats.svg'), svg, 'utf8');
console.log(
  `Wrote assets/stats.svg — repos=${user.public_repos} live=${liveDemos} followers=${user.followers} following=${user.following} langs=${topLanguages.map((l) => `${l.name}:${(l.share * 100).toFixed(1)}%`).join(', ')}`,
);
