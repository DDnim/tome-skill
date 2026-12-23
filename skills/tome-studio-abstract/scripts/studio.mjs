#!/usr/bin/env node
// A studio's runtime: the works of one studio (a folder each) read with its
// grammar (../studio.json), shown in a page of this machine in the views the
// grammar names, with comments an agent answers, checks worked out here,
// and moves: buttons that go to the agent through the same queue, or run a
// script of the studio. One process serves the page (./page) on 127.0.0.1.
// The same files are the runtime of every studio: a studio keeps a copy in
// its scripts/ (`studio.mjs sync <studio>` makes it). No dependencies: Node 20+.
//
// It writes the work only when the person takes a proposal or undoes a
// turn, and when a move's script runs; the rest of what it keeps is in the
// work's `.studio/` (comments, turns) and in its home (`~/.tome-<name>`:
// which works are open, the running process).

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkGrammar, fieldType, hashOf, loadGrammar, readWork, safeRel } from "./model.mjs";
import { PageServer, queueOf, refuse } from "./page-server.mjs";
import { Comments, Fail, Turns, atomicWrite, cleanAnchor, now, readJson, threadState, workFiles } from "./work.mjs";

export const DEFAULT_PORT = 4850;
const MAX_BODY = 1024 * 1024;
const WRITE_HEADER = "x-tome-studio";
const WAIT_MS = 25000;
const WAIT_STEP_MS = 250;
const TAKE_STEP_MS = 400;
const LISTEN_GRACE_MS = 3000;
const RUN_MS = 600000;
const RUN_OUTPUT = 64 * 1024;
const here = path.dirname(fs.realpathSync(fileURLToPath(import.meta.url)));
const PAGE = path.join(here, "page");
/** The studio this copy of the runtime is in (the folder above scripts/). */
export const STUDIO = path.dirname(here);
const STATUS = { NotFound: 404, Forbidden: 403, Invalid: 400, Io: 500 };
const isFile = (p) => fs.statSync(p, { throwIfNoEntry: false })?.isFile() === true;
const shortHash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);

/** The grammar of this studio, read again each time (an edit to studio.json shows at once). */
export function grammar() {
  const { grammar: g, problems } = loadGrammar(STUDIO);
  if (!g) throw new Fail("Invalid", problems.join("; "));
  return g;
}

/** This studio's short name (tome-novel → novel): its home is ~/.tome-novel, or $TOME_NOVEL_HOME. */
export function kindOf(name) {
  return String(name).replace(/^tome-/, "");
}

function homeDir(name) {
  const kind = kindOf(name);
  return process.env[`TOME_${kind.toUpperCase().replace(/-/g, "_")}_HOME`] || path.join(os.homedir(), `.tome-${kind}`);
}

// ---- the works that were opened ----
//
// `<home>/works.json`: [{dir, openedAt}]. A work's id is a hash of its real path.

export class Works {
  constructor(home) {
    this.note = path.join(home, "works.json");
  }

  entries() {
    const v = readJson(this.note);
    return Array.isArray(v) ? v.filter((e) => e && typeof e.dir === "string") : [];
  }

  list() {
    const out = [];
    for (const e of this.entries()) {
      if (fs.statSync(e.dir, { throwIfNoEntry: false })?.isDirectory()) out.push({ id: shortHash(e.dir), dir: e.dir, title: path.basename(e.dir), openedAt: e.openedAt });
    }
    return out.sort((a, b) => (a.openedAt < b.openedAt ? 1 : a.openedAt > b.openedAt ? -1 : 0));
  }

  add(dir) {
    let real;
    try {
      real = fs.realpathSync(dir);
    } catch {
      throw new Fail("NotFound", `no such folder: ${dir}`);
    }
    if (!fs.statSync(real).isDirectory()) throw new Fail("Invalid", `not a folder: ${dir}`);
    const rest = this.entries().filter((e) => e.dir !== real);
    atomicWrite(this.note, Buffer.from(JSON.stringify([{ dir: real, openedAt: now() }, ...rest], null, 2)));
    return this.get(shortHash(real));
  }

  remove(id) {
    atomicWrite(this.note, Buffer.from(JSON.stringify(this.entries().filter((e) => shortHash(e.dir) !== id), null, 2)));
  }

  get(id) {
    const w = this.list().find((x) => x.id === id);
    if (!w) throw new Fail("NotFound", `no opened work ${id}`);
    return w;
  }

