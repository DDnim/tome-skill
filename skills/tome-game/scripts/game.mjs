#!/usr/bin/env node
// tome-game: a game being designed (a folder: its rules and picture as code, its art and
// levels as text, its numbers in a file) shown in a page of this machine as boards that
// run: the person plays, stops, goes back, points at a thing and comments, moves a
// slider; an agent answers, and looks and measures for itself without a screen (shot, sim).
// One process serves the page on 127.0.0.1, and the games' own files and code from a
// second port, so that a game's code can reach neither the page nor this server's calls.
// No dependencies: Node 20+.
//
// It writes two things of an opened game, both the person's own hand: its tuning file, when
// they move a slider, and the pixels of a sheet of its art, when they paint on its board.
// `new` makes a game's folder from a template; `template` and `engine` read and write the
// person's library. Its own notes are in `~/.tome-game`: which games are open, the running
// process, the comments with their replays and pictures, the shots.

import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkGame } from "./lib/check.mjs";
import { paintSprite, parsePalette } from "./lib/formats.mjs";
import { atomicWrite, INDEX, inside, isDir, isFile, playSignature, readGame, readJson, relParts, runFiles, RUNS, shortHash, walk } from "./lib/folder.mjs";
import * as library from "./lib/library.mjs";
import { pngSize } from "./lib/png.mjs";
import { boardsOf } from "./lib/run.mjs";
import { listen, PageServer, queueOf, refuse } from "./page-server.mjs";

export const DEFAULT_PORT = 4830;
const MAX_BODY = 4 * 1024 * 1024;
const MAX_FILE = 32 * 1024 * 1024;
const MAX_COMMENT = 8000;
const MAX_SHOT = 2 * 1024 * 1024;
/** The largest sheet of art the page paints. */
const MAX_SHEET = 1024 * 1024;
const WRITE_HEADER = "x-tome-game";
const WAIT_MS = 25000;
const WAIT_STEP_MS = 250;
const TAKE_STEP_MS = 400;
/** How long the page still shows an agent as listening after its wait ended (it asks again right away). */
const LISTEN_GRACE_MS = 3000;
const here = path.dirname(fs.realpathSync(fileURLToPath(import.meta.url)));
const PAGE = path.join(here, "page");
const BOARD = path.join(here, "board");
const LIB = path.join(here, "lib");
/** The modules of lib/ a board also runs. */
const SHARED = ["formats.mjs", "run.mjs", "tally.mjs"];
const homeDir = library.homeDir;

class Fail extends Error {
  constructor(code, detail) {
    super(detail);
    this.code = code;
  }
}
const STATUS = { NotFound: 404, Forbidden: 403, Invalid: 400, Io: 500 };
const now = () => new Date().toISOString();
const num = (v) => typeof v === "number" && Number.isFinite(v);
const str = (v, max) => (typeof v === "string" && v ? v.slice(0, max) : null);

// ---- the opened games ----

export class Games {
  constructor() {
    this.note = path.join(homeDir(), "games.json");
  }

  entries() {
    const v = readJson(this.note);
    return Array.isArray(v) ? v.filter((e) => e && typeof e.root === "string") : [];
  }

  /** The opened games whose folder still exists, the last opened first: [{id, root, title, scenes, openedAt}]. */
  list() {
    const out = [];
    for (const e of this.entries()) {
      if (!isDir(e.root)) continue;
      const { game } = readGame(e.root);
      out.push({ id: shortHash(e.root), root: e.root, title: game.title, scenes: game.scenes.length, openedAt: e.openedAt });
    }
    return out.sort((a, b) => (a.openedAt < b.openedAt ? 1 : a.openedAt > b.openedAt ? -1 : 0));
  }

  /** The folder a path names: the folder itself, or the folder of its game.json. */
  static rootOf(p) {
    let real;
    try {
      real = fs.realpathSync(p);
    } catch {
      throw new Fail("NotFound", `no such folder: ${p}`);
    }
    if (isFile(real) && path.basename(real) === INDEX) real = path.dirname(real);
    if (!isDir(real)) throw new Fail("Invalid", `not a game's folder: ${p}`);
    if (!isFile(path.join(real, INDEX))) throw new Fail("NotFound", `no ${INDEX} in ${p}: make a game with \`new\``);
    return real;
  }

  /** Puts a game on the list (again: moves it to the front). */
  add(p) {
    const root = Games.rootOf(p);
    const rest = this.entries().filter((e) => e.root !== root);
    atomicWrite(this.note, Buffer.from(JSON.stringify([{ root, openedAt: now() }, ...rest], null, 2)));
    return this.get(shortHash(root));
  }

  remove(id) {
    atomicWrite(this.note, Buffer.from(JSON.stringify(this.entries().filter((e) => shortHash(e.root) !== id), null, 2)));
  }

  get(id) {
    const d = this.list().find((x) => x.id === id);
    if (!d) throw new Fail("NotFound", `no opened game ${id}`);
    return d;
  }

  /**
   * The game as the page draws it: what game.json says, its boards laid out, the tuning in
   * its file, and two revisions: `code` (every file but the tuning) and `tune` (the tuning).
   */
  read(id) {
    const d = this.get(id);
    const { game, problems } = readGame(d.root);
    const layout = boardsOf(game, { runs: runFiles(d.root) });
    const tuneReal = inside(d.root, game.tuning);
    const tuneBytes = tuneReal ? fs.readFileSync(tuneReal) : null;
    const tuning = {};
    let parsed = null;
    try {
      parsed = tuneBytes ? JSON.parse(tuneBytes.toString("utf8")) : null;
    } catch {
      parsed = null;
    }
    for (const [k, v] of Object.entries(parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {})) if (num(v)) tuning[k] = v;
    // What a board shows changes with the files it reads: each board has a revision of its own,
    // and the page draws again only the boards whose files changed.
    // The kept results of runs (`runs/`) are what their own boards show: no other board reads them.
    const files = walk(d.root).filter((f) => f.rel !== game.tuning);
    const counted = (rel) => rel.startsWith(`${RUNS}/`);
    const sigOf = (list) => shortHash(list.map((f) => `${f.rel}:${f.size}:${f.mtime}`).join("\n"));
    const sig = (keep) => sigOf(files.filter((f) => !counted(f.rel) && keep(f.rel)));
    const under = playSignature(d.root, game);
    /** Whether a kept result was counted before the game's last change. */
    const stale = (b) => b.kind === "sim" && (readJson(path.join(d.root, b.file))?.counted_under ?? under) !== under;
    const js = (rel) => /\.m?js$/.test(rel) || rel === INDEX;
    const art = (rel) => rel === game.palette || rel === game.font || game.art.includes(rel);
    const revOf = (b) =>
      b.kind === "sim"
        ? shortHash(`${sigOf(files.filter((f) => f.rel === b.file))}${stale(b) ? " stale" : ""}`)
        : b.kind === "table"
        ? shortHash(`${sig((rel) => rel === b.file || js(rel) || art(rel))} ${sigOf(files.filter((f) => counted(f.rel)))} ${layout.boards.filter((x) => stale(x)).map((x) => x.file).join(",")}`)
        : ["doc", "palette"].includes(b.kind)
        ? sig((rel) => rel === b.file)
        : b.kind === "art"
          ? sig((rel) => rel === b.file || rel === game.palette)
          : b.kind === "tuning"
            ? sig(js)
            : b.kind === "level"
              ? sig((rel) => js(rel) || art(rel) || rel === b.file || game.data.includes(rel))
              : sig((rel) => !game.docs.includes(rel));
    const code = sigOf(files);
    const tune = tuneBytes ? shortHash(tuneBytes) : "-";
    return {
      id: d.id,
      root: d.root,
      title: game.title,
      game: { size: game.size, scale: game.scale, tick: game.tick, tile: game.tile, tuning: game.tuning, scenes: game.scenes.map((s) => ({ name: s.name, title: s.title, level: s.level })) },
      boards: layout.boards.map((b) => ({ ...b, rev: revOf(b), exists: !b.file || b.kind === "tuning" || inside(d.root, b.file) !== null, ...(stale(b) ? { stale: true } : {}) })),
      notes: layout.notes,
      tuning,
      problems: problems.length,
      code,
      tune,
      rev: shortHash(`${code}\n${tune}`),
    };
  }
}

