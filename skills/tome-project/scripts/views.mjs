// What the snapshot says, worked out without asking GitHub or a model: Now
// (what waits for the person, grouped by why), Review (the project's
// troubles, rule by rule), the items a filter picks, a group of the List,
// what is in each person's hands and what they did lately (People, by
// assignee or by a Project's single-select field), the Board (a column a
// stage the facts give, or an option of a Project's field, and where its
// Status is behind the facts), the Tree of sub-issues, and an item as one
// line for an agent.

import { Fail, shortRef } from "./store.mjs";

const DAY = 24 * 3600 * 1000;
export const QUIET_DAYS = 14;
export const REVIEW_WAIT_DAYS = 3;
export const DUE_DAYS = 7;
/** A Project's last status update older than this, with items still open on it: Review names it. */
export const UPDATE_DAYS = 7;
/** How far back People counts what was done (closedLately): the issues closed as completed and the pull requests merged. */
export const CLOSED_DAYS = 14;

export const NOW_GROUPS = ["review-requested", "needs-work", "ready-to-merge", "not-triaged", "assigned-quiet", "from-bots"];
export const RULES = {
  pr: ["checks-failing", "conflicts", "ready-to-merge", "review-waiting", "from-bot"],
  issue: ["not-triaged", "looks-duplicate", "assigned-quiet", "merged-still-open"],
  repo: ["milestone-due", "main-failing", "unreleased"],
  project: ["column-behind", "no-status", "not-on-board", "status-update-old"],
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
 * milestone?, field?, moves?, detail}]. Worked out from the snapshot alone. A pull request
 * or issue rule is one finding with every item it names; `looks-duplicate`
 * is one per pair (a hint: read both before saying so); a repo's rule is one
 * per repo. In a GitHub Project the pull request rules look at what Now
 * does (nowItems), the issue rules at the board's issues; with a Status
 * field `no-status` stands for `not-triaged`, and `column-behind` names the
 * cards whose Status is behind the facts (behindOf), each in `moves` with
 * `from`, `to` and `why`.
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
    if (status) {
      // Each card's move: from the option it is in to the one the facts put it in, and why.
      const behind = behindOf(snap, at);
      const moves = [...behind].map(([item, m]) => ({ item, ...m }));
      add("column-behind", "project", moves.map((m) => m.item), moves.map((m) => `${shortRef(snap.items[m.item])} ${m.from} → ${m.to}: ${m.why}`).join("; "), { field: status, moves });
    }
    if (status) add("no-status", "project", Object.values(snap.items).filter(untriagedIn(snap)), null, { field: status });
    // Open in a linked repo and not on the board: issues; pull requests only when they close no issue on it and are not a bot's.
    const off = Object.values(snap.items).filter((i) => i.inProject === false && open(i) && snap.project.repos.includes(i.repo) && (i.kind === "issue" || (i.kind === "pr" && !i.bot && !closesBoardIssue(snap, i))));
    add("not-on-board", "project", off);
    // Its last status update is more than UPDATE_DAYS old while items are still open on it. A Project that never had
    // one is not named: some keep none. The facts since it, for a draft: what was closed, and its status then.
    const last = snap.project.updates?.[0];
    const openNow = viewItems(snap).filter(open);
    if (last?.at && older(last.at, UPDATE_DAYS, at) && openNow.length) {
      const closed = Object.values(snap.items).filter((i) => i.inProject === true && !open(i) && Date.parse(i.closedAt ?? i.mergedAt ?? 0) > Date.parse(last.at));
      const days = Math.floor((at - Date.parse(last.at)) / DAY);
      out.push({
        rule: "status-update-old",
        group: "project",
        items: [],
        detail: `The last status update is ${days} days old (${last.status ?? "no status"}, ${last.at.slice(0, 10)}${last.target ? `, target ${last.target}` : ""}); since then ${closed.length} items were closed, and ${openNow.length} are open.`,
        update: { id: last.id, status: last.status, at: last.at, target: last.target ?? null, by: last.by },
        days,
        closedSince: closed.map((i) => i.key),
        open: openNow.length,
      });
    }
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
  // A saved view picked: only the items GitHub said it picks (saved.withViewKeys).
  if (f.keys instanceof Set && !f.keys.has(item.key)) return false;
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

