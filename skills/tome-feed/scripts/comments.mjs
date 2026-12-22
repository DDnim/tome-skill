// The person's comments on a feed, and the queue they reach an agent by: the
// same rules as in every tome skill. `<feed's dir>/comments.json`: {next,
// threads}. A thread: {id, n, at, anchor, ask, messages: [{from: "user" |
// "agent", text, at}], sent, taken, batch, resolved}. `anchor`: {item, quote,
// heading} (quote null: the whole article), {source} (one source), {view}
// ("today", "dropped", "rules", "sources"); null: the whole feed. `ask`: what
// a button of the page asked for ("judge": the new items; "translate": the
// article), null for words of the person's own.

import crypto from "node:crypto";
import path from "node:path";
import { atomicWrite, Fail, locked, now, readJson } from "./store.mjs";

const MAX_COMMENT = 8000;
const MAX_QUOTE = 4000;
const ASK_AGAIN_MS = 10 * 60000;
const VIEWS = ["today", "dropped", "rules", "sources", "saved"];
export const ASKS = ["judge", "translate"];

function commentText(v, { empty = false } = {}) {
  const text = typeof v === "string" ? v.trim() : "";
  if (!text && !empty) throw new Fail("Invalid", "the comment has no text");
  if (text.length > MAX_COMMENT) throw new Fail("Invalid", "the comment is too long");
  return text;
}
function cleanAnchor(a) {
  if (a === null || a === undefined) return null;
  if (Number.isInteger(a.item) && a.item > 0) {
    const quote = typeof a.quote === "string" && a.quote.trim() ? a.quote.trim().slice(0, MAX_QUOTE) : null;
    return { item: a.item, quote, heading: quote && typeof a.heading === "string" && a.heading ? a.heading.slice(0, 200) : null };
  }
  if (typeof a.source === "string") return { source: a.source.slice(0, 40) };
  if (VIEWS.includes(a.view)) return { view: a.view };
  throw new Fail("Invalid", "anchor");
}

const lastOf = (t) => t.messages[t.messages.length - 1];
/** What a thread waits for: "pending" (kept, not sent), "queued" (no agent took it yet), "taken", "answered" (the agent spoke last). */
export function threadState(t) {
  if (lastOf(t)?.from !== "user") return "answered";
  return !t.sent ? "pending" : !t.taken ? "queued" : "taken";
}
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The order threads go to an agent: as they were sent; those sent together, as they were written. */
const byQueue = (a, b) => cmp(a.sent ?? "", b.sent ?? "") || cmp(lastOf(a)?.at ?? "", lastOf(b)?.at ?? "") || a.n - b.n;

export class Comments {
  constructor(feed) {
    this.feed = feed;
    this.file = path.join(feed.dir, "comments.json");
  }
  load() {
    const v = readJson(this.file);
    return v && Array.isArray(v.threads) ? v : { next: 1, threads: [] };
  }
  get threads() {
    return this.load().threads;
  }
  change(fn) {
    return locked(this.feed.dir, () => {
      const data = this.load();
      const out = fn(data);
      atomicWrite(this.file, JSON.stringify(data, null, 2));
      return out;
    });
  }
  /** Changes one thread, which has to be in one of `states` when they are given. */
  one(id, states, fn) {
    return this.change((data) => {
      const t = data.threads.find((x) => x.id === id);
      if (!t) throw new Fail("NotFound", `no comment ${id}`);
      if (states && (t.resolved || !states.includes(threadState(t)))) throw new Fail("Invalid", `the comment is ${t.resolved ? "resolved" : threadState(t)}`);
      return fn(t, data) ?? t;
    });
  }
  /** The numbers of the items talked about. */
  items() {
    return new Set(this.threads.map((t) => t.anchor?.item).filter(Boolean));
  }

