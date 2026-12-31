#!/usr/bin/env node
// Generates the clickable pixel-art contact icons under the profile banner:
//   assets/icon-linkedin.svg, assets/icon-instagram.svg, assets/icon-email.svg
// 12x12 pixel grid (1 cell = 4px at 48x48). Run: node scripts/generate-social.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'assets');
mkdirSync(ASSETS, { recursive: true });

function spriteRects(rows, fill) {
  const out = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.') {
        x += 1;
        continue;
      }
      let run = 1;
      while (x + run < row.length && row[x + run] === ch) run += 1;
      out.push(`<rect x="${x}" y="${y}" width="${run}" height="1"/>`);
      x += run;
    }
  });
  return `<g fill="${fill}" shape-rendering="crispEdges">${out.join('')}</g>`;
}

function icon({ id, label, gradient, rows, fill }) {
  const grad = gradient
    ? `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${gradient
        .map(([offset, color]) => `<stop offset="${offset}" stop-color="${color}"/>`)
        .join('')}</linearGradient></defs>`
    : '';
  const bg = gradient ? `url(#${id})` : fill;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 12 12" role="img" aria-label="${label}">
  ${grad}
  <rect x="0" y="0" width="12" height="12" rx="2.6" fill="${bg}"/>
  ${spriteRects(rows, '#FFFFFF')}
</svg>
`;
}

const icons = {
  'icon-linkedin': icon({
    id: 'linkedinGrad',
    label: 'LinkedIn',
    gradient: [
      ['0', '#1785E5'],
      ['1', '#0A66C2'],
    ],
    rows: [
      '............',
      '............',
      '..##........',
      '..##........',
      '.....######.',
      '..##.##..##.',
      '..##.##..##.',
      '..##.##..##.',
      '..##.##..##.',
      '............',
      '............',
      '............',
    ],
  }),
  'icon-instagram': icon({
    id: 'instagramGrad',
    label: 'Instagram',
    gradient: [
      ['0', '#8B5CF6'],
      ['0.5', '#E879F9'],
      ['0.8', '#F472B6'],
      ['1', '#FB923C'],
    ],
    rows: [
      '............',
      '............',
      '...######...',
      '..#....#.#..',
      '..#..##..#..',
      '..#.####.#..',
      '..#.####.#..',
      '..#..##..#..',
      '..#......#..',
      '...######...',
      '............',
      '............',
    ],
  }),
  'icon-email': icon({
    id: 'emailGrad',
    label: 'Email',
    gradient: [
      ['0', '#F0625A'],
      ['1', '#EA4335'],
    ],
    rows: [
      '............',
      '............',
      '............',
      '.##########.',
      '.#.######.#.',
      '.##.####.##.',
      '.###.##.###.',
      '.####..####.',
      '.##########.',
      '............',
      '............',
      '............',
    ],
  }),
};

for (const [name, svg] of Object.entries(icons)) {
  writeFileSync(join(ASSETS, `${name}.svg`), svg, 'utf8');
  console.log(`Wrote assets/${name}.svg`);
}
