// Proposals: what an agent hands to `apply` that is not sent at once (see
// apply.mjs). What is said in the person's name (a comment, a new issue, an
// edited title or body, a Project's draft item) and the changes that can be
// undone but were not pointed at (an item the comment does not point at,
// more than CHAT_MAX items from the chat, or one that waits for a new issue
// proposed with it). Each is checked against GitHub's names when it is kept,
// and shown on the page dashed. Nothing goes to GitHub until the person
// checks it there and presses Apply: then the page's process sends them,
// those another waits for first, one request each and a second apart,
// exactly as the person saw them (`rev`), and records each in the change
// log, where Undo takes it back as far as GitHub lets it.
//
// No command sends a proposal: only the page does, when the person asks.
//
// `data/<id>/proposals.json`: {next, list}. A proposal: {id ("p1"), at, by,
// batch, for, said, do, content, needs, why, what, target, public, mentions,
// rev, state, …}. `content` is everything that is sent; `rev`, worked out
// from it, changes when it does. `needs`: the proposals it waits for (a new
// issue it names as `{"proposal": …}`). state: waiting → sending → sent;
// failed (GitHub said no, or a check before sending did: not made); unsure
// (no answer came, or one that does not say whether it was made: it is
// looked for on GitHub before it is sent again); left (the person did not
// want it); withdrawn (the agent took it back). `queued` {at, pid, rev}:
// the person applied it and it waits its turn: nothing changes it then.
// `sending` {at, pid}: `at` is renewed while it is sent, so no other
// process takes one still being sent for one whose answer never came.
// `tried` {first, at, unclear}: when it was first and last sent, and the
// first try whose answer did not say whether it was made: only then is it
// looked for, among what was made after that try, before it is sent again,
// and not within RETRY_MS of the last try (that request may still land).
// `problem` {by, code, …}: why it is not sent, for the page to say in its
// own words (`error`, `note`: the same for the agent).
//
// Both the page's process and the agent's `apply` write the file: every
// read, change and write is one step under its lock (withLock), and what
// was read before asking GitHub is read again before it is written.

import crypto from "node:crypto";
import path from "node:path";
import { Changes, idOf, KINDS, madeAs, mutate, repoIds, sendDirect, userId } from "./apply.mjs";
import { change as ghChange, current, GhError, graphql, oneBatch, pace } from "./gh.mjs";
import { meNow, need, withAccount } from "./host.mjs";
import { alive, atomicWrite, dataDir, Fail, findItem, keyOf, loadSnapshot, now, readJson, sameLogin, saveSnapshot, shortHash, shortRef, withLock } from "./store.mjs";
import { FIELD_VALUES, fieldsOf } from "./sync.mjs";
import { NO_UNDO, OWN, OWN_KINDS, OWN_WHY } from "./own.mjs";

export { OWN_KINDS, OWN_WHY };

/** What is said in the person's name: always a proposal. */
export const PERSON = ["comment", "new-issue", "edit", "draft", "draft-edit", "draft-to-issue", "status-update"];
/** A Project's status update: its status, as GitHub's ON_TRACK… are written here. */
export const UPDATE_STATUS = ["on-track", "at-risk", "off-track", "complete", "inactive"];
/** At most this many things said in the person's name in one batch: more, and none of it goes. */
export const PERSON_MAX = 30;
/** The states a proposal can be sent from. */
const SENDABLE = ["waiting", "failed", "unsure"];
const MAX_TITLE = 256;
const MAX_BODY = 65536;
/** A proposal "sending" whose `at` was not renewed this long (or by a process that is gone) had no answer: unsure. Renewed every sixth of it while it is sent. */
const stuckMs = () => Number(process.env.TOME_PROJECT_STUCK_MS ?? 3 * 60 * 1000);
/** One whose answer was not clear is not sent again until this long after it was last sent: gh gives a request 90 s, and one whose process ended may still land. */
const retryMs = () => Number(process.env.TOME_PROJECT_RETRY_MS ?? 120 * 1000);
/** What is looked for after an unclear answer: made after that try, give or take this (GitHub's clock and this one's). */
const SKEW_MS = 30 * 1000;
/** Looked for a page at a time, back to that try; past this many read without reaching it, it cannot be told whether it was made. */
const LOOK_PAGE = 50;
const LOOK_MAX = 300;
/** How long a sent, left or withdrawn proposal stays on the page. */
const SHOWN_MS = 3 * 24 * 3600 * 1000;
/** The ones this process is sending now, and those it has queued to send (`<proposals file>|<id>`). */
const ACTIVE = new Set();
const QUEUED = new Set();
const mark = (file, id) => `${file}|${id}`;
let jobs = 0;

// ---- the store ----

/** Being sent by a process that runs and renews it (this one's own: while it sends it). */
const sendingNow = (p, file) => Boolean(p.sending) && (p.sending.pid === process.pid ? ACTIVE.has(mark(file, p.id)) : alive(p.sending.pid) && Date.now() - Date.parse(p.sending.at) < stuckMs());
/** Queued by a process that still has it in its queue: only that process's end, or its death, frees it (never its age). */
const queuedNow = (p, file) => Boolean(p.queued) && (p.queued.pid === process.pid ? QUEUED.has(mark(file, p.id)) || ACTIVE.has(mark(file, p.id)) : alive(p.queued.pid));
/** An unclear one: when it may be sent again (ISO), while that is still to come; else null. */
export function retryAt(p, at = Date.now()) {
  if (p.state !== "unsure" || !p.tried?.at) return null;
  const t = Date.parse(p.tried.at) + retryMs();
  return t > at ? new Date(t).toISOString() : null;
}

export class Proposals {
  constructor(id, name = "proposals.json") {
    this.file = path.join(dataDir(id), name);
  }
  /** The field of a change in the log that names what it came from. */
  get field() {
    return "proposal";
  }
  /** The proposals; one left "sending" by a process that is gone (or that stopped renewing it) is unsure: its answer never came. One queued by a process that is gone waits again. */
  load() {
    const v = readJson(this.file);
    const data = v && Array.isArray(v.list) ? { next: Number(v.next) || v.list.length + 1, list: v.list } : { next: 1, list: [] };
    for (const p of data.list) {
      if (p.state === "sending" && !sendingNow(p, this.file)) {
        Object.assign(p, { state: "unsure", sending: null, error: "No answer came from GitHub: the page's process ended, or stopped, while it was being sent. It may or may not have been made.", problem: { by: "lost", code: "no-answer" } });
        if (p.tried) p.tried.unclear ??= p.tried.at;
      }
      // Kept before `unclear` was: an unsure one's tries were unclear from the first.
      if (p.state === "unsure" && p.tried && !p.tried.unclear) p.tried.unclear = p.tried.first ?? p.tried.at;
      if (p.queued && !queuedNow(p, this.file)) p.queued = null;
      delete p.queuedAt;
    }
    return data;
  }
  save(v) {
    atomicWrite(this.file, JSON.stringify(v, null, 2));
  }
  /** Reads, lets `fn` change (it must not wait), writes: one step under the file's lock. `fn` returning false writes nothing. */
  change(fn) {
    return withLock(this.file, () => {
      const v = this.load();
      const r = fn(v);
      if (r !== false) this.save(v);
      return r;
    });
  }
  find(id) {
    return this.load().list.find((p) => p.id === id) ?? null;
  }
  get(id) {
    const p = this.find(id);
    if (!p) throw new Fail("NotFound", `no proposal ${id}`);
    return p;
  }
  update(id, fields) {
    return this.change((v) => {
      const p = v.list.find((x) => x.id === id);
      if (!p) throw new Fail("NotFound", `no proposal ${id}`);
      Object.assign(p, fields);
      return p;
    });
  }
}

// ---- words ----

const isRef = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v) && typeof v.proposal === "string";
const list = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === "" ? [] : [v]);
const words = (v) => list(v).map((x) => String(x).trim()).filter(Boolean);
const ci = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

/** The new issues an op of the kinds DIRECT names waits for: `{"proposal": …}` in a parent's `to`, a duplicate's `duplicateOf`, a blocker added. */
export function refsIn(op) {
  const out = [];
  if (!op || typeof op !== "object") return out;
  const take = (v) => isRef(v) && out.push(v.proposal);
  if (op.do === "parent") take(op.to);
  if (op.do === "close") take(op.duplicateOf ?? op.of);
  if (op.do === "blocked-by") list(op.add).forEach(take);
  return out;
}

/** `#12`, or `name#12` when the project has more than one repo. */
function refWord(snap, key) {
  if (isRef(key)) return `the new issue ${key.proposal}`;
  const item = snap.items?.[key];
  if (item) return shortRef(item, Object.keys(snap.repos ?? {}).length > 1);
  const [repo, n] = String(key).split("#");
  return Object.keys(snap.repos ?? {}).length > 1 ? `${repo.split("/")[1]}#${n}` : `#${n}`;
}

/** A change of the kinds DIRECT names, as proposed, in a few words. */
export function directWhat(snap, kind, op) {
  const signs = (add, remove, name = (x) => x) => [...list(add).map((x) => `+ ${name(x)}`), ...list(remove).map((x) => `− ${name(x)}`)].join(", ");
  const ref = (k) => refWord(snap, k);
  switch (kind) {
    case "label":
      return `label ${signs(op.add, op.remove)}`;
    case "assignee":
      return `assignee ${signs(op.add, op.remove)}`;
    case "milestone":
      return `milestone → ${op.to ?? "none"}`;
    case "type":
      return `type → ${op.to ?? "none"}`;
    case "parent":
      return `parent → ${op.to === null || op.to === undefined ? "none" : ref(op.to)}`;
    case "blocked-by":
      return `blocked by ${signs(op.add, op.remove, ref)}`;
    case "close": {
      const of = op.duplicateOf ?? op.of;
      const reason = op.reason ? String(op.reason).replace(/[_-]/g, " ") : of ? "duplicate" : null;
      return `close${reason ? ` · ${reason}` : ""}${of ? ` of ${ref(of)}` : ""}`;
    }
    case "reopen":
      return "reopen";
    case "field":
      return `${op.field} → ${op.to ?? "none"}`;
    case "add-to-project":
      return "add to the Project";
    case "archive":
      return "archive in the Project";
    case "unarchive":
      return "unarchive in the Project";
    default:
      return kind;
  }
}

/** Who a text mentions (`@login`, `@org/team`), so the page can say who GitHub will tell. Not in code. */
export function mentionsIn(...texts) {
  const out = [];
  for (const text of texts) {
    const bare = String(text ?? "").replace(/```[\s\S]*?(```|$)/g, " ").replace(/`[^`\n]*`/g, " ");
    for (const m of bare.matchAll(/(^|[^A-Za-z0-9_`/@.-])@([A-Za-z0-9](?:[A-Za-z0-9-]{0,38})(?:\/[A-Za-z0-9_.-]+)?)/g)) if (!out.includes(m[2])) out.push(m[2]);
  }
  return out;
}

function stable(v) {
  if (Array.isArray(v)) return v.map(stable);
  if (!v || typeof v !== "object") return v ?? null;
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])]));
}
/** What the person checks: worked out from what is sent each time, never taken from the file. */
export const revOf = (p) => shortHash(JSON.stringify(stable({ do: p.do, content: p.content, needs: p.needs ?? [] })));

// ---- what a proposal is, checked when it is kept ----

