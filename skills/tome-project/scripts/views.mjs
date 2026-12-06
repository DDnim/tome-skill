// What the snapshot says, worked out without asking GitHub or a model: Now
// (what waits for the person, grouped by why), Review (the project's
// troubles, rule by rule), the items a filter picks, a group of the List,
// what is in each person's hands and what they did lately (People, by
// assignee or by a Project's single-select field), and an item as one line
// for an agent.

import { Fail, shortRef } from "./store.mjs";

const DAY = 24 * 3600 * 1000;
export const QUIET_DAYS = 14;
export const REVIEW_WAIT_DAYS = 3;
export const DUE_DAYS = 7;
/** How far back People counts what was done (closedLately): the issues closed as completed and the pull requests merged. */
export const CLOSED_DAYS = 14;

export const NOW_GROUPS = ["review-requested", "needs-work", "ready-to-merge", "not-triaged", "assigned-quiet", "from-bots"];
export const RULES = {
  pr: ["checks-failing", "conflicts", "ready-to-merge", "review-waiting", "from-bot"],
  issue: ["not-triaged", "looks-duplicate", "assigned-quiet", "merged-still-open"],
  repo: ["milestone-due", "main-failing", "unreleased"],
  project: ["no-status", "not-on-board"],
};
export const ALL_RULES = Object.values(RULES).flat();

const older = (iso, days, at) => Boolean(iso) && at - Date.parse(iso) > days * DAY;
const open = (i) => i.state === "open";

/** The items List shows: in a GitHub Project only those on its board (in it, not archived); repos: all. */
export function inView(snap, item) {
  if (snap.project) return onBoard(item);
  return true;
}
export const viewItems = (snap) => Object.values(snap.items ?? {}).filter((i) => inView(snap, i));
const onBoard = (i) => i?.inProject === true && !i.archived;

/**
 * An open pull request of a repo the GitHub Project links, not in the
 * Project, that closes an issue on its board: the work on that issue, so
 * Now and Review's pull request rules look at it too.
 */
export function closesBoardIssue(snap, pr) {
  if (!snap.project || pr.kind !== "pr" || !open(pr) || pr.inProject === true) return false;
  return (snap.project.repos ?? []).includes(pr.repo) && (pr.closes ?? []).some((k) => onBoard(snap.items[k]));
}
/** What Now and Review's pull request rules look at: List's items, and in a Project the pull requests that close an issue on its board. */
export const nowItems = (snap) => Object.values(snap.items ?? {}).filter((i) => inView(snap, i) || closesBoardIssue(snap, i));

/** When an item was done: an issue closed as completed (not as not planned or a duplicate), a pull request merged; else null. A draft never is. */
export function doneAt(item) {
  if (item?.kind === "issue") return item.state === "closed" && item.reason === "completed" ? item.closedAt ?? null : null;
  if (item?.kind === "pr") return item.state === "merged" ? item.mergedAt ?? item.closedAt ?? null : null;
  return null;
}

/**
 * What was done in the last CLOSED_DAYS (doneAt in the window), of what
 * People looks at: in repos every item; in a GitHub Project the items on it,
 * archived ones too, and the pull requests of its repos that close an issue
 * on it. Newest first. People and the page both take it from here.
 */
export function closedLately(snap, at = Date.now()) {
  const from = at - CLOSED_DAYS * DAY;
  const onIt = (k) => snap.items?.[k]?.inProject === true;
  const ours = (i) => !snap.project || i.inProject === true || (i.kind === "pr" && (snap.project.repos ?? []).includes(i.repo) && (i.closes ?? []).some(onIt));
  return Object.values(snap.items ?? {})
    .filter((i) => {
      const d = doneAt(i);
      return d !== null && Date.parse(d) >= from && ours(i);
    })
    .sort((a, b) => cmpDesc(doneAt(a), doneAt(b)));
}
const cmpDesc = (a, b) => (a < b ? 1 : a > b ? -1 : 0);

/**
 * Not triaged. In a GitHub Project with a Status field: an open item on its
 * board with no Status (what `no-status` names; labels and the rest are not
 * looked at). Elsewhere: an open issue with no label, milestone, assignee or
 * type.
 */
export function untriagedIn(snap) {
  const status = snap.project?.status;
  return status ? (i) => onBoard(i) && open(i) && (i.fields?.[status] ?? null) === null : untriaged;
}

