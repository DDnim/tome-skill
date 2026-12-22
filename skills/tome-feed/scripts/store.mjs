// What a feed is on disk, for tome-feed.
//
// The feed's folder is the person's: `feed.json` ({title, language, sources:
// [{id, title, url, site, kind, added}]}), `rules.md` (what they want to see,
// in their words) and `saved/*.md` (the articles they kept).
//
// What was fetched is this computer's, `<home>/feeds/<id>/` (the id a hash of
// the folder's path):
//   items.json     {next, syncedAt, items: [item], sources: {<source id>:
//                  {etag, modified, at, error, seen: [hash]}}}
//   texts/<n>.json an article's text {title, author, published, markdown,
//                  from, note?, tr: {<language>: {title, markdown, at}}}
//   comments.json  the threads (comments.mjs)
// An item: {n, source, key, link, title, date, author, text, at, thin?,
// judge: null | {v: "read" | "line" | "drop", why, line, event, by, at, was (what it was before the person changed it)},
// opened, saved, savedRev}. `at`: when it was found; `text`: the start of its
// words. Both the page's process and the commands write these, so every
// change is made under a lock.

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export class Fail extends Error {
  constructor(code, detail) {
    super(detail);
    this.code = code;
  }
}
export const VERDICTS = ["read", "line", "drop"];
export const KEEP_DAYS = 30;
const LOCK_STALE_MS = 10000;

