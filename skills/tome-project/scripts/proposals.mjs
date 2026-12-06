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
// rev, state, …}. `content` is everything that is sent; `rev` changes when
// it does. `needs`: the proposals it waits for (a new issue it names as
// `{"proposal": …}`). state: waiting → sending → sent; failed (GitHub said
// no, in its words; it may be sent again); unsure (no answer came: it is
// looked for on GitHub before it is sent again); left (the person did not
// want it); withdrawn (the agent took it back).

import crypto from "node:crypto";
import path from "node:path";
import { Changes, idOf, KINDS, mutate, repoIds, sendDirect, userId } from "./apply.mjs";
import { change as ghChange, GhError, graphql, pace } from "./gh.mjs";
import { alive, atomicWrite, dataDir, Fail, findItem, keyOf, loadSnapshot, now, readJson, saveSnapshot, shortHash, shortRef } from "./store.mjs";

/** What is said in the person's name: always a proposal. */
export const PERSON = ["comment", "new-issue", "edit", "draft", "draft-edit", "draft-to-issue"];
/** At most this many things said in the person's name in one batch: more, and none of it goes. */
export const PERSON_MAX = 30;
/** The states a proposal can be sent from. */
const SENDABLE = ["waiting", "failed", "unsure"];
const MAX_TITLE = 256;
const MAX_BODY = 65536;
/** A proposal left "sending" this long (or by a process that is gone) had no answer: unsure. */
const STUCK_MS = 3 * 60 * 1000;
/** What is looked for after a lost answer was made at most this long before it was sent (the two clocks differ). */
const SKEW_MS = 2 * 60 * 1000;
/** How long a sent, left or withdrawn proposal stays on the page. */
const SHOWN_MS = 3 * 24 * 3600 * 1000;
/** The ones this process is sending now, and those it has queued to send. */
const ACTIVE = new Set();
const QUEUED = new Set();
let jobs = 0;

// ---- the store ----

const sendingNow = (p) => Boolean(p.sending) && (p.sending.pid === process.pid ? ACTIVE.has(p.id) : alive(p.sending.pid) && Date.now() - Date.parse(p.sending.at) < STUCK_MS);