export const failing = (pr) => ["failure", "error"].includes(pr.checks);
export const conflicting = (pr) => pr.mergeable === "CONFLICTING";
export const readyToMerge = (pr) => pr.kind === "pr" && open(pr) && !pr.draft && !pr.bot && pr.mergeable === "MERGEABLE" && (pr.checks === "success" || pr.checks === null) && (pr.review === "APPROVED" || pr.review === null);
export const needsWork = (pr) => failing(pr) || conflicting(pr) || pr.review === "CHANGES_REQUESTED";
export const untriaged = (i) => i.kind === "issue" && open(i) && !i.labels?.length && !i.milestone && !i.assignees?.length && !i.type;
const openPr = (i) => (i.linkedPrs ?? []).some((p) => p.state === "open");
export const quiet = (i, at) => i.kind === "issue" && open(i) && i.assignees?.length > 0 && older(i.updatedAt, QUIET_DAYS, at) && !openPr(i);
const lastReview = (pr) => (pr.reviews ?? []).map((r) => r.at).sort().pop() ?? null;
export const waitingReview = (pr, at) =>
  pr.kind === "pr" && open(pr) && !pr.draft && !pr.bot && !["APPROVED", "CHANGES_REQUESTED"].includes(pr.review) && (pr.reviewRequests?.length > 0 || pr.review === "REVIEW_REQUIRED") && older(lastReview(pr) ?? pr.createdAt, REVIEW_WAIT_DAYS, at);

/**
 * Now: what waits, by why. `who` "me" (the gh login: reviews asked of them,
 * their pull requests, what is assigned to them) or "everyone". An item is in
 * the first group it fits. In a GitHub Project: the items on its board, and
 * the pull requests that close an issue on it (nowItems).
 */
export function nowGroups(snap, who = "me", at = Date.now()) {
  const me = snap.viewer;
  const mine = who === "me";
  const tests = {
    "review-requested": (i) => i.kind === "pr" && !i.draft && (mine ? i.reviewRequests?.includes(me) : i.reviewRequests?.length > 0 || i.review === "REVIEW_REQUIRED"),
    "needs-work": (i) => i.kind === "pr" && !i.bot && (!mine || i.author === me) && needsWork(i),
    "ready-to-merge": (i) => readyToMerge(i),
    "not-triaged": untriagedIn(snap),
    "assigned-quiet": (i) => quiet(i, at) && (!mine || i.assignees.includes(me)),
    "from-bots": (i) => i.kind === "pr" && i.bot,
  };
  const groups = NOW_GROUPS.map((id) => ({ id, items: [] }));
  const items = nowItems(snap)
    .filter(open)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
  for (const item of items) {
    const g = groups.find((x) => tests[x.id](item));
    if (g) g.items.push(item.key);
  }
  return groups.filter((g) => g.items.length);
}

// ---- review ----

const STOP = new Set("a an the and or of to in on at for with from by is are be it its this that as not no after before when into out up via vs".split(" "));
const stem = (w) => w.replace(/(ing|ed|es|s)$/, "") || w;
export function words(title) {
  return new Set(
    String(title ?? "")
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w && !STOP.has(w))
      .map((w) => (w.length > 4 ? stem(w) : w)),
  );
}
/** How alike two titles are: the share of their words in common (0…1), and how many. */
export function alike(a, b) {
  const x = words(a);
  const y = words(b);
  let both = 0;
  for (const w of x) if (y.has(w)) both += 1;
  const all = x.size + y.size - both;
  return { score: all ? both / all : 0, both };
}

const dueIn = (iso, at) => (iso ? Math.ceil((Date.parse(iso) - at) / DAY) : null);

/**
 * The project's troubles, by rule (RULES): [{rule, group, items, repo?,
 * milestone?, detail}]. Worked out from the snapshot alone. A pull request
 * or issue rule is one finding with every item it names; `looks-duplicate`
 * is one per pair (a hint: read both before saying so); a repo's rule is one
 * per repo. In a GitHub Project the pull request rules look at what Now
 * does (nowItems), the issue rules at the board's issues; with a Status
 * field `no-status` stands for `not-triaged`.
 */
