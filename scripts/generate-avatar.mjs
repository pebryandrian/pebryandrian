#!/usr/bin/env node
// Generates assets/avatar.png — a 460x460 pixel-art astronaut avatar matching the profile banner.
// Pure Node (zlib only), no dependencies. Run: node scripts/generate-avatar.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'assets');
mkdirSync(ASSETS, { recursive: true });

// 23 x 23 character map, painted at 20px per cell -> 460 x 460
const CELL = 20;
const GRID = 23;
const SIZE = CELL * GRID;

const MAP = [
  '.......................',
  '.......BBBBBBB.........',
  '.....BBBBBBBBBBB.......',
  '....BBBHHHHHHHBBB......',
  '...BBHHHHHHHHHHHBB.....',
  '...BHHVVVVVVVVVHHB.....',
  '..BHHVVVVVVVVVVVHHB....',
  '..BHHVVVVVVVVVVVHHB....',
  '..BHHVVVVVVVVVVVHHB....',
  '..BHHVVVVVVVVVVVHHB....',
  '..BHHVVVVVVVVVVVHHB....',
  '..BHHVVVVVVVVVVVHHB....',
  '...BHHVVVVVVVVVHHB.....',
  '...BBHHHHHHHHHHHBB.....',
  '....BBBBBBBBBBBBB......',
  '...BBBWWWWWWWWWBBB.....',
  '..BBWWWWWTTTWWWWWBB....',
  '..BBWWWTTTTTTTWWWBB....',
  '..BBWWWTTTTTTTWWWBB....',
  '..BBWWWTTTTTTTWWWBB....',
  '..BBWWWWTTTTTWWWWBB....',
  '..BBBWWWWTTTWWWWBBB....',
  '...BBBBWWWWWWWBBBB.....',
];

// Palette: deep-space navy background, white suit, cyan visor, pink accents, yellow trim
const PALETTE = {
  '.': null,
  B: '#3B4A8C', // suit edge / outline
  W: '#F8FAFC', // white suit
  H: '#E2E8F0', // helmet highlight
  V: '#0B1026', // visor dark
  C: '#22D3EE', // visor reflection
  T: '#F472B6', // chest panel pink
  Y: '#FDE047', // trim yellow
  G: '#94A3B8', // metal grey
};

// Build a pixel buffer (RGB) from layered shapes so the result has a little shading.
const px = new Uint8Array(SIZE * SIZE * 3);

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function put(x, y, hex) {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  const [r, g, b] = hexToRgb(hex);
  const i = (y * SIZE + x) * 3;
  px[i] = r; px[i + 1] = g; px[i + 2] = b;
}

function fillRect(x0, y0, w, h, hex) {
  for (let y = y0; y < y0 + h; y += 1) for (let x = x0; x < x0 + w; x += 1) put(x, y, hex);
}

// 1. Background: vertical gradient of deep space navy
for (let y = 0; y < SIZE; y += 1) {
  const t = y / SIZE;
  const c = [5 + Math.round(t * 7), 8 + Math.round(t * 10), 24 + Math.round(t * 24)];
  for (let x = 0; x < SIZE; x += 1) {
    const i = (y * SIZE + x) * 3;
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
  }
}

// 2. Stars
const starSeeds = [
  [40, 60, 6, '#F8FAFC'], [380, 40, 6, '#5EEAD4'], [70, 350, 4, '#FDE047'],
  [400, 300, 4, '#F472B6'], [330, 400, 6, '#F8FAFC'], [28, 190, 4, '#7DD3FC'],
  [420, 170, 4, '#F8FAFC'], [120, 30, 4, '#F9A8D4'],
];
for (const [x, y, s, c] of starSeeds) fillRect(x, y, s, s, c);

// 3. Sprite
for (let gy = 0; gy < GRID; gy += 1) {
  const row = MAP[gy];
  for (let gx = 0; gx < GRID; gx += 1) {
    const ch = row[gx];
    const color = PALETTE[ch];
    if (!color) continue;
    fillRect(gx * CELL, gy * CELL, CELL, CELL, color);
  }
}

// 4. Visor: two pixel eyes + top-left glint (cleaner than a stray L)
fillRect(7 * CELL, 7 * CELL + 2, CELL * 2, CELL * 2, '#22D3EE');
fillRect(13 * CELL, 7 * CELL + 2, CELL * 2, CELL * 2, '#22D3EE');
fillRect(7 * CELL + 6, 7 * CELL + 6, 6, 6, '#A5F3FC');
fillRect(13 * CELL + 6, 7 * CELL + 6, 6, 6, '#A5F3FC');
// small glint on top-left of the visor
fillRect(6 * CELL + 8, 5 * CELL + 8, CELL - 8, 6, '#7DD3FC');

// 5. Helmet antenna (tiny yellow light top-right)
fillRect(15 * CELL, 0, CELL, CELL, '#FDE047');
fillRect(15 * CELL + 4, CELL, CELL - 8, 4, '#94A3B8');

// 6. Chest panel: dark screen with yellow/cyan buttons
fillRect(8 * CELL + 8, 17 * CELL + 4, 7 * CELL - 8, 3 * CELL - 8, '#0B1026');
fillRect(9 * CELL + 4, 17 * CELL + 12, CELL - 12, CELL - 12, '#FDE047');
fillRect(11 * CELL + 4, 17 * CELL + 12, CELL - 12, CELL - 12, '#22D3EE');
fillRect(13 * CELL + 4, 17 * CELL + 12, CELL - 12, CELL - 12, '#22D3EE');

// ---- PNG encoding ----
function crc32(buf) {
  let c;
  const table = crc32.table || (crc32.table = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })());
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const body = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

// Raw scanlines: filter byte 0 + RGB
const raw = Buffer.alloc(SIZE * (1 + SIZE * 3));
for (let y = 0; y < SIZE; y += 1) {
  const off = y * (1 + SIZE * 3);
  raw[off] = 0;
  px.subarray(y * SIZE * 3, (y + 1) * SIZE * 3).forEach((v, i) => { raw[off + 1 + i] = v; });
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8;  // bit depth
ihdr[9] = 2;  // color type: truecolor RGB
ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

writeFileSync(join(ASSETS, 'avatar.png'), png);
console.log(`Wrote assets/avatar.png (${SIZE}x${SIZE}, ${png.length} bytes)`);
