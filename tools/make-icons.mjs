/* Generates the extension's PNG icons: a gem on a dark rounded tile. */
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "extension", "icons");
mkdirSync(outDir, { recursive: true });

const table = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  table[n] = c >>> 0;
}
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
};

function hex(value) {
  return [parseInt(value.slice(1, 3), 16), parseInt(value.slice(3, 5), 16), parseInt(value.slice(5, 7), 16)];
}
function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function inPoly(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const bg = hex("#0a0810");
const accent = hex("#b18cff");
const accent2 = hex("#5eead4");
const pale = hex("#efe8ff");

function render(size) {
  const buf = Buffer.alloc(size * size * 4);
  const s = size / 128;
  const pad = Math.max(1, Math.round(9 * s));
  const radius = Math.max(2, Math.round(27 * s));
  const cx = size / 2;

  const gem = [
    [cx, 22 * s],
    [103 * s, 43 * s],
    [86 * s, 100 * s],
    [42 * s, 100 * s],
    [25 * s, 43 * s]
  ];
  const table1 = [
    [cx, 22 * s],
    [42 * s, 100 * s],
    [64 * s, 54 * s]
  ];
  const table2 = [
    [cx, 22 * s],
    [86 * s, 100 * s],
    [64 * s, 54 * s]
  ];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 4;
      const rx = Math.max(pad - x, x - (size - 1 - pad), 0);
      const ry = Math.max(pad - y, y - (size - 1 - pad), 0);
      const corner = Math.hypot(rx, ry) - radius;
      const insideTile = corner <= 0;

      let color = bg;
      let a = 255;

      if (insideTile) {
        const glow = Math.max(0, 1 - Math.hypot(x - cx, y - 34 * s) / (78 * s));
        color = mix(bg, accent, glow * 0.22 + 0.04);
        if (inPoly(x, y, gem)) {
          const t = Math.min(1, Math.max(0, (y - 22 * s) / (78 * s)));
          color = mix(accent, mix(accent, accent2, 0.55), t);
          if (inPoly(x, y, table1)) color = mix(color, pale, 0.28);
          if (inPoly(x, y, table2)) color = mix(color, bg, 0.16);
        }
      } else {
        a = 0;
      }

      buf[at] = Math.round(color[0]);
      buf[at + 1] = Math.round(color[1]);
      buf[at + 2] = Math.round(color[2]);
      buf[at + 3] = a;
    }
  }

  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    buf.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

for (const size of [16, 32, 48, 128]) {
  const file = join(outDir, `icon${size}.png`);
  writeFileSync(file, render(size));
  console.log(`wrote extension/icons/icon${size}.png`);
}