/** Writes numbers into a game's tuning file (what the page writes when a slider moves): the file's values after. */
export function writeTuning(root, values) {
  const { game } = readGame(root);
  const parts = relParts(game.tuning);
  if (!parts || !game.tuning.endsWith(".json")) throw new Fail("Invalid", "the game's tuning file is not a .json file in its folder");
  if (!values || typeof values !== "object" || Array.isArray(values)) throw new Fail("Invalid", "values");
  const file = path.join(root, ...parts);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const dir = fs.realpathSync(path.dirname(file));
  if (dir !== root && !dir.startsWith(root + path.sep)) throw new Fail("Forbidden", "the tuning file is outside the game's folder");
  if (fs.existsSync(file) && inside(root, game.tuning) === null) throw new Fail("Forbidden", "the tuning file is not a file of the game's folder");
  const before = readJson(file);
  const cur = before && typeof before === "object" && !Array.isArray(before) ? before : {};
  for (const [k, v] of Object.entries(values)) {
    if (!/^[\w.-]{1,60}$/.test(k) || !num(v)) throw new Fail("Invalid", `a tweak is a name (letters, digits, . - _) and a number: ${JSON.stringify(k)}`);
    cur[k] = v;
  }
  if (Object.keys(cur).length > 500) throw new Fail("Invalid", "too many tweaks");
  const bytes = Buffer.from(JSON.stringify(cur, null, 2) + "\n");
  atomicWrite(file, bytes, 0o644);
  return { tuning: Object.fromEntries(Object.entries(cur).filter(([, v]) => num(v))), tune: shortHash(bytes) };
}

/**
 * Paints pixels of one frame of a sheet of a game's art (what the page writes when the person
 * paints): `file` is a `.sprite` that game.json lists as art, `pixels` [[x, y, character], …]
 * in colours of the game's palette. → {text: the sheet's file after, changed: [[x, y, before, after], …]}.
 */
export function paintArt(root, file, frame, pixels) {
  const { game } = readGame(root);
  if (typeof file !== "string" || !file.endsWith(".sprite") || !game.art.includes(file)) throw new Fail("Invalid", "the file is not a .sprite sheet of the game's art");
  const real = inside(root, file);
  if (!real) throw new Fail("NotFound", `no file ${file}`);
  const colours = game.palette ? inside(root, game.palette) : null;
  if (!colours) throw new Fail("Invalid", "the game has no palette, and a sheet is painted with its colours");
  const stat = fs.statSync(real);
  if (stat.size > MAX_SHEET) throw new Fail("Invalid", "the sheet's file is too large to paint from the page");
  let done;
  try {
    done = paintSprite(fs.readFileSync(real, "utf8"), parsePalette(fs.readFileSync(colours, "utf8")), frame, pixels);
  } catch (e) {
    throw new Fail("Invalid", String(e?.message ?? e));
  }
  if (done.changed.length) atomicWrite(real, Buffer.from(done.text), stat.mode & 0o777);
  return done;
}

/** Makes a new game's folder from a template of the library: what `new` prints, before the address. */
export function makeGame(dest, template, title) {
  const lib = library.ensureLibrary();
  return library.newGame(lib.root, template, dest, { title });
}

// ---- comments ----
//
// `<home>/comments/<game id>/comments.json`: {root, next, threads}. A thread: {id, n, at,
// anchor, messages: [{from: "user" | "agent", text, at}], sent, taken, batch, resolved}.
// `anchor` (null: the whole game) says what was pointed at: {board, kind, scene, tick, at,
// thing, things, place, area, tweak, row, tweaks, replay, shot}. A comment made on a running
// board keeps beside it the replay of what the person did (`<thread id>.replay.json`) and
// the picture of that moment (`<thread id>.png`). `sent`: when the person handed it to an
// agent; `taken`: when an agent got it; `batch`: the threads sent together share one.

function commentText(v) {
  const body = typeof v === "string" ? v.trim() : "";
  if (!body) throw new Fail("Invalid", "the comment has no text");
  if (body.length > MAX_COMMENT) throw new Fail("Invalid", "the comment is too long");
  return body;
}

function cleanThing(t) {
  if (!t || typeof t !== "object" || typeof t.id !== "string") return null;
  const out = { id: t.id.slice(0, 80), kind: str(t.kind, 40), from: str(t.from, 200), placed: str(t.placed, 200) };
  if (Array.isArray(t.box) && t.box.length === 4 && t.box.every(num)) out.box = t.box.map((v) => Math.round(v * 10) / 10);
  if (t.state && typeof t.state === "object") {
    const s = JSON.stringify(t.state);
    if (s.length <= 2000) out.state = JSON.parse(s);
  }
  return out;
}

function cleanPlace(p) {
  if (!p || typeof p !== "object" || !relParts(p.file)) return null;
  const n = (v) => (Number.isInteger(v) && v >= 0 && v < 1e7 ? v : null);
  return { file: p.file, line: n(p.line), col: n(p.col), ch: str(p.ch, 8), what: str(p.what, 300), text: str(p.text, 600) };
}

