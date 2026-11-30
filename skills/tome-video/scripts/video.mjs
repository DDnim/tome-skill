#!/usr/bin/env node
// tome-video: a video project (a Remotion project, or any project that can
// list its segments and render a still of a frame) seen segment by segment in
// a page of this machine. Each segment shows its line, its voice and a still
// of its picture; the person drags the picture's movable elements to move
// them, edits a line, and comments on a place in the picture. Moves are
// written to the project's layout file at once; a changed line and every
// comment go to an agent, which changes the project and answers.
// No dependencies: Node 20+.
//
// A project says how to do this in `tome-video.json` at its root (see
// SKILL.md). This process writes in a project only its layout file and the
// stills folder. Its own notes are in `~/.tome-video`.

import { spawn, execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

export const DEFAULT_PORT = 4800;
export const CONFIG = "tome-video.json";
const TEXT_FILE = /\.(tsx?|jsx?|mjs|cjs|json|ya?ml|md|txt|vue|svelte|html|py)$/i;
const PORT_TRIES = 30;
const MAX_BODY = 1024 * 1024;
const MAX_UPLOAD = 30 * 1024 * 1024; // a recorded voice (WAV): POST /api/recording only
const MAX_COMMENT = 8000;
const WRITE_HEADER = "x-tome-video";
const WAIT_MS = 25000;
const WAIT_STEP_MS = 400;
const TAKE_STEP_MS = 400;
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
const isDir = (p) => fs.statSync(p, { throwIfNoEntry: false })?.isDirectory() === true;
const mtime = (p) => fs.statSync(p, { throwIfNoEntry: false })?.mtimeMs ?? 0;
const shortHash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);
const now = () => new Date().toISOString();
const num = (v) => typeof v === "number" && Number.isFinite(v);

function homeDir() {
  return process.env.TOME_VIDEO_HOME || path.join(os.homedir(), ".tome-video");
}

function atomicWrite(file, bytes, mode = 0o644) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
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

/** A path inside a project as the page asks for it: its parts, or null. */
function relParts(rel) {
  if (typeof rel !== "string" || !rel || rel.length > 400 || rel.includes("\0") || rel.includes("\\") || rel.startsWith("/")) return null;
  const parts = rel.split("/");
  if (parts.some((s) => s === "" || s === "." || s === ".." || s.startsWith("."))) return null;
  return parts;
}

function inside(root, rel) {
  const parts = relParts(rel);
  if (!parts || parts[0] === "node_modules") return null;
  let real;
  try {
    real = fs.realpathSync(path.join(root, ...parts));
  } catch {
    return null;
  }
  return real.startsWith(root + path.sep) && isFile(real) ? real : null;
}

// ---- a project ----
//
// tome-video.json: {title, segments, stills, layout, video?, stillsDir?, watch?, code?, fps?, width?, height?, howto?}
//   segments  a command; prints {segments: [{id, group?, groupTitle?, text, start, end, frame?, audio?}]} (frames)
//   stills    a command that stays running: reads one JSON line per batch on stdin,
//             {jobs: [{key, frame, out}], layout}, and writes one JSON line per still,
//             {key, out, boxes: [{id, x, y, w, h, k}]} ({key, error} when it failed), then {done: true}
//   layout    the file of moves, {"<element id>": {dx, dy, s}}, that the project's code reads
//   watch     files whose change means the segments changed (default: none; then every 3 s)
//   code      folders whose change means every still is old (default ["src"])

// A project is a folder with tome-video.json, or one more config file in a folder (tome-video.<name>.json:
// another video made from the same code, e.g. a trial cut). Its key is the folder, or that file.
const OTHER_CONFIG = /^tome-video\.[^/]+\.json$/;
/** {root, file} of a project key. */
/** A stills key back to what want() takes: "180" → 180, "180~S01-02~b" → {frame, segment, version}. */
const itemOf = (key) => {
  const [f, segment, version] = key.split("~");
  return version === undefined ? Number(f) : { frame: Number(f), segment, version };
};

export function spot(key) {
  return isFile(key) ? { root: path.dirname(key), file: key } : { root: key, file: path.join(key, CONFIG) };
}

export function readConfig(key) {
  const { root, file } = spot(key);
  const c = readJson(file);
  if (!c || typeof c !== "object") throw new Fail("NotFound", `no ${path.basename(file)} in ${root} (or it is not JSON)`);
  for (const k of ["segments", "stills", "layout"]) if (typeof c[k] !== "string" || !c[k].trim()) throw new Fail("Invalid", `${path.basename(file)}: "${k}" is missing`);
  return {
    title: typeof c.title === "string" && c.title ? c.title : path.basename(file === path.join(root, CONFIG) ? root : file),
    segments: c.segments,
    stills: c.stills,
    layout: c.layout,
    versions: typeof c.versions === "string" && c.versions.trim() ? c.versions : null,
    video: typeof c.video === "string" ? c.video : null,
    stillsDir: typeof c.stillsDir === "string" ? c.stillsDir : "out/tome-video",
    watch: Array.isArray(c.watch) ? c.watch.filter((s) => typeof s === "string") : [],
    code: Array.isArray(c.code) ? c.code.filter((s) => typeof s === "string") : ["src"],
    fps: num(c.fps) ? c.fps : 30,
    width: num(c.width) ? c.width : 1920,
    height: num(c.height) ? c.height : 1080,
    howto: typeof c.howto === "string" ? c.howto : Array.isArray(c.howto) ? c.howto.join("\n") : "",
  };
}

