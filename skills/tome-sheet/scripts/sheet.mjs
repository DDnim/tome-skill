#!/usr/bin/env node
// tome-sheet: spreadsheets (.csv, .tsv, .xlsx) read in a page of this
// machine, with comments an agent answers, the data's problems (check), and
// what changed since the file was opened (diff). One process serves the page
// (./page) and the files that were opened with `open`, on 127.0.0.1; an
// agent starts it and hands the address to the person. No dependencies:
// Node 20+.
//
// The page reads the opened files and writes none of them. An agent changes
// a file with `set` (write.mjs: values, formulas, looks, rows, columns,
// sheets; an .xlsx keeps every part it does not change, and the formulas a
// change reaches are worked out again, recalc.mjs), makes one with `new` or
// `export`, and puts back the copy kept from when it was opened with
// `restore`. Its own notes are in `~/.tome-sheet`: which files are open, the
// running process, the comments, and that copy of each file.

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { a1, BookError, cellAt, colName, DATE_TEXT, editText, GROUPED, isSheetFile, KINDS as FILE_KINDS, NUM, parseAddress, PERCENT, rangeText, readBook } from "./book.mjs";
import { parseFormula } from "./calc.mjs";
import { PageServer, queueOf, refuse } from "./page-server.mjs";
import { recalc } from "./recalc.mjs";
import { check, diff, locate, profile, snapshot, tableOf } from "./review.mjs";
import { applyCsv, applyXlsx, csvBytes, dateSerial, newXlsx, opsOf, WriteError } from "./write.mjs";

export const DEFAULT_PORT = 4820;
const MAX_BODY = 1024 * 1024;
const MAX_FILE = 200 * 1024 * 1024;
const MAX_COMMENT = 8000;
const MAX_ROWS = 1000;
const MAX_COLS = 2000;
const WRITE_HEADER = "x-tome-sheet";
const WAIT_MS = 25000;
const WAIT_STEP_MS = 250;
const TAKE_STEP_MS = 400;
/** How long the page still shows an agent as listening after its wait ended (it asks again right away). */
const LISTEN_GRACE_MS = 3000;
const BOOKS_KEPT = 4;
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
export const isSheet = isSheetFile;

function homeDir() {
  return process.env.TOME_SHEET_HOME || path.join(os.homedir(), ".tome-sheet");
}

