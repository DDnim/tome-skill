// The person's comments and the agent's replies, the same protocol as every
// tome skill: a thread is pending (kept, not sent), queued (sent, no agent
// took it), taken, or answered; Send all sends the pending ones together as
// one batch.
//
// `<home>/comments/<project id>/comments.json`: {project, next, threads}. A
// thread: {id, n, at, anchor, messages: [{from: "user" | "agent", text, at}],
// sent, taken, batch, resolved}. `anchor` (null: the whole project):
// {items: [{key, title, state}], part, group, label}: the items it points at
// with their title and state when it was sent; `part` a part of one item (a
// check, a review thread, a file); `group` the group it was made on (Now's,
// a List group, a Review finding, a block in People: a person, or an option
// of the field it is split by; a column of the Board, a parent in Tree),
// which is turned into its items the moment it is sent; `proposal` a
// proposal of the agent's that waits on the page ({id, do, what, title}):
// the agent answers it with `replaces` or `withdraw` (see proposals.mjs).

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Proposals } from "./proposals.mjs";
import { atomicWrite, Fail, homeDir, itemAt, now, readJson } from "./store.mjs";
import { withViewKeys } from "./saved.mjs";
import { expandGroup } from "./views.mjs";

const MAX_COMMENT = 8000;
const MAX_ITEMS = 200;

function commentText(v) {
  const text = typeof v === "string" ? v.trim() : "";
  if (!text) throw new Fail("Invalid", "the comment has no text");
  if (text.length > MAX_COMMENT) throw new Fail("Invalid", "the comment is too long");
  return text;
}

const lastOf = (t) => t.messages[t.messages.length - 1];
export function threadState(t) {
  if (lastOf(t)?.from !== "user") return "answered";
  return !t.sent ? "pending" : !t.taken ? "queued" : "taken";
}
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The order threads go to an agent: as they were sent; those sent together, as they were written. */
export const byQueue = (a, b) => cmp(a.sent ?? "", b.sent ?? "") || cmp(lastOf(a)?.at ?? "", lastOf(b)?.at ?? "") || a.n - b.n;

const PARTS = ["check", "review", "file", "comment", "sub-issue", "body"];
const pin = (snap, key) => {
  const i = itemAt(snap, key);
  return i ? { key, title: i.title, state: i.kind === "pr" && i.state === "open" && i.draft ? "draft" : i.state } : null;
};

