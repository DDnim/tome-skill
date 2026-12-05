// engine/text.js · v2 · draw
// Text in pixels, two ways. `text`: a tiny built-in face, digits, capital letters and a few
// marks, 3 wide and 5 high. `write`: a font read from a file of glyphs (16 px high, a glyph
// 8 or 16 wide, any script: the `font` command writes the file from the characters the game
// uses), with lines that wrap.

import { px } from "./pixels.js";

const GLYPHS = {
  0: "111101101101111", 1: "010110010010111", 2: "111001111100111", 3: "111001111001111", 4: "101101111001001",
  5: "111100111001111", 6: "111100111101111", 7: "111001001001001", 8: "111101111101111", 9: "111101111001111",
  A: "010101111101101", B: "110101110101110", C: "011100100100011", D: "110101101101110", E: "111100110100111",
  F: "111100110100100", G: "011100101101011", H: "101101111101101", I: "111010010010111", J: "001001001101010",
  K: "101101110101101", L: "100100100100111", M: "101111111101101", N: "110101101101101", O: "010101101101010",
  P: "110101110100100", Q: "010101101111011", R: "110101110101101", S: "011100010001110", T: "111010010010010",
  U: "101101101101111", V: "101101101101010", W: "101101111111101", X: "101101010101101", Y: "101101010010010",
  Z: "111001010100111",
  ".": "000000000000010", ",": "000000000010100", ":": "000010000010000", "/": "001001010100100", "-": "000000111000000",
  "+": "000010111010000", "%": "101001010100101", "!": "010010010000010", "?": "110001010000010", "'": "010010000000000",
  "(": "001010010010001", ")": "100010010010100", "=": "000111000111000", "<": "001010100010001", ">": "100010001010100",
  "#": "101111101111101",
};

/** Draws a line of the tiny face with its top-left at x, y; each character takes 4 px. Returns the width drawn. */
export function text(frame, s, x, y, c) {
  const chars = [...String(s).toUpperCase()];
  chars.forEach((ch, i) => {
    const g = GLYPHS[ch];
    if (!g) return;
    for (let p = 0; p < 15; p++) if (g[p] === "1") px(frame, x + i * 4 + (p % 3), y + Math.floor(p / 3), c);
  });
  return chars.length * 4 - 1;
}

/** How wide a line of the tiny face is, in px. */
export const textWidth = (s) => Math.max(0, [...String(s)].length * 4 - 1);

/**
 * A font file's text → {h: 16, glyphs: Map<code point, {w, rows}>}. A line of the file is
 * `<code point in hex>:<rows in hex>` (32 hex digits: 8 wide; 64: 16 wide); `#` lines are notes.
 */
export function readFont(source) {
  const glyphs = new Map();
  for (const line of String(source ?? "").split("\n")) {
    const at = line.indexOf(":");
    if (at < 1 || line[0] === "#") continue;
    const hex = line.slice(at + 1).trim();
    const w = hex.length === 64 ? 16 : hex.length === 32 ? 8 : 0;
    if (!w) continue;
    const rows = [];
    for (let r = 0; r < 16; r++) rows.push(parseInt(hex.slice((r * w) / 4, ((r + 1) * w) / 4), 16));
    glyphs.set(parseInt(line.slice(0, at), 16), { w, rows });
  }
  return { h: 16, glyphs };
}

const glyphOf = (font, ch) => font.glyphs.get(ch.codePointAt(0)) ?? null;
/** A character's width: its glyph's; 16 for one the font lacks beyond Latin, 8 for the rest. */
const advance = (font, ch) => glyphOf(font, ch)?.w ?? (ch.codePointAt(0) > 0x2e7f ? 16 : 8);
/** How wide a piece of text is on one line, in px. */
export const widthOf = (font, s) => [...String(s)].reduce((n, ch) => n + advance(font, ch), 0);

// Where a line may break: after a space, and before or after any character of a script
// written without spaces (Chinese, Japanese, Korean).
const wide = (ch) => ch.codePointAt(0) > 0x2e7f;
const CLOSERS = "，。、！？；：）」』》】,.!?;:)]}%";

/** The lines a text is drawn as when none may be wider than `width` px ("\n" always starts a new one). */
export function wrap(font, s, width = Infinity) {
  const out = [];
  for (const para of String(s).split("\n")) {
    let line = "";
    let w = 0;
    // Pieces that stay whole: a word with the spaces after it, or one wide character with what closes it.
    const pieces = [];
    for (const ch of para) {
      const last = pieces[pieces.length - 1];
      if (last !== undefined && ((!wide(ch) && !wide([...last].pop()) && !/\s$/.test(last)) || CLOSERS.includes(ch) || (/\s/.test(ch) && !wide(ch)))) pieces[pieces.length - 1] += ch;
      else pieces.push(ch);
    }
    for (const piece of pieces) {
      const pw = widthOf(font, piece.trimEnd());
      if (w + pw > width && line) {
        out.push(line.trimEnd());
        line = "";
        w = 0;
      }
      line += piece;
      w += widthOf(font, piece);
    }
    out.push(line.trimEnd());
  }
  return out;
}

/**
 * Draws text with a font, its top-left at x, y. opts: width (lines wrap at it), lead (px from
 * a line to the next, 16), align ("left", "center" or "right" within `width`), lines (no more
 * than these; the last ends with …). Returns {w, h, lines}: what it took.
 */
export function write(frame, font, s, x, y, c, opts = {}) {
  const { width = Infinity, lead = 16, align = "left", lines: most = Infinity } = opts;
  let lines = wrap(font, s, width);
  if (lines.length > most) {
    lines = lines.slice(0, most);
    lines[most - 1] = `${[...lines[most - 1]].slice(0, -1).join("")}…`;
  }
  let widest = 0;
  lines.forEach((line, n) => {
    const lw = widthOf(font, line);
    widest = Math.max(widest, lw);
    let cx = Math.round(x + (Number.isFinite(width) && align !== "left" ? (align === "center" ? (width - lw) / 2 : width - lw) : 0));
    const cy = Math.round(y + n * lead);
    for (const ch of line) {
      const g = glyphOf(font, ch);
      if (g) for (let r = 0; r < 16; r++) for (let b = 0, row = g.rows[r]; b < g.w; b++) if (row & (1 << (g.w - 1 - b))) px(frame, cx + b, cy + r, c);
      cx += advance(font, ch);
    }
  });
  return { w: widest, h: lines.length ? (lines.length - 1) * lead + 16 : 0, lines: lines.length };
}