export function cleanAnchor(a) {
  if (a === null || a === undefined) return null;
  if (typeof a !== "object" || typeof a.board !== "string" || !a.board || a.board.length > 300) throw new Fail("Invalid", "anchor");
  const out = { board: a.board, kind: str(a.kind, 20), scene: str(a.scene, 60) };
  if (Number.isInteger(a.tick) && a.tick >= 0) out.tick = a.tick;
  if (Array.isArray(a.at) && a.at.length === 2 && a.at.every(num)) out.at = a.at.map((v) => Math.round(v * 10) / 10);
  if (Array.isArray(a.rect) && a.rect.length === 4 && a.rect.every(num)) out.rect = a.rect.map((v) => Math.round(v * 10) / 10);
  out.thing = cleanThing(a.thing);
  out.things = Array.isArray(a.things) ? a.things.slice(0, 20).map(cleanThing).filter(Boolean) : [];
  out.place = cleanPlace(a.place);
  if (a.area && typeof a.area === "object" && relParts(a.area.file)) {
    const pair = (v) => (Array.isArray(v) && v.length === 2 && v.every((x) => Number.isInteger(x) && x >= 0) ? v : null);
    out.area = { file: a.area.file, lines: pair(a.area.lines), cols: pair(a.area.cols), text: str(a.area.text, 3000), what: str(a.area.what, 200) };
  }
  if (str(a.key, 200)) out.key = a.key.slice(0, 200);
  if (str(a.tweak, 60)) out.tweak = a.tweak.slice(0, 60);
  if (str(a.row, 200)) out.row = a.row.slice(0, 200);
  // About the board itself, no place on it (said in a shell's reply box).
  if (a.whole === true) out.whole = true;
  if (a.tweaks && typeof a.tweaks === "object") {
    const changed = {};
    for (const [k, v] of Object.entries(a.tweaks).slice(0, 60)) if (/^[\w.-]{1,60}$/.test(k) && Array.isArray(v) && v.length === 2 && v.every(num)) changed[k] = v;
    if (Object.keys(changed).length) out.tweaks = changed;
  }
  return out;
}

/** A replay as the page sends it, made safe to keep: or null. */
export function cleanReplay(r) {
  if (!r || typeof r !== "object" || !Array.isArray(r.inputs) || r.inputs.length > 200000) return null;
  const inputs = [];
  for (const e of r.inputs) {
    if (!Array.isArray(e) || !Number.isInteger(e[0]) || e[0] < 0 || e[0] > 1e7 || typeof e[1] !== "string" || e[1].length > 400) return null;
    inputs.push([e[0], e[1]]);
  }
  const tuning = {};
  for (const [k, v] of Object.entries(r.tuning && typeof r.tuning === "object" ? r.tuning : {}).slice(0, 500)) if (/^[\w.-]{1,60}$/.test(k) && num(v)) tuning[k] = v;
  const whole = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
  return { tome: "replay", version: 1, scene: str(r.scene, 60), seed: num(r.seed) ? r.seed : 1, at: whole(r.at), ticks: whole(r.ticks), inputs, tuning };
}

/** A picture as the page sends it (a PNG as a data: address): its bytes, or null. */
export function cleanShot(v) {
  const head = "data:image/png;base64,";
  if (typeof v !== "string" || !v.startsWith(head) || v.length > MAX_SHOT * 1.4) return null;
  const bytes = Buffer.from(v.slice(head.length), "base64");
  return bytes.length <= MAX_SHOT && pngSize(bytes) ? bytes : null;
}

// What a thread waits for, read from it (the same in every tome skill):
// "pending" (the person's last words, kept and not sent), "queued" (sent; no
// agent has taken them yet), "taken" (an agent got them), "answered" (the
// agent spoke last).
const lastOf = (t) => t.messages[t.messages.length - 1];
export function threadState(t) {
  if (lastOf(t)?.from !== "user") return "answered";
  return !t.sent ? "pending" : !t.taken ? "queued" : "taken";
}
/** The person's words added to a thread an agent took, since the agent last read it (comment-status, comment-reply). */
const unheard = (t) => (t.taken && Number.isInteger(t.heard) ? t.messages.slice(t.heard).filter((m) => m.from === "user") : []);
const MAX_STEPS = 40;
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The order threads go to an agent: as they were sent; those sent together, as they were written. */
const byQueue = (a, b) => cmp(a.sent ?? "", b.sent ?? "") || cmp(lastOf(a)?.at ?? "", lastOf(b)?.at ?? "") || a.n - b.n;

export class Comments {
  constructor() {
    this.root = path.join(homeDir(), "comments");
  }

  load(d) {
    const v = readJson(path.join(this.root, d.id, "comments.json"));
    if (v && Array.isArray(v.threads)) return { root: d.root, next: Number(v.next) || v.threads.length + 1, threads: v.threads };
    return { root: d.root, next: 1, threads: [] };
  }

  store(data) {
    atomicWrite(path.join(this.root, shortHash(data.root), "comments.json"), Buffer.from(JSON.stringify(data, null, 2)));
  }

  /** The file kept beside a thread: its replay (`replay.json`) or its picture (`png`). */
  kept(root, id, ext) {
    return path.join(this.root, shortHash(root), `${id}.${ext}`);
  }

  all() {
    let names = [];
    try {
      names = fs.readdirSync(this.root);
    } catch {
      return [];
    }
    const out = [];
    for (const name of names.sort()) {
      const v = readJson(path.join(this.root, name, "comments.json"));
      if (v && typeof v.root === "string" && Array.isArray(v.threads) && name === shortHash(v.root)) out.push(v);
    }
    return out;
  }

  find(id) {
    for (const data of this.all()) {
      const thread = data.threads.find((t) => t.id === id);
      if (thread) return { data, thread };
    }
    throw new Fail("NotFound", `no comment ${id}`);
  }

  /** The thread of that id, when it waits for the person to send it (pending): {data, thread}. */
  pending(id) {
    const got = this.find(id);
    if (got.thread.resolved || threadState(got.thread) !== "pending") throw new Fail("Invalid", "the comment is not waiting to be sent");
    return got;
  }

  add(d, { anchor, text: words, send, attach }) {
    const body = commentText(words);
    const where = cleanAnchor(anchor);
    const data = this.load(d);
    const at = now();
    const id = crypto.randomBytes(5).toString("hex");
    if (where) {
      const replay = cleanReplay(attach?.replay);
      const shot = cleanShot(attach?.shot);
      if (replay) atomicWrite(this.kept(d.root, id, "replay.json"), Buffer.from(JSON.stringify(replay)));
      if (shot) atomicWrite(this.kept(d.root, id, "png"), shot);
      where.replay = Boolean(replay);
      where.shot = Boolean(shot);
    }
    const thread = { id, n: data.next, at, anchor: where, messages: [{ from: "user", text: body, at }], sent: send ? at : null, taken: null, batch: null, resolved: false };
    data.next += 1;
    data.threads.push(thread);
    this.store(data);
    return thread;
  }

