// Marks: the person's own quick changes, made with a key on the page (L a
// label, M the milestone, A an assignee, E close or reopen; in a GitHub
// Project S its Status and ⇧S another field) on the checked items or the
// chosen one. A mark is not sent when it is made: it is shown dashed on the
// item's row and card, and in Comments' "Not sent yet" beside what the
// person wrote on that item; it is kept here, so a refresh keeps it, and it
// is changed with the same key or taken back with × until the person sends
// it (Send all, or the item's own Send). Then the page's process sends it
// as the changes that can be undone are sent (apply.mjs's sendDirect,
// through the proposals' queue: one request a second, exactly as the person
// saw it, its rev): the item is read again first, its old value kept, and
// it is in Changes with Undo. No agent sends a mark or acts on one: the
// `comments` command shows them as the person's drafts.
//
// Review's "Move these" (cards whose Status is behind the facts) makes the
// marks it moves and sends them at once, the same way.
//
// `data/<id>/marks.json`: {next, list}, as proposals.json. A mark: {id
// ("m1"), at, by: "page", for: "marks" | "review", do, slot, content: {item,
// op}, what, target: {key, title}, state, rev, …}, with the proposals' states
// and fields (queued, sending, tried, problem, sent). One mark an item a
// slot: label, assignee, milestone, close (close or reopen), field:<name>.

import { graphql } from "./gh.mjs";
import { directWhat, Proposals, retryAt, revOf, startSend } from "./proposals.mjs";
import { Fail, ITEM_KEY, itemAt, now, shortRef } from "./store.mjs";

export const ASSIGNABLE = `query Assignable($owner: String!, $name: String!, $q: String) { repository(owner: $owner, name: $name) { assignableUsers(first: 20, query: $q) { nodes { login name } } } }`;

/** The states of a mark not sent yet (as a proposal's that waits). */
const OPEN = ["waiting", "failed", "unsure"];
/** How long a sent mark is kept (its change is in the log for good). */
const KEPT_MS = 3 * 24 * 3600 * 1000;
const MAX_ITEMS = 100;
export const MARK_KINDS = ["label", "assignee", "milestone", "close", "reopen", "field"];

export class Marks extends Proposals {
  constructor(id) {
    super(id, "marks.json");
  }
  get field() {
    return "mark";
  }
}

const ci = (a, b) => String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();
const busy = (m) => Boolean(m.queued) || m.state === "sending";
const slotOf = (kind, b) => (kind === "reopen" ? "close" : kind === "field" ? `field:${b.field}` : kind);
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

/** Whether a kind of mark can be on this item at all: {code} why not, or null. */
function notFor(snap, item, kind, b) {
  if (item.kind === "draft" && kind !== "field") return { code: "draft" };
  if (kind === "field") {
    if (!snap.project) return { code: "no-project" };
    if (item.inProject !== true) return { code: "not-in-project" };
  }
  return null;
}

/** The field a mark names, with the value as the Project has it: {field, to}. Throws Fail. */
function fieldValue(snap, b) {
  const f = (snap.project?.fields ?? []).find((x) => ci(x.name, b.field));
  if (!f || !["single", "iteration"].includes(f.type)) throw new Fail("Invalid", `the Project has no single-select or iteration field ${b.field}`);
  if (b.to === null || b.to === undefined || b.to === "") return { field: f.name, to: null };
  const v = f.type === "single" ? f.options.find((o) => ci(o.name, b.to))?.name : f.iterations.find((x) => ci(x.title, b.to))?.title;
  if (!v) throw new Fail("Invalid", `${f.name} has no ${b.to}`);
  return { field: f.name, to: v };
}

/**
 * The mark an item gets: the op it sends (only what is not so already), or
 * null when nothing is left to send. `had`: the item's mark of that slot.
 */
