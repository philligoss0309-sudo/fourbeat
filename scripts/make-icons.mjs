import { crc32, deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const BARS = [
  [255, 61, 138],
  [46, 233, 255],
  [214, 255, 74],
  [176, 124, 255],
];

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const name = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])) >>> 0);
  return Buffer.concat([length, name, data, crc]);
}

function png(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 4 + 1);
    raw[row] = 0;
    rgba.copy(raw, row + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function setPixel(data, width, x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= width) return;
  const i = (y * width + x) * 4;
  if (i < 0 || i + 3 >= data.length) return;
  const alpha = a / 255;
  data[i] = Math.round(r * alpha + data[i] * (1 - alpha));
  data[i + 1] = Math.round(g * alpha + data[i + 1] * (1 - alpha));
  data[i + 2] = Math.round(b * alpha + data[i + 2] * (1 - alpha));
  data[i + 3] = 255;
}

function fillRound(data, width, height, x, y, w, h, radius, color) {
  const [r, g, b] = color;
  const rad = Math.min(radius, w / 2, h / 2);
  for (let py = Math.floor(y); py < y + h; py++) {
    for (let px = Math.floor(x); px < x + w; px++) {
      const dx = px < x + rad ? x + rad - px : px > x + w - rad ? px - (x + w - rad) : 0;
      const dy = py < y + rad ? y + rad - py : py > y + h - rad ? py - (y + h - rad) : 0;
      if (dx * dx + dy * dy > rad * rad) continue;
      setPixel(data, width, px, py, r, g, b);
    }
  }
}

function icon(size) {
  const data = Buffer.alloc(size * size * 4, 0);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = 7;
    data[i * 4 + 1] = 6;
    data[i * 4 + 2] = 15;
    data[i * 4 + 3] = 255;
  }
  const margin = Math.round(size * 0.2);
  const gap = Math.round(size * 0.035);
  const barW = Math.round((size - margin * 2 - gap * 3) / 4);
  const heights = [0.62, 0.86, 0.48, 0.74];
  const bottom = size - margin;
  heights.forEach((ratio, index) => {
    const h = Math.round((size - margin * 2) * ratio);
    const x = margin + index * (barW + gap);
    const y = bottom - h;
    fillRound(data, size, size, x, y, barW, h, Math.round(barW * 0.34), BARS[index]);
    fillRound(data, size, size, x + barW * 0.18, y + Math.max(3, h * 0.1), barW * 0.64, Math.max(3, h * 0.16), barW * 0.16, [255, 255, 255]);
  });
  return png(size, size, data);
}

for (const size of [180, 192, 512]) {
  writeFileSync(new URL(`../public/icon-${size}.png`, import.meta.url), icon(size));
}