  /**
   * One more message in a thread. The person's opens it again, sent alone or kept pending, and starts a new
   * round (the agent's steps go); sent while an agent works on it (taken), it is added to that work instead: the
   * agent hears it at its next comment-status or comment-reply. An agent's may resolve it; it is refused while
   * the person added words the agent has not heard (they are in the error, and now heard).
   */
  say(id, from, words, { send = false, resolve = false } = {}) {
    const { data, thread } = this.find(id);
    const at = now();
    const body = commentText(words);
    if (from === "user" && send && !thread.resolved && threadState(thread) === "taken") {
      thread.messages.push({ from, text: body, at });
      this.store(data);
      return { data, thread };
    }
    if (from !== "user") {
      const added = unheard(thread);
      if (added.length) {
        thread.heard = thread.messages.length;
        this.store(data);
        throw new Fail("Invalid", `while you worked the person added: ${added.map((m) => JSON.stringify(m.text)).join(" ")} Take it in, then reply again.`);
      }
    }
    thread.messages.push({ from, text: body, at });
    if (from === "user") {
      thread.sent = send ? at : null;
      thread.taken = null;
      thread.batch = null;
      thread.resolved = false;
      thread.steps = [];
    } else if (resolve) thread.resolved = true;
    this.store(data);
    return { data, thread };
  }

  /**
   * What the agent does now on a thread it took, in a line: the page shows it at the thread while it works.
   * Returns, as `added`, what the person said to the thread since the agent last read it.
   */
  status(id, words) {
    const { data, thread } = this.find(id);
    if (thread.resolved || threadState(thread) !== "taken") throw new Fail("Invalid", "the comment is not one an agent took and works on");
    const steps = (thread.steps ??= []);
    steps.push({ text: commentText(words).slice(0, 300), at: now() });
    if (steps.length > MAX_STEPS) steps.splice(0, steps.length - MAX_STEPS);
    const added = unheard(thread);
    thread.heard = thread.messages.length;
    this.store(data);
    return { data, thread, added };
  }

  /** Sends one pending thread, alone. */
  send(id) {
    const { data, thread } = this.pending(id);
    thread.sent = now();
    thread.taken = null;
    thread.batch = null;
    this.store(data);
    return { data, thread };
  }

  /** Sends every pending thread of the game together, as one batch: {data, threads (in the order written), batch}. */
  sendAll(d) {
    const data = this.load(d);
    const threads = data.threads.filter((t) => !t.resolved && threadState(t) === "pending").sort(byQueue);
    const at = now();
    const batch = threads.length > 1 ? crypto.randomBytes(4).toString("hex") : null;
    for (const t of threads) Object.assign(t, { sent: at, taken: null, batch });
    if (threads.length) this.store(data);
    return { data, threads, batch };
  }

  /** Takes a sent thread no agent has taken yet back to pending. */
  unsend(id) {
    const { data, thread } = this.find(id);
    if (thread.resolved || threadState(thread) !== "queued") throw new Fail("Invalid", "the comment is not waiting for an agent");
    thread.sent = null;
    thread.batch = null;
    this.store(data);
    return { data, thread };
  }

  /** Rewrites a pending thread's last words. */
  edit(id, words) {
    const { data, thread } = this.pending(id);
    lastOf(thread).text = commentText(words);
    this.store(data);
    return { data, thread };
  }

  /** Deletes a pending thread's last words; the whole thread (and what is kept beside it) when they were all it held. */
  drop(id) {
    const { data, thread } = this.pending(id);
    const whole = thread.messages.length === 1;
    if (whole) {
      data.threads = data.threads.filter((t) => t !== thread);
      for (const ext of ["replay.json", "png"]) fs.rmSync(this.kept(data.root, id, ext), { force: true });
    } else thread.messages.pop();
    this.store(data);
    return { data, thread: whole ? null : thread };
  }

  resolve(id, resolved) {
    const { data, thread } = this.find(id);
    thread.resolved = Boolean(resolved);
    this.store(data);
    return { data, thread };
  }

  /** Every thread sent and not yet taken (of that game; null: of any), marked taken: [{data, thread}], in the order they were sent. */
  take(d) {
    const out = [];
    const at = now();
    for (const data of d === null ? this.all() : [this.load(d)]) {
      const mine = data.threads.filter((t) => !t.resolved && threadState(t) === "queued");
      if (mine.length === 0) continue;
      for (const thread of mine) {
        thread.taken = at;
        thread.heard = thread.messages.length;
        thread.steps = [];
        out.push({ data, thread });
      }
      this.store(data);
    }
    return out.sort((a, b) => byQueue(a.thread, b.thread));
  }
}

/** A thread as an agent reads it. */
function describeThread(comments, root, thread) {
  const a = thread.anchor;
  // The file to open first: where it is written (a level's tile), else the row of data it comes from.
  const place = a?.place?.file ?? a?.area?.file ?? a?.thing?.placed?.replace(/:\d+:\d+$/, "") ?? a?.thing?.from?.replace(/#.*$/, "") ?? null;
  const kept = (flag, ext) => (flag && isFile(comments.kept(root, thread.id, ext)) ? comments.kept(root, thread.id, ext) : null);
  const drop = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0)));
  return {
    id: thread.id,
    n: thread.n,
    game: root,
    board: a?.board ?? null,
    ...(a ? drop({ kind: a.kind, scene: a.scene, tick: a.tick, at: a.at, thing: a.thing ? drop(a.thing) : null, things: a.things.map(drop), place: a.place ? drop(a.place) : null, area: a.area ? drop(a.area) : null, tweak: a.tweak, row: a.row, tweaks: a.tweaks }) : {}),
    file: place && relParts(place) ? path.join(root, ...place.split("/")) : path.join(root, INDEX),
    replay: kept(a?.replay, "replay.json"),
    shot: kept(a?.shot, "png"),
    messages: thread.messages,
    steps: thread.steps ?? [],
    state: threadState(thread),
    sent: Boolean(thread.sent),
    batch: thread.batch ?? null,
    resolved: thread.resolved,
    ...(isDir(root) ? {} : { note: "this game's folder is gone" }),
  };
}

// ---- the servers ----

const TYPES = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json",
  txt: "text/plain; charset=utf-8",
  md: "text/plain; charset=utf-8",
  sprite: "text/plain; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  ico: "image/x-icon",
  woff2: "font/woff2",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
};
const typeOf = (file) => TYPES[path.extname(file).slice(1).toLowerCase()] ?? "application/octet-stream";

/** The addresses the page is reached at, at a port: this machine by its names, and the tailnet's while shared. */
const origins = (ctx, port) => ["127.0.0.1", "localhost", ...(ctx.hosts ?? [])].map((h) => `http://${h}:${port}`).join(" ");
/** The page: itself, and the boards from the second port. */
const pageCsp = (ctx) =>
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src ${origins(ctx, ctx.play ?? 0)}; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`;
/** A board, and the game's own page: its own port only, shown inside the page only. */
const boardCsp = (ctx) =>
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; frame-src 'none'; object-src 'none'; frame-ancestors ${origins(ctx, ctx.port)}; base-uri 'none'; form-action 'none'`;

/** The file a path names under the page's folder. `/` and `/g/…` (a game's address) are the page itself. */
function pageFile(urlPath) {
  const rel = urlPath.replace(/^\/+/, "");
  if (rel === "" || rel === "g" || rel.startsWith("g/")) return path.join(PAGE, "index.html");
  const parts = relParts(rel);
  return parts ? path.join(PAGE, ...parts) : null;
}