function opFor(snap, item, kind, b, had) {
  if (b.clear) return null;
  if (kind === "label" || kind === "assignee") {
    const name = kind === "label" ? String(b.name ?? "") : String(b.name ?? "").replace(/^@/, "");
    const now = kind === "label" ? item.labels ?? [] : (item.assignees ?? []).map((a) => (typeof a === "string" ? a : a.login));
    const op = { do: kind, add: [...(had?.op.add ?? [])].filter((x) => !ci(x, name)), remove: [...(had?.op.remove ?? [])].filter((x) => !ci(x, name)) };
    const has = now.some((x) => ci(x, name));
    if (b.to === "add" && !has) op.add.push(name);
    if (b.to === "remove" && has) op.remove.push(now.find((x) => ci(x, name)));
    return op.add.length || op.remove.length ? op : null;
  }
  if (kind === "milestone") return (item.milestone ?? null) === (b.to ?? null) ? null : { do: "milestone", to: b.to ?? null };
  if (kind === "reopen") return item.state === "open" ? null : { do: "reopen" };
  if (kind === "close") {
    if (item.state !== "open") return null;
    if (item.kind === "pr") return { do: "close" };
    return { do: "close", reason: b.reason, ...(b.reason === "duplicate" ? { duplicateOf: b.duplicateOf } : {}) };
  }
  if (kind === "field") return (item.fields?.[b.field] ?? null) === (b.to ?? null) ? null : { do: "field", field: b.field, to: b.to ?? null };
  return null;
}

/** The mark's change in the page's words, as the server says a proposed one ("label + bug", "close · duplicate of #41"). */
const whatOf = (snap, item, op) => `${shortRef(item, Object.keys(snap.repos ?? {}).length > 1)} · ${directWhat(snap, op.do, op)}`;

/** The request's kind and value, checked: {kind, b} with GitHub's names from the snapshot. Throws Fail. */
function checked(snap, b) {
  const kind = String(b?.kind ?? "");
  if (!MARK_KINDS.includes(kind)) throw new Fail("Invalid", `kind is one of ${MARK_KINDS.join(", ")}`);
  const out = { clear: b.clear === true };
  if (out.clear) return { kind, b: { ...out, ...(kind === "field" ? { field: fieldValue(snap, { field: b.field }).field } : {}) } };
  if (kind === "label" || kind === "assignee") {
    if (!["add", "remove", null].includes(b.to ?? null)) throw new Fail("Invalid", 'to is "add", "remove" or null (as it is)');
    const name = String(b.name ?? "").trim();
    if (kind === "label") {
      // A label of one of the project's repos (an item whose repo has none of that name is not sent, and says why).
      const all = Object.values(snap.repos ?? {}).flatMap((r) => (r.labels ?? []).map((l) => l.name));
      const real = all.find((x) => ci(x, name));
      if (!real) throw new Fail("Invalid", `no label ${name} in the project's repos`);
      return { kind, b: { name: real, to: b.to ?? null } };
    }
    const login = name.replace(/^@/, "");
    if (!LOGIN.test(login)) throw new Fail("Invalid", `${name} is not a GitHub login`);
    return { kind, b: { name: login, to: b.to ?? null } };
  }
  if (kind === "milestone") {
    if (b.to === null || b.to === undefined || b.to === "") return { kind, b: { to: null } };
    const all = Object.values(snap.repos ?? {}).flatMap((r) => (r.milestones ?? []).map((m) => m.title));
    const real = all.find((x) => ci(x, b.to));
    if (!real) throw new Fail("Invalid", `no open milestone ${b.to} in the project's repos`);
    return { kind, b: { to: real } };
  }
  if (kind === "close") {
    const reason = String(b.reason ?? "completed").toLowerCase().replace(/[\s-]+/g, "_");
    if (!["completed", "not_planned", "duplicate"].includes(reason)) throw new Fail("Invalid", "reason is completed, not_planned or duplicate");
    if (reason !== "duplicate") return { kind, b: { reason } };
    const d = itemAt(snap, b.duplicateOf);
    if (!d || d.kind !== "issue") throw new Fail("Invalid", "duplicateOf: another issue of this project");
    return { kind, b: { reason, duplicateOf: d.key } };
  }
  if (kind === "reopen") return { kind, b: {} };
  return { kind, b: fieldValue(snap, b) };
}

/**
 * Makes, changes or takes back one kind of mark on items (the person's key
 * on the page): {items: [key], kind, …} (label / assignee: name, to: "add" |
 * "remove" | null; milestone: to; close: reason, duplicateOf; reopen; field:
 * field, to; any: clear). Only what is not so already is kept. Answers
 * {marks: the items' marks now, refused: [{item, code}]}: an item the kind
 * cannot be on, or whose mark is being sent.
 */