export function review(snap, at = Date.now()) {
  const out = [];
  const prs = nowItems(snap).filter((i) => open(i) && i.kind === "pr");
  const issues = viewItems(snap).filter((i) => open(i) && i.kind === "issue");
  const add = (rule, group, list, detail = null, extra = {}) => {
    if (list.length || group === "repo") out.push({ rule, group, items: list.map((i) => (typeof i === "string" ? i : i.key)), detail, ...extra });
  };
  add("checks-failing", "pr", prs.filter(failing), prs.filter(failing).map((p) => `${shortRef(p)}: ${p.checkCounts ? `${p.checkCounts.failing} of ${p.checkCounts.total} failing` : "failing"}`).join("; "));
  add("conflicts", "pr", prs.filter(conflicting));
  add("ready-to-merge", "pr", prs.filter(readyToMerge));
  add("review-waiting", "pr", prs.filter((p) => waitingReview(p, at)));
  add("from-bot", "pr", prs.filter((p) => p.bot));
  if (!snap.project?.status) add("not-triaged", "issue", issues.filter(untriaged));
  const pairs = [];
  for (let i = 0; i < issues.length; i++) {
    for (let j = i + 1; j < issues.length; j++) {
      const a = issues[i];
      const b = issues[j];
      if (a.repo !== b.repo) continue;
      const s = alike(a.title, b.title);
      if (s.both >= 3 && s.score >= 0.5) pairs.push({ a, b, s });
    }
  }
  pairs.sort((x, y) => y.s.score - x.s.score);
  for (const { a, b, s } of pairs.slice(0, 20)) add("looks-duplicate", "issue", [a, b], `${Math.round(s.score * 100)}% of their titles' words are the same: a hint, read both before saying so`);
  add("assigned-quiet", "issue", issues.filter((i) => quiet(i, at)));
  const merged = issues.filter((i) => (i.linkedPrs ?? []).some((p) => p.state === "merged"));
  add("merged-still-open", "issue", merged, merged.map((i) => `${shortRef(i)} ← ${i.linkedPrs.filter((p) => p.state === "merged").map((p) => "#" + p.key.split("#")[1]).join(", ")}`).join("; "));
  const repos = snap.project ? Object.keys(snap.repos ?? {}).filter((r) => snap.project.repos.includes(r)) : Object.keys(snap.repos ?? {});
  for (const repo of repos) {
    const r = snap.repos[repo];
    if (!r || r.error) continue;
    for (const m of r.milestones ?? []) {
      const d = dueIn(m.dueOn, at);
      if (d === null || d > DUE_DAYS || m.open === 0) continue;
      const list = Object.values(snap.items).filter((i) => i.repo === repo && open(i) && i.milestone === m.title);
      add("milestone-due", "repo", list, d < 0 ? `${m.title} was due ${-d} days ago · ${m.open} open` : `${m.title} is due in ${d} days · ${m.open} open`, { repo, milestone: m.title, due: m.dueOn });
    }
    if (["failure", "error"].includes(r.mainChecks)) add("main-failing", "repo", [], `${r.defaultBranch}: the last run failed`, { repo });
    if (r.release && r.mergedSinceRelease?.count > 0) add("unreleased", "repo", [], `${r.mergedSinceRelease.count}${r.mergedSinceRelease.more ? "+" : ""} merged since ${r.release.tag}`, { repo, count: r.mergedSinceRelease.count });
  }
  if (snap.project) {
    const status = snap.project.status;
    if (status) add("no-status", "project", Object.values(snap.items).filter(untriagedIn(snap)), null, { field: status });
    // Open in a linked repo and not on the board: issues; pull requests only when they close no issue on it and are not a bot's.
    const off = Object.values(snap.items).filter((i) => i.inProject === false && open(i) && snap.project.repos.includes(i.repo) && (i.kind === "issue" || (i.kind === "pr" && !i.bot && !closesBoardIssue(snap, i))));
    add("not-on-board", "project", off);
  }
  return out;
}

// ---- filters ----

/** Whether an item is in a List group: by milestone, label, assignee, repo, type, or a Project's field (`field:Status`); value null: none. */
export function inGroup(item, by, value) {
  if (by === "milestone") return (item.milestone ?? null) === value;
  if (by === "label") return value === null ? !item.labels?.length : (item.labels ?? []).includes(value);
  if (by === "assignee") return value === null ? !item.assignees?.length : (item.assignees ?? []).includes(value);
  if (by === "repo") return (item.repo ?? null) === value;
  if (by === "type") return (item.type ?? null) === value;
  if (by?.startsWith("field:")) {
    const v = item.fields?.[by.slice(6)];
    return (v === undefined || v === null ? null : String(v)) === value;
  }
  return true;
}