export const hash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);
export const now = () => new Date().toISOString();
export const homeDir = () => process.env.TOME_FEED_HOME || path.join(os.homedir(), ".tome-feed");
export const isFile = (p) => fs.statSync(p, { throwIfNoEntry: false })?.isFile() === true;
/** The day of a moment where the person is: "2026-12-22". */
export function dayOf(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function readJson(file) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Fail("Invalid", `not JSON: ${file}`);
  }
}
export function atomicWrite(file, text, mode = 0o600) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(3).toString("hex")}.tmp`;
  try {
    fs.writeFileSync(tmp, text, { flag: "wx", mode });
    fs.renameSync(tmp, file);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}

/** Runs `fn` (no waiting in it) while no other process changes what is in `dir`. */
export function locked(dir, fn) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const lock = path.join(dir, ".lock");
  for (;;) {
    try {
      fs.mkdirSync(lock);
      break;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      const st = fs.statSync(lock, { throwIfNoEntry: false });
      // Left by a process that died.
      if (st && Date.now() - st.mtimeMs > LOCK_STALE_MS) fs.rmSync(lock, { recursive: true, force: true });
      else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15);
    }
  }
  try {
    return fn();
  } finally {
    fs.rmSync(lock, { recursive: true, force: true });
  }
}

// ---- the words written into the person's files ----

const WORDS = {
  zh: { rules: "# 规则\n\n## 想看\n\n## 不想看\n", original: "原文", comments: "对话", you: "你", agent: "Agent" },
  ja: { rules: "# ルール\n\n## 読みたい\n\n## 読みたくない\n", original: "原文", comments: "やりとり", you: "あなた", agent: "Agent" },
  en: { rules: "# Rules\n\n## Want\n\n## Do not want\n", original: "Original", comments: "Comments", you: "You", agent: "Agent" },
};
export const wordsOf = (language) => WORDS[String(language).slice(0, 2)] ?? WORDS.en;

// ---- the opened feeds ----

const listFile = () => path.join(homeDir(), "feeds.json");
const entries = () => {
  const v = readJson(listFile());
  return Array.isArray(v) ? v.filter((e) => typeof e?.root === "string") : [];
};

/** The opened feeds whose folder is still there, the last opened first. */
export function feeds() {
  return entries()
    .filter((e) => isFile(path.join(e.root, "feed.json")))
    .map((e) => new Feed(e.root));
}
export function feed(id) {
  const f = feeds().find((x) => x.id === id);
  if (!f) throw new Fail("NotFound", `no opened feed ${id}`);
  return f;
}
export function openFeed(folder) {
  let root;
  try {
    root = fs.realpathSync(folder);
  } catch {
    throw new Fail("NotFound", `no such folder: ${folder}`);
  }
  if (!isFile(path.join(root, "feed.json"))) throw new Fail("Invalid", `no feed.json in ${folder} (new "<title>" makes a feed)`);
  const f = new Feed(root);
  f.config();
  locked(homeDir(), () => atomicWrite(listFile(), JSON.stringify([{ root, openedAt: now() }, ...entries().filter((e) => e.root !== root)], null, 2)));
  return f;
}
export function closeFeed(f) {
  locked(homeDir(), () => atomicWrite(listFile(), JSON.stringify(entries().filter((e) => e.root !== f.root), null, 2)));
}
/** Makes a feed's folder: `<inside>/<title>`, or `at` itself when that is given. */
export function newFeed(title, { inside, at, language = "en" }) {
  const name = title.replace(/[/\\:\0]/g, " ").replace(/^\.+/, "").trim();
  if (!name) throw new Fail("Invalid", "a feed needs a title");
  const root = at ?? path.join(inside, name);
  if (fs.existsSync(path.join(root, "feed.json"))) throw new Fail("Invalid", `there is a feed already: ${root}`);
  fs.mkdirSync(root, { recursive: true });
  atomicWrite(path.join(root, "feed.json"), JSON.stringify({ title: title.trim(), language, sources: [] }, null, 2) + "\n", 0o644);
  if (!fs.existsSync(path.join(root, "rules.md"))) atomicWrite(path.join(root, "rules.md"), wordsOf(language).rules, 0o644);
  return openFeed(root);
}

export class Feed {
  constructor(root) {
    this.root = root;
    this.id = hash(root);
    this.dir = path.join(homeDir(), "feeds", this.id);
  }

  // -- the person's files --

  config() {
    const v = readJson(path.join(this.root, "feed.json"));
    if (!v || typeof v !== "object") throw new Fail("Invalid", `feed.json of ${this.root}`);
    return { ...v, title: String(v.title || path.basename(this.root)), language: String(v.language || "en"), sources: Array.isArray(v.sources) ? v.sources.filter((s) => s && typeof s.url === "string" && typeof s.id === "string") : [] };
  }
  get title() {
    return this.config().title;
  }
  rules() {
    try {
      return fs.readFileSync(path.join(this.root, "rules.md"), "utf8");
    } catch {
      return "";
    }
  }
  changeConfig(fn) {
    return locked(this.dir, () => {
      const c = this.config();
      const out = fn(c);
      atomicWrite(path.join(this.root, "feed.json"), JSON.stringify(c, null, 2) + "\n", 0o644);
      return out;
    });
  }
  addSource({ url, title, site = null, kind = "feed" }) {
    return this.changeConfig((c) => {
      const there = c.sources.find((s) => s.url === url);
      if (there) return { source: there, added: false };
      const source = { id: hash(url).slice(0, 8), title: title || new URL(url).hostname, url, site, kind, added: dayOf(now()) };
      c.sources.push(source);
      return { source, added: true };
    });
  }
  /** A source by its id, its address or its title. */
  source(word) {
    const w = word.toLowerCase();
    const all = this.config().sources;
    const hit = all.find((s) => s.id === word || s.url === word || s.site === word) ?? all.find((s) => s.title.toLowerCase() === w);
    if (!hit) throw new Fail("NotFound", `no source ${word}`);
    return hit;
  }
  removeSource(id) {
    return this.changeConfig((c) => {
      const s = c.sources.find((x) => x.id === id);
      if (!s) throw new Fail("NotFound", `no source ${id}`);
      c.sources = c.sources.filter((x) => x !== s);
      return s;
    });
  }

  // -- what was fetched --

  data() {
    const v = readJson(path.join(this.dir, "items.json"));
    return { next: 1, syncedAt: null, items: [], sources: {}, ...(v ?? {}) };
  }
  change(fn) {
    return locked(this.dir, () => {
      const d = this.data();
      const out = fn(d);
      atomicWrite(path.join(this.dir, "items.json"), JSON.stringify(d));
      return out;
    });
  }
  item(n) {
    const it = this.data().items.find((i) => i.n === Number(n));
    if (!it) throw new Fail("NotFound", `no item ${n}`);
    return it;
  }
  changeItem(n, fn) {
    return this.change((d) => {
      const it = d.items.find((i) => i.n === Number(n));
      if (!it) throw new Fail("NotFound", `no item ${n}`);
      fn(it);
      return it;
    });
  }
  /** Changes when anything the page shows did. */
  rev() {
    const files = [path.join(this.dir, "items.json"), path.join(this.root, "feed.json"), path.join(this.root, "rules.md")];
    return hash(files.map((f) => fs.statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0).join(":"));
  }

  /** Puts verdicts on items: {judged, kept (the person's own, left), unknown}. */
  judge(list, { by = "agent", again = false } = {}) {
    return this.change((d) => {
      const at = now();
      const byN = new Map(d.items.map((i) => [i.n, i]));
      const out = { judged: 0, kept: [], unknown: [] };
      for (const j of list) {
        const it = byN.get(Number(j.n));
        if (!it) out.unknown.push(j.n);
        else if (by === "agent" && it.judge && (it.judge.by === "user" || !again)) out.kept.push(it.n);
        else {
          it.judge = { v: j.v, why: j.why, line: j.line || (it.judge?.line ?? ""), event: j.event, by, at, ...(by === "user" ? { was: it.judge?.was ?? it.judge?.v ?? null } : {}) };
          out.judged += 1;
        }
      }
      return out;
    });
  }

  /** Forgets what is older than KEEP_DAYS and was neither saved nor talked about. */
  tidy(talked = new Set()) {
    const before = Date.now() - KEEP_DAYS * 86400000;
    const gone = this.change((d) => {
      const old = d.items.filter((i) => Date.parse(i.at) < before && !i.saved && !talked.has(i.n));
      if (old.length) d.items = d.items.filter((i) => !old.includes(i));
      return old.map((i) => i.n);
    });
    for (const n of gone) fs.rmSync(this.textFile(n), { force: true });
    return gone.length;
  }

  // -- the texts --

  textFile(n) {
    return path.join(this.dir, "texts", `${Number(n)}.json`);
  }
  text(n) {
    return readJson(this.textFile(n));
  }
  putText(n, value) {
    atomicWrite(this.textFile(n), JSON.stringify(value));
    return value;
  }
}