  add({ anchor, text, send, ask = null }) {
    if (ask !== null && !ASKS.includes(ask)) throw new Fail("Invalid", "ask");
    const where = cleanAnchor(anchor);
    if (where?.item) this.feed.item(where.item);
    const body = commentText(text);
    return this.change((data) => {
      const same = ask && data.threads.find((t) => t.ask === ask && !t.resolved && ["queued", "taken"].includes(threadState(t)) && t.anchor?.item === where?.item);
      const at = now();
      if (same) {
        // Pressed twice: asked once. Taken long ago and nothing came of it: asked again.
        if (same.taken && Date.now() - Date.parse(same.taken) > ASK_AGAIN_MS) Object.assign(same, { sent: at, taken: null });
        return same;
      }
      const t = { id: crypto.randomBytes(5).toString("hex"), n: data.next++, at, anchor: where, ask, messages: [{ from: "user", text: body, at }], sent: send ? at : null, taken: null, batch: null, resolved: false };
      data.threads.push(t);
      return t;
    });
  }
  say(id, from, text, { send = false, resolve = false } = {}) {
    const body = commentText(text);
    return this.one(id, null, (t) => {
      const at = now();
      t.messages.push({ from, text: body, at });
      if (from === "user") Object.assign(t, { sent: send ? at : null, taken: null, batch: null, resolved: false });
      else if (resolve) t.resolved = true;
    });
  }
  send(id) {
    return this.one(id, ["pending"], (t) => void Object.assign(t, { sent: now(), taken: null, batch: null }));
  }
  /** Sends every pending thread together, as one batch. */
  sendAll() {
    return this.change((data) => {
      const list = data.threads.filter((t) => !t.resolved && threadState(t) === "pending").sort(byQueue);
      const batch = list.length > 1 ? crypto.randomBytes(4).toString("hex") : null;
      const at = now();
      for (const t of list) Object.assign(t, { sent: at, taken: null, batch });
      return { threads: list, batch };
    });
  }
  unsend(id) {
    return this.one(id, ["queued"], (t) => void Object.assign(t, { sent: null, batch: null }));
  }
  edit(id, text) {
    const body = commentText(text);
    return this.one(id, ["pending"], (t) => void (lastOf(t).text = body));
  }
  /** Deletes a pending thread's last words; the whole thread when they were all it held. */
  drop(id) {
    return this.one(id, ["pending"], (t, data) => {
      if (t.messages.length > 1) t.messages.pop();
      else data.threads = data.threads.filter((x) => x !== t);
    });
  }
  /** What a button asked for is done: its thread is closed. */
  answered(ask, item) {
    const mine = (t) => t.ask === ask && !t.resolved && t.anchor?.item === item;
    if (this.threads.some(mine)) this.change((data) => data.threads.filter(mine).forEach((t) => (t.resolved = true)));
  }
  resolve(id, resolved) {
    return this.one(id, null, (t) => void (t.resolved = Boolean(resolved)));
  }
  /** Every thread sent and not yet taken, marked taken, in the order sent. */
  take() {
    if (!this.threads.some((t) => !t.resolved && threadState(t) === "queued")) return [];
    return this.change((data) => {
      const mine = data.threads.filter((t) => !t.resolved && threadState(t) === "queued").sort(byQueue);
      const at = now();
      for (const t of mine) t.taken = at;
      return mine;
    });
  }
}

/** A thread as an agent reads it. */
export function describe(feed, t) {
  const out = { id: t.id, n: t.n, feed: feed.root, about: "the whole feed" };
  if (t.anchor?.item) {
    const it = feed.data().items.find((i) => i.n === t.anchor.item);
    Object.assign(out, { about: "an item", item: t.anchor.item, title: it?.title ?? null, link: it?.link ?? null, verdict: it?.judge ? { v: it.judge.v, why: it.judge.why } : null, quote: t.anchor.quote, heading: t.anchor.heading });
  } else if (t.anchor?.source) {
    const s = feed.config().sources.find((x) => x.id === t.anchor.source);
    Object.assign(out, { about: "a source", source: t.anchor.source, title: s?.title ?? null });
  } else if (t.anchor?.view) out.about = `the view ${t.anchor.view}`;
  return { ...out, ask: t.ask, messages: t.messages, state: threadState(t), sent: Boolean(t.sent), batch: t.batch ?? null, resolved: t.resolved };
}
