#!/usr/bin/env node
// tome-streamlit: a Streamlit app seen in a page of this machine, where the
// person points at a part of it (an element, a block, an area) and comments,
// and an agent answers by changing the code: each comment names the line of
// the app's code that made that part. No dependencies: Node 20+, and a Python
// with Streamlit for the app.
//
// `open APP.py` runs the app (`streamlit run`, through ./tome_run.py, which
// notes which line made each element) and starts one process that serves the
// page (./page) on 127.0.0.1 and, on the next port, the apps themselves
// (`/a/<id>/`, each app's Streamlit behind it, with ./page/probe.js added to
// its page). The app runs on that second port so that its own scripts reach
// nothing of the page's: not the comments, not the calls.
//
// It writes nothing in the app's folder. Its own notes are in
// `~/.tome-streamlit`: the opened apps, each one's Streamlit process, log and
// notes of its code (`apps/<id>/`), the running page, the comments.

import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { listen, PageServer, queueOf, refuse, until } from "./page-server.mjs";

export const DEFAULT_PORT = 4810;
const MAX_BODY = 1024 * 1024;
const MAX_COMMENT = 8000;
const MAX_TEXT = 600;
const MAX_HTML_PAGE = 8 * 1024 * 1024;
const WRITE_HEADER = "x-tome-streamlit";
const WAIT_MS = 25000;
const TAKE_STEP_MS = 400;
const LISTEN_GRACE_MS = 3000;
const START_MS = 60000;
const here = path.dirname(fs.realpathSync(fileURLToPath(import.meta.url)));
const PAGE = path.join(here, "page");
const RUNNER = path.join(here, "tome_run.py");
const PROBE_PATH = "/__tome/probe.js";

class Fail extends Error {
  constructor(code, detail) {
    super(detail);
    this.code = code;
  }
}
const STATUS = { NotFound: 404, Forbidden: 403, Invalid: 400, Io: 500 };

const isFile = (p) => fs.statSync(p, { throwIfNoEntry: false })?.isFile() === true;
const isDir = (p) => fs.statSync(p, { throwIfNoEntry: false })?.isDirectory() === true;
const shortHash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);
const now = () => new Date().toISOString();
const num = (v) => typeof v === "number" && Number.isFinite(v);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function homeDir() {
  return process.env.TOME_STREAMLIT_HOME || path.join(os.homedir(), ".tome-streamlit");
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

/** The last lines of a file, or "". */
export function tail(file, lines = 30) {
  let text = "";
  try {
    const fd = fs.openSync(file, "r");
    const size = fs.fstatSync(fd).size;
    const n = Math.min(size, 64 * 1024);
    const buf = Buffer.alloc(n);
    fs.readSync(fd, buf, 0, n, size - n);
    fs.closeSync(fd);
    text = buf.toString("utf8");
  } catch {
    return "";
  }
  return text.split("\n").slice(-lines - 1).join("\n").trim();
}

// ---- an app: where it is, which Python runs it ----

/**
 * The folder an app runs in: the nearest one from the app's folder up (not
 * above the home folder) that holds `.streamlit/`, `pyproject.toml` or
 * `requirements.txt`, as `streamlit run` is used from there; else the app's
 * own folder. Its code is the Python files under it.
 */
export function appFolder(file) {
  const home = os.homedir();
  for (let d = path.dirname(file); ; d = path.dirname(d)) {
    if ([".streamlit", "pyproject.toml", "requirements.txt"].some((n) => fs.existsSync(path.join(d, n)))) return d;
    if (d === home || d === path.dirname(d)) return path.dirname(file);
  }
}

/** The Pythons to try, in order: the one asked for, the active virtualenv, a `.venv`/`venv`/`env` from the app's folder up to `cwd`, then `python3`. */
export function pythonCandidates(file, cwd, asked = null, env = process.env) {
  if (asked) return [asked];
  const out = [];
  if (env.VIRTUAL_ENV) out.push(path.join(env.VIRTUAL_ENV, "bin", "python"));
  for (let d = path.dirname(file); ; d = path.dirname(d)) {
    for (const v of [".venv", "venv", "env"]) out.push(path.join(d, v, "bin", "python"));
    if (d === cwd || d === path.dirname(d) || d === os.homedir()) break;
  }
  out.push("python3", "python");
  return [...new Set(out)].filter((p) => !p.includes("/") || isFile(p));
}

/** Streamlit's version in that Python, or null. */
function streamlitIn(python) {
  const r = spawnSync(python, ["-c", "import streamlit;print(streamlit.__version__)"], { encoding: "utf8", timeout: 60000 });
  return r.status === 0 ? r.stdout.trim().split("\n").pop() : null;
}

function findPython(file, cwd, asked) {
  const tried = [];
  for (const p of pythonCandidates(file, cwd, asked)) {
    const version = streamlitIn(p);
    if (version) return { python: p, streamlit: version };
    tried.push(p);
  }
  throw new Fail("Invalid", `no Python with Streamlit (tried ${tried.join(", ") || "none"}): install it (pip install streamlit) or pass --python`);
}

// ---- the opened apps ----
//
// `<home>/apps.json`: {apps: [{id, file, cwd, title, python, streamlit, args, at}]}.
// `<home>/apps/<id>/run.json`: its Streamlit process {pid, port, python, args, cwd, startedAt};
// `streamlit.log` beside it, and `sources.json` (tome_run.py's notes of the code).

const appDir = (id) => path.join(homeDir(), "apps", id);
const runFile = (id) => path.join(appDir(id), "run.json");
const sourcesFile = (id) => path.join(appDir(id), "sources.json");
const logOf = (id) => path.join(appDir(id), "streamlit.log");

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}