  /** The opened work a folder names (or a folder inside it). */
  byDir(dir) {
    let real = null;
    try {
      real = fs.realpathSync(dir);
    } catch {
      // gone
    }
    return this.list().find((w) => real && (real === w.dir || real.startsWith(w.dir + path.sep))) ?? null;
  }
}

/** Whether a new file of the work would be a thing (then a turn holds it as a proposal). */
export function thingTest(g) {
  const tests = [];
  for (const t of Object.values(g.things ?? {})) {
    if (t.folder !== undefined) tests.push((rel) => rel.startsWith(t.folder + "/") && /\.md$/i.test(rel));
    else if (t.table !== undefined) {
      const re = new RegExp("^" + t.table.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*") + "$");
      tests.push((rel) => re.test(rel));
    } else if (t.files !== undefined) tests.push((rel) => rel.startsWith(t.files + "/"));
  }
  return (rel) => tests.some((f) => f(rel));
}

/** A work read whole, as the page and `check` see it. */
export function readAll(g, w) {
  const turns = new Turns(w.dir);
  const proposals = turns.proposals();
  const model = readWork(g, w.dir, proposals);
  return { model, proposals, turns };
}

/** A signature of everything the page shows of a work: it changes when a file, a comment or a turn does. */
function signature(dir) {
  const h = crypto.createHash("sha256");
  for (const rel of workFiles(dir)) {
    const st = fs.statSync(path.join(dir, rel), { throwIfNoEntry: false });
    if (st) h.update(`${rel}:${st.size}:${st.mtimeMs}\n`);
  }
  for (const rel of ["comments.json", "turns", "proposals"]) {
    const p = path.join(dir, ".studio", rel);
    const st = fs.statSync(p, { throwIfNoEntry: false });
    if (!st) continue;
    h.update(`${rel}:${st.mtimeMs}\n`);
    if (st.isDirectory()) for (const n of fs.readdirSync(p).sort()) h.update(`${n}:${fs.statSync(path.join(p, n)).mtimeMs}\n`);
  }
  return h.digest("hex").slice(0, 16);
}

/** The part of the grammar the page needs. */
function forPage(g) {
  const things = {};
  for (const [k, t] of Object.entries(g.things ?? {})) {
    things[k] = { source: t.folder !== undefined ? "folder" : t.table !== undefined ? "table" : "files", where: t.folder ?? t.table ?? t.files, key: t.key ?? null, title: t.title ?? null, sort: t.sort ?? null, color: t.color ?? null, fields: Object.fromEntries(Object.entries(t.fields ?? {}).map(([f, v]) => [f, fieldType(v)])) };
  }
  return { name: g.name, title: g.title ?? g.name, things, links: g.links ?? [], views: g.views ?? [], checks: (g.checks ?? []).map((c) => ({ id: c.id, rule: c.rule ?? null, ask: c.ask ?? null, each: c.each ?? null, level: c.level ?? "warn" })), moves: (g.moves ?? []).map((m) => ({ id: m.id, say: m.say ?? null, on: m.on ?? null, run: Boolean(m.run) })), outputs: g.outputs ?? [] };
}

/** The latest turns the page shows (what they changed, what they propose, whether they can be undone). */
function recentTurns(turns) {
  return turns
    .all()
    .slice(0, 12)
    .map((t) => ({ id: t.id, at: t.at, why: t.why, ended: t.ended, undone: t.undone, changes: t.changes ?? [], proposals: t.proposals ?? [], taken: t.taken ?? [], dropped: t.dropped ?? [], kept: t.kept ?? [] }));
}

/** A thread as an agent reads it. */
function describeThread(g, w, t, model = null) {
  const m = model ?? readWork(g, w.dir).things;
  const things = Array.isArray(m) ? m : m.things;
  const thingOf = (id) => {
    const x = things.find((u) => u.id === id);
    return x ? { kind: x.kind, name: x.title || x.name, file: path.join(w.dir, x.path), ...(x.row ? { row: x.row } : {}), ...(x.note ? { note: path.join(w.dir, x.note) } : {}) } : id ? { id, note: "it is not in the work now" } : null;
  };
  const a = t.anchor;
  const move = t.move ? (g.moves ?? []).find((x) => x.id === t.move.id) : null;
  const check = t.check ? (g.checks ?? []).find((x) => x.id === t.check) : null;
  return {
    id: t.id,
    n: t.n,
    work: w.dir,
    studio: g.name,
    ...(a ? { at: { ...(a.thing ? { thing: thingOf(a.thing) } : {}), ...(a.field ? { field: a.field } : {}), ...(a.quote ? { quote: a.quote } : {}), ...(a.lines ? { lines: a.lines } : {}), ...(a.link ? { link: { from: thingOf(a.link.from), to: thingOf(a.link.to), field: a.link.field, label: a.link.label } } : {}), ...(a.file ? { file: path.join(w.dir, a.file) } : {}), ...(a.view ? { view: a.view } : {}), ...(a.check ? { check: a.check } : {}) } } : { at: "the whole work" }),
    ...(t.move ? { move: { id: t.move.id, ...(t.move.on ? { on: thingOf(t.move.on) } : {}), how: move ? `SKILL.md, the section on 动作：${move.id}` : "this move is no longer in studio.json" } } : {}),
    ...(t.check ? { check: { id: t.check, ask: check?.ask ?? null } } : {}),
    messages: t.messages,
    steps: t.steps ?? [],
    state: threadState(t),
    batch: t.batch ?? null,
    resolved: t.resolved,
    ...(t.turn ? { turn: t.turn } : {}),
  };
}

// ---- a move's script ----

/** Runs a move's script on a work; the thread it reports in. Ends by itself (or at its timeout). */
function runMove(g, w, move, on, text) {
  const comments = new Comments(w.dir);
  const turns = new Turns(w.dir);
  const thread = comments.add({ anchor: on ? { thing: on.id, label: `${on.kind} · ${on.title || on.name}` } : null, text: text ?? "", send: true, move: { id: move.id, on: on?.id } });
  const turn = turns.begin({ move: move.id, thing: on?.id ?? null, thread: thread.id });
  comments.update(thread.id, (t) => Object.assign(t, { taken: now(), turn: turn.id, run: { state: "running", at: now() } }));
  const script = path.join(STUDIO, move.run);
  const ext = path.extname(script).toLowerCase();
  const [cmd, args] = [".mjs", ".js", ".cjs"].includes(ext) ? [process.execPath, [script]] : ext === ".py" ? ["python3", [script]] : ext === ".sh" ? ["/bin/sh", [script]] : [script, []];
  const env = { ...process.env, STUDIO_DIR: STUDIO, STUDIO_WORK: w.dir, STUDIO_MOVE: move.id };
  if (on) Object.assign(env, { STUDIO_THING: on.id, STUDIO_THING_KIND: on.kind, STUDIO_THING_NAME: on.name, STUDIO_THING_FILE: path.join(w.dir, on.path), STUDIO_THING_FIELDS: JSON.stringify(on.values) });
  const started = Date.now();
  let out = "";
  const keep = (c) => {
    out += c.toString("utf8");
    if (out.length > RUN_OUTPUT) out = out.slice(-RUN_OUTPUT);
  };
  let child;
  let timer = null;
  let done = false;
  try {
    child = spawn(cmd, [...args, ...(move.args ?? [])], { cwd: w.dir, env, stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    finish(null, e.message);
    return thread;
  }
  child.stdout.on("data", keep);
  child.stderr.on("data", keep);
  timer = setTimeout(() => child.kill("SIGTERM"), (move.timeout ?? RUN_MS / 1000) * 1000);
  child.on("error", (e) => finish(null, e.message));
  child.on("close", (code, signal) => finish(code, signal ? `ended by ${signal}` : null));
  function finish(code, why) {
    if (done) return;
    done = true;
    clearTimeout(timer);
    const ended = turns.end(turn.id, thingTest(g));
    const lines = out.trim().split("\n").slice(-30).join("\n");
    const said = [code === 0 ? `跑完了（${((Date.now() - started) / 1000).toFixed(1)} 秒）` : `没跑成：${why ?? `exit ${code}`}`, ended.changes.length ? `改了 ${ended.changes.length} 个文件` : "", ended.proposals.length ? `新东西 ${ended.proposals.length} 个，等你收下` : "", lines].filter(Boolean).join("\n");
    comments.say(thread.id, "script", said.slice(0, 7900));
    comments.update(thread.id, (t) => (t.run = { state: code === 0 ? "done" : "failed", code, ms: Date.now() - started }));
  }
  return thread;
}

// ---- the server ----

const TYPES = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json",
  md: "text/plain; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  log: "text/plain; charset=utf-8",
  csv: "text/plain; charset=utf-8",
  yaml: "text/plain; charset=utf-8",
  yml: "text/plain; charset=utf-8",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
};
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

function pageFile(urlPath) {
  const rel = urlPath.replace(/^\/+/, "");
  if (rel === "" || rel === "w" || rel.startsWith("w/")) return path.join(PAGE, "index.html");
  const parts = rel.split("/");
  if (parts.some((s) => s === "" || s === ".." || s.startsWith(".") || s.includes("\\"))) return null;
  return path.join(PAGE, ...parts);
}

/** Answers one request. */
export async function handle(ctx, req) {
  const json = (status, value) => ({ status, type: TYPES.json, body: Buffer.from(JSON.stringify(value)) });
  const text = (status, s) => ({ status, type: TYPES.txt, body: Buffer.from(s) });
  const bad = (detail) => json(400, { code: "Invalid", detail });
  const no = refuse(req, { write: WRITE_HEADER });
  if (no) return text(403, no);

  const g = grammar();
  const works = (ctx.works ??= new Works(homeDir(g.name)));
  const waiters = (ctx.waiters ??= new Map());
  const listening = (id) => [...waiters.values()].some((x) => x.until > Date.now() && (x.id === null || x.id === id));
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
  const work = () => {
    const id = req.query.get("id");
    if (id === null) throw new Fail("Invalid", "id");
    return works.get(id);
  };
  try {
    const route = `${req.method} ${req.path}`;
    if (route === "GET /api/ping") return json(200, { ok: true, pid: process.pid, build: ctx.build, home: homeDir(g.name) });
    if (route === "GET /api/queue") return json(200, queueOf(works.list().map((w) => ({ id: w.id, root: w.dir, title: w.title, threads: new Comments(w.dir).load().threads, listening: listening(w.id) }))));
    if (route === "GET /api/works") {
      return json(200, { studio: { name: g.name, title: g.title ?? g.name }, works: works.list().map((w) => ({ ...w, open: new Comments(w.dir).load().threads.filter((t) => !t.resolved).length })) });
    }
    if (route === "GET /api/work") {
      const w = work();
      const rev = signature(w.dir);
      const { model, proposals, turns } = readAll(g, w);
      const others = works.list().filter((x) => x.id !== w.id).map((x) => ({ id: x.id, title: x.title }));
      return json(200, { rev, studio: forPage(g), grammarProblems: checkGrammar(g, STUDIO), work: { id: w.id, dir: w.dir, title: w.title }, others, ...model, proposals: proposals.map((p) => ({ path: p.rel, turn: p.turn })), turns: recentTurns(turns), threads: new Comments(w.dir).load().threads, listening: listening(w.id), files: workFiles(w.dir).slice(0, 2000) });
    }
    if (route === "GET /api/wait") {
      // Answers when the work is no longer at `rev`, when an agent starts or stops listening, or after a while.
      const w = work();
      const seen = req.query.get("rev");
      const heard = req.query.get("listening") === "1";
      const until = Date.now() + ms();
      for (;;) {
        const rev = signature(w.dir);
        if (rev !== seen || listening(w.id) !== heard) return json(200, { rev, changed: true });
        if (Date.now() >= until || req.gone?.()) return json(200, { rev, changed: false });
        await new Promise((r) => setTimeout(r, WAIT_STEP_MS));
      }
    }
    if (route === "GET /api/file") {
      // A file of the work (a thing that is a file, an output): only what it shows, never a hidden one.
      const w = work();
      const rel = req.query.get("path");
      const turn = req.query.get("turn");
      if (!safeRel(rel) || rel.split("/").some((s) => s.startsWith("."))) return bad("path");
      const type = TYPES[path.extname(rel).slice(1).toLowerCase()];
      if (!type) return json(403, { code: "Forbidden", detail: "not a file the page shows" });
      const abs = turn ? path.join(w.dir, ".studio", "proposals", String(turn).replace(/[^a-z0-9-]/g, ""), rel) : path.join(w.dir, rel);
      const real = fs.realpathSync(abs);
      if (!real.startsWith(fs.realpathSync(w.dir) + path.sep) || !isFile(real)) return json(404, { code: "NotFound", detail: rel });
      return { status: 200, type, body: fs.readFileSync(real) };
    }
    if (route === "GET /api/blob") {
      // What a file was before a turn changed it (by its hash), to mark what changed.
      const w = work();
      const h = req.query.get("hash");
      if (!/^[0-9a-f]{16}$/.test(h ?? "")) return bad("hash");
      return { status: 200, type: TYPES.txt, body: new Turns(w.dir).blob(h) };
    }
    if (route === "POST /api/comments") {
      const w = work();
      const comments = new Comments(w.dir);
      const b = body();
      if (!b) return bad("the body is not a JSON object");
      if (b.op === "new") return json(200, { thread: comments.add({ anchor: b.anchor, text: b.text, send: b.send === true, check: b.check }) });
      if (b.op === "send-all") {
        if (b.ids !== undefined && !(Array.isArray(b.ids) && b.ids.every((x) => typeof x === "string"))) return bad("ids");
        return json(200, comments.sendAll({ ids: b.ids ?? null, note: b.note }));
      }
      if (typeof b.id !== "string") return bad("id");
      if (b.op === "say") return json(200, { thread: comments.say(b.id, "user", b.text, { send: b.send === true }) });
      if (b.op === "send") return json(200, { thread: comments.send(b.id) });
      if (b.op === "unsend") return json(200, { thread: comments.unsend(b.id) });
      if (b.op === "edit") return json(200, { thread: comments.edit(b.id, b.text) });
      if (b.op === "drop") return json(200, { thread: comments.drop(b.id) });
      if (b.op === "resolve") return json(200, { thread: comments.resolve(b.id, b.resolved !== false) });
      return bad("op");
    }
    if (route === "POST /api/move") {
      // A move's button: {move, on (a thing's id), text?, keep?}. The agent's go to the queue (kept: pending); a script's run now.
      const w = work();
      const b = body();
      if (!b || typeof b.move !== "string") return bad("move");
      const m = (g.moves ?? []).find((x) => x.id === b.move);
      if (!m) throw new Fail("NotFound", `no move ${b.move}`);
      let on = null;
      if (m.on) {
        const { model } = readAll(g, w);
        on = model.things.find((t) => t.id === b.on && t.kind === m.on && !t.proposed) ?? null;
        if (!on) throw new Fail("Invalid", `this move is done on a ${m.on}: point at one first`);
      }
      if (m.run) {
        const busy = new Comments(w.dir).load().threads.some((t) => t.run?.state === "running");
        if (busy) throw new Fail("Invalid", "a script is still running on this work");
        return json(200, { thread: runMove(g, w, m, on, typeof b.text === "string" ? b.text : "") });
      }
      const anchor = on ? { thing: on.id, label: `${on.kind} · ${on.title || on.name}` } : null;
      return json(200, { thread: new Comments(w.dir).add({ anchor, text: typeof b.text === "string" ? b.text : "", send: b.keep !== true, move: { id: m.id, on: on?.id } }) });
    }
    if (route === "POST /api/undo") {
      const w = work();
      const b = body();
      if (!b || typeof b.turn !== "string") return bad("turn");
      const r = new Turns(w.dir).undo(b.turn);
      return json(200, { turn: r.turn.id, kept: r.kept });
    }
    if (route === "POST /api/proposal") {
      // Takes a proposal into the work, or drops it: {turn, path, take}.
      const w = work();
      const b = body();
      if (!b || typeof b.turn !== "string" || typeof b.path !== "string") return bad("turn and path");
      const t = new Turns(w.dir).settle(b.turn, b.path, b.take === true);
      return json(200, { turn: t.id });
    }
    if (route === "POST /api/comments/take") {
      // An agent's wait: what the person sent, in the order sent ({thread, also}), or {thread: null} after a while.
      const id = req.query.get("id");
      const only = id === null ? null : works.get(id);
      const until = Date.now() + ms();
      const key = crypto.randomUUID();
      waiters.set(key, { id, until: until + LISTEN_GRACE_MS });
      try {
        for (;;) {
          const got = [];
          for (const w of only ? [only] : works.list()) {
            const comments = new Comments(w.dir);
            const taken = comments.take((mine) => new Turns(w.dir).begin({ threads: mine.map((x) => x.id) }));
            if (taken.length === 0) continue;
            const { model } = readAll(g, w);
            for (const t of taken) got.push(describeThread(g, w, t, model));
          }
          if (got.length) return json(200, { thread: got[0], also: got.slice(1) });
          if (Date.now() >= until || req.gone?.()) return json(200, { thread: null });
          await new Promise((r) => setTimeout(r, TAKE_STEP_MS));
        }
      } finally {
        if (req.gone?.()) waiters.delete(key);
        else waiters.get(key).until = Date.now() + LISTEN_GRACE_MS;
        for (const [k, x] of waiters) if (x.until <= Date.now()) waiters.delete(k);
      }
    }
    if (req.path.startsWith("/api/")) return text(404, "no such call");
    if (req.method !== "GET" && req.method !== "HEAD") return text(405, "GET only");
    const f = pageFile(req.path);
    if (!f || !isFile(f)) return text(404, "not found\n");
    return { status: 200, type: TYPES[path.extname(f).slice(1)] ?? "application/octet-stream", body: fs.readFileSync(f) };
  } catch (e) {
    if (e instanceof Fail) return json(STATUS[e.code] ?? 500, { code: e.code, detail: e.message });
    if (e?.code === "ENOENT") return json(404, { code: "NotFound", detail: e.message });
    return json(500, { code: "Io", detail: String(e?.message ?? e) });
  }
}

/**
 * The works the page has open, as an app that embeds it asks (`/__tome/works`,
 * docs/EMBED.md): each work's folder and its address on the page, `/w/<id>`.
 */
export function openWorks(ctx) {
  const works = (ctx.works ??= new Works(homeDir(grammar().name)));
  return works.list().map((w) => ({ id: w.id, root: w.dir, url: `/w/${w.id}`, title: w.title }));
}

/** The files of this copy of the runtime (what `sync` copies, and what a build is made of). */
export function runtimeFiles(dir = here) {
  const manifest = readJson(path.join(dir, ".runtime.json"));
  if (Array.isArray(manifest?.files)) return manifest.files.filter((f) => safeRel(f));
  const out = [];
  const go = (rel) => {
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      if (e.name.startsWith(".")) continue;
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) go(p);
      else out.push(p);
    }
  };
  go("");
  return out.sort();
}