function runCommand(root, command, input = null, timeout = 60000) {
  return execFileSync("/bin/sh", ["-c", command], { cwd: root, input: input ?? undefined, timeout, maxBuffer: 32 * 1024 * 1024, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
}

function cleanSegments(v) {
  const list = Array.isArray(v?.segments) ? v.segments : Array.isArray(v) ? v : null;
  if (!list) throw new Fail("Invalid", "the segments command did not print {segments: [...]}");
  return list
    .filter((s) => s && typeof s.id === "string" && num(s.start) && num(s.end))
    .map((s) => ({
      id: s.id,
      group: typeof s.group === "string" ? s.group : "",
      groupTitle: typeof s.groupTitle === "string" ? s.groupTitle : "",
      text: typeof s.text === "string" ? s.text : "",
      start: Math.round(s.start),
      end: Math.round(s.end),
      frame: num(s.frame) ? Math.round(s.frame) : Math.round(s.start + Math.min(40, (s.end - s.start) / 2)),
      audio: typeof s.audio === "string" ? s.audio : null,
    }));
}

/** Newest change time of the files in these folders (or files), skipping hidden ones and the layout file. */
function newest(root, rels, skip) {
  let best = 0;
  const walk = (p, depth) => {
    let st;
    try {
      st = fs.statSync(p);
    } catch {
      return;
    }
    if (st.isFile()) {
      if (!skip.has(p)) best = Math.max(best, st.mtimeMs);
      return;
    }
    if (!st.isDirectory() || depth > 8) return;
    for (const n of fs.readdirSync(p)) if (!n.startsWith(".") && n !== "node_modules") walk(path.join(p, n), depth + 1);
  };
  for (const r of rels) walk(path.join(root, r), 0);
  return best;
}

// ---- WAV (16-bit PCM): read, write, cut ----

function readWav(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 12 || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WAVE") throw new Fail("Invalid", "not a WAV file");
  let fmt = null;
  let data = null;
  for (let o = 12; o + 8 <= bytes.length; ) {
    const id = bytes.toString("ascii", o, o + 4);
    const n = bytes.readUInt32LE(o + 4);
    const body = bytes.subarray(o + 8, Math.min(bytes.length, o + 8 + n));
    if (id === "fmt ") fmt = body;
    else if (id === "data") data = body;
    o += 8 + n + (n & 1);
  }
  if (!fmt || !data || fmt.length < 16 || fmt.readUInt16LE(0) !== 1 || fmt.readUInt16LE(14) !== 16) throw new Fail("Invalid", "not a 16-bit PCM WAV");
  const channels = fmt.readUInt16LE(2);
  const rate = fmt.readUInt32LE(4);
  if (!channels || !rate) throw new Fail("Invalid", "not a 16-bit PCM WAV");
  return { rate, channels, align: channels * 2, data };
}

function writeWav({ rate, channels }, data) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0, "ascii");
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVEfmt ", 8, "ascii");
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(channels, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * channels * 2, 28);
  h.writeUInt16LE(channels * 2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36, "ascii");
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

/** The part [start, end) seconds of a WAV (all of it when they are not numbers), with 5 ms fades at the cuts. */
function cutWav(bytes, start, end) {
  const w = readWav(bytes);
  const frames = Math.floor(w.data.length / w.align);
  const a = num(start) ? Math.max(0, Math.min(frames, Math.round(start * w.rate))) : 0;
  const b = num(end) ? Math.max(a, Math.min(frames, Math.round(end * w.rate))) : frames;
  if ((b - a) / w.rate < 0.1) throw new Fail("Invalid", "the part kept is shorter than 0.1 s");
  const out = Buffer.from(w.data.subarray(a * w.align, b * w.align));
  const fade = a > 0 || b < frames ? Math.min(Math.round(w.rate * 0.005), (b - a) >> 1) : 0;
  for (let i = 0; i < fade; i++)
    for (let c = 0; c < w.channels; c++) {
      const k = i / fade;
      if (a > 0) out.writeInt16LE(Math.round(out.readInt16LE((i * w.channels + c) * 2) * k), (i * w.channels + c) * 2);
      if (b < frames) out.writeInt16LE(Math.round(out.readInt16LE(((b - a - 1 - i) * w.channels + c) * 2) * k), ((b - a - 1 - i) * w.channels + c) * 2);
    }
  return { bytes: writeWav(w, out), seconds: Math.round(((b - a) / w.rate) * 1000) / 1000, trim: [Math.round((a / w.rate) * 1000) / 1000, Math.round((b / w.rate) * 1000) / 1000], full: Math.round((frames / w.rate) * 1000) / 1000, rate: w.rate };
}

/** The stills of one project: {frames: {"<frame>": {file, boxes, at, code, moves, error?}}} in <stillsDir>/index.json. */
class Project {
  constructor(key) {
    this.key = key;
    this.root = spot(key).root;
    this.id = shortHash(key);
    this.config = readConfig(key);
    this.segs = null;
    this.segsAt = 0;
    this.segsStamp = null;
    this.segsError = null;
    this.queue = new Map(); // frame → true
    this.busy = new Set();
    this.worker = null;
    this.workerLog = [];
    this.workerError = null;
  }

  get stillsDir() {
    return path.join(this.root, this.config.stillsDir);
  }

  get layoutFile() {
    return path.join(this.root, this.config.layout);
  }

  get versionsFile() {
    return this.config.versions ? path.join(this.root, this.config.versions) : null;
  }

  // ---- voices the person recorded on the page: <stillsDir>/recordings/<segment>/<take>.wav (+ <take>.json) ----

  get recordingsDir() {
    return path.join(this.stillsDir, "recordings");
  }

  /** A take as it was recorded, before any cut (served to the page, so not in a dot folder). */
  fullFile(segment, take) {
    return path.join(this.stillsDir, "recordings-full", segment, `${take}.wav`);
  }

  takeDir(segment) {
    if (typeof segment !== "string" || !/^[\w.-]{1,100}$/.test(segment)) throw new Fail("Invalid", "segment");
    return path.join(this.recordingsDir, segment);
  }

  /** {"<segment>": [{id, file, at, seconds, sent}]}, newest first. */
  recordings() {
    const out = {};
    let segs = [];
    try {
      segs = fs.readdirSync(this.recordingsDir).filter((n) => !n.startsWith("."));
    } catch {
      return out;
    }
    for (const seg of segs) {
      let names = [];
      try {
        names = fs.readdirSync(path.join(this.recordingsDir, seg)).filter((n) => n.endsWith(".wav"));
      } catch {
        continue;
      }
      const list = names.map((n) => {
        const id = n.slice(0, -4);
        const meta = readJson(path.join(this.recordingsDir, seg, `${id}.json`)) ?? {};
        const full = this.fullFile(seg, id);
        return {
          id, file: path.relative(this.root, path.join(this.recordingsDir, seg, n)), at: meta.at ?? null, seconds: num(meta.seconds) ? meta.seconds : null, sent: meta.sent ?? null,
          trim: Array.isArray(meta.trim) && meta.trim.length === 2 && meta.trim.every(num) ? meta.trim : null,
          full: isFile(full) ? { file: path.relative(this.root, full), v: Math.floor(mtime(full)).toString(36) } : null,
          v: Math.floor(mtime(path.join(this.recordingsDir, seg, n))).toString(36),
        };
      });
      if (list.length) out[seg] = list.sort((a, b) => (a.id < b.id ? 1 : -1));
    }
    return out;
  }

  /** A recorded WAV for `segment` (16-bit PCM, as recorded): kept whole, and its part [start, end) is the next take. */
  addRecording(segment, bytes, start, end) {
    const dir = this.takeDir(segment);
    const cut = cutWav(bytes, start, end);
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const id = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    fs.mkdirSync(dir, { recursive: true });
    let take = id;
    for (let i = 2; fs.existsSync(path.join(dir, `${take}.wav`)); i++) take = `${id}-${i}`;
    fs.mkdirSync(path.dirname(this.fullFile(segment, take)), { recursive: true });
    atomicWrite(this.fullFile(segment, take), bytes);
    atomicWrite(path.join(dir, `${take}.wav`), cut.bytes);
    atomicWrite(path.join(dir, `${take}.json`), Buffer.from(JSON.stringify({ at: now(), seconds: cut.seconds, rate: cut.rate, trim: cut.trim, full: cut.full }, null, 1) + "\n"));
    return this.recordings()[segment].find((t) => t.id === take);
  }

  /** Cuts a take again from what was recorded: [start, end) seconds of it. A take already sent can be sent again. */
  trimRecording(segment, take, start, end) {
    const file = this.takeFile(segment, take);
    const full = this.fullFile(segment, take);
    if (!isFile(full)) {
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.copyFileSync(file, full);
    }
    const cut = cutWav(fs.readFileSync(full), start, end);
    atomicWrite(file, cut.bytes);
    const meta = file.slice(0, -4) + ".json";
    const { sent, ...old } = readJson(meta) ?? {};
    atomicWrite(meta, Buffer.from(JSON.stringify({ ...old, seconds: cut.seconds, trim: cut.trim, full: cut.full }, null, 1) + "\n"));
  }

  takeFile(segment, take) {
    if (typeof take !== "string" || !/^[\w-]{1,60}$/.test(take)) throw new Fail("Invalid", "take");
    const file = path.join(this.takeDir(segment), `${take}.wav`);
    if (!isFile(file)) throw new Fail("NotFound", `no take ${take}`);
    return file;
  }

  /** A take put aside (into recordings/.deleted/), not erased. */
  dropRecording(segment, take) {
    const file = this.takeFile(segment, take);
    const away = path.join(this.recordingsDir, ".deleted", segment);
    fs.mkdirSync(away, { recursive: true });
    fs.renameSync(file, path.join(away, path.basename(file)));
    const meta = file.slice(0, -4) + ".json";
    if (isFile(meta)) fs.renameSync(meta, path.join(away, path.basename(meta)));
    const full = this.fullFile(segment, take);
    if (isFile(full)) fs.renameSync(full, path.join(away, `${take}.full.wav`));
  }

  markRecording(segment, take, thread) {
    const meta = this.takeFile(segment, take).slice(0, -4) + ".json";
    atomicWrite(meta, Buffer.from(JSON.stringify({ ...(readJson(meta) ?? {}), sent: thread }, null, 1) + "\n"));
  }

  /** The versions of segments: {"<segment>": {chosen, list: [{id, label, note?, line?, audio?}]}}. */
  versions() {
    const v = this.versionsFile ? readJson(this.versionsFile) : null;
    const out = {};
    if (!v || typeof v !== "object" || Array.isArray(v)) return out;
    for (const [seg, e] of Object.entries(v)) {
      const list = Array.isArray(e?.list) ? e.list.filter((x) => x && typeof x.id === "string" && x.id).map((x) => ({ id: x.id, label: typeof x.label === "string" ? x.label : x.id, ...(typeof x.note === "string" ? { note: x.note } : {}), ...(typeof x.line === "string" ? { line: x.line } : {}), ...(typeof x.audio === "string" ? { audio: x.audio } : {}) })) : [];
      if (!list.length) continue;
      out[seg] = { chosen: list.some((x) => x.id === e.chosen) ? e.chosen : list[0].id, list };
    }
    return out;
  }

  /** {segment: chosen version}: what the code draws. */
  chosen() {
    return Object.fromEntries(Object.entries(this.versions()).map(([k, v]) => [k, v.chosen]));
  }

  choose(segment, id) {
    if (!this.versionsFile) throw new Fail("Invalid", "this project has no versions file (\"versions\" in its config)");
    const raw = readJson(this.versionsFile) ?? {};
    const e = raw[segment];
    if (!e || !Array.isArray(e.list) || !e.list.some((x) => x?.id === id)) throw new Fail("NotFound", `no version ${id} of ${segment}`);
    e.chosen = id;
    atomicWrite(this.versionsFile, Buffer.from(JSON.stringify(raw, null, 1) + "\n"));
    return this.versions();
  }

  /** The segment a frame is in. */
  segmentAt(frame) {
    const segs = this.segments();
    return segs.filter((s) => s.start <= frame).pop() ?? segs[0] ?? null;
  }

  reload() {
    this.config = readConfig(this.key);
  }

  segments(force = false) {
    const stamp = this.config.watch.length ? this.config.watch.map((w) => mtime(path.join(this.root, w))).join(",") : null;
    const fresh = this.segs && !force && (stamp !== null ? stamp === this.segsStamp : Date.now() - this.segsAt < 3000);
    if (fresh) return this.segs;
    try {
      this.segs = cleanSegments(JSON.parse(runCommand(this.root, this.config.segments)));
      this.segsError = null;
    } catch (e) {
      this.segsError = String(e.stderr || e.message || e).slice(0, 2000);
      this.segs ??= [];
    }
    this.segsAt = Date.now();
    this.segsStamp = stamp;
    return this.segs;
  }

  layout() {
    const v = readJson(this.layoutFile);
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  }

  setMove(id, move) {
    if (typeof id !== "string" || !id || id.length > 200) throw new Fail("Invalid", "element id");
    const all = this.layout();
    if (move === null) delete all[id];
    else {
      const m = {};
      for (const k of ["dx", "dy"]) if (num(move[k]) && Math.round(move[k]) !== 0) m[k] = Math.round(move[k]);
      if (num(move.s) && move.s > 0.05 && move.s < 20 && Math.abs(move.s - 1) > 0.001) m.s = Math.round(move.s * 1000) / 1000;
      if (Object.keys(m).length) all[id] = m;
      else delete all[id];
    }
    const sorted = Object.fromEntries(Object.keys(all).sort().map((k) => [k, all[k]]));
    atomicWrite(this.layoutFile, Buffer.from(JSON.stringify(sorted, null, 1) + "\n"));
    return sorted;
  }

  index() {
    const v = readJson(path.join(this.stillsDir, "index.json"));
    return v && typeof v.frames === "object" ? v : { frames: {} };
  }

  codeStamp() {
    return newest(this.root, this.config.code, new Set([this.layoutFile, this.versionsFile].filter(Boolean)));
  }

  /** Each still's state: fresh, or old (the code or a move it shows changed since). */
  stills() {
    const idx = this.index();
    const code = this.codeStamp();
    const layout = this.layout();
    const chosen = this.chosen();
    const out = {};
    for (const [frame, s] of Object.entries(idx.frames)) {
      const moved = (s.boxes ?? []).some((b) => JSON.stringify(layout[b.id] ?? {}) !== JSON.stringify(s.moves?.[b.id] ?? {}));
      // A still of the chosen version (key = frame) is old when another version was chosen since.
      const swapped = !frame.includes("~") && s.seg !== undefined && (chosen[s.seg] ?? null) !== (s.ver ?? null);
      out[frame] = { file: s.file, boxes: s.boxes ?? [], texts: s.texts ?? [], at: s.at, error: s.error ?? null, old: !s.error && (s.code < code || moved || swapped), v: Math.floor(mtime(path.join(this.stillsDir, s.file ?? "")) || 0).toString(36) };
    }
    return out;
  }

  /** Draw these: frame numbers (as the chosen versions are), or {frame, segment, version} (that version of it). */
  want(items) {
    for (const it of items) {
      if (num(it) && it >= 0) this.queue.set(String(Math.round(it)), { frame: Math.round(it) });
      else if (it && num(it.frame) && it.frame >= 0 && typeof it.segment === "string" && typeof it.version === "string") {
        const f = Math.round(it.frame);
        this.queue.set(`${f}~${it.segment}~${it.version}`, { frame: f, segment: it.segment, version: it.version });
      }
    }
    this.pump();
  }

  startWorker() {
    const child = spawn("/bin/sh", ["-c", this.config.stills], { cwd: this.root, stdio: ["pipe", "pipe", "pipe"] });
    const w = { child, lines: readline.createInterface({ input: child.stdout }), waiting: null, alive: true };
    w.lines.on("line", (line) => {
      let v;
      try {
        v = JSON.parse(line);
      } catch {
        this.log(line);
        return;
      }
      w.waiting?.(v);
    });
    child.stderr.on("data", (d) => this.log(String(d)));
    child.on("exit", (code) => {
      w.alive = false;
      this.log(`stills command ended (${code})`);
      w.waiting?.({ done: true, error: `the stills command ended (${code})` });
      if (this.worker === w) this.worker = null;
    });
    child.stdin.on("error", () => {});
    this.worker = w;
    return w;
  }

  log(s) {
    for (const l of String(s).split("\n")) if (l.trim()) this.workerLog.push(l.slice(0, 400));
    if (this.workerLog.length > 200) this.workerLog.splice(0, this.workerLog.length - 200);
  }

  async pump() {
    if (this.pumping || this.queue.size === 0) return;
    this.pumping = true;
    try {
      while (this.queue.size) {
        const items = [...this.queue.entries()].slice(0, 24);
        const frames = items.map(([k]) => k);
        for (const k of frames) {
          this.queue.delete(k);
          this.busy.add(k);
        }
        const code = this.codeStamp();
        const layout = this.layout();
        const chosen = this.chosen();
        fs.mkdirSync(this.stillsDir, { recursive: true });
        const jobs = items.map(([key, it]) =>
          it.version
            ? { key, frame: it.frame, out: path.join(this.stillsDir, `v${it.frame}-${shortHash(`${it.segment}~${it.version}`)}.png`), versions: { [it.segment]: it.version }, seg: it.segment, ver: it.version }
            : { key, frame: it.frame, out: path.join(this.stillsDir, `f${it.frame}.png`), seg: this.segmentAt(it.frame)?.id, ver: null },
        );
        for (const j of jobs) if (!j.versions) j.ver = j.seg ? chosen[j.seg] ?? null : null;
        const w = this.worker?.alive ? this.worker : this.startWorker();
        const results = await new Promise((resolve) => {
          const got = [];
          const timer = setTimeout(() => resolve([...got, { done: true, error: "the stills command took over 5 minutes" }]), 300000);
          w.waiting = (v) => {
            got.push(v);
            if (v.done) {
              clearTimeout(timer);
              w.waiting = null;
              resolve(got);
            }
          };
          w.child.stdin.write(JSON.stringify({ jobs: jobs.map(({ key, frame, out, versions }) => ({ key, frame, out, ...(versions ? { versions } : {}) })), layout, versions: chosen }) + "\n");
        });
        const idx = this.index();
        const done = new Set();
        for (const r of results) {
          if (r.done) {
            this.workerError = r.error ?? null;
            continue;
          }
          if (typeof r.key !== "string") continue;
          done.add(r.key);
          const job = jobs.find((j) => j.key === r.key);
          const boxes = Array.isArray(r.boxes)
            ? r.boxes.filter((b) => b && typeof b.id === "string" && [b.x, b.y, b.w, b.h].every(num)).map((b) => ({ id: b.id, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h), k: num(b.k) && b.k > 0 ? b.k : 1 }))
            : [];
          const texts = Array.isArray(r.texts)
            ? r.texts.filter((t) => t && typeof t.text === "string" && t.text.trim() && [t.x, t.y, t.w, t.h].every(num)).slice(0, 300).map((t) => ({ text: t.text.slice(0, 500), x: Math.round(t.x), y: Math.round(t.y), w: Math.round(t.w), h: Math.round(t.h), ...(t.line === true ? { line: true } : {}) }))
            : [];
          const moves = Object.fromEntries(boxes.map((b) => [b.id, layout[b.id] ?? {}]));
          idx.frames[r.key] = r.error ? { file: idx.frames[r.key]?.file ?? null, boxes: idx.frames[r.key]?.boxes ?? [], at: now(), code, moves, error: String(r.error).slice(0, 1000) } : { file: path.basename(r.out ?? `f${r.key}.png`), boxes, texts, at: now(), code, moves, seg: job?.seg ?? null, ver: job?.ver ?? null };
        }
        for (const j of jobs) if (!done.has(j.key)) idx.frames[j.key] = { ...(idx.frames[j.key] ?? {}), at: now(), code, error: this.workerError ?? "no still came back" };
        atomicWrite(path.join(this.stillsDir, "index.json"), Buffer.from(JSON.stringify(idx)));
        for (const f of frames) this.busy.delete(f);
      }
    } finally {
      this.pumping = false;
    }
  }

  stop() {
    try {
      this.worker?.child.kill("SIGTERM");
    } catch {
      // gone
    }
  }

  /** Where the code has this exact text: [{file, line, n}] (n = times in that file), in the code and watched files. */
  findText(text) {
    const out = [];
    const seen = new Set();
    const look = (p, depth) => {
      let st;
      try {
        st = fs.statSync(p);
      } catch {
        return;
      }
      if (st.isDirectory()) {
        if (depth > 8) return;
        for (const n of fs.readdirSync(p)) if (!n.startsWith(".") && n !== "node_modules") look(path.join(p, n), depth + 1);
        return;
      }
      if (seen.has(p) || p === this.layoutFile || !TEXT_FILE.test(p) || st.size > 2_000_000) return;
      seen.add(p);
      const body = fs.readFileSync(p, "utf8");
      const n = body.split(text).length - 1;
      if (n) out.push({ file: path.relative(this.root, p), line: body.slice(0, body.indexOf(text)).split("\n").length, n });
    };
    for (const r of [...this.config.code, ...this.config.watch]) look(path.join(this.root, r), 0);
    return out;
  }

  /** Changes a text in the picture: in the code itself when it is written there once, else null (the agent does it). */
  setText(from, to) {
    const places = this.findText(from);
    if (places.length !== 1 || places[0].n !== 1) return { places };
    const file = path.join(this.root, places[0].file);
    atomicWrite(file, Buffer.from(fs.readFileSync(file, "utf8").replace(from, () => to)));
    return { places, changed: places[0] };
  }

  /** The made video: {file, v, old}; old = a line, a voice, a move or the code changed after it was made. */
  video(segments) {
    const c = this.config;
    const file = c.video && path.join(this.root, c.video);
    if (!file || !isFile(file)) return null;
    const at = mtime(file);
    const changed = Math.max(this.codeStamp(), mtime(this.layoutFile), ...c.watch.map((w) => mtime(path.join(this.root, w))), ...segments.filter((s) => s.audio).map((s) => mtime(path.join(this.root, s.audio))));
    return { file: c.video, v: Math.floor(at).toString(36), old: changed > at };
  }

  /** What the page shows. `rev` changes when any of it does. */
  read() {
    const segments = this.segments();
    const stills = this.stills();
    const layout = this.layout();
    const audio = {};
    for (const s of segments) if (s.audio) audio[s.id] = Math.floor(mtime(path.join(this.root, s.audio))).toString(36);
    for (const [seg, e] of Object.entries(this.versions())) for (const x of e.list) if (x.audio) audio[`${seg}~${x.id}`] = Math.floor(mtime(path.join(this.root, x.audio))).toString(36);
    const recordings = this.recordings();
    const c = this.config;
    const body = {
      id: this.id,
      root: this.root,
      title: c.title,
      fps: c.fps,
      width: c.width,
      height: c.height,
      stillsRel: c.stillsDir,
      video: this.video(segments),
      segments,
      segmentsError: this.segsError,
      stills,
      layout,
      audio,
      versionsOn: Boolean(this.versionsFile),
      versions: this.versions(),
      recordings,
      busy: [...this.busy, ...this.queue.keys()],
      stillsError: this.workerError,
    };
    return { ...body, rev: shortHash(JSON.stringify(body)) };
  }
}

