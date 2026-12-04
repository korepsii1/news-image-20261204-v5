// News-image 4 December 2026, v5: an illustrated front page of the day's world
// news, drawn from scratch by this program and written to /output/entry.png.
//
// What changed vs v4 (30 stories): a fifth illustrated card — Bitcoin
// crashes 12% to $52K on quantum fears, $2.6B liquidated (CoinGlass) —
// plus a "4 DEC" date tag on every story, mini-pictograms on the Italy
// strike and US jobs grid cells, and a larger lead headline. 31 stories,
// same grid geometry as v4 (no compression: rowH 94, cellH 90), so the
// card headlines/summaries were shortened to fit the narrower 192px cards.
//
// The picture is built pixel by pixel in memory: an own PNG writer (own CRC32,
// zlib from the standard library), a stroke font, vector scene painters, and a
// newspaper layout holding thirty-one sourced stories from Friday 4 December
// 2026. No network, no files read, no clock, no randomness: every run writes
// the same bytes.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const W = 1024;
const H = 1024;

type RGB = [number, number, number];

// ---- palette (paper, ink, accents) ----
const PAPER: RGB = [247, 242, 231];
const INK: RGB = [28, 36, 64];
const NAVY: RGB = [22, 33, 62];
const NAVY2: RGB = [38, 52, 88];
const RED: RGB = [179, 39, 30];
const GOLD: RGB = [201, 150, 46];
const WHITE: RGB = [255, 255, 255];
const FAINT: RGB = [107, 107, 102];
const HAIR: RGB = [203, 196, 178];
const SKY: RGB = [122, 168, 205];
const SEA: RGB = [38, 84, 124];
const ORANGE: RGB = [232, 116, 30];
const YELLOW: RGB = [244, 196, 66];

// ---- CRC32 (own table, polynomial 0xedb88320) ----
const CRC: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC.push(c >>> 0);
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// ---- PNG writer: 8-bit RGB, filter 0, single IDAT ----
function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 0);
  return Buffer.concat([head, data, tail]);
}
function encodePng(pixels: Uint8Array, width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 3)] = 0;
    raw.set(pixels.subarray(y * width * 3, (y + 1) * width * 3), y * (1 + width * 3) + 1);
  }
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---- framebuffer and drawing primitives ----
const px = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  px[i * 3] = PAPER[0];
  px[i * 3 + 1] = PAPER[1];
  px[i * 3 + 2] = PAPER[2];
}

function dot(x: number, y: number, c: RGB): void {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= W || yi >= H) return;
  const i = (yi * W + xi) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(W, Math.round(x + w));
  const y1 = Math.min(H, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 3;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
    }
  }
}

function hline(x0: number, x1: number, y: number, c: RGB): void {
  const yy = Math.round(y);
  if (yy < 0 || yy >= H) return;
  const a = Math.max(0, Math.min(x0, x1));
  const b = Math.min(W - 1, Math.max(x0, x1));
  for (let x = Math.round(a); x <= Math.round(b); x++) {
    const i = (yy * W + x) * 3;
    px[i] = c[0];
    px[i + 1] = c[1];
    px[i + 2] = c[2];
  }
}

function vline(x: number, y0: number, y1: number, c: RGB): void {
  const xx = Math.round(x);
  if (xx < 0 || xx >= W) return;
  const a = Math.max(0, Math.min(y0, y1));
  const b = Math.min(H - 1, Math.max(y0, y1));
  for (let y = Math.round(a); y <= Math.round(b); y++) {
    const i = (y * W + xx) * 3;
    px[i] = c[0];
    px[i + 1] = c[1];
    px[i + 2] = c[2];
  }
}

// Bresenham thin line.
function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  let ax = Math.round(x0);
  let ay = Math.round(y0);
  const bx = Math.round(x1);
  const by = Math.round(y1);
  const dx = Math.abs(bx - ax);
  const dy = -Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    dot(ax, ay, c);
    if (ax === bx && ay === by) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      ax += sx;
    }
    if (e2 <= dx) {
      err += dx;
      ay += sy;
    }
  }
}

function disc(cx: number, cy: number, r: number, c: RGB): void {
  const rr = Math.max(0, Math.round(r));
  for (let y = -rr; y <= rr; y++) {
    const half = Math.floor(Math.sqrt(rr * rr - y * y));
    for (let x = -half; x <= half; x++) dot(cx + x, cy + y, c);
  }
}

function circle(cx: number, cy: number, r: number, c: RGB): void {
  let x = 0;
  let y = Math.round(r);
  let d = 3 - 2 * Math.round(r);
  const plot = (ox: number, oy: number): void => {
    dot(cx + ox, cy + oy, c);
    dot(cx - ox, cy + oy, c);
    dot(cx + ox, cy - oy, c);
    dot(cx - ox, cy - oy, c);
    dot(cx + oy, cy + ox, c);
    dot(cx - oy, cy + ox, c);
    dot(cx + oy, cy - ox, c);
    dot(cx - oy, cy - ox, c);
  };
  while (y >= x) {
    plot(x, y);
    x++;
    if (d > 0) {
      y--;
      d += 4 * (x - y) + 10;
    } else {
      d += 4 * x + 6;
    }
  }
}

// Thick line: stamp discs along the segment.
function thickLine(x0: number, y0: number, x1: number, y1: number, w: number, c: RGB): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  const r = Math.max(0.5, w / 2);
  if (len < 0.5) {
    disc(x0, y0, r, c);
    return;
  }
  const steps = Math.ceil(len);
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    disc(x0 + dx * t, y0 + dy * t, r, c);
  }
}