function atomicWrite(file, bytes, mode = 0o600) {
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

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function readBytes(file) {
  const st = fs.statSync(file, { throwIfNoEntry: false });
  if (!st?.isFile()) throw new Fail("NotFound", file);
  if (st.size > MAX_FILE) throw new Fail("Invalid", "the file is too large");
  return fs.readFileSync(file);
}

function parse(bytes, file) {
  try {
    return readBook(bytes, file);
  } catch (e) {
    throw new Fail("Invalid", e instanceof BookError ? e.message : `the file could not be read: ${e.message}`);
  }
}

// ---- the opened files ----
//
// `<home>/files.json`: [{file, openedAt}]. Only these files are served; a
// file gets on the list by `open` on the command line, never from the page.
// `<home>/copies/<id>/`: the file as it was when it was opened (`base.<ext>`
// and `base.json`: {at, rev}), what Changes compares with and `restore` puts back.

/** The spreadsheet files that were opened. A file's id is a hash of its real path. */
export class Files {
  constructor() {
    this.note = path.join(homeDir(), "files.json");
  }

  entries() {
    const v = readJson(this.note);
    return Array.isArray(v) ? v.filter((e) => e && typeof e.file === "string") : [];
  }

  /** The opened files that still exist, the last opened first: [{id, file, name, mtime, openedAt}]. */
  list() {
    const out = [];
    for (const e of this.entries()) {
      const st = fs.statSync(e.file, { throwIfNoEntry: false });
      if (st?.isFile()) out.push({ id: shortHash(e.file), file: e.file, name: path.basename(e.file), mtime: Math.floor(st.mtimeMs), size: st.size, openedAt: e.openedAt });
    }
    return out.sort((a, b) => (a.openedAt < b.openedAt ? 1 : a.openedAt > b.openedAt ? -1 : 0));
  }

  /** Puts a file on the list (again: moves it to the front), and keeps a copy of it as it is now unless one is kept. */
  add(file) {
    let real;
    try {
      real = fs.realpathSync(file);
    } catch {
      throw new Fail("NotFound", `no such file: ${file}`);
    }
    if (!isFile(real)) throw new Fail("NotFound", `not a file: ${file}`);
    if (!isSheet(real)) throw new Fail("Invalid", /\.xls$/i.test(real) ? `an old .xls file: save it as .xlsx to open it here: ${file}` : `not a spreadsheet this reads (.csv, .tsv, .xlsx): ${file}`);
    parse(readBytes(real), real);
    const rest = this.entries().filter((e) => e.file !== real);
    atomicWrite(this.note, Buffer.from(JSON.stringify([{ file: real, openedAt: now() }, ...rest], null, 2)));
    const doc = this.get(shortHash(real));
    if (!this.base(doc)) this.keep(doc);
    return doc;
  }

  remove(id) {
    const rest = this.entries().filter((e) => shortHash(e.file) !== id);
    atomicWrite(this.note, Buffer.from(JSON.stringify(rest, null, 2)));
    fs.rmSync(path.join(homeDir(), "copies", id), { recursive: true, force: true });
  }

  get(id) {
    const doc = this.list().find((d) => d.id === id);
    if (!doc) throw new Fail("NotFound", `no opened file ${id}`);
    return doc;
  }

  copyDir(doc) {
    return path.join(homeDir(), "copies", doc.id);
  }

  /** The copy kept from when it was opened: {file, at, rev}, or null. */
  base(doc) {
    const dir = this.copyDir(doc);
    const v = readJson(path.join(dir, "base.json"));
    const file = path.join(dir, "base" + path.extname(doc.file).toLowerCase());
    return v && typeof v.at === "string" && isFile(file) ? { file, at: v.at, rev: v.rev } : null;
  }

  /** Keeps the file as it is now: what Changes compares with from now on. */
  keep(doc) {
    const bytes = readBytes(doc.file);
    const dir = this.copyDir(doc);
    atomicWrite(path.join(dir, "base" + path.extname(doc.file).toLowerCase()), bytes);
    atomicWrite(path.join(dir, "base.json"), Buffer.from(JSON.stringify({ file: doc.file, at: now(), rev: revOf(bytes) }, null, 2)));
    return this.base(doc);
  }
}

/** A file's book, read again only when the file changed: {rev, book, places}. `cache`: a Map kept between calls. */
function bookOf(cache, file) {
  const st = fs.statSync(file, { throwIfNoEntry: false });
  if (!st?.isFile()) throw new Fail("NotFound", file);
  const sig = `${st.size}:${st.mtimeMs}`;
  const hit = cache.get(file);
  if (hit && hit.sig === sig) {
    cache.delete(file);
    cache.set(file, hit);
    return hit;
  }
  const bytes = readBytes(file);
  const rev = revOf(bytes);
  if (hit && hit.rev === rev) {
    hit.sig = sig;
    return hit;
  }
  const entry = { sig, rev, book: parse(bytes, file), places: new Map() };
  cache.delete(file);
  cache.set(file, entry);
  while (cache.size > BOOKS_KEPT) cache.delete(cache.keys().next().value);
  return entry;
}

// ---- comments ----
//
// `<home>/comments/<file id>/comments.json`: {file, next, threads}. A
// thread: {id, n, at, anchor, messages: [{from: "user" | "agent", text,
// at}], sent, taken, batch, resolved}. `anchor`: what the comment is on,
// null for the whole file: {sheet, range (A1, "G8,G17" for several), kind
// ("cell", "range", "col", "row", "image", "cells": the cells of a problem
// Check found), image (its number on the sheet), and what it held when the
// comment was made: head (its columns' headers), key (the row's key column
// and value), values (what its cells showed), row (what its first row
// showed), imageName}. A comment is found again from these after the file
// changed (review.mjs `locate`). `sent`: when the person handed it to an
// agent; `taken`: when an agent got it; `batch`: the threads the person sent
// together (Send all) share one, null for one sent alone.

function commentText(v) {
  const text = typeof v === "string" ? v.trim() : "";
  if (!text) throw new Fail("Invalid", "the comment has no text");
  if (text.length > MAX_COMMENT) throw new Fail("Invalid", "the comment is too long");
  return text;
}

const KINDS = ["cell", "range", "col", "row", "image", "cells"];

/** What the page says a comment is on, checked against the book; null: the whole file. */
function cleanAnchor(book, a) {
  if (a === null || a === undefined) return null;
  if (typeof a !== "object" || typeof a.sheet !== "string" || !KINDS.includes(a.kind)) throw new Fail("Invalid", "anchor");
  const sheet = book.sheets.find((s) => s.name === a.sheet);
  if (!sheet) throw new Fail("Invalid", `no sheet ${a.sheet}`);
  if (a.kind === "image") {
    if (!Number.isInteger(a.image) || !sheet.images[a.image]) throw new Fail("Invalid", "no such picture");
    return snapshot(book, { sheet: a.sheet, range: null, kind: "image", image: a.image });
  }
  const addr = typeof a.range === "string" ? parseAddress(a.range) : null;
  if (!addr || addr.sheet !== null || addr.ranges.length > 200) throw new Fail("Invalid", "range");
  const range = addr.ranges.map(rangeText).join(",");
  return snapshot(book, { sheet: a.sheet, range, kind: a.kind, ...(typeof a.check === "string" ? { check: a.check.slice(0, 80) } : {}) });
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

  /** A new thread; `anchor` already checked (cleanAnchor). */
  add(doc, { anchor, text, send }) {
    const body = commentText(text);
    const data = this.load(doc);
    const at = now();
    const thread = { id: crypto.randomBytes(5).toString("hex"), n: data.next, at, anchor: anchor ?? null, messages: [{ from: "user", text: body, at }], sent: send ? at : null, taken: null, batch: null, resolved: false };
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

  /** Sends every pending thread of the file together, as one batch: {data, threads (in the order written), batch}. `ids`: only those of them. */
  sendAll(doc, { ids = null } = {}) {
    const data = this.load(doc);
    const threads = data.threads.filter((t) => !t.resolved && threadState(t) === "pending" && (ids === null || ids.includes(t.id))).sort(byQueue);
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
  edit(id, text) {
    const { data, thread } = this.pending(id);
    lastOf(thread).text = commentText(text);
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

/** Where a thread's cells are in the file as it is now (cached per version of the file). */
function placeOf(entry, thread) {
  if (!thread.anchor) return null;
  let p = entry.places.get(thread.id);
  if (!p) {
    p = locate(entry.book, thread.anchor);
    entry.places.set(thread.id, p);
  }
  return p;
}

/** The line of the file a csv row starts on, for an agent that edits the text. */
function lineOf(book, place) {
  const sheet = book?.kind === "csv" ? book.sheets[0] : null;
  const r = sheet && place?.range ? parseAddress(place.range)?.ranges[0] : null;
  if (!r || r.r0 === undefined || !Number.isFinite(r.r0)) return undefined;
  return sheet.lines[r.r0];
}

/** A thread as an agent reads it. `entry`: the file's book as it is now, when it can be read. */
function describeThread(file, thread, entry) {
  const a = thread.anchor;
  const place = entry ? placeOf(entry, thread) : null;
  const line = entry ? lineOf(entry.book, place) : undefined;
  return {
    id: thread.id,
    n: thread.n,
    file,
    sheet: a?.sheet ?? null,
    on: a ? a.kind : "file",
    range: place?.range ?? a?.range ?? null,
    ...(a && place && place.range !== a.range && a.range ? { was: a.range } : {}),
    place: a ? (place?.status ?? "same") : null,
    ...(line !== undefined ? { line } : {}),
    ...(a?.head?.some(Boolean) ? { columns: a.head } : {}),
    ...(a?.key ? { key: a.key } : {}),
    ...(a?.values ? { values: a.values } : {}),
    ...(a?.imageName ? { picture: a.imageName } : {}),
    ...(a?.check ? { check: a.check } : {}),
    messages: thread.messages,
    state: threadState(thread),
    sent: Boolean(thread.sent),
    batch: thread.batch ?? null,
    resolved: thread.resolved,
    ...(isFile(file) ? {} : { note: "this file is gone" }),
  };
}

// ---- what the page and the commands read ----

/** A sheet as the page draws it, without its cells. */
function sheetView(sheet) {
  const t = tableOf(sheet);
  const freeze = sheet.csv && t.header === 0 ? { rows: 1, cols: 0 } : sheet.freeze;
  const img = (x, n) => ({ n, name: x.name, descr: x.descr, type: x.type, format: x.format, from: x.from, to: x.to, ext: x.ext, abs: x.abs });
  return {
    name: sheet.name,
    hidden: sheet.hidden,
    rows: sheet.rows,
    cols: Math.min(sheet.cols, MAX_COLS),
    allCols: sheet.cols,
    colWidths: sheet.colWidths.slice(0, MAX_COLS),
    defaultColWidth: sheet.defaultColWidth,
    defaultRowHeight: sheet.defaultRowHeight,
    rowHeights: sheet.rowHeights,
    hiddenRows: sheet.hiddenRows,
    hiddenCols: sheet.hiddenCols,
    freeze,
    merges: sheet.merges,
    images: sheet.images.map(img),
    charts: sheet.charts.map((x) => ({ name: x.name, from: x.from, to: x.to, ext: x.ext, abs: x.abs })),
    table: { header: t.header, first: t.first, last: t.last, total: t.total, key: t.key },
    profile: profile(sheet),
  };
}

/** A cell as the page and `read` show it: {w, t, f?, x? (what the formula bar shows, when not w), s?}. */
function cellView(cell, date1904) {
  if (!cell) return null;
  const out = { w: cell.w, t: cell.t };
  if (cell.f !== undefined) out.f = cell.f;
  if (cell.f !== undefined && (cell.v === null || cell.v === undefined)) out.n = 1;
  const x = editText(cell, date1904);
  if (cell.f === undefined && x !== cell.w) out.x = x;
  if (cell.s) out.s = cell.s;
  return out;
}

/** The changes since the file was opened (null: no copy was kept). */
function changesOf(ctx, files, doc, entry) {
  const base = files.base(doc);
  if (!base) return null;
  const key = `${entry.rev}:${base.rev}`;
  if (entry.diff?.key === key) return entry.diff.value;
  let before;
  if (base.rev === entry.rev) before = entry.book;
  else before = bookOf((ctx.bases ??= new Map()), base.file).book;
  const value = { since: base.at, ...diff(before, entry.book) };
  entry.diff = { key, value };
  return value;
}

// ---- the server ----

const TYPES = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json",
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

  const files = (ctx.files ??= new Files());
  const comments = (ctx.comments ??= new Comments());
  const books = (ctx.books ??= new Map());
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
  const opened = () => {
    const id = req.query.get("id");
    if (id === null) throw new Fail("Invalid", "id");
    return files.get(id);
  };
  const sheetOf = (book) => {
    const name = req.query.get("sheet");
    const sheet = name === null ? book.sheets[0] : book.sheets.find((s) => s.name === name);
    if (!sheet) throw new Fail("NotFound", `no sheet ${name}`);
    return sheet;
  };
  try {
    const route = `${req.method} ${req.path}`;
    if (route === "GET /api/ping") return json(200, { ok: true, pid: process.pid, build: ctx.build, home: homeDir() });
    if (route === "GET /api/queue") return json(200, queueOf(files.list().map((d) => ({ id: d.id, root: d.file, title: d.name, threads: comments.load(d).threads, listening: listening(d.id) }))));
    if (route === "GET /api/files") return json(200, { files: files.list().map((d) => ({ ...d, open: comments.load(d).threads.filter((t) => !t.resolved).length })) });
    if (route === "GET /api/book") {
      const doc = opened();
      const { rev, book } = bookOf(books, doc.file);
      const base = files.base(doc);
      return json(200, {
        id: doc.id,
        file: doc.file,
        name: doc.name,
        size: doc.size,
        kind: book.kind,
        rev,
        encoding: book.encoding ?? null,
        delimiter: book.delimiter ?? null,
        has: book.has,
        styles: book.styles,
        since: base?.at ?? null,
        sheets: book.sheets.map(sheetView),
      });
    }
    if (route === "GET /api/rows") {
      const doc = opened();
      const { rev, book } = bookOf(books, doc.file);
      const sheet = sheetOf(book);
      const from = Math.max(0, Number(req.query.get("from")) || 0);
      const to = Math.min(sheet.rows, from + MAX_ROWS, Math.max(from, Number(req.query.get("to")) || from + 100));
      const cols = Math.min(sheet.cols, MAX_COLS);
      const rows = [];
      for (let r = from; r < to; r++) {
        const row = [];
        for (let c = 0; c < cols; c++) row.push(cellView(cellAt(sheet, r, c), book.date1904));
        while (row.length && row[row.length - 1] === null) row.pop();
        rows.push(row);
      }
      return json(200, { rev, from, rows });
    }
    if (route === "GET /api/wait") {
      // Answers when the file is no longer at `rev` ({rev}; `rev: null`: gone), or after a while with the same rev.
      const doc = opened();
      const seen = req.query.get("rev");
      if (seen === null) return bad("rev");
      const until = Date.now() + ms();
      let last;
      for (;;) {
        const st = fs.statSync(doc.file, { throwIfNoEntry: false });
        if (!st) return json(200, { rev: null });
        const sig = `${st.size}:${st.mtimeMs}`;
        if (sig !== last) {
          let rev = seen;
          try {
            rev = bookOf(books, doc.file).rev;
          } catch {
            // being written: asked again in a moment
          }
          if (rev !== seen) return json(200, { rev });
          last = sig;
        }
        if (Date.now() >= until || req.gone?.()) return json(200, { rev: seen });
        await new Promise((r) => setTimeout(r, WAIT_STEP_MS));
      }
    }
    if (route === "GET /api/image") {
      const doc = opened();
      const { book } = bookOf(books, doc.file);
      const img = sheetOf(book).images[Number(req.query.get("n"))];
      if (!img?.type || !img.part || !book.zip?.has(img.part)) return text(404, "no such picture\n");
      return { status: 200, type: img.type, body: book.zip.read(img.part) };
    }
    if (route === "GET /api/check") {
      const doc = opened();
      const entry = bookOf(books, doc.file);
      entry.check ??= check(entry.book);
      return json(200, { rev: entry.rev, issues: entry.check });
    }
    if (route === "GET /api/diff") {
      const doc = opened();
      const entry = bookOf(books, doc.file);
      return json(200, { rev: entry.rev, ...(changesOf(ctx, files, doc, entry) ?? { since: null, sheets: [], sheetsAdded: [], sheetsRemoved: [], count: 0 }) });
    }
    if (route === "GET /api/comments") {
      const doc = opened();
      let entry = null;
      try {
        entry = bookOf(books, doc.file);
      } catch {
        // unreadable now: the threads without their places
      }
      const threads = comments.load(doc).threads.map((t) => ({ ...t, place: entry ? placeOf(entry, t) : null }));
      return json(200, { threads, listening: listening(doc.id) });
    }
    if (route === "POST /api/comments") {
      // What the page does: {op: "new", anchor, text, send?}, {op: "say", id, text, send?} (send: alone, now; else it
      // waits, pending), {op: "send", id}, {op: "send-all", ids?}, {op: "unsend", id}, {op: "edit", id, text},
      // {op: "drop", id}, {op: "resolve", id, resolved}.
      const doc = opened();
      const b = body();
      if (!b) return bad("the body is not a JSON object");
      if (b.op === "new") {
        const anchor = b.anchor === null || b.anchor === undefined ? null : cleanAnchor(bookOf(books, doc.file).book, b.anchor);
        return json(200, { thread: comments.add(doc, { anchor, text: b.text, send: b.send === true }) });
      }
      if (b.op === "send-all") {
        if (b.ids !== undefined && !(Array.isArray(b.ids) && b.ids.every((x) => typeof x === "string"))) return bad("ids");
        const r = comments.sendAll(doc, { ids: b.ids ?? null });
        return json(200, { threads: r.threads, batch: r.batch });
      }
      if (typeof b.id !== "string") return bad("id");
      if (comments.find(b.id).data.file !== doc.file) throw new Fail("NotFound", `no comment ${b.id}`);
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
      const doc = id === null ? null : files.get(id);
      const until = Date.now() + ms();
      const key = crypto.randomUUID();
      waiters.set(key, { id, until: until + LISTEN_GRACE_MS });
      try {
        for (;;) {
          const [first, ...rest] = comments.take(doc).map((g) => {
            let entry = null;
            try {
              entry = bookOf(books, g.data.file);
            } catch {
              // gone or unreadable: no place
            }
            return describeThread(g.data.file, g.thread, entry);
          });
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
  const files = [...["sheet.mjs", "book.mjs", "format.mjs", "zip.mjs", "review.mjs"].map((f) => path.join(here, f)), ...["index.html", "page.js", "page.css"].map((f) => path.join(PAGE, f))];
  return files.map((f) => Math.floor(fs.statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0).toString(36)).join("-");
}

export const shell = new PageServer({
  name: "tome-sheet",
  kind: "sheet",
  script: path.join(here, "sheet.mjs"),
  home: homeDir,
  build: ownBuild,
  // An app embeds the page (`?embed=team`, docs/EMBED.md), and finds a file's page by its path.
  embed: true,
  // And the shell's (sections 9–12).
  shell: true,
  works: (ctx) => (ctx.files ??= new Files()).list().map((d) => ({ id: d.id, root: d.file, url: `/d/${d.id}`, title: d.name })),
});

/** Serves until the process ends. */
export function serve(firstPort = DEFAULT_PORT) {
  return shell.serve(firstPort, { handle, csp: CSP, maxBody: MAX_BODY });
}

// ---- read ----

const READ_ROWS = 50;
const READ_COLS = 40;

/** A block of a sheet for an agent: what each cell shows, the formulas, and the raw values where they differ. */
export function readBlock(book, address, { withProfile = false } = {}) {
  let sheet = book.sheets[0];
  let box = null;
  if (address) {
    const bare = book.sheets.find((s) => s.name === address);
    const addr = bare ? null : parseAddress(address);
    if (bare) sheet = bare;
    else if (addr) {
      if (addr.sheet !== null) {
        sheet = book.sheets.find((s) => s.name === addr.sheet);
        if (!sheet) throw new Fail("NotFound", `no sheet ${addr.sheet} (the sheets: ${book.sheets.map((s) => s.name).join(", ")})`);
      }
      box = addr.ranges[0];
    } else throw new Fail("Invalid", `not a range: ${address} (as Sheet!A1:H40)`);
  }
  const lastRow = Math.max(0, sheet.rows - 1);
  const lastCol = Math.max(0, Math.min(sheet.cols, MAX_COLS) - 1);
  const r0 = box ? Math.min(box.r0, lastRow) : 0;
  const c0 = box ? Math.min(box.c0, lastCol) : 0;
  const r1 = Math.min(box ? box.r1 : r0 + READ_ROWS - 1, lastRow, r0 + 999);
  const c1 = Math.min(box ? box.c1 : c0 + READ_COLS - 1, lastCol);
  const rows = [];
  const formulas = {};
  const values = {};
  const lines = {};
  for (let r = r0; r <= r1; r++) {
    const row = [r + 1];
    for (let c = c0; c <= c1; c++) {
      const cell = cellAt(sheet, r, c);
      row.push(cell ? cell.w : "");
      if (cell?.f !== undefined) formulas[a1(r, c)] = "=" + cell.f;
      else if (cell) {
        const x = editText(cell, book.date1904);
        if (x !== cell.w) values[a1(r, c)] = typeof cell.v === "number" && cell.t === "n" ? cell.v : x;
      }
    }
    rows.push(row);
    if (sheet.csv && sheet.lines[r] !== r + 1) lines[r + 1] = sheet.lines[r];
  }
  const t = tableOf(sheet);
  const out = {
    sheet: sheet.name,
    sheets: book.sheets.map((s) => s.name),
    range: rangeText({ r0, c0, r1, c1 }),
    size: `${sheet.rows} rows × ${sheet.cols} columns`,
    columns: ["row", ...[...Array(c1 - c0 + 1).keys()].map((i) => colName(c0 + i))],
    rows,
    ...(Object.keys(formulas).length ? { formulas } : {}),
    ...(Object.keys(values).length ? { values } : {}),
    ...(Object.keys(lines).length ? { lines } : {}),
  };
  if (r1 < lastRow && !box) out.more = `${lastRow - r1} more rows: read "${sheet.name}!A${r1 + 2}:${colName(c1)}${Math.min(lastRow + 1, r1 + 1 + READ_ROWS)}"`;
  if (withProfile) {
    out.table = { header: t.header === null ? null : t.header + 1, rows: t.header === null && t.last < t.first ? null : [t.first + 1, t.last + 1], total: t.total === null ? null : t.total + 1, key: t.key === null ? null : t.names[t.key] || colName(t.key) };
    out.profile = profile(sheet).map((p) => ({ col: p.col, name: p.name, type: p.type, filled: p.filled, blank: p.blank, unique: p.unique, ...(p.min !== null ? { min: p.min, max: p.max } : {}), ...(p.formulas ? { formulas: p.formulas } : {}), ...(p.errors ? { errors: p.errors } : {}), ...(p.textNumbers ? { textNumbers: p.textNumbers } : {}), ...(p.dateKinds > 1 ? { dateKinds: p.dateKinds } : {}) }));
  }
  return out;
}

// ---- changing a file ----

/** An office program's mark that it has the file open: Excel's `~$name`, LibreOffice's `.~lock.name#`; null when there is none. */
function lockOf(file) {
  const dir = path.dirname(file);
  const base = path.basename(file);
  for (const n of ["~$" + base, `.~lock.${base}#`]) if (fs.existsSync(path.join(dir, n))) return n;
  return null;
}

const shownOf = (v) => (v ? (v.f ? `=${v.f} → ${v.w}` : v.w) : "");

/** Row numbers as runs: [5, "8:12"] for 5, 8, 9, 10, 11, 12; at most `most` of them. */
function runs(list, most) {
  const out = [];
  for (const n of [...list].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && n === last[1] + 1) last[1] = n;
    else out.push([n, n]);
  }
  const shown = out.slice(0, most).map(([a, b]) => (a === b ? a : `${a}:${b}`));
  if (out.length > most) shown.push(`… ${out.length - most} more`);
  return shown;
}

/** What diff says changed, short enough to read: per sheet, the first cells. */
function changesSummary(d, most = 40) {
  return {
    changed: d.count,
    ...(d.sheetsAdded.length ? { sheetsAdded: d.sheetsAdded } : {}),
    ...(d.sheetsRemoved.length ? { sheetsRemoved: d.sheetsRemoved } : {}),
    sheets: d.sheets
      .filter((s) => s.count)
      .map((s) => ({
        sheet: s.name,
        cells: s.cells.slice(0, most).map((x) => ({ at: x.at, kind: x.kind, before: shownOf(x.before), after: shownOf(x.after) })),
        ...(s.cells.length > most || s.more ? { more: s.cells.length - Math.min(s.cells.length, most) + (s.more ?? 0) } : {}),
        ...(s.rowsAdded.length ? { rowsAdded: runs(s.rowsAdded.map((x) => x.row), most) } : {}),
        ...(s.rowsRemoved.length ? { rowsRemoved: runs(s.rowsRemoved.map((x) => x.row), most) } : {}),
        ...(s.colsAdded.length ? { colsAdded: s.colsAdded } : {}),
        ...(s.colsRemoved.length ? { colsRemoved: s.colsRemoved } : {}),
      })),
  };
}

/**
 * Changes written into a file (write.mjs's ops, as JSON: one or a list).
 * The file is put on the list of opened files first when it is not there,
 * which keeps a copy of it from before: Changes shows what changed and
 * `restore` puts it back. Nothing is written when one change cannot be.
 */
export function writeChanges(files, file, input, { today } = {}) {
  const real = (() => {
    try {
      return fs.realpathSync(file);
    } catch {
      throw new Fail("NotFound", `no such file: ${file} (to make one: new)`);
    }
  })();
  if (!isFile(real)) throw new Fail("NotFound", `not a file: ${file}`);
  if (!isSheet(real)) throw new Fail("Invalid", `not a spreadsheet this writes (.csv, .tsv, .xlsx): ${file}`);
  const lock = lockOf(real);
  if (lock) throw new Fail("Invalid", `${path.basename(real)} is open in Excel or another program (${lock} is beside it): save and close it there first, or one will write over the other`);
  let ops;
  try {
    ops = opsOf(input);
  } catch (e) {
    throw new Fail("Invalid", e.message);
  }
  const was = files.list().find((d) => d.file === real);
  if (!was) files.add(real);
  const before = readBytes(real);
  const oldBook = parse(before, real);
  let bytes;
  const out = { file: real };
  try {
    if (oldBook.kind === "xlsx") {
      const res = applyXlsx(before, ops, { checkFormula: (f) => parseFormula(f) });
      const rc = recalc(res.bytes, res, { today });
      bytes = rc.bytes;
      if (rc.computed) out.recalculated = rc.computed;
      if (rc.notComputed.length) {
        out.notComputed = rc.notComputed.slice(0, 20);
        if (rc.notComputed.length > 20) out.notComputedMore = rc.notComputed.length - 20;
        out.note = "Formulas without a result here are worked out by Excel when it opens the file.";
      }
    } else {
      bytes = applyCsv(before, real, ops).bytes;
      out.encoding = oldBook.encoding;
    }
  } catch (e) {
    if (e instanceof WriteError) throw new Fail("Invalid", e.message);
    throw e;
  }
  let newBook;
  try {
    newBook = readBook(bytes, real);
  } catch (e) {
    throw new Fail("Io", `the changed file could not be read back, so it was not written (${e.message})`);
  }
  atomicWrite(real, bytes, fs.statSync(real).mode & 0o777);
  return { ...out, ...changesSummary(diff(oldBook, newBook)), ...(was ? {} : { opened: "it was not open: a copy from before was kept (diff, restore)" }) };
}

const SHEET_NAME_BAD = /[:\\/?*[\]]/g;

/** A csv's field as a value of an .xlsx cell, and the number format it wants: [value, format?]. */
function typed(s) {
  if (s === "") return [null];
  const t = s.trim();
  if (/^[+-]?\d+$/.test(t) && (t.replace(/^[+-]/, "").length > 15 || /^[+-]?0\d/.test(t))) return [{ text: s }];
  const decimals = (x) => (/\.(\d+)/.exec(x)?.[1].length ?? 0);
  if (t === s && NUM.test(t)) {
    const n = Number(t);
    if (!Number.isFinite(n)) return [{ text: s }];
    const d = decimals(t);
    return [n, d && /0$/.test(t) && !/e/i.test(t) ? "0." + "0".repeat(d) : undefined];
  }
  if (t === s && GROUPED.test(t)) {
    const d = decimals(t);
    return [Number(t.replace(/,/g, "")), "#,##0" + (d ? "." + "0".repeat(d) : "")];
  }
  if (t === s && PERCENT.test(t)) {
    const d = decimals(t);
    return [Number(t.slice(0, -1)) / 100, "0" + (d ? "." + "0".repeat(d) : "") + "%"];
  }
  if (t === s && DATE_TEXT.test(t) && dateSerial(t) !== null) return [{ date: t }];
  if (/^(true|false)$/i.test(t) && t === s) return [/^true$/i.test(t)];
  return [{ text: s }];
}

/** An .xlsx's bytes from a csv's rows: numbers, dates and true/false as such, a header in bold and frozen, columns as wide as what they hold. */
function csvToXlsx(rows, name) {
  const sheet = (name.replace(SHEET_NAME_BAD, " ").replace(/^'+|'+$/g, "").trim() || "Sheet1").slice(0, 31);
  const ref = (a) => `'${sheet.replace(/'/g, "''")}'!${a}`;
  const ops = [];
  const values = [];
  const formats = [];
  rows.forEach((row, r) => {
    const line = [];
    row.forEach((f, c) => {
      const [v, fmt] = typed(f);
      line.push(v);
      if (fmt) formats.push({ r, c, fmt });
    });
    values.push(line.length ? line : [null]);
  });
  if (values.length) ops.push({ set: ref("A1"), values });
  // Formats, a run of a column at a time.
  formats.sort((a, b) => a.c - b.c || a.r - b.r);
  for (let i = 0; i < formats.length; ) {
    let j = i;
    while (j + 1 < formats.length && formats[j + 1].c === formats[i].c && formats[j + 1].r === formats[j].r + 1 && formats[j + 1].fmt === formats[i].fmt) j++;
    ops.push({ set: ref(`${a1(formats[i].r, formats[i].c)}:${a1(formats[j].r, formats[i].c)}`), format: formats[i].fmt });
    i = j + 1;
  }
  const cols = Math.max(0, ...rows.map((r) => r.length));
  const isText = (v) => v && typeof v === "object" && "text" in v;
  if (rows.length > 1 && cols && rows[0].every((f) => f !== "") && values[0].every(isText) && values.slice(1, 50).some((row) => row.some((v) => v !== null && !isText(v)))) {
    ops.push({ set: ref(`A1:${a1(0, cols - 1)}`), bold: true });
    ops.push({ freeze: ref("A2") });
  }
  for (let c = 0; c < cols; c++) {
    let w = 0;
    for (let r = 0; r < Math.min(rows.length, 2000); r++) {
      let n = 0;
      for (const ch of rows[r][c] ?? "") n += ch.charCodeAt(0) > 0x2e7f ? 2 : 1;
      if (n > w) w = n;
    }
    ops.push({ width: ref(`${colName(c)}:${colName(c)}`), chars: Math.max(6, Math.min(50, w + 2)) });
  }
  let bytes = newXlsx([sheet]);
  if (ops.length) bytes = applyXlsx(bytes, opsOf(ops)).bytes;
  return bytes;
}

const ENCODINGS = ["utf-8", "utf-8-bom", "shift_jis", "gbk"];

/** A new, empty file (.xlsx with these sheets, or .csv / .tsv), put on the list of opened files. */
export function newFile(files, file, { sheets = null, encoding = null } = {}) {
  const target = path.resolve(file);
  if (fs.existsSync(target)) throw new Fail("Invalid", `${target} is there already: new makes a file that is not (to change it: set)`);
  const kind = FILE_KINDS[path.extname(target).toLowerCase()];
  if (!kind) throw new Fail("Invalid", `new makes a .xlsx, .csv or .tsv: ${file}`);
  let bytes;
  if (kind === "xlsx") {
    const names = sheets ?? ["Sheet1"];
    if (!names.length || names.some((n) => !n || n.length > 31 || /[:\\/?*[\]]/.test(n)) || new Set(names.map((n) => n.toLowerCase())).size !== names.length) throw new Fail("Invalid", "--sheets: names of 1 to 31 characters, without : \\ / ? * [ ], each once");
    bytes = newXlsx(names);
  } else {
    const enc = encoding ?? "utf-8";
    if (enc !== "utf-8" && enc !== "utf-8-bom") throw new Fail("Invalid", `a new csv is utf-8 or utf-8-bom (an empty file cannot keep another encoding; make it with export --encoding)`);
    bytes = enc === "utf-8-bom" ? Buffer.from([0xef, 0xbb, 0xbf]) : Buffer.alloc(0);
  }
  if (!fs.existsSync(path.dirname(target))) throw new Fail("NotFound", `no folder ${path.dirname(target)}`);
  atomicWrite(target, bytes, 0o644);
  return files.add(target);
}

/** A file written as another kind: a csv as an .xlsx, a sheet of an .xlsx (or a csv) as a csv / tsv. */
export function exportFile(file, outFile, { sheet = null, encoding = null } = {}) {
  const src = path.resolve(file);
  const out = path.resolve(outFile);
  if (fs.existsSync(out)) throw new Fail("Invalid", `${out} is there already: export makes a file that is not`);
  if (!fs.existsSync(path.dirname(out))) throw new Fail("NotFound", `no folder ${path.dirname(out)}`);
  const book = parse(readBytes(src), src);
  const kind = FILE_KINDS[path.extname(out).toLowerCase()];
  if (!kind) throw new Fail("Invalid", `export makes a .xlsx, .csv or .tsv: ${outFile}`);
  let bytes;
  let rows;
  let from = book.sheets[0];
  if (kind === "xlsx") {
    if (book.kind !== "csv") throw new Fail("Invalid", "export makes an .xlsx from a csv; this is an .xlsx already");
    if (sheet || encoding) throw new Fail("Invalid", "--sheet and --encoding are for a csv made by export");
    rows = from.data;
    bytes = csvToXlsx(rows, path.basename(src, path.extname(src)));
  } else {
    if (sheet) {
      from = book.sheets.find((s) => s.name.toLowerCase() === sheet.toLowerCase());
      if (!from) throw new Fail("NotFound", `no sheet ${sheet} (the sheets: ${book.sheets.map((s) => s.name).join(", ")})`);
    } else from = book.sheets.find((s) => !s.hidden) ?? from;
    const enc = encoding ?? "utf-8";
    if (!ENCODINGS.includes(enc)) throw new Fail("Invalid", `--encoding is ${ENCODINGS.join(", ")}`);
    rows = [];
    for (let r = 0; r < from.rows; r++) {
      const row = [];
      for (let c = 0; c < from.cols; c++) row.push(cellAt(from, r, c)?.w ?? "");
      while (row.length && row[row.length - 1] === "") row.pop();
      rows.push(row);
    }
    while (rows.length && !rows[rows.length - 1].length) rows.pop();
    try {
      bytes = csvBytes(rows, { delimiter: kind === "csv" && /\.(tsv|tab)$/i.test(out) ? "\t" : ",", encoding: enc });
    } catch (e) {
      throw new Fail("Invalid", e.message);
    }
  }
  atomicWrite(out, bytes, 0o644);
  return { file: out, from: src, ...(book.kind === "xlsx" ? { sheet: from.name } : {}), rows: rows.length, cols: Math.max(0, ...rows.map((r) => r.length)) };
}

function fail(message) {
  console.error(`tome-sheet: ${message}`);
  process.exit(2);
}

const USAGE = `tome-sheet: spreadsheets (.csv, .tsv, .xlsx) in a page of this machine, with comments an agent answers

sheet.mjs open [FILE]      start it if needed and open FILE in it; prints {url, …} (no FILE: the list of opened files)
sheet.mjs list             the opened files: [{id, file, url, comments}]
sheet.mjs close FILE       take FILE off the list (the file stays; its copy from when it was opened goes)
sheet.mjs status           whether it runs, its port and address, and the opened files
sheet.mjs stop             end it
sheet.mjs share            let devices on your tailnet (Tailscale) open it, by a link that holds a key; prints {tailscale, …}; --off ends it
sheet.mjs serve            run it here, in the foreground

sheet.mjs read FILE [RANGE]   a block of a sheet: what the cells show, formulas, raw values (RANGE: Sheet!A1:H40, A1:H40 or Sheet)
                              --profile: also where the table is and each column's type, blanks, unique values and range
sheet.mjs check FILE          the data's problems: formula errors, duplicate rows, numbers as text, mixed dates, blanks, headers, fields
sheet.mjs diff FILE           what changed since FILE was opened; --reset: from now on, compare with the file as it is now
sheet.mjs restore FILE        put FILE back as it was when it was opened

sheet.mjs set FILE CHANGES    write changes into FILE: CHANGES is JSON, one change or a list (- : read it from stdin)
                              {"set":"Sheet!B8","value":12} {"set":"Sheet!B8:D8","values":[[…]]} {"set":"Sheet!G2:G16","value":"=E2*F2"}
                              {"set":…,"text":"…"} {"set":…,"date":"2026-11-07"} "format" "bold" "align" "wrap" on a set; {"clear":"Sheet!H11"}
                              {"insert":"Sheet!10:11"} {"delete":"Sheet!C:C"} {"addSheet":"Name"} {"renameSheet":"Old","to":"New"}
                              {"deleteSheet":"Name"} {"width":"Sheet!C:E","chars":20} {"freeze":"Sheet!A2"}
sheet.mjs new FILE            a new empty .xlsx (--sheets "A,B") or .csv (--encoding utf-8-bom), opened
sheet.mjs export FILE OUT     a csv as an .xlsx (types, header, widths), or a sheet as a .csv / .tsv (--sheet NAME, --encoding utf-8|utf-8-bom|shift_jis|gbk)

sheet.mjs comments [FILE]             the open comments (of that file; none: of every file); --all: the resolved ones too
sheet.mjs comments [FILE] --wait      wait until the person sends comments; prints them (the first, and also: the rest, in order) and ends
sheet.mjs comment-reply ID TEXT       reply to a comment (TEXT "-": from stdin); --resolve also closes it
sheet.mjs comment-resolve ID          close a comment; --reopen opens it again

--port N      the first port to try (default ${DEFAULT_PORT})
`;

async function main(argv) {
  const [command, ...rest] = argv;
  if (!command || ["help", "--help", "-h"].includes(command)) return void process.stdout.write(USAGE);
  let port = DEFAULT_PORT;
  const words = [];
  const flags = new Set();
  const values = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (["--all", "--off", "--wait", "--resolve", "--reopen", "--profile", "--reset"].includes(a)) flags.add(a.slice(2));
    else if (["--sheet", "--sheets", "--encoding"].includes(a)) {
      const v = rest[++i];
      if (v === undefined || v.startsWith("--")) fail(`${a} needs a value`);
      values[a.slice(2)] = v;
    } else if (a === "--port") {
      const v = rest[++i];
      if (v === undefined || !/^\d+$/.test(v)) fail("--port is a number");
      port = Number(v);
    } else if (a.startsWith("--")) fail(`unknown option ${a}`);
    else words.push(a);
  }
  if (words.length > (["comment-reply", "read", "set", "export"].includes(command) ? 2 : 1)) fail("one file at most (quote a path that has spaces)");
  const print = (v) => console.log(JSON.stringify(v, null, 2));
  const files = new Files();
  const comments = new Comments();
  const me = path.join(here, "sheet.mjs");
  /** The opened file a path names. */
  const opened = (file) => {
    let real = null;
    try {
      real = fs.realpathSync(file);
    } catch {
      // gone, or never there
    }
    const doc = files.list().find((d) => d.file === real);
    return doc ?? fail(`not an opened file: ${file} (open it first)`);
  };
  const needFile = () => (words.length ? words[0] : fail(`${command} needs a file`));
  try {
    if (command === "serve") return void (await serve(port));
    if (command === "stop") return print(await shell.stop());
    if (command === "share") return print(await shell.share(!flags.has("off"), port));
    if (command === "status") return print(await shell.status((url) => files.list().map((d) => ({ id: d.id, file: d.file, url: url && `${url}d/${d.id}` }))));
    if (command === "list") {
      const state = await shell.running();
      return print(files.list().map((d) => ({ id: d.id, file: d.file, url: state ? `${state.url}d/${d.id}` : null, comments: comments.load(d).threads.filter((t) => !t.resolved).length })));
    }
    if (command === "close") {
      const doc = opened(needFile());
      files.remove(doc.id);
      return print({ closed: doc.file });
    }
    if (command === "open") {
      const doc = words.length ? files.add(words[0]) : null;
      const state = await shell.ensure(port);
      const out = { url: state.url, pid: state.pid, reused: state.reused, stop: `node ${JSON.stringify(me)} stop` };
      return print(shell.phone(state, doc ? { ...out, url: `${state.url}d/${doc.id}`, file: doc.file, id: doc.id, since: files.base(doc)?.at ?? null } : out));
    }
    if (command === "read") {
      const file = path.resolve(needFile());
      const book = parse(readBytes(file), file);
      return print({ file, kind: book.kind, ...(book.encoding ? { encoding: book.encoding, delimiter: book.delimiter } : {}), ...readBlock(book, words[1], { withProfile: flags.has("profile") }) });
    }
    if (command === "check") {
      const file = path.resolve(needFile());
      const issues = check(parse(readBytes(file), file));
      const errors = issues.filter((x) => x.level === "error").length;
      return print({ file, summary: `${errors} errors · ${issues.length - errors} warnings`, issues: issues.map(({ params, ...x }) => x) });
    }
    if (command === "set") {
      const file = needFile();
      if (words.length < 2) fail(`set needs the changes: JSON, one change or a list (- : read them from stdin)`);
      const raw = words[1] === "-" ? fs.readFileSync(0, "utf8") : words[1];
      let input;
      try {
        input = JSON.parse(raw);
      } catch (e) {
        fail(`the changes are not JSON: ${e.message}`);
      }
      return print(writeChanges(files, file, input));
    }
    if (command === "new") {
      const doc = newFile(files, needFile(), { sheets: values.sheets ? values.sheets.split(",").map((x) => x.trim()) : null, encoding: values.encoding ?? null });
      const state = await shell.ensure(port);
      return print(shell.phone(state, { url: `${state.url}d/${doc.id}`, file: doc.file, id: doc.id, pid: state.pid, stop: `node ${JSON.stringify(me)} stop` }));
    }
    if (command === "export") {
      if (words.length < 2) fail("export needs the file to make: export FILE OUT");
      return print(exportFile(words[0], words[1], { sheet: values.sheet ?? null, encoding: values.encoding ?? null }));
    }
    if (command === "diff" || command === "restore") {
      const doc = opened(needFile());
      const base = files.base(doc);
      if (!base) fail(`no copy of ${doc.file} was kept: open it again`);
      if (command === "restore") {
        const bytes = fs.readFileSync(base.file);
        const mode = fs.statSync(doc.file).mode & 0o777;
        atomicWrite(doc.file, bytes, mode);
        return print({ restored: doc.file, as: base.at });
      }
      if (flags.has("reset")) return print({ file: doc.file, since: files.keep(doc).at, count: 0 });
      const entry = bookOf(new Map(), doc.file);
      return print({ file: doc.file, ...changesOf({}, files, doc, entry) });
    }
    if (command === "comments") {
      const doc = words.length ? opened(words[0]) : null;
      const cache = new Map();
      const entryOf = (file) => {
        try {
          return bookOf(cache, file);
        } catch {
          return null;
        }
      };
      if (!flags.has("wait")) {
        const out = [];
        for (const data of doc ? [comments.load(doc)] : comments.all()) {
          const entry = entryOf(data.file);
          for (const t of data.threads) if (flags.has("all") || !t.resolved) out.push(describeThread(data.file, t, entry));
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
      let entry = null;
      try {
        entry = bookOf(new Map(), done.data.file);
      } catch {
        // gone: no place
      }
      return print(describeThread(done.data.file, done.thread, entry));
    }
  } catch (e) {
    fail(e.message);
  }
  fail(`unknown command ${command}\n\n${USAGE}`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === path.join(here, "sheet.mjs")) {
  main(process.argv.slice(2)).catch((e) => fail(e?.message ?? String(e)));
}