function ownBuild() {
  return runtimeFiles()
    .filter((f) => /\.(mjs|js|css|html)$/.test(f))
    .map((f) => Math.floor(fs.statSync(path.join(here, f), { throwIfNoEntry: false })?.mtimeMs ?? 0).toString(36))
    .join("-")
    .slice(0, 400);
}

/**
 * Copies this runtime into a studio's scripts/ (its own scripts there are
 * left alone; a runtime file no longer in the runtime is removed). check:
 * only says which differ. [{file, state: "wrote" | "removed" | "differs"}].
 */
export function syncInto(studioDir, { check = false } = {}) {
  if (!fs.existsSync(path.join(studioDir, "studio.json"))) throw new Fail("NotFound", `no studio.json in ${studioDir}`);
  const to = path.join(studioDir, "scripts");
  const files = runtimeFiles();
  const before = readJson(path.join(to, ".runtime.json"))?.files ?? [];
  const out = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(here, f));
    const dst = path.join(to, f);
    if (fs.existsSync(dst) && fs.readFileSync(dst).equals(src)) continue;
    out.push({ file: f, state: check ? "differs" : "wrote" });
    if (!check) {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(dst, src);
    }
  }
  for (const f of before) {
    if (files.includes(f) || !safeRel(f)) continue;
    out.push({ file: f, state: check ? "differs" : "removed" });
    if (!check) fs.rmSync(path.join(to, f), { force: true });
  }
  const manifest = JSON.stringify({ note: "The files of the studio runtime, copied from tome-studio-abstract by `studio.mjs sync`. Do not edit them here.", files }, null, 2) + "\n";
  const mf = path.join(to, ".runtime.json");
  if (!fs.existsSync(mf) || fs.readFileSync(mf, "utf8") !== manifest) {
    if (check) out.push({ file: ".runtime.json", state: "differs" });
    else fs.writeFileSync(mf, manifest);
  }
  return out;
}

