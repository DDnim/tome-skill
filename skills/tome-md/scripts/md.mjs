#!/usr/bin/env node
// tome-md: Markdown files read in a page of this machine, with comments an
// agent answers. One process serves the page (./page) and the files that
// were opened with `open`, on 127.0.0.1; an agent starts it and hands the
// address to the person. No dependencies: Node 20+.
//
// It reads the opened Markdown files and the pictures they show, and
// writes nothing but its own notes (`~/.tome-md`): which files are open,
// the running process, the comments. What the person rewrites on the page
// is a comment too (an edit): an agent writes it into the file.

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PageServer, queueOf, refuse } from "./page-server.mjs";

export const DEFAULT_PORT = 4750;
const MAX_BODY = 1024 * 1024;
const MAX_DOC = 8 * 1024 * 1024;
const MAX_COMMENT = 8000;
const MAX_QUOTE = 4000;
const MAX_EDIT = 200000;
const WRITE_HEADER = "x-tome-md";
const WAIT_MS = 25000;
const WAIT_STEP_MS = 200;
const TAKE_STEP_MS = 400;
/** How long the page still shows an agent as listening after its wait ended (it asks again right away). */
const LISTEN_GRACE_MS = 3000;
const here = path.dirname(fs.realpathSync(fileURLToPath(import.meta.url)));
const PAGE = path.join(here, "page");

class Fail extends Error {
  constructor(code, detail) {
    super(detail);
    this.code = code;
  }
}
const STATUS = { NotFound: 404, Forbidden: 403, Invalid: 400, Io: 500 };

const isFile = (p) => fs.statSync(p, { throwIfNoEntry: false })?.isFile() === true;
const shortHash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);
const revOf = (bytes) => shortHash(bytes);
const now = () => new Date().toISOString();
export const isDoc = (p) => /\.(md|markdown)$/i.test(p);

function homeDir() {
  return process.env.TOME_MD_HOME || path.join(os.homedir(), ".tome-md");
}

function atomicWrite(file, bytes) {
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

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

// ---- the opened files ----
//
// `<home>/docs.json`: [{file, openedAt}]. Only these files are served; a
// file gets on the list by `open` on the command line, never from the page.

/** The Markdown files that were opened. A file's id is a hash of its real path. */
export class Docs {
  constructor() {
    this.note = path.join(homeDir(), "docs.json");
  }

  entries() {
    const v = readJson(this.note);
    return Array.isArray(v) ? v.filter((e) => e && typeof e.file === "string") : [];
  }

  /** The opened files that still exist, the last opened first: [{id, file, name, mtime}]. */
  list() {
    const out = [];
    for (const e of this.entries()) {
      const st = fs.statSync(e.file, { throwIfNoEntry: false });
      if (st?.isFile()) out.push({ id: shortHash(e.file), file: e.file, name: path.basename(e.file), mtime: Math.floor(st.mtimeMs), openedAt: e.openedAt });
    }
    return out.sort((a, b) => (a.openedAt < b.openedAt ? 1 : a.openedAt > b.openedAt ? -1 : 0));
  }

  /** Puts a file on the list (again: moves it to the front). */
  add(file) {
    let real;
    try {
      real = fs.realpathSync(file);
    } catch {
      throw new Fail("NotFound", `no such file: ${file}`);
    }
    if (!isFile(real)) throw new Fail("NotFound", `not a file: ${file}`);
    if (!isDoc(real)) throw new Fail("Invalid", `not a Markdown file (.md): ${file}`);
    const rest = this.entries().filter((e) => e.file !== real);
    atomicWrite(this.note, Buffer.from(JSON.stringify([{ file: real, openedAt: now() }, ...rest], null, 2)));
    return this.get(shortHash(real));
  }

  remove(id) {
    const rest = this.entries().filter((e) => shortHash(e.file) !== id);
    atomicWrite(this.note, Buffer.from(JSON.stringify(rest, null, 2)));
  }

  get(id) {
    const doc = this.list().find((d) => d.id === id);
    if (!doc) throw new Fail("NotFound", `no opened file ${id}`);
    return doc;
  }

  read(id) {
    const doc = this.get(id);
    let bytes;
    try {
      bytes = fs.readFileSync(doc.file);
    } catch {
      throw new Fail("NotFound", doc.file);
    }
    if (bytes.length > MAX_DOC) throw new Fail("Invalid", "the file is too large");
    return { ...doc, text: bytes.toString("utf8"), rev: revOf(bytes) };
  }
}

/** The folder a file's pictures may come from: the nearest one above it that is a vault or a repository, else its own. */
function assetRoot(file) {
  for (let dir = path.dirname(file); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, ".obsidian")) || fs.existsSync(path.join(dir, ".git"))) return dir;
    if (dir === path.dirname(dir)) return path.dirname(file);
  }
}