function titleOf(v, what) {
  const t = typeof v === "string" ? v.trim() : "";
  if (!t) throw new Fail("Invalid", `${what}: give title`);
  if (t.length > MAX_TITLE) throw new Fail("Invalid", `${what}: a title is at most ${MAX_TITLE} characters`);
  if (/[\r\n]/.test(t)) throw new Fail("Invalid", `${what}: a title is one line`);
  return t;
}
function bodyOf(v, what, required) {
  const b = typeof v === "string" ? v.replace(/\s+$/, "").replace(/^\s*\n/, "") : v === undefined || v === null ? "" : null;
  if (b === null) throw new Fail("Invalid", `${what}: body is text`);
  if (required && !b.trim()) throw new Fail("Invalid", `${what}: the body is empty`);
  if (b.length > MAX_BODY) throw new Fail("Invalid", `${what}: a body is at most ${MAX_BODY} characters`);
  return b;
}
const itemWord = (op) => (typeof op?.item === "string" || typeof op?.item === "number" ? String(op.item) : "");
function itemOf(snap, op, kinds, what) {
  const item = findItem(snap, itemWord(op));
  if (!item) throw new Fail("Invalid", `${itemWord(op) || "no item"} is not an item of this project (sync, or open its repo)`);
  if (!kinds.includes(item.kind)) throw new Fail("Invalid", `${what} does not apply to ${item.kind === "draft" ? "a draft" : item.kind === "pr" ? "a pull request" : "an issue"}`);
  if (item.repo && snap.repos?.[item.repo]?.archived) throw new Fail("Invalid", `${item.repo} is archived: GitHub lets nothing be written there`);
  return item;
}
/** A repo of the project a word names (`owner/name` or `name`); none: the only one. */
function repoIn(entry, snap, word, what) {
  const repos = entry.kind === "project" ? snap.project?.repos ?? [] : entry.repos;
  const w = typeof word === "string" ? word.trim() : "";
  const hit = w ? repos.find((r) => ci(r, w)) ?? repos.find((r) => ci(r.split("/")[1], w)) : repos.length === 1 ? repos[0] : null;
  if (!hit) throw new Fail("Invalid", w ? `${what}: ${w} is not a repo of this project (${repos.join(", ") || "none"})` : `${what}: give repo, one of ${repos.join(", ")}`);
  if (snap.repos?.[hit]?.archived) throw new Fail("Invalid", `${hit} is archived: GitHub lets nothing be written there`);
  return hit;
}
/** A day as GitHub's status update takes it (YYYY-MM-DD, a real day), or null when not given. */
function dayOf(v, what) {
  if (v === undefined || v === null || v === "") return null;
  const d = typeof v === "string" ? v.trim() : "";
  const at = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T00:00:00Z`) : null;
  if (!at || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== d) throw new Fail("Invalid", `${what} is a day: YYYY-MM-DD`);
  return d;
}
function needProject(entry, snap, what) {
  if (entry.kind !== "project" || !snap.project?.id) throw new Fail("Invalid", `${what}: this project is repos, not a GitHub Project`);
}
/** A Project's field and a value of it, in GitHub's names (as `field` takes them). */
function fieldValue(snap, name, value, what) {
  const f = (snap.project?.fields ?? []).find((x) => ci(x.name, name));
  if (!f) throw new Fail("Invalid", `${what}: the Project has no field ${name}`);
  if (value === null || value === "") throw new Fail("Invalid", `${what}: ${f.name} needs a value`);
  if (f.type === "single") {
    const o = f.options.find((x) => ci(x.name, value));
    if (!o) throw new Fail("Invalid", `${what}: ${f.name} has no option ${value} (${f.options.map((x) => x.name).join(", ")})`);
    return [f.name, o.name];
  }
  if (f.type === "iteration") {
    const it = f.iterations.find((x) => ci(x.title, value));
    if (!it) throw new Fail("Invalid", `${what}: ${f.name} has no iteration ${value}`);
    return [f.name, it.title];
  }
  if (f.type === "number") {
    if (!Number.isFinite(Number(value))) throw new Fail("Invalid", `${what}: ${f.name} is a number`);
    return [f.name, Number(value)];
  }
  if (f.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(String(value))) throw new Fail("Invalid", `${what}: ${f.name} is a date (YYYY-MM-DD)`);
  return [f.name, String(value)];
}
async function logins(c, v, what) {
  const out = [];
  for (const x of words(v)) {
    const login = x === "@me" ? meNow(c.snap) : x.replace(/^@/, "");
    try {
      await userId(c, login);
    } catch (e) {
      if (e instanceof Fail || (e instanceof GhError && e.kind === "notfound")) throw new Fail("Invalid", `${what}: no GitHub user ${login}`);
      throw e;
    }
    if (!out.includes(login)) out.push(login);
  }
  return out;
}

export const ITEM_TEXT = `query ItemText($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { isArchived item: issueOrPullRequest(number: $number) { __typename ... on Issue { id number title body state url } ... on PullRequest { id number title body state url } } } }`;
export const DRAFT_TEXT = `query DraftText($id: ID!) { node(id: $id) { ... on ProjectV2Item { id type content { __typename ... on DraftIssue { id title body } ... on Issue { id number url repository { nameWithOwner } } } } } }`;
export const LOOK_ISSUES = `query LookIssues($owner: String!, $name: String!, $login: String!, $cursor: String) { repository(owner: $owner, name: $name) { issues(first: ${LOOK_PAGE}, after: $cursor, orderBy: {field: CREATED_AT, direction: DESC}, filterBy: {createdBy: $login}) { pageInfo { hasNextPage endCursor } nodes { id number url title body createdAt author { login } } } } }`;
const COMMENTS_PAGE = `comments(last: ${LOOK_PAGE}, before: $cursor) { pageInfo { hasPreviousPage startCursor } nodes { id url body createdAt author { login } } }`;
export const LOOK_COMMENTS = `query LookComments($id: ID!, $cursor: String) { node(id: $id) { __typename ... on Issue { ${COMMENTS_PAGE} } ... on PullRequest { ${COMMENTS_PAGE} } } }`;
export const LOOK_DRAFTS = `query LookDrafts($id: ID!, $cursor: String) { node(id: $id) { ... on ProjectV2 { items(last: ${LOOK_PAGE}, before: $cursor) { pageInfo { hasPreviousPage startCursor } nodes { id type createdAt content { __typename ... on DraftIssue { id title body createdAt creator { login } } } } } } } }`;
export const LOOK_UPDATES = `query LookUpdates($id: ID!, $cursor: String) { node(id: $id) { ... on ProjectV2 { statusUpdates(first: ${LOOK_PAGE}, after: $cursor) { pageInfo { hasNextPage endCursor } nodes { id body status startDate targetDate createdAt creator { login } } } } } }`;
export const UPDATE_NOW = `query UpdateNow($id: ID!) { node(id: $id) { __typename ... on ProjectV2StatusUpdate { id body status startDate targetDate } } }`;
export const COMMENT_NOW = `query CommentNow($id: ID!) { node(id: $id) { __typename ... on IssueComment { id body } } }`;
export const DRAFT_WHOLE = `query DraftWhole($id: ID!) { node(id: $id) { ... on ProjectV2Item { id content { __typename ... on DraftIssue { id title body assignees(first: 20) { nodes { login } } } ... on Issue { id number url repository { nameWithOwner } } } ${FIELD_VALUES} } } }`;

/** A text as compared when it is looked for: GitHub keeps line ends as \n and may drop the spaces at a line's end. */
export const norm = (s) => String(s ?? "").replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").replace(/\s+$/, "");
const sameText = (a, b) => norm(a) === norm(b);
/** The login this call goes as (the project's account): what is said is said as them. */
function me(c) {
  const login = meNow(c.snap);
  if (!login) throw new Fail("Invalid", "who is logged in to gh is not known yet: read the project again, then send it");
  return login;
}
/** The account a try goes as, as it is kept on the proposal: {host, login, via?}. */
function tryAs() {
  const a = current();
  return a?.login ? { host: a.host, login: a.login, ...(a.via ? { via: a.via } : {}) } : null;
}
/** Who an unclear try went as: what it made is theirs (kept from before this was kept: the account the call goes as). */
const lookAs = (c, p) => p.tried?.unclearAs?.login ?? me(c);

/**
 * Reads back a page at a time (`read(cursor)` → {nodes, times, more, next})
 * until it reaches what was made before `from` (less SKEW_MS), or the
 * start: every node read. `ordered`: the pages come newest first, each
 * node older than the one before (issues, comments), and one older node
 * ends it; else (a Project's items, in the order they are placed) a whole
 * page older does. Past LOOK_MAX read without reaching it: Fail with
 * `look: "too-far"` (it cannot be told whether it was made).
 */
async function lookBack(read, from, { ordered = true } = {}) {
  const since = Date.parse(from) - SKEW_MS;
  const older = (t) => Boolean(t) && Date.parse(t) < since;
  const out = [];
  let cursor = null;
  for (;;) {
    const page = await read(cursor);
    out.push(...page.nodes);
    if ((ordered ? page.times.some(older) : page.times.length > 0 && page.times.every(older)) || !page.more) return out;
    if (out.length >= LOOK_MAX) throw new Fail("Invalid", `${out.length} of the person's were made since it was sent, and it was not looked for further back`, { look: "too-far" });
    cursor = page.next;
  }
}

/** An issue's or a pull request's title and body as GitHub has them now: {id, kind, title, body, state, url, archived}, or null when it is gone. */
async function readText(key) {
  const [repo, n] = key.split("#");
  const [owner, name] = repo.split("/");
  let d;
  try {
    d = await graphql(ITEM_TEXT, { owner, name, number: Number(n) });
  } catch (e) {
    if (e instanceof GhError && e.kind === "notfound") return null;
    throw e;
  }
  const x = d.repository?.item;
  return x ? { id: x.id, kind: x.__typename === "PullRequest" ? "pr" : "issue", number: x.number, title: x.title, body: x.body ?? "", state: x.state, url: x.url, archived: d.repository.isArchived === true } : null;
}
/** A draft item's title and body now: {itemId, draftId, title, body}, {issue} once it became one, or null when it is gone. */
async function readDraft(itemId) {
  let d;
  try {
    d = await graphql(DRAFT_TEXT, { id: itemId });
  } catch (e) {
    if (e instanceof GhError && e.kind === "notfound") return null;
    throw e;
  }
  const n = d.node;
  if (!n?.content) return null;
  if (n.content.__typename === "Issue") return { itemId: n.id, issue: { id: n.content.id, number: n.content.number, url: n.content.url, key: keyOf(n.content.repository.nameWithOwner, n.content.number) } };
  return { itemId: n.id, draftId: n.content.id, title: n.content.title, body: n.content.body ?? "" };
}

/**
 * What one op proposes, in the form it is sent: {content, target, what,
 * texts (what GitHub shows to others), repo}. `ref` turns a `{"proposal":
 * …}` into the proposal it names (and keeps it in `needs`). Throws Fail
 * ("Invalid") with why it cannot be.
 */
