// What a studio keeps in a work's own folder, `.studio/`: the comments
// (the queue an agent takes from), and turns. A turn is one go at the work
// by an agent (the comments it took) or a script (a move): what every file
// was before it (kept once, by its content, in `blobs/`), and when it ends,
// what it changed. A changed file can be put back (undo). A new thing it
// wrote is not left in the work: it waits in `proposals/<turn>/` until the
// person takes it. No dependencies: Node 20+.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { hashOf, safeRel } from "./model.mjs";

const MAX_COMMENT = 8000;
const MAX_QUOTE = 4000;
const KEEP_FILE = 20 * 1024 * 1024;
const KEEP_ALL = 200 * 1024 * 1024;
const KEEP_COUNT = 5000;

export class Fail extends Error {
  constructor(code, detail) {
    super(detail);
    this.code = code;
  }
}

export const now = () => new Date().toISOString();

export function atomicWrite(file, bytes) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`);
  try {
    fs.writeFileSync(tmp, bytes, { flag: "wx", mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}

export function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

const dot = (work, ...p) => path.join(work, ".studio", ...p);

/** Every file of the work a turn keeps (not hidden ones, not .studio): [rel]. */
export function workFiles(work) {
  const out = [];
  const go = (rel) => {
    let ents = [];
    try {
      ents = fs.readdirSync(path.join(work, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of ents) {
      if (out.length >= KEEP_COUNT) return;
      if (e.name.startsWith(".") || e.name === "node_modules" || e.name === "__pycache__") continue;
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) go(p);
      else if (e.isFile()) out.push(p);
    }
  };
  go("");
  return out.sort();
}

// ---- comments ----
//
// `.studio/comments.json`: {next, threads}. A thread: {id, n, at, anchor,
// messages: [{from: "user" | "agent" | "script", text, at}], sent, taken,
// batch, resolved, move?, check?, turn?, run?}. `anchor`: what it points at
// (null: the whole work): {thing?, field?, quote?, lines?, link?, file?,
// view?, label}. `move`: {id, on?} for a move's button; `check`: the id of
// an `ask` check handed over; `turn`: the turn its taking began; `run`:
// {state: "running" | "done" | "failed", code?, ms?} for a script's move.
// The states are the same in every tome skill: "pending" (kept, not sent),
// "queued" (sent; no agent took it yet), "taken", "answered".

const lastOf = (t) => t.messages[t.messages.length - 1];
export function threadState(t) {
  if (t.run?.state === "running") return "taken";
  if (lastOf(t)?.from !== "user") return "answered";
  return !t.sent ? "pending" : !t.taken ? "queued" : "taken";
}
/** The person's words added to a thread an agent took, since the agent last read them (comment-status, comment-reply). */
const unheard = (t) => (t.taken && Number.isInteger(t.heard) ? t.messages.slice(t.heard).filter((m) => m.from === "user") : []);
const MAX_STEPS = 40;
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const byQueue = (a, b) => cmp(a.sent ?? "", b.sent ?? "") || cmp(lastOf(a)?.at ?? "", lastOf(b)?.at ?? "") || a.n - b.n;

function commentText(v, { empty = false } = {}) {
  const text = typeof v === "string" ? v.trim() : "";
  if (!text && !empty) throw new Fail("Invalid", "the comment has no text");
  if (text.length > MAX_COMMENT) throw new Fail("Invalid", "the comment is too long");
  return text;
}

const str = (v, n = 300) => (typeof v === "string" && v ? v.slice(0, n) : undefined);

/** What a comment points at, as the page sent it, kept to what it may say. */
export function cleanAnchor(a) {
  if (a === null || a === undefined) return null;
  if (typeof a !== "object" || Array.isArray(a)) throw new Fail("Invalid", "anchor");
  const out = {};
  if (a.thing !== undefined) out.thing = str(a.thing, 1000);
  if (a.field !== undefined) out.field = str(a.field);
  if (a.view !== undefined) out.view = str(a.view);
  if (a.file !== undefined) {
    if (!safeRel(a.file)) throw new Fail("Invalid", "anchor.file");
    out.file = a.file;
  }
  if (a.quote !== undefined) out.quote = typeof a.quote === "string" ? a.quote.trim().slice(0, MAX_QUOTE) : undefined;
  if (Array.isArray(a.lines) && a.lines.length === 2 && a.lines.every((n) => Number.isInteger(n) && n > 0)) out.lines = [a.lines[0], Math.max(...a.lines)];
  if (a.link && typeof a.link === "object") out.link = { from: str(a.link.from, 1000), to: str(a.link.to, 1000), field: str(a.link.field), label: str(a.link.label) };
  if (a.check !== undefined) out.check = str(a.check);
  out.label = str(a.label) ?? null;
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return Object.keys(out).length > 1 || out.label ? out : null;
}

export class Comments {
  constructor(work) {
    this.work = work;
    this.file = dot(work, "comments.json");
  }

  load() {
    const v = readJson(this.file);
    if (v && Array.isArray(v.threads)) return { next: Number(v.next) || v.threads.length + 1, threads: v.threads };
    return { next: 1, threads: [] };
  }

  store(data) {
    atomicWrite(this.file, Buffer.from(JSON.stringify(data, null, 2)));
  }

  find(id) {
    const data = this.load();
    const thread = data.threads.find((t) => t.id === id);
    if (!thread) throw new Fail("NotFound", `no comment ${id}`);
    return { data, thread };
  }

  pending(id) {
    const got = this.find(id);
    if (got.thread.resolved || threadState(got.thread) !== "pending") throw new Fail("Invalid", "the comment is not waiting to be sent");
    return got;
  }

  /** A new thread. `move` / `check`: a move's button or an ask check (their words may be empty). */
  add({ anchor, text, send, move, check, from = "user" }) {
    const body = commentText(text, { empty: Boolean(move || check) });
    const data = this.load();
    const at = now();
    const thread = { id: crypto.randomBytes(5).toString("hex"), n: data.next, at, anchor: cleanAnchor(anchor), messages: [{ from, text: body, at }], sent: send ? at : null, taken: null, batch: null, resolved: false };
    if (move) thread.move = { id: String(move.id).slice(0, 200), ...(move.on ? { on: String(move.on).slice(0, 1000) } : {}) };
    if (check) thread.check = String(check).slice(0, 200);
    data.next += 1;
    data.threads.push(thread);
    this.store(data);
    return thread;
  }

  /**
   * One more message. The person's opens it again (sent now, or kept pending) and starts a new round (the agent's
   * steps go); sent while an agent works on it (taken), it is added to that work instead: the agent hears it at its
   * next comment-status or comment-reply. An agent's may resolve it; it is refused while the person added words the
   * agent has not heard (they are in the error, and now heard).
   */
  say(id, from, text, { send = false, resolve = false } = {}) {
    const { data, thread } = this.find(id);
    const at = now();
    const body = commentText(text);
    if (from === "user" && send && !thread.resolved && !thread.run && threadState(thread) === "taken") {
      thread.messages.push({ from, text: body, at });
      this.store(data);
      return thread;
    }
    if (from === "agent") {
      const added = unheard(thread);
      if (added.length) {
        thread.heard = thread.messages.length;
        this.store(data);
        throw new Fail("Invalid", `while you worked the person added: ${added.map((m) => JSON.stringify(m.text)).join(" ")} Take it in, then reply again.`);
      }
    }
    thread.messages.push({ from, text: body, at });
    if (from === "user") Object.assign(thread, { sent: send ? at : null, taken: null, batch: null, resolved: false, steps: [] });
    else if (resolve) thread.resolved = true;
    this.store(data);
    return thread;
  }

  /**
   * What the agent does now on a thread it took, in a line: the page shows it at the thread while it works.
   * Returns {thread, added}: `added`, what the person said to it since the agent last read it.
   */
  status(id, text) {
    const { data, thread } = this.find(id);
    if (thread.resolved || thread.run || threadState(thread) !== "taken") throw new Fail("Invalid", "the comment is not one an agent took and works on");
    const steps = (thread.steps ??= []);
    steps.push({ text: commentText(text).slice(0, 300), at: now() });
    if (steps.length > MAX_STEPS) steps.splice(0, steps.length - MAX_STEPS);
    const added = unheard(thread);
    thread.heard = thread.messages.length;
    this.store(data);
    return { thread, added };
  }

  /** Changes a thread as `fn` says, and keeps it. */
  update(id, fn) {
    const { data, thread } = this.find(id);
    fn(thread);
    this.store(data);
    return thread;
  }

  send(id) {
    const { data, thread } = this.pending(id);
    Object.assign(thread, { sent: now(), taken: null, batch: null });
    this.store(data);
    return thread;
  }

  /** Sends every pending thread (or those of `ids`) together; `note`: words about the whole work that go with them. */
  sendAll({ ids = null, note = "" } = {}) {
    const data = this.load();
    const threads = data.threads.filter((t) => !t.resolved && threadState(t) === "pending" && (ids === null || ids.includes(t.id))).sort(byQueue);
    const at = now();
    const words = commentText(note, { empty: true });
    if (words && threads.length) {
      const thread = { id: crypto.randomBytes(5).toString("hex"), n: data.next, at, anchor: null, messages: [{ from: "user", text: words, at }], sent: null, taken: null, batch: null, resolved: false };
      data.next += 1;
      data.threads.push(thread);
      threads.push(thread);
    }
    const batch = threads.length > 1 ? crypto.randomBytes(4).toString("hex") : null;
    for (const t of threads) Object.assign(t, { sent: at, taken: null, batch });
    if (threads.length) this.store(data);
    return { threads, batch };
  }

  unsend(id) {
    const { data, thread } = this.find(id);
    if (thread.resolved || threadState(thread) !== "queued") throw new Fail("Invalid", "the comment is not waiting for an agent");
    Object.assign(thread, { sent: null, batch: null });
    this.store(data);
    return thread;
  }

  edit(id, text) {
    const { data, thread } = this.pending(id);
    lastOf(thread).text = commentText(text, { empty: Boolean(thread.move || thread.check) && thread.messages.length === 1 });
    this.store(data);
    return thread;
  }

  drop(id) {
    const { data, thread } = this.pending(id);
    const whole = thread.messages.length === 1;
    if (whole) data.threads = data.threads.filter((t) => t !== thread);
    else thread.messages.pop();
    this.store(data);
    return whole ? null : thread;
  }

  resolve(id, resolved) {
    return this.update(id, (t) => (t.resolved = Boolean(resolved)));
  }

  /** Every thread sent and not taken, marked taken (with the turn `turnOf()` gives, made only when there is one): [thread], in the order sent. */
  take(turnOf) {
    const data = this.load();
    const mine = data.threads.filter((t) => !t.resolved && !t.run && threadState(t) === "queued").sort(byQueue);
    if (mine.length === 0) return [];
    const at = now();
    const turn = turnOf(mine);
    for (const t of mine) Object.assign(t, { taken: at, turn: turn?.id ?? null, heard: t.messages.length, steps: [] });
    this.store(data);
    return mine;
  }
}

// ---- turns ----

export class Turns {
  constructor(work) {
    this.work = work;
  }

  dir(...p) {
    return dot(this.work, "turns", ...p);
  }

  /** Keeps a file's bytes by their hash; the hash. */
  keep(bytes) {
    const h = hashOf(bytes);
    const f = dot(this.work, "blobs", h);
    if (!fs.existsSync(f)) atomicWrite(f, bytes);
    return h;
  }

  blob(h) {
    return fs.readFileSync(dot(this.work, "blobs", h));
  }

  /** What every file of the work is now: {rel: hash} (a file too large to keep is left out). */
  snapshot() {
    const files = {};
    let total = 0;
    for (const rel of workFiles(this.work)) {
      const abs = path.join(this.work, rel);
      const size = fs.statSync(abs).size;
      if (size > KEEP_FILE || total + size > KEEP_ALL) continue;
      total += size;
      files[rel] = this.keep(fs.readFileSync(abs));
    }
    return files;
  }

  /** Begins a turn: what the work is now, and why (`why`: {threads: [id]} or {move, thing}). */
  begin(why) {
    const id = `${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
    const turn = { id, at: now(), why, files: this.snapshot(), changes: [], proposals: [], ended: null, undone: null };
    atomicWrite(this.dir(`${id}.json`), Buffer.from(JSON.stringify(turn)));
    return turn;
  }

  get(id) {
    if (typeof id !== "string" || !/^[a-z0-9-]+$/.test(id)) throw new Fail("Invalid", "turn");
    const t = readJson(this.dir(`${id}.json`));
    if (!t) throw new Fail("NotFound", `no turn ${id}`);
    return t;
  }

  store(turn) {
    atomicWrite(this.dir(`${turn.id}.json`), Buffer.from(JSON.stringify(turn)));
  }

  /** Every turn, the last first. */
  all() {
    let names = [];
    try {
      names = fs.readdirSync(this.dir());
    } catch {
      return [];
    }
    return names
      .filter((n) => n.endsWith(".json"))
      .map((n) => readJson(this.dir(n)))
      .filter((t) => t && typeof t.id === "string")
      .sort((a, b) => cmp(b.at, a.at));
  }

  /**
   * Ends a turn (again: what it says is worked out anew): what changed since
   * it began. A new file that `isThing(rel)` says is a thing is moved out of
   * the work to wait as a proposal.
   */
  end(id, isThing = () => false) {
    const turn = this.get(id);
    if (turn.undone) return turn;
    // Turns can overlap (a script runs while the agent works): what another turn changed or took
    // while this one was open, and is still as that turn left it, is that turn's, not this one's.
    const theirs = new Map();
    for (const t of this.all()) {
      if (t.id === turn.id || t.undone) continue;
      if (!((t.ended && t.ended >= turn.at) || (t.settled && t.settled >= turn.at))) continue;
      for (const c of t.changes ?? []) theirs.set(c.path, c.now);
    }
    const nowFiles = {};
    for (const rel of workFiles(this.work)) {
      const abs = path.join(this.work, rel);
      const size = fs.statSync(abs).size;
      if (size > KEEP_FILE) continue;
      const bytes = fs.readFileSync(abs);
      const h = hashOf(bytes);
      if (turn.files[rel] === h) {
        nowFiles[rel] = h;
        continue;
      }
      if (theirs.get(rel) === h) {
        if (turn.files[rel] !== undefined) nowFiles[rel] = turn.files[rel];
        continue;
      }
      if (turn.files[rel] === undefined && isThing(rel)) {
        // A new thing: it waits to be taken.
        const to = dot(this.work, "proposals", id, rel);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.renameSync(abs, to);
        if (!turn.proposals.includes(rel)) turn.proposals.push(rel);
        continue;
      }
      nowFiles[rel] = this.keep(bytes);
    }
    const changes = [];
    for (const rel of new Set([...Object.keys(turn.files), ...Object.keys(nowFiles)])) {
      const was = turn.files[rel] ?? null;
      const is = nowFiles[rel] ?? null;
      if (was !== is && !(is === null && theirs.has(rel) && theirs.get(rel) === null)) changes.push({ path: rel, was, now: is });
    }
    // A proposal taken back by the agent (it removed the file it wrote) is not one.
    turn.proposals = turn.proposals.filter((rel) => fs.existsSync(dot(this.work, "proposals", id, rel)));
    turn.changes = changes.sort((a, b) => cmp(a.path, b.path));
    turn.ended = now();
    this.store(turn);
    return turn;
  }

  /**
   * Puts back what a turn changed, and drops what it proposed. A file
   * changed again since (by someone else) is left as it is: {turn, kept: [rel]}.
   */
  undo(id) {
    const turn = this.get(id);
    if (turn.undone) throw new Fail("Invalid", "that turn was undone already");
    const kept = [];
    for (const c of turn.changes) {
      const abs = path.join(this.work, c.path);
      const cur = fs.existsSync(abs) ? hashOf(fs.readFileSync(abs)) : null;
      if (cur !== c.now) {
        kept.push(c.path);
        continue;
      }
      if (c.was === null) fs.rmSync(abs, { force: true });
      else {
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, this.blob(c.was));
      }
    }
    fs.rmSync(dot(this.work, "proposals", id), { recursive: true, force: true });
    turn.undone = now();
    turn.kept = kept;
    this.store(turn);
    return { turn, kept };
  }

  /** The proposals waiting: [{rel, abs, turn}]. */
  proposals() {
    const out = [];
    for (const t of this.all()) {
      if (t.undone) continue;
      for (const rel of t.proposals ?? []) {
        const abs = dot(this.work, "proposals", t.id, rel);
        if (fs.existsSync(abs)) out.push({ rel, abs, turn: t.id });
      }
    }
    return out;
  }

  /** Takes a proposal into the work (`take`), or drops it. A file of its name in the work already: not taken. */
  settle(turnId, rel, take) {
    if (!safeRel(rel)) throw new Fail("Invalid", "path");
    const turn = this.get(turnId);
    const from = dot(this.work, "proposals", turn.id, rel);
    if (!fs.existsSync(from)) throw new Fail("NotFound", `no proposal ${rel}`);
    if (take) {
      const to = path.join(this.work, rel);
      if (fs.existsSync(to)) throw new Fail("Invalid", `${rel} is in the work already`);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.renameSync(from, to);
      // What was taken is a change of that turn: undo removes it again.
      turn.changes = [...turn.changes.filter((c) => c.path !== rel), { path: rel, was: null, now: this.keep(fs.readFileSync(to)) }];
    } else fs.rmSync(from, { force: true });
    turn.proposals = (turn.proposals ?? []).filter((p) => p !== rel);
    (turn[take ? "taken" : "dropped"] ??= []).push(rel);
    turn.settled = now();
    this.store(turn);
    return turn;
  }
}