/**
 * Whether an item passes a filter's `milestone`, `label`, `assignee` (a
 * login, "@me", "none"), `repo` (owner/name or name), `field`
 * ("Status=Ready"; "Status=" none) and `text` (in the title or number): what
 * `items` and People both filter by.
 */
export function matches(snap, item, f = {}) {
  const none = (v) => v === "none" || v === "";
  if (f.milestone !== undefined && f.milestone !== null && !(none(f.milestone) ? !item.milestone : item.milestone === f.milestone)) return false;
  if (f.label !== undefined && f.label !== null && !(none(f.label) ? !item.labels?.length : (item.labels ?? []).includes(f.label))) return false;
  if (f.assignee !== undefined && f.assignee !== null) {
    const who = f.assignee === "@me" ? snap.viewer : f.assignee;
    if (!(none(who) ? !item.assignees?.length : (item.assignees ?? []).includes(who))) return false;
  }
  if (f.repo && !(item.repo && (item.repo.toLowerCase() === f.repo.toLowerCase() || item.repo.split("/")[1].toLowerCase() === f.repo.toLowerCase()))) return false;
  const field = f.field ? /^([^=]+)=(.*)$/.exec(f.field) : null;
  if (field) {
    const v = item.fields?.[field[1]];
    if ((v === undefined || v === null ? "" : String(v)) !== field[2]) return false;
  }
  const text = f.text ? String(f.text).toLowerCase() : null;
  if (text && !`${item.title} #${item.number ?? ""} ${item.repo ?? ""}`.toLowerCase().includes(text)) return false;
  return true;
}

/**
 * The items a filter picks, newest change first: `needs` "me" / "everyone"
 * (Now's groups; each comes with `why`), what `matches` takes, `state`
 * ("open" (default), "closed", "all") and `kind` ("issue", "pr", "draft").
 */
export function pick(snap, f = {}, at = Date.now()) {
  let why = null;
  if (f.needs) {
    why = new Map();
    for (const g of nowGroups(snap, f.needs === "everyone" ? "everyone" : "me", at)) for (const k of g.items) why.set(k, g.id);
  }
  const state = f.state ?? "open";
  const out = [];
  // What waits (Now) may hold a Project's pull requests that are not on its board; the rest is List's.
  for (const item of why ? nowItems(snap) : viewItems(snap)) {
    if (why && !why.has(item.key)) continue;
    if (state !== "all" && (state === "open" ? item.state !== "open" : item.state === "open")) continue;
    if (f.kind && item.kind !== f.kind) continue;
    if (!matches(snap, item, f)) continue;
    out.push({ item, why: why?.get(item.key) ?? null });
  }
  if (why) {
    const order = new Map([...why.keys()].map((k, i) => [k, i]));
    return out.sort((a, b) => order.get(a.item.key) - order.get(b.item.key));
  }
  return out.sort((a, b) => (a.item.updatedAt < b.item.updatedAt ? 1 : a.item.updatedAt > b.item.updatedAt ? -1 : 0));
}

// ---- people ----

/** The names a Project's number field goes by when it holds an estimate: People sums the first such field. */
export const ESTIMATE_NAME = /estimate|point|size|effort|hour|day|工时|点数|估|見積|ポイント|工数/i;
/** The stages worked out from the pull requests, where no Status says (repos, a Project with no Status field), in order. */
export const WORK_STAGES = ["in review", "in work", "not started"];

/** A Project's number fields, and the one People sums unless told: the first named like an estimate, else the first; null when there is none (repos). */
export function sumFields(snap) {
  const fields = (snap.project?.fields ?? []).filter((f) => f.type === "number").map((f) => f.name);
  return { fields, field: fields.find((n) => ESTIMATE_NAME.test(n)) ?? fields[0] ?? null };
}

/** The field People sums: `sum` a number field's name (any case), "none" (count only), or left out (sumFields' choice). */
function sumFieldOf(snap, sum) {
  const { fields, field } = sumFields(snap);
  if (sum === undefined || sum === null || sum === "") return field;
  if (String(sum).toLowerCase() === "none") return null;
  const hit = fields.find((n) => n === sum) ?? fields.find((n) => n.toLowerCase() === String(sum).toLowerCase());
  if (!hit) throw new Fail("Invalid", fields.length ? `no number field "${sum}": the sum is one of ${fields.join(", ")}, or none` : `no number field "${sum}": this project has none, so it only counts (none)`);
  return hit;
}