/** The app's Streamlit process when it runs and is the one this started (a pid is used again after a restart of the machine). */
function runOf(id) {
  const run = readJson(runFile(id));
  if (!run || !Number.isInteger(run.pid) || !alive(run.pid)) return null;
  const ps = spawnSync("ps", ["-o", "command=", "-p", String(run.pid)], { encoding: "utf8" });
  if (ps.status === 0 && !(ps.stdout.includes("tome_run.py") && ps.stdout.includes(`a/${id}`))) return null;
  return run;
}

export class Apps {
  constructor() {
    this.file = path.join(homeDir(), "apps.json");
  }

  static idOf(file) {
    return shortHash(path.resolve(file));
  }

  read() {
    const v = readJson(this.file);
    return Array.isArray(v?.apps) ? v.apps.filter((a) => a && typeof a.id === "string" && typeof a.file === "string") : [];
  }

  write(apps) {
    atomicWrite(this.file, Buffer.from(JSON.stringify({ apps }, null, 2)));
  }

  list() {
    return this.read();
  }

  get(id) {
    const a = this.read().find((x) => x.id === id);
    if (!a) throw new Fail("NotFound", `no app ${id}`);
    return a;
  }

  /** The app a word names: its id, or its file. */
  find(word) {
    const file = path.resolve(word);
    return this.read().find((a) => a.id === word || a.file === file) ?? null;
  }

  put(app) {
    const apps = this.read().filter((a) => a.id !== app.id);
    apps.push(app);
    this.write(apps);
    return app;
  }

  remove(id) {
    this.write(this.read().filter((a) => a.id !== id));
  }
}

