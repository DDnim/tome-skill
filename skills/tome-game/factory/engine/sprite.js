// engine/sprite.js · v1 · draw
// Pixel art written as text: a palette (one character is one colour) and sheets of frames
// (rows of those characters), read into images that `blit` draws.
//
// A sheet's text: `size <w> <h>`, then `frame <name>` and its rows; `frame <name> from <base>`
// starts as a copy of a frame above, with `@<row>` before the rows that differ;
// `anim <name> <frames a second> <frame…>`; `swap <name> a>b c>d` the same art in other colours.

import { blit } from "./pixels.js";

/** The palette's text → {char: [r, g, b, a]}. */
export function readPalette(text) {
  const pal = {};
  for (const line of String(text).split("\n")) {
    const m = line.match(/^(\S)\s+(transparent|#[0-9a-fA-F]{6})/);
    if (m) pal[m[1]] = m[2] === "transparent" ? [0, 0, 0, 0] : [parseInt(m[2].slice(1, 3), 16), parseInt(m[2].slice(3, 5), 16), parseInt(m[2].slice(5, 7), 16), 255];
  }
  return pal;
}

const paint = (rows, w, h, pal, map = {}) => {
  const data = new Uint8ClampedArray(w * h * 4);
  rows.forEach((row, y) => row.forEach((ch, x) => x < w && y < h && data.set(pal[map[ch] ?? ch] ?? [255, 0, 255, 255], (y * w + x) * 4)));
  return { w, h, data };
};

/** A sheet's text → {w, h, frames: {name: image}, order, anims: {name: {fps, frames}}, swaps, rows}. */
export function readSheet(text, pal) {
  const sheet = { w: 16, h: 16, frames: {}, order: [], anims: {}, swaps: {}, rows: {} };
  let cur = null;
  let at = 0;
  for (const raw of String(text).split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) continue;
    let m;
    if ((m = line.match(/^size\s+(\d+)\s+(\d+)$/))) [sheet.w, sheet.h] = [Number(m[1]), Number(m[2])];
    else if ((m = line.match(/^frame\s+(\S+)(?:\s+from\s+(\S+))?$/))) {
      cur = m[1];
      sheet.rows[cur] = sheet.rows[m[2]] ? sheet.rows[m[2]].map((r) => r.slice()) : Array.from({ length: sheet.h }, () => Array(sheet.w).fill("."));
      sheet.order.push(cur);
      at = 0;
    } else if ((m = line.match(/^@(\d+)$/))) at = Number(m[1]);
    else if ((m = line.match(/^anim\s+(\S+)\s+(\d+(?:\.\d+)?)\s+(.+)$/))) sheet.anims[m[1]] = { fps: Number(m[2]), frames: m[3].trim().split(/\s+/) };
    else if ((m = line.match(/^swap\s+(\S+)\s+(.+)$/))) sheet.swaps[m[1]] = Object.fromEntries(m[2].trim().split(/\s+/).map((p) => [[...p][0], [...p][2]]));
    else if (cur && at < sheet.h && !/\s/.test(line)) sheet.rows[cur][at++] = [...line].slice(0, sheet.w).concat(Array(sheet.w).fill(".")).slice(0, sheet.w);
  }
  for (const name of sheet.order) sheet.frames[name] = paint(sheet.rows[name], sheet.w, sheet.h, pal);
  return sheet;
}

/** The same sheet in a swap's colours (a second team, a harder enemy). */
export function variant(sheet, pal, swap) {
  const out = { ...sheet, frames: {} };
  for (const name of sheet.order) out.frames[name] = paint(sheet.rows[name], sheet.w, sheet.h, pal, sheet.swaps[swap] ?? {});
  return out;
}

/** Draws a frame of a sheet at x, y (nothing when there is no such frame). */
export function drawSprite(frame, sheet, name, x, y, flip = false) {
  const img = sheet.frames[name];
  if (img) blit(frame, img, x, y, flip);
}

/** The frame an animation shows at a time (seconds). */
export function animFrame(sheet, anim, seconds) {
  const a = sheet.anims[anim];
  return a ? a.frames[Math.floor(Math.max(0, seconds) * a.fps) % a.frames.length] : null;
}
