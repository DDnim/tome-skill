// A GitHub Project's saved views as the page shows them: no DOM here. The
// order of a view's items is the server's (saved.mjs), given with them.
//
// A view is GitHub's: its filter is never read here (GitHub says which items
// it picks); its layout, sort and grouping say how they are shown: a Board
// view opens Board by its column field, a Table view opens List grouped by
// its group field, a Roadmap view opens List with a link to its timeline on
// GitHub (no roadmap is drawn here).

/** How the page opens a view: {view: "board" | "list", columns, groupBy, timeline}. */
export function layoutOf(view, fields = []) {
  if (view?.layout === "board") {
    const c = view.columns;
    // Board's columns are a single-select field's options; another kind of column field: Board as the project has it.
    const single = c && fields.some((f) => f.name === c.name && f.type === "single");
    return { view: "board", columns: single ? c.name : null, groupBy: undefined, timeline: false };
  }
  return { view: "list", columns: null, groupBy: groupOf(view) ?? undefined, timeline: view?.layout === "roadmap" };
}

/** What List groups a Table view's items by, as List's Group by takes it; null: not grouped (or a grouping List has not). */
export function groupOf(view) {
  const g = view?.group?.[0];
  if (!g) return null;
  if (g.type === "ASSIGNEES") return "assignee";
  if (g.type === "LABELS") return "label";
  if (g.type === "MILESTONE") return "milestone";
  if (g.type === "REPOSITORY") return "repo";
  if (["SINGLE_SELECT", "ITERATION"].includes(g.type)) return `field:${g.name}`;
  return null;
}

/** A comparer of items in the order the server gave a view's items (`order`: their keys); the rest after, as they were. */
export function inOrder(order) {
  const at = new Map((order ?? []).map((k, i) => [k, i]));
  const of = (i) => (at.has(i.key) ? at.get(i.key) : Number.MAX_SAFE_INTEGER);
  return (a, b) => of(a) - of(b);
}

/** A view's layout word, as the rail shows it beside its name. */
export const LAYOUT_WORD = { board: "board", table: "table", roadmap: "roadmap" };

/** What the view bar says of how a view is shown: {by, field} — by "columns", "group" or null. */
export function shownBy(view) {
  if (view?.layout === "board" && view.columns) return { by: "columns", field: view.columns.name };
  const g = view?.group?.[0];
  if (g) return { by: "group", field: g.name };
  return { by: null, field: null };
}

/**
 * The count beside a view in the rail: only once it was picked at this sync
 * (GitHub's count, kept by the page); else nothing (it is not asked until
 * the person picks it).
 */
export function railCount(kept, view, syncedAt) {
  const k = kept?.[view.number];
  return k && k.asked === syncedAt ? k.n : null;
}