async function prepare(c, entry, x, ref) {
  const { snap } = c;
  const { kind, op } = x;
  // What cannot be taken back: kept as a proposal like the rest, sent only by its own button.
  if (OWN[kind]) return OWN[kind].prepare(c, entry, op);
  const pinned = (v, what) => {
    if (isRef(v)) return ref(v);
    const item = findItem(snap, String(v ?? ""));
    if (!item || item.kind !== "issue") throw new Fail("Invalid", `${what}: ${v} is not an issue of this project`);
    return item.key;
  };
  if (kind === "comment") {
    const item = itemOf(snap, op, ["issue", "pr"], "comment");
    const body = bodyOf(op.body ?? op.text, "comment", true);
    return { content: { item: item.key, body }, target: { key: item.key, title: item.title }, what: `comment on ${refWord(snap, item.key)}`, texts: [body], repo: item.repo };
  }
  if (kind === "new-issue") {
    const repo = repoIn(entry, snap, op.repo, "new-issue");
    const title = titleOf(op.title, "new-issue");
    const body = bodyOf(op.body, "new-issue", true);
    const ids = await repoIds(c, repo);
    if (ids.archived) throw new Fail("Invalid", `${repo} is archived: GitHub lets nothing be written there`);
    const labels = words(op.labels).map((l) => ids.labels.find((x) => ci(x.name, l))?.name ?? (() => { throw new Fail("Invalid", `new-issue: no label ${l} in ${repo} (making a label is not a change made from here)`); })());
    const assignees = await logins(c, op.assignees, "new-issue");
    let milestone = null;
    if (op.milestone !== undefined && op.milestone !== null && op.milestone !== "") {
      const m = ids.milestones.find((x) => ci(x.title, op.milestone) || String(x.number) === String(op.milestone));
      if (!m) throw new Fail("Invalid", `new-issue: no milestone ${op.milestone} in ${repo}`);
      milestone = m.title;
    }
    let type = null;
    if (op.type !== undefined && op.type !== null && op.type !== "") {
      need("issueTypes");
      const t = ids.types.find((x) => ci(x.name, op.type));
      if (!t) throw new Fail("Invalid", `new-issue: no issue type ${op.type} in ${repo}`);
      type = t.name;
    }
    const parent = op.parent === undefined || op.parent === null || op.parent === "" ? null : pinned(op.parent, "new-issue: parent");
    const blockedBy = list(op.blockedBy ?? op["blocked-by"]).map((b) => pinned(b, "new-issue: blockedBy"));
    if (parent) need("subIssues");
    if (blockedBy.length) need("blockedBy");
    const project = op.project === true;
    if (project) needProject(entry, snap, "new-issue: project");
    let fields = null;
    if (op.fields !== undefined && op.fields !== null) {
      if (typeof op.fields !== "object" || Array.isArray(op.fields)) throw new Fail("Invalid", 'new-issue: fields is {"Status": "Todo", …}');
      if (!project) throw new Fail("Invalid", 'new-issue: fields are a Project\'s: give "project": true too');
      fields = Object.fromEntries(Object.entries(op.fields).map(([k, v]) => fieldValue(snap, k, v, "new-issue")));
    }
    const content = { repo, title, body, labels, assignees, milestone, type, parent, blockedBy, project, fields };
    return { content, target: { repo, title }, what: `new issue in ${repo.split("/")[1]}: "${title}"`, texts: [title, body], repo };
  }
  if (kind === "edit") {
    const item = itemOf(snap, op, ["issue", "pr"], "edit");
    if (op.title === undefined && op.body === undefined) throw new Fail("Invalid", "edit: give title, body or both");
    const title = op.title === undefined ? undefined : titleOf(op.title, "edit");
    const body = op.body === undefined ? undefined : bodyOf(op.body, "edit", true);
    const cur = await readText(item.key);
    if (!cur) throw new Fail("Invalid", `${item.key} is not on GitHub (any more)`);
    const content = { item: item.key, before: { title: cur.title, body: cur.body } };
    if (title !== undefined && title !== cur.title) content.title = title;
    if (body !== undefined && body !== cur.body) content.body = body;
    if (!("title" in content) && !("body" in content)) throw new Fail("Invalid", `${refWord(snap, item.key)}: its title and body are so already`);
    const parts = ["title", "body"].filter((k) => k in content);
    return { content, target: { key: item.key, title: item.title }, what: `edit ${refWord(snap, item.key)}: ${parts.join(" and ")}`, texts: parts.map((k) => content[k]), repo: item.repo };
  }
  if (kind === "status-update") {
    needProject(entry, snap, "status-update");
    need("statusUpdates");
    const status = op.status === undefined || op.status === null || op.status === "" ? null : String(op.status).trim().toLowerCase().replace(/[\s_]+/g, "-");
    if (status !== null && !UPDATE_STATUS.includes(status)) throw new Fail("Invalid", `status-update: status is one of ${UPDATE_STATUS.join(", ")} (or left out)`);
    const body = bodyOf(op.body, "status-update", true);
    const start = dayOf(op.start ?? op.startDate, "status-update: start");
    const target = dayOf(op.target ?? op.targetDate, "status-update: target");
    // GitHub takes a start after the target (measured); it is not proposed so.
    if (start && target && start > target) throw new Fail("Invalid", `status-update: start ${start} is after target ${target}`);
    const content = { status, body, start, target };
    return { content, target: { title: snap.project.title }, what: `status update${status ? `: ${status.replace(/-/g, " ")}` : ""}`, texts: [body], project: true };
  }
  if (kind === "draft") {
    needProject(entry, snap, "draft");
    const title = titleOf(op.title, "draft");
    const body = bodyOf(op.body, "draft", false);
    const assignees = await logins(c, op.assignees, "draft");
    return { content: { title, body, assignees }, target: { title }, what: `new draft: "${title}"`, texts: [title, body], project: true };
  }
  if (kind === "draft-edit") {
    needProject(entry, snap, "draft-edit");
    const item = itemOf(snap, op, ["draft"], "draft-edit");
    if (op.title === undefined && op.body === undefined) throw new Fail("Invalid", "draft-edit: give title, body or both");
    const title = op.title === undefined ? undefined : titleOf(op.title, "draft-edit");
    const body = op.body === undefined ? undefined : bodyOf(op.body, "draft-edit", false);
    const cur = await readDraft(item.key.slice("draft:".length));
    if (!cur || cur.issue) throw new Fail("Invalid", `${item.title}: the draft is no longer in the Project`);
    const content = { item: item.key, before: { title: cur.title, body: cur.body } };
    if (title !== undefined && title !== cur.title) content.title = title;
    if (body !== undefined && body !== cur.body) content.body = body;
    if (!("title" in content) && !("body" in content)) throw new Fail("Invalid", "draft-edit: its title and body are so already");
    const parts = ["title", "body"].filter((k) => k in content);
    return { content, target: { key: item.key, title: item.title }, what: `edit the draft: ${parts.join(" and ")}`, texts: parts.map((k) => content[k]), project: true };
  }
  if (kind === "draft-to-issue") {
    needProject(entry, snap, "draft-to-issue");
    const item = itemOf(snap, op, ["draft"], "draft-to-issue");
    const repo = repoIn(entry, snap, op.repo, "draft-to-issue");
    const ids = await repoIds(c, repo);
    if (ids.archived) throw new Fail("Invalid", `${repo} is archived: GitHub lets nothing be written there`);
    return { content: { item: item.key, repo }, target: { key: item.key, title: item.title, repo }, what: `turn the draft into an issue of ${repo.split("/")[1]}`, texts: [item.title], repo };
  }
  // A change of the kinds DIRECT names, proposed: put in GitHub's names now, or (when it names a new issue proposed with it) checked in its other parts and kept as given.
  const item = x.item;
  const waits = refsIn(op);
  if (!waits.length) {
    const ready = await KINDS[kind].prepare(c, op, item);
    return { content: { item: item.key, op: ready }, target: { key: item.key, title: item.title }, what: `${refWord(snap, item.key)} · ${directWhat(snap, kind, ready)}`, texts: [], repo: item.repo };
  }
  let ready;
  need({ parent: "subIssues", close: "duplicate", "blocked-by": "blockedBy" }[kind] ?? "");
  if (kind === "parent") {
    if (item.kind !== "issue") throw new Fail("Invalid", "parent does not apply to a pull request");
    ready = { do: "parent", to: ref(op.to) };
  } else if (kind === "close") {
    if (item.kind !== "issue") throw new Fail("Invalid", "close as a duplicate: only an issue is a duplicate");
    const reason = String(op.reason ?? "duplicate").toLowerCase();
    if (reason !== "duplicate") throw new Fail("Invalid", 'close: duplicateOf names a new issue, so the reason is "duplicate"');
    ready = { do: "close", reason: "duplicate", duplicateOf: ref(op.duplicateOf ?? op.of) };
  } else if (kind === "blocked-by") {
    if (item.kind !== "issue") throw new Fail("Invalid", "blocked-by does not apply to a pull request");
    const add = list(op.add).map((b) => pinned(b, "blocked-by"));
    const remove = list(op.remove).map((b) => {
      if (isRef(b)) throw new Fail("Invalid", "blocked-by: a new issue blocks nothing yet, so it is not removed");
      return pinned(b, "blocked-by");
    });
    ready = { do: "blocked-by", add, remove };
  } else throw new Fail("Invalid", `${kind}: only parent, duplicateOf and blocked-by may name a proposed new issue`);
  return { content: { item: item.key, op: ready }, target: { key: item.key, title: item.title }, what: `${refWord(snap, item.key)} · ${directWhat(snap, kind, ready)}`, texts: [], repo: item.repo };
}

/** The first thing the person said in a comment: shown above what was proposed for it. */
const saidIn = (thread) => {
  const m = thread?.messages?.find((x) => x.from === "user");
  return m ? m.text.slice(0, 300) : null;
};

/** The proposals `id` waits for, through what they wait for: the way back to `id` when there is one (a loop), else null. */
function loopTo(list, id, needs) {
  const byId = new Map(list.map((p) => [p.id, p]));
  const walk = (at, path, seen) => {
    if (at === id) return path;
    if (seen.has(at)) return null;
    seen.add(at);
    for (const n of byId.get(at)?.needs ?? []) {
      const got = walk(n, [...path, n], seen);
      if (got) return got;
    }
    return null;
  };
  for (const n of needs) {
    const got = walk(n, [n], new Set());
    if (got) return got;
  }
  return null;
}

/** One a `replaces` may change: waiting and not applied, or turned down before it was ever sent (a check, such as a stale edit). */
function replaceable(list, x) {
  const p = list.find((y) => y.id === x.op.replaces);
  if (!p) throw new Fail("Invalid", `replaces: no proposal ${x.op.replaces}`);
  if (p.queued || p.state === "sending") throw new Fail("Invalid", `replaces: ${p.id} is being sent, and is not changed now`);
  if (!(p.state === "waiting" || (p.state === "failed" && !p.tried))) throw new Fail("Invalid", `replaces: ${p.id} is ${p.state}${p.tried ? " after it was sent" : ""}, and only one that waits changes`);
  if (p.do !== x.kind) throw new Fail("Invalid", `replaces: ${p.id} is a "${p.do}", not a "${x.kind}"`);
  return p;
}

/** A proposal another names by its id, as it is kept now. */
function named(list, name) {
  const p = list.find((y) => y.id === name);
  if (!p || p.do !== "new-issue") throw new Fail("Invalid", `{"proposal": "${name}"} is no proposed new issue`);
  if (!["waiting", "failed", "unsure", "sending", "sent"].includes(p.state)) throw new Fail("Invalid", `{"proposal": "${name}"} is ${p.state}`);
  return p;
}

/**
 * Keeps what a batch of `apply` proposes (`proposed`: {i, op, kind, item?,
 * why?, reason?} in the order of the batch), or withdraws what it names.
 * Answers {waiting, refused, withdrawn}. GitHub is asked first (prepare);
 * then, in one step under the file's lock, what it names and replaces is
 * read and checked again, and the proposal written: never a copy read
 * before GitHub answered.
 */