export class Proposals {
  constructor(id) {
    this.file = path.join(dataDir(id), "proposals.json");
  }
  /** The proposals; one left "sending" by a process that is gone (or too long) is unsure: its answer never came. */
  load() {
    const v = readJson(this.file);
    const data = v && Array.isArray(v.list) ? { next: Number(v.next) || v.list.length + 1, list: v.list } : { next: 1, list: [] };
    for (const p of data.list) {
      if (p.state === "sending" && !sendingNow(p)) Object.assign(p, { state: "unsure", sending: null, error: "No answer came from GitHub: the page's process ended, or waited too long, while it was being sent. It may or may not have been made." });
      if (p.queuedAt && !QUEUED.has(p.id) && !ACTIVE.has(p.id) && Date.now() - Date.parse(p.queuedAt) > STUCK_MS) p.queuedAt = null;
    }
    return data;
  }
  save(v) {
    atomicWrite(this.file, JSON.stringify(v, null, 2));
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
    const v = this.load();
    const p = v.list.find((x) => x.id === id);
    if (!p) throw new Fail("NotFound", `no proposal ${id}`);
    Object.assign(p, fields);
    this.save(v);
    return p;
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
function directWhat(snap, kind, op) {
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
const revOf = (p) => shortHash(JSON.stringify(stable({ do: p.do, content: p.content, needs: p.needs })));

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
    const login = x === "@me" ? c.snap.viewer : x.replace(/^@/, "");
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
export const LOOK_ISSUES = `query LookIssues($owner: String!, $name: String!, $login: String!) { repository(owner: $owner, name: $name) { issues(first: 10, orderBy: {field: CREATED_AT, direction: DESC}, filterBy: {createdBy: $login}) { nodes { id number url title body createdAt } } } }`;
export const LOOK_COMMENTS = `query LookComments($id: ID!) { node(id: $id) { __typename ... on Issue { comments(last: 20) { nodes { id url body createdAt author { login } } } } ... on PullRequest { comments(last: 20) { nodes { id url body createdAt author { login } } } } } }`;
export const LOOK_DRAFTS = `query LookDrafts($id: ID!) { node(id: $id) { ... on ProjectV2 { items(last: 30) { nodes { id type content { __typename ... on DraftIssue { id title body createdAt creator { login } } } } } } } }`;
export const COMMENT_NOW = `query CommentNow($id: ID!) { node(id: $id) { __typename ... on IssueComment { id body } } }`;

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
      const t = ids.types.find((x) => ci(x.name, op.type));
      if (!t) throw new Fail("Invalid", `new-issue: no issue type ${op.type} in ${repo}`);
      type = t.name;
    }
    const parent = op.parent === undefined || op.parent === null || op.parent === "" ? null : pinned(op.parent, "new-issue: parent");
    const blockedBy = list(op.blockedBy ?? op["blocked-by"]).map((b) => pinned(b, "new-issue: blockedBy"));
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

/**
 * Keeps what a batch of `apply` proposes (`proposed`: {i, op, kind, item?,
 * why?} in the order of the batch), or withdraws what it names. Answers
 * {waiting, refused, withdrawn}.
 */
export async function propose(c, entry, store, proposed, { scope, refs, by }) {
  const out = { waiting: [], refused: [], withdrawn: [] };
  const made = new Map(); // an op's index → the proposal it made
  const batch = crypto.randomBytes(4).toString("hex");
  for (const x of proposed) {
    try {
      const v = store.load();
      if (x.kind === "withdraw") {
        const p = v.list.find((y) => y.id === x.op?.proposal);
        if (!p) throw new Fail("Invalid", `withdraw: no proposal ${x.op?.proposal ?? "(give proposal)"}`);
        if (p.state !== "waiting" || p.queuedAt) throw new Fail("Invalid", `withdraw: ${p.id} is ${p.queuedAt ? "being sent" : p.state}, and only one that waits is taken back`);
        Object.assign(p, { state: "withdrawn", withdrawn: { at: now(), for: scope.for } });
        store.save(v);
        const after = v.list.filter((y) => y.state === "waiting" && (y.needs ?? []).includes(p.id)).map((y) => y.id);
        out.withdrawn.push({ op: x.i, proposal: p.id, what: p.what, ...(after.length ? { waitingOnIt: after, note: `${after.join(", ")} wait for it and cannot be sent now: withdraw or replace them too` } : {}) });
        continue;
      }
      const needs = [];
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
          const p = v.list.find((y) => y.id === name);
          if (!p || p.do !== "new-issue") throw new Fail("Invalid", `{"proposal": "${name}"} is no proposed new issue`);
          if (!["waiting", "failed", "unsure", "sent"].includes(p.state)) throw new Fail("Invalid", `{"proposal": "${name}"} is ${p.state}`);
          if (p.state !== "sent" && !needs.includes(name)) needs.push(name);
          return { proposal: name };
        }
        throw new Fail("Invalid", `{"proposal": "${name}"}: no new-issue before it in this batch has that "ref", and it is no proposal's id`);
      };
      const got = await prepare(c, entry, x, ref);
      const publicTo = got.project ? c.snap.project?.public === true : c.snap.repos?.[got.repo]?.private === false;
      const fields = { content: got.content, needs, what: got.what, target: got.target, public: publicTo, mentions: mentionsIn(...got.texts) };
      let p;
      if (x.op.replaces !== undefined) {
        p = v.list.find((y) => y.id === x.op.replaces);
        if (!p) throw new Fail("Invalid", `replaces: no proposal ${x.op.replaces}`);
        if (p.state !== "waiting" || p.queuedAt) throw new Fail("Invalid", `replaces: ${p.id} is ${p.queuedAt ? "being sent" : p.state}, and only one that waits changes`);
        if (p.do !== x.kind) throw new Fail("Invalid", `replaces: ${p.id} is a "${p.do}", not a "${x.kind}"`);
        if (needs.includes(p.id)) throw new Fail("Invalid", `replaces: ${p.id} would wait for itself`);
        Object.assign(p, fields, { why: x.why ?? p.why, revised: { at: now(), for: scope.for, n: (p.revised?.n ?? 0) + 1 }, error: null, note: null });
      } else {
        p = { id: `p${v.next}`, at: now(), by, batch, for: scope.for, said: saidIn(scope.thread), do: x.kind, ...fields, why: x.why ?? null, state: "waiting" };
        v.next += 1;
        v.list.push(p);
      }
      p.rev = revOf(p);
      store.save(v);
      made.set(x.i, p.id);
      out.waiting.push({ op: x.i, proposal: p.id, do: x.kind, ...(p.target.key ? { item: p.target.key } : {}), ...(p.content.repo ? { repo: p.content.repo } : {}), what: p.what, ...(p.why ? { why: p.why } : {}), ...(needs.length ? { after: needs } : {}), ...(x.op.replaces ? { replaced: true } : {}) });
    } catch (e) {
      if (e instanceof Fail && (e.code === "Invalid" || e.code === "NotFound")) out.refused.push({ i: x.i, op: x.op, why: e.message });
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
/** Made when it was sent or after (`from`: when it was sent; the two clocks may differ a little). */
const after = (iso, from) => Date.parse(iso) >= Date.parse(from ?? 0) - SKEW_MS;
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
      if (!cur) throw new Fail("Invalid", `${refWord(c.snap, x.item)} is not on GitHub any more`);
      if (cur.archived) throw new Fail("Invalid", `${x.item.split("#")[0]} is archived now: GitHub lets nothing be written there`);
      x.subject = cur.id;
    },
    async send(c, p, x) {
      const d = await ghChange("mutation AddComment($input: AddCommentInput!) { addComment(input: $input) { commentEdge { node { id url body createdAt } } } }", { input: { subjectId: x.subject, body: x.body } });
      const n = d.addComment?.commentEdge?.node;
      return { commentId: n?.id ?? null, url: n?.url ?? null, subject: x.item, body: x.body };
    },
    async look(c, p, x) {
      if (!x.subject) await SAID.comment.check(c, p, x);
      const d = await graphql(LOOK_COMMENTS, { id: x.subject });
      const hit = (d.node?.comments?.nodes ?? []).filter((n) => n.author?.login === c.snap.viewer && n.body === x.body && after(n.createdAt, p.tried?.at)).at(-1);
      return hit ? { commentId: hit.id, url: hit.url, subject: x.item, body: x.body } : null;
    },
    what: (c, p) => `comment on ${refWord(c.snap, p.content.item)}`,
  },
  "new-issue": {
    async check(c, p, x) {
      const ids = await repoIds(c, x.repo);
      if (ids.archived) throw new Fail("Invalid", `${x.repo} is archived now: GitHub lets nothing be written there`);
      x.ids = ids;
    },
    async send(c, p, x) {
      const ids = x.ids;
      const input = { repositoryId: ids.id, title: x.title, body: x.body };
      if (x.labels?.length) input.labelIds = x.labels.map((l) => ids.labels.find((y) => y.name === l)?.id ?? (() => { throw new Fail("Invalid", `no label ${l} in ${x.repo} any more`); })());
      if (x.assignees?.length) input.assigneeIds = await Promise.all(x.assignees.map((l) => userId(c, l)));
      if (x.milestone) input.milestoneId = ids.milestones.find((m) => m.title === x.milestone)?.id ?? (() => { throw new Fail("Invalid", `no milestone ${x.milestone} in ${x.repo} any more`); })();
      if (x.type) input.issueTypeId = ids.types.find((t) => t.name === x.type)?.id ?? (() => { throw new Fail("Invalid", `no issue type ${x.type} in ${x.repo} any more`); })();
      if (x.parent) input.parentIssueId = await idOf(c, x.parent);
      const d = await ghChange("mutation CreateIssue($input: CreateIssueInput!) { createIssue(input: $input) { issue { id number url title } } }", { input });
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
    async look(c, p, x) {
      const [owner, name] = x.repo.split("/");
      const d = await graphql(LOOK_ISSUES, { owner, name, login: c.snap.viewer });
      const hit = (d.repository?.issues?.nodes ?? []).find((n) => n.title === x.title && (n.body ?? "") === x.body && after(n.createdAt, p.tried?.at));
      if (!hit) return null;
      const made = { id: hit.id, number: hit.number, url: hit.url, key: keyOf(x.repo, hit.number), repo: x.repo, title: x.title, body: x.body };
      if (!x.ids) await SAID["new-issue"].check(c, p, x);
      await SAID["new-issue"].follow(c, p, x, made);
      return made;
    },
  },
  edit: {
    async check(c, p, x) {
      const cur = await readText(x.item);
      if (!cur) throw new Fail("Invalid", `${refWord(c.snap, x.item)} is not on GitHub any more`);
      if (cur.archived) throw new Fail("Invalid", `${x.item.split("#")[0]} is archived now: GitHub lets nothing be written there`);
      if (cur.title !== x.before.title || cur.body !== x.before.body) throw new Fail("Invalid", `${refWord(c.snap, x.item)} was edited on GitHub since this was proposed (its ${cur.title !== x.before.title ? "title" : "body"} is not what it was): not sent. Ask the agent to propose it again`, { stale: true });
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
      if (Object.entries(input).some(([k, v]) => cur[k] !== v)) return null;
      return { id: cur.id, kind: cur.kind, url: cur.url, before: Object.fromEntries(Object.keys(input).map((k) => [k, x.before[k]])), after: input };
    },
  },
  draft: {
    async check(c) {
      projectId(c);
    },
    async send(c, p, x) {
      const input = { projectId: projectId(c), title: x.title, ...(x.body ? { body: x.body } : {}) };
      if (x.assignees?.length) input.assigneeIds = await Promise.all(x.assignees.map((l) => userId(c, l)));
      const d = await ghChange("mutation AddDraft($input: AddProjectV2DraftIssueInput!) { addProjectV2DraftIssue(input: $input) { projectItem { id content { ... on DraftIssue { id } } } } }", { input });
      const it = d.addProjectV2DraftIssue?.projectItem;
      return { itemId: it?.id ?? null, draftId: it?.content?.id ?? null, key: `draft:${it?.id}`, title: x.title, body: x.body };
    },
    async look(c, p, x) {
      const d = await graphql(LOOK_DRAFTS, { id: projectId(c) });
      const hit = (d.node?.items?.nodes ?? []).filter((n) => n.content?.__typename === "DraftIssue" && n.content.title === x.title && (n.content.body ?? "") === x.body && (!n.content.creator || n.content.creator.login === c.snap.viewer) && (!n.content.createdAt || after(n.content.createdAt, p.tried?.at))).at(-1);
      return hit ? { itemId: hit.id, draftId: hit.content.id, key: `draft:${hit.id}`, title: x.title, body: x.body } : null;
    },
  },
  "draft-edit": {
    async check(c, p, x) {
      const cur = await readDraft(x.item.slice("draft:".length));
      if (!cur || cur.issue) throw new Fail("Invalid", "the draft is no longer in the Project (or it became an issue)");
      if (cur.title !== x.before.title || cur.body !== x.before.body) throw new Fail("Invalid", `the draft was edited since this was proposed (its ${cur.title !== x.before.title ? "title" : "body"} is not what it was): not sent. Ask the agent to propose it again`, { stale: true });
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
      if (!cur || cur.issue || Object.entries(input).some(([k, v]) => cur[k] !== v)) return null;
      return { itemId: cur.itemId, draftId: cur.draftId, before: Object.fromEntries(Object.keys(input).map((k) => [k, x.before[k]])), after: input };
    },
  },
  "draft-to-issue": {
    async check(c, p, x) {
      const cur = await readDraft(x.item.slice("draft:".length));
      if (!cur) throw new Fail("Invalid", "the draft is no longer in the Project");
      if (cur.issue) throw new Fail("Invalid", `the draft is an issue already (${cur.issue.key})`);
      const ids = await repoIds(c, x.repo);
      if (ids.archived) throw new Fail("Invalid", `${x.repo} is archived now: GitHub lets nothing be written there`);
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

/** What was said, in the change log (by the person, from the page): Changes shows it, and Undo takes it back as far as GitHub lets it. */
function recordSaid(entry, c, p, made, by) {
  const log = new Changes(entry.id);
  const v = log.load();
  const title = p.do === "new-issue" || p.do === "draft" ? p.content.title : p.target?.title ?? c.snap.items[p.content.item]?.title ?? null;
  const item = made.key ?? p.content.item;
  const what = p.do === "comment" ? `comment on ${refWord(c.snap, p.content.item)}` : p.do === "new-issue" ? `new issue ${refWord(c.snap, made.key)}: "${p.content.title}"` : p.do === "edit" ? `edit ${refWord(c.snap, p.content.item)}: ${Object.keys(made.after).join(" and ")}` : p.do === "draft" ? `new draft: "${p.content.title}"` : p.do === "draft-edit" ? `edit the draft: ${Object.keys(made.after).join(" and ")}` : `the draft became ${refWord(c.snap, made.key)}`;
  const change = { id: `c${v.next}`, at: now(), by, for: p.for, item, title, do: p.do, proposal: p.id, what: made.partial ? `${what} (${made.partial})` : what, made, undone: null };
  if (p.do === "draft-to-issue") change.noUndo = "A draft that became an issue has no way back on GitHub: close the issue (or delete it there) if it should not be.";
  v.next += 1;
  v.list.push(change);
  log.save(v);
  return change;
}

/**
 * Starts sending what the person checked on the page: `picks` [{id, rev}],
 * the revs they saw. Refused at once (and not sent): one that changed since
 * they saw it (`changed`), one that is not waiting, failed or unsure, one
 * already being sent, one that waits for another that is neither sent nor
 * checked. The rest are queued in the order they go (what another waits for
 * first) and sent by `run()`: one at a time, a second apart.
 */
export function startSend(entry, picks, { by = "page" } = {}) {
  if (!Array.isArray(picks) || !picks.length || picks.length > 100) throw new Fail("Invalid", "picks: [{id, rev}, …], at most 100");
  const store = new Proposals(entry.id);
  const v = store.load();
  const refused = [];
  let chosen = [];
  for (const pick of picks) {
    const id = typeof pick?.id === "string" ? pick.id : "";
    const p = v.list.find((x) => x.id === id);
    if (!p) refused.push({ id, why: "there is no such proposal" });
    else if (p.queuedAt || QUEUED.has(id) || p.state === "sending") refused.push({ id, why: "it is being sent already" });
    else if (!SENDABLE.includes(p.state)) refused.push({ id, why: `it is ${p.state}` });
    else if (pick.rev !== p.rev) refused.push({ id, why: "it changed after you looked at it: read it again, then send it", changed: true });
    else if (!chosen.includes(p)) chosen.push(p);
  }
  for (let again = true; again; ) {
    again = false;
    for (const p of [...chosen]) {
      const missing = (p.needs ?? []).find((n) => !(v.list.find((x) => x.id === n)?.state === "sent" || chosen.some((x) => x.id === n)));
      if (!missing) continue;
      const d = v.list.find((x) => x.id === missing);
      refused.push({ id: p.id, why: `it waits for ${missing}${d ? ` (${d.what})` : ""}, which is ${!d ? "gone" : SENDABLE.includes(d.state) ? "not checked" : d.state}` });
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
    p.queuedAt = at;
    QUEUED.add(p.id);
  }
  if (order.length) store.save(v);
  const ids = order.map((p) => p.id);
  return { started: ids, refused, run: () => sendQueued(entry, store, ids, { by }) };
}

/** Sends the queued ones in order, a second apart (GitHub asks for it), and keeps each one's end as it comes. {results, changes}. */
async function sendQueued(entry, store, ids, { by }) {
  const snap = loadSnapshot(entry.id);
  const c = { snap, repoIds: new Map(), users: new Map() };
  const gap = Number(process.env.TOME_PROJECT_SEND_GAP_MS ?? 1000);
  jobs += 1;
  pace.gap = Math.max(pace.gap, gap);
  const results = [];
  const changes = [];
  try {
    for (const id of ids) {
      const r = await sendOne(c, entry, store, id, { by });
      results.push({ id, ...r });
      if (r.change) changes.push(r.change);
    }
  } finally {
    jobs -= 1;
    if (!jobs) pace.gap = 0;
    for (const id of ids) QUEUED.delete(id);
    const v = store.load();
    const stuck = v.list.filter((p) => ids.includes(p.id) && p.queuedAt);
    for (const p of stuck) p.queuedAt = null;
    if (stuck.length) store.save(v);
  }
  if (changes.length) saveSnapshot(entry.id, c.snap);
  return { results, changes };
}

/** One proposal: what it waits for was made, read again, marked sending (kept on disk), sent; then sent, failed or unsure. */
async function sendOne(c, entry, store, id, { by }) {
  let p = store.get(id);
  const set = (fields) => (p = store.update(id, { queuedAt: null, ...fields }));
  if (!SENDABLE.includes(p.state)) {
    set({});
    return { skipped: p.state };
  }
  for (const n of p.needs ?? []) {
    const d = store.find(n);
    if (d?.state === "sent") continue;
    set({ note: `not sent: it waits for ${n}, which ${!d ? "is gone" : d.state === "failed" ? "GitHub turned down" : `is ${d.state}`}` });
    return { skipped: "waits" };
  }
  let x;
  try {
    x = resolved(c, store, p.content);
  } catch (e) {
    if (!(e instanceof Fail)) throw e;
    set({ note: `not sent: ${e.message}` });
    return { skipped: "waits" };
  }
  const said = SAID[p.do];
  const sent = (made, extra = {}) => {
    const change = recordSaid(entry, c, p, made, by);
    set({ state: "sent", sending: null, error: null, note: null, sent: { at: now(), change: change.id, made, ...extra } });
    return { change: change.id };
  };
  // Sent before, and no answer came: looked for first, never sent twice.
  if (p.state === "unsure" && said) {
    try {
      const found = await said.look(c, p, x);
      if (found) return sent(found, { found: true });
    } catch (e) {
      if (!(e instanceof GhError || e instanceof Fail)) throw e;
      set({ note: `not sent again: GitHub could not be read to look for the first one (${e.message})` });
      return { unsure: true };
    }
  }
  if (said) {
    try {
      await said.check(c, p, x);
    } catch (e) {
      if (!(e instanceof GhError || e instanceof Fail)) throw e;
      set({ state: "failed", error: e.message, ...(e.stale ? { stale: true } : {}), note: null });
      return { failed: e.message };
    }
  }
  set({ state: "sending", sending: { at: now(), pid: process.pid }, tried: { at: now() }, error: null, note: null, stale: false });
  ACTIVE.add(id);
  try {
    if (!said) {
      const item = c.snap.items[x.item] ?? findItem(c.snap, x.item);
      if (!item) throw new Fail("Invalid", `${x.item} is not an item of this project any more`);
      const got = await sendDirect(c, entry, item, p.do, x.op, { by, for: p.for, proposal: p.id });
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
      set({ state: "unsure", sending: null, error: e.message });
      if (said) {
        try {
          const found = await said.look(c, p, x);
          if (found) return sent(found, { found: true });
        } catch (err) {
          if (!(err instanceof GhError || err instanceof Fail)) throw err;
        }
      }
      set({ note: said ? "Not found on GitHub when looked for: look there, then send it again (it is looked for again first)." : "GitHub does not have it so: it may be sent again (sending it again changes nothing more when it is so)." });
      return { unsure: true };
    }
    if (e instanceof GhError || e instanceof Fail) {
      set({ state: "failed", sending: null, error: e.message });
      return { failed: e.message };
    }
    set({ state: "unsure", sending: null, error: String(e?.message ?? e) });
    throw e;
  } finally {
    ACTIVE.delete(id);
  }
}

/** The person's ×: they do not want it. */
export function leave(entry, id) {
  const store = new Proposals(entry.id);
  const v = store.load();
  const p = v.list.find((x) => x.id === id);
  if (!p) throw new Fail("NotFound", `no proposal ${id}`);
  if (p.queuedAt || p.state === "sending") throw new Fail("Invalid", `${id} is being sent`);
  if (!SENDABLE.includes(p.state)) throw new Fail("Invalid", `${id} is ${p.state}`);
  Object.assign(p, { state: "left", left: { at: now() } });
  store.save(v);
  return p;
}

// ---- after: what a Project's workflows did, and Undo ----

/**
 * After the Project was read again a few seconds after the person's sends:
 * a new issue it added by itself (its workflow for sub-issues), with the
 * Status it gave, kept on the change. [{change, item, did}].
 */
export function noteMade(entry, snap, ids) {
  if (!ids?.length) return [];
  const log = new Changes(entry.id);
  const v = log.load();
  const noted = [];
  for (const id of ids) {
    const change = v.list.find((x) => x.id === id);
    if (change?.do !== "new-issue" || change.workflow || change.made?.itemId) continue;
    const item = snap.items[change.made?.key];
    if (item?.inProject !== true) continue;
    const status = snap.project?.status;
    change.workflow = { added: true, ...(status ? { field: status, to: item.fields?.[status] ?? null } : {}), at: snap.syncedAt };
    noted.push({ change: id, item: item.key, did: `added it to the Project${status && item.fields?.[status] ? `, ${status} ${item.fields[status]}` : ""}` });
  }
  if (noted.length) log.save(v);
  return noted;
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
  const no = (why) => ({ refused: why, change: id });
  let words;
  let also = [];
  if (change.noUndo) return no(change.noUndo);
  if (change.do === "comment") {
    const d = await graphql(COMMENT_NOW, { id: m.commentId }).catch((e) => {
      if (e instanceof GhError && e.kind === "notfound") return { node: null };
      throw e;
    });
    if (!d.node) return no(`the comment on ${refWord(snap, m.subject)} is gone already`);
    if (d.node.body !== m.body) return no(`the comment on ${refWord(snap, m.subject)} was edited since: left as it is`);
    await ghChange("mutation DeleteComment($input: DeleteIssueCommentInput!) { deleteIssueComment(input: $input) { clientMutationId } }", { input: { id: m.commentId } });
    words = "the comment deleted";
  } else if (change.do === "new-issue") {
    const cur = await readText(m.key);
    if (!cur) return no(`${refWord(snap, m.key)} is not on GitHub any more`);
    if (cur.state !== "OPEN") return no(`${refWord(snap, m.key)} is closed already: left as it is`);
    if (cur.title !== m.title || cur.body !== m.body) return no(`${refWord(snap, m.key)} was edited since: left as it is`);
    await mutate("closeIssue", { issueId: m.id, stateReason: "NOT_PLANNED" });
    words = `${refWord(snap, m.key)} closed as not planned`;
    also = ["An issue cannot be taken away once it is made: it is closed as not planned, and stays on GitHub."];
    if (snap.items[m.key]) Object.assign(snap.items[m.key], { state: "closed", reason: "not_planned", closedAt: now() });
  } else if (change.do === "edit" || change.do === "draft-edit") {
    const cur = change.do === "edit" ? await readText(change.item) : await readDraft(change.item.slice("draft:".length));
    if (!cur || cur.issue) return no(`${change.do === "edit" ? refWord(snap, change.item) : "the draft"} is not there any more`);
    if (Object.entries(m.after).some(([k, v]) => cur[k] !== v)) return no(`${change.do === "edit" ? refWord(snap, change.item) : "the draft"} was edited since: left as it is`);
    if (change.do === "edit" && m.kind === "pr") await ghChange("mutation UpdatePullRequestText($input: UpdatePullRequestInput!) { updatePullRequest(input: $input) { pullRequest { id } } }", { input: { pullRequestId: m.id, ...m.before } });
    else if (change.do === "edit") await ghChange("mutation UpdateIssueText($input: UpdateIssueInput!) { updateIssue(input: $input) { issue { id } } }", { input: { id: m.id, ...m.before } });
    else await ghChange("mutation UpdateDraft($input: UpdateProjectV2DraftIssueInput!) { updateProjectV2DraftIssue(input: $input) { draftIssue { id } } }", { input: { draftIssueId: m.draftId, ...m.before } });
    words = `${Object.keys(m.before).join(" and ")} set back`;
    also = ["GitHub keeps the edit history: the words sent stay readable there."];
    if (change.do === "edit" && snap.items[change.item] && m.before.title !== undefined) snap.items[change.item].title = m.before.title;
  } else if (change.do === "draft") {
    const cur = await readDraft(m.itemId);
    if (!cur) return no("the draft is gone already");
    if (cur.issue) return no(`the draft became ${refWord(snap, cur.issue.key)}: left as it is`);
    if (cur.title !== m.title || cur.body !== m.body) return no("the draft was edited since: left as it is");
    await mutate("deleteProjectV2Item", { projectId: projectId(c), itemId: m.itemId });
    words = "the draft deleted";
    delete snap.items[`draft:${m.itemId}`];
  } else return no(`${id} has no way back`);
  const log = new Changes(entry.id);
  const v = log.load();
  const back = { id: `c${v.next}`, at: now(), by, for: { undo: id }, item: change.item, title: change.title, do: change.do, what: `undo ${id}: ${words}`, undone: null, undoOf: id, ...(also.length ? { also } : {}) };
  v.next += 1;
  v.list.push(back);
  const first = v.list.find((x) => x.id === id);
  first.undone = { at: back.at, by: back.id };
  log.save(v);
  saveSnapshot(entry.id, snap);
  return { undone: id, change: back.id, what: back.what, ...(also.length ? { also } : {}) };
}

// ---- for the page and the command ----

/** A proposal as the page and `proposals` show it. */
const shown = (p) => ({
  id: p.id,
  at: p.at,
  do: p.do,
  state: p.queuedAt && SENDABLE.includes(p.state) ? "queued" : p.state,
  for: p.for,
  said: p.said ?? null,
  what: p.what,
  why: p.why ?? null,
  needs: p.needs ?? [],
  target: p.target,
  content: p.content,
  public: p.public === true,
  mentions: p.mentions ?? [],
  rev: p.rev,
  ...(p.revised ? { revised: p.revised } : {}),
  ...(p.error ? { error: p.error } : {}),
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

/** `proposals`: what waits (or every one, `all`), newest last. */
export function proposalsList(entry, { all = false } = {}) {
  const v = new Proposals(entry.id).load();
  return v.list.filter((p) => all || SENDABLE.includes(p.state) || p.state === "sending").map(shown);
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
    .map((p) => ({ id: p.id, title: p.content.title, repo: p.content.repo, parent: parentOf(p.content.parent), state: p.queuedAt && SENDABLE.includes(p.state) ? "queued" : p.state, labels: p.content.labels, milestone: p.content.milestone }));
}
