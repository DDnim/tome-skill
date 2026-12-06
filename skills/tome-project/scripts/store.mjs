// What tome-project keeps on this computer, in `~/.tome-project`
// (`$TOME_PROJECT_HOME` moves it), and never in a repo:
//
//   projects.json              the opened projects
//   data/<id>/snapshot.json    the items last read from GitHub, and the repos' and the Project's facts
//   data/<id>/changes.json     what `apply` sent and `undo` put back
//   data/<id>/proposals.json   what an agent proposed, waiting for the person to send it from the page
//   data/<id>/sync.lock        while a sync of it runs
//   data/<id>/*.json.lock      for a moment, while one process reads, changes and writes that file
//   data/<id>/*.json.lock.take for a moment, while one process takes over a lock left behind
//   comments/<id>/comments.json  the person's comments and the agent's replies
//   servers/                   the page's process (the shared page server)
//
// A project is one or more repos (`owner/name`), or one GitHub Project
// (`https://github.com/users/<login>/projects/<n>`, or `orgs/…`), on one
// GitHub (github.com, or `https://<host>/…` for another), read as one of
// gh's logins there.
//
//   hosts.json                 what each GitHub other than github.com has, asked once a day

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export class Fail extends Error {
  constructor(code, detail, extra = {}) {
    super(detail);
    this.code = code;
    Object.assign(this, extra);
  }
}
export const STATUS = { NotFound: 404, Forbidden: 403, Invalid: 400, Busy: 409, Io: 500, Scope: 403, Gh: 502 };

export const now = () => new Date().toISOString();
export const shortHash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);

export function homeDir() {
  return process.env.TOME_PROJECT_HOME || path.join(os.homedir(), ".tome-project");
}

export function atomicWrite(file, text) {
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

export function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

// ---- what is opened ----

export const DOTCOM = "github.com";
const LOCALHOST = "github.localhost";
const REPO = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})$/;
/** A host: a name with a dot in it (an owner's name never has one). */
const HOST = "([A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+)";
const PROJECT_URL = new RegExp(`^(?:https?:\\/\\/)?${HOST}\\/(users|orgs|enterprises)\\/([A-Za-z0-9_-]{1,39})\\/projects\\/(\\d{1,9})(?:\\/.*)?$`, "i");
const REPO_URL = new RegExp(`^(?:https?:\\/\\/)?${HOST}\\/([A-Za-z0-9_-]{1,39})\\/([A-Za-z0-9._-]{1,100}?)(?:\\.git)?(?:\\/.*)?$`, "i");
/** A login gh may have: on GitHub Enterprise one may have `_` (managed users). */
export const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9_-]{0,38}[A-Za-z0-9_])?$/;

/**
 * A host as it is kept, by gh's own rule (its NormalizeHostname): lower
 * case; any `*.github.com` is github.com; `api.SUB.ghe.com` (any name under
 * a `*.ghe.com`) is `SUB.ghe.com`. `github.localhost` (GitHub's own
 * development) is kept as it is, and refused where a host is read
 * (`refusedHost`).
 */
export const hostOf = (h) => {
  const v = String(h ?? DOTCOM).toLowerCase().replace(/\.$/, "");
  if (v === DOTCOM || v.endsWith(`.${DOTCOM}`)) return DOTCOM;
  if (v === LOCALHOST || v.endsWith(`.${LOCALHOST}`)) return LOCALHOST;
  if (v.endsWith(".ghe.com")) {
    const before = v.slice(0, -".ghe.com".length);
    return `${before.slice(before.lastIndexOf(".") + 1)}.ghe.com`;
  }
  return v;
};
/** Why a host is not opened, or null. */
export const refusedHost = (h) => (hostOf(h) === LOCALHOST ? `${LOCALHOST} is GitHub's own development host: tome-project does not open it` : null);
/** Where a host's pages are: https://github.com, https://ghe.example.com. */
export const webOf = (host) => `https://${hostOf(host)}`;

