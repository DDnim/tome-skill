// The page server of a tome skill: the one local process that serves a
// skill's page on 127.0.0.1, the note of where it runs, and what starts,
// finds and stops it. No dependencies: Node 20+.
//
// Every skill keeps a copy of this file beside its script
// (skills/tome-*/scripts/page-server.mjs), so that a skill's folder works
// alone when it is linked. The copies are made from shared/page-server.mjs
// by scripts/sync-shared.mjs, and a test holds them equal: change the
// source and run the script, never a copy.
//
// The note of a running process, `<home>/servers/<id>.json` (`main.json`,
// or one per vault for tome-board), the same in every skill:
//
//   {pid, url, port, root, kind, startedAt, home, script, log, build}
//
// and a skill's own fields (tome-streamlit: `proxy`, the apps' port). `root`
// is what the process serves (its home, or tome-board's vault); `kind` the
// skill without "tome-". The file is there while the process runs.

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT_TRIES = 30;
const PING_MS = 2000;
const START_MS = 8000;
const TEXT = "text/plain; charset=utf-8";
const SELF = fileURLToPath(import.meta.url);

function atomicWrite(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`);
  try {
    fs.writeFileSync(tmp, text, { flag: "wx", mode: 0o600 });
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

const mtime = (file) => Math.floor(fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0).toString(36);

/** Asks `done` every 100 ms until it says yes (true) or `ms` have passed (false). */
export async function until(ms, done) {
  const end = Date.now() + ms;
  for (;;) {
    if (await done()) return true;
    if (Date.now() >= end) return false;
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** Listens on 127.0.0.1 at `first`, or the next free port up (but `skip`); the port. */
export function listen(server, first, skip = -1) {
  return new Promise((resolve, reject) => {
    const attempt = (port) => {
      if (port === skip) return attempt(port + 1);
      const failed = (e) => (port < first + PORT_TRIES ? attempt(port + 1) : reject(e));
      server.once("error", failed);
      server.listen(port, "127.0.0.1", () => {
        server.off("error", failed);
        resolve(server.address().port);
      });
    };
    attempt(first);
  });
}

/**
 * Why a request may not be answered, or null. Only a page this process
 * served may ask, or no page (a command line): this machine by name, at any
 * port (a forwarded one may differ), and the origin has to be that same
 * address. Under `paths` a request has to come from the page itself, and
 * what writes carries the skill's header, which only its page sends.
 */
export function refuse(req, { write, paths = ["/api/"], page = "the page" }) {
  const h = (name) => req.headers[name];
  if (!/^(127\.0\.0\.1|localhost):\d{1,5}$/.test(h("host") ?? "")) return "Host not allowed";
  if (h("origin") !== undefined && h("origin") !== `http://${h("host")}`) return "Origin not allowed";
  const site = h("sec-fetch-site");
  if (paths.some((p) => req.path.startsWith(p)) && site !== undefined && site !== "same-origin" && site !== "none") return `not from ${page}`;
  if (req.method !== "GET" && req.method !== "HEAD" && h(write) === undefined) return `not from ${page}`;
  return null;
}

export class PageServer {
  /**
   * name: "tome-md" (what its messages start with); kind: "md"; script: the
   * skill's script, which `serve`s; home: a function giving the folder of its
   * notes; id: the name of the note in `<home>/servers/` ("main"); root: a
   * function giving what it serves (default: the home), which `/api/ping`
   * answers as `ping` ("home"); args: more arguments of `serve`; build: a
   * function naming the copy of the script and page (a process of another
   * build is replaced); stopMs: how long `stop` waits for the process to end.
   */
  constructor({ name, kind, script, home, id = "main", root = home, ping = "home", args = [], build, stopMs = 3000 }) {
    Object.assign(this, { name, kind, script, homeOf: home, id, rootOf: root, pingKey: ping, args, buildOf: build, stopMs });
  }

  get home() {
    return this.homeOf();
  }
  get root() {
    return this.rootOf();
  }
  get stateFile() {
    return path.join(this.home, "servers", `${this.id}.json`);
  }
  get logFile() {
    return path.join(this.home, "servers", `${this.id}.log`);
  }

  /** This copy of the skill's script and page, and of this file. */
  build() {
    return `${this.buildOf()}-${mtime(SELF)}`;
  }