/** Answers one request of the page: {status, type, body, headers?}. `req`: {method, path, query (URLSearchParams), headers, body (Buffer)}. */
export async function handle(ctx, req) {
  const json = (status, value) => ({ status, type: TYPES.json, body: Buffer.from(JSON.stringify(value)) });
  const text = (status, s) => ({ status, type: TYPES.txt, body: Buffer.from(s) });
  const bad = (detail) => json(400, { code: "Invalid", detail });
  // Only a page this process served may ask (or no page: a command line). A board is served
  // from the second port: its origin is not the page's, so a game's code can not call.
  const no = refuse(req, { write: WRITE_HEADER });
  if (no) return text(403, no);

  const games = (ctx.games ??= new Games());
  const comments = (ctx.comments ??= new Comments());
  /** The agents waiting for a comment now: a key → {id (null: any game), until}. */
  const waiters = (ctx.waiters ??= new Map());
  const listening = (id) => [...waiters.values()].some((w) => w.until > Date.now() && (w.id === null || w.id === id));
  const body = () => {
    try {
      const v = JSON.parse(req.body.toString("utf8"));
      return v && typeof v === "object" && !Array.isArray(v) ? v : null;
    } catch {
      return null;
    }
  };
  const ms = () => {
    const n = Number(req.query.get("ms"));
    return Number.isFinite(n) && req.query.get("ms") !== null ? Math.min(WAIT_MS, Math.max(0, n)) : WAIT_MS;
  };
  const read = (id) => ({ ...games.read(id), play: ctx.play ?? null });
  try {
    const route = `${req.method} ${req.path}`;
    if (route === "GET /api/ping") return json(200, { ok: true, pid: process.pid, build: ctx.build, home: homeDir(), play: ctx.play ?? null });
    if (route === "GET /api/queue") return json(200, queueOf(games.list().map((d) => ({ ...d, threads: comments.load(d).threads, listening: listening(d.id) }))));
    if (route === "GET /api/games") return json(200, { games: games.list().map((d) => ({ ...d, open: comments.load(d).threads.filter((t) => !t.resolved).length })) });
    if (route === "GET /api/game") {
      const id = req.query.get("id");
      if (id === null) return bad("id");
      return json(200, read(id));
    }
    if (route === "GET /api/wait") {
      // Answers when the game is no longer at `rev` (the game as it is now; `rev: null`: gone), or after a while with the same rev.
      const id = req.query.get("id");
      const seen = req.query.get("rev");
      if (id === null || seen === null) return bad("id and rev");
      const until = Date.now() + ms();
      for (;;) {
        let d;
        try {
          d = read(id);
        } catch (e) {
          if (e instanceof Fail && e.code === "NotFound") return json(200, { rev: null });
          throw e;
        }
        if (d.rev !== seen) return json(200, d);
        if (Date.now() >= until || req.gone?.()) return json(200, { rev: seen });
        await new Promise((r) => setTimeout(r, WAIT_STEP_MS));
      }
    }
    if (route === "POST /api/tuning") {
      // A slider moved: {values: {name: number}} go into the game's tuning file.
      const id = req.query.get("id");
      if (id === null) return bad("id");
      const b = body();
      if (!b) return bad("the body is not a JSON object");
      const d = games.get(id);
      const done = writeTuning(d.root, b.values);
      return json(200, { ...done, rev: games.read(id).rev });
    }
    if (route === "POST /api/paint") {
      // The person painted: {file, frame, pixels: [[x, y, character], …]} go into that sheet of the game's art.
      const id = req.query.get("id");
      if (id === null) return bad("id");
      const b = body();
      if (!b) return bad("the body is not a JSON object");
      const d = games.get(id);
      const done = paintArt(d.root, b.file, b.frame, b.pixels);
      return json(200, { ...done, game: read(id) });
    }
    if (route === "GET /api/replay") {
      // What the person did before a comment, to show that moment again.
      const id = req.query.get("id");
      const thread = req.query.get("thread");
      if (id === null || thread === null) return bad("id and thread");
      const d = games.get(id);
      if (!/^[0-9a-f]{10}$/.test(thread)) return bad("thread");
      const v = readJson(comments.kept(d.root, thread, "replay.json"));
      if (!v) throw new Fail("NotFound", "that comment has no replay");
      return json(200, v);
    }
    if (route === "GET /api/shot") {
      // The picture of the moment a comment was made at.
      const id = req.query.get("id");
      const thread = req.query.get("thread");
      if (id === null || thread === null) return bad("id and thread");
      const d = games.get(id);
      if (!/^[0-9a-f]{10}$/.test(thread)) return bad("thread");
      const f = comments.kept(d.root, thread, "png");
      if (!isFile(f)) throw new Fail("NotFound", "that comment has no picture");
      return { status: 200, type: TYPES.png, body: fs.readFileSync(f) };
    }
    if (route === "GET /api/comments") {
      const id = req.query.get("id");
      if (id === null) return bad("id");
      return json(200, { threads: comments.load(games.get(id)).threads, listening: listening(id) });
    }
    if (route === "POST /api/comments") {
      // What the page does: {op: "new", anchor, text, send?, attach?}, {op: "say", id, text, send?} (send: alone,
      // now; else it waits, pending), {op: "send", id}, {op: "send-all"}, {op: "unsend", id}, {op: "edit", id,
      // text}, {op: "drop", id}, {op: "resolve", id, resolved}.
      const id = req.query.get("id");
      if (id === null) return bad("id");
      const d = games.get(id);
      const b = body();
      if (!b) return bad("the body is not a JSON object");
      if (b.op === "new") return json(200, { thread: comments.add(d, { anchor: b.anchor, text: b.text, send: b.send === true, attach: b.attach }) });
      if (b.op === "send-all") {
        const r = comments.sendAll(d);
        return json(200, { threads: r.threads, batch: r.batch });
      }
      if (typeof b.id !== "string") return bad("id");
      if (comments.find(b.id).data.root !== d.root) throw new Fail("NotFound", `no comment ${b.id}`);
      if (b.op === "say") return json(200, { thread: comments.say(b.id, "user", b.text, { send: b.send === true }).thread });
      if (b.op === "send") return json(200, { thread: comments.send(b.id).thread });
      if (b.op === "unsend") return json(200, { thread: comments.unsend(b.id).thread });
      if (b.op === "edit") return json(200, { thread: comments.edit(b.id, b.text).thread });
      if (b.op === "drop") return json(200, { thread: comments.drop(b.id).thread });
      if (b.op === "resolve") return json(200, { thread: comments.resolve(b.id, b.resolved !== false).thread });
      return bad("op");
    }
    if (route === "POST /api/comments/take") {
      // An agent's wait: everything the person sent that no agent has taken, in the order sent ({thread: the
      // first, also: the rest}), or {thread: null} after a while. While it waits the page shows it listening.
      const id = req.query.get("id");
      const d = id === null ? null : games.get(id);
      const until = Date.now() + ms();
      const key = crypto.randomUUID();
      waiters.set(key, { id, until: until + LISTEN_GRACE_MS });
      try {
        for (;;) {
          const [first, ...rest] = comments.take(d).map((g) => describeThread(comments, g.data.root, g.thread));
          if (first) return json(200, { thread: first, also: rest });
          if (Date.now() >= until || req.gone?.()) return json(200, { thread: null });
          await new Promise((r) => setTimeout(r, TAKE_STEP_MS));
        }
      } finally {
        if (req.gone?.()) waiters.delete(key);
        else waiters.get(key).until = Date.now() + LISTEN_GRACE_MS;
        for (const [k, w] of waiters) if (w.until <= Date.now()) waiters.delete(k);
      }
    }
    if (req.path.startsWith("/api/")) return text(404, "no such call");
    if (req.method !== "GET" && req.method !== "HEAD") return text(405, "GET only");
    const f = pageFile(req.path);
    if (!f || !isFile(f)) return text(404, "not found\n");
    return { status: 200, type: typeOf(f), body: fs.readFileSync(f) };
  } catch (e) {
    if (e instanceof Fail) return json(STATUS[e.code] ?? 500, { code: e.code, detail: e.message });
    return json(500, { code: "Io", detail: String(e?.message ?? e) });
  }
}