export async function propose(c, entry, store, proposed, { scope, refs, by }) {
  const out = { waiting: [], refused: [], withdrawn: [] };
  const made = new Map(); // an op's index → the proposal it made
  const batch = crypto.randomBytes(4).toString("hex");
  for (const x of proposed) {
    try {
      if (x.kind === "withdraw") {
        out.withdrawn.push(
          store.change((v) => {
            const p = v.list.find((y) => y.id === x.op?.proposal);
            if (!p) throw new Fail("Invalid", `withdraw: no proposal ${x.op?.proposal ?? "(give proposal)"}`);
            if (p.queued || p.state === "sending") throw new Fail("Invalid", `withdraw: ${p.id} is being sent, and is not taken back now`);
            if (!(p.state === "waiting" || (p.state === "failed" && !p.tried))) throw new Fail("Invalid", `withdraw: ${p.id} is ${p.state}, and only one that waits is taken back`);
            Object.assign(p, { state: "withdrawn", withdrawn: { at: now(), for: scope.for } });
            const after = v.list.filter((y) => y.state === "waiting" && (y.needs ?? []).includes(p.id)).map((y) => y.id);
            return { op: x.i, proposal: p.id, what: p.what, ...(after.length ? { waitingOnIt: after, note: `${after.join(", ")} wait for it and cannot be sent now: withdraw or replace them too` } : {}) };
          }),
        );
        continue;
      }
      const needs = [];
      const byId = [];
      const ref = (r) => {
        const name = r.proposal;
        if (refs.has(name)) {
          const at = refs.get(name);
          if (at >= x.i) throw new Fail("Invalid", `{"proposal": "${name}"} names op ${at}, which comes after this one: name a new issue proposed before it`);
          if (!made.has(at)) throw new Fail("Invalid", `it waits for op ${at} ("${name}"), which was refused`);
          if (!needs.includes(made.get(at))) needs.push(made.get(at));
          return { proposal: made.get(at) };
        }
        if (/^p\d+$/.test(name)) {
          const p = named(store.load().list, name);
          byId.push(name);
          if (p.state !== "sent" && !needs.includes(name)) needs.push(name);
          return { proposal: name };
        }
        throw new Fail("Invalid", `{"proposal": "${name}"}: no new-issue before it in this batch has that "ref", and it is no proposal's id`);
      };
      // Refused before GitHub is asked, when it already cannot be.
      if (x.op.replaces !== undefined) replaceable(store.load().list, x);
      const got = await prepare(c, entry, x, ref);
      const publicTo = got.project ? c.snap.project?.public === true : c.snap.repos?.[got.repo]?.private === false;
      const fields = { content: got.content, needs, what: got.what, target: got.target, public: publicTo, mentions: mentionsIn(...got.texts) };
      const p = store.change((v) => {
        for (const name of byId) named(v.list, name);
        let p;
        if (x.op.replaces !== undefined) {
          p = replaceable(v.list, x);
          if (needs.includes(p.id)) throw new Fail("Invalid", `replaces: ${p.id} would wait for itself`);
          const loop = loopTo(v.list, p.id, needs);
          if (loop) throw new Fail("Invalid", `replaces: ${p.id} would wait for itself, through ${loop.join(" → ")}: two new issues cannot each wait for the other`);
          Object.assign(p, fields, { state: "waiting", why: x.why ?? p.why ?? null, reason: x.reason ?? p.reason ?? null, revised: { at: now(), for: scope.for, n: (p.revised?.n ?? 0) + 1 }, error: null, note: null, problem: null, stale: false });
        } else {
          p = { id: `p${v.next}`, at: now(), by, batch, for: scope.for, said: saidIn(scope.thread), do: x.kind, ...fields, why: x.why ?? null, reason: x.reason ?? null, state: "waiting" };
          v.next += 1;
          v.list.push(p);
        }
        p.rev = revOf(p);
        return p;
      });
      made.set(x.i, p.id);
      out.waiting.push({ op: x.i, proposal: p.id, do: x.kind, ...(p.target.key ? { item: p.target.key } : {}), ...(p.content.repo ? { repo: p.content.repo } : {}), what: p.what, ...(p.why ? { why: p.why } : {}), ...(needs.length ? { after: needs } : {}), ...(x.op.replaces ? { replaced: true } : {}) });
    } catch (e) {
      if (e instanceof Fail && (e.code === "Invalid" || e.code === "NotFound" || e.code === "Busy")) out.refused.push({ i: x.i, op: x.op, why: e.message });
      else if (e instanceof GhError) out.refused.push({ i: x.i, op: x.op, why: `GitHub could not be read to check it: ${e.message}` });
      else throw e;
    }
  }
  return out;
}

// ---- sending, from the page ----

/** A proposal's content with each `{"proposal": …}` it names turned into what that one made; the snapshot holds a stand-in of each new issue, for the changes to find. */
function resolved(c, store, content) {
  const swap = (v) => {
    if (!isRef(v)) return v;
    const p = store.get(v.proposal);
    const m = p.sent?.made;
    if (p.state !== "sent" || !m?.key) throw new Fail("Invalid", `${v.proposal} was not made`);
    if (!c.snap.items[m.key]) c.snap.items[m.key] = { key: m.key, kind: "issue", repo: m.repo, number: m.number, id: m.id, url: m.url, title: m.title, state: "open", labels: [], assignees: [], milestone: null };
    return m.key;
  };
  const out = { ...content };
  if ("parent" in out) out.parent = swap(out.parent);
  if (Array.isArray(out.blockedBy)) out.blockedBy = out.blockedBy.map(swap);
  if (out.op) {
    const op = { ...out.op };
    if ("to" in op) op.to = swap(op.to);
    if ("duplicateOf" in op) op.duplicateOf = swap(op.duplicateOf);
    if (Array.isArray(op.add)) op.add = op.add.map(swap);
    out.op = op;
  }
  return out;
}

const lostOrNot = (e) => e instanceof GhError && e.kind === "lost";
/** When it was first sent. */
const firstTry = (p) => p.tried?.first ?? p.tried?.at ?? null;
/** Made when that try was sent or after (`from`: when it was sent; the two clocks may differ a little). */
const after = (iso, from) => Date.parse(iso) >= Date.parse(from ?? 0) - SKEW_MS;

/** What other changes in the log made, of the kind looked for: a comment, issue or draft one of them made is not this one's. */
function claimedBy(entry, p) {
  const out = new Set();
  for (const ch of new Changes(entry.id).load().list) {
    if (ch.proposal === p.id || !ch.made) continue;
    if (p.do === "comment" && ch.do === "comment" && ch.made.commentId) out.add(ch.made.commentId);
    if (p.do === "new-issue" && (ch.do === "new-issue" || ch.do === "draft-to-issue") && ch.made.id) out.add(ch.made.id);
    if (p.do === "draft" && ch.do === "draft" && ch.made.itemId) out.add(ch.made.itemId);
    if (p.do === "review" && ch.do === "review" && ch.made.reviewId) out.add(ch.made.reviewId);
    if (p.do === "status-update" && ch.do === "status-update" && ch.made.statusId) out.add(ch.made.statusId);
  }
  return out;
}
/** The change this proposal (or mark: `store.field`) recorded already, if any (its process ended after recording it, before it was marked sent). */
const recordOf = (entry, store, id) => new Changes(entry.id).load().list.find((ch) => ch[store.field] === id && !ch.undoOf) ?? null;
/** What sends a kind said in the person's name, or one that cannot be taken back; none for the changes that can be undone. */
const saidOf = (kind) => SAID[kind] ?? OWN[kind] ?? null;
/** Looks for what an unclear try of it may have made: made after that try, by the person, not another change's. */
const lookFor = (c, entry, p, x) => saidOf(p.do).look(c, p, x, { from: p.tried.unclear, claimed: claimedBy(entry, p), login: lookAs(c, p) });
/** Why a look did not tell: {by: "lost", code: "too-far" | "look-failed"}. */
const lookProblem = (e) => ({ by: "lost", code: e?.look === "too-far" ? "too-far" : "look-failed" });
const projectId = (c) => {
  if (!c.snap.project?.id) throw new Fail("Invalid", "this project is no longer a GitHub Project");
  return c.snap.project.id;
};

/**
 * Each kind said in the person's name: `check` (read again before: the
 * target is there, its repo not archived, an edit's text as it was when
 * proposed), `send` (one request for what is said; what follows, such as
 * adding a new issue to the Project, after it), `look` (after an answer was
 * lost: what was made, found on GitHub, or null).
 */