/** One word of `open` as a repo ({host, repo}) or a Project ({host, project: {ownerType, owner, number, url}}), or null. No host: github.com. */
export function parseWord(word) {
  const w = String(word ?? "").trim();
  let m = PROJECT_URL.exec(w);
  if (m) {
    const host = hostOf(m[1]);
    const kind = m[2].toLowerCase();
    if (kind === "enterprises") return null;
    const ownerType = kind === "orgs" ? "org" : "user";
    return { host, project: { ownerType, owner: m[3], number: Number(m[4]), url: `${webOf(host)}/${kind}/${m[3]}/projects/${m[4]}` } };
  }
  m = REPO_URL.exec(w);
  if (m && !["users", "orgs", "enterprises"].includes(m[2].toLowerCase())) return { host: hostOf(m[1]), repo: `${m[2]}/${m[3]}` };
  m = REPO.exec(w.replace(/\.git$/, ""));
  return m ? { host: DOTCOM, repo: `${m[1]}/${m[2]}` } : null;
}

/** A project's key: as before on github.com (its id stays), the host first on any other. */
const keyOn = (host, key) => (host === DOTCOM ? key : `host:${host}:${key}`);

/** What `open` was given, as a project: {key, kind, host, repos, project}. Throws on words that are neither. */
export function parseSpec(words) {
  const parsed = words.map((w) => [w, parseWord(w)]);
  const bad = parsed.filter(([, p]) => !p).map(([w]) => w);
  if (bad.length) throw new Fail("Invalid", `not a repo (owner/name, or host/owner/name) or a GitHub Project's address: ${bad.join(", ")}`);
  const refused = parsed.map(([, p]) => refusedHost(p.host)).find(Boolean);
  if (refused) throw new Fail("Invalid", refused);
  const projects = parsed.filter(([, p]) => p.project).map(([, p]) => p);
  if (projects.length > 1 || (projects.length && parsed.length > 1)) throw new Fail("Invalid", "a GitHub Project is opened alone: give its address and nothing else");
  if (projects.length) {
    const { host, project: p } = projects[0];
    return { key: keyOn(host, `project:${p.ownerType}:${p.owner.toLowerCase()}:${p.number}`), kind: "project", host, repos: [], project: p };
  }
  const hosts = [...new Set(parsed.map(([, p]) => p.host))];
  if (hosts.length > 1) throw new Fail("Invalid", `the repos of one project are on one GitHub: these are on ${hosts.join(" and ")} (open them as two projects)`);
  const repos = [];
  for (const [, p] of parsed) if (!repos.some((r) => r.toLowerCase() === p.repo.toLowerCase())) repos.push(p.repo);
  if (!repos.length) throw new Fail("Invalid", "no repo given");
  if (repos.length > 20) throw new Fail("Invalid", "at most 20 repos in one project");
  return { key: keyOn(hosts[0], `repos:${repos.map((r) => r.toLowerCase()).sort().join(",")}`), kind: "repos", host: hosts[0], repos, project: null };
}

export class Projects {
  get note() {
    return path.join(homeDir(), "projects.json");
  }

  entries() {
    const v = readJson(this.note);
    return Array.isArray(v) ? v.filter((e) => e && typeof e.key === "string" && typeof e.id === "string") : [];
  }

  /**
   * Opens it (again): its host, and the account its calls go as (`login`;
   * `via: "gh"` with `source`, when it is gh's own account: a token
   * variable's, or an older gh's). Read, changed and written under the
   * file's lock.
   */
  add(spec, { login = null, via = undefined, source = undefined } = {}) {
    const id = shortHash(spec.key);
    return withLock(this.note, () => {
      const list = this.entries();
      const old = list.find((e) => e.id === id);
      const acct = login ? { login, ...(via === "gh" ? { via, source: source ?? null } : {}) } : { login: old?.login ?? null, ...(old?.via === "gh" ? { via: old.via, source: old.source ?? null } : {}) };
      const entry = { id, key: spec.key, kind: spec.kind, host: spec.host ?? DOTCOM, ...acct, repos: spec.repos, project: spec.project, openedAt: now(), title: old?.title ?? null };
      if (old?.login && entry.login && !sameLogin(old.login, entry.login)) stampMade(id, accountOfEntry(old));
      atomicWrite(this.note, JSON.stringify([entry, ...list.filter((e) => e.id !== id)], null, 2));
      return entry;
    });
  }