/**
 * Answers one request of the second port: the boards (`/b/…`, what runs a game inside the
 * page), what they share with the commands (`/lib/…`) and an opened game's own files
 * (`/f/<id>/…`). It only reads, and has no calls.
 */
export function handlePlay(ctx, req) {
  const text = (status, s) => ({ status, type: TYPES.txt, body: Buffer.from(s) });
  const no = refuse(req, { write: WRITE_HEADER, paths: [] });
  if (no) return text(403, no);
  if (req.method !== "GET" && req.method !== "HEAD") return text(405, "GET only");
  const games = (ctx.games ??= new Games());
  const file = (f) => (isFile(f) ? { status: 200, type: typeOf(f), body: fs.readFileSync(f) } : text(404, "not found\n"));
  try {
    const b = req.path.match(/^\/b\/([\w.-]+)$/);
    if (b && !b[1].startsWith(".")) return file(path.join(BOARD, b[1]));
    const l = req.path.match(/^\/lib\/([\w.-]+)$/);
    if (l) return SHARED.includes(l[1]) ? file(path.join(LIB, l[1])) : text(404, "not found\n");
    const fm = req.path.match(/^\/f\/([0-9a-f]{16})\/(.+)$/);
    if (fm) {
      const real = inside(games.get(fm[1]).root, fm[2]);
      if (!real) return text(404, "not found\n");
      if (fs.statSync(real).size > MAX_FILE) return text(413, "too large\n");
      return { status: 200, type: typeOf(real), body: fs.readFileSync(real) };
    }
    return text(404, "not found\n");
  } catch (e) {
    if (e instanceof Fail) return text(STATUS[e.code] ?? 500, `${e.message}\n`);
    return text(500, "error\n");
  }
}

function answerPlay(ctx, req, res) {
  let out;
  try {
    const url = new URL(req.url, "http://x");
    const pathname = decodeURIComponent(url.pathname);
    if (pathname.includes("\0")) throw new Error("nul");
    out = handlePlay(ctx, { method: req.method, path: pathname, query: url.searchParams, headers: req.headers, hosts: [...(ctx.hosts ?? [])] });
  } catch {
    out = { status: 400, type: TYPES.txt, body: Buffer.from("bad request\n") };
  }
  req.resume();
  res.writeHead(out.status, {
    "Content-Type": out.type,
    "Content-Length": out.body.length,
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Resource-Policy": "same-site",
    "Content-Security-Policy": boardCsp(ctx),
  });
  res.end(req.method === "HEAD" ? undefined : out.body);
}

/** Which copy of the script and its pages this is: a process of another build is replaced by `open`. */
function ownBuild() {
  const files = [path.join(here, "game.mjs")];
  for (const dir of [PAGE, BOARD, LIB]) {
    try {
      for (const f of fs.readdirSync(dir).sort()) files.push(path.join(dir, f));
    } catch {
      // no such folder
    }
  }
  return shortHash(files.map((f) => Math.floor(fs.statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0).toString(36)).join("-"));
}

export const shell = new PageServer({
  name: "tome-game",
  kind: "game",
  script: path.join(here, "game.mjs"),
  home: homeDir,
  build: ownBuild,
  // An app embeds the page (`?embed=team`, docs/EMBED.md), and finds a game's page by its folder.
  embed: true,
  shell: true,
  works: (ctx) => (ctx.games ??= new Games()).list().map((d) => ({ id: d.id, root: d.root, url: `/g/${d.id}`, title: d.title })),
});

/** Serves until the process ends: the page at the port, the games' own files and code at the next free one. */
export function serve(firstPort = DEFAULT_PORT) {
  const ctx = {};
  return shell.serve(firstPort, {
    handle,
    csp: () => pageCsp(ctx),
    maxBody: MAX_BODY,
    ctx,
    setup: async ({ port }) => {
      const play = http.createServer((req, res) => answerPlay(ctx, req, res));
      ctx.play = await listen(play, port + 1, port);
      shell.alsoShare(play);
      return { play: ctx.play };
    },
    note: () => `(games' files at port ${ctx.play})`,
  });
}

function fail(message) {
  console.error(`tome-game: ${message}`);
  process.exit(2);
}