// ---- board ----

/** A Board's columns where the facts say (repos, a Project without Status), in order: nobody drags a card. */
export const BOARD_STAGES = ["triage", "todo", "in progress", "in review", "done"];
/** A card is not said to be behind for this long after it was closed: the Project's own workflow may be moving it. */
export const BEHIND_GRACE_MS = 5 * 60 * 1000;

const openPrsOf = (i) => (i.linkedPrs ?? []).filter((p) => p.state === "open");
/** Whether a pull request is ready for review; one the snapshot does not hold (another repo's) is taken as ready, as stageOf does. */
const readyPr = (snap, key) => snap.items[key]?.draft !== true;

/**
 * Where the facts put an open item on a Board (BOARD_STAGES but done), from
 * the furthest along back: an issue an open pull request ready for review
 * closes, or such a pull request: in review; an issue assigned, or whose
 * open pull requests are all drafts, or a draft pull request: in progress;
 * an issue with a label, milestone or type: todo; the rest (the
 * `not-triaged` ones, and a Project's draft nobody is assigned): triage.
 */
export function boardStage(snap, item) {
  if (item.kind === "pr") return item.draft ? "in progress" : "in review";
  if (item.kind === "issue") {
    const prs = openPrsOf(item);
    if (prs.some((p) => readyPr(snap, p.key))) return "in review";
    if (item.assignees?.length || prs.length) return "in progress";
    return item.labels?.length || item.milestone || item.type ? "todo" : "triage";
  }
  return item.assignees?.length ? "in progress" : "triage";
}

/**
 * What the facts say of an item's place on a GitHub Project's board, or
 * null when they say nothing: closed or merged (done); an open pull request
 * ready for review closes it, or it is one (review); only drafts close it,
 * or it is a draft (progress). With `why`, a sentence of the fact.
 */
export function factStage(snap, item, at = Date.now()) {
  const ref = (k) => (snap.items[k] ? shortRef(snap.items[k], snap.items[k].repo !== item.repo) : `#${k.split("#")[1]}`);
  const when = (iso) => (iso ? ` ${ago(iso, at)} ago` : "");
  if (item.kind === "issue") {
    if (item.state !== "open") {
      const how = item.reason === "not_planned" ? " as not planned" : item.reason === "duplicate" ? " as a duplicate" : "";
      return { stage: "done", at: item.closedAt ?? null, why: `closed${how}${when(item.closedAt)}` };
    }
    const prs = openPrsOf(item);
    const ready = prs.filter((p) => readyPr(snap, p.key));
    if (ready.length) return { stage: "review", why: `${ready.length > 1 ? "pull requests" : "pull request"} ${ready.map((p) => ref(p.key)).join(", ")} ${ready.length > 1 ? "are" : "is"} open, ready for review` };
    if (prs.length) return { stage: "progress", why: `only ${prs.length > 1 ? "draft pull requests" : "a draft pull request"}: ${prs.map((p) => ref(p.key)).join(", ")}` };
    return null;
  }
  if (item.kind === "pr") {
    if (item.state === "merged") return { stage: "done", at: item.mergedAt ?? item.closedAt ?? null, why: `merged${when(item.mergedAt ?? item.closedAt)}` };
    if (item.state !== "open") return { stage: "done", at: item.closedAt ?? null, why: `closed without merging${when(item.closedAt)}` };
    return item.draft ? { stage: "progress", why: "a draft pull request" } : { stage: "review", why: "an open pull request, ready for review" };
  }
  return null;
}

// The names a Project's options go by for each place the facts can put a card (any case; not after a word that says not).
const STAGE_NAMES = {
  done: /\b(done|complete|completed|closed|finished|shipped|released|resolved)\b|(?<![未不没無无非])(完成|完了|结束|結束|終了|已关闭|关闭|済)|クローズ/i,
  review: /(?<![a-z])review|codereview|(?<![未不没無无非])(评审|审查|审核|待审|評審|審查|審核|確認待ち|確認中)|レビュー/i,
  progress: /\b(in[ -]?progress|progress|doing|wip|working|in development|developing)\b|(?<![未不没無无非])(进行|开发中|处理中|作業中|対応中|進行中|実装中|開発中)/i,
};
/** The option of a Project's single-select field that stands for a place the facts give (done, review, progress); review without one: progress's. Null: none. */
export function optionFor(options, stage) {
  const find = (s) => options.find((o) => STAGE_NAMES[s].test(o.name))?.name ?? null;
  return stage === "review" ? find("review") ?? find("progress") : find(stage);
}