/** Makes a new work: its folder, a folder for each kind of thing, and what the studio's template/ holds. */
export function newWork(g, dir) {
  if (fs.existsSync(dir) && fs.readdirSync(dir).filter((n) => !n.startsWith(".")).length) throw new Fail("Invalid", `${dir} is there and not empty: open it instead`);
  fs.mkdirSync(dir, { recursive: true });
  const template = path.join(STUDIO, "template");
  if (fs.existsSync(template)) fs.cpSync(template, dir, { recursive: true, errorOnExist: false, force: false });
  for (const t of Object.values(g.things ?? {})) {
    const where = t.folder ?? t.files;
    if (where) fs.mkdirSync(path.join(dir, where), { recursive: true });
  }
  return dir;
}

function fail(message) {
  console.error(`studio: ${message}`);
  process.exit(2);
}

const USAGE = `studio.mjs: a studio's works in a page of this machine, with comments an agent answers

studio.mjs open [FOLDER]     start it if needed and open the work FOLDER; prints {url, …} (none: the list of works)
studio.mjs new FOLDER        make a new work there (a folder for each kind of thing), and open it
studio.mjs list              the opened works: [{id, dir, url, comments}]
studio.mjs close FOLDER      take the work off the list (its files stay)
studio.mjs status            whether it runs, its port and address, and the opened works
studio.mjs stop              end it
studio.mjs share             let devices on your tailnet (Tailscale) open it, by a link that holds a key; --off ends it
studio.mjs serve             run it here, in the foreground

studio.mjs check [FOLDER]    what is wrong with studio.json; with a work: also its things (links to nothing, values not
                             among the options) and what each rule check finds. FOLDER with a studio.json: that studio's grammar
studio.mjs comments [FOLDER]           the open comments (of that work; none: of every work); --all: resolved ones too
studio.mjs comments [FOLDER] --wait    wait until the person sends comments or presses a move; prints them and ends
studio.mjs comment-status ID TEXT      while you work on a comment you took: what you do now, in a line, shown at it on the
                                       page; prints what the person added to it meanwhile (added)
studio.mjs comment-reply ID TEXT       reply (TEXT "-": from stdin); ends the turn: what you changed is marked and can be
                                       undone, a new thing you wrote waits for the person to take it; --resolve closes it
studio.mjs comment-resolve ID          close a comment; --reopen opens it again
studio.mjs sync STUDIO                 copy this runtime into the studio's scripts/ (--check: only say what differs)

--port N      the first port to try (default: studio.json's port, else ${DEFAULT_PORT})
`;

