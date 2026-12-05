// The glyphs a game's text is drawn with. The skill carries GNU Unifont whole (16 px high,
// a glyph 8 or 16 wide, every character of the Basic Multilingual Plane); a game keeps the
// part of it that its own files use, as a text file in its folder, so it runs by itself.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { inside } from "./folder.mjs";
import { closure } from "./check.mjs";

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "font");
const SOURCE = "unifont-16.0.04.hex.gz";
export const DEFAULT = "art/font.hex";
const HEAD = [
  "# Glyphs of GNU Unifont 16.0.04 (https://unifoundry.com/unifont/): the part of it this game uses.",
  "# Copyright of GNU Unifont: Roman Czyborra, Paul Hardy and its contributors.",
  "# Licensed under the SIL Open Font License, version 1.1: the text is beside this file (.license.txt).",
  "# Written by tome-game's `font` command; run it again when the game shows new characters.",
];

let all = null;
/** Every glyph of the font the skill carries: Map<code point, its rows in hex>. */
export function glyphs() {
  if (all) return all;
  all = new Map();
  for (const line of zlib.gunzipSync(fs.readFileSync(path.join(DIR, SOURCE))).toString("latin1").split("\n")) {
    const at = line.indexOf(":");
    if (at > 0) all.set(parseInt(line.slice(0, at), 16), line.slice(at + 1).trim());
  }
  return all;
}

/** A font file's code points: Set<number> (a game's `art/font.hex`). */
export function readCodes(text) {
  const out = new Set();
  for (const line of String(text).split("\n")) {
    const m = line.match(/^([0-9A-Fa-f]{4,6}):[0-9A-Fa-f]+\s*$/);
    if (m) out.add(parseInt(m[1], 16));
  }
  return out;
}

/** The files whose characters a game may show: game.json, its data and levels, and the code its rules and picture reach. */
export function textFiles(root, game) {
  const out = new Set(["game.json", ...game.data, ...game.scenes.map((s) => s.level).filter(Boolean)]);
  for (const entry of [game.rules, game.draw]) if (entry && inside(root, entry)) for (const rel of closure(root, entry).files) out.add(rel);
  return [...out].filter((rel) => inside(root, rel));
}

/** The code points a game's files hold that a font can draw: printable ASCII always, then every other character found. */
export function codesOf(root, game) {
  const codes = new Set();
  for (let c = 0x20; c < 0x7f; c++) codes.add(c);
  for (const rel of textFiles(root, game)) for (const ch of fs.readFileSync(path.join(root, rel), "utf8")) if (ch.codePointAt(0) > 0x7e && ch.codePointAt(0) !== 0xfeff) codes.add(ch.codePointAt(0));
  return codes;
}

const shown = (codes, max = 24) => [...codes].slice(0, max).map((c) => String.fromCodePoint(c)).join(" ") + (codes.length > max ? ` … (${codes.length})` : "");

/**
 * Writes the game's font file: the glyphs of every character its files use.
 * → {font, glyphs, added, dropped, missing, next?}: `added` the characters new since the
 * file was last written, `missing` the ones the font has no glyph for (drawn as a gap).
 */
export function writeFont(root, game) {
  const rel = game.font ?? DEFAULT;
  const file = path.join(root, ...rel.split("/"));
  const have = fs.existsSync(file) ? readCodes(fs.readFileSync(file, "utf8")) : new Set();
  const want = [...codesOf(root, game)].sort((a, b) => a - b);
  const font = glyphs();
  const missing = want.filter((c) => !font.has(c));
  const lines = want.filter((c) => font.has(c)).map((c) => `${c.toString(16).toUpperCase().padStart(4, "0")}:${font.get(c)}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${[...HEAD, ...lines].join("\n")}\n`);
  fs.writeFileSync(`${file}.license.txt`, `${HEAD.slice(0, 3).map((l) => l.slice(2)).join("\n")}\n\n${fs.readFileSync(path.join(DIR, "OFL-1.1.txt"), "utf8")}`);
  const added = want.filter((c) => font.has(c) && !have.has(c));
  return {
    font: rel,
    glyphs: lines.length,
    added: shown(added),
    dropped: [...have].filter((c) => !want.includes(c)).length,
    ...(missing.length ? { missing: shown(missing) } : {}),
    ...(game.font ? {} : { next: `add "font": ${JSON.stringify(rel)} to game.json: the rules and the picture then get the file as files[game.font]` }),
  };
}

/** What `check` says about a game's font: [{file, problem}]. */
export function fontProblems(root, game) {
  if (!game.font) return [];
  const real = inside(root, game.font);
  if (!real) return [];
  const have = readCodes(fs.readFileSync(real, "utf8"));
  if (have.size === 0) return [{ file: game.font, problem: "no glyphs in it: a line is `<code point in hex>:<rows in hex>`; the `font` command writes the file" }];
  const font = glyphs();
  const lacking = [...codesOf(root, game)].filter((c) => !have.has(c) && font.has(c));
  return lacking.length ? [{ file: game.font, problem: `the game's files use ${lacking.length} characters it has no glyph for (${shown(lacking, 12)}): run \`font\` again` }] : [];
}