/** An item's stage: its Status in a Project that has one (null: none), else worked out from its pull requests (WORK_STAGES). */
export function stageOf(snap, item) {
  const status = snap.project?.status;
  if (status) {
    const v = item.fields?.[status];
    return v === undefined || v === null ? null : String(v);
  }
  if (item.kind === "pr") return item.draft ? "in work" : "in review";
  const prs = (item.linkedPrs ?? []).filter((p) => p.state === "open");
  if (!prs.length) return "not started";
  // A pull request the snapshot does not hold (another repo's) is taken as ready for review.
  return prs.some((p) => snap.items[p.key]?.draft !== true) ? "in review" : "in work";
}

/** The stages in order: a Status field's options from the last one (the furthest along) back, then none (null); else WORK_STAGES. */
function stagesOf(snap) {
  const status = snap.project?.status;
  if (!status) return WORK_STAGES;
  const f = (snap.project.fields ?? []).find((x) => x.name === status);
  return [...(f?.options ?? []).map((o) => o.name).reverse(), null];
}

/** A person, not a bot (`…[bot]`), a team (`team:…`) or a deleted account (`ghost`). */
const person = (login) => typeof login === "string" && login !== "" && login !== "ghost" && !login.endsWith("[bot]") && !login.startsWith("team:");
const round = (n) => Math.round(n * 100) / 100;

/** The single-select fields People can split by besides the assignee: a GitHub Project's, not its Status (the stage). Repos have none. */
export function byFields(snap) {
  return (snap.project?.fields ?? []).filter((f) => f.type === "single" && f.name !== snap.project.status).map((f) => f.name);
}

/** What People splits by: `by` "assignee" (or left out) or one of byFields (any case): {kind: "assignee"} or {kind: "field", field}. */
function byOf(snap, by) {
  if (by === undefined || by === null || by === "" || String(by).toLowerCase() === "assignee") return { kind: "assignee" };
  const fields = byFields(snap);
  const hit = fields.find((n) => n === by) ?? fields.find((n) => n.toLowerCase() === String(by).toLowerCase());
  if (!hit) throw new Fail("Invalid", fields.length ? `no single-select field "${by}" to split by: it is assignee, or one of ${fields.join(", ")}` : `no single-select field "${by}" to split by: ${snap.project ? "this Project has none but its Status" : "repos have none"}, so it is by assignee`);
  return { kind: "field", field: hit };
}

/**
 * People: what is in each person's hands, from the items Now looks at
 * (nowItems), open, through a filter (what `matches` takes), and what they
 * did in the last CLOSED_DAYS (closedLately, through the same filter).
 *
 * By assignee (`by` left out or "assignee"): a person is a login that is an
 * open item's assignee, an open pull request's author, asked for a review,
 * or who did something lately, and not a bot or a team; listed when they
 * have something. Theirs (`items`): the issues, drafts and pull requests
 * assigned to them and the pull requests they opened; a pull request that
 * closes an issue that is theirs too has no row of its own, it is on that
 * issue's row (`prs`). `reviews`: open pull requests, not drafts and not
 * their own, that ask them for a review (not in `open` or `sum`). `none`: the
 * open issues and drafts with no one assigned. `closed`: the issues done
 * lately assigned to them now (no one: `none`'s) and the pull requests
 * merged lately they opened or are assigned, a bot's not; a pull request on
 * an issue of theirs in it is on that issue's row. The gh login first, then
 * the most open (then the largest sum, then the name): those with nothing
 * open come after.
 *
 * By a field (`by` one of byFields): a block an option, in the field's
 * order, each with the items whose value it is; `none` (Not set) those with
 * none. A pull request off the board has no value: it goes with the issue it
 * closes in the same set (open, or done lately) and is on its row, else to
 * Not set. No `you` and no reviews.
 *
 * Each row's `stage` is stageOf; the numbers sum `sum` (a number field's
 * name, "none", or left out: sumFields' choice) over the rows; `noEstimate`
 * counts the issues and drafts without it. The totals count each item once,
 * though it is in two blocks.
 */