  /** Remembers what GitHub calls the project (a Project's title, the repos it links), or the account it goes as (a field given as undefined is dropped). */
  update(id, fields) {
    this.updateIf(id, () => true, fields);
  }

  /** The same, only when `when(entry)` holds, looked at under the file's lock (another process may have opened it as another account meanwhile): whether it did. */
  updateIf(id, when, fields) {
    return withLock(this.note, () => {
      const list = this.entries();
      const e = list.find((x) => x.id === id);
      if (!e || !when(e)) return false;
      if (e.login && fields.login && !sameLogin(e.login, fields.login)) stampMade(id, accountOfEntry(e));
      Object.assign(e, fields);
      for (const [k, v] of Object.entries(fields)) if (v === undefined) delete e[k];
      atomicWrite(this.note, JSON.stringify(list, null, 2));
      return true;
    });
  }

  remove(id) {
    withLock(this.note, () => atomicWrite(this.note, JSON.stringify(this.entries().filter((e) => e.id !== id), null, 2)));
  }

  get(id) {
    const e = this.entries().find((x) => x.id === id);
    if (!e) throw new Fail("NotFound", `no opened project ${id}`);
    return e;
  }

  /**
   * The opened project a word names: its id, a repo in it (`owner/name` or
   * `name`), a Project's address, or its title. No word: the only one opened.
   */
  find(word) {
    const list = this.entries();
    if (word === undefined || word === null || word === "") {
      if (list.length === 1) return list[0];
      throw new Fail("Invalid", list.length ? `${list.length} projects are open: name one (${list.map((e) => titleOf(e)).join(", ")})` : "no project is open: open one first");
    }
    const w = String(word).trim();
    const lower = w.toLowerCase();
    const byId = list.find((e) => e.id === w);
    if (byId) return byId;
    const spec = parseWord(w);
    const hits = list.filter((e) => {
      if (spec?.project) return e.project && e.key === keyOn(spec.host, `project:${spec.project.ownerType}:${spec.project.owner.toLowerCase()}:${spec.project.number}`);
      const repos = [...(e.repos ?? []), ...(e.linked ?? [])].map((r) => r.toLowerCase());
      if (spec?.repo && /^[^/]+\.[^/]+\//.test(w.replace(/^https?:\/\//, ""))) return hostOf(e.host) === spec.host && repos.includes(spec.repo.toLowerCase());
      if (spec?.repo) return repos.includes(spec.repo.toLowerCase());
      return repos.some((r) => r.split("/")[1] === lower) || (e.title ?? "").toLowerCase() === lower;
    });
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) return hits.find((e) => e.kind === "repos" && e.repos.length === 1) ?? hits[0];
    throw new Fail("NotFound", `no opened project is ${w}: open it first`);
  }
}

/** A project's name on the page: a Project's title, or its first repo's name. */
export function titleOf(e) {
  if (e.title) return e.title;
  if (e.kind === "project") return `Project #${e.project.number}`;
  return e.repos[0].split("/")[1];
}

// ---- what was read ----

export const dataDir = (id) => path.join(homeDir(), "data", id);
const snapshotFile = (id) => path.join(dataDir(id), "snapshot.json");

/** A snapshot with nothing read yet ("me": `viewer`). */
export const emptySnapshot = (viewer = null) => ({ format: 1, syncedAt: null, viewer, rate: null, error: null, repos: {}, project: null, items: {} });