/** The opened projects, kept in <home>/projects.json. */
class Projects {
  constructor() {
    this.file = path.join(homeDir(), "projects.json");
    this.live = new Map();
  }
  roots() {
    const v = readJson(this.file);
    return Array.isArray(v) ? v.filter((r) => typeof r === "string") : [];
  }
  /** The project key of a path: its folder, or a tome-video.<name>.json in it. */
  static rootOf(p) {
    let root = path.resolve(p);
    if (isFile(root) && OTHER_CONFIG.test(path.basename(root))) return fs.realpathSync(root);
    if (isFile(root) && path.basename(root) === CONFIG) root = path.dirname(root);
    if (!isDir(root)) throw new Fail("NotFound", `no folder ${root}`);
    return fs.realpathSync(root);
  }
  add(p) {
    const root = Projects.rootOf(p);
    readConfig(root);
    const roots = this.roots().filter((r) => r !== root);
    roots.push(root);
    atomicWrite(this.file, Buffer.from(JSON.stringify(roots, null, 1)), 0o600);
    return root;
  }
  remove(root) {
    atomicWrite(this.file, Buffer.from(JSON.stringify(this.roots().filter((r) => r !== root), null, 1)), 0o600);
    this.live.get(shortHash(root))?.stop();
    this.live.delete(shortHash(root));
  }
  list() {
    return this.roots().map((root) => {
      let title = path.basename(root);
      try {
        title = readConfig(root).title;
      } catch {
        // gone or broken
      }
      return { id: shortHash(root), root, title };
    });
  }
  get(id) {
    const root = this.roots().find((r) => shortHash(r) === id);
    if (!root) throw new Fail("NotFound", `no project ${id}`);
    let p = this.live.get(id);
    if (!p) {
      p = new Project(root);
      this.live.set(id, p);
    } else p.reload();
    return p;
  }
}