// Filled polygon (scanline, any simple polygon).
function poly(points: [number, number][], c: RGB): void {
  if (points.length < 3) return;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of points) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  for (let y = Math.max(0, Math.ceil(minY)); y <= Math.min(H - 1, Math.floor(maxY)); y++) {
    const xs: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const [x0, y0] = points[i]!;
      const [x1, y1] = points[(i + 1) % points.length]!;
      if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
        xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      hline(Math.ceil(xs[k]!), Math.floor(xs[k + 1]!), y, c);
    }
  }
}

// Vertical band gradient: colours lerp from top to bottom.
function vgrad(x: number, y: number, w: number, h: number, top: RGB, bot: RGB): void {
  for (let yy = 0; yy < h; yy++) {
    const t = h <= 1 ? 0 : yy / (h - 1);
    const c: RGB = [
      Math.round(top[0] + (bot[0] - top[0]) * t),
      Math.round(top[1] + (bot[1] - top[1]) * t),
      Math.round(top[2] + (bot[2] - top[2]) * t),
    ];
    rect(x, y + yy, w, 1, c);
  }
}

// Starburst: radial spikes from a centre, for explosions and debris.
function burst(cx: number, cy: number, r: number, spikes: number, c: RGB, w: number): void {
  for (let k = 0; k < spikes; k++) {
    const a = (k * Math.PI * 2) / spikes + 0.35;
    const rr = r * (k % 2 === 0 ? 1 : 0.55);
    thickLine(cx, cy, cx + rr * Math.cos(a), cy + rr * Math.sin(a), w, c);
  }
  disc(cx, cy, Math.max(2, r * 0.22), c);
}

// ---- stroke font: each glyph is polylines on a 5-wide, 7-tall grid ----
// A polyline is a flat list [x0,y0,x1,y1,...]. Strokes are drawn round, so
// text stays smooth at any size, unlike a bitmap face.
type Stroke = number[];
const FONT: Record<string, Stroke[]> = {
  A: [[0, 6, 2, 0, 4, 6], [1, 4, 3, 4]],
  B: [[0, 0, 0, 6], [0, 0, 3, 0, 4, 1, 4, 2, 3, 3, 0, 3], [0, 3, 3, 3, 4, 4, 4, 5, 3, 6, 0, 6]],
  C: [[4, 1, 3, 0, 1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5]],
  D: [[0, 0, 0, 6], [0, 0, 3, 0, 4, 1, 4, 5, 3, 6, 0, 6]],
  E: [[0, 0, 0, 6], [0, 0, 4, 0], [0, 3, 3, 3], [0, 6, 4, 6]],
  F: [[0, 0, 0, 6], [0, 0, 4, 0], [0, 3, 3, 3]],
  G: [[4, 1, 3, 0, 1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 3], [2, 3, 4, 3]],
  H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]],
  I: [[2, 0, 2, 6], [0, 0, 4, 0], [0, 6, 4, 6]],
  J: [[4, 0, 4, 5, 3, 6, 1, 6, 0, 5]],
  K: [[0, 0, 0, 6], [4, 0, 0, 3], [1, 4, 4, 6]],
  L: [[0, 0, 0, 6], [0, 6, 4, 6]],
  M: [[0, 6, 0, 0, 2, 3, 4, 0, 4, 6]],
  N: [[0, 6, 0, 0, 4, 6, 4, 0]],
  O: [[1, 0, 3, 0, 4, 1, 4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0]],
  P: [[0, 6, 0, 0, 3, 0, 4, 1, 4, 2, 3, 3, 0, 3]],
  Q: [[1, 0, 3, 0, 4, 1, 4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0], [3, 4, 4, 6]],
  R: [[0, 6, 0, 0, 3, 0, 4, 1, 4, 2, 3, 3, 0, 3], [2, 3, 4, 6]],
  S: [[4, 1, 3, 0, 1, 0, 0, 1, 0, 2, 1, 3, 3, 3, 4, 4, 4, 5, 3, 6, 1, 6, 0, 5]],
  T: [[0, 0, 4, 0], [2, 0, 2, 6]],
  U: [[0, 0, 0, 5, 1, 6, 3, 6, 4, 5, 4, 0]],
  V: [[0, 0, 2, 6, 4, 0]],
  W: [[0, 0, 1, 6, 2, 3, 3, 6, 4, 0]],
  X: [[0, 0, 4, 6], [4, 0, 0, 6]],
  Y: [[0, 0, 2, 3, 4, 0], [2, 3, 2, 6]],
  Z: [[0, 0, 4, 0, 0, 6, 4, 6]],
  '0': [[1, 0, 3, 0, 4, 1, 4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0], [3, 1, 1, 5]],
  '1': [[1, 0, 2, 0, 2, 6], [0, 6, 4, 6]],
  '2': [[0, 1, 1, 0, 3, 0, 4, 1, 4, 2, 0, 6, 4, 6]],
  '3': [[0, 0, 4, 0], [4, 0, 4, 6], [0, 3, 3, 3], [0, 6, 4, 6]],
  '4': [[0, 0, 0, 3, 4, 3], [3, 0, 3, 6]],
  '5': [[4, 0, 0, 0, 0, 3, 3, 3, 4, 4, 4, 5, 3, 6, 0, 6]],
  '6': [[4, 1, 3, 0, 1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3]],
  '7': [[0, 0, 4, 0, 2, 6]],
  '8': [[1, 0, 3, 0, 4, 1, 4, 2, 3, 3, 1, 3, 0, 2, 0, 1, 1, 0], [1, 3, 3, 3, 4, 4, 4, 5, 3, 6, 1, 6, 0, 5, 0, 4]],
  '9': [[1, 0, 3, 0, 4, 1, 4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 1, 3, 4, 3]],
  ' ': [],
  '.': [[2, 5, 2, 6]],
  ',': [[2, 5, 2, 6, 1, 6]],
  ':': [[2, 1, 2, 2], [2, 4, 2, 5]],
  ';': [[2, 1, 2, 2], [2, 4, 2, 6, 1, 6]],
  "'": [[2, 0, 1, 2]],
  '"': [[1, 0, 1, 2], [3, 0, 3, 2]],
  '-': [[0, 3, 4, 3]],
  '/': [[4, 6, 0, 0]],
  '(': [[3, 0, 1, 2, 1, 4, 3, 6]],
  ')': [[1, 0, 3, 2, 3, 4, 1, 6]],
  '%': [[0, 0, 1, 0, 1, 1, 0, 1], [3, 5, 4, 5, 4, 6, 3, 6], [4, 0, 0, 6]],
  $: [[2, 0, 2, 6], [4, 1, 3, 0, 1, 0, 0, 1, 0, 2, 1, 3, 3, 3, 4, 4, 4, 5, 3, 6, 1, 6, 0, 5]],
  '&': [[4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 1, 3, 3, 3, 4, 2, 4, 1, 3, 0, 2, 0, 1, 1, 1, 2, 2, 3, 4, 6]],
  '!': [[2, 0, 2, 4], [2, 5, 2, 6]],
  '?': [[1, 1, 2, 0, 3, 0, 4, 1, 4, 2, 3, 3, 2, 3], [2, 5, 2, 6]],
  '+': [[2, 1, 2, 5], [0, 3, 4, 3]],
  '=': [[0, 2, 4, 2], [0, 4, 4, 4]],
  '\u00b0': [[2, 0, 3, 0, 3, 1, 2, 1]],
  '\u00b7': [[2, 3, 2, 3]],
  '\u2014': [[0, 3, 4, 3]],
};