/**
 * The cards on a GitHub Project's board whose Status has fallen behind what
 * happened (factStage): a Map of the item's key → {from, to, why}. Only
 * behind: the option it is in comes before the one the facts put it in (a
 * card further along than the facts is left alone). A card with no Status
 * is `no-status`'s, not here; a name no option goes by is not guessed; one
 * closed in the last BEHIND_GRACE_MS is left to the Project's own workflow.
 */
export function behindOf(snap, at = Date.now()) {
  const out = new Map();
  const status = snap.project?.status;
  if (!status) return out;
  const options = (snap.project.fields ?? []).find((f) => f.name === status)?.options ?? [];
  const names = options.map((o) => o.name);
  const list = Object.values(snap.items ?? {})
    .filter(onBoard)
    .sort((a, b) => cmpDesc(a.updatedAt, b.updatedAt));
  for (const i of list) {
    const from = i.fields?.[status];
    if (from === undefined || from === null || !names.includes(String(from))) continue;
    const fact = factStage(snap, i, at);
    const to = fact ? optionFor(options, fact.stage) : null;
    if (!to || names.indexOf(String(from)) >= names.indexOf(to)) continue;
    if (fact.stage === "done" && fact.at && at - Date.parse(fact.at) < BEHIND_GRACE_MS) continue;
    out.set(i.key, { from: String(from), to, why: fact.why });
  }
  return out;
}

/** The single-select fields of a GitHub Project (its Status among them); repos have none. */
const singleFields = (snap) => (snap.project?.fields ?? []).filter((f) => f.type === "single").map((f) => f.name);

/** What a Board's columns are: `columns` "stage", a single-select field's name (any case), or left out (the Status, else the stages). */
function columnsOf(snap, columns) {
  const status = snap.project?.status ?? null;
  if (columns === undefined || columns === null || columns === "") return status ? { kind: "field", field: status } : { kind: "stage" };
  const c = String(columns);
  const fields = singleFields(snap);
  const exact = fields.find((n) => n === c);
  if (exact) return { kind: "field", field: exact };
  if (c.toLowerCase() === "stage") return { kind: "stage" };
  const hit = fields.find((n) => n.toLowerCase() === c.toLowerCase());
  if (hit) return { kind: "field", field: hit };
  throw new Fail("Invalid", fields.length ? `no single-select field "${c}" for the columns: they are stage, or one of ${fields.join(", ")}` : `no single-select field "${c}" for the columns: ${snap.project ? "this Project has none" : "repos have none"}, so they are the stages worked out from the facts (stage)`);
}

/**
 * The cards of a set of items: an item a card; a pull request that closes an
 * issue of the set is on that issue's card (`prs`), not one of its own
 * (`merge`: which pull requests may be; all, or those off the Project's
 * board).
 */
function cardsOf(snap, list, merge = () => true) {
  const keys = new Set(list.map((i) => i.key));
  const into = new Map();
  for (const i of list) {
    if (i.kind !== "pr" || !merge(i)) continue;
    const to = (i.closes ?? []).find((c) => keys.has(c) && snap.items[c]?.kind === "issue");
    if (to) into.set(i.key, to);
  }
  return list.filter((i) => !into.has(i.key)).map((i) => ({ key: i.key, prs: [...into].filter(([, to]) => to === i.key).map(([pr]) => pr) }));
}