/** Who a snapshot was read as: GitHub's viewer, else the login it was asked as. */
export const readAs = (snap) => snap?.viewer ?? snap?.host?.login ?? null;
/** Two logins the same (GitHub's logins are not case-sensitive). */
export const sameLogin = (a, b) => typeof a === "string" && typeof b === "string" && a.toLowerCase() === b.toLowerCase();

/**
 * The items last read and the facts around them; an empty one before the
 * first sync. Given the project (not its id): what was read as another
 * account than the one it goes as now is not given (that account may see
 * repos this one does not): an empty one, whose "me" is the project's.
 */
export function loadSnapshot(of) {
  const id = typeof of === "string" ? of : of.id;
  const v = readJson(snapshotFile(id));
  const kept = v && typeof v === "object" && v.items && typeof v.items === "object" ? v : emptySnapshot();
  if (typeof of === "string" || !of.login) return kept;
  const was = readAs(kept);
  const snap = was && !sameLogin(was, of.login) ? emptySnapshot(of.login) : kept;
  if (!snap.viewer) snap.viewer = of.login;
  // An error of another process's token variable (not set there), kept by an earlier version: not this one's when it is set here.
  if (snap.error?.who?.absent && process.env[snap.error.who.source]) snap.error = null;
  // This process's own error of that kind (kept in its memory only): the page and the agent here say it, and wait as for any error.
  const local = LOCAL.get(localKey(id));
  if (local && sameLogin(local.login, of.login)) snap.error = local.error;
  return snap;
}

/**
 * Errors that hold for this process only: the project's token variable is
 * not set in it, or holds another login's token. Kept in its memory, never
 * in the snapshot: another process (another shell's, the page started with
 * the variable) neither shows it nor waits on it. By home and project, with
 * the login the project went as. `error` null: none (a read went well).
 */
const LOCAL = new Map();
const localKey = (id) => `${homeDir()}|${id}`;
export function localError(id, login, error) {
  if (error) LOCAL.set(localKey(id), { login, error });
  else LOCAL.delete(localKey(id));
}

/** An entry's account as a change record keeps it (`as`). */
const accountOfEntry = (e) => ({ login: e.login, ...(e.via === "gh" ? { via: "gh", source: e.source ?? null } : {}) });
/**
 * The project goes as another login from now on: the change records kept
 * before each kept who made it (no `as`) are given the login it went as
 * until now, under the log's lock, so that Undo never puts them back as
 * the new one.
 */
function stampMade(id, who) {
  const file = path.join(dataDir(id), "changes.json");
  if (!who?.login || !fs.existsSync(file)) return;
  withLock(file, () => {
    const v = readJson(file);
    if (!v || !Array.isArray(v.list)) return;
    const bare = v.list.filter((c) => c && typeof c === "object" && !c.as);
    if (!bare.length) return;
    for (const c of bare) c.as = { ...who };
    atomicWrite(file, JSON.stringify(v, null, 2));
  });
}

export function saveSnapshot(id, snap) {
  atomicWrite(snapshotFile(id), JSON.stringify(snap));
}

/** When the snapshot, the change log, the proposals or the person's marks last changed: what the page asks with, to hear "nothing new". */
export function revOf(id) {
  const m = (f) => Math.floor(fs.statSync(path.join(dataDir(id), f), { throwIfNoEntry: false })?.mtimeMs ?? 0).toString(36);
  const size = (f) => (fs.statSync(path.join(dataDir(id), f), { throwIfNoEntry: false })?.size ?? 0).toString(36);
  return `${m("snapshot.json")}.${m("changes.json")}.${m("proposals.json")}${size("proposals.json")}.${m("marks.json")}${size("marks.json")}.${fs.existsSync(path.join(dataDir(id), "sync.lock")) ? 1 : 0}`;
}

// ---- one sync at a time ----

const LOCK_STALE_MS = 10 * 60 * 1000;
export const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
};