const SAID = {
  comment: {
    async check(c, p, x) {
      const cur = await readText(x.item);
      if (!cur) throw new Fail("Invalid", `${refWord(c.snap, x.item)} is not on GitHub any more`, { hold: "gone" });
      if (cur.archived) throw new Fail("Invalid", `${x.item.split("#")[0]} is archived now: GitHub lets nothing be written there`, { hold: "archived" });
      x.subject = cur.id;
    },
    async send(c, p, x) {
      const d = await ghChange("mutation AddComment($input: AddCommentInput!) { addComment(input: $input) { commentEdge { node { id url body createdAt } } } }", { input: { subjectId: x.subject, body: x.body } });
      const n = d.addComment?.commentEdge?.node;
      return { commentId: n?.id ?? null, url: n?.url ?? null, subject: x.item, body: x.body };
    },
    async look(c, p, x, { from, claimed, login }) {
      if (!x.subject) await SAID.comment.check(c, p, x);
      const nodes = await lookBack(async (cursor) => {
        const d = await graphql(LOOK_COMMENTS, { id: x.subject, cursor });
        const got = d.node?.comments;
        const nodes = (got?.nodes ?? []).slice().reverse();
        return { nodes, times: nodes.map((n) => n.createdAt), more: got?.pageInfo?.hasPreviousPage === true, next: got?.pageInfo?.startCursor ?? null };
      }, from);
      const hit = nodes.filter((n) => n.author?.login === login && sameText(n.body, x.body) && after(n.createdAt, from) && !claimed.has(n.id)).at(-1);
      return hit ? { commentId: hit.id, url: hit.url, subject: x.item, body: x.body } : null;
    },
    what: (c, p) => `comment on ${refWord(c.snap, p.content.item)}`,
  },
  "new-issue": {
    /** The repo is there and not archived, and every name it gives still is: GitHub's ids, worked out before anything is sent. */
    async check(c, p, x) {
      const ids = await repoIds(c, x.repo);
      if (ids.archived) throw new Fail("Invalid", `${x.repo} is archived now: GitHub lets nothing be written there`, { hold: "archived" });
      x.ids = ids;
      const missing = (what) => new Fail("Invalid", `no ${what} in ${x.repo} any more`, { hold: "missing" });
      const input = { repositoryId: ids.id, title: x.title, body: x.body };
      if (x.labels?.length) input.labelIds = x.labels.map((l) => ids.labels.find((y) => y.name === l)?.id ?? (() => { throw missing(`label ${l}`); })());
      if (x.assignees?.length) {
        try {
          input.assigneeIds = await Promise.all(x.assignees.map((l) => userId(c, l)));
        } catch (e) {
          if (e instanceof Fail || (e instanceof GhError && e.kind === "notfound")) throw new Fail("Invalid", `one of ${x.assignees.join(", ")} is no GitHub user any more`, { hold: "missing" });
          throw e;
        }
      }
      if (x.milestone) input.milestoneId = ids.milestones.find((m) => m.title === x.milestone)?.id ?? (() => { throw missing(`milestone ${x.milestone}`); })();
      if (x.type) input.issueTypeId = ids.types.find((t) => t.name === x.type)?.id ?? (() => { throw missing(`issue type ${x.type}`); })();
      if (x.parent) {
        try {
          input.parentIssueId = await idOf(c, x.parent);
        } catch (e) {
          if (e instanceof Fail || (e instanceof GhError && e.kind === "notfound")) throw new Fail("Invalid", `its parent ${refWord(c.snap, x.parent)} is not on GitHub any more`, { hold: "gone" });
          throw e;
        }
      }
      x.input = input;
    },
    async send(c, p, x) {
      const d = await ghChange("mutation CreateIssue($input: CreateIssueInput!) { createIssue(input: $input) { issue { id number url title } } }", { input: x.input });
      const n = d.createIssue?.issue;
      const made = { id: n.id, number: n.number, url: n.url, key: keyOf(x.repo, n.number), repo: x.repo, title: x.title, body: x.body };
      await SAID["new-issue"].follow(c, p, x, made);
      return made;
    },
    /** After the issue is made: into the Project with its fields, and its blockers. What fails here is said (`partial`); the issue stays made. */
    async follow(c, p, x, made) {
      const missed = [];
      if (x.project) {
        try {
          const r = await mutate("addProjectV2ItemById", { projectId: projectId(c), contentId: made.id });
          made.itemId = r?.item?.id ?? null;
          for (const [name, value] of Object.entries(x.fields ?? {})) {
            const f = c.snap.project.fields.find((y) => y.name === name);
            const v = f?.type === "single" ? { singleSelectOptionId: f.options.find((o) => o.name === value)?.id } : f?.type === "iteration" ? { iterationId: f.iterations.find((y) => y.title === value)?.id } : f?.type === "number" ? { number: Number(value) } : f?.type === "date" ? { date: value } : { text: String(value) };
            try {
              if (!f) throw new Fail("Invalid", `the Project has no field ${name} any more`);
              await mutate("updateProjectV2ItemFieldValue", { projectId: projectId(c), itemId: made.itemId, fieldId: f.id, value: v });
            } catch (e) {
              if (!(e instanceof GhError || e instanceof Fail)) throw e;
              missed.push(`${name} not set: ${e.message}`);
            }
          }
        } catch (e) {
          if (!(e instanceof GhError || e instanceof Fail)) throw e;
          missed.push(`not added to the Project: ${e.message}`);
        }
      }
      for (const b of x.blockedBy ?? []) {
        try {
          await mutate("addBlockedBy", { issueId: made.id, blockingIssueId: await idOf(c, b) });
        } catch (e) {
          if (!(e instanceof GhError || e instanceof Fail)) throw e;
          missed.push(`not blocked by ${refWord(c.snap, b)}: ${e.message}`);
        }
      }
      if (missed.length) made.partial = missed.join("; ");
    },
    async look(c, p, x, { from, claimed, login }) {
      const [owner, name] = x.repo.split("/");
      const nodes = await lookBack(async (cursor) => {
        const d = await graphql(LOOK_ISSUES, { owner, name, login, cursor });
        const got = d.repository?.issues;
        const nodes = got?.nodes ?? [];
        return { nodes, times: nodes.map((n) => n.createdAt), more: got?.pageInfo?.hasNextPage === true, next: got?.pageInfo?.endCursor ?? null };
      }, from);
      const hit = nodes.filter((n) => n.author?.login === login && sameText(n.title, x.title) && sameText(n.body, x.body) && after(n.createdAt, from) && !claimed.has(n.id)).at(-1);
      if (!hit) return null;
      const made = { id: hit.id, number: hit.number, url: hit.url, key: keyOf(x.repo, hit.number), repo: x.repo, title: x.title, body: x.body };
      await SAID["new-issue"].follow(c, p, x, made);
      return made;
    },
  },
  edit: {
    async check(c, p, x) {
      const cur = await readText(x.item);
      if (!cur) throw new Fail("Invalid", `${refWord(c.snap, x.item)} is not on GitHub any more`, { hold: "gone" });
      if (cur.archived) throw new Fail("Invalid", `${x.item.split("#")[0]} is archived now: GitHub lets nothing be written there`, { hold: "archived" });
      if (!sameText(cur.title, x.before.title) || !sameText(cur.body, x.before.body)) throw new Fail("Invalid", `${refWord(c.snap, x.item)} was edited on GitHub since this was proposed (its ${!sameText(cur.title, x.before.title) ? "title" : "body"} is not what it was): not sent. Ask the agent to propose it again from the text it has now`, { stale: true, hold: "stale" });
      x.node = cur;
    },
    async send(c, p, x) {
      const input = { ...(x.title !== undefined ? { title: x.title } : {}), ...(x.body !== undefined ? { body: x.body } : {}) };
      if (x.node.kind === "pr") await ghChange("mutation UpdatePullRequestText($input: UpdatePullRequestInput!) { updatePullRequest(input: $input) { pullRequest { id title body } } }", { input: { pullRequestId: x.node.id, ...input } });
      else await ghChange("mutation UpdateIssueText($input: UpdateIssueInput!) { updateIssue(input: $input) { issue { id title body } } }", { input: { id: x.node.id, ...input } });
      return { id: x.node.id, kind: x.node.kind, url: x.node.url, before: Object.fromEntries(Object.keys(input).map((k) => [k, x.before[k]])), after: input };
    },
    async look(c, p, x) {
      const cur = await readText(x.item);
      if (!cur) return null;
      const input = { ...(x.title !== undefined ? { title: x.title } : {}), ...(x.body !== undefined ? { body: x.body } : {}) };
      if (Object.entries(input).some(([k, v]) => !sameText(cur[k], v))) return null;
      return { id: cur.id, kind: cur.kind, url: cur.url, before: Object.fromEntries(Object.keys(input).map((k) => [k, x.before[k]])), after: input };
    },
  },
  draft: {
    async check(c, p, x) {
      projectId(c);
      if (x.assignees?.length) {
        try {
          x.assigneeIds = await Promise.all(x.assignees.map((l) => userId(c, l)));
        } catch (e) {
          if (e instanceof Fail || (e instanceof GhError && e.kind === "notfound")) throw new Fail("Invalid", `one of ${x.assignees.join(", ")} is no GitHub user any more`, { hold: "missing" });
          throw e;
        }
      }
    },
    async send(c, p, x) {
      const input = { projectId: projectId(c), title: x.title, ...(x.body ? { body: x.body } : {}) };
      if (x.assigneeIds?.length) input.assigneeIds = x.assigneeIds;
      const d = await ghChange("mutation AddDraft($input: AddProjectV2DraftIssueInput!) { addProjectV2DraftIssue(input: $input) { projectItem { id content { ... on DraftIssue { id } } } } }", { input });
      const it = d.addProjectV2DraftIssue?.projectItem;
      return { itemId: it?.id ?? null, draftId: it?.content?.id ?? null, key: `draft:${it?.id}`, title: x.title, body: x.body, assignees: x.assignees ?? [] };
    },
    async look(c, p, x, { from, claimed, login }) {
      const nodes = await lookBack(
        async (cursor) => {
          const d = await graphql(LOOK_DRAFTS, { id: projectId(c), cursor });
          const got = d.node?.items;
          const nodes = (got?.nodes ?? []).slice().reverse();
          return { nodes, times: nodes.map((n) => n.createdAt ?? n.content?.createdAt ?? null), more: got?.pageInfo?.hasPreviousPage === true, next: got?.pageInfo?.startCursor ?? null };
        },
        from,
        { ordered: false },
      );
      // Only a draft the person made, after that try, that no other change made: one made by another, or with no maker or time, is not it.
      const hit = nodes.filter((n) => n.content?.__typename === "DraftIssue" && n.content.creator?.login === login && n.content.createdAt && after(n.content.createdAt, from) && !claimed.has(n.id) && sameText(n.content.title, x.title) && sameText(n.content.body, x.body)).at(-1);
      return hit ? { itemId: hit.id, draftId: hit.content.id, key: `draft:${hit.id}`, title: x.title, body: x.body, assignees: x.assignees ?? [] } : null;
    },
  },
  "draft-edit": {
    async check(c, p, x) {
      const cur = await readDraft(x.item.slice("draft:".length));
      if (!cur || cur.issue) throw new Fail("Invalid", "the draft is no longer in the Project (or it became an issue)", { hold: "gone" });
      if (!sameText(cur.title, x.before.title) || !sameText(cur.body, x.before.body)) throw new Fail("Invalid", `the draft was edited since this was proposed (its ${!sameText(cur.title, x.before.title) ? "title" : "body"} is not what it was): not sent. Ask the agent to propose it again from the text it has now`, { stale: true, hold: "stale" });
      x.node = cur;
    },
    async send(c, p, x) {
      const input = { ...(x.title !== undefined ? { title: x.title } : {}), ...(x.body !== undefined ? { body: x.body } : {}) };
      await ghChange("mutation UpdateDraft($input: UpdateProjectV2DraftIssueInput!) { updateProjectV2DraftIssue(input: $input) { draftIssue { id title body } } }", { input: { draftIssueId: x.node.draftId, ...input } });
      return { itemId: x.node.itemId, draftId: x.node.draftId, before: Object.fromEntries(Object.keys(input).map((k) => [k, x.before[k]])), after: input };
    },
    async look(c, p, x) {
      const cur = await readDraft(x.item.slice("draft:".length));
      const input = { ...(x.title !== undefined ? { title: x.title } : {}), ...(x.body !== undefined ? { body: x.body } : {}) };
      if (!cur || cur.issue || Object.entries(input).some(([k, v]) => !sameText(cur[k], v))) return null;
      return { itemId: cur.itemId, draftId: cur.draftId, before: Object.fromEntries(Object.keys(input).map((k) => [k, x.before[k]])), after: input };
    },
  },
  "status-update": {
    async check(c, p, x) {
      need("statusUpdates");
      x.projectId = projectId(c);
    },
    async send(c, p, x) {
      const input = { projectId: x.projectId, body: x.body, ...(x.status ? { status: x.status.toUpperCase().replace(/-/g, "_") } : {}), ...(x.start ? { startDate: x.start } : {}), ...(x.target ? { targetDate: x.target } : {}) };
      const d = await ghChange("mutation AddStatusUpdate($input: CreateProjectV2StatusUpdateInput!) { createProjectV2StatusUpdate(input: $input) { statusUpdate { id status body startDate targetDate createdAt updatedAt creator { login } } } }", { input });
      const n = d.createProjectV2StatusUpdate?.statusUpdate;
      return updateMade(c, x, n);
    },
    async look(c, p, x, { from, claimed, login }) {
      const nodes = await lookBack(async (cursor) => {
        const d = await graphql(LOOK_UPDATES, { id: projectId(c), cursor });
        const got = d.node?.statusUpdates;
        const nodes = got?.nodes ?? [];
        return { nodes, times: nodes.map((n) => n.createdAt), more: got?.pageInfo?.hasNextPage === true, next: got?.pageInfo?.endCursor ?? null };
      }, from);
      // The person's own, with these words, made after that try, and no other change's: the oldest such (the first try's).
      const hit = nodes.filter((n) => n.creator?.login === login && sameText(n.body, x.body) && after(n.createdAt, from) && !claimed.has(n.id)).at(-1);
      return hit ? updateMade(c, x, hit) : null;
    },
  },
  "draft-to-issue": {
    async check(c, p, x) {
      const cur = await readDraft(x.item.slice("draft:".length));
      if (!cur) throw new Fail("Invalid", "the draft is no longer in the Project", { hold: "gone" });
      if (cur.issue) throw new Fail("Invalid", `the draft is an issue already (${cur.issue.key})`, { hold: "gone" });
      const ids = await repoIds(c, x.repo);
      if (ids.archived) throw new Fail("Invalid", `${x.repo} is archived now: GitHub lets nothing be written there`, { hold: "archived" });
      x.ids = ids;
    },
    async send(c, p, x) {
      const d = await ghChange("mutation ConvertDraft($input: ConvertProjectV2DraftIssueItemToIssueInput!) { convertProjectV2DraftIssueItemToIssue(input: $input) { item { id content { ... on Issue { id number url } } } } }", { input: { itemId: x.item.slice("draft:".length), repositoryId: x.ids.id } });
      const n = d.convertProjectV2DraftIssueItemToIssue?.item?.content;
      return { itemId: x.item.slice("draft:".length), id: n?.id ?? null, number: n?.number ?? null, url: n?.url ?? null, key: n ? keyOf(x.repo, n.number) : null, repo: x.repo };
    },
    async look(c, p, x) {
      const cur = await readDraft(x.item.slice("draft:".length));
      return cur?.issue ? { itemId: cur.itemId, ...cur.issue, repo: x.repo } : null;
    },
  },
};