  /** What answers `/api/ping` at that port, or null. */
  async ping(port) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/ping`, { signal: AbortSignal.timeout(PING_MS) });
      const v = res.ok ? await res.json() : null;
      return v?.ok === true ? v : null;
    } catch {
      return null;
    }
  }

  /** The process the note names, when it answers as that pid for this root: the note, and its build. */
  async running() {
    const state = readJson(this.stateFile);
    if (!state) return null;
    const who = await this.ping(state.port);
    return who && who.pid === state.pid && who[this.pingKey] === this.root ? { ...state, build: who.build } : null;
  }

  /**
   * Serves until the process ends. handle(ctx, req) answers a request
   * ({status, type, body, headers?}, or a stream: {stream(), length});
   * `req`: {method, path, query, headers, body, gone}. csp: the page's
   * Content-Security-Policy (or a function giving it). maxBody: the most a
   * request may send (or a function of the request). ctx: what handle keeps
   * (it gets `build` and `port`). setup({port, ctx}): more to start once the
   * page listens; it gives more fields of the note. note(): more of the line
   * printed when it starts. onExit(): what to end with it.
   */
  async serve(first, { handle, csp, maxBody, ctx = {}, setup, note, onExit }) {
    const server = http.createServer();
    const port = await listen(server, first);
    Object.assign(ctx, { build: this.build(), port });
    const more = setup ? await setup({ port, ctx }) : {};
    server.on("request", (req, res) => answer(req, res, { handle, csp, maxBody, ctx }));
    const url = `http://127.0.0.1:${port}/`;
    const state = { pid: process.pid, url, port, ...more, root: this.root, kind: this.kind, startedAt: new Date().toISOString(), home: this.home, script: this.script, log: this.logFile, build: ctx.build };
    atomicWrite(this.stateFile, JSON.stringify(state, null, 2));
    const bye = () => {
      onExit?.();
      if (readJson(this.stateFile)?.pid === process.pid) fs.rmSync(this.stateFile, { force: true });
      process.exit(0);
    };
    process.on("SIGTERM", bye);
    process.on("SIGINT", bye);
    console.error(`${this.name}: ${url}${note ? ` ${note()}` : ""}`);
    return { server, port, url, ctx };
  }

  /** Ends the running process: {stopped, pid} or {stopped: false, note}. */
  async stop() {
    const state = await this.running();
    if (!state) {
      fs.rmSync(this.stateFile, { force: true });
      return { stopped: false, note: "it was not running" };
    }
    try {
      process.kill(state.pid, "SIGTERM");
    } catch {
      // already gone
    }
    await until(this.stopMs, async () => (await this.ping(state.port))?.pid !== state.pid);
    fs.rmSync(this.stateFile, { force: true });
    return { stopped: true, pid: state.pid };
  }

  /** Starts the process when none of this build is running; its note, and whether it was running (reused). */
  async ensure(port) {
    let state = await this.running();
    if (state && state.build === this.build()) return { ...state, reused: true };
    if (state) await this.stop(); // an older build: replaced
    fs.mkdirSync(path.dirname(this.logFile), { recursive: true, mode: 0o700 });
    const log = fs.openSync(this.logFile, "a", 0o600);
    const child = spawn(process.execPath, [this.script, "serve", ...this.args, "--port", String(port)], { detached: true, stdio: ["ignore", log, log] });
    child.unref();
    fs.closeSync(log);
    if (!(await until(START_MS, async () => (state = await this.running()) !== null))) throw new Error(`it did not start: see ${this.logFile}`);
    return { ...state, reused: false };
  }

  /**
   * Whether it runs, where, and what it has open: opened(url) lists that
   * (url: the page's address, null while it does not run).
   */
  async status(opened = () => undefined) {
    const state = await this.running();
    const where = { kind: this.kind, root: this.root, state: this.stateFile, log: this.logFile };
    if (!state) return { running: false, ...where, opened: opened(null) };
    const { pid, port, url, startedAt } = state;
    return { running: true, pid, port, url, startedAt, ...where, opened: opened(url) };
  }
}

/** Answers one request with what handle gives, and the headers every page has. */
function answer(req, res, { handle, csp, maxBody, ctx }) {
  const chunks = [];
  let size = 0;
  let closed = false;
  res.on("close", () => (closed = true));
  const limit = typeof maxBody === "function" ? maxBody(req) : maxBody;
  req.on("data", (c) => {
    size += c.length;
    if (size > limit) req.destroy();
    else chunks.push(c);
  });
  req.on("end", async () => {
    let out;
    try {
      const url = new URL(req.url, "http://x");
      const pathname = decodeURIComponent(url.pathname);
      if (pathname.includes("\0")) throw new Error("nul");
      out = await handle(ctx, { method: req.method, path: pathname, query: url.searchParams, headers: req.headers, body: Buffer.concat(chunks), gone: () => closed });
    } catch {
      out = { status: 400, type: TEXT, body: Buffer.from("bad request\n") };
    }
    if (closed) return;
    res.writeHead(out.status, {
      "Content-Type": out.type,
      "Content-Length": out.stream ? out.length : out.body.length,
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": typeof csp === "function" ? csp() : csp,
      ...(out.headers ?? {}),
    });
    if (req.method === "HEAD") return res.end();
    if (out.stream) {
      if (!out.length) return res.end();
      const s = out.stream();
      s.on("error", () => res.destroy());
      res.on("close", () => s.destroy());
      return s.pipe(res);
    }
    res.end(out.body);
  });
}