/** Takes the project's sync lock: a function that gives it back, or null while another sync runs. */
export function lock(id) {
  const file = path.join(dataDir(id), "sync.lock");
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  for (let tries = 0; tries < 2; tries++) {
    try {
      fs.writeFileSync(file, JSON.stringify({ pid: process.pid, at: now() }), { flag: "wx", mode: 0o600 });
      return () => {
        if (readJson(file)?.pid === process.pid) fs.rmSync(file, { force: true });
      };
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      const held = readJson(file);
      const fresh = held && Date.now() - Date.parse(held.at) < LOCK_STALE_MS;
      if (held && fresh && alive(held.pid)) return null;
      fs.rmSync(file, { force: true });
    }
  }
  return null;
}

/** A lock older than this was left by a process that stopped: `fn` is synchronous and holds it for milliseconds. */
const FILE_LOCK_STALE_MS = 2 * 1000;
/** How long a process waits for a file's lock before it gives up. */
const FILE_LOCK_WAIT_MS = 10 * 1000;
const held = new Set();
const nap = new Int32Array(new SharedArrayBuffer(4));

/**
 * Takes over a lock left behind, one process at a time: the one that makes
 * `<lock>.take` (O_EXCL) reads the lock again there and removes it only when
 * it is the very lock judged left (`seen`, its text): never one another
 * process made in between. True when it is gone and may be made again.
 * A `.take` whose process is gone, or older than a second, was left: it goes.
 */
export function takeOver(lockFile, seen) {
  const guard = `${lockFile}.take`;
  const mine = JSON.stringify({ pid: process.pid, at: now(), n: crypto.randomBytes(6).toString("hex") });
  try {
    fs.writeFileSync(guard, mine, { flag: "wx", mode: 0o600 });
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
    const by = readJson(guard);
    const age = Date.now() - (fs.statSync(guard, { throwIfNoEntry: false })?.mtimeMs ?? Date.now());
    if (by ? !alive(by.pid) || age > 1000 : age > 1000) fs.rmSync(guard, { force: true });
    return false;
  }
  try {
    let still;
    try {
      still = fs.readFileSync(lockFile, "utf8");
    } catch (e) {
      if (e.code === "ENOENT") return true;
      throw e;
    }
    if (still !== seen) return false;
    fs.rmSync(lockFile, { force: true });
    return true;
  } finally {
    let ours = null;
    try {
      ours = fs.readFileSync(guard, "utf8");
    } catch {
      // Removed as left behind: nothing of this process's is there.
    }
    if (ours === mine) fs.rmSync(guard, { force: true });
  }
}

/**
 * Reads, changes and writes a file that more than one process writes (the
 * page's and the agent's `apply`): runs `fn` while holding `<file>.lock`,
 * made with O_EXCL, so no process writes back a copy it read before another
 * wrote. `fn` must not wait (no await): it reads the file again inside.
 * A lock left by a process that is gone, or older than 2 s, is taken over
 * (takeOver, one process at a time): a process waits at most about that
 * long for one left behind.
 */
export function withLock(file, fn) {
  if (held.has(file)) return fn();
  const lockFile = `${file}.lock`;
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const until = Date.now() + FILE_LOCK_WAIT_MS;
  const mark = JSON.stringify({ pid: process.pid, at: now(), n: crypto.randomBytes(6).toString("hex") });
  for (;;) {
    try {
      fs.writeFileSync(lockFile, mark, { flag: "wx", mode: 0o600 });
      break;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      let seen = null;
      try {
        seen = fs.readFileSync(lockFile, "utf8");
      } catch {
        continue;
      }
      let by = null;
      try {
        by = JSON.parse(seen);
      } catch {
        by = null;
      }
      const age = Date.now() - (fs.statSync(lockFile, { throwIfNoEntry: false })?.mtimeMs ?? Date.now());
      // Being written this moment (no JSON yet) is not left behind.
      const left = by ? !alive(by.pid) || age > FILE_LOCK_STALE_MS : age > 1000;
      if (left && takeOver(lockFile, seen)) continue;
      if (Date.now() > until) throw new Fail("Busy", `${path.basename(file)} is being written by process ${by?.pid ?? "?"}: try again`);
      Atomics.wait(nap, 0, 0, 5);
    }
  }
  held.add(file);
  try {
    return fn();
  } finally {
    held.delete(file);
    let still = null;
    try {
      still = fs.readFileSync(lockFile, "utf8");
    } catch {
      // Taken over already.
    }
    if (still === mark) fs.rmSync(lockFile, { force: true });
  }
}