/**
 * The Board: the items Now looks at (nowItems), through a filter (what
 * `matches` takes, and `kind`), in columns. `columns`:
 *
 * - "stage" (repos and a Project without Status, by default): BOARD_STAGES,
 *   worked out from the facts (boardStage) for the open items; a pull request
 *   that closes an issue on the board is on that issue's card; Done is what
 *   was done in the last CLOSED_DAYS (closedLately), folded.
 * - a GitHub Project's single-select field (its Status, by default): a
 *   column an option in its order, after No Status (none: null) when some
 *   have none; values no option has now come last. By Status its board's
 *   items open and closed (a closed card may be behind), by another field
 *   the open ones; an open pull request off the board that closes an issue
 *   on it is on that issue's card, else with none. The last option is
 *   folded when everything in it is closed. By Status each card that is
 *   behind the facts says so (`behind`: {from, to, why}).
 *
 * A column: {value, cards: [{key, prs, behind?}], items (its open items: a
 * comment on it points at these), folded, color?}. Cards newest change
 * first; Done's by when they were done.
 */
export function board(snap, f = {}, at = Date.now()) {
  const by = columnsOf(snap, f.columns);
  const status = snap.project?.status ?? null;
  const pass = (i) => matches(snap, i, f) && (!f.kind || i.kind === f.kind);
  const newest = (a, b) => cmpDesc(snap.items[a.key].updatedAt, snap.items[b.key].updatedAt);
  const openOf = (cards) => cards.flatMap((c) => [c.key, ...c.prs]).filter((k) => open(snap.items[k]));
  const column = (value, cards, extra = {}) => ({ value, cards, items: openOf(cards), folded: false, ...extra });
  let columns;
  let behind = new Map();
  if (by.kind === "stage") {
    const cards = cardsOf(snap, nowItems(snap).filter((i) => open(i) && pass(i))).sort(newest);
    const done = cardsOf(snap, closedLately(snap, at).filter(pass)).sort((a, b) => cmpDesc(doneAt(snap.items[a.key]), doneAt(snap.items[b.key])));
    columns = BOARD_STAGES.map((s) => (s === "done" ? column(s, done, { folded: true }) : column(s, cards.filter((c) => boardStage(snap, snap.items[c.key]) === s))));
  } else {
    const isStatus = by.field === status;
    if (isStatus) behind = behindOf(snap, at);
    const def = (snap.project.fields ?? []).find((x) => x.name === by.field);
    const names = (def?.options ?? []).map((o) => o.name);
    const list = nowItems(snap).filter((i) => (open(i) || (isStatus && onBoard(i))) && pass(i));
    const cards = cardsOf(snap, list, (pr) => pr.inProject !== true).sort(newest);
    const byValue = new Map();
    for (const c of cards) {
      const v = snap.items[c.key].fields?.[by.field];
      const value = v === undefined || v === null ? null : String(v);
      if (behind.has(c.key)) c.behind = behind.get(c.key);
      (byValue.get(value) ?? byValue.set(value, []).get(value)).push(c);
    }
    const others = [...byValue.keys()].filter((v) => v !== null && !names.includes(v)).sort();
    columns = [
      ...(byValue.has(null) ? [column(null, byValue.get(null))] : []),
      ...names.map((v, n) => {
        const got = byValue.get(v) ?? [];
        // The last option (Done, as a rule) folded when all in it is closed.
        const shut = n === names.length - 1 && got.length > 0 && got.every((c) => !open(snap.items[c.key]));
        return column(v, got, { folded: shut, color: def.options[n].color ?? null });
      }),
      ...others.map((v) => column(v, byValue.get(v))),
    ];
  }
  const all = new Set(columns.flatMap((c) => c.items));
  return {
    by,
    // What the columns can be: the stages, and a Project's single-select fields (its Status first).
    bys: [{ kind: "stage" }, ...[...(status ? [status] : []), ...singleFields(snap).filter((n) => n !== status)].map((field) => ({ kind: "field", field }))],
    status,
    closedDays: CLOSED_DAYS,
    columns,
    total: { open: all.size, cards: columns.reduce((n, c) => n + c.cards.length, 0), behind: behind.size },
  };
}

// ---- tree ----

/** GitHub nests sub-issues at most this deep: Tree indents no further. */
export const TREE_DEPTH = 8;

/**
 * Tree: List's items (viewItems) as their sub-issues nest, a row each in
 * order: the open ones through a filter (what `matches` takes, and `kind`),
 * each with its parents all the way up (`context` when a parent itself is
 * not through the filter; closed ones too). A parent not in this project
 * (another repo's, off a Project's board, or not read) is a row of its own
 * with only its number and title (`external`). Under each parent its open
 * sub-issues by number, then `closed`: the closed ones of this project
 * through the filter (shown when unfolded). `progress` is GitHub's own count
 * of the parent's sub-issues ({completed, total}), else of those known.
 * Families first (the most lately changed first), then the items with no
 * parent and no sub-issues, newest change first. A parent's row carries
 * `items`: it and the open items under it (a comment on it points at these).
 */