async function main(argv) {
  const [command, ...rest] = argv;
  if (!command || ["help", "--help", "-h"].includes(command)) return void process.stdout.write(USAGE);
  let port = null;
  const words = [];
  const flags = new Set();
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (["--all", "--off", "--wait", "--resolve", "--reopen", "--check"].includes(a)) flags.add(a.slice(2));
    else if (a === "--port") {
      const v = rest[++i];
      if (v === undefined || !/^\d+$/.test(v)) fail("--port is a number");
      port = Number(v);
    } else if (a.startsWith("--")) fail(`unknown option ${a}`);
    else words.push(a);
  }
  if (words.length > (command === "comment-reply" || command === "comment-status" ? 2 : 1)) fail("one folder at most (quote a path that has spaces)");
  const print = (v) => console.log(JSON.stringify(v, null, 2));
  try {
    if (command === "sync") {
      if (!words.length) fail("sync needs a studio's folder");
      const out = syncInto(path.resolve(words[0]), { check: flags.has("check") });
      if (flags.has("check") && out.length) {
        print(out);
        process.exit(1);
      }
      return print(out);
    }
    if (command === "check" && words.length && fs.existsSync(path.join(words[0], "studio.json"))) {
      const { problems } = loadGrammar(path.resolve(words[0]));
      print({ studio: path.resolve(words[0]), ok: problems.length === 0, problems });
      return void (problems.length && process.exit(1));
    }
    if (!fs.existsSync(path.join(STUDIO, "studio.json"))) fail(`this copy of the runtime is not in a studio (no ${path.join(STUDIO, "studio.json")}): give a studio's folder to check or sync`);
    const { grammar: g, problems: gp } = loadGrammar(STUDIO);
    if (!g) fail(gp.join("\n"));
    if (command === "check") {
      const out = { studio: STUDIO, ok: gp.length === 0, problems: gp };
      if (words.length) {
        const dir = path.resolve(words[0]);
        if (!fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) fail(`no such folder: ${dir}`);
        const model = readWork(g, dir, new Turns(dir).proposals());
        const counts = {};
        for (const t of model.things) if (!t.proposed) counts[t.kind] = (counts[t.kind] ?? 0) + 1;
        Object.assign(out, { work: dir, things: counts, links: model.edges.length, workProblems: model.problems, checks: model.checks.map((c) => (c.ask ? { id: c.id, ask: c.ask } : { id: c.id, found: c.hits.length, ...(c.error ? { error: c.error } : {}), hits: c.hits.map((h) => (h.proposed ? `${h.say}（新的，还没收下）` : h.say)) })) });
        out.ok = out.ok && model.problems.length === 0 && !model.checks.some((c) => c.error);
      }
      print(out);
      return void (out.ok || process.exit(1));
    }
    if (gp.length) console.error(`studio: studio.json has problems (studio.mjs check):\n  ${gp.join("\n  ")}`);
    port ??= g.port ?? DEFAULT_PORT;
    const me = path.join(here, "studio.mjs");
    const home = () => homeDir(g.name);
    const shell = new PageServer({ name: g.name, kind: kindOf(g.name), script: me, home, build: ownBuild, embed: true, shell: true, works: openWorks });
    const works = new Works(home());
    const opened = (dir) => works.byDir(dir) ?? fail(`not an opened work: ${dir} (open it first)`);
    const urlOf = (state, w) => (state ? `${state.url}w/${w.id}` : null);
    if (command === "serve") return void (await shell.serve(port, { handle, csp: CSP, maxBody: MAX_BODY }));
    if (command === "stop") return print(await shell.stop());
    if (command === "share") return print(await shell.share(!flags.has("off"), port));
    if (command === "status") return print(await shell.status((url) => works.list().map((w) => ({ id: w.id, dir: w.dir, url: url && `${url}w/${w.id}` }))));
    if (command === "list") {
      const state = await shell.running();
      return print(works.list().map((w) => ({ id: w.id, dir: w.dir, url: urlOf(state, w), comments: new Comments(w.dir).load().threads.filter((t) => !t.resolved).length })));
    }
    if (command === "close") {
      if (!words.length) fail("close needs a work's folder");
      const w = opened(words[0]);
      works.remove(w.id);
      return print({ closed: w.dir });
    }
    if (command === "open" || command === "new") {
      if (command === "new" && !words.length) fail("new needs the folder of the new work");
      if (command === "new") newWork(g, path.resolve(words[0]));
      const w = words.length ? works.add(words[0]) : null;
      const state = await shell.ensure(port);
      const out = { url: state.url, pid: state.pid, reused: state.reused, stop: `node ${JSON.stringify(me)} stop` };
      return print(shell.phone(state, w ? { ...out, url: urlOf(state, w), work: w.dir, id: w.id } : out));
    }
    if (command === "comments") {
      const only = words.length ? opened(words[0]) : null;
      if (!flags.has("wait")) {
        const out = [];
        for (const w of only ? [only] : works.list()) {
          const { model } = readAll(g, w);
          for (const t of new Comments(w.dir).load().threads) if (flags.has("all") || !t.resolved) out.push(describeThread(g, w, t, model));
        }
        return print(out);
      }
      const again = `node ${JSON.stringify(me)} comments${only ? " " + JSON.stringify(only.dir) : ""} --wait`;
      for (;;) {
        try {
          const state = await shell.ensure(port);
          const query = new URLSearchParams(only ? { id: only.id } : {});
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
      const w = works.list().find((x) => new Comments(x.dir).load().threads.some((t) => t.id === words[0]));
      if (!w) fail(`no comment ${words[0]} in the opened works`);
      const done = new Comments(w.dir).status(words[0], words[1]);
      return print({ id: done.thread.id, steps: done.thread.steps.length, added: done.added });
    }
    if (command === "comment-reply" || command === "comment-resolve") {
      if (!words.length) fail(`${command} needs a comment's id`);
      const w = works.list().find((x) => new Comments(x.dir).load().threads.some((t) => t.id === words[0]));
      if (!w) fail(`no comment ${words[0]} in the opened works`);
      const comments = new Comments(w.dir);
      let t;
      if (command === "comment-resolve") t = comments.resolve(words[0], !flags.has("reopen"));
      else {
        if (words.length < 2) fail("comment-reply needs the text (or - for stdin)");
        t = comments.say(words[0], "agent", words[1] === "-" ? fs.readFileSync(0, "utf8") : words[1], { resolve: flags.has("resolve") });
      }
      let ended = null;
      if (command === "comment-reply" && t.turn) {
        try {
          ended = new Turns(w.dir).end(t.turn, thingTest(g));
        } catch {
          ended = null;
        }
      }
      const out = describeThread(g, w, t);
      if (ended) Object.assign(out, { changed: ended.changes.map((c) => c.path), proposed: ended.proposals, note: ended.proposals.length ? "the new things you wrote wait for the person to take them (the page draws them dashed)" : undefined });
      return print(out);
    }
  } catch (e) {
    fail(e.message);
  }
  fail(`unknown command ${command}\n\n${USAGE}`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === path.join(here, "studio.mjs")) {
  main(process.argv.slice(2)).catch((e) => fail(e?.message ?? String(e)));
}