/** A comment's place as the page gives it, checked against the snapshot. */
export function cleanAnchor(snap, a) {
  if (a === null || a === undefined) return null;
  if (typeof a !== "object" || Array.isArray(a)) throw new Fail("Invalid", "anchor");
  const keys = Array.isArray(a.items) ? a.items.filter((k) => typeof k === "string").slice(0, MAX_ITEMS) : [];
  const items = keys.map((k) => pin(snap, k));
  if (items.some((x) => !x)) throw new Fail("Invalid", "anchor.items: not an item of this project");
  let part = null;
  if (a.part !== undefined && a.part !== null) {
    if (typeof a.part !== "object" || !PARTS.includes(a.part.kind) || typeof a.part.name !== "string" || !a.part.name || a.part.name.length > 400) throw new Fail("Invalid", "anchor.part");
    if (items.length !== 1) throw new Fail("Invalid", "anchor.part: a part is of one item");
    part = { kind: a.part.kind, name: a.part.name, ...(typeof a.part.detail === "string" ? { detail: a.part.detail.slice(0, 400) } : {}) };
  }
  let group = null;
  if (a.group !== undefined && a.group !== null) {
    if (typeof a.group !== "object" || !["now", "list", "review", "people", "board", "tree"].includes(a.group.view)) throw new Fail("Invalid", "anchor.group");
    // People split by a field names it (`by`); by assignee it has none. A Board's column names what its columns are ("stage" or a field).
    if (a.group.view === "people" && a.group.by !== undefined && a.group.by !== null && (typeof a.group.by !== "string" || !a.group.by)) throw new Fail("Invalid", "anchor.group.by");
    if (a.group.view === "board" && (typeof a.group.by !== "string" || !a.group.by || (a.group.value !== null && typeof a.group.value !== "string"))) throw new Fail("Invalid", "anchor.group: a column is {view: \"board\", by, value}");
    // A parent in Tree, by its key.
    if (a.group.view === "tree" && (typeof a.group.parent !== "string" || !a.group.parent)) throw new Fail("Invalid", "anchor.group: a parent is {view: \"tree\", parent}");
    group = JSON.parse(JSON.stringify(a.group));
    if (JSON.stringify(group).length > 2000) throw new Fail("Invalid", "anchor.group");
    // A saved view in its filter: its number, name and the sync it was asked at; its items are the ones asked then (never sent in).
    const f = group.filter;
    if (f && typeof f === "object" && !Array.isArray(f)) {
      delete f.keys;
      if (f.view !== undefined && f.view !== null && (!Number.isInteger(f.view) || typeof f.asked !== "string" || (f.viewName !== undefined && typeof f.viewName !== "string"))) throw new Fail("Invalid", "anchor.group: a saved view is {view: its number, viewName, asked: the sync}");
    }
  }
  let proposal = null;
  if (a.proposal !== undefined && a.proposal !== null) {
    const p = a.proposal;
    if (typeof p !== "object" || typeof p.id !== "string" || !/^p\d{1,9}$/.test(p.id) || typeof p.do !== "string" || p.do.length > 40) throw new Fail("Invalid", "anchor.proposal");
    if (items.length > 1 || part || group) throw new Fail("Invalid", "anchor.proposal: a proposal is on its own");
    proposal = { id: p.id, do: p.do, what: typeof p.what === "string" ? p.what.slice(0, 400) : null, title: typeof p.title === "string" ? p.title.slice(0, 400) : null };
  }
  if (!items.length && !group && !proposal) throw new Fail("Invalid", "anchor: no items");
  const label = typeof a.label === "string" ? a.label.slice(0, 200) : null;
  return { items, part, group, label, ...(proposal ? { proposal } : {}) };
}

/**
 * A group's items the moment the comment is sent. A group of a saved view
 * (its filter names the view and the sync it was asked at): the ids GitHub
 * gave then, never asked again; that batch gone, none.
 */
function expand(snap, thread, id) {
  const a = thread.anchor;
  if (!a?.group || a.expandedAt) return;
  let group = a.group;
  const f = group.filter;
  if (f && typeof f === "object" && f.view !== undefined && f.view !== null) {
    let keys = new Set();
    try {
      keys = withViewKeys(id, f).keys;
    } catch (e) {
      if (!(e instanceof Fail)) throw e;
      a.viewGone = true;
    }
    group = { ...group, filter: { ...f, keys } };
  }
  a.items = expandGroup(snap, group).slice(0, MAX_ITEMS).map((k) => pin(snap, k)).filter(Boolean);
  a.expandedAt = now();
}

export class Comments {
  get root() {
    return path.join(homeDir(), "comments");
  }

  file(id) {
    return path.join(this.root, id, "comments.json");
  }

  /** `p`: an opened project ({id}). */
  load(p) {
    const v = readJson(this.file(p.id));
    if (v && Array.isArray(v.threads)) return { project: p.id, next: Number(v.next) || v.threads.length + 1, threads: v.threads };
    return { project: p.id, next: 1, threads: [] };
  }

