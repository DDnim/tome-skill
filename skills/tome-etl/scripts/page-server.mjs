// The page server of a tome skill: the one local process that serves a
// skill's page on 127.0.0.1, the note of where it runs, what starts, finds
// and stops it, and the way in from a phone (share). No dependencies:
// Node 20+.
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
//   {pid, url, port, root, kind, startedAt, home, script, log, build, tailscale?}
//
// and a skill's own fields (tome-streamlit: `proxy`, the apps' port). `root`
// is what the process serves (its home, or tome-board's vault); `kind` the
// skill without "tome-"; `tailscale` the link to the page from the tailnet
// while it is shared. The file is there while the process runs.
//
// Shared (`share`; `share --off` ends it, and it is off until then): the
// process also listens on this computer's Tailscale address (100.64.0.0/10),
// at the same port, and on no other network. There it answers only devices
// of the tailnet that bring the share's key: the link carries it once
// (`?tome_share=…`), and the page keeps it as a cookie. The key is in
// `<home>/servers/<id>.share.json`; sharing outlives a restart of the
// process, until `share --off`, which also forgets the key.

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT_TRIES = 30;
const PING_MS = 2000;
const START_MS = 8000;
const SHARE_MS = 4000;
const TEXT = "text/plain; charset=utf-8";
const SELF = fileURLToPath(import.meta.url);
/** The query parameter a shared link carries its key in. */
export const SHARE_PARAM = "tome_share";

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

/** Whether an address is a Tailscale one (100.64.0.0/10). */
export function isTailnet(address) {
  const m = /^(?:::ffff:)?100\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(address ?? "");
  return Boolean(m) && Number(m[1]) >= 64 && Number(m[1]) <= 127;
}

/** This computer's Tailscale address (IPv4, 100.64.0.0/10), or null. */
export function tailnetAddress(interfaces = os.networkInterfaces()) {
  for (const list of Object.values(interfaces)) {
    for (const e of list ?? []) if ((e.family === "IPv4" || e.family === 4) && !e.internal && isTailnet(e.address)) return e.address;
  }
  return null;
}

/**
 * Why a request may not be answered, or null. Only a page this process
 * served may ask, or no page (a command line): this machine by name, at any
 * port (a forwarded one may differ), or the Tailscale address while shared
 * (`req.hosts`), and the origin has to be that same address. Under `paths` a
 * request has to come from the page itself, and what writes carries the
 * skill's header, which only its page sends.
 */
export function refuse(req, { write, paths = ["/api/"], page = "the page" }) {
  const h = (name) => req.headers[name];
  const names = ["127\\.0\\.0\\.1", "localhost", ...(req.hosts ?? []).map((a) => a.replace(/\./g, "\\."))];
  if (!new RegExp(`^(${names.join("|")}):\\d{1,5}$`).test(h("host") ?? "")) return "Host not allowed";
  if (h("origin") !== undefined && h("origin") !== `http://${h("host")}`) return "Origin not allowed";
  const site = h("sec-fetch-site");
  if (paths.some((p) => req.path.startsWith(p)) && site !== undefined && site !== "same-origin" && site !== "none") return `not from ${page}`;
  if (req.method !== "GET" && req.method !== "HEAD" && h(write) === undefined) return `not from ${page}`;
  return null;
}

/**
 * What `GET /api/queue` answers, the same in every tome skill: for each
 * document it has open ({id, root, title, threads, listening, arg}: `root`
 * the folder or file on disk, `arg` what the skill's `comments <arg> --wait`
 * takes to wait for it alone, the root unless said), how many of its threads the person sent that no
 * agent has taken (`queued`), since when (`since`, the oldest one's sending),
 * and whether an agent waits for it now (`listening`). It only reads: nothing
 * is taken. Agent Tome asks it to wake the card a document belongs to when
 * comments wait and no agent does.
 */
export function queueOf(docs) {
  const waiting = (t) => !t.resolved && t.messages?.[t.messages.length - 1]?.from === "user" && Boolean(t.sent) && !t.taken;
  return {
    docs: docs.map(({ id, root, title, threads, listening, arg }) => {
      const sent = (threads ?? []).filter(waiting).map((t) => String(t.sent)).sort();
      return { id: String(id), root: String(root), title: String(title ?? ""), arg: String(arg ?? root), queued: sent.length, since: sent[0] ?? null, listening: Boolean(listening) };
    }),
  };
}

const same = (a, b) => typeof a === "string" && typeof b === "string" && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