/** A status update made (or found): what the change log keeps, and the snapshot shows at once. */
function updateMade(c, x, n) {
  const made = { statusId: n?.id ?? null, status: x.status, body: x.body, start: x.start, target: x.target, at: n?.createdAt ?? now() };
  const proj = c.snap.project;
  if (proj && made.statusId && Array.isArray(proj.updates) && !proj.updates.some((u) => u.id === made.statusId)) {
    proj.updates = [{ id: made.statusId, status: x.status, body: x.body, start: x.start, target: x.target, at: made.at, updatedAt: made.at, by: meNow(c.snap) ?? "ghost" }, ...proj.updates];
    proj.updatesTotal = (proj.updatesTotal ?? 0) + 1;
  }
  return made;
}

/** What was said, in the change log (by the person, from the page): Changes shows it, and Undo takes it back as far as GitHub lets it. */
function recordSaid(entry, c, p, made, by) {
  const title = p.do === "new-issue" || p.do === "draft" ? p.content.title : p.target?.title ?? c.snap.items[p.content.item]?.title ?? null;
  // What cannot be taken back: in the log with no Undo, and so marked.
  if (OWN[p.do]) return new Changes(entry.id).add({ id: null, at: now(), by, for: p.for, item: p.content.item, title, do: p.do, proposal: p.id, what: OWN[p.do].what(c, p, made), made, undone: null, noUndo: NO_UNDO, noUndoCode: "own" });
  const item = made.key ?? p.content.item ?? null;
  const what = p.do === "status-update" ? `status update${p.content.status ? `: ${p.content.status.replace(/-/g, " ")}` : ""}` : p.do === "comment" ? `comment on ${refWord(c.snap, p.content.item)}` : p.do === "new-issue" ? `new issue ${refWord(c.snap, made.key)}: "${p.content.title}"` : p.do === "edit" ? `edit ${refWord(c.snap, p.content.item)}: ${Object.keys(made.after).join(" and ")}` : p.do === "draft" ? `new draft: "${p.content.title}"` : p.do === "draft-edit" ? `edit the draft: ${Object.keys(made.after).join(" and ")}` : `the draft became ${refWord(c.snap, made.key)}`;
  const change = { id: null, at: now(), by, for: p.for, item, title, do: p.do, proposal: p.id, what: made.partial ? `${what} (${made.partial})` : what, made, undone: null };
  if (p.do === "draft-to-issue") Object.assign(change, { noUndo: "A draft that became an issue has no way back on GitHub: close the issue (or delete it there) if it should not be.", noUndoCode: "draft-made-issue" });
  return new Changes(entry.id).add(change);
}

const CHANGED = "it changed after you looked at it: read it again, then send it";
const TOO_SOON = "GitHub may still be answering its last try: it is looked for, and sent if it is not there, once that time has passed";

/**
 * Starts sending what the person checked on the page: `picks` [{id, rev}],
 * the revs they saw. Refused at once (and not sent): one whose content is
 * not what that rev was worked out from (`changed`), one that is not
 * waiting, failed or unsure, a stale edit, one already being sent, an
 * unclear one within RETRY_MS of its last try (`wait`: the seconds left),
 * one that waits for another that is neither sent nor checked. The rest are queued,
 * each with the rev the person accepted, in the order they go (what another
 * waits for first); `run()` sends them after any batch this process is
 * sending already, one at a time, a second apart. Nothing changes a queued
 * one: `replaces`, `withdraw` and × wait until it is sent.
 *
 * `store`: the proposals, or the person's marks (marks.mjs), sent the same
 * way. What cannot be taken back (OWN) is never sent with the rest: only
 * `own` sends it, one at a time, with what the person confirmed on its own
 * button (what it was shown: a merge's {expectedHeadOid, expectedBase, method}, a
 * review's {expectedHeadOid}, a branch's {expectedTipOid}, a transfer's {createLabels}).
 */
export function startSend(entry, picks, { by = "page", store = new Proposals(entry.id), own = null } = {}) {
  if (!Array.isArray(picks) || !picks.length || picks.length > 100) throw new Fail("Invalid", "picks: [{id, rev}, …], at most 100");
  if (own && picks.length !== 1) throw new Fail("Invalid", "one that cannot be taken back goes alone");
  return store.change((v) => {
    const refused = [];
    let chosen = [];
    for (const pick of picks) {
      const id = typeof pick?.id === "string" ? pick.id : "";
      const p = v.list.find((x) => x.id === id);
      if (!p) refused.push({ id, why: "there is no such proposal" });
      else if (p.queued || QUEUED.has(mark(store.file, id)) || p.state === "sending") refused.push({ id, why: "it is being sent already" });
      else if (!SENDABLE.includes(p.state)) refused.push({ id, why: `it is ${p.state}` });
      else if (!own && OWN[p.do]) refused.push({ id, why: "it cannot be taken back: it is sent only with its own button", own: true });
      else if (own && !OWN[p.do]) refused.push({ id, why: "it is sent with Apply, not with a button of its own" });
      else if (p.stale) refused.push({ id, why: "it was edited on GitHub after it was proposed: ask the agent to propose it again from the text it has now", stale: true });
      else if (typeof pick.rev !== "string" || pick.rev !== revOf(p)) refused.push({ id, why: CHANGED, changed: true });
      else if (retryAt(p)) refused.push({ id, why: TOO_SOON, wait: Math.ceil((Date.parse(retryAt(p)) - Date.now()) / 1000) });
      else if (!chosen.includes(p)) chosen.push(p);
    }
    for (let again = true; again; ) {
      again = false;
      for (const p of [...chosen]) {
        const missing = (p.needs ?? []).find((n) => !(v.list.find((x) => x.id === n)?.state === "sent" || chosen.some((x) => x.id === n)));
        if (!missing) continue;
        const d = v.list.find((x) => x.id === missing);
        refused.push({ id: p.id, why: `it waits for ${missing}${d ? ` (${d.what})` : ""}, which is ${!d ? "gone" : SENDABLE.includes(d.state) ? "not checked" : d.state}`, waits: missing });
        chosen = chosen.filter((x) => x !== p);
        again = true;
      }
    }
    const order = [];
    const place = (p, seen = new Set()) => {
      if (order.includes(p) || seen.has(p.id)) return;
      seen.add(p.id);
      for (const n of p.needs ?? []) {
        const d = chosen.find((x) => x.id === n);
        if (d) place(d, seen);
      }
      order.push(p);
    };
    for (const p of chosen.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)))) place(p);
    const at = now();
    for (const p of order) {
      p.queued = { at, pid: process.pid, rev: revOf(p) };
      QUEUED.add(mark(store.file, p.id));
    }
    const queue = order.map((p) => ({ id: p.id, rev: p.queued.rev, ...(own ? { own } : {}) }));
    return { started: queue.map((q) => q.id), refused, run: () => withAccount(entry, () => oneBatch(() => sendQueued(entry, store, queue, { by }))) };
  });
}

/** This process's batches, one after another: two Applies close together never send at the same moment. */
let line = Promise.resolve();
function sendQueued(entry, store, queue, opts) {
  const run = line.then(() => sendBatch(entry, store, queue, opts));
  line = run.catch(() => {});
  return run;
}

/** Sends the queued ones in order, a second apart (GitHub asks for it), and keeps each one's end as it comes. {results, changes}. */
async function sendBatch(entry, store, queue, { by }) {
  const snap = loadSnapshot(entry);
  const c = { snap, repoIds: new Map(), users: new Map() };
  const gap = Number(process.env.TOME_PROJECT_SEND_GAP_MS ?? 1000);
  jobs += 1;
  pace.gap = Math.max(pace.gap, gap);
  const results = [];
  const changes = [];
  try {
    for (const q of queue) {
      const r = await sendOne(c, entry, store, q, { by });
      results.push({ id: q.id, ...r });
      if (r.change) changes.push(r.change);
    }
  } finally {
    jobs -= 1;
    if (!jobs) pace.gap = 0;
    const ids = queue.map((q) => q.id);
    for (const id of ids) QUEUED.delete(mark(store.file, id));
    store.change((v) => {
      const stuck = v.list.filter((p) => ids.includes(p.id) && p.queued?.pid === process.pid);
      for (const p of stuck) p.queued = null;
      return stuck.length > 0;
    });
  }
  if (changes.length) saveSnapshot(entry.id, c.snap);
  return { results, changes };
}

/** Why a check before sending turned it down, for the page: {by: "check", code}. */
const held = (e) => ({ by: "check", code: e.hold ?? "other" });

/**
 * One proposal, with the rev the person accepted: its content is still what
 * that rev was worked out from; a change it recorded already is it (its
 * process ended before it was marked sent); not within RETRY_MS of an
 * unclear try; what it waits for was made; when an earlier try's answer was
 * not clear, it is looked for on GitHub first (never sent twice; one GitHub
 * clearly turned down is sent again without looking); read again; then
 * marked sending (on disk, in the same step that checks its rev once more,
 * and renewed while it is sent), and sent: sent, failed or unsure.
 */