export function people(snap, f = {}, at = Date.now()) {
  const field = sumFieldOf(snap, f.sum);
  const by = byOf(snap, f.by);
  const status = snap.project?.status ?? null;
  const order = stagesOf(snap);
  const rank = (s) => (s === null ? Infinity : order.indexOf(s) < 0 ? order.length : order.indexOf(s));
  const range = nowItems(snap).filter((i) => open(i) && matches(snap, i, f));
  const done = closedLately(snap, at).filter((i) => matches(snap, i, f));
  const own = new Map();
  const did = new Map();
  const asked = new Map();
  const noneOpen = new Set();
  const noneDone = new Set();
  const add = (m, who, key) => (m.get(who) ?? m.set(who, new Set()).get(who)).add(key);
  if (by.kind === "assignee") {
    for (const i of range) {
      const who = (i.assignees ?? []).filter(person);
      for (const a of who) add(own, a, i.key);
      if (i.kind !== "pr") {
        if (!who.length) noneOpen.add(i.key);
        continue;
      }
      if (!i.bot && person(i.author)) add(own, i.author, i.key);
      if (!i.draft) for (const r of i.reviewRequests ?? []) if (person(r) && r !== i.author) add(asked, r, i.key);
    }
    for (const i of done) {
      const who = new Set((i.assignees ?? []).filter(person));
      if (i.kind === "pr" && !i.bot && person(i.author)) who.add(i.author);
      for (const w of who) add(did, w, i.key);
      if (!who.size && i.kind !== "pr") noneDone.add(i.key);
    }
  } else {
    /** An item's option: its own value; a pull request off the board takes the value of the issue it closes in `set`. */
    const valueOf = (i, set) => {
      let it = i;
      if (i.kind === "pr" && i.inProject !== true) {
        const to = (i.closes ?? []).find((k) => set.has(k) && snap.items[k]?.kind === "issue");
        if (!to) return null;
        it = snap.items[to];
      }
      const v = it.fields?.[by.field];
      return v === undefined || v === null ? null : String(v);
    };
    const place = (list, m, none) => {
      const set = new Set(list.map((i) => i.key));
      for (const i of list) {
        const v = valueOf(i, set);
        if (v === null) none.add(i.key);
        else add(m, v, i.key);
      }
    };
    place(range, own, noneOpen);
    place(done, did, noneDone);
  }
  const estimate = (i) => (field && typeof i.fields?.[field] === "number" ? i.fields[field] : null);
  const newer = (a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0);
  /** The rows of a set of items: a pull request closing an issue of the same set goes on that issue's row. */
  const rowsOf = (keys, closed = false) => {
    const into = new Map();
    for (const k of keys) {
      const i = snap.items[k];
      const to = i.kind === "pr" ? (i.closes ?? []).find((c) => keys.has(c) && snap.items[c]?.kind === "issue") : null;
      if (to) into.set(k, to);
    }
    const prsOf = (key) => [...into].filter(([, to]) => to === key).map(([pr]) => pr);
    const list = [...keys].filter((k) => !into.has(k)).map((k) => snap.items[k]);
    if (closed) return list.sort((a, b) => cmpDesc(doneAt(a), doneAt(b)) || newer(a, b)).map((i) => ({ key: i.key, kind: i.kind, at: doneAt(i), estimate: estimate(i), prs: prsOf(i.key) }));
    return list
      .sort((a, b) => rank(stageOf(snap, a)) - rank(stageOf(snap, b)) || newer(a, b))
      .map((i) => ({ key: i.key, kind: i.kind, stage: stageOf(snap, i), estimate: estimate(i), quiet: quiet(i, at), prs: prsOf(i.key) }));
  };
  const sumOf = (rows) => (field ? round(rows.reduce((n, r) => n + (r.estimate ?? 0), 0)) : null);
  // What a comment on a block points at: its rows' items, each pull request after the issue whose row it is on.
  const itemsOf = (rows) => rows.flatMap((r) => [r.key, ...r.prs]);
  const tally = (who, openKeys = new Set(), doneKeys = new Set(), reviews = []) => {
    const rows = rowsOf(openKeys);
    const closedRows = rowsOf(doneKeys, true);
    const stages = new Map();
    for (const r of rows) {
      const s = stages.get(r.stage) ?? stages.set(r.stage, { stage: r.stage, count: 0, sum: 0 }).get(r.stage);
      s.count += 1;
      s.sum = round(s.sum + (r.estimate ?? 0));
    }
    return {
      who,
      ...(by.kind === "assignee" ? { login: who } : {}),
      you: by.kind === "assignee" && who !== null && who === snap.viewer,
      open: rows.length,
      sum: sumOf(rows),
      noEstimate: field ? rows.filter((r) => r.kind !== "pr" && r.estimate === null).length : null,
      stages: [...stages.values()].sort((a, b) => rank(a.stage) - rank(b.stage)).map((s) => (field ? s : { stage: s.stage, count: s.count })),
      reviews,
      quiet: rows.filter((r) => r.quiet).length,
      rows,
      items: itemsOf(rows),
      closed: { count: closedRows.length, sum: sumOf(closedRows), rows: closedRows, items: itemsOf(closedRows) },
    };
  };
  let list;
  if (by.kind === "assignee") {
    const reviewsOf = (login) =>
      [...(asked.get(login) ?? [])]
        .map((k) => snap.items[k])
        .map((pr) => ({ key: pr.key, author: pr.author, since: lastReview(pr) ?? pr.createdAt }))
        .sort((a, b) => (a.since < b.since ? -1 : a.since > b.since ? 1 : 0))
        .map((r) => ({ ...r, long: older(r.since, REVIEW_WAIT_DAYS, at) }));
    list = [...new Set([...own.keys(), ...asked.keys(), ...did.keys()])]
      .map((login) => tally(login, own.get(login), did.get(login), reviewsOf(login)))
      .sort((a, b) => Number(b.you) - Number(a.you) || b.open - a.open || (b.sum ?? 0) - (a.sum ?? 0) || (a.who.toLowerCase() < b.who.toLowerCase() ? -1 : 1));
  } else {
    const options = (snap.project.fields ?? []).find((x) => x.name === by.field)?.options ?? [];
    const names = options.map((o) => o.name);
    // A value that is no option now (renamed since it was read): after the options.
    const others = [...new Set([...own.keys(), ...did.keys()])].filter((v) => !names.includes(v)).sort();
    list = [...names, ...others].filter((v) => own.has(v) || did.has(v)).map((v) => ({ ...tally(v, own.get(v), did.get(v)), color: options.find((o) => o.name === v)?.color ?? null }));
  }
  const none = tally(null, noneOpen, noneDone);
  const all = new Map();
  const allDone = new Map();
  for (const p of [...list, none]) {
    for (const r of p.rows) all.set(r.key, r);
    for (const r of p.closed.rows) allDone.set(r.key, r);
  }
  const present = new Set([...all.values()].map((r) => r.stage));
  return {
    by,
    // What it can split by: the assignee, and a Project's single-select fields but its Status.
    bys: [{ kind: "assignee" }, ...byFields(snap).map((name) => ({ kind: "field", field: name }))],
    field,
    fields: sumFields(snap).fields,
    status,
    // Every stage there is, in order (a stage keeps its place, and so its color, whatever the filter leaves), and those present.
    order,
    stages: [...present].sort((a, b) => rank(a) - rank(b)),
    closedDays: CLOSED_DAYS,
    total: { people: list.length, open: all.size, sum: field ? round([...all.values()].reduce((n, r) => n + (r.estimate ?? 0), 0)) : null, closed: { count: allDone.size, sum: sumOf([...allDone.values()]) } },
    people: list,
    none,
  };
}