const USAGE = `tome-game: a game being designed, as boards that run in a page of this machine, with comments an agent answers

game.mjs new FOLDER --from TEMPLATE     make a game's folder from a template of the library and open it; prints {url, root, recipe, …}
           --title TITLE                its name (default: the folder's)
game.mjs open [FOLDER]                  start it if needed and open the game in FOLDER; prints {url, …} (no FOLDER: the list of opened games)
           --board ID                   the address of that board alone (play:<scene>, level:<scene>, art:<file>, tuning, …)
game.mjs list                           the opened games: [{id, root, title, url, comments}]
game.mjs check FOLDER                   what is wrong with the game's files and code: {problems, issues}; exits 1 while there are any
game.mjs close FOLDER                   take it off the list (the files stay)
game.mjs status | stop | serve          whether it runs and what is open; end it; run it here, in the foreground
game.mjs share                          let devices on your tailnet (Tailscale) open it, by a link that holds a key; --off ends it

game.mjs shot FOLDER [--scene S]        draw a scene into a PNG without a browser: prints {shots: [{png, tick, things}]}
           --replay FILE --tick N[,N…]  as it is after that replay's first N ticks (no --tick: where the replay stopped)
           --whole | --boxes | --scale N   the whole level at once; every thing's box drawn; screen pixels a pixel
           --layer NAME[,NAME]             with the picture's own design aids (the draw module's layers)
           -o FOLDER                    where the PNGs go (shot) and the bots' replays (sim); otherwise among the skill's notes
game.mjs shot FOLDER FILE.sprite        a sprite sheet's frames side by side (--frame NAME: one), as a PNG
game.mjs shot FOLDER FILE.json          a data file's rows as the game draws them (a card's face; --row KEY: one), as a PNG
game.mjs font FOLDER                    write the game's font file (art/font.hex): the glyphs of every character its files use
game.mjs sim FOLDER --replay FILE       play a replay without a screen: what happened at which tick (--until N: its first N ticks)
game.mjs sim FOLDER --bot NAME          bots/NAME.js plays the scene once a seed: how many it won, how long, how the rest ended
           --seeds N --opt KEY=VALUE --limit TICKS
game.mjs sim FOLDER --targets           measure game.json's targets; exits 1 when one does not hold
           --scene S --set TWEAK=NUMBER    (any sim or shot) that scene; that number instead of the tuning file's

game.mjs template list                  the library's templates
game.mjs template save FOLDER --as NAME    keep a game as a template (--title, --about, --replace)
game.mjs engine list                    the library's engine modules: what each is, its side, what it needs and exports
game.mjs engine status FOLDER           the game's engine/ beside the library's: same, behind, changed, diverged, new
game.mjs engine pull FOLDER [NAME…]     copy modules from the library into the game (none named: every one that is behind; --force)
game.mjs engine promote FOLDER NAME…    put the game's changed or new modules into the library (--side rules|draw|web for a new one)
game.mjs library [FOLDER]               where the library is and what it holds; with FOLDER: use that folder from now on

game.mjs comments [FOLDER]              the open comments (of that game; none: of every game); --all: the resolved ones too
game.mjs comments [FOLDER] --wait       wait until the person sends comments; prints them (the first, and also: the rest, in order) and ends
game.mjs comment-status ID TEXT         while you work on a comment you took: what you do now, in a line, shown at it on the page;
                                        prints what the person added to it meanwhile (added)
game.mjs comment-reply ID TEXT          reply to a comment (TEXT "-": from stdin); --resolve also closes it
game.mjs comment-resolve ID             close a comment; --reopen opens it again

--port N      the first port to try (default ${DEFAULT_PORT}; the games' files are served at the next free one)
`;

const VALUES = ["from", "title", "board", "scene", "replay", "tick", "scale", "frame", "row", "layer", "until", "bot", "seeds", "limit", "as", "about", "side", "out"];

