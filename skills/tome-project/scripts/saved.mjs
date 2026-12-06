// A GitHub Project's saved views, as GitHub keeps them (sync reads them: a
// name, a layout, a filter in GitHub's own words, a sort, a grouping, a
// Board's column field), and the items each one picks.
//
// The filter is never read here: GitHub is asked for the ids of the items it
// picks (`items(query:)`, ids only, 1 point a page of 100), with the filter
// passed as it is, so what a view shows is what GitHub's would. Asked once
// per view and sync, when the person (or `--view`) picks it, and kept in
// `data/<id>/views.json` by view and sync: a comment on a group made while a
// view was picked names that batch, and is expanded with those ids. The file
// is read, changed and written under its lock (the page's process and a
// command may ask at once). A GitHub Enterprise Server older than 3.20
// cannot filter by a saved view: the views are listed, and asking one is
// refused with why. Sorted by its one sort field (a single-select by its
// options' order, an iteration by the iterations'); by more than one, or
// none, as the items are placed on the board.

import path from "node:path";
import { graphql } from "./gh.mjs";
import { need, withAccount } from "./host.mjs";
import { atomicWrite, dataDir, Fail, now, readJson, withLock } from "./store.mjs";

export const VIEW_ITEMS = `query ViewItems($id: ID!, $q: String!, $endCursor: String) {
  rateLimit { cost remaining limit resetAt }
  node(id: $id) { ... on ProjectV2 { items(first: 100, after: $endCursor, query: $q) { totalCount pageInfo { hasNextPage endCursor } nodes { id } } } }
}`;
/** At most this many pages of 100 ids (as sync reads at most 2000 items). */
const PAGES = 20;
/** The batches kept of one view: the last few syncs'. */
const KEEP = 4;

const fileOf = (id) => path.join(dataDir(id), "views.json");
function load(id) {
  const v = readJson(fileOf(id));
  return v && typeof v === "object" && Array.isArray(v.batches) ? v : { batches: [] };
}

/** The saved view a word names: its number (`3`, `#3`) or its name (any case); null when none. */
export function findView(snap, word) {
  const views = snap.project?.views ?? [];
  const w = String(word ?? "").trim();
  if (!w) return null;
  const n = /^#?(\d{1,9})$/.exec(w);
  if (n) return views.find((v) => v.number === Number(n[1])) ?? null;
  return views.find((v) => v.name === w) ?? views.find((v) => v.name.toLowerCase() === w.toLowerCase()) ?? null;
}

/** The items a view picked when it was asked at that sync: {number, name, filter, asked, at, total, keys, unknown}, or null. */
export function batchOf(id, number, asked) {
  if (!Number.isInteger(number) || typeof asked !== "string") return null;
  return load(id).batches.find((b) => b.number === number && b.asked === asked) ?? null;
}

/**
 * The items a saved view picks as of the snapshot's sync: kept from when it
 * was asked at that sync, else asked of GitHub now (its filter as it is) and
 * kept. A view with no filter picks every item on the board, and nothing is
 * asked. GitHub's ids of items this snapshot does not hold (past what sync
 * read) are counted in `unknown`.
 */