const IMAGES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", avif: "image/avif" };

/** The picture a file shows as `src` (a path beside it): {type, abs}. */
function asset(doc, src) {
  const no = () => new Fail("Forbidden", `not a picture of this file: ${src}`);
  if (typeof src !== "string" || src.includes("\0") || /^[a-z][a-z0-9+.-]*:/i.test(src)) throw no();
  const type = IMAGES[path.extname(src).slice(1).toLowerCase()];
  if (!type) throw no();
  let real;
  try {
    real = fs.realpathSync(path.resolve(path.dirname(doc.file), src));
  } catch {
    throw new Fail("NotFound", src);
  }
  const root = fs.realpathSync(assetRoot(doc.file));
  // Inside that folder, and not in a hidden one (`.git`, `.obsidian`).
  if (!real.startsWith(root + path.sep) || path.relative(root, real).split(path.sep).some((s) => s.startsWith(".")) || !isFile(real)) throw no();
  return { type, abs: real };
}

// ---- comments ----
//
// `<home>/comments/<file id>/comments.json`: {file, next, threads}. A
// thread: {id, n, at, anchor, messages: [{from: "user" | "agent", text,
// at}], sent, taken, batch, resolved}. `anchor`: {quote, lines: [first, last],
// heading} for a comment on selected text, null for one on the whole file.
// `sent`: when the person handed it to an agent; `taken`: when an agent got
// it; `batch`: the threads the person sent together (Send all) share one,
// null for one sent alone. `edit`: {before, after}, on a thread that is a
// part of the file the person rewrote on the page: the Markdown as it was
// and as they want it ("": that part deleted). Such a thread's first words
// may be empty. The page never writes the file: an agent does.

function commentText(v, { empty = false } = {}) {
  const text = typeof v === "string" ? v.trim() : "";
  if (!text && !empty) throw new Fail("Invalid", "the comment has no text");
  if (text.length > MAX_COMMENT) throw new Fail("Invalid", "the comment is too long");
  return text;
}

function cleanAnchor(a) {
  if (a === null || a === undefined) return null;
  if (typeof a !== "object" || typeof a.quote !== "string" || !a.quote.trim()) throw new Fail("Invalid", "anchor");
  const lines = Array.isArray(a.lines) && a.lines.length === 2 && a.lines.every((n) => Number.isInteger(n) && n > 0) ? [a.lines[0], Math.max(a.lines[0], a.lines[1])] : null;
  return { quote: a.quote.trim().slice(0, MAX_QUOTE), lines, heading: typeof a.heading === "string" && a.heading ? a.heading.slice(0, 200) : null };
}