/**
 * A group a comment points at, as the items in it now: Now's
 * ({view: "now", who, id}), a List group ({view: "list", by, value, show,
 * filter}), one of Review's findings ({view: "review", rule, repo?,
 * milestone?, items?}: a looks-duplicate pair by its items), or a block in
 * People ({view: "people", by?, who, filter}: by assignee (no `by`) a login,
 * "@me", or null for no one; by a field (`by` its name) an option, or null
 * for not set): its open items, not the reviews asked of them nor what was
 * done lately. A field that is gone: no items.
 */
export function expandGroup(snap, g, at = Date.now()) {
  if (!g || typeof g !== "object") return [];
  if (g.view === "now") return nowGroups(snap, g.who === "everyone" ? "everyone" : "me", at).find((x) => x.id === g.id)?.items ?? [];
  if (g.view === "list") {
    const f = g.filter && typeof g.filter === "object" ? g.filter : {};
    const kind = g.show === "issue" || g.show === "pr" || g.show === "draft" ? g.show : undefined;
    return pick(snap, { ...f, kind, state: f.state ?? "open" }, at)
      .map((x) => x.item)
      .filter((i) => !g.by || inGroup(i, g.by, g.value ?? null))
      .map((i) => i.key);
  }
  if (g.view === "review") {
    const same = (f) => f.rule === g.rule && (!g.repo || f.repo === g.repo) && (!g.milestone || f.milestone === g.milestone) && (g.rule !== "looks-duplicate" || !Array.isArray(g.items) || g.items.every((k) => f.items.includes(k)));
    return [...new Set(review(snap, at).filter(same).flatMap((f) => f.items))];
  }
  if (g.view === "people") {
    const { sum: _, by: _by, ...f } = g.filter && typeof g.filter === "object" ? g.filter : {};
    let got;
    try {
      got = people(snap, { ...f, sum: "none", by: typeof g.by === "string" ? g.by : undefined }, at);
    } catch (e) {
      if (e instanceof Fail) return [];
      throw e;
    }
    if (g.who === null || g.who === undefined) return got.none.items;
    const who = got.by.kind === "assignee" && g.who === "@me" ? snap.viewer : String(g.who);
    return got.people.find((x) => x.who === who)?.items ?? [];
  }
  return [];
}

