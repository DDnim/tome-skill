// A game's folder on disk: its game.json as the page and the commands read it, the files
// inside it that may be read, and one signature of everything in it.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { normalizeGame } from "./run.mjs";

export const INDEX = "game.json";
const MAX_INDEX = 1024 * 1024;

export const isFile = (p) => fs.statSync(p, { throwIfNoEntry: false })?.isFile() === true;
export const isDir = (p) => fs.statSync(p, { throwIfNoEntry: false })?.isDirectory() === true;
export const shortHash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);

/** A path inside a folder as written in a file or asked for by the page: its parts, or null when it may not name a file. */
export function relParts(rel) {
  if (typeof rel !== "string" || !rel || rel.length > 400 || rel.includes("\0") || rel.includes("\\") || rel.startsWith("/")) return null;
  const parts = rel.split("/");
  if (parts.some((s) => s === "" || s === "." || s === ".." || s.startsWith("."))) return null;
  return parts;
}

/** The real file `rel` names inside `root`, or null. */
export function inside(root, rel) {
  const parts = relParts(rel);
  if (!parts) return null;
  let real;
  try {
    real = fs.realpathSync(path.join(root, ...parts));
  } catch {
    return null;
  }
  if (!real.startsWith(root + path.sep) || !isFile(real)) return null;
  return path.relative(root, real).split(path.sep).some((s) => s.startsWith(".")) ? null : real;
}

/** game.json as it is used, and what is wrong with it: {game, problems: [{file, problem}], bytes}. */
export function readGame(root) {
  const file = path.join(root, INDEX);
  let bytes = null;
  try {
    bytes = fs.readFileSync(file);
  } catch {
    return { game: normalizeGame({ title: path.basename(root) }).game, problems: [{ file: INDEX, problem: `there is no ${INDEX}` }], bytes: null };
  }
  let raw = null;
  const problems = [];
  if (bytes.length > MAX_INDEX) problems.push({ file: INDEX, problem: "it is larger than 1 MB" });
  else {
    try {
      raw = JSON.parse(bytes.toString("utf8"));
    } catch (e) {
      problems.push({ file: INDEX, problem: `it is not JSON: ${e.message}` });
    }
  }
  const n = normalizeGame(raw ?? { title: path.basename(root) });
  if (raw !== null) for (const p of n.problems) problems.push({ file: INDEX, problem: p });
  n.game.title ??= path.basename(root);
  return { game: n.game, problems, bytes };
}

/** Every file of the folder that is not hidden (four levels deep at most): [{rel, size, mtime}], in order. */
export function walk(root, max = 4000) {
  const out = [];
  const go = (dir, depth) => {
    let names = [];
    try {
      names = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const d of names.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (d.name.startsWith(".") || d.name === "node_modules" || out.length >= max) continue;
      const p = path.join(dir, d.name);
      if (d.isDirectory()) depth < 4 && go(p, depth + 1);
      else if (d.isFile()) {
        const st = fs.statSync(p, { throwIfNoEntry: false });
        if (st) out.push({ rel: path.relative(root, p).split(path.sep).join("/"), size: st.size, mtime: Math.floor(st.mtimeMs) });
      }
    }
  };
  go(root, 0);
  return out;
}

/** One signature of the folder's files but `skip` (no reading: sizes and times). */
export function signature(root, skip = []) {
  return shortHash(walk(root).filter((f) => !skip.includes(f.rel)).map((f) => `${f.rel}:${f.size}:${f.mtime}`).join("\n"));
}

/** The folder a game keeps its counted runs in, and each one's file there. */
export const RUNS = "runs";
export const runFiles = (root) => walk(root).map((f) => f.rel).filter((rel) => /^runs\/[\w.-]+\.json$/.test(rel));

/**
 * What a file holds, as a short hash. Read again only when its size or time changed, or when
 * it was written a moment ago (two writes of one size inside the clock's step look alike).
 */
const held = new Map();
function holding(root, f) {
  const at = `${f.size}:${f.mtime}`;
  if (f.size > 32 * 1024 * 1024) return at;
  const key = `${root}\n${f.rel}`;
  const had = held.get(key);
  if (had?.at === at && Date.now() - f.mtime > 2000) return had.hash;
  let hash = at;
  try {
    hash = crypto.createHash("sha256").update(fs.readFileSync(path.join(root, f.rel))).digest("hex").slice(0, 16);
  } catch {
    // Gone between the listing and the reading: its size and time stand for it.
  }
  held.set(key, { at, hash });
  return hash;
}

/**
 * One signature of what a count depends on: what every file holds, but the kept results
 * themselves and the notes (the game's `docs`, and any other .md file: a recipe, a readme).
 * A kept result says which one it was counted under; when the folder's differs, the result
 * is from before a change. It is of what the files hold, not of when they were written: a
 * number moved and brought back, or the folder copied, leaves the results as they were.
 */
export function playSignature(root, game) {
  return shortHash(walk(root).filter((f) => !f.rel.startsWith(`${RUNS}/`) && !game.docs.includes(f.rel) && !/\.md$/i.test(f.rel)).map((f) => `${f.rel}:${holding(root, f)}`).join("\n"));
}

export function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

export function atomicWrite(file, bytes, mode = 0o600) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`);
  try {
    fs.writeFileSync(tmp, bytes, { flag: "wx", mode });
    fs.renameSync(tmp, file);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}