/** A rewritten part: its Markdown before and after. `after` (a string: the new one) replaces the one of `e`. */
function cleanEdit(e, after) {
  const before = e?.before;
  const next = after ?? e?.after;
  if (typeof before !== "string" || !before.trim() || typeof next !== "string") throw new Fail("Invalid", "edit");
  if (before.length > MAX_EDIT || next.length > MAX_EDIT) throw new Fail("Invalid", "the edit is too long");
  if (before.trim() === next.trim()) throw new Fail("Invalid", "the edit changes nothing");
  return { before, after: next };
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
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The order threads go to an agent: as they were sent; those sent together, as they were written. */
const byQueue = (a, b) => cmp(a.sent ?? "", b.sent ?? "") || cmp(lastOf(a)?.at ?? "", lastOf(b)?.at ?? "") || a.n - b.n;

export class Comments {
  constructor() {
    this.root = path.join(homeDir(), "comments");
  }

  load(doc) {
    const v = readJson(path.join(this.root, doc.id, "comments.json"));
    if (v && Array.isArray(v.threads)) return { file: doc.file, next: Number(v.next) || v.threads.length + 1, threads: v.threads };
    return { file: doc.file, next: 1, threads: [] };
  }

  store(data) {
    atomicWrite(path.join(this.root, shortHash(data.file), "comments.json"), Buffer.from(JSON.stringify(data, null, 2)));
  }

  /** Every file's comments. */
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
      if (v && typeof v.file === "string" && Array.isArray(v.threads) && name === shortHash(v.file)) out.push(v);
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

  add(doc, { anchor, text, send, edit }) {
    const change = edit === undefined || edit === null ? null : cleanEdit(edit);
    const body = commentText(text, { empty: change !== null });
    const where = cleanAnchor(anchor);
    if (change && !where?.lines) throw new Fail("Invalid", "an edit says which lines it is at");
    const data = this.load(doc);
    const at = now();
    const thread = { id: crypto.randomBytes(5).toString("hex"), n: data.next, at, anchor: where, messages: [{ from: "user", text: body, at }], sent: send ? at : null, taken: null, batch: null, resolved: false, ...(change ? { edit: change } : {}) };
    data.next += 1;
    data.threads.push(thread);
    this.store(data);
    return thread;
  }

  /** One more message in a thread. The person's opens it again, sent alone or kept pending; an agent's may resolve it. */
  say(id, from, text, { send = false, resolve = false } = {}) {
    const { data, thread } = this.find(id);
    const at = now();
    thread.messages.push({ from, text: commentText(text), at });
    if (from === "user") {
      thread.sent = send ? at : null;
      thread.taken = null;
      thread.batch = null;
      thread.resolved = false;
    } else if (resolve) thread.resolved = true;
    this.store(data);
    return { data, thread };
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

  /**
   * Sends every pending thread of the file together, as one batch: {data, threads (in the order written), batch}.
   * `ids`: only those of them. `note`: words about the whole file that go with them, as one more thread of the batch.
   */
  sendAll(doc, { ids = null, note = "" } = {}) {
    const data = this.load(doc);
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

  /** Rewrites a pending thread's last words; `after` (a string): what its edit changes the part to. */
  edit(id, text, after) {
    const { data, thread } = this.pending(id);
    if (typeof after === "string") {
      if (!thread.edit || thread.messages.length !== 1) throw new Fail("Invalid", "the comment is not an edit waiting to be sent");
      thread.edit = cleanEdit(thread.edit, after);
    }
    if (text !== undefined || typeof after !== "string") lastOf(thread).text = commentText(text, { empty: Boolean(thread.edit) && thread.messages.length === 1 });
    this.store(data);
    return { data, thread };
  }

  /** Deletes a pending thread's last words; the whole thread when they were all it held. */
  drop(id) {
    const { data, thread } = this.pending(id);
    const whole = thread.messages.length === 1;
    if (whole) data.threads = data.threads.filter((t) => t !== thread);
    else thread.messages.pop();
    this.store(data);
    return { data, thread: whole ? null : thread };
  }

  resolve(id, resolved) {
    const { data, thread } = this.find(id);
    thread.resolved = Boolean(resolved);
    this.store(data);
    return { data, thread };
  }

  /** Every thread sent and not yet taken (of that file; null: of any), marked taken: [{data, thread}], in the order they were sent. */
  take(doc) {
    const out = [];
    const at = now();
    for (const data of doc === null ? this.all() : [this.load(doc)]) {
      const mine = data.threads.filter((t) => !t.resolved && threadState(t) === "queued");
      if (mine.length === 0) continue;
      for (const thread of mine) {
        thread.taken = at;
        out.push({ data, thread });
      }
      this.store(data);
    }
    return out.sort((a, b) => byQueue(a.thread, b.thread));
  }
}

/** A thread as an agent reads it. */
function describeThread(file, thread) {
  return {
    id: thread.id,
    n: thread.n,
    file,
    quote: thread.anchor?.quote ?? null,
    lines: thread.anchor?.lines ?? null,
    heading: thread.anchor?.heading ?? null,
    messages: thread.messages,
    state: threadState(thread),
    sent: Boolean(thread.sent),
    batch: thread.batch ?? null,
    resolved: thread.resolved,
    ...(thread.edit ? { edit: thread.edit } : {}),
    ...(isFile(file) ? {} : { note: "this file is gone" }),
  };
}

// ---- the server ----

const TYPES = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json",
  md: "text/plain; charset=utf-8",
  txt: "text/plain; charset=utf-8",
};
// What the page may load: itself, and the pictures this process hands it.
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

/** The file a path names under the page's folder. `/` and `/d/…` (a file's address) are the page itself. */
function pageFile(urlPath) {
  const rel = urlPath.replace(/^\/+/, "");
  if (rel === "" || rel === "d" || rel.startsWith("d/")) return path.join(PAGE, "index.html");
  const parts = rel.split("/");
  if (parts.some((s) => s === "" || s === ".." || s.startsWith(".") || s.includes("\\"))) return null;
  return path.join(PAGE, ...parts);
}

/** Answers one request: {status, type, body}. `req`: {method, path, query (URLSearchParams), headers, body (Buffer)}. */
export async function handle(ctx, req) {
  const json = (status, value) => ({ status, type: TYPES.json, body: Buffer.from(JSON.stringify(value)) });
  const text = (status, s) => ({ status, type: TYPES.txt, body: Buffer.from(s) });
  const bad = (detail) => json(400, { code: "Invalid", detail });
  // Only a page this process served may ask (or no page: a command line).
  const no = refuse(req, { write: WRITE_HEADER });
  if (no) return text(403, no);

  const docs = (ctx.docs ??= new Docs());
  const comments = (ctx.comments ??= new Comments());
  /** The agents waiting for a comment now: a key → {id (null: any file), until}. */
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
  try {
    const route = `${req.method} ${req.path}`;
    if (route === "GET /api/ping") return json(200, { ok: true, pid: process.pid, build: ctx.build, home: homeDir() });
    if (route === "GET /api/queue") return json(200, queueOf(docs.list().map((d) => ({ id: d.id, root: d.file, title: d.name, threads: comments.load(d).threads, listening: listening(d.id) }))));
    if (route === "GET /api/docs") return json(200, { docs: docs.list().map((d) => ({ ...d, open: comments.load(d).threads.filter((t) => !t.resolved).length })) });
    if (route === "GET /api/doc") {
      const id = req.query.get("id");
      if (id === null) return bad("id");
      return json(200, docs.read(id));
    }
    if (route === "GET /api/wait") {
      // Answers when the file is no longer at `rev` (with its text; `rev: null`: gone), or after a while with the same rev.
      const id = req.query.get("id");
      const seen = req.query.get("rev");
      if (id === null || seen === null) return bad("id and rev");
      const file = docs.get(id).file;
      const until = Date.now() + ms();
      let last;
      for (;;) {
        const st = fs.statSync(file, { throwIfNoEntry: false });
        if (!st) return json(200, { rev: null });
        const sig = `${st.size}:${st.mtimeMs}`;
        if (sig !== last) {
          const doc = docs.read(id);
          if (doc.rev !== seen) return json(200, { rev: doc.rev, text: doc.text });
          last = sig;
        }
        if (Date.now() >= until || req.gone?.()) return json(200, { rev: seen });
        await new Promise((r) => setTimeout(r, WAIT_STEP_MS));
      }
    }
    if (route === "GET /api/asset") {
      const id = req.query.get("id");
      const src = req.query.get("src");
      if (id === null || src === null) return bad("id and src");
      const a = asset(docs.get(id), src);
      return { status: 200, type: a.type, body: fs.readFileSync(a.abs) };
    }
    if (route === "GET /api/comments") {
      const id = req.query.get("id");
      if (id === null) return bad("id");
      return json(200, { threads: comments.load(docs.get(id)).threads, listening: listening(id) });
    }
    if (route === "POST /api/comments") {
      // What the page does: {op: "new", anchor, text, send?, edit?: {before, after}}, {op: "say", id, text, send?}
      // (send: alone, now; else it waits, pending), {op: "send", id}, {op: "send-all", ids?, note?}, {op: "unsend", id},
      // {op: "edit", id, text?, after?}, {op: "drop", id}, {op: "resolve", id, resolved}.
      const id = req.query.get("id");
      if (id === null) return bad("id");
      const doc = docs.get(id);
      const b = body();
      if (!b) return bad("the body is not a JSON object");
      if (b.op === "new") return json(200, { thread: comments.add(doc, { anchor: b.anchor, text: b.text, send: b.send === true, edit: b.edit }) });
      if (b.op === "send-all") {
        if (b.ids !== undefined && !(Array.isArray(b.ids) && b.ids.every((x) => typeof x === "string"))) return bad("ids");
        const r = comments.sendAll(doc, { ids: b.ids ?? null, note: b.note });
        return json(200, { threads: r.threads, batch: r.batch });
      }
      if (typeof b.id !== "string") return bad("id");
      if (comments.find(b.id).data.file !== doc.file) throw new Fail("NotFound", `no comment ${b.id}`);
      if (b.op === "say") return json(200, { thread: comments.say(b.id, "user", b.text, { send: b.send === true }).thread });
      if (b.op === "send") return json(200, { thread: comments.send(b.id).thread });
      if (b.op === "unsend") return json(200, { thread: comments.unsend(b.id).thread });
      if (b.op === "edit") return json(200, { thread: comments.edit(b.id, b.text, b.after).thread });
      if (b.op === "drop") return json(200, { thread: comments.drop(b.id).thread });
      if (b.op === "resolve") return json(200, { thread: comments.resolve(b.id, b.resolved !== false).thread });
      return bad("op");
    }
    if (route === "POST /api/comments/take") {
      // An agent's wait: everything the person sent that no agent has taken, in the order sent ({thread: the
      // first, also: the rest}), or {thread: null} after a while. While it waits the page shows it listening.
      const id = req.query.get("id");
      const doc = id === null ? null : docs.get(id);
      const until = Date.now() + ms();
      const key = crypto.randomUUID();
      waiters.set(key, { id, until: until + LISTEN_GRACE_MS });
      try {
        for (;;) {
          const [first, ...rest] = comments.take(doc).map((g) => describeThread(g.data.file, g.thread));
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
    return { status: 200, type: TYPES[path.extname(f).slice(1)] ?? "application/octet-stream", body: fs.readFileSync(f) };
  } catch (e) {
    if (e instanceof Fail) return json(STATUS[e.code] ?? 500, { code: e.code, detail: e.message });
    return json(500, { code: "Io", detail: String(e?.message ?? e) });
  }
}

/** Which copy of the script and page this is: a process of another build is replaced by `open`. */
function ownBuild() {
  const files = [path.join(here, "md.mjs"), ...["index.html", "page.js", "doc.js", "page.css"].map((f) => path.join(PAGE, f))];
  return files.map((f) => Math.floor(fs.statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0).toString(36)).join("-");
}

export const shell = new PageServer({
  name: "tome-md",
  kind: "md",
  script: path.join(here, "md.mjs"),
  home: homeDir,
  build: ownBuild,
  // The page takes the embed mode of docs/EMBED.md.
  embed: true,
  // And the shell's (sections 9–12).
  shell: true,
  // The files it has open: where each is on disk, and its address on the page.
  works: (ctx) => (ctx.docs ??= new Docs()).list().map((d) => ({ id: d.id, root: d.file, url: `/d/${d.id}`, title: d.name })),
});

/** Serves until the process ends. */
export function serve(firstPort = DEFAULT_PORT) {
  return shell.serve(firstPort, { handle, csp: CSP, maxBody: MAX_BODY });
}

function fail(message) {
  console.error(`tome-md: ${message}`);
  process.exit(2);
}

const USAGE = `tome-md: Markdown files in a page of this machine, with comments an agent answers

md.mjs open [FILE]      start it if needed and open FILE in it; prints {url, …} (no FILE: the list of opened files)
md.mjs list             the opened files: [{id, file, url, comments}]
md.mjs close FILE       take FILE off the list (the file stays)
md.mjs status           whether it runs, its port and address, and the opened files
md.mjs stop             end it
md.mjs share            let devices on your tailnet (Tailscale) open it, by a link that holds a key; prints {tailscale, …}; --off ends it
md.mjs serve            run it here, in the foreground

md.mjs comments [FILE]             the open comments (of that file; none: of every file); --all: the resolved ones too
md.mjs comments [FILE] --wait      wait until the person sends comments; prints them (the first, and also: the rest, in order) and ends
md.mjs comment-reply ID TEXT       reply to a comment (TEXT "-": from stdin); --resolve also closes it
md.mjs comment-resolve ID          close a comment; --reopen opens it again

--port N      the first port to try (default ${DEFAULT_PORT})
`;

async function main(argv) {
  const [command, ...rest] = argv;
  if (!command || ["help", "--help", "-h"].includes(command)) return void process.stdout.write(USAGE);
  let port = DEFAULT_PORT;
  const words = [];
  const flags = new Set();
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (["--all", "--off", "--wait", "--resolve", "--reopen"].includes(a)) flags.add(a.slice(2));
    else if (a === "--port") {
      const v = rest[++i];
      if (v === undefined || !/^\d+$/.test(v)) fail("--port is a number");
      port = Number(v);
    } else if (a.startsWith("--")) fail(`unknown option ${a}`);
    else words.push(a);
  }
  if (words.length > (command === "comment-reply" ? 2 : 1)) fail("one file at most (quote a path that has spaces)");
  const print = (v) => console.log(JSON.stringify(v, null, 2));
  const docs = new Docs();
  const comments = new Comments();
  const me = path.join(here, "md.mjs");
  /** The opened file a path names. */
  const opened = (file) => {
    let real = null;
    try {
      real = fs.realpathSync(file);
    } catch {
      // gone, or never there
    }
    const doc = docs.list().find((d) => d.file === real);
    return doc ?? fail(`not an opened file: ${file} (open it first)`);
  };
  try {
    if (command === "serve") return void (await serve(port));
    if (command === "stop") return print(await shell.stop());
    if (command === "share") return print(await shell.share(!flags.has("off"), port));
    if (command === "status") return print(await shell.status((url) => docs.list().map((d) => ({ id: d.id, file: d.file, url: url && `${url}d/${d.id}` }))));
    if (command === "list") {
      const state = await shell.running();
      return print(docs.list().map((d) => ({ id: d.id, file: d.file, url: state ? `${state.url}d/${d.id}` : null, comments: comments.load(d).threads.filter((t) => !t.resolved).length })));
    }
    if (command === "close") {
      if (words.length === 0) fail("close needs a file");
      const doc = opened(words[0]);
      docs.remove(doc.id);
      return print({ closed: doc.file });
    }
    if (command === "open") {
      const doc = words.length ? docs.add(words[0]) : null;
      const state = await shell.ensure(port);
      const out = { url: state.url, pid: state.pid, reused: state.reused, stop: `node ${JSON.stringify(me)} stop` };
      return print(shell.phone(state, doc ? { ...out, url: `${state.url}d/${doc.id}`, file: doc.file, id: doc.id } : out));
    }
    if (command === "comments") {
      const doc = words.length ? opened(words[0]) : null;
      if (!flags.has("wait")) {
        const out = [];
        for (const data of doc ? [comments.load(doc)] : comments.all()) {
          for (const t of data.threads) if (flags.has("all") || !t.resolved) out.push(describeThread(data.file, t));
        }
        return print(out);
      }
      // Until a comment is sent: the page shows an agent as listening while this asks.
      const again = `node ${JSON.stringify(me)} comments${doc ? " " + JSON.stringify(doc.file) : ""} --wait`;
      for (;;) {
        try {
          const state = await shell.ensure(port);
          const query = new URLSearchParams(doc ? { id: doc.id } : {});
          const res = await fetch(`${state.url}api/comments/take?${query}`, { method: "POST", headers: { [WRITE_HEADER]: "1" }, signal: AbortSignal.timeout(WAIT_MS + 15000) });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const { thread, also } = await res.json();
          if (thread) return print({ ...thread, also: also ?? [], next: again });
        } catch {
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    }
    if (command === "comment-reply" || command === "comment-resolve") {
      if (words.length === 0) fail(`${command} needs a comment's id`);
      let done;
      if (command === "comment-resolve") done = comments.resolve(words[0], !flags.has("reopen"));
      else {
        if (words.length < 2) fail("comment-reply needs the text (or - for stdin)");
        done = comments.say(words[0], "agent", words[1] === "-" ? fs.readFileSync(0, "utf8") : words[1], { resolve: flags.has("resolve") });
      }
      return print(describeThread(done.data.file, done.thread));
    }
  } catch (e) {
    fail(e.message);
  }
  fail(`unknown command ${command}\n\n${USAGE}`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === path.join(here, "md.mjs")) {
  main(process.argv.slice(2)).catch((e) => fail(e?.message ?? String(e)));
}