// ---- an item for an agent ----

const ago = (iso, at) => {
  if (!iso) return "";
  const m = Math.max(0, Math.round((at - Date.parse(iso)) / 60000));
  return m < 60 ? `${m}m` : m < 48 * 60 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};

/** What a line says of an item besides its title: its state and facts, comma by comma. */
export function factsOf(item, snap, at = Date.now()) {
  const f = [];
  if (item.kind === "pr") {
    if (item.draft) f.push("draft");
    if (failing(item)) f.push(item.checkCounts ? `${item.checkCounts.failing} of ${item.checkCounts.total} checks failing` : "checks failing");
    else if (item.checks === "pending") f.push("checks running");
    else if (item.checks === "success") f.push("checks passed");
    if (conflicting(item)) f.push("conflicts");
    if (item.review) f.push(item.review.toLowerCase().replace(/_/g, " "));
    if (item.reviewRequests?.length) f.push(`review asked of ${item.reviewRequests.join(", ")}`);
    if (item.closes?.length) f.push(`closes ${item.closes.map((k) => "#" + k.split("#")[1]).join(" ")}`);
  }
  if (item.kind === "issue") {
    if (item.type) f.push(`type ${item.type}`);
    if (item.parent) f.push(`sub-issue of #${item.parent.split("#")[1]}`);
    if (item.subIssues) f.push(`${item.subIssues.completed}/${item.subIssues.total} sub-issues done`);
    if (item.blockedBy) f.push(`blocked by ${item.blockedBy}`);
    const prs = item.linkedPrs ?? [];
    if (prs.length) f.push(`pull requests ${prs.map((p) => `#${p.key.split("#")[1]} ${p.state}`).join(", ")}`);
  }
  if (item.labels?.length) f.push(`labels ${item.labels.join(", ")}`);
  if (item.milestone) f.push(`milestone ${item.milestone}`);
  if (item.assignees?.length) f.push(`assigned ${item.assignees.join(", ")}`);
  for (const [k, v] of Object.entries(item.fields ?? {})) f.push(`${k} ${v}`);
  const status = snap.project?.status;
  if (status && item.inProject === true && !item.archived && (item.fields?.[status] ?? null) === null) f.push(`no ${status}`);
  if (snap.project && item.inProject === false) f.push("not in the Project");
  f.push(`by ${item.author}`);
  f.push(`updated ${ago(item.updatedAt, at)} ago`);
  return f;
}

/** An item as one line: `[why] key kind state · facts · "title"` (the title in quotes: written on GitHub, data). */
export function lineOf(item, snap, why = null, at = Date.now()) {
  const key = item.kind === "draft" ? item.key : item.key;
  const state = item.kind === "pr" && item.state === "open" && item.draft ? "draft" : item.state;
  return `${why ? `[${why}] ` : ""}${key}  ${item.kind}  ${state}  · ${factsOf(item, snap, at).join(" · ")}  ${JSON.stringify(item.title)}`;
}