// ---- comments ----
//
// A thread: {id, n, at, anchor, messages, sent, taken, batch, resolved}. `sent`:
// when the person handed it to an agent; `taken`: when an agent got it;
// `batch`: the threads the person sent together (Send all) share one, null for
// one sent alone. anchor: {segment, frame, kind: "picture" | "line" | "segment", rect?, element?, line?}.
//   picture  a place in the still of `frame`: rect [x, y, w, h] in video px, element (a movable one clicked) or null
//   line     the segment's line changed: line {from, to}
//   segment  the segment as a whole
//   recording  the person recorded this segment's voice and wants it used: recording {file, seconds}

function commentText(v) {
  const text = typeof v === "string" ? v.trim() : "";
  if (!text) throw new Fail("Invalid", "the comment has no text");
  if (text.length > MAX_COMMENT) throw new Fail("Invalid", "the comment is too long");
  return text;
}

function cleanAnchor(a) {
  if (a === null || a === undefined) return null;
  if (typeof a !== "object" || typeof a.segment !== "string" || !a.segment) throw new Fail("Invalid", "anchor.segment");
  const kind = ["picture", "line", "text", "version", "segment", "recording"].includes(a.kind) ? a.kind : "segment";
  const out = { segment: a.segment.slice(0, 200), frame: num(a.frame) ? Math.round(a.frame) : null, kind };
  // Which version of the segment the person was looking at (null: the chosen one).
  if (typeof a.version === "string" && a.version) out.version = a.version.slice(0, 100);
  if (kind === "picture") {
    out.rect = Array.isArray(a.rect) && a.rect.length === 4 && a.rect.every(num) ? a.rect.map((n) => Math.round(n)) : null;
    const e = a.element;
    out.element = e && typeof e.id === "string" ? { id: e.id.slice(0, 200), box: Array.isArray(e.box) && e.box.every(num) ? e.box.slice(0, 4).map(Math.round) : null } : null;
  }
  if (kind === "line") {
    const s = (v) => (typeof v === "string" ? v.slice(0, 2000) : "");
    out.line = { from: s(a.line?.from), to: s(a.line?.to) };
    if (!out.line.to.trim()) throw new Fail("Invalid", "the new line is empty");
  }
  if (kind === "recording") {
    const r = a.recording ?? {};
    if (typeof r.file !== "string" || !r.file || r.file.length > 500) throw new Fail("Invalid", "recording.file");
    out.recording = { file: r.file, seconds: num(r.seconds) ? r.seconds : null };
  }
  if (kind === "text") {
    // A text drawn in the picture: what it says, what it should say, where it is, and where the code has it.
    const s = (v) => (typeof v === "string" ? v.slice(0, 2000) : "");
    out.text = { from: s(a.text?.from), to: s(a.text?.to), places: Array.isArray(a.text?.places) ? a.text.places.filter((x) => typeof x === "string").slice(0, 20) : [] };
    out.rect = Array.isArray(a.rect) && a.rect.length === 4 && a.rect.every(num) ? a.rect.map((n) => Math.round(n)) : null;
  }
  return out;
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

class Comments {
  constructor() {
    this.root = path.join(homeDir(), "comments");
  }
  load(root) {
    const v = readJson(path.join(this.root, shortHash(root), "comments.json"));
    if (v && Array.isArray(v.threads)) return { root, next: Number(v.next) || v.threads.length + 1, threads: v.threads };
    return { root, next: 1, threads: [] };
  }
  store(data) {
    atomicWrite(path.join(this.root, shortHash(data.root), "comments.json"), Buffer.from(JSON.stringify(data, null, 2)), 0o600);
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
  add(root, { anchor, text, send }) {
    const where = cleanAnchor(anchor);
    const empty = !(typeof text === "string" && text.trim());
    const body = where?.kind === "version" && empty ? "再做一个版本" : where?.kind === "line" && empty ? "改这句台词，重新生成语音" : where?.kind === "text" && empty ? `把画面上的「${where.text.from}」改成「${where.text.to}」` : where?.kind === "recording" && empty ? `用我录的这条（${where.recording.file}）替换这段的配音` : commentText(text);
    const data = this.load(root);
    const at = now();
    const thread = { id: crypto.randomBytes(5).toString("hex"), n: data.next, at, anchor: where, messages: [{ from: "user", text: body, at }], sent: send ? at : null, taken: null, batch: null, resolved: false };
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
  /** Sends every pending thread of the project together, as one batch: {data, threads (in the order written), batch}. */
  sendAll(root) {
    const data = this.load(root);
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
  /** Every thread sent and not yet taken (of that project; null: of any), marked taken: [{data, thread}], in the order they were sent. */
  take(root) {
    const out = [];
    const at = now();
    for (const data of root === null ? this.all() : [this.load(root)]) {
      const mine = data.threads.filter((t) => !t.resolved && threadState(t) === "queued");
      if (!mine.length) continue;
      for (const thread of mine) {
        thread.taken = at;
        out.push({ data, thread });
      }
      this.store(data);
    }
    return out.sort((a, b) => byQueue(a.thread, b.thread));
  }
}

/** A thread as an agent reads it: the place, the segment it is on, and how this project is changed. */
function describeThread(root, thread) {
  const a = thread.anchor;
  let config = null;
  let seg = null;
  let still = null;
  let layoutFile = null;
  let versionsFile = null;
  let segVersions = null;
  try {
    config = readConfig(root);
    const p = new Project(root);
    layoutFile = p.layoutFile;
    versionsFile = p.versionsFile;
    if (a) segVersions = p.versions()[a.segment] ?? null;
    seg = a ? p.segments(true).find((s) => s.id === a.segment) ?? null : null;
    const f = a?.frame ?? seg?.frame;
    const s = f !== undefined && f !== null ? p.index().frames[String(f)] : null;
    if (s?.file) still = path.join(p.stillsDir, s.file);
  } catch {
    // the project is gone or broken: say what is known
  }
  return {
    id: thread.id,
    n: thread.n,
    project: root,
    kind: a?.kind ?? "project",
    segment: seg ?? (a ? { id: a.segment } : null),
    frame: a?.frame ?? null,
    rect: a?.rect ?? null,
    element: a?.element ?? null,
    line: a?.line ?? null,
    text: a?.text ?? null,
    recording: a?.recording ? { ...a.recording, path: path.join(spot(root).root, a.recording.file) } : null,
    still,
    layout: layoutFile,
    version: a?.version ?? null,
    versions: versionsFile ? { file: versionsFile, ...(segVersions ?? { chosen: null, list: [] }) } : null,
    howto: config?.howto ?? "",
    messages: thread.messages,
    state: threadState(thread),
    sent: Boolean(thread.sent),
    batch: thread.batch ?? null,
    resolved: thread.resolved,
  };
}

// ---- the server ----

const TYPES = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json",
  txt: "text/plain; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
};
const PAGE_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

function pageFile(urlPath) {
  const rel = urlPath.replace(/^\/+/, "");
  if (rel === "" || rel === "v" || rel.startsWith("v/")) return path.join(PAGE, "index.html");
  const parts = relParts(rel);
  return parts ? path.join(PAGE, ...parts) : null;
}

/** Serves a file in ranges (audio and video seek with them). */
function fileReply(file, range) {
  const size = fs.statSync(file).size;
  const type = TYPES[path.extname(file).slice(1).toLowerCase()] ?? "application/octet-stream";
  const m = typeof range === "string" ? range.match(/^bytes=(\d*)-(\d*)$/) : null;
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : size - Number(m[2]);
    let end = m[1] && m[2] ? Number(m[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(size - 1, end);
    if (start > end) return { status: 416, type: TYPES.txt, body: Buffer.from(""), headers: { "Content-Range": `bytes */${size}` } };
    const body = Buffer.alloc(end - start + 1);
    const fd = fs.openSync(file, "r");
    fs.readSync(fd, body, 0, body.length, start);
    fs.closeSync(fd);
    return { status: 206, type, body, headers: { "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes" } };
  }
  return { status: 200, type, body: fs.readFileSync(file), headers: { "Accept-Ranges": "bytes" } };
}

export async function handle(ctx, req) {
  const json = (status, value) => ({ status, type: TYPES.json, body: Buffer.from(JSON.stringify(value)) });
  const text = (status, s) => ({ status, type: TYPES.txt, body: Buffer.from(s) });
  const bad = (detail) => json(400, { code: "Invalid", detail });
  const h = (name) => req.headers[name];
  if (!/^(127\.0\.0\.1|localhost):\d{1,5}$/.test(h("host") ?? "")) return text(403, "Host not allowed");
  if (h("origin") !== undefined && h("origin") !== `http://${h("host")}`) return text(403, "Origin not allowed");
  const site = h("sec-fetch-site");
  if (req.path.startsWith("/api/") && site !== undefined && site !== "same-origin" && site !== "none") return text(403, "not from the page");
  if (req.method !== "GET" && req.method !== "HEAD" && h(WRITE_HEADER) === undefined) return text(403, "not from the page");

  const projects = (ctx.projects ??= new Projects());
  const comments = (ctx.comments ??= new Comments());
  const waiters = (ctx.waiters ??= new Map());
  const listening = (root) => [...waiters.values()].some((w) => w.until > Date.now() && (w.root === null || w.root === root));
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
    return req.query.get("ms") !== null && Number.isFinite(n) ? Math.min(WAIT_MS, Math.max(0, n)) : WAIT_MS;
  };
  try {
    const route = `${req.method} ${req.path}`;
    if (route === "GET /api/ping") return json(200, { ok: true, pid: process.pid, build: ctx.build, home: homeDir() });
    if (route === "GET /api/projects") return json(200, { projects: projects.list().map((p) => ({ ...p, open: comments.load(p.root).threads.filter((t) => !t.resolved).length })) });
    if (route === "GET /api/project") {
      // Answers when the project is no longer at `rev`, or after a while.
      const id = req.query.get("id");
      if (id === null) return bad("id");
      const seen = req.query.get("rev");
      const until = Date.now() + (seen ? ms() : 0);
      for (;;) {
        const p = projects.get(id);
        const v = p.read();
        if (v.rev !== seen || Date.now() >= until || req.gone?.()) return json(200, v.rev === seen ? { rev: seen } : v);
        await new Promise((r) => setTimeout(r, WAIT_STEP_MS));
      }
    }
    if (route === "POST /api/stills") {
      // {frames: [n…]}: render these frames (again).
      const p = projects.get(req.query.get("id") ?? "");
      const b = body();
      if (!b || !Array.isArray(b.frames)) return bad("frames");
      p.want(b.frames.slice(0, 500));
      if (Array.isArray(b.versions)) p.want(b.versions.slice(0, 200));
      return json(200, { queued: b.frames.length });
    }
    if (route === "POST /api/move") {
      // {element, dx, dy, s} or {element, reset: true}: written to the layout file; the stills that show it are drawn again.
      const p = projects.get(req.query.get("id") ?? "");
      const b = body();
      if (!b || typeof b.element !== "string") return bad("element");
      const layout = p.setMove(b.element, b.reset ? null : b);
      const frames = Object.entries(p.index().frames).filter(([, s]) => (s.boxes ?? []).some((x) => x.id === b.element)).map(([k]) => itemOf(k));
      const first = num(b.frame) ? [b.frame] : [];
      p.want([...first, ...frames.filter((f) => f !== b.frame)]);
      return json(200, { layout });
    }
    if (route === "POST /api/version") {
      // {segment, chosen, frame}: that version is the one the video uses; its stills are drawn again. A version
      // whose line is not the segment's line goes to the agent as a line change (its voice must be made again).
      const p = projects.get(req.query.get("id") ?? "");
      const b = body();
      if (!b || typeof b.segment !== "string" || typeof b.chosen !== "string") return bad("segment, chosen");
      const versions = p.choose(b.segment, b.chosen);
      const seg = p.segments().find((s) => s.id === b.segment);
      // The code may draw other segments by this choice too (a thing that carries over): those are drawn again after it.
      if (seg) p.want([...(num(b.frame) ? [b.frame] : []), seg.frame, ...p.segments().filter((x) => x.id !== seg.id).map((x) => x.frame)]);
      const v = versions[b.segment].list.find((x) => x.id === b.chosen);
      let thread = null;
      if (seg && v.line && v.line.trim() && v.line !== seg.text)
        thread = comments.add(p.key, { anchor: { segment: seg.id, frame: seg.frame, kind: "line", version: v.id, line: { from: seg.text, to: v.line } }, text: `选了版本 ${v.id}「${v.label}」：台词换成这一版的，重新生成语音${v.audio ? `（试听的声音在 ${v.audio}）` : ""}`, send: true });
      return json(200, { versions, sent: thread?.id ?? null });
    }
    if (route === "POST /api/recording") {
      // The body is the WAV itself; ?segment= says whose voice it is. Kept as a take; nothing else changes.
      // ?start= &end= (seconds): the part that is the take; the whole recording is kept too, to cut again later.
      const p = projects.get(req.query.get("id") ?? "");
      const sec = (k) => (req.query.get(k) === null ? null : Number(req.query.get(k)));
      return json(200, { take: p.addRecording(req.query.get("segment"), req.body, sec("start"), sec("end")) });
    }
    if (route === "POST /api/recording/trim") {
      // {segment, take, start, end}: the take is cut again from what was recorded.
      const p = projects.get(req.query.get("id") ?? "");
      const b = body();
      if (!b || typeof b.segment !== "string" || typeof b.take !== "string" || !num(b.start) || !num(b.end)) return bad("segment, take, start, end");
      p.trimRecording(b.segment, b.take, b.start, b.end);
      return json(200, { recordings: p.recordings() });
    }
    if (route === "POST /api/recording/use" || route === "POST /api/recording/drop") {
      // {segment, take, frame}: use → a thread to the agent to make this take the segment's voice; drop → put it aside.
      const p = projects.get(req.query.get("id") ?? "");
      const b = body();
      if (!b || typeof b.segment !== "string" || typeof b.take !== "string") return bad("segment, take");
      const file = p.takeFile(b.segment, b.take);
      if (route.endsWith("/drop")) {
        p.dropRecording(b.segment, b.take);
        return json(200, { recordings: p.recordings() });
      }
      const t = p.recordings()[b.segment].find((x) => x.id === b.take);
      const thread = comments.add(p.key, { anchor: { segment: b.segment, frame: b.frame, kind: "recording", recording: { file: path.relative(p.root, file), seconds: t?.seconds ?? null } }, text: typeof b.text === "string" ? b.text : "", send: true });
      p.markRecording(b.segment, b.take, thread.id);
      return json(200, { sent: thread.id, recordings: p.recordings() });
    }
    if (route === "POST /api/text") {
      // {segment, frame, from, to, rect}: a text in the picture. Written once in the code: changed there and
      // the stills showing it drawn again; else a comment to the agent, with where the code has it.
      const p = projects.get(req.query.get("id") ?? "");
      const b = body();
      if (!b || typeof b.from !== "string" || !b.from.trim() || typeof b.to !== "string" || !b.to.trim() || typeof b.segment !== "string") return bad("segment, from, to");
      if (b.from === b.to) return json(200, { same: true });
      const r = p.setText(b.from, b.to);
      if (r.changed) {
        const frames = Object.entries(p.index().frames).filter(([, s]) => (s.texts ?? []).some((t) => t.text.includes(b.from))).map(([k]) => itemOf(k));
        p.want([...(num(b.frame) ? [b.frame] : []), ...frames.filter((f) => f !== b.frame)]);
        return json(200, { changed: r.changed });
      }
      const places = r.places.map((x) => `${x.file}:${x.line}${x.n > 1 ? ` (×${x.n})` : ""}`);
      const thread = comments.add(p.key, { anchor: { segment: b.segment, frame: b.frame, kind: "text", rect: b.rect, text: { from: b.from, to: b.to, places } }, text: "", send: true });
      return json(200, { sent: thread.id, places });
    }
    if (route === "GET /api/comments") {
      const p = projects.get(req.query.get("id") ?? "");
      return json(200, { threads: comments.load(p.key).threads, listening: listening(p.key) });
    }
    if (route === "POST /api/comments") {
      // What the page does: {op: "new", anchor, text, send?}, {op: "say", id, text, send?} (send: alone, now; else
      // it waits, pending), {op: "send", id}, {op: "send-all"}, {op: "unsend", id}, {op: "edit", id, text},
      // {op: "drop", id}, {op: "resolve", id, resolved}.
      const p = projects.get(req.query.get("id") ?? "");
      const b = body();
      if (!b) return bad("the body is not a JSON object");
      if (b.op === "new") return json(200, { thread: comments.add(p.key, { anchor: b.anchor, text: b.text, send: b.send === true }) });
      if (b.op === "send-all") {
        const r = comments.sendAll(p.key);
        return json(200, { threads: r.threads, batch: r.batch });
      }
      if (typeof b.id !== "string") return bad("id");
      if (comments.find(b.id).data.root !== p.key) throw new Fail("NotFound", `no comment ${b.id}`);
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
      const root = id === null ? null : projects.get(id).key;
      const until = Date.now() + ms();
      const key = crypto.randomUUID();
      waiters.set(key, { root, until: until + LISTEN_GRACE_MS });
      try {
        for (;;) {
          const [first, ...rest] = comments.take(root).map((g) => describeThread(g.data.root, g.thread));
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
    const fm = req.path.match(/^\/f\/([0-9a-f]{16})\/(.+)$/);
    if (fm) {
      // A project's own file: a still, a voice, the video.
      const p = projects.get(fm[1]);
      const real = inside(p.root, fm[2]);
      if (!real) return text(404, "not found\n");
      return fileReply(real, h("range"));
    }
    const f = pageFile(req.path);
    if (!f || !isFile(f)) return text(404, "not found\n");
    return { status: 200, type: TYPES[path.extname(f).slice(1)] ?? "application/octet-stream", body: fs.readFileSync(f) };
  } catch (e) {
    if (e instanceof Fail) return json(STATUS[e.code] ?? 500, { code: e.code, detail: e.message });
    return json(500, { code: "Io", detail: String(e?.message ?? e) });
  }
}

function ownBuild() {
  let names = [];
  try {
    names = fs.readdirSync(PAGE).sort();
  } catch {
    // no page
  }
  const files = [path.join(here, "video.mjs"), ...names.map((f) => path.join(PAGE, f))];
  return files.map((f) => Math.floor(mtime(f)).toString(36)).join("-");
}

function listen(first) {
  return new Promise((resolve, reject) => {
    const attempt = (port) => {
      const server = http.createServer();
      server.once("error", (e) => (port < first + PORT_TRIES ? attempt(port + 1) : reject(e)));
      server.listen(port, "127.0.0.1", () => resolve({ server, port: server.address().port }));
    };
    attempt(first);
  });
}

const stateFile = () => path.join(homeDir(), "servers", "main.json");
const logFile = () => path.join(homeDir(), "servers", "main.log");

async function ping(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/ping`, { signal: AbortSignal.timeout(2000) });
    const v = res.ok ? await res.json() : null;
    return v?.ok === true ? v : null;
  } catch {
    return null;
  }
}

async function running() {
  const state = readJson(stateFile());
  if (!state) return null;
  const who = await ping(state.port);
  return who && who.pid === state.pid && who.home === homeDir() ? { ...state, build: who.build } : null;
}

async function until(ms, done) {
  const end = Date.now() + ms;
  for (;;) {
    if (await done()) return true;
    if (Date.now() >= end) return false;
    await new Promise((r) => setTimeout(r, 100));
  }
}

export async function serve(firstPort = DEFAULT_PORT) {
  const { server, port } = await listen(firstPort);
  const ctx = { build: ownBuild() };
  server.on("request", (req, res) => {
    const chunks = [];
    let size = 0;
    let closed = false;
    res.on("close", () => (closed = true));
    const limit = req.method === "POST" && /^\/api\/recording(\?|$)/.test(req.url) ? MAX_UPLOAD : MAX_BODY;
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
        out = { status: 400, type: TYPES.txt, body: Buffer.from("bad request\n") };
      }
      if (closed) return;
      res.writeHead(out.status, {
        "Content-Type": out.type,
        "Content-Length": out.body.length,
        "Cache-Control": "no-cache",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "X-Frame-Options": "DENY",
        "Content-Security-Policy": PAGE_CSP,
        ...(out.headers ?? {}),
      });
      res.end(req.method === "HEAD" ? undefined : out.body);
    });
  });
  const url = `http://127.0.0.1:${port}/`;
  atomicWrite(stateFile(), Buffer.from(JSON.stringify({ pid: process.pid, url, port, root: homeDir(), kind: "video", startedAt: now() }, null, 2)), 0o600);
  const bye = () => {
    for (const p of ctx.projects?.live.values() ?? []) p.stop();
    if (readJson(stateFile())?.pid === process.pid) fs.rmSync(stateFile(), { force: true });
    process.exit(0);
  };
  process.on("SIGTERM", bye);
  process.on("SIGINT", bye);
  console.error(`tome-video: ${url}`);
  return { server, port, url };
}

async function stop() {
  const state = await running();
  if (!state) {
    fs.rmSync(stateFile(), { force: true });
    return { stopped: false, note: "it was not running" };
  }
  try {
    process.kill(state.pid, "SIGTERM");
  } catch {
    // gone
  }
  await until(5000, async () => (await ping(state.port))?.pid !== state.pid);
  fs.rmSync(stateFile(), { force: true });
  return { stopped: true, pid: state.pid };
}

async function ensure(port) {
  let state = await running();
  if (state && state.build === ownBuild()) return { ...state, reused: true };
  if (state) await stop();
  fs.mkdirSync(path.dirname(logFile()), { recursive: true, mode: 0o700 });
  const log = fs.openSync(logFile(), "a", 0o600);
  const child = spawn(process.execPath, [path.join(here, "video.mjs"), "serve", "--port", String(port)], { detached: true, stdio: ["ignore", log, log] });
  child.unref();
  fs.closeSync(log);
  if (!(await until(8000, async () => (state = await running()) !== null))) throw new Error(`it did not start: see ${logFile()}`);
  return { ...state, reused: false };
}

/** What is wrong with a project's tome-video.json and its commands: [{problem}]. */
function checkProject(key) {
  const issues = [];
  const { root } = spot(key);
  let c;
  try {
    c = readConfig(key);
  } catch (e) {
    return [{ problem: e.message }];
  }
  let segs = [];
  try {
    segs = cleanSegments(JSON.parse(runCommand(root, c.segments)));
    if (!segs.length) issues.push({ problem: "the segments command printed no segments" });
  } catch (e) {
    issues.push({ problem: `the segments command failed: ${String(e.stderr || e.message).slice(0, 600)}` });
  }
  const ids = new Set();
  for (const s of segs) {
    if (ids.has(s.id)) issues.push({ problem: `two segments are ${s.id}` });
    ids.add(s.id);
    if (s.end <= s.start) issues.push({ problem: `${s.id} ends before it starts` });
    if (s.audio && !isFile(path.join(root, s.audio))) issues.push({ problem: `${s.id}: no voice file ${s.audio}` });
  }
  const lf = path.join(root, c.layout);
  if (isFile(lf) && (readJson(lf) === null || Array.isArray(readJson(lf)))) issues.push({ problem: `${c.layout} is not a JSON object` });
  if (!isFile(lf)) issues.push({ problem: `no layout file ${c.layout} (write {} there; the code reads it)` });
  return issues;
}

function fail(message) {
  console.error(`tome-video: ${message}`);
  process.exit(2);
}

const USAGE = `tome-video: a video project segment by segment in a page of this machine: lines, voices, stills whose elements are dragged into place, and comments an agent answers

video.mjs open [FOLDER]            start it if needed and open the project in FOLDER (it has ${CONFIG}); prints {url, …}
           --segment ID            the address of that segment
video.mjs list                     the opened projects
video.mjs check FOLDER             what is wrong with its ${CONFIG} and commands: {problems, issues}; exits 1 while there are any
video.mjs stills FOLDER [IDS]      draw the stills of these segments again (comma-separated ids; none: every segment)
                                   --version X: draw version X of them (from the versions file) instead of the chosen one
video.mjs close FOLDER             take it off the list (the files stay)
video.mjs stop                     end it
video.mjs serve                    run it here, in the foreground

video.mjs comments [FOLDER]           the open comments; --all: the resolved ones too
video.mjs comments [FOLDER] --wait    wait until the person sends comments; prints them (the first, and also: the rest, in order) and ends
video.mjs comment-reply ID TEXT       reply (TEXT "-": from stdin); --resolve also closes it
video.mjs comment-resolve ID          close a comment; --reopen opens it again

--port N      the first port to try (default ${DEFAULT_PORT})
`;

async function main(argv) {
  const [command, ...rest] = argv;
  if (!command || ["help", "--help", "-h"].includes(command)) return void process.stdout.write(USAGE);
  let port = DEFAULT_PORT;
  let segment = null;
  let version = null;
  const words = [];
  const flags = new Set();
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    const value = (name) => {
      const v = rest[++i];
      if (v === undefined) fail(`${name} needs a value`);
      return v;
    };
    if (["--all", "--wait", "--resolve", "--reopen"].includes(a)) flags.add(a.slice(2));
    else if (a === "--port") {
      const v = value(a);
      if (!/^\d+$/.test(v)) fail("--port is a number");
      port = Number(v);
    } else if (a === "--segment") segment = value(a);
    else if (a === "--version") version = value(a);
    else if (a.startsWith("--")) fail(`unknown option ${a}`);
    else words.push(a);
  }
  const print = (v) => console.log(JSON.stringify(v, null, 2));
  const projects = new Projects();
  const comments = new Comments();
  const me = path.join(here, "video.mjs");
  const opened = (p) => {
    const root = Projects.rootOf(p);
    return projects.list().find((d) => d.root === root) ?? fail(`not an opened project: ${p} (open it first)`);
  };
  const call = async (state, route, payload) => {
    const res = await fetch(`${state.url}${route}`, { method: "POST", headers: { [WRITE_HEADER]: "1", "content-type": "application/json" }, body: JSON.stringify(payload) });
    if (!res.ok) throw new Error(`${route}: HTTP ${res.status} ${await res.text()}`);
    return res.json();
  };
  try {
    if (command === "serve") return void (await serve(port));
    if (command === "stop") return print(await stop());
    if (command === "list") {
      const state = await running();
      return print(projects.list().map((d) => ({ ...d, url: state ? `${state.url}v/${d.id}` : null, comments: comments.load(d.root).threads.filter((t) => !t.resolved).length })));
    }
    if (command === "check") {
      if (!words.length) fail("check needs a project's folder");
      const issues = checkProject(Projects.rootOf(words[0]));
      print({ problems: issues.length, issues });
      process.exit(issues.length ? 1 : 0);
    }
    if (command === "close") {
      if (!words.length) fail("close needs a project's folder");
      const d = opened(words[0]);
      projects.remove(d.root);
      return print({ closed: d.root });
    }
    if (command === "open") {
      const root = words.length ? projects.add(words[0]) : null;
      const state = await ensure(port);
      const out = { url: state.url, pid: state.pid, reused: state.reused, stop: `node ${JSON.stringify(me)} stop` };
      if (!root) return print(out);
      const id = shortHash(root);
      return print({ ...out, url: `${state.url}v/${id}${segment ? `?s=${encodeURIComponent(segment)}` : ""}`, id, root, title: readConfig(root).title });
    }
    if (command === "stills") {
      if (!words.length) fail("stills needs a project's folder");
      const d = opened(words[0]);
      const state = await ensure(port);
      const p = new Project(d.root);
      const want = words[1] ? new Set(words[1].split(",").map((s) => s.trim())) : null;
      const segs = p.segments(true).filter((s) => !want || want.has(s.id));
      if (want && segs.length !== want.size) fail(`no segment ${[...want].filter((w) => !segs.some((s) => s.id === w)).join(", ")}`);
      // --version X: that version of each segment (as if it were chosen), not the chosen one.
      const keyOf = (s) => (version ? `${s.frame}~${s.id}~${version}` : String(s.frame));
      const frames = segs.map(keyOf);
      await call(state, `api/stills?id=${d.id}`, version ? { frames: [], versions: segs.map((s) => ({ frame: s.frame, segment: s.id, version })) } : { frames: segs.map((s) => s.frame) });
      // Wait until they are drawn, so the agent can look at them.
      const end = Date.now() + 600000;
      for (;;) {
        const res = await fetch(`${state.url}api/project?id=${d.id}`);
        const v = await res.json();
        const pending = frames.filter((k) => v.busy.includes(k));
        if (!pending.length || Date.now() > end) {
          return print({
            stills: segs.map((s) => {
              const st = v.stills[keyOf(s)];
              return { segment: s.id, frame: s.frame, ...(version ? { version } : {}), file: st?.file ? path.join(p.stillsDir, st.file) : null, error: st?.error ?? null, elements: (st?.boxes ?? []).map((b) => b.id) };
            }),
            ...(v.stillsError ? { error: v.stillsError } : {}),
          });
        }
        await new Promise((r) => setTimeout(r, 700));
      }
    }
    if (command === "comments") {
      const d = words.length ? opened(words[0]) : null;
      if (!flags.has("wait")) {
        const out = [];
        for (const data of d ? [comments.load(d.root)] : comments.all()) for (const t of data.threads) if (flags.has("all") || !t.resolved) out.push(describeThread(data.root, t));
        return print(out);
      }
      const again = `node ${JSON.stringify(me)} comments${d ? " " + JSON.stringify(d.root) : ""} --wait`;
      for (;;) {
        try {
          const state = await ensure(port);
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
    if (command === "comment-reply" || command === "comment-resolve") {
      if (!words.length) fail(`${command} needs a comment's id`);
      let done;
      if (command === "comment-resolve") done = comments.resolve(words[0], !flags.has("reopen"));
      else {
        if (words.length < 2) fail("comment-reply needs the text (or - for stdin)");
        done = comments.say(words[0], "agent", words[1] === "-" ? fs.readFileSync(0, "utf8") : words[1], { resolve: flags.has("resolve") });
      }
      return print(describeThread(done.data.root, done.thread));
    }
  } catch (e) {
    fail(e.message);
  }
  fail(`unknown command ${command}\n\n${USAGE}`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === path.join(here, "video.mjs")) {
  main(process.argv.slice(2)).catch((e) => fail(e?.message ?? String(e)));
}