// One grid unit in pixels. Advance = 6 units (5 glyph + 1 gap).
function textWidth(text: string, s: number): number {
  return text.length === 0 ? 0 : text.length * 6 * s - s;
}
function drawGlyph(ch: string, x: number, y: number, s: number, w: number, c: RGB): void {
  const strokes = FONT[ch] ?? FONT['?']!;
  for (const st of strokes) {
    for (let i = 0; i + 3 < st.length; i += 2) {
      thickLine(x + st[i]! * s, y + st[i + 1]! * s, x + st[i + 2]! * s, y + st[i + 3]! * s, w, c);
    }
  }
}
function strokeW(s: number): number {
  return Math.max(1, Math.round(s * 0.62));
}
function drawText(x: number, y: number, text: string, s: number, c: RGB): void {
  const w = strokeW(s);
  let cx = x;
  for (const ch of text.toUpperCase()) {
    drawGlyph(ch, cx, y, s, w, c);
    cx += 6 * s;
  }
}
function drawTextCentered(cx: number, y: number, text: string, s: number, c: RGB): void {
  drawText(cx - textWidth(text, s) / 2, y, text, s, c);
}

// Greedy word wrap into lines no wider than maxW pixels.
function wrap(text: string, maxW: number, s: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur === '' ? w : `${cur} ${w}`;
    if (textWidth(next, s) <= maxW) {
      cur = next;
    } else {
      if (cur !== '') lines.push(cur);
      cur = w;
    }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

// ---- scene painters: each draws one story inside (x, y, w, h) ----
// Every scene is drawn from code: skylines, ships, jets, tents, planets.


function sceneTanker(x: number, y: number, w: number, h: number): void {
  vgrad(x, y, w, h * 0.55, [150, 196, 228], [196, 222, 236]);
  disc(x + w * 0.82, y + 14, 12, [255, 226, 130]);
  rect(x, y + h * 0.55, w, h * 0.45, SEA);
  for (let i = 0; i < 4; i++) {
    hline(x, x + w, y + h * (0.62 + i * 0.09), [120, 170, 205]);
  }
  // tanker: hull, deck, containers, funnel
  const hy = y + h * 0.52;
  poly(
    [
      [x + 14, hy],
      [x + w - 14, hy],
      [x + w - 34, hy + 26],
      [x + 34, hy + 26],
    ],
    [32, 40, 56],
  );
  rect(x + 30, hy - 22, w - 90, 22, [196, 60, 44]);
  rect(x + 40, hy - 40, 34, 18, [244, 196, 66]);
  rect(x + 82, hy - 40, 34, 18, [60, 120, 90]);
  rect(x + 124, hy - 40, 34, 18, [200, 200, 200]);
  rect(x + w - 62, hy - 52, 16, 30, [120, 30, 26]);
  // mine blast at the bow: spray + burst
  const bx = x + w - 30;
  const by = hy + 4;
  burst(bx, by - 18, 26, 9, ORANGE, 4);
  burst(bx, by - 18, 15, 7, YELLOW, 3);
  for (let i = 0; i < 5; i++) {
    line(bx - 24 + i * 12, by + 2, bx - 30 + i * 14, by + 18 + (i % 2) * 6, WHITE);
  }
  disc(bx - 8, by + 22, 5, [90, 90, 96]);
  disc(bx + 10, by + 24, 4, [90, 90, 96]);
}



function sceneGaza(x: number, y: number, w: number, h: number): void {
  vgrad(x, y, w, h * 0.5, [70, 78, 92], [120, 128, 140]);
  for (let i = 0; i < 4; i++) {
    disc(x + 30 + i * 58, y + 12 + (i % 2) * 8, 22, [52, 58, 70]);
  }
  // rain
  for (let i = 0; i < 26; i++) {
    const rx = x + ((i * 47) % Math.round(w));
    const ry = y + 18 + ((i * 31) % 40);
    line(rx, ry, rx - 5, ry + 12, [200, 210, 222]);
  }
  // flooded ground
  rect(x, y + h * 0.62, w, h * 0.38, [96, 104, 112]);
  rect(x, y + h * 0.7, w, h * 0.12, [70, 110, 150]);
  // tents, some sagging under water
  const tent = (tx: number, tw: number, lean: number, c: RGB): void => {
    poly(
      [
        [tx, y + h * 0.78],
        [tx + tw / 2 + lean, y + h * 0.56],
        [tx + tw, y + h * 0.78],
      ],
      c,
    );
    line(tx + tw / 2 + lean, y + h * 0.56, tx + tw / 2 + lean, y + h * 0.78, [60, 52, 44]);
  };
  tent(x + 12, 62, 0, [228, 216, 190]);
  tent(x + 84, 62, -8, [200, 190, 168]);
  tent(x + 156, 62, 6, [228, 216, 190]);
  // a tent half-submerged, tilted
  poly(
    [
      [x + 96, y + h * 0.82],
      [x + 128, y + h * 0.66],
      [x + 158, y + h * 0.82],
    ],
    [160, 150, 130],
  );
  rect(x + 96, y + h * 0.82, 62, 4, [70, 110, 150]);
}






// ---- v4: lead scene + two new scenes (Kim train, Sydney heat) ----
// All scenes are drawn from code, width-relative, deterministic.

function sceneKyivLead(x: number, y: number, w: number, h: number): void {
  // Dusk sky over Kyiv, the Oasis mall ablaze at the centre.
  vgrad(x, y, w, h, [44, 52, 96], [214, 122, 62]);
  disc(x + w * 0.82, y + h * 0.22, 22, [244, 196, 66]);
  // far skyline
  const far: RGB = [58, 62, 102];
  rect(x + w * 0.02, y + h * 0.5, w * 0.16, h * 0.5, far);
  rect(x + w * 0.22, y + h * 0.4, w * 0.13, h * 0.6, far);
  rect(x + w * 0.78, y + h * 0.44, w * 0.12, h * 0.56, far);
  rect(x + w * 0.9, y + h * 0.52, w * 0.1, h * 0.48, far);
  // near skyline with lit windows
  const near: RGB = [30, 32, 58];
  const blocks: [number, number, number, number][] = [
    [0.0, 0.58, 0.14, 0.42],
    [0.16, 0.54, 0.17, 0.46],
    [0.68, 0.56, 0.15, 0.44],
    [0.85, 0.6, 0.15, 0.4],
  ];
  for (const [bx, by, bw, bh] of blocks) {
    rect(x + w * bx, y + h * by, w * bw, h * bh, near);
    for (let wy = y + h * by + 10; wy < y + h - 8; wy += 15) {
      for (let wx = x + w * bx + 7; wx < x + w * (bx + bw) - 8; wx += 15) {
        if ((Math.round(wx) * 7 + Math.round(wy) * 13) % 5 < 2) rect(wx, wy, 5, 6, YELLOW);
      }
    }
  }
  // the mall: low wide block, glass front, fire on its roof
  const mx = x + w * 0.36;
  const mw = w * 0.32;
  const my = y + h * 0.6;
  const mh = h * 0.4;
  rect(mx, my, mw, mh, [74, 74, 88]);
  rect(mx, my, mw, 7, [52, 52, 64]);
  for (let i = 0; i < 6; i++) {
    const gx = mx + 10 + i * ((mw - 20) / 6);
    rect(gx, my + 14, (mw - 20) / 6 - 5, mh - 22, i % 3 === 0 ? [232, 116, 30] : [140, 160, 190]);
  }
  // flames and smoke above the mall
  const fx = mx + mw * 0.55;
  const fy = my - 4;
  burst(fx, fy, 40, 10, ORANGE, 6);
  burst(fx, fy, 26, 8, YELLOW, 4);
  disc(fx, fy, 11, [255, 220, 120]);
  for (let i = 0; i < 4; i++) {
    const sx = fx - 26 + i * 22 + (i % 2) * 8;
    const sy = fy - 22 - i * 13;
    disc(sx, sy, 16 - i * 2, [96, 96, 104]);
    disc(sx + 5, sy - 3, 10 - i, [130, 130, 138]);
  }
  // searchlights from the ground
  thickLine(x + w * 0.1, y + h, x + w * 0.28, y + h * 0.2, 3, [255, 244, 200]);
  thickLine(x + w * 0.92, y + h, x + w * 0.74, y + h * 0.25, 3, [255, 244, 200]);
}

function sceneKimTrain(x: number, y: number, w: number, h: number): void {
  // Kim's green armoured train leaves China: mountains, flags, track.
  vgrad(x, y, w, h * 0.62, [96, 150, 205], [205, 224, 238]);
  disc(x + w * 0.84, y + 12, 11, [255, 226, 130]);
  // mountains
  poly(
    [
      [x, y + h * 0.62],
      [x + w * 0.22, y + h * 0.3],
      [x + w * 0.44, y + h * 0.62],
    ],
    [70, 110, 140],
  );
  poly(
    [
      [x + w * 0.4, y + h * 0.62],
      [x + w * 0.66, y + h * 0.24],
      [x + w * 0.92, y + h * 0.62],
    ],
    [52, 92, 122],
  );
  disc(x + w * 0.22, y + h * 0.32, 6, WHITE);
  disc(x + w * 0.66, y + h * 0.26, 6, WHITE);
  // ground + track
  rect(x, y + h * 0.62, w, h * 0.38, [96, 104, 96]);
  rect(x, y + h * 0.66, w, 5, [60, 60, 60]);
  for (let i = 0; i < 8; i++) rect(x + 8 + i * 30, y + h * 0.72, 14, 4, [60, 60, 60]);
  // the train: dark green cars, red stripe, lit windows
  const ty = y + h * 0.42;
  for (let i = 0; i < 3; i++) {
    const cx0 = x + 14 + i * 74;
    rect(cx0, ty, 68, 26, [26, 90, 52]);
    rect(cx0, ty + 18, 68, 4, [179, 39, 30]);
    for (let k = 0; k < 4; k++) rect(cx0 + 8 + k * 16, ty + 6, 9, 9, YELLOW);
  }
  // locomotive front
  poly(
    [
      [x + 14 + 3 * 74, ty],
      [x + 14 + 3 * 74 + 12, ty + 6],
      [x + 14 + 3 * 74 + 12, ty + 26],
      [x + 14 + 3 * 74, ty + 26],
    ],
    [26, 90, 52],
  );
  // two flags on poles above the train
  const fx0 = x + w * 0.3;
  const fy0 = ty - 30;
  vline(fx0, fy0, ty, INK);
  rect(fx0, fy0, 26, 15, [222, 40, 40]);
  disc(fx0 + 8, fy0 + 7, 3, YELLOW);
  const fx1 = x + w * 0.62;
  vline(fx1, fy0, ty, INK);
  rect(fx1, fy0, 26, 15, [40, 90, 170]);
  rect(fx1, fy0 + 5, 26, 5, WHITE);
  rect(fx1, fy0 + 10, 26, 5, [222, 40, 40]);
}

function sceneSydney(x: number, y: number, w: number, h: number): void {
  // Sydney heatwave: blazing sun, harbour skyline, thermometer at 40C.
  vgrad(x, y, w, h, [250, 180, 80], [232, 116, 30]);
  disc(x + w * 0.76, y + h * 0.24, 24, [255, 226, 130]);
  burst(x + w * 0.76, y + h * 0.24, 38, 12, [255, 220, 120], 3);
  disc(x + w * 0.76, y + h * 0.24, 24, [255, 226, 130]);
  // skyline + Opera House sails
  const dk: RGB = [90, 50, 30];
  rect(x + 10, y + h * 0.52, 26, h * 0.48, dk);
  rect(x + 44, y + h * 0.44, 22, h * 0.56, dk);
  rect(x + 150, y + h * 0.58, 30, h * 0.42, dk);
  rect(x + 186, y + h * 0.48, 22, h * 0.52, dk);
  poly(
    [
      [x + 84, y + h * 0.78],
      [x + 100, y + h * 0.5],
      [x + 116, y + h * 0.78],
    ],
    WHITE,
  );
  poly(
    [
      [x + 118, y + h * 0.78],
      [x + 132, y + h * 0.58],
      [x + 146, y + h * 0.78],
    ],
    [240, 240, 235],
  );
  // harbour water
  rect(x, y + h * 0.78, w, h * 0.22, [38, 84, 124]);
  hline(x, x + w, y + h * 0.84, [120, 170, 205]);
  hline(x, x + w, y + h * 0.92, [120, 170, 205]);
  // thermometer, right edge
  const tx = x + w - 34;
  const ty = y + 10;
  rect(tx, ty, 18, h * 0.52, WHITE);
  disc(tx + 9, ty + h * 0.52 + 8, 11, RED);
  rect(tx + 6, ty + 8, 6, h * 0.4, RED);
  drawText(tx - 34, ty + h * 0.52 + 22, '40C', 1.8, WHITE);
}

function sceneBitcoin(x: number, y: number, w: number, h: number): void {
  // Bitcoin crash: dark navy board, a steep red chart falling, a big gold
  // coin with "$", a red down arrow, small red candlesticks along the base.
  vgrad(x, y, w, h, [14, 22, 44], [30, 44, 80]);
  for (let i = 1; i < 4; i++) hline(x, x + w, y + (h * i) / 4, [52, 66, 104]);
  // gold coin, left
  const cx = x + 42;
  const cy = y + 52;
  disc(cx, cy, 27, [201, 150, 46]);
  disc(cx, cy, 22, [244, 196, 66]);
  disc(cx, cy, 22, [244, 196, 66]);
  circle(cx, cy, 22, [180, 130, 30]);
  drawText(cx - 8, cy - 11, '$', 3.0, [146, 104, 20]);
  // falling red chart, top right
  thickLine(x + 82, y + 18, x + 116, y + 30, 3, [232, 60, 44]);
  thickLine(x + 116, y + 30, x + 146, y + 46, 3, [232, 60, 44]);
  thickLine(x + 146, y + 46, x + 178, y + 70, 3, [232, 60, 44]);
  disc(x + 82, y + 18, 3, [255, 120, 100]);
  disc(x + 116, y + 30, 3, [255, 120, 100]);
  disc(x + 146, y + 46, 3, [255, 120, 100]);
  disc(x + 178, y + 70, 3, [255, 120, 100]);
  // red down arrow at the far right
  const ax = x + w - 16;
  thickLine(ax, y + 22, ax, y + 52, 4, [232, 60, 44]);
  poly(
    [
      [ax - 8, y + 44],
      [ax + 8, y + 44],
      [ax, y + 60],
    ],
    [232, 60, 44],
  );
  // small candlesticks along the base
  const sticks: [number, number, number][] = [
    [84, 66, 14],
    [104, 72, 10],
    [124, 78, 12],
    [146, 84, 8],
  ];
  for (const [sx, sy, sh] of sticks) {
    vline(x + sx, y + sy - 6, y + sy + sh + 4, [232, 60, 44]);
    rect(x + sx - 4, y + sy, 8, sh, [200, 44, 30]);
  }
}

// ---- the day's news: 31 stories from Friday 4 December 2026 (v4's list + Bitcoin card; card headlines/summaries shortened for the narrower 192px cards) ----
// headline: specific, wraps to at most 3 lines in a grid cell.
// summary: one line of fact + source tag, wraps to at most 2 lines.
type Story = { h: string; s: string; region: string };
type Region = { key: string; name: string; color: RGB };
const REGIONS: Region[] = [
  { key: 'europe', name: 'EUROPE', color: [31, 78, 121] },
  { key: 'mideast', name: 'MIDDLE EAST', color: [139, 26, 26] },
  { key: 'asiapac', name: 'ASIA-PACIFIC', color: [26, 107, 60] },
  { key: 'africa', name: 'AFRICA', color: [178, 106, 0] },
  { key: 'americas', name: 'AMERICAS', color: [91, 45, 142] },
  { key: 'oceania', name: 'OCEANIA', color: [14, 124, 123] },
];
const REGION_COLOR: Record<string, RGB> = {};
for (const r of REGIONS) REGION_COLOR[r.key] = r.color;
const REGION_NAME: Record<string, string> = {};
for (const r of REGIONS) REGION_NAME[r.key] = r.name;

const LEAD: Story = {
  h: 'KYIV MOURNS AS RUSSIA BOMBS CAPITAL FOR THIRD DAY',
  s: 'OASIS MALL STRIKE KILLS 4, WOUNDS 26; DAY OF MOURNING — BBC',
  region: 'europe',
};

type SceneFn = (x: number, y: number, w: number, h: number) => void;
type Card = { story: Story; scene: SceneFn };
const CARDS: Card[] = [
  {
    story: {
      h: 'HEAVIEST HORMUZ FIGHTING',
      s: 'IRAN HITS 15+ SHIPS; 163 TURNED AWAY — NYT',
      region: 'mideast',
    },
    scene: sceneTanker,
  },
  {
    story: {
      h: 'KIM RETURNS HOME FROM CHINA',
      s: 'KIM MEETS XI, LEAVES BY TRAIN — REUTERS',
      region: 'asiapac',
    },
    scene: sceneKimTrain,
  },
  {
    story: {
      h: 'WINTER RAINS FLOOD GAZA TENTS',
      s: 'DISPLACED FAMILIES SWAMPED — AP',
      region: 'mideast',
    },
    scene: sceneGaza,
  },
  {
    story: {
      h: 'SYDNEY SWELTERS AT 39-40C',
      s: 'FIRST BIG HEATWAVE OF THE SEASON — REUTERS',
      region: 'oceania',
    },
    scene: sceneSydney,
  },
  {
    story: {
      h: 'BITCOIN CRASHES 12% TO $52K',
      s: 'QUANTUM FEAR: $2.6B SELL-OFF — COINGLASS',
      region: 'americas',
    },
    scene: sceneBitcoin,
  },
];

const GRID: Story[] = [
  // Europe (4)
  { h: 'GERMANY SENDS MORE IRIS-T MISSILES', s: 'BERLIN SUMMONS RUSSIAN ENVOY — REUTERS', region: 'europe' },
  { h: 'MOSCOW SUMMONS UK AND FRENCH ENVOYS', s: "KREMLIN PROTESTS 'FAKE' TRANSCRIPT — REUTERS", region: 'europe' },
  { h: 'ZELENSKYY URGES FASTER F-16 DELIVERY', s: 'KYIV PRESSES ALLIES FOR FASTER JETS — UATV', region: 'europe' },
  { h: 'ESTONIA CLOSES BORDER WITH RUSSIA', s: 'TALLINN CITES SABOTAGE, ARSON PLOTS — REUTERS', region: 'europe' },
  { h: 'ITALY GENERAL STRIKE HALTS TRAINS', s: 'BASE UNIONS HALT TRAINS, FLIGHTS — THE LOCAL', region: 'europe' },
  // Middle East (3 more)
  { h: 'LNG CARRIER HIT BY PROJECTILE', s: 'MT GLASGOW STRUCK IN STRAIT OF HORMUZ — UKMTO', region: 'mideast' },
  { h: 'HOUTHI DEBRIS WOUNDS 4 IN RIYADH', s: 'MISSILE DEBRIS HITS OFFICE TOWER — AP', region: 'mideast' },
  { h: '500 TROOPS COULD DEPLOY TO GAZA IN 60 DAYS', s: 'GEN. JEFFERS: GAZA FORCE PLAN — MILITARY.COM', region: 'mideast' },
  // Asia-Pacific (4 more)
  { h: 'SENATE GRILLS NVIDIA CHIEF HUANG', s: 'HUANG TESTIFIES ON CHINA CHIP SMUGGLING — AP', region: 'asiapac' },
  { h: "INDIA PASSES WOMEN'S RESERVATION BILLS", s: 'PARLIAMENT APPROVES QUOTA BILLS — REUTERS', region: 'asiapac' },
  { h: 'RUPIAH HITS RECORD LOW', s: 'AT 18,437 PER DOLLAR; BANK STEPS IN — REUTERS', region: 'asiapac' },
  { h: 'STRONGEST EL NINO ON RECORD', s: 'WMO: EVENT TO LAST UNTIL MARCH 2027 — WMO', region: 'asiapac' },
  // Africa (5)
  { h: 'UAE QUITS SUDAN PEACE QUAD', s: 'KHARTOUM WELCOMES EXIT FROM QUAD — REUTERS', region: 'africa' },
  { h: 'UN SEEKS $2.8B FOR HORN HUNGER', s: 'AID APPEAL AS DROUGHT BITES ACROSS REGION — UN', region: 'africa' },
  { h: '200+ MIGRANTS MISSING OFF SENEGAL', s: 'BOAT FEARED LOST IN ATLANTIC CROSSING — AP', region: 'africa' },
  { h: 'BOKO HARAM RECRUITS ON TIKTOK', s: 'ISWAP RECRUITS ON TIKTOK, TELEGRAM — GNET', region: 'africa' },
  { h: "HAKIMI, CHAWINGA ARE AFRICA'S BEST", s: "MOROCCO, MALAWI STARS ARE 2026'S BEST — CAF", region: 'africa' },
  // Americas (5)
  { h: 'NYC TO BAN FAST E-BIKES', s: 'CITY ACTS AFTER FATAL E-BIKE CRASHES — AP', region: 'americas' },
  { h: 'CARAVANS HEAD NORTH AFTER MIDTERMS', s: 'US WARNS MIGRANTS NOT TO COME — AZCENTRAL', region: 'americas' },
  { h: 'TRUMP WEIGHS TROOPS FOR CUBA', s: '101ST AIRBORNE MULLED AS CUBA STRIKES GO ON — ABC', region: 'americas' },
  { h: 'HEGSETH IN CARACAS: VENEZUELA IS PARTNER', s: 'HEGSETH CALLS CARACAS A SECURITY PARTNER — AP', region: 'americas' },
  { h: 'DEMOCRAT FLIPS MINNESOTA HOUSE SEAT', s: 'JAKE JOHNSON WINS AFTER RECOUNT — CBS', region: 'americas' },
  { h: 'US JOBS REPORT DUE TODAY', s: 'NOV PAYROLLS SEEN +90K; JOBLESS 4.1% — FOREX.COM', region: 'americas' },
  // Oceania (2 more)
  { h: 'NZ COALITION TALKS STALLED', s: '48% BACK SECOND ELECTION AS TALKS DRAG ON — RNZ', region: 'oceania' },
  { h: 'VANUATU EYES DEEP-SEA MINING CHECK', s: 'PACIFIC NATION SEEKS TUNA FISHERY STUDY — AP', region: 'oceania' },
];

// ---- layout ----
function drawMasthead(): void {
  rect(0, 0, W, 96, NAVY);
  drawText(16, 14, 'THE WORLD', 7, WHITE);
  const date = 'FRIDAY, 4 DECEMBER 2026';
  drawText(W - 16 - textWidth(date, 3.2), 20, date, 3.2, GOLD);
  drawText(16, 70, '31 SOURCED STORIES  ·  ALL 6 CONTINENTS', 1.8, [229, 229, 229]);
  const right = 'KYIV  ·  HORMUZ  ·  KIM RETURNS  ·  BITCOIN CRASH';
  drawText(W - 16 - textWidth(right, 1.8), 70, right, 1.8, [229, 229, 229]);
  rect(0, 96, W, 5, RED);
}

function drawLead(): void {
  const x = 16;
  const y = 108;
  const w = 500;
  const h = 204;
  sceneKyivLead(x, y, w, h);
  rect(x, y, w, 2, INK);
  rect(x, y + h - 2, w, 2, INK);
  rect(x, y, 2, h, INK);
  rect(x + w - 2, y, 2, h, INK);
  // lead text, right of the scene
  const tx = 532;
  drawText(tx, y + 4, 'TOP STORY — KYIV, UKRAINE · 4 DEC', 2.0, RED);
  const hLines = wrap(LEAD.h, 476, 3.5);
  let ly = y + 34;
  for (const ln of hLines) {
    drawText(tx, ly, ln, 3.5, INK);
    ly += 28;
  }
  const sLines = wrap(LEAD.s, 476, 2.1);
  ly += 6;
  for (const ln of sLines) {
    drawText(tx, ly, ln, 2.1, INK);
    ly += 18;
  }
  if (hLines.length > 3 || sLines.length > 2) {
    console.error(`LEAD OVERFLOW: ${hLines.length} headline / ${sLines.length} summary lines`);
  }
  hline(tx, 1008, y + h - 8, HAIR);
  const extra = wrap('ALSO IN EUROPE: GERMANY SENDS IRIS-T; ESTONIA SHUTS BORDER', 476, 1.6);
  let ey = y + h - 34;
  for (const ln of extra) { drawText(tx, ey, ln, 1.6, FAINT); ey += 13; }
}

function drawCards(): void {
  const y = 322;
  const imgH = 98;
  const cw = 192;
  CARDS.forEach((c, i) => {
    const x = 16 + i * 200;
    rect(x, y, cw, 176, WHITE);
    rect(x, y, cw, 1, HAIR);
    rect(x, y + 175, cw, 1, HAIR);
    rect(x, y, 1, 176, HAIR);
    rect(x + cw - 1, y, 1, 176, HAIR);
    c.scene(x + 1, y + 1, cw - 2, imgH);
    // "4 DEC" date tag, top-right corner of the scene image
    const tag = '4 DEC';
    const tagW = textWidth(tag, 1.1) + 10;
    rect(x + cw - 1 - tagW, y + 1, tagW, 14, [22, 33, 62]);
    drawText(x + cw - 1 - tagW + 5, y + 4, tag, 1.1, WHITE);
    rect(x, y + 1 + imgH, cw, 4, REGION_COLOR[c.story.region]!);
    const hLines = wrap(c.story.h, cw - 16, 1.8).slice(0, 2);
    let ly = y + imgH + 12;
    for (const ln of hLines) {
      drawText(x + 8, ly, ln, 1.8, INK);
      ly += 15;
    }
    const sLines = wrap(c.story.s, cw - 16, 1.35).slice(0, 2);
    ly += 2;
    for (const ln of sLines) {
      drawText(x + 8, ly, ln, 1.35, FAINT);
      ly += 12;
    }
    if (wrap(c.story.h, cw - 16, 1.8).length > 2 || wrap(c.story.s, cw - 16, 1.35).length > 2) {
      console.error(`CARD OVERFLOW ${i}: ${c.story.h}`);
    }
  });
}

function drawGrid(): void {
  drawText(16, 506, 'THE REST OF THE DAY — 25 MORE STORIES', 1.7, FAINT);
  const note = 'COLOUR = REGION';
  drawText(W - 16 - textWidth(note, 1.7), 506, note, 1.7, FAINT);
  const colX = [16, 218, 420, 622, 824];
  const cw = 194;
  const rowH = 94;
  const cellH = 90;
  GRID.forEach((st, i) => {
    const col = i % 5;
    const row = Math.floor(i / 5);
    const x = colX[col]!;
    const y = 526 + row * rowH;
    rect(x, y, cw, cellH, WHITE);
    rect(x, y, cw, 1, HAIR);
    rect(x, y + cellH - 1, cw, 1, HAIR);
    rect(x, y, 1, cellH, HAIR);
    rect(x + cw - 1, y, 1, cellH, HAIR);
    rect(x, y, cw, 5, REGION_COLOR[st.region]!);
    drawText(x + 8, y + 9, `${REGION_NAME[st.region]!} · 4 DEC`, 1.15, REGION_COLOR[st.region]!);
    // mini-pictograms, top-right of the label row (Italy = train, US jobs = bars)
    if (i === 4) {
      const px0 = x + cw - 30;
      const py0 = y + 9;
      rect(px0, py0 + 2, 20, 8, REGION_COLOR[st.region]!);
      rect(px0 + 14, py0, 6, 4, REGION_COLOR[st.region]!);
      disc(px0 + 5, py0 + 12, 2, INK);
      disc(px0 + 15, py0 + 12, 2, INK);
    }
    if (i === 22) {
      const px0 = x + cw - 30;
      const py0 = y + 9;
      rect(px0, py0 + 8, 5, 6, REGION_COLOR[st.region]!);
      rect(px0 + 8, py0 + 4, 5, 10, REGION_COLOR[st.region]!);
      rect(px0 + 16, py0, 5, 14, REGION_COLOR[st.region]!);
    }
    const hLines = wrap(st.h, cw - 16, 1.6);
    let ly = y + 24;
    for (const ln of hLines.slice(0, 3)) {
      drawText(x + 8, ly, ln, 1.6, INK);
      ly += 13;
    }
    const sLines = wrap(st.s, cw - 16, 1.2);
    ly += 2;
    for (const ln of sLines.slice(0, 2)) {
      drawText(x + 8, ly, ln, 1.2, FAINT);
      ly += 11;
    }
    if (hLines.length > 3 || sLines.length > 2) {
      console.error(`GRID OVERFLOW ${i} (${st.region}): ${hLines.length} headline / ${sLines.length} summary lines: ${st.h}`);
    }
  });
}

function drawFooter(): void {
  hline(16, 1008, 1000, INK);
  drawTextCentered(512, 1006, '31 SOURCED STORIES — ALL 6 CONTINENTS — FRIDAY, 4 DECEMBER 2026', 1.6, INK);
}

// ---- build and write ----
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

function main(): void {
  const total = 1 + CARDS.length + GRID.length;
  if (total !== 31) throw new Error(`expected 31 stories, have ${total}`);
  const here = dirname(fileURLToPath(import.meta.url));
  drawMasthead();
  drawLead();
  drawCards();
  drawGrid();
  drawFooter();
  const png = encodePng(px, W, H);
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, 'entry.png');
  writeFileSync(out, png);
  console.log(`repo ${here} -> wrote ${out}: ${png.length} bytes, ${W}x${H}, ${total} stories`);
  if (png.length > 1048576) console.error('OVER 1 MiB!');
}

main();