async function sendOne(c, entry, store, { id, rev, own: confirmed = null }, { by }) {
  let p = store.get(id);
  const set = (fields) => (p = store.update(id, { queued: null, ...fields }));
  if (!SENDABLE.includes(p.state)) {
    set({});
    return { skipped: p.state };
  }
  if (revOf(p) !== rev) {
    set({ note: `not sent: ${CHANGED}`, problem: { by: "changed", code: "changed" } });
    return { skipped: "changed" };
  }
  const kept = recordOf(entry, store, id);
  if (kept) {
    set({ state: "sent", sending: null, error: null, note: null, problem: null, sent: { at: now(), change: kept.id, ...(kept.made ? { made: kept.made } : {}), found: true } });
    return { change: kept.id };
  }
  if (retryAt(p)) {
    set({ note: `not sent: ${TOO_SOON}`, problem: { by: "lost", code: "too-soon" } });
    return { skipped: "too-soon" };
  }
  for (const n of p.needs ?? []) {
    const d = store.find(n);
    if (d?.state === "sent") continue;
    set({ note: `not sent: it waits for ${n}, which ${!d ? "is gone" : d.state === "failed" ? "GitHub turned down" : `is ${d.state}`}`, problem: { by: "wait", code: "waits", on: n, state: d?.state ?? "gone" } });
    return { skipped: "waits" };
  }
  let x;
  try {
    x = resolved(c, store, p.content);
    if (confirmed) x.own = confirmed;
  } catch (e) {
    if (!(e instanceof Fail)) throw e;
    set({ note: `not sent: ${e.message}`, problem: { by: "wait", code: "waits" } });
    return { skipped: "waits" };
  }
  const said = saidOf(p.do);
  const sent = (made, extra = {}) => {
    const change = recordSaid(entry, c, p, made, by);
    OWN[p.do]?.patch(c.snap, made);
    set({ state: "sent", sending: null, error: null, note: null, problem: null, sent: { at: now(), change: change.id, made, ...extra } });
    return { change: change.id };
  };
  // An earlier try's answer did not say whether it was made: it may be there. Looked for first, never sent twice.
  if (said && p.tried?.unclear) {
    try {
      const found = await lookFor(c, entry, p, x);
      if (found) return sent(found, { found: true });
    } catch (e) {
      if (!(e instanceof GhError || e instanceof Fail)) throw e;
      set({ note: e.look ? `not sent again: ${e.message}: look on GitHub; if it is not there, propose it again` : `not sent again: GitHub could not be read to look for the first one (${e.message})`, problem: lookProblem(e) });
      return { unsure: true };
    }
    // Its unclear try went as another account than the project goes as now: not found among that one's, and not
    // sent again by itself (the person looks on GitHub first).
    const was = p.tried.unclearAs;
    const nowAs = tryAs();
    if (was?.login && !(nowAs && nowAs.host === was.host && sameLogin(nowAs.login, was.login))) {
      set({ note: `not sent again: its unclear try went as ${was.login}, and the project goes as ${nowAs?.login ?? "another login"} now; it was not found among ${was.login}'s. Look on GitHub: if it is there, leave it out; if not, propose it again`, problem: { by: "lost", code: "account", was: was.login, now: nowAs?.login ?? null } });
      return { unsure: true };
    }
  }
  if (said) {
    try {
      await said.check(c, p, x);
    } catch (e) {
      if (!(e instanceof GhError || e instanceof Fail)) throw e;
      // Not sent: a check here turned it down (GitHub could not be read, or what it names is not so any more).
      set({ state: "failed", error: e.message, ...(e.stale ? { stale: true } : {}), note: null, problem: e instanceof Fail ? held(e) : { by: "check", code: "unread" } });
      return { failed: e.message };
    }
  }
  // The last step before GitHub: its content is still what the person accepted, and it is still theirs to send.
  const go = store.change((v) => {
    const y = v.list.find((z) => z.id === id);
    if (!y || !SENDABLE.includes(y.state) || revOf(y) !== rev) return false;
    Object.assign(y, { queued: null, state: "sending", sending: { at: now(), pid: process.pid }, tried: { ...y.tried, first: firstTry(y) ?? now(), at: now(), as: tryAs() }, error: null, note: null, problem: null, stale: false });
    return y;
  });
  if (!go) {
    set({ note: `not sent: ${CHANGED}`, problem: { by: "changed", code: "changed" } });
    return { skipped: "changed" };
  }
  p = go;
  ACTIVE.add(mark(store.file, id));
  // Renewed while it is sent (a new issue with its Project, fields and blockers may take minutes): no other process takes it for one whose answer never came.
  const beat = setInterval(() => {
    try {
      store.change((v) => {
        const y = v.list.find((z) => z.id === id);
        if (y?.state !== "sending" || y.sending?.pid !== process.pid) return false;
        y.sending.at = now();
      });
    } catch {
      // Busy this moment: the next beat renews it.
    }
  }, Math.max(50, stuckMs() / 6));
  beat.unref();
  /** The answer did not say whether it was made: unsure, from this try on. */
  const unclear = (fields) => set({ state: "unsure", sending: null, tried: { ...p.tried, unclear: p.tried?.unclear ?? p.tried?.at, unclearAs: p.tried?.unclear ? p.tried.unclearAs ?? null : p.tried?.as ?? null }, ...fields });
  try {
    if (!said) {
      const item = c.snap.items[x.item] ?? findItem(c.snap, x.item);
      if (!item) throw new Fail("Invalid", `${x.item} is not an item of this project any more`, { hold: "gone" });
      const got = await sendDirect(c, entry, item, p.do, x.op, { by, for: p.for, [store.field]: p.id });
      if (got.unchanged) {
        set({ state: "sent", sending: null, sent: { at: now(), change: null, unchanged: got.what } });
        return {};
      }
      set({ state: "sent", sending: null, sent: { at: now(), change: got.change.id, ...(got.change.lost ? { found: true } : {}) } });
      return { change: got.change.id };
    }
    return sent(await said.send(c, p, x));
  } catch (e) {
    if (lostOrNot(e)) {
      unclear({ error: e.message, problem: { by: "lost", code: "no-answer" } });
      if (!said) {
        set({ note: "GitHub does not have it so: it may be sent again (sending it again changes nothing more when it is so).", problem: { by: "lost", code: "no-answer" } });
        return { unsure: true };
      }
      try {
        const found = await lookFor(c, entry, p, x);
        if (found) return sent(found, { found: true });
      } catch (err) {
        if (!(err instanceof GhError || err instanceof Fail)) throw err;
        set({ note: err.look ? `not looked for far enough: ${err.message}` : `it could not be looked for on GitHub (${err.message})`, problem: lookProblem(err) });
        return { unsure: true };
      }
      set({ note: OWN[p.do] ? "Not found on GitHub when looked for, so far: nothing sends it again by itself; its button looks once more first." : "Not found on GitHub when looked for, so far: it is looked for again before it is sent again.", problem: { by: "lost", code: "not-found" } });
      return { unsure: true };
    }
    if (e instanceof GhError && e.kind === "account") {
      // gh goes as another login than the project was read as: turned down here, before anything was sent.
      set({ state: "failed", sending: null, error: e.message, problem: { by: "check", code: "account", now: e.detail?.now ?? null } });
      return { failed: e.message };
    }
    if (e instanceof GhError) {
      set({ state: "failed", sending: null, error: e.message, problem: { by: "github", code: e.kind } });
      return { failed: e.message };
    }
    if (e instanceof Fail) {
      // Turned down here before GitHub was asked (sendDirect's checks): not sent.
      set({ state: "failed", sending: null, error: e.message, problem: held(e) });
      return { failed: e.message };
    }
    unclear({ error: String(e?.message ?? e), problem: { by: "lost", code: "no-answer" } });
    throw e;
  } finally {
    clearInterval(beat);
    ACTIVE.delete(mark(store.file, id));
  }
}

/** What the page shows of the facts (not GitHub's ids). */
const factsShown = ({ id, refId, repoId, ...f }) => f;

/**
 * The facts of one that cannot be taken back, read fresh from GitHub when
 * the person opens its button: {proposal, rev, state, facts}. Nothing is
 * written, and nothing is sent: its second button does that (startSend
 * with `own`).
 */
export async function ownFacts(entry, id) {
  return withAccount(entry, () => ownFactsAs(entry, id));
}
async function ownFactsAs(entry, id) {
  const p = new Proposals(entry.id).get(id);
  if (!OWN[p.do]) throw new Fail("Invalid", `${id} is sent with Apply, not with a button of its own`);
  const c = { snap: loadSnapshot(entry), repoIds: new Map(), users: new Map() };
  const facts = await OWN[p.do].facts(c, { ...p.content });
  return { proposal: p.id, rev: revOf(p), state: p.state, facts: factsShown(facts) };
}

/**
 * The person's "Merge…" on a pull request's page: a proposal of their own to
 * merge it (or the one that waits already), which its button sends as any.
 */
export async function ownProposal(entry, snap, op) {
  return withAccount(entry, () => ownProposalAs(entry, snap, op));
}
async function ownProposalAs(entry, snap, op) {
  if (op?.do !== "merge") throw new Fail("Invalid", "only a merge starts from an item's page");
  const item = findItem(snap, String(op.item ?? ""));
  if (!item || item.kind !== "pr") throw new Fail("Invalid", "not a pull request of this project");
  const store = new Proposals(entry.id);
  const open = (p) => p.do === "merge" && p.content?.item === item.key && (SENDABLE.includes(p.state) || p.state === "sending");
  const had = store.load().list.find(open);
  if (had) return shown(had);
  const c = { snap, repoIds: new Map(), users: new Map() };
  const got = await OWN.merge.prepare(c, entry, { item: item.key });
  return shown(
    store.change((v) => {
      const again = v.list.find(open);
      if (again) return again;
      const p = { id: `p${v.next}`, at: now(), by: "page", batch: null, for: "page", said: null, do: "merge", content: got.content, needs: [], what: got.what, target: got.target, public: false, mentions: [], why: null, reason: { code: "own" }, state: "waiting" };
      v.next += 1;
      v.list.push(p);
      p.rev = revOf(p);
      return p;
    }),
  );
}

/** The person's ×: they do not want it. */
export function leave(entry, id) {
  return new Proposals(entry.id).change((v) => {
    const p = v.list.find((x) => x.id === id);
    if (!p) throw new Fail("NotFound", `no proposal ${id}`);
    if (p.queued || p.state === "sending") throw new Fail("Invalid", `${id} is being sent`);
    if (!SENDABLE.includes(p.state)) throw new Fail("Invalid", `${id} is ${p.state}`);
    Object.assign(p, { state: "left", left: { at: now() } });
    return p;
  });
}

// ---- after: what a Project's workflows did, and Undo ----

/**
 * After the Project was read again a few seconds after the person's sends:
 * a new issue it added by itself (its workflow for sub-issues), with the
 * Status it gave, kept on the change. [{change, item, did}].
 */
export function noteMade(entry, snap, ids) {
  if (!ids?.length) return [];
  const noted = [];
  new Changes(entry.id).change((v) => {
    let wrote = false;
    for (const id of ids) {
      const change = v.list.find((x) => x.id === id);
      // A new draft: its fields and assignees as they were a few seconds after it was made (a workflow may have set its Status), for Undo to tell a person's later change from them.
      if (change?.do === "draft" && !change.seen) {
        const item = snap.items[`draft:${change.made?.itemId}`];
        if (item) {
          change.seen = { fields: item.fields ?? {}, assignees: (item.assignees ?? []).map((a) => (typeof a === "string" ? a : a.login)).sort() };
          wrote = true;
        }
        continue;
      }
      if (change?.do !== "new-issue" || change.workflow || change.made?.itemId) continue;
      const item = snap.items[change.made?.key];
      if (item?.inProject !== true) continue;
      const status = snap.project?.status;
      change.workflow = { added: true, ...(status ? { field: status, to: item.fields?.[status] ?? null } : {}), at: snap.syncedAt };
      noted.push({ change: id, item: item.key, did: `added it to the Project${status && item.fields?.[status] ? `, ${status} ${item.fields[status]}` : ""}` });
      wrote = true;
    }
    return wrote;
  });
  return noted;
}