async function main(argv) {
  const [command, ...rest] = argv;
  if (!command || ["help", "--help", "-h"].includes(command)) return void process.stdout.write(USAGE);
  let port = DEFAULT_PORT;
  const words = [];
  const flags = new Set();
  const opt = {};
  const pairs = { set: {}, opt: {} };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    const value = (name) => {
      const v = rest[++i];
      if (v === undefined) fail(`${name} needs a value`);
      return v;
    };
    if (a === "-o") opt.out = value(a);
    else if (!a.startsWith("--") || a === "-") words.push(a);
    else if (["--all", "--off", "--wait", "--resolve", "--reopen", "--whole", "--boxes", "--targets", "--force", "--replace", "--keep"].includes(a)) flags.add(a.slice(2));
    else if (a === "--port") {
      const v = value(a);
      if (!/^\d+$/.test(v)) fail("--port is a number");
      port = Number(v);
    } else if (a === "--set" || a === "--opt") {
      const v = value(a);
      const at = v.indexOf("=");
      if (at < 1) fail(`${a} is NAME=VALUE`);
      const n = Number(v.slice(at + 1));
      if (a === "--set" && !Number.isFinite(n)) fail("--set is TWEAK=NUMBER");
      pairs[a.slice(2)][v.slice(0, at)] = v.slice(at + 1) !== "" && Number.isFinite(n) ? n : v.slice(at + 1);
    } else if (VALUES.includes(a.slice(2))) opt[a.slice(2)] = value(a);
    else fail(`unknown option ${a}`);
  }
  const print = (v) => console.log(JSON.stringify(v, null, 2));
  const whole = (name, lo = 0) => {
    if (opt[name] === undefined) return null;
    if (!/^\d+$/.test(opt[name]) || Number(opt[name]) < lo) fail(`--${name} is a whole number${lo ? ` from ${lo}` : ""}`);
    return Number(opt[name]);
  };
  const games = new Games();
  const comments = new Comments();
  const me = path.join(here, "game.mjs");
  const folder = (what) => {
    if (words.length === 0) fail(`${what} needs a game's folder`);
    return Games.rootOf(words[0]);
  };
  const opened = (p) => {
    const root = Games.rootOf(p);
    return games.list().find((d) => d.root === root) ?? fail(`not an opened game: ${p} (open it first)`);
  };
  const urlOf = (base, d, b) => `${base}g/${d.id}${b ? `?b=${encodeURIComponent(b)}` : ""}`;
  const kept = (kind, root) => path.resolve(opt.out ?? path.join(homeDir(), kind, shortHash(root)));
  try {
    if (command === "serve") return void (await serve(port));
    if (command === "stop") return print(await shell.stop());
    if (command === "share") return print(await shell.share(!flags.has("off"), port));
    if (command === "status") return print(await shell.status((url) => games.list().map((d) => ({ id: d.id, root: d.root, title: d.title, url: url && urlOf(url, d) }))));
    if (command === "list") {
      const state = await shell.running();
      return print(games.list().map((d) => ({ id: d.id, root: d.root, title: d.title, url: state ? urlOf(state.url, d) : null, comments: comments.load(d).threads.filter((t) => !t.resolved).length })));
    }
    if (command === "check") {
      const issues = await checkGame(folder("check"));
      print({ problems: issues.length, issues });
      process.exit(issues.length ? 1 : 0);
    }
    if (command === "close") {
      const d = opened(folder("close"));
      games.remove(d.id);
      return print({ closed: d.root });
    }
    if (command === "new" || command === "open") {
      let d = null;
      let made = null;
      if (command === "new") {
        if (words.length === 0) fail("new needs a folder for the game");
        const lib = library.ensureLibrary();
        if (!opt.from) fail(`new needs --from <template>. The library's templates:\n${library.listTemplates(lib.root).map((t) => `  ${t.name}: ${t.about}`).join("\n") || "  (none)"}`);
        made = library.newGame(lib.root, opt.from, words[0], { title: opt.title ?? null });
        d = games.add(made.root);
      } else if (words.length) d = games.add(words[0]);
      if (opt.board !== undefined && (!d || !games.read(d.id).boards.some((b) => b.id === opt.board))) fail(`no board ${opt.board} in that game${d ? ` (there are: ${games.read(d.id).boards.map((b) => b.id).join(", ")})` : ""}`);
      const state = await shell.ensure(port);
      const out = { url: state.url, pid: state.pid, reused: state.reused, stop: `node ${JSON.stringify(me)} stop` };
      if (!d) return print(shell.phone(state, out));
      const g = games.read(d.id);
      // The game by itself, without the boards around it: its own page, served beside them.
      const play = state.play ?? (await shell.running())?.play;
      const alone = play && isFile(path.join(d.root, "index.html")) ? { alone: `http://127.0.0.1:${play}/f/${d.id}/index.html` } : {};
      return print(shell.phone(state, { ...out, url: urlOf(state.url, d, opt.board), ...alone, id: d.id, title: g.title, root: d.root, index: path.join(d.root, INDEX), boards: g.boards.map((b) => b.id), ...(made ? { template: made.template, recipe: made.recipe, engine: made.engine.map((e) => e.name) } : {}) }));
    }
    if (command === "shot") {
      const root = folder("shot");
      const sim = await import("./lib/sim.mjs");
      const scale = whole("scale", 1);
      if (words[1] && /\.json$/.test(words[1])) return print(await sim.shotFaces(root, words[1], { dir: kept("shots", root), row: opt.row ?? null, ...(scale ? { scale } : {}) }));
      if (words[1]) return print(sim.shotSheet(root, words[1], { dir: kept("shots", root), frame: opt.frame ?? null, ...(scale ? { scale } : {}) }));
      const ticks = opt.tick === undefined ? null : opt.tick.split(",").map((v) => (/^\d+$/.test(v.trim()) ? Number(v) : fail("--tick is a whole number, or several with commas")));
      return print(await sim.shotScene(root, { scene: opt.scene ?? null, replay: opt.replay ? path.resolve(opt.replay) : null, ticks, whole: flags.has("whole"), boxes: flags.has("boxes"), layers: (opt.layer ?? "").split(",").map((v) => v.trim()).filter(Boolean), scale, dir: kept("shots", root), set: pairs.set }));
    }
    if (command === "sim") {
      const root = folder("sim");
      const sim = await import("./lib/sim.mjs");
      if (flags.has("targets")) {
        const r = await sim.simTargets(root, { set: pairs.set, out: kept("sims", root), keep: flags.has("keep") });
        print(r);
        process.exit(r.ok ? 0 : 1);
      }
      if (opt.replay) return print(await sim.simReplay(root, path.resolve(opt.replay), { until: whole("until"), scene: opt.scene ?? null, set: pairs.set }));
      if (opt.bot) return print(await sim.simBot(root, { bot: opt.bot, scene: opt.scene ?? null, seeds: whole("seeds", 1) ?? 100, opts: pairs.opt, limit: whole("limit", 1), set: pairs.set, out: kept("sims", root), keep: flags.has("keep") }));
      fail("sim needs --replay FILE, --bot NAME or --targets");
    }
    if (command === "font") {
      const root = folder("font");
      const { writeFont } = await import("./lib/font.mjs");
      return print(writeFont(root, readGame(root).game));
    }
    if (command === "library") {
      if (words.length) library.setLibrary(words[0]);
      const lib = library.ensureLibrary();
      return print({ library: lib.root, added: lib.added, ...(lib.updated.length ? { updated: lib.updated } : {}), engine: library.listEngine(path.join(lib.root, "engine")).map((m) => m.name), templates: library.listTemplates(lib.root).map((t) => t.name), factory_differs: library.factoryDiffers(lib.root) });
    }
    if (command === "template") {
      const lib = library.ensureLibrary();
      const [sub, ...args] = words;
      if (sub === "list") return print(library.listTemplates(lib.root));
      if (sub === "save") {
        if (!args[0]) fail("template save needs the game's folder");
        const root = Games.rootOf(args[0]);
        const issues = await checkGame(root);
        if (issues.length) fail(`the game has ${issues.length} problems (\`check\` lists them): a template is a game that runs`);
        return print(library.saveTemplate(lib.root, root, opt.as, { title: opt.title ?? null, about: opt.about ?? null, replace: flags.has("replace") }));
      }
      fail("template list, or template save FOLDER --as NAME");
    }
    if (command === "engine") {
      const lib = library.ensureLibrary();
      const [sub, ...args] = words;
      if (sub === "list") return print(library.listEngine(path.join(lib.root, "engine")).map(({ name, version, side, about, needs, exports, problem }) => ({ name, version, side, about, needs, exports, file: path.join(lib.root, "engine", `${name}.js`), ...(problem ? { problem } : {}) })));
      if (!["status", "pull", "promote"].includes(sub)) fail("engine list, engine status FOLDER, engine pull FOLDER [NAME…], or engine promote FOLDER NAME…");
      if (!args[0]) fail(`engine ${sub} needs the game's folder`);
      const root = Games.rootOf(args[0]);
      if (sub === "status") return print({ library: path.join(lib.root, "engine"), modules: library.engineStatus(root, lib.root) });
      if (sub === "pull") return print({ ...library.enginePull(root, lib.root, args.slice(1), { force: flags.has("force") }), modules: library.engineStatus(root, lib.root) });
      return print(library.enginePromote(root, lib.root, args.slice(1), { side: opt.side ?? null, force: flags.has("force") }));
    }
    if (command === "comments") {
      const d = words.length ? opened(words[0]) : null;
      if (!flags.has("wait")) {
        const out = [];
        for (const data of d ? [comments.load(d)] : comments.all()) {
          for (const t of data.threads) if (flags.has("all") || !t.resolved) out.push(describeThread(comments, data.root, t));
        }
        return print(out);
      }
      const again = `node ${JSON.stringify(me)} comments${d ? " " + JSON.stringify(d.root) : ""} --wait`;
      for (;;) {
        try {
          const state = await shell.ensure(port);
          const query = new URLSearchParams(d ? { id: d.id } : {});
          const res = await fetch(`${state.url}api/comments/take?${query}`, { method: "POST", headers: { [WRITE_HEADER]: "1" }, signal: AbortSignal.timeout(WAIT_MS + 15000) });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const { thread, also } = await res.json();
          if (thread) return print({ ...thread, also: also ?? [], next: again });
        } catch {
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    }
    if (command === "comment-status") {
      if (words.length < 2) fail("comment-status needs a comment's id and a line");
      const done = comments.status(words[0], words[1]);
      return print({ id: done.thread.id, steps: done.thread.steps.length, added: done.added });
    }
    if (command === "comment-reply" || command === "comment-resolve") {
      if (words.length === 0) fail(`${command} needs a comment's id`);
      let done;
      if (command === "comment-resolve") done = comments.resolve(words[0], !flags.has("reopen"));
      else {
        if (words.length < 2) fail("comment-reply needs the text (or - for stdin)");
        done = comments.say(words[0], "agent", words[1] === "-" ? fs.readFileSync(0, "utf8") : words[1], { resolve: flags.has("resolve") });
      }
      return print(describeThread(comments, done.data.root, done.thread));
    }
  } catch (e) {
    fail(e.message);
  }
  fail(`unknown command ${command}\n\n${USAGE}`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === path.join(here, "game.mjs")) {
  main(process.argv.slice(2)).catch((e) => fail(e?.message ?? String(e)));
}