async function health(port, id) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/a/${id}/_stcore/health`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
}

/** Ends the app's Streamlit process (the one this started), if it runs. */
export async function stopApp(id) {
  const run = runOf(id);
  if (run) {
    const kill = (sig) => {
      try {
        process.kill(-run.pid, sig);
      } catch {
        try {
          process.kill(run.pid, sig);
        } catch {
          // gone
        }
      }
    };
    kill("SIGTERM");
    if (!(await until(5000, async () => !alive(run.pid)))) kill("SIGKILL");
  }
  fs.rmSync(runFile(id), { force: true });
  return Boolean(run);
}

/** Runs the app: `streamlit run` through tome_run.py, at `/a/<id>/` of a free port, rerun when its files are saved. */
export async function startApp(app) {
  await stopApp(app.id);
  const port = await freePort();
  fs.mkdirSync(appDir(app.id), { recursive: true, mode: 0o700 });
  fs.rmSync(sourcesFile(app.id), { force: true });
  const log = fs.openSync(logOf(app.id), "w", 0o600);
  const args = [
    RUNNER,
    "--sources",
    sourcesFile(app.id),
    "--root",
    app.cwd,
    app.file,
    "--server.headless=true",
    "--server.address=127.0.0.1",
    `--server.port=${port}`,
    `--server.baseUrlPath=a/${app.id}`,
    "--server.runOnSave=true",
    "--browser.gatherUsageStats=false",
    ...app.args,
  ];
  const child = spawn(app.python, args, { cwd: app.cwd, detached: true, stdio: ["ignore", log, log], env: { ...process.env, PYTHONUNBUFFERED: "1" } });
  child.unref();
  fs.closeSync(log);
  let exited = false;
  child.once("exit", () => (exited = true));
  const run = { pid: child.pid, port, python: app.python, args: app.args, cwd: app.cwd, startedAt: now() };
  atomicWrite(runFile(app.id), Buffer.from(JSON.stringify(run, null, 2)));
  const ok = await until(START_MS, async () => exited || (await health(port, app.id)));
  if (exited || !ok) {
    const why = tail(logOf(app.id), 25);
    await stopApp(app.id);
    throw new Fail("Io", `${exited ? "Streamlit ended" : `Streamlit did not answer in ${START_MS / 1000} s`} (log ${logOf(app.id)}):\n${why}`);
  }
  return run;
}

// ---- which line made an element ----

const normType = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * The place in the app's code that made an element: {file, line, code, stack}
 * or null. `notes`: tome_run.py's sources.json. `el`: what the probe tells
 * {path, type, kind, label, text}. Looked up by its path in the sessions that
 * changed last first, the type agreeing; else by its type and text.
 */
export function sourceOf(notes, el) {
  if (!notes || typeof notes.sessions !== "object" || !el) return null;
  const sessions = Object.values(notes.sessions)
    .filter((s) => s && typeof s.elements === "object")
    .sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0));
  const out = (n, how) => ({ file: n.file, line: n.line, code: n.code ?? "", stack: Array.isArray(n.stack) ? n.stack.slice(0, 6) : [], by: how });
  const typed = (n) => !el.type || normType(n.type) === normType(el.type) || (el.kind === "block" && n.kind === "block");
  if (Array.isArray(el.path)) {
    const key = JSON.stringify(el.path);
    for (const s of sessions) {
      const n = s.elements[key];
      if (n && typed(n)) return out(n, "path");
    }
  }
  const words = [el.label, el.text].filter((v) => typeof v === "string" && v.trim()).map((v) => v.replace(/\s+/g, " ").trim());
  if (words.length && el.type) {
    for (const s of sessions) {
      for (const n of Object.values(s.elements)) {
        if (normType(n.type) !== normType(el.type) || !n.text) continue;
        const said = n.text.replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
        if (said && words.some((w) => w === said || w.startsWith(said) || said.startsWith(w))) return out(n, "text");
      }
    }
  }
  return null;
}

// ---- the app's code ----

const MAX_CODE = 512 * 1024;

/** The app's own code: its file, and those tome_run.py saw it load or make elements with: [{file, name, rev, at}]. */
export function codeOf(app) {
  const notes = readJson(sourcesFile(app.id));
  const files = new Set(Array.isArray(notes?.files) ? notes.files : []);
  for (const s of Object.values(notes?.sessions ?? {})) for (const n of Object.values(s?.elements ?? {})) files.add(n.file);
  const real = (p) => {
    try {
      return fs.realpathSync(p);
    } catch {
      return null;
    }
  };
  const root = real(app.cwd) ?? app.cwd;
  const out = new Map();
  for (const f of [app.file, ...files]) {
    const p = typeof f === "string" ? real(f) : null;
    const st = p && !out.has(p) ? fs.statSync(p, { throwIfNoEntry: false }) : null;
    if (!st?.isFile()) continue;
    const name = path.relative(root, p);
    out.set(p, { file: p, name: name.startsWith("..") ? path.basename(p) : name, rev: `${st.mtimeMs}-${st.size}`, at: new Date(st.mtimeMs).toISOString() });
    if (out.size >= 200) break;
  }
  return [...out.values()];
}

// ---- comments ----
//
// `<home>/comments/<app id>/comments.json`: {app (its file), next, threads}.
// A thread: {id, n, at, anchor, messages: [{from: "user" | "agent", text,
// at}], sent, taken, batch, resolved}. `anchor` (null: the whole app):
// {element (the one picked) or null, elements (the ones a dragged area
// holds), rect, width (the app's width then)}; each element: {kind, type,
// testid, path, key, label, text, source}. `sent`: when the person handed it
// to an agent; `taken`: when an agent got it; `batch`: the threads the
// person sent together (Send all) share one, null for one sent alone.

function commentText(v) {
  const text = typeof v === "string" ? v.trim() : "";
  if (!text) throw new Fail("Invalid", "the comment has no text");
  if (text.length > MAX_COMMENT) throw new Fail("Invalid", "the comment is too long");
  return text;
}

function cleanElement(e) {
  if (!e || typeof e !== "object") return null;
  const s = (v, n) => (typeof v === "string" && v ? v.slice(0, n) : null);
  const pathOk = Array.isArray(e.path) && e.path.length >= 1 && e.path.length <= 40 && e.path.every((n) => Number.isInteger(n) && n >= 0 && n < 1e6);
  return { kind: e.kind === "block" ? "block" : "element", type: s(e.type, 60), testid: s(e.testid, 60), path: pathOk ? e.path : null, key: s(e.key, 200), label: s(e.label, 300), text: s(e.text, MAX_TEXT) };
}

export function cleanAnchor(a) {
  if (a === null || a === undefined) return null;
  if (typeof a !== "object") throw new Fail("Invalid", "anchor");
  const rect = Array.isArray(a.rect) && a.rect.length === 4 && a.rect.every(num) ? a.rect.map((n) => Math.round(n)) : null;
  const element = cleanElement(a.element);
  const elements = Array.isArray(a.elements) ? a.elements.slice(0, 20).map(cleanElement).filter(Boolean) : [];
  if (!element && elements.length === 0 && !rect) throw new Fail("Invalid", "anchor: no element and no area");
  return { element, elements, rect, width: num(a.width) ? Math.round(a.width) : null };
}

/** The anchor with the place in the code of each element it names. */
function withSources(anchor, notes) {
  if (!anchor) return anchor;
  const add = (e) => (e ? { ...e, source: sourceOf(notes, e) } : e);
  return { ...anchor, element: add(anchor.element), elements: anchor.elements.map(add) };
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

  load(app) {
    const v = readJson(path.join(this.root, app.id, "comments.json"));
    if (v && Array.isArray(v.threads)) return { app: app.file, next: Number(v.next) || v.threads.length + 1, threads: v.threads };
    return { app: app.file, next: 1, threads: [] };
  }

  store(data) {
    atomicWrite(path.join(this.root, Apps.idOf(data.app), "comments.json"), Buffer.from(JSON.stringify(data, null, 2)));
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
      if (v && typeof v.app === "string" && Array.isArray(v.threads) && name === Apps.idOf(v.app)) out.push(v);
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

  add(app, { anchor, text, send }, notes = null) {
    const body = commentText(text);
    const where = withSources(cleanAnchor(anchor), notes);
    const data = this.load(app);
    const at = now();
    const thread = { id: crypto.randomBytes(5).toString("hex"), n: data.next, at, anchor: where, messages: [{ from: "user", text: body, at }], sent: send ? at : null, taken: null, batch: null, resolved: false };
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
  say(id, from, text, { send = false, resolve = false } = {}) {
    const { data, thread } = this.find(id);
    const at = now();
    const body = commentText(text);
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
  status(id, text) {
    const { data, thread } = this.find(id);
    if (thread.resolved || threadState(thread) !== "taken") throw new Fail("Invalid", "the comment is not one an agent took and works on");
    const steps = (thread.steps ??= []);
    steps.push({ text: commentText(text).slice(0, 300), at: now() });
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

  /** Sends every pending thread of the app together, as one batch: {data, threads (in the order written), batch}. */
  sendAll(app) {
    const data = this.load(app);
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

  /** Every thread sent and not yet taken (of that app; null: of any), marked taken: [{data, thread}], in the order they were sent. */
  take(app) {
    const out = [];
    const at = now();
    for (const data of app === null ? this.all() : [this.load(app)]) {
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

/** A thread as an agent reads it: `file` and `line` are where the picked element was made (else the app's file, and null). */
function describeThread(apps, data, thread) {
  const a = thread.anchor;
  const app = apps.find(Apps.idOf(data.app));
  const first = a?.element ?? a?.elements?.[0] ?? null;
  return {
    id: thread.id,
    n: thread.n,
    app: data.app,
    cwd: app?.cwd ?? path.dirname(data.app),
    file: first?.source?.file ?? data.app,
    line: first?.source?.line ?? null,
    element: a?.element ?? null,
    elements: a?.elements ?? [],
    rect: a?.rect ?? null,
    width: a?.width ?? null,
    messages: thread.messages,
    steps: thread.steps ?? [],
    state: threadState(thread),
    sent: Boolean(thread.sent),
    batch: thread.batch ?? null,
    resolved: thread.resolved,
    ...(app ? {} : { note: "this app is no longer open" }),
    ...(isFile(data.app) ? {} : { note: "this app's file is gone" }),
  };
}

// ---- the page ----

const TYPES = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json",
  txt: "text/plain; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
};

// The apps are framed from the proxy's port, at the address the page came by (the Tailscale one, while shared).
const pageCsp = (proxy, hosts = []) =>
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src ${["127.0.0.1", "localhost", ...hosts].map((h) => `http://${h}:${proxy}`).join(" ")}; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`;