export function setMarks(entry, snap, body) {
  const keys = Array.isArray(body?.items) ? [...new Set(body.items.map(String))] : [];
  if (!keys.length || keys.length > MAX_ITEMS) throw new Fail("Invalid", `items: 1 to ${MAX_ITEMS} of the project's`);
  // An item's key, or the request is not the page's: `__proto__` and the like are no item.
  if (!keys.every((k) => ITEM_KEY.test(k))) throw new Fail("Invalid", "items: the keys of the project's items (owner/name#12, draft:<id>)");
  const { kind, b } = checked(snap, body);
  const slot = slotOf(kind, b);
  const refused = [];
  const store = new Marks(entry.id);
  const marks = store.change((v) => {
    for (const key of keys) {
      const item = itemAt(snap, key);
      if (!item) {
        refused.push({ item: key, code: "gone" });
        continue;
      }
      const no = notFor(snap, item, kind, b);
      if (no) {
        refused.push({ item: key, ...no });
        continue;
      }
      const at = v.list.findIndex((m) => m.target.key === key && m.slot === slot && (OPEN.includes(m.state) || busy(m)));
      const had = at >= 0 ? v.list[at] : null;
      if (had && busy(had)) {
        refused.push({ item: key, code: "sending" });
        continue;
      }
      // Close and reopen share a slot: one takes the other's place.
      const op = opFor(snap, item, kind, b, had && had.do === (kind === "reopen" ? "reopen" : kind) ? had.content : null);
      // A mark sent once and not clearly is dropped and made new: what its try did stays its own.
      if (had && (!op || had.tried)) v.list.splice(at, 1);
      if (!op) continue;
      if (had && !had.tried) {
        Object.assign(had, { at: now(), do: op.do, content: { item: key, op }, what: whatOf(snap, item, op), state: "waiting", error: null, note: null, problem: null });
        had.rev = revOf(had);
        continue;
      }
      const m = { id: `m${v.next}`, at: now(), by: "page", for: "marks", do: op.do, slot, content: { item: key, op }, what: whatOf(snap, item, op), target: { key, title: item.title }, needs: [], state: "waiting" };
      v.next += 1;
      m.rev = revOf(m);
      v.list.push(m);
    }
    // Sent ones are in the change log for good: kept here a few days only.
    v.list = v.list.filter((m) => !(m.state === "sent" && Date.now() - Date.parse(m.sent?.at ?? m.at) > KEPT_MS));
    return v.list.filter((m) => keys.includes(m.target.key) && (OPEN.includes(m.state) || busy(m)));
  });
  return { marks: marks.map(shownMark), refused };
}

/** The person's × on a mark: it is not sent. */
export function dropMark(entry, id) {
  return new Marks(entry.id).change((v) => {
    const at = v.list.findIndex((m) => m.id === id);
    if (at < 0) throw new Fail("NotFound", `no mark ${id}`);
    const m = v.list[at];
    if (busy(m)) throw new Fail("Invalid", `${id} is being sent`);
    if (!OPEN.includes(m.state)) throw new Fail("Invalid", `${id} is ${m.state}`);
    v.list.splice(at, 1);
    return { dropped: id };
  });
}

/** What the page shows of a mark. */
const shownMark = (m) => ({
  id: m.id,
  at: m.at,
  for: m.for,
  do: m.do,
  slot: m.slot,
  item: m.target.key,
  op: m.content.op,
  what: m.what,
  state: m.queued && OPEN.includes(m.state) ? "queued" : m.state,
  rev: revOf(m),
  ...(retryAt(m) ? { retryAt: retryAt(m) } : {}),
  ...(m.problem ? { problem: m.problem } : {}),
  ...(m.error ? { error: m.error } : {}),
  ...(m.note ? { note: m.note } : {}),
});

/**
 * The marks not sent yet (and those being sent), for the page: `list`, and
 * `warn` by mark: what the snapshot already says will turn it down (its repo
 * is archived, or has no such label or milestone), so the person sees it
 * before sending.
 */