function cookieOf(header, name) {
  for (const part of (header ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}

/**
 * Whether a request that came by the Tailscale address may go on: {pass:
 * true}, or the answer it gets instead ({status, headers, text}). Only from
 * the tailnet; with the key in the link (then it is kept as a cookie, and
 * the link is opened again without it) or in that cookie.
 */
export function admit({ remote, method, url, cookie }, { key, cookieName }) {
  if (!isTailnet(remote)) return { status: 403, headers: {}, text: "Only the tailnet may ask here.\n" };
  const u = new URL(url ?? "/", "http://x");
  const given = u.searchParams.get(SHARE_PARAM);
  if (given !== null && (method === "GET" || method === "HEAD")) {
    if (!same(given, key)) return { status: 403, headers: {}, text: "This link's key is not (or no longer) the page's. Ask for the link again.\n" };
    u.searchParams.delete(SHARE_PARAM);
    const cookieLine = `${cookieName}=${key}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000`;
    return { status: 303, headers: { Location: u.pathname + u.search, "Set-Cookie": cookieLine, "Cache-Control": "no-store" }, text: "" };
  }
  if (same(cookieOf(cookie, cookieName), key)) return { pass: true };
  return { status: 403, headers: {}, text: "This page is shared by a link with its key: open that link.\n" };
}

export class PageServer {
  /**
   * name: "tome-md" (what its messages start with); kind: "md"; script: the
   * skill's script, which `serve`s; home: a function giving the folder of its
   * notes; id: the name of the note in `<home>/servers/` ("main"); root: a
   * function giving what it serves (default: the home), which `/api/ping`
   * answers as `ping` ("home"); args: more arguments of `serve`; build: a
   * function naming the copy of the script and page (a process of another
   * build is replaced); replace: false, a process of another build that runs
   * is used as it is (a copy of the script that must not take the page over,
   * such as one inside a skill made from what it serves); stopMs: how long
   * `stop` waits for the process to end.
   */
  constructor({ name, kind, script, home, id = "main", root = home, ping = "home", args = [], build, replace = true, stopMs = 3000 }) {
    Object.assign(this, { name, kind, script, homeOf: home, id, rootOf: root, pingKey: ping, args, buildOf: build, replace, stopMs });
    /** While serving: the servers to share (the page's first), and their twins on the Tailscale address. */
    this.servers = [];
    this.twins = [];
    /** While serving: the hosts allowed besides this machine's names (the Tailscale address while shared). */
    this.hosts = [];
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
  get shareFile() {
    return path.join(this.home, "servers", `${this.id}.share.json`);
  }
  get cookieName() {
    return `tome-${this.kind}-${this.id}`;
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
   * `req`: {method, path, query, headers, body, gone, hosts}. csp: the
   * page's Content-Security-Policy (or a function giving it). maxBody: the
   * most a request may send (or a function of the request). ctx: what handle
   * keeps (it gets `build`, `port`, and `hosts`: the Tailscale address while
   * shared). setup({port, ctx}): more to start once the page listens; it
   * gives more fields of the note (a server it starts is shared with the
   * page when given to `alsoShare`). note(): more of the line printed when
   * it starts. onExit(): what to end with it.
   */
  async serve(first, { handle, csp, maxBody, ctx = {}, setup, note, onExit }) {
    const server = http.createServer();
    const port = await listen(server, first);
    this.servers = [server];
    Object.assign(ctx, { build: this.build(), port, hosts: this.hosts });
    const more = setup ? await setup({ port, ctx }) : {};
    server.on("request", (req, res) => answer(req, res, { handle, csp, maxBody, ctx }));
    const url = `http://127.0.0.1:${port}/`;
    this.note = { pid: process.pid, url, port, ...more, root: this.root, kind: this.kind, startedAt: new Date().toISOString(), home: this.home, script: this.script, log: this.logFile, build: ctx.build };
    await this.reshare();
    const bye = () => {
      onExit?.();
      if (readJson(this.stateFile)?.pid === process.pid) fs.rmSync(this.stateFile, { force: true });
      process.exit(0);
    };
    process.on("SIGTERM", bye);
    process.on("SIGINT", bye);
    // `share` asks it to read the share's note again.
    process.on("SIGUSR2", () => this.reshare().catch((e) => console.error(`${this.name}: share: ${e.message}`)));
    console.error(`${this.name}: ${url}${note ? ` ${note()}` : ""}`);
    return { server, port, url, ctx };
  }

  /** In `setup`: a server of the skill's own (another port) that is shared along with the page. */
  alsoShare(server) {
    this.servers.push(server);
  }

  /** Listens on the Tailscale address, or stops, as the share's note says; then writes the note of the process. */
  async reshare() {
    for (const t of this.twins) {
      t.close();
      t.closeAllConnections?.();
    }
    this.twins = [];
    this.hosts.length = 0;
    const share = readJson(this.shareFile);
    const address = share?.key ? tailnetAddress() : null;
    let tailscale;
    if (share?.key && !address) console.error(`${this.name}: shared, but this computer has no Tailscale address now`);
    if (address) {
      try {
        for (const server of this.servers) this.twins.push(await twin(server, address, { key: share.key, cookieName: this.cookieName }));
        this.hosts.push(address);
        tailscale = `http://${address}:${this.note.port}/?${SHARE_PARAM}=${share.key}`;
        console.error(`${this.name}: shared on the tailnet: http://${address}:${this.note.port}/`);
      } catch (e) {
        for (const t of this.twins) t.close();
        this.twins = [];
        console.error(`${this.name}: could not listen on ${address}: ${e.message}`);
      }
    }
    atomicWrite(this.stateFile, JSON.stringify({ ...this.note, ...(tailscale ? { tailscale } : {}) }, null, 2));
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
    if (state && (state.build === this.build() || !this.replace)) return { ...state, reused: true };
    if (state) await this.stop(); // another build: replaced
    fs.mkdirSync(path.dirname(this.logFile), { recursive: true, mode: 0o700 });
    const log = fs.openSync(this.logFile, "a", 0o600);
    const child = spawn(process.execPath, [this.script, "serve", ...this.args, "--port", String(port)], { detached: true, stdio: ["ignore", log, log] });
    child.unref();
    fs.closeSync(log);
    if (!(await until(START_MS, async () => (state = await this.running()) !== null))) throw new Error(`it did not start: see ${this.logFile}`);
    return { ...state, reused: false };
  }

  /**
   * Whether it runs, where, whether it is shared, and what it has open:
   * opened(url) lists that (url: the page's address, null while it does not run).
   */
  async status(opened = () => undefined) {
    const state = await this.running();
    const where = { kind: this.kind, root: this.root, state: this.stateFile, log: this.logFile, share: fs.existsSync(this.shareFile) };
    if (!state) return { running: false, ...where, opened: opened(null) };
    const { pid, port, url, startedAt } = state;
    return { running: true, pid, port, url, ...(state.tailscale ? { tailscale: state.tailscale } : {}), startedAt, ...where, opened: opened(url) };
  }

  /**
   * Shares the page with the tailnet (on), or ends that (off; the key is
   * forgotten, so an old link no longer opens it). Starts the process when
   * sharing and it does not run.
   */
  async share(on, port) {
    if (on) {
      if (!tailnetAddress()) throw new Error("this computer has no Tailscale address (100.64.0.0/10): is Tailscale running?");
      const key = readJson(this.shareFile)?.key ?? crypto.randomBytes(18).toString("base64url");
      atomicWrite(this.shareFile, JSON.stringify({ key, since: new Date().toISOString() }, null, 2));
    } else fs.rmSync(this.shareFile, { force: true });
    let state = await this.running();
    if (!state && !on) return { share: false, running: false };
    if (!state || (state.build !== this.build() && this.replace)) state = await this.ensure(port);
    else {
      process.kill(state.pid, "SIGUSR2");
      const done = await until(SHARE_MS, () => {
        const v = readJson(this.stateFile);
        return v?.pid === state.pid && Boolean(v.tailscale) === on && (!on || v.tailscale.endsWith(`=${readJson(this.shareFile)?.key}`));
      });
      if (!done && on) throw new Error(`it could not listen on the Tailscale address: see ${this.logFile}`);
      state = readJson(this.stateFile) ?? state;
    }
    if (!on) return { share: false, url: state.url };
    if (!state.tailscale) throw new Error(`it could not listen on the Tailscale address: see ${this.logFile}`);
    return { share: true, url: state.url, tailscale: state.tailscale, note: "Only devices on your tailnet reach it, with this link (it holds the key: keep it to yourself). `share --off` ends it." };
  }

  /** What `open` prints, with the link from the tailnet beside `url` while the page is shared. */
  phone(state, out) {
    if (!state?.tailscale || typeof out?.url !== "string") return out;
    const t = new URL(state.tailscale);
    const u = new URL(out.url);
    u.protocol = t.protocol;
    u.host = t.host;
    u.searchParams.set(SHARE_PARAM, t.searchParams.get(SHARE_PARAM));
    const v = {};
    for (const [k, x] of Object.entries(out)) {
      v[k] = x;
      if (k === "url") v.tailscale = u.href;
    }
    return v;
  }
}

/** A server like `server` on the Tailscale address at its port, which lets in only what `admit` does. */
function twin(server, address, door) {
  const t = http.createServer();
  t.on("request", (req, res) => {
    const a = admit({ remote: req.socket.remoteAddress, method: req.method, url: req.url, cookie: req.headers.cookie }, door);
    if (a.pass) return server.emit("request", req, res);
    res.writeHead(a.status, { "Content-Type": TEXT, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", ...a.headers });
    res.end(req.method === "HEAD" ? undefined : a.text);
  });
  t.on("upgrade", (req, socket, head) => {
    const a = admit({ remote: req.socket.remoteAddress, method: "WS", url: req.url, cookie: req.headers.cookie }, door);
    if (a.pass) return server.emit("upgrade", req, socket, head);
    socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
  });
  return new Promise((resolve, reject) => {
    t.once("error", reject);
    t.listen(server.address().port, address, () => {
      t.off("error", reject);
      resolve(t);
    });
  });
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
      out = await handle(ctx, { method: req.method, path: pathname, query: url.searchParams, headers: req.headers, body: Buffer.concat(chunks), gone: () => closed, hosts: [...(ctx.hosts ?? [])] });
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