function pageFile(urlPath) {
  const rel = urlPath.replace(/^\/+/, "");
  if (rel === "" || rel === "d" || rel.startsWith("d/")) return path.join(PAGE, "index.html");
  if (!/^[\w.-]+$/.test(rel) || rel.startsWith(".")) return null;
  return path.join(PAGE, rel);
}

/** Answers one request of the page: {status, type, body, headers?}. `req`: {method, path, query, headers, body, gone}. */
export async function handle(ctx, req) {
  const json = (status, value) => ({ status, type: TYPES.json, body: Buffer.from(JSON.stringify(value)) });
  const text = (status, s) => ({ status, type: TYPES.txt, body: Buffer.from(s) });
  const bad = (detail) => json(400, { code: "Invalid", detail });
  // Only this page may ask (or no page: a command line): this machine by
  // name, and the origin has to be that same address. An app runs on the
  // other port: another origin, so it can not call.
  const no = refuse(req, { write: WRITE_HEADER });
  if (no) return text(403, no);

  const apps = (ctx.apps ??= new Apps());
  const comments = (ctx.comments ??= new Comments());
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
  const brief = (a) => ({ id: a.id, title: a.title, file: a.file, cwd: a.cwd, running: Boolean(runOf(a.id)), open: comments.load(a).threads.filter((t) => !t.resolved).length });
  try {
    const route = `${req.method} ${req.path}`;
    if (route === "GET /api/ping") return json(200, { ok: true, pid: process.pid, build: ctx.build, home: homeDir(), proxy: ctx.proxy });
    if (route === "GET /api/queue") return json(200, queueOf(apps.list().map((a) => ({ id: a.id, root: a.file, title: path.basename(a.file), threads: comments.load(a).threads, listening: listening(a.id) }))));
    if (route === "GET /api/apps") return json(200, { apps: apps.list().map(brief) });
    if (route === "GET /api/app") {
      const id = req.query.get("id");
      if (id === null) return bad("id");
      const a = apps.get(id);
      const run = runOf(id);
      const ready = run ? await health(run.port, id) : false;
      return json(200, { ...brief(a), python: a.python, streamlit: a.streamlit, proxy: ctx.proxy, path: `/a/${id}/`, ready, started: run?.startedAt ?? null, log: ready ? "" : tail(logOf(id), 30) });
    }
    if (route === "GET /api/source") {
      const id = req.query.get("id");
      let p = null;
      try {
        p = JSON.parse(req.query.get("path") ?? "null");
      } catch {
        p = null;
      }
      if (id === null) return bad("id");
      apps.get(id);
      const el = cleanElement({ path: p, type: req.query.get("type"), kind: req.query.get("kind"), label: req.query.get("label"), text: req.query.get("text") });
      return json(200, { source: sourceOf(readJson(sourcesFile(id)), el) });
    }
    if (route === "GET /api/code") {
      // The app's code files; with `file`, one of them: its text (null when it is too long to show).
      const id = req.query.get("id");
      if (id === null) return bad("id");
      const files = codeOf(apps.get(id));
      const file = req.query.get("file");
      if (file === null) return json(200, { files });
      const f = files.find((x) => x.file === file);
      if (!f) throw new Fail("NotFound", "not a file of this app's code");
      return json(200, { ...f, text: fs.statSync(f.file).size > MAX_CODE ? null : fs.readFileSync(f.file, "utf8") });
    }
    if (route === "GET /api/comments") {
      const id = req.query.get("id");
      if (id === null) return bad("id");
      return json(200, { threads: comments.load(apps.get(id)).threads, listening: listening(id) });
    }
    if (route === "POST /api/comments") {
      // What the page does: {op: "new", anchor, text, send?}, {op: "say", id, text, send?} (send: alone, now; else
      // it waits, pending), {op: "send", id}, {op: "send-all"}, {op: "unsend", id}, {op: "edit", id, text},
      // {op: "drop", id}, {op: "resolve", id, resolved}.
      const id = req.query.get("id");
      if (id === null) return bad("id");
      const a = apps.get(id);
      const b = body();
      if (!b) return bad("the body is not a JSON object");
      if (b.op === "new") return json(200, { thread: comments.add(a, { anchor: b.anchor, text: b.text, send: b.send === true }, readJson(sourcesFile(id))) });
      if (b.op === "send-all") {
        const r = comments.sendAll(a);
        return json(200, { threads: r.threads, batch: r.batch });
      }
      if (typeof b.id !== "string") return bad("id");
      if (comments.find(b.id).data.app !== a.file) throw new Fail("NotFound", `no comment ${b.id}`);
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
      const a = id === null ? null : apps.get(id);
      const end = Date.now() + ms();
      const key = crypto.randomUUID();
      waiters.set(key, { id, until: end + LISTEN_GRACE_MS });
      try {
        for (;;) {
          const [first, ...rest] = comments.take(a).map((g) => describeThread(apps, g.data, g.thread));
          if (first) return json(200, { thread: first, also: rest });
          if (Date.now() >= end || req.gone?.()) return json(200, { thread: null });
          await sleep(TAKE_STEP_MS);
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

// ---- the apps, behind the second port ----

/** The app's page with the probe in it (it tells the page what the person points at). */
export function withProbe(html) {
  const tag = `<script src="${PROBE_PATH}"></script>`;
  const at = html.search(/<\/head\s*>/i);
  return at === -1 ? tag + html : html.slice(0, at) + tag + html.slice(at);
}

function decoded(buf, encoding) {
  if (!encoding || encoding === "identity") return buf;
  if (encoding === "gzip") return zlib.gunzipSync(buf);
  if (encoding === "br") return zlib.brotliDecompressSync(buf);
  if (encoding === "deflate") return zlib.inflateSync(buf);
  throw new Error(`content-encoding ${encoding}`);
}

/** The request's headers for the app's Streamlit: as they came, but for this machine's address at its port. */
function forwardHeaders(rawHeaders, port) {
  const out = [];
  for (let i = 0; i < rawHeaders.length; i += 2) {
    const name = rawHeaders[i];
    const lower = name.toLowerCase();
    if (lower === "host") out.push(name, `127.0.0.1:${port}`);
    else if (lower === "origin") out.push(name, `http://127.0.0.1:${port}`);
    else if (lower === "accept-encoding" || lower === "referer") continue;
    else if (lower === "cookie") {
      // Not the key of a shared page: the app has no use for it.
      const rest = rawHeaders[i + 1].split(";").filter((c) => !c.trim().startsWith("tome-"));
      if (rest.length) out.push(name, rest.join(";"));
    } else out.push(name, rawHeaders[i + 1]);
  }
  return out;
}

function makeProxy(ctx) {
  const server = http.createServer();
  const hostOk = (host) => ["127.0.0.1", "localhost", ...(ctx.hosts ?? [])].some((h) => host === `${h}:${ctx.proxy}`);
  const target = (url) => {
    const m = /^\/a\/([0-9a-f]{16})(\/|$|\?)/.exec(url ?? "");
    if (!m) return null;
    const run = runOf(m[1]);
    return run ? { id: m[1], port: run.port } : { id: m[1], port: null };
  };
  const ancestors = () => `frame-ancestors ${["127.0.0.1", "localhost", ...(ctx.hosts ?? [])].map((h) => `http://${h}:${ctx.port}`).join(" ")}`;
  const plain = (res, status, s) => {
    res.writeHead(status, { "Content-Type": TYPES.txt, "Cache-Control": "no-cache" });
    res.end(s);
  };
  server.on("request", (req, res) => {
    if (!hostOk(req.headers.host)) return plain(res, 403, "Host not allowed\n");
    if (req.url === PROBE_PATH) {
      res.writeHead(200, { "Content-Type": TYPES.js, "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" });
      return res.end(fs.readFileSync(path.join(PAGE, "probe.js")));
    }
    const t = target(req.url);
    if (!t) return plain(res, 404, "not found\n");
    if (!t.port) return plain(res, 502, "The app is not running. Ask the agent to open it again.\n");
    const up = http.request({ host: "127.0.0.1", port: t.port, method: req.method, path: req.url, headers: forwardHeaders(req.rawHeaders, t.port) }, (ur) => {
      const type = String(ur.headers["content-type"] ?? "");
      const headers = { ...ur.headers };
      if (type.startsWith("text/html")) {
        const chunks = [];
        let size = 0;
        ur.on("data", (c) => {
          size += c.length;
          if (size <= MAX_HTML_PAGE) chunks.push(c);
        });
        ur.on("end", () => {
          let out;
          try {
            out = Buffer.from(withProbe(decoded(Buffer.concat(chunks), headers["content-encoding"]).toString("utf8")));
          } catch {
            return plain(res, 502, "could not read the app's page\n");
          }
          delete headers["content-encoding"];
          delete headers["transfer-encoding"];
          delete headers.etag;
          headers["content-length"] = out.length;
          headers["content-security-policy"] = ancestors();
          headers["cache-control"] = "no-cache";
          res.writeHead(ur.statusCode ?? 502, headers);
          res.end(req.method === "HEAD" ? undefined : out);
        });
        return;
      }
      res.writeHead(ur.statusCode ?? 502, headers);
      ur.pipe(res);
    });
    up.on("error", () => (res.headersSent ? res.destroy() : plain(res, 502, "The app did not answer.\n")));
    req.pipe(up);
  });
  // Streamlit talks to its page over a WebSocket: passed through as it is.
  server.on("upgrade", (req, socket, head) => {
    const t = hostOk(req.headers.host) ? target(req.url) : null;
    if (!t?.port) return socket.destroy();
    const up = net.connect(t.port, "127.0.0.1", () => {
      const hs = forwardHeaders(req.rawHeaders, t.port);
      let lines = `${req.method} ${req.url} HTTP/1.1\r\n`;
      for (let i = 0; i < hs.length; i += 2) lines += `${hs[i]}: ${hs[i + 1]}\r\n`;
      up.write(lines + "\r\n");
      if (head?.length) up.write(head);
      socket.pipe(up).pipe(socket);
    });
    const bye = () => {
      socket.destroy();
      up.destroy();
    };
    up.on("error", bye);
    socket.on("error", bye);
    up.on("close", bye);
    socket.on("close", bye);
  });
  return server;
}

// ---- the process ----

function ownBuild() {
  let names = [];
  try {
    names = fs.readdirSync(PAGE).sort();
  } catch {
    // no page
  }
  const files = [path.join(here, "app.mjs"), ...names.map((f) => path.join(PAGE, f))];
  return files.map((f) => Math.floor(fs.statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0).toString(36)).join("-");
}

export const shell = new PageServer({
  name: "tome-streamlit",
  kind: "streamlit",
  script: path.join(here, "app.mjs"),
  home: homeDir,
  build: ownBuild,
  // An app embeds the page (`?embed=team`, docs/EMBED.md), and finds an app's page by its .py file.
  embed: true,
  // The page follows the shell's contract too (docs/EMBED.md, sections 9–12).
  shell: true,
  works: (ctx) => (ctx.apps ??= new Apps()).list().map((a) => ({ id: a.id, root: a.file, url: `/d/${a.id}`, title: a.title })),
});

/** Serves until the process ends: the page, and on the next free port the apps (noted as `proxy`). */
export async function serve(firstPort = DEFAULT_PORT) {
  const ctx = { proxy: null };
  let proxy;
  const page = await shell.serve(firstPort, {
    handle,
    ctx,
    csp: () => pageCsp(ctx.proxy, ctx.hosts),
    maxBody: MAX_BODY,
    setup: async ({ port }) => {
      proxy = makeProxy(ctx);
      ctx.proxy = await listen(proxy, port + 1, port);
      shell.alsoShare(proxy);
      return { proxy: ctx.proxy };
    },
    note: () => `(apps at http://127.0.0.1:${ctx.proxy}/a/<id>/)`,
  });
  return { server: page.server, proxy, port: page.port, url: page.url, proxyPort: ctx.proxy };
}

function fail(message) {
  console.error(`tome-streamlit: ${message}`);
  process.exit(2);
}

const USAGE = `tome-streamlit: a Streamlit app in a page of this machine, where the person comments on a part of it and an agent changes the code

app.mjs open APP.py [-- OPTIONS]   run the app (again, when it is not running or its Python or options changed) and open it; prints {url, …}
        --python PY                the Python that has Streamlit (default: the active virtualenv, a .venv/venv/env from the app's folder up, python3)
        --cwd DIR                  the folder it runs in (default: the nearest folder up with .streamlit/, pyproject.toml or requirements.txt, else the app's own)
        --title TEXT               its name on the page
        -- OPTIONS                 the rest goes to \`streamlit run\` (its own options; then -- and the app's arguments)
app.mjs open                       the page that lists the opened apps
app.mjs list                       the opened apps: [{id, file, cwd, title, running, url, comments}]
app.mjs restart APP                run it again (after installing a package or changing .streamlit/config.toml)
app.mjs log APP [--lines N]        the end of its Streamlit output (errors that the app's page does not show)
app.mjs close APP                  end its Streamlit and take it off the list (its comments stay)
app.mjs status                     whether the page runs, its port and address, and the opened apps
app.mjs stop                       end the page and every app it runs
app.mjs share                      let devices on your tailnet (Tailscale) open the page and the apps, by a link that holds a key; prints {tailscale, …}; --off ends it
app.mjs serve                      run the page here, in the foreground

app.mjs comments [APP]             the open comments (of that app; none: of every app); --all: the resolved ones too
app.mjs comments [APP] --wait      wait until the person sends comments; prints them (the first, and also: the rest, in order) and ends
app.mjs comment-status ID TEXT     while you work on a comment you took: what you do now, in a line, shown at it on the page;
                                   prints what the person added to it meanwhile (added)
app.mjs comment-reply ID TEXT      reply to a comment (TEXT "-": from stdin); --resolve also closes it
app.mjs comment-resolve ID         close a comment; --reopen opens it again

APP is the app's .py file or its id. --port N: the page's first port to try (default ${DEFAULT_PORT}; the apps are on the next free one).
`;

async function main(argv) {
  const [command, ...all] = argv;
  if (!command || ["help", "--help", "-h"].includes(command)) return void process.stdout.write(USAGE);
  const dash = all.indexOf("--");
  const rest = dash === -1 ? all : all.slice(0, dash);
  const passed = dash === -1 ? null : all.slice(dash + 1);
  let port = DEFAULT_PORT;
  let python = null;
  let cwd = null;
  let title = null;
  let lines = 40;
  const words = [];
  const flags = new Set();
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    const value = (name) => {
      const v = rest[++i];
      if (v === undefined) fail(`${name} needs a value`);
      return v;
    };
    if (["--all", "--off", "--wait", "--resolve", "--reopen"].includes(a)) flags.add(a.slice(2));
    else if (a === "--port" || a === "--lines") {
      const v = value(a);
      if (!/^\d+$/.test(v)) fail(`${a} is a number`);
      if (a === "--port") port = Number(v);
      else lines = Number(v);
    } else if (a === "--python") python = value(a);
    else if (a === "--cwd") cwd = path.resolve(value(a));
    else if (a === "--title") title = value(a);
    else if (a.startsWith("--")) fail(`unknown option ${a}`);
    else words.push(a);
  }
  if (words.length > (command === "comment-reply" || command === "comment-status" ? 2 : 1)) fail("one app at most (quote a path that has spaces)");
  const print = (v) => console.log(JSON.stringify(v, null, 2));
  const apps = new Apps();
  const comments = new Comments();
  const me = path.join(here, "app.mjs");
  const opened = (w) => apps.find(w) ?? fail(`not an opened app: ${w} (open it first)`);
  const urlOf = (base, a) => `${base}d/${a.id}`;
  try {
    if (command === "serve") return void (await serve(port));
    if (command === "stop") {
      const stopped = [];
      for (const a of apps.list()) if (await stopApp(a.id)) stopped.push(a.file);
      return print({ stopped: (await shell.stop()).stopped, apps: stopped });
    }
    if (command === "share") return print(await shell.share(!flags.has("off"), port));
    if (command === "status") return print(await shell.status((url) => apps.list().map((a) => ({ id: a.id, file: a.file, title: a.title, running: Boolean(runOf(a.id)), url: url && urlOf(url, a) }))));
    if (command === "list") {
      const state = await shell.running();
      return print(apps.list().map((a) => ({ id: a.id, file: a.file, cwd: a.cwd, title: a.title, running: Boolean(runOf(a.id)), url: state ? urlOf(state.url, a) : null, comments: comments.load(a).threads.filter((t) => !t.resolved).length })));
    }
    if (command === "log") {
      if (words.length === 0) fail("log needs an app");
      const a = opened(words[0]);
      return void process.stdout.write(tail(logOf(a.id), lines) + "\n");
    }
    if (command === "close") {
      if (words.length === 0) fail("close needs an app");
      const a = opened(words[0]);
      await stopApp(a.id);
      apps.remove(a.id);
      return print({ closed: a.file });
    }
    if (command === "open" || command === "restart") {
      if (words.length === 0) {
        if (command === "restart") fail("restart needs an app");
        const state = await shell.ensure(port);
        return print(shell.phone(state, { url: state.url, pid: state.pid, reused: state.reused, stop: `node ${JSON.stringify(me)} stop` }));
      }
      let app;
      if (command === "restart") app = opened(words[0]);
      else {
        const file = path.resolve(words[0]);
        if (!isFile(file) || !/\.py$/i.test(file)) fail(`not a Python file: ${file}`);
        const before = apps.find(file);
        const where = cwd ?? before?.cwd ?? appFolder(file);
        if (!isDir(where)) fail(`no folder ${where}`);
        const found = python || !before ? findPython(file, where, python) : { python: before.python, streamlit: before.streamlit };
        app = {
          id: Apps.idOf(file),
          file,
          cwd: where,
          title: title ?? before?.title ?? `${path.basename(where)} · ${path.relative(where, file) || path.basename(file)}`,
          python: found.python,
          streamlit: found.streamlit,
          args: passed ?? before?.args ?? [],
          at: before?.at ?? now(),
        };
        apps.put(app);
      }
      const run = runOf(app.id);
      const same = run && run.python === app.python && run.cwd === app.cwd && JSON.stringify(run.args ?? []) === JSON.stringify(app.args) && (await health(run.port, app.id));
      const started = command === "restart" || !same ? await startApp(app) : run;
      const state = await shell.ensure(port);
      return print(shell.phone(state, {
        url: urlOf(state.url, app),
        id: app.id,
        title: app.title,
        file: app.file,
        cwd: app.cwd,
        python: app.python,
        streamlit: app.streamlit,
        pid: started.pid,
        restarted: started !== run,
        log: logOf(app.id),
        stop: `node ${JSON.stringify(me)} close ${JSON.stringify(app.file)}`,
      }));
    }
    if (command === "comments") {
      const a = words.length ? opened(words[0]) : null;
      if (!flags.has("wait")) {
        const out = [];
        for (const data of a ? [comments.load(a)] : comments.all()) {
          for (const t of data.threads) if (flags.has("all") || !t.resolved) out.push(describeThread(apps, data, t));
        }
        return print(out);
      }
      const again = `node ${JSON.stringify(me)} comments${a ? " " + JSON.stringify(a.file) : ""} --wait`;
      for (;;) {
        try {
          const state = await shell.ensure(port);
          const query = new URLSearchParams(a ? { id: a.id } : {});
          const res = await fetch(`${state.url}api/comments/take?${query}`, { method: "POST", headers: { [WRITE_HEADER]: "1" }, signal: AbortSignal.timeout(WAIT_MS + 15000) });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const { thread, also } = await res.json();
          if (thread) return print({ ...thread, also: also ?? [], next: again });
        } catch {
          await sleep(2000);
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
      return print(describeThread(apps, done.data, done.thread));
    }
  } catch (e) {
    fail(e.message);
  }
  fail(`unknown command ${command}\n\n${USAGE}`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === path.join(here, "app.mjs")) {
  main(process.argv.slice(2)).catch((e) => fail(e?.message ?? String(e)));
}