/** A draft item as it is now, with its assignees and field values: {itemId, draftId, title, body, assignees, fields}, {issue}, or null. */
async function draftNow(itemId) {
  let d;
  try {
    d = await graphql(DRAFT_WHOLE, { id: itemId });
  } catch (e) {
    if (e instanceof GhError && e.kind === "notfound") return null;
    throw e;
  }
  const n = d.node;
  if (!n?.content) return null;
  if (n.content.__typename === "Issue") return { itemId: n.id, issue: { key: keyOf(n.content.repository.nameWithOwner, n.content.number) } };
  return { itemId: n.id, draftId: n.content.id, title: n.content.title, body: n.content.body ?? "", assignees: (n.content.assignees?.nodes ?? []).map((a) => a.login).sort(), fields: fieldsOf(n.fieldValues) };
}

/**
 * Takes back what was said, as far as GitHub lets it, once it is still as it
 * was sent (else it is left, and the answer says so): a comment is deleted;
 * an edited title or body, or a draft's, set back (GitHub keeps the edit
 * history); a new issue closed as not planned (an issue cannot be taken
 * away); a new draft deleted. A draft made an issue has no way back.
 */
export async function undoSaid(entry, snap, change, { by = "agent" } = {}) {
  const c = { snap, repoIds: new Map(), users: new Map() };
  const m = change.made ?? {};
  const id = change.id;
  const no = (why, code) => ({ refused: why, code, change: id });
  let words;
  let also = [];
  let notes = [];
  if (change.undoOf) return no(`${id} is itself the undo of ${change.undoOf}: an undo is not undone`, "undo-of-undo");
  if (change.undone) return no(`${id} was put back already (${change.undone.by})`, "undone");
  if (change.noUndo) return no(change.noUndo, change.noUndoCode ?? "no-undo");
  if (change.do === "comment") {
    const d = await graphql(COMMENT_NOW, { id: m.commentId }).catch((e) => {
      if (e instanceof GhError && e.kind === "notfound") return { node: null };
      throw e;
    });
    if (!d.node) return no(`the comment on ${refWord(snap, m.subject)} is gone already`, "gone");
    if (!sameText(d.node.body, m.body)) return no(`the comment on ${refWord(snap, m.subject)} was edited since: left as it is`, "edited");
    await ghChange("mutation DeleteComment($input: DeleteIssueCommentInput!) { deleteIssueComment(input: $input) { clientMutationId } }", { input: { id: m.commentId } });
    words = "the comment deleted";
  } else if (change.do === "new-issue") {
    const cur = await readText(m.key);
    if (!cur) return no(`${refWord(snap, m.key)} is not on GitHub any more`, "gone");
    if (cur.state !== "OPEN") return no(`${refWord(snap, m.key)} is closed already: left as it is`, "closed");
    if (!sameText(cur.title, m.title) || !sameText(cur.body, m.body)) return no(`${refWord(snap, m.key)} was edited since: left as it is`, "edited");
    await mutate("closeIssue", { issueId: m.id, stateReason: "NOT_PLANNED" });
    words = `${refWord(snap, m.key)} closed as not planned`;
    also = ["An issue cannot be taken away once it is made: it is closed as not planned, and stays on GitHub."];
    notes = [{ code: "issue-stays" }];
    if (snap.items[m.key]) Object.assign(snap.items[m.key], { state: "closed", reason: "not_planned", closedAt: now() });
  } else if (change.do === "edit" || change.do === "draft-edit") {
    const cur = change.do === "edit" ? await readText(change.item) : await readDraft(change.item.slice("draft:".length));
    if (!cur || cur.issue) return no(`${change.do === "edit" ? refWord(snap, change.item) : "the draft"} is not there any more`, "gone");
    if (Object.entries(m.after).some(([k, v]) => !sameText(cur[k], v))) return no(`${change.do === "edit" ? refWord(snap, change.item) : "the draft"} was edited since: left as it is`, "edited");
    if (change.do === "edit" && m.kind === "pr") await ghChange("mutation UpdatePullRequestText($input: UpdatePullRequestInput!) { updatePullRequest(input: $input) { pullRequest { id } } }", { input: { pullRequestId: m.id, ...m.before } });
    else if (change.do === "edit") await ghChange("mutation UpdateIssueText($input: UpdateIssueInput!) { updateIssue(input: $input) { issue { id } } }", { input: { id: m.id, ...m.before } });
    else await ghChange("mutation UpdateDraft($input: UpdateProjectV2DraftIssueInput!) { updateProjectV2DraftIssue(input: $input) { draftIssue { id } } }", { input: { draftIssueId: m.draftId, ...m.before } });
    words = `${Object.keys(m.before).join(" and ")} set back`;
    also = ["GitHub keeps the edit history: the words sent stay readable there."];
    notes = [{ code: "edit-history" }];
    if (change.do === "edit" && snap.items[change.item] && m.before.title !== undefined) snap.items[change.item].title = m.before.title;
  } else if (change.do === "status-update") {
    // Taken back by deleting it: only the one sent, as it was sent (one edited since on GitHub is left).
    const d = await graphql(UPDATE_NOW, { id: m.statusId }).catch((e) => {
      if (e instanceof GhError && e.kind === "notfound") return { node: null };
      throw e;
    });
    const cur = d.node?.__typename === "ProjectV2StatusUpdate" ? d.node : null;
    if (!cur) return no("the status update is gone already", "gone");
    const status = typeof cur.status === "string" ? cur.status.toLowerCase().replace(/_/g, "-") : null;
    if (!sameText(cur.body, m.body) || status !== (m.status ?? null) || (cur.startDate ?? null) !== (m.start ?? null) || (cur.targetDate ?? null) !== (m.target ?? null)) return no("the status update was edited since: left as it is", "edited");
    await ghChange("mutation DeleteStatusUpdate($input: DeleteProjectV2StatusUpdateInput!) { deleteProjectV2StatusUpdate(input: $input) { deletedStatusUpdateId } }", { input: { statusUpdateId: m.statusId } });
    words = "the status update deleted";
    if (Array.isArray(snap.project?.updates) && snap.project.updates.some((u) => u.id === m.statusId)) {
      snap.project.updates = snap.project.updates.filter((u) => u.id !== m.statusId);
      snap.project.updatesTotal = Math.max(0, (snap.project.updatesTotal ?? 1) - 1);
    }
  } else if (change.do === "draft") {
    // Deleting a draft cannot be taken back: only one nobody changed since, its words, assignees and fields.
    const cur = await draftNow(m.itemId);
    if (!cur) return no("the draft is gone already", "gone");
    if (cur.issue) return no(`the draft became ${refWord(snap, cur.issue.key)}: left as it is`, "draft-made-issue");
    if (!sameText(cur.title, m.title) || !sameText(cur.body, m.body)) return no("the draft was edited since: left as it is", "edited");
    const sentTo = [...(m.assignees ?? [])].sort();
    if (JSON.stringify(cur.assignees) !== JSON.stringify(sentTo)) return no("someone changed the draft's assignees since: deleting it would lose that, so it is left as it is", "draft-touched");
    const status = snap.project?.status;
    const seen = change.seen?.fields;
    const touched = Object.entries(cur.fields).filter(([k, v]) => (seen ? seen[k] !== v : k !== status)).map(([k]) => k);
    if (seen) for (const k of Object.keys(seen)) if (!(k in cur.fields) && !touched.includes(k)) touched.push(k);
    if (touched.length) return no(`someone set the draft's ${touched.join(", ")} since: deleting it would lose that, so it is left as it is`, "draft-touched");
    await mutate("deleteProjectV2Item", { projectId: projectId(c), itemId: m.itemId });
    words = "the draft deleted";
    delete snap.items[`draft:${m.itemId}`];
  } else return no(`${id} has no way back`, "no-undo");
  const back = { id: null, at: now(), by, ...(madeAs() ? { as: madeAs() } : {}), for: { undo: id }, item: change.item, title: change.title, do: change.do, what: `undo ${id}: ${words}`, undone: null, undoOf: id, ...(also.length ? { also, notes } : {}) };
  new Changes(entry.id).change((v) => {
    back.id = `c${v.next}`;
    v.next += 1;
    v.list.push(back);
    const first = v.list.find((x) => x.id === id);
    first.undone = { at: back.at, by: back.id };
  });
  saveSnapshot(entry.id, snap);
  return { undone: id, change: back.id, what: back.what, ...(also.length ? { also, notes } : {}) };
}

// ---- for the page and the command ----

/** A proposal as the page and `proposals` show it. */
const shown = (p) => ({
  id: p.id,
  at: p.at,
  do: p.do,
  state: p.queued && SENDABLE.includes(p.state) ? "queued" : p.state,
  for: p.for,
  said: p.said ?? null,
  what: p.what,
  why: p.why ?? null,
  needs: p.needs ?? [],
  target: p.target,
  content: p.content,
  public: p.public === true,
  mentions: p.mentions ?? [],
  rev: revOf(p),
  ...(OWN[p.do] ? { own: true } : {}),
  ...(retryAt(p) ? { retryAt: retryAt(p) } : {}),
  ...(p.reason ? { reason: p.reason } : {}),
  ...(p.revised ? { revised: p.revised } : {}),
  ...(p.error ? { error: p.error } : {}),
  ...(p.problem ? { problem: p.problem } : {}),
  ...(p.stale ? { stale: true } : {}),
  ...(p.note ? { note: p.note } : {}),
  ...(p.sent ? { sent: p.sent } : {}),
});

/**
 * The proposals for the page: those that wait (waiting, failed, unsure,
 * being sent) and those that ended in the last days, and `marks`: the ones
 * that wait, by the item they are on, for its rows and cards.
 */
export function proposalsView(entry) {
  const v = new Proposals(entry.id).load();
  const open = (p) => SENDABLE.includes(p.state) || p.state === "sending";
  const ended = (p) => p.sent?.at ?? p.left?.at ?? p.withdrawn?.at ?? p.at;
  const list = v.list.filter((p) => open(p) || Date.now() - Date.parse(ended(p)) < SHOWN_MS).slice(-200).map(shown);
  const marks = {};
  for (const p of list) if (["waiting", "queued", "sending", "failed", "unsure"].includes(p.state) && p.target?.key) (marks[p.target.key] ??= []).push({ id: p.id, do: p.do, what: p.what, state: p.state });
  return { list, waiting: list.filter((p) => ["waiting", "queued", "sending", "failed", "unsure"].includes(p.state)).length, marks };
}

/** `proposals`: what waits (or every one, `all`), newest last. Without their revs: only the page sends, with what the person saw. */
export function proposalsList(entry, { all = false } = {}) {
  const v = new Proposals(entry.id).load();
  return v.list
    .filter((p) => all || SENDABLE.includes(p.state) || p.state === "sending")
    .map(shown)
    .map(({ rev, problem, ...p }) => p);
}

/** The new issues proposed and not sent: Tree shows them dashed, under their parent (one proposed with them that was sent since: the issue it made). */
export function newIssues(entry) {
  const list = new Proposals(entry.id).load().list;
  const byId = new Map(list.map((p) => [p.id, p]));
  const parentOf = (v) => {
    if (!isRef(v)) return v ?? null;
    const d = byId.get(v.proposal);
    return d?.state === "sent" ? d.sent?.made?.key ?? null : d && (SENDABLE.includes(d.state) || d.state === "sending") ? v : null;
  };
  return list
    .filter((p) => p.do === "new-issue" && (SENDABLE.includes(p.state) || p.state === "sending"))
    .map((p) => ({ id: p.id, title: p.content.title, repo: p.content.repo, parent: parentOf(p.content.parent), state: p.queued && SENDABLE.includes(p.state) ? "queued" : p.state, labels: p.content.labels, milestone: p.content.milestone }));
}