export function marksView(entry, snap) {
  const list = new Marks(entry.id).load().list.filter((m) => OPEN.includes(m.state) || busy(m)).map(shownMark);
  for (const m of list) {
    const item = itemAt(snap, m.item);
    const repo = item?.repo ? snap.repos?.[item.repo] : null;
    if (!item) m.warn = "gone";
    else if (repo?.archived && m.do !== "field") m.warn = "archived";
    else if (m.do === "label" && repo && m.op.add.some((x) => !(repo.labels ?? []).some((l) => ci(l.name, x)))) m.warn = "missing";
    else if (m.do === "milestone" && repo && m.op.to && !(repo.milestones ?? []).some((x) => ci(x.title, m.op.to))) m.warn = "missing";
  }
  return list;
}

/** The marks the person sends, with the revs they saw: [{id, rev}] (Send all, or one item's). As proposals are, by this process. */
export function sendMarks(entry, picks) {
  return startSend(entry, picks, { by: "page", store: new Marks(entry.id) });
}

/**
 * Review's "Move these": the cards whose Status is behind the facts, each to
 * where the facts put it ({item, from, to} as the person saw them), sent at
 * once as marks are. One whose Status is not `from` any more, or that the
 * person marked already, is not moved, and says why.
 */
export function moveThese(entry, snap, moves) {
  const status = snap.project?.status;
  if (!status) throw new Fail("Invalid", "this project is not a GitHub Project with a Status field");
  if (!Array.isArray(moves) || !moves.length || moves.length > MAX_ITEMS) throw new Fail("Invalid", `moves: 1 to ${MAX_ITEMS} of [{item, from, to}]`);
  const refused = [];
  const store = new Marks(entry.id);
  const picks = store.change((v) => {
    const out = [];
    for (const mv of moves) {
      const item = itemAt(snap, String(mv?.item ?? ""));
      if (!item || item.inProject !== true) {
        refused.push({ item: mv?.item ?? null, code: "not-in-project" });
        continue;
      }
      let to;
      try {
        to = fieldValue(snap, { field: status, to: mv.to }).to;
      } catch {
        refused.push({ item: item.key, code: "no-option" });
        continue;
      }
      if ((item.fields?.[status] ?? null) !== (mv.from ?? null)) {
        refused.push({ item: item.key, code: "changed" });
        continue;
      }
      if (v.list.some((m) => m.target.key === item.key && m.slot === `field:${status}` && (OPEN.includes(m.state) || busy(m)))) {
        refused.push({ item: item.key, code: "marked" });
        continue;
      }
      // What the person was shown it is now goes with it: moved on GitHub since, it is not moved over that.
      const op = { do: "field", field: status, to, from: mv.from ?? null };
      const m = { id: `m${v.next}`, at: now(), by: "page", for: "review", do: "field", slot: `field:${status}`, content: { item: item.key, op }, what: whatOf(snap, item, op), target: { key: item.key, title: item.title }, needs: [], state: "waiting" };
      v.next += 1;
      m.rev = revOf(m);
      v.list.push(m);
      out.push({ id: m.id, rev: m.rev });
    }
    return out;
  });
  if (!picks.length) return { started: [], refused, run: null };
  const r = sendMarks(entry, picks);
  return { started: r.started, refused: [...refused, ...r.refused], run: r.run };
}

/** The marks for the agent's `comments`: the person's drafts, not sent and not for it to send or apply. */
export function marksForAgent(entry) {
  const list = new Marks(entry.id).load().list.filter((m) => OPEN.includes(m.state) || busy(m));
  const by = new Map();
  for (const m of list) (by.get(m.target.key) ?? by.set(m.target.key, []).get(m.target.key)).push(m.what.split(" · ").slice(1).join(" · ") || m.what);
  return [...by].map(([item, marks]) => ({ marks: true, state: "pending", item, title: list.find((m) => m.target.key === item)?.target.title ?? null, what: marks, note: "The person's own marks, not sent: the page sends them itself when the person sends them. Not for you to send, apply or act on." }));
}

/** Who GitHub lets be assigned in a repo, whose login or name has `q`: for a name the page has not seen. [{login, name}]. */
export async function assignable(repo, q) {
  const [owner, name] = repo.split("/");
  const d = await graphql(ASSIGNABLE, { owner, name, q: q || null });
  return (d.repository?.assignableUsers?.nodes ?? []).map((u) => ({ login: u.login, name: u.name ?? null }));
}