export function tree(snap, f = {}, proposed = []) {
  const pass = (i) => matches(snap, i, f) && (!f.kind || i.kind === f.kind);
  const here = (k) => {
    const i = snap.items?.[k];
    return i && inView(snap, i) ? i : null;
  };
  const all = viewItems(snap);
  const kidsOf = new Map();
  for (const i of all) if (i.parent) (kidsOf.get(i.parent) ?? kidsOf.set(i.parent, []).get(i.parent)).push(i);
  // What is shown: the open items through the filter, and every parent above them (context when not through it).
  const shown = new Map();
  for (const i of all.filter((x) => open(x) && pass(x))) {
    shown.set(i.key, false);
    const seen = new Set([i.key]);
    for (let k = i.parent; k && !seen.has(k); k = here(k)?.parent) {
      seen.add(k);
      if (!shown.has(k)) shown.set(k, true);
      if (!here(k)) break;
    }
  }
  // New issues the agent proposed (not on GitHub yet): dashed, under the parent they name (shown as context
  // when it is not through the filter), under another proposed one, or at the top.
  const fresh = proposed.filter((p) => (!f.kind || f.kind === "issue") && (!f.repo || p.repo === f.repo || p.repo?.split("/")[1] === f.repo));
  const freshIds = new Set(fresh.map((p) => p.id));
  const freshUnder = new Map();
  for (const p of fresh) {
    const ref = p.parent && typeof p.parent === "object" ? p.parent.proposal : null;
    const at = ref && freshIds.has(ref) ? `proposal:${ref}` : typeof p.parent === "string" && here(p.parent) ? p.parent : null;
    if (at && !at.startsWith("proposal:")) {
      const seen = new Set();
      for (let k = at; k && !seen.has(k); k = here(k)?.parent) {
        seen.add(k);
        if (!shown.has(k)) shown.set(k, true);
        if (!here(k)) break;
      }
    }
    (freshUnder.get(at) ?? freshUnder.set(at, []).get(at)).push(p);
  }
  const visitFresh = (at, depth) => {
    for (const p of freshUnder.get(at) ?? []) {
      const key = `proposal:${p.id}`;
      rows.push({ key, depth: Math.min(depth, TREE_DEPTH), parent: at, context: false, kids: (freshUnder.get(key) ?? []).length, closed: [], progress: null, proposed: { id: p.id, title: p.title, repo: p.repo, state: p.state, labels: p.labels ?? [], milestone: p.milestone ?? null } });
      visitFresh(key, depth + 1);
    }
  };
  const parentOf = (k) => {
    const p = here(k)?.parent ?? null;
    return p && shown.has(p) ? p : null;
  };
  const shownKids = new Map();
  for (const k of shown.keys()) {
    const p = parentOf(k);
    if (p) (shownKids.get(p) ?? shownKids.set(p, []).get(p)).push(k);
  }
  const byNumber = (a, b) => cmp(snap.items[a]?.repo ?? "", snap.items[b]?.repo ?? "") || (snap.items[a]?.number ?? 0) - (snap.items[b]?.number ?? 0);
  const external = (k) => {
    const child = (shownKids.get(k) ?? []).map((c) => snap.items[c]).find((c) => c?.parentTitle);
    const [repo, n] = k.split("#");
    return { title: snap.items[k]?.title ?? child?.parentTitle ?? null, url: snap.items[k]?.url ?? `https://github.com/${repo}/issues/${n}`, repo, number: Number(n) };
  };
  const rows = [];
  const visited = new Set();
  const visit = (key, depth, parent) => {
    if (visited.has(key)) return;
    visited.add(key);
    const i = here(key);
    const kids = (shownKids.get(key) ?? []).sort(byNumber);
    const closed = (kidsOf.get(key) ?? []).filter((c) => !open(c) && !shown.has(c.key) && pass(c)).map((c) => c.key).sort(byNumber);
    const known = kidsOf.get(key) ?? [];
    // A parent not in this project is only its number and title.
    const progress = !i ? null : i.subIssues ? { completed: i.subIssues.completed, total: i.subIssues.total } : known.length ? { completed: known.filter((c) => !open(c)).length, total: known.length } : null;
    const row = { key, depth: Math.min(depth, TREE_DEPTH), parent, context: shown.get(key) === true, kids: kids.length, closed, progress };
    if (!i) Object.assign(row, { external: true, ...external(key) });
    if (freshUnder.has(key)) row.proposedKids = freshUnder.get(key).length;
    rows.push(row);
    for (const k of kids) visit(k, depth + 1, key);
    visitFresh(key, depth + 1);
  };
  const lastChange = (k) => {
    let latest = snap.items[k]?.updatedAt ?? "";
    for (const c of shownKids.get(k) ?? []) {
      const d = lastChange(c);
      if (d > latest) latest = d;
    }
    return latest;
  };
  const roots = [...shown.keys()].filter((k) => !parentOf(k));
  const family = (k) => shownKids.has(k) || !here(k) || (kidsOf.get(k) ?? []).length > 0 || (here(k)?.subIssues?.total ?? 0) > 0 || Boolean(here(k)?.parent);
  const families = roots.filter(family).sort((a, b) => cmpDesc(lastChange(a), lastChange(b)));
  const alone = roots.filter((k) => !family(k)).sort((a, b) => cmpDesc(snap.items[a].updatedAt, snap.items[b].updatedAt));
  visitFresh(null, 0);
  for (const k of [...families, ...alone]) visit(k, 0, null);
  // A loop of parents (GitHub allows none): its items still shown, from the first.
  for (const k of shown.keys()) visit(k, 0, null);
  // A parent's group: it, and the open items under it.
  const rowOf = new Map(rows.map((r) => [r.key, r]));
  const under = new Map();
  for (const r of rows) {
    if (r.external || r.proposed || !open(snap.items[r.key])) continue;
    const seen = new Set();
    for (let p = r.parent; p && !seen.has(p); p = rowOf.get(p)?.parent) {
      seen.add(p);
      (under.get(p) ?? under.set(p, []).get(p)).push(r.key);
    }
  }
  for (const r of rows) if (!r.external && !r.proposed && (r.kids || r.closed.length || r.progress)) r.items = [r.key, ...(under.get(r.key) ?? [])];
  return {
    rows,
    total: { open: rows.filter((r) => !r.external && !r.proposed && open(snap.items[r.key]) && !r.context).length, parents: rows.filter((r) => r.kids > 0 && !r.proposed).length, proposed: rows.filter((r) => r.proposed).length },
  };
}
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * A group a comment points at, as the items in it now: Now's
 * ({view: "now", who, id}), a List group ({view: "list", by, value, show,
 * filter}), one of Review's findings ({view: "review", rule, repo?,
 * milestone?, items?}: a looks-duplicate pair by its items), or a block in
 * People ({view: "people", by?, who, filter}: by assignee (no `by`) a login,
 * "@me", or null for no one; by a field (`by` its name) an option, or null
 * for not set): its open items, not the reviews asked of them nor what was
 * done lately. A column of the Board ({view: "board", by: "stage" or a
 * field's name, value, filter}; value null: no value): its open items, the
 * pull requests on its cards too. A parent in Tree ({view: "tree", parent,
 * filter}): it and the open items under it. A field that is gone: no items.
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
  const filterOf = () => {
    const { columns: _c, sum: _s, by: _b, ...f } = g.filter && typeof g.filter === "object" ? g.filter : {};
    return f;
  };
  if (g.view === "board") {
    let got;
    try {
      got = board(snap, { ...filterOf(), columns: typeof g.by === "string" ? g.by : undefined }, at);
    } catch (e) {
      if (e instanceof Fail) return [];
      throw e;
    }
    const value = g.value === undefined || g.value === null ? null : String(g.value);
    return got.columns.find((c) => c.value === value)?.items ?? [];
  }
  if (g.view === "tree") {
    if (typeof g.parent !== "string") return [];
    return tree(snap, filterOf()).rows.find((r) => r.key === g.parent && !r.external)?.items ?? [];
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