export async function viewItems(entry, snap, view) {
  if (!snap.project?.id || !snap.syncedAt) throw new Fail("Invalid", "saved views are a GitHub Project's: read it first");
  const asked = snap.syncedAt;
  const had = batchOf(entry.id, view.number, asked);
  if (had && had.filter === view.filter) return had;
  const onBoard = Object.values(snap.items).filter((i) => i.inProject === true && !i.archived && i.projectItem);
  let batch;
  if (!view.filter.trim()) {
    batch = { number: view.number, name: view.name, filter: "", asked, at: now(), total: onBoard.length, keys: onBoard.map((i) => i.key), unknown: 0, cost: 0 };
  } else {
    batch = await withAccount(entry, async () => {
      need("itemsQuery");
      const ids = [];
      let total = 0;
      let cost = 0;
      let after = null;
      for (let pages = 0; pages < PAGES; pages++) {
        const d = await graphql(VIEW_ITEMS, { id: snap.project.id, q: view.filter, endCursor: after });
        const got = d.node?.items;
        if (!got) throw new Fail("Invalid", "the Project could not be read: sync, and ask again");
        total = got.totalCount ?? 0;
        cost += d.rateLimit?.cost ?? 0;
        for (const n of got.nodes ?? []) if (typeof n?.id === "string") ids.push(n.id);
        if (!got.pageInfo?.hasNextPage) break;
        after = got.pageInfo.endCursor;
      }
      const byItem = new Map(onBoard.map((i) => [i.projectItem, i.key]));
      const keys = ids.map((x) => byItem.get(x)).filter(Boolean);
      return { number: view.number, name: view.name, filter: view.filter, asked, at: now(), total, keys, unknown: ids.length - keys.length, cost };
    });
  }
  withLock(fileOf(entry.id), () => {
    const v = load(entry.id);
    const others = v.batches.filter((b) => b.number !== batch.number);
    const same = v.batches.filter((b) => b.number === batch.number && b.asked !== batch.asked).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, KEEP - 1);
    v.batches = [...others, ...same, batch];
    atomicWrite(fileOf(entry.id), JSON.stringify(v));
  });
  return batch;
}

/**
 * A filter with a saved view in it (`view`: its number, `asked`: the sync
 * it was asked at) as `views.matches` takes it: the keys of that batch in
 * `keys`. A batch that is not kept: Fail (ask the view again).
 */
export function withViewKeys(id, f) {
  if (!f || f.view === undefined || f.view === null || f.view === "") return f;
  const number = Number(f.view);
  const b = batchOf(id, number, f.asked);
  if (!b) throw new Fail("Invalid", `the saved view #${f.view} was not asked at that sync: pick it again`);
  return { ...f, keys: new Set(b.keys) };
}

/**
 * The order of a view's items: by its one sort field (no value last; a
 * single-select by its options' order, an iteration by the iterations'
 * order, as GitHub sorts them), else as on the board. A comparer of items.
 * `fields`: the Project's, as the snapshot keeps them.
 */
export function orderOf(view, fields = []) {
  const one = view?.sort?.length === 1 ? view.sort[0] : null;
  const pos = (i) => (Number.isInteger(i?.position) ? i.position : Number.MAX_SAFE_INTEGER);
  if (!one) return (a, b) => pos(a) - pos(b);
  const fd = fields.find((f) => f.name === one.name);
  const ranks = fd?.type === "single" ? (fd.options ?? []).map((o) => o.name) : fd?.type === "iteration" ? (fd.iterations ?? []).map((x) => x.title) : null;
  const val = (i) => {
    if (one.type === "TITLE") return i.title ?? null;
    if (one.type === "MILESTONE") return i.milestone ?? null;
    if (one.type === "REPOSITORY") return i.repo ?? null;
    if (one.type === "ASSIGNEES") return (i.assignees ?? [])[0] ?? null;
    if (one.type === "LABELS") return (i.labels ?? [])[0] ?? null;
    const v = i.fields?.[one.name];
    if (v === undefined || v === null) return null;
    // An option or iteration not among the field's any more: after the known ones.
    if (ranks) return ranks.includes(v) ? ranks.indexOf(v) : ranks.length;
    return v;
  };
  const none = (v) => v === null || v === undefined || v === "";
  return (a, b) => {
    const x = val(a);
    const y = val(b);
    if (none(x) || none(y)) return none(x) - none(y) || pos(a) - pos(b);
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
    return (one.desc ? -c : c) || pos(a) - pos(b);
  };
}

/** A view's items (keys of the snapshot) in its order: what the page and `items --view` show. */
export const ordered = (snap, view, keys) => keys.filter((k) => snap.items?.[k]).map((k) => snap.items[k]).sort(orderOf(view, snap.project?.fields ?? [])).map((i) => i.key);