export const syncing = (id) => {
  const held = readJson(path.join(dataDir(id), "sync.lock"));
  return Boolean(held && Date.now() - Date.parse(held.at) < LOCK_STALE_MS && alive(held.pid));
};

// ---- items ----

/** An item's key: `owner/name#12`; a Project's draft: `draft:<its item id>`. */
export const keyOf = (repo, number) => `${repo}#${number}`;

/**
 * The item a word names in a snapshot: `owner/name#12`, `name#12`, `#12`
 * or `12` (in the only repo, or the first that has it), a GitHub address of
 * it, or `draft:<id>`. Null when the snapshot has no such item.
 */
/** The item of that key, or null: only the snapshot's own keys (never `__proto__` and the like). */
export const itemAt = (snap, key) => (typeof key === "string" && Object.hasOwn(snap?.items ?? {}, key) ? snap.items[key] : null);
/** What an item's key looks like: `owner/name#12`, or `draft:<id>`. */
export const ITEM_KEY = /^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+#\d+|draft:[A-Za-z0-9_-]+)$/;

export function findItem(snap, word) {
  const w = String(word ?? "").trim();
  const items = snap.items ?? {};
  if (Object.hasOwn(items, w)) return items[w];
  const url = /^https?:\/\/[A-Za-z0-9.-]+\/([^/]+\/[^/]+)\/(?:issues|pull)\/(\d+)/i.exec(w);
  const full = url ? [null, url[1], url[2]] : /^([A-Za-z0-9-]+\/[A-Za-z0-9._-]+)#(\d+)$/.exec(w);
  if (full) return Object.values(items).find((i) => i.repo?.toLowerCase() === full[1].toLowerCase() && i.number === Number(full[2])) ?? null;
  const named = /^([A-Za-z0-9._-]+)#(\d+)$/.exec(w);
  if (named) return Object.values(items).find((i) => i.repo?.split("/")[1].toLowerCase() === named[1].toLowerCase() && i.number === Number(named[2])) ?? null;
  const bare = /^#?(\d+)$/.exec(w);
  if (bare) {
    const n = Number(bare[1]);
    const hits = Object.values(items).filter((i) => i.number === n);
    const order = [...Object.keys(snap.repos ?? {}), ...new Set(hits.map((i) => i.repo))];
    for (const r of order) {
      const hit = hits.find((i) => i.repo === r && i.inProject !== false);
      if (hit) return hit;
    }
    return hits[0] ?? null;
  }
  return null;
}

/** The items a person's text names (`#71`, `name#71`, `owner/name#71`, a GitHub address), as keys found in the snapshot. */
export function namedIn(snap, text) {
  const out = [];
  const re = /https?:\/\/[A-Za-z0-9.-]+\/[^/\s]+\/[^/\s]+\/(?:issues|pull)\/\d+|(?:[A-Za-z0-9-]+\/)?[A-Za-z0-9._-]*#\d+/g;
  for (const m of String(text ?? "").matchAll(re)) {
    const hit = findItem(snap, m[0]);
    if (hit && !out.includes(hit.key)) out.push(hit.key);
  }
  return out;
}

/** An item as one short line of where it is: `tome-skill#58`, or a draft's title. */
export const shortRef = (item, many = true) => (item.kind === "draft" ? `draft · ${item.title}` : many ? `${item.repo.split("/")[1]}#${item.number}` : `#${item.number}`);