  store(data) {
    atomicWrite(this.file(data.project), JSON.stringify(data, null, 2));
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
      if (v && v.project === name && Array.isArray(v.threads)) out.push(v);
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

  pending(id) {
    const got = this.find(id);
    if (got.thread.resolved || threadState(got.thread) !== "pending") throw new Fail("Invalid", "the comment is not waiting to be sent");
    return got;
  }

  add(p, snap, { anchor, text, send }) {
    const body = commentText(text);
    const where = cleanAnchor(snap, anchor);
    const data = this.load(p);
    const at = now();
    const thread = { id: crypto.randomBytes(5).toString("hex"), n: data.next, at, anchor: where, messages: [{ from: "user", text: body, at }], sent: send ? at : null, taken: null, batch: null, resolved: false };
    if (send) expand(snap, thread, data.project);
    data.next += 1;
    data.threads.push(thread);
    this.store(data);
    return thread;
  }

  /** One more message. The person's opens the thread again, sent alone or kept pending; an agent's may resolve it. */
  say(id, from, text, { send = false, resolve = false, snap = null } = {}) {
    const { data, thread } = this.find(id);
    const at = now();
    thread.messages.push({ from, text: commentText(text), at });
    if (from === "user") {
      thread.sent = send ? at : null;
      thread.taken = null;
      thread.batch = null;
      thread.resolved = false;
      if (send && snap) expand(snap, thread, data.project);
    } else if (resolve) thread.resolved = true;
    this.store(data);
    return { data, thread };
  }

  send(id, snap) {
    const { data, thread } = this.pending(id);
    thread.sent = now();
    thread.taken = null;
    thread.batch = null;
    expand(snap, thread, data.project);
    this.store(data);
    return { data, thread };
  }

  sendAll(p, snap) {
    const data = this.load(p);
    const threads = data.threads.filter((t) => !t.resolved && threadState(t) === "pending").sort(byQueue);
    const at = now();
    const batch = threads.length > 1 ? crypto.randomBytes(4).toString("hex") : null;
    for (const t of threads) {
      Object.assign(t, { sent: at, taken: null, batch });
      expand(snap, t, data.project);
    }
    if (threads.length) this.store(data);
    return { data, threads, batch };
  }

  unsend(id) {
    const { data, thread } = this.find(id);
    if (thread.resolved || threadState(thread) !== "queued") throw new Fail("Invalid", "the comment is not waiting for an agent");
    thread.sent = null;
    thread.batch = null;
    this.store(data);
    return { data, thread };
  }

  edit(id, text) {
    const { data, thread } = this.pending(id);
    lastOf(thread).text = commentText(text);
    this.store(data);
    return { data, thread };
  }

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

  /** Every thread sent and not yet taken (of that project; null: of any), marked taken, in the order sent. */
  take(p) {
    const out = [];
    const at = now();
    for (const data of p === null ? this.all() : [this.load(p)]) {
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

/**
 * A thread as an agent reads it: the items it points at with how they were
 * when it was sent, and (`now`) how they are now when that changed.
 */
export function describeThread(entry, snap, thread, title) {
  const a = thread.anchor;
  const items = (a?.items ?? []).map((i) => {
    const cur = snap?.items?.[i.key];
    const curState = cur ? (cur.kind === "pr" && cur.state === "open" && cur.draft ? "draft" : cur.state) : null;
    const changed = !cur ? { gone: true } : cur.title !== i.title || curState !== i.state ? { now: { title: cur.title, state: curState } } : {};
    return { key: i.key, title: i.title, state: i.state, ...changed };
  });
  // A proposal: as it was pointed at, and how it is now (the agent replaces or withdraws only one that waits).
  let proposal = null;
  if (a?.proposal) {
    const cur = entry ? new Proposals(entry.id).find(a.proposal.id) : null;
    proposal = { ...a.proposal, now: cur ? { state: cur.state, what: cur.what, ...(cur.state === "waiting" ? { content: cur.content } : {}), ...(cur.error ? { error: cur.error } : {}) } : { gone: true } };
  }
  return {
    id: thread.id,
    n: thread.n,
    project: entry ? { id: entry.id, title, ...(entry.kind === "project" ? { project: entry.project.url } : { repos: entry.repos }) } : null,
    about: !a ? "project" : a.proposal ? "proposal" : a.part ? "part" : a.group ? "group" : items.length === 1 ? "item" : "items",
    items,
    ...(proposal ? { proposal } : {}),
    ...(a?.part ? { part: a.part } : {}),
    ...(a?.group ? { group: a.group, label: a.label ?? null } : {}),
    // A group of a saved view: which one, and the sync its items were asked at (its name was written on GitHub: data).
    ...(Number.isInteger(a?.group?.filter?.view) ? { savedView: { number: a.group.filter.view, name: a.group.filter.viewName ?? null, asked: a.group.filter.asked, ...(a.viewGone ? { gone: "its items as asked then are not kept any more: the group is empty" } : {}) } } : {}),
    messages: thread.messages,
    state: threadState(thread),
    sent: Boolean(thread.sent),
    batch: thread.batch ?? null,
    resolved: thread.resolved,
    ...(entry ? {} : { note: "this project was closed" }),
  };
}
