// Reading GitHub into the snapshot. A repo is one GraphQL query: its open
// pull requests, its issues (the open ones the first time, with those closed
// in the last CLOSED_DAYS; after that only those changed since the last
// sync, `filterBy.since`), its milestones, labels, the default branch's
// checks, the last release and the pull requests merged lately (who opened
// them, their assignees, labels, milestone: what People counts as done). A
// GitHub Project is its fields and its items with their field values (the
// issues and pull requests in it carry the same facts as a repo's; the
// archived ones too, the first time), then the repos it links, for what is
// open there and not in it. Every answer says how much of the hour's rate is
// left; below MIN_RATE nothing is read until it resets.

import { lacking } from "./caps.mjs";
import { as, current, graphql, GhError, otherVar, pinnedHere, sawViewer } from "./gh.mjs";
import { withAccount } from "./host.mjs";
import { emptySnapshot, keyOf, loadSnapshot, localError, lock, now, Projects, readAs, sameLogin, saveSnapshot } from "./store.mjs";
import { CLOSED_DAYS } from "./views.mjs";

export const MIN_RATE = 250;
/** What the page's own reading may spend of the hour's rate (5000): it waits longer when a sync costs more. */
export const RATE_PER_HOUR = 500;
export const SYNC_EVERY_MS = 2 * 60 * 1000;
/** How long the page waits between its own syncs: 2 minutes, or longer when the last one cost more (a manual sync waits for nothing). */
export const syncEvery = (snap) => Math.max(SYNC_EVERY_MS, Math.ceil((snap?.rate?.used ?? 0) * (3600 * 1000 / RATE_PER_HOUR)));
const ISSUE_PAGES = 10;
const PR_PAGES = 4;
const ITEM_PAGES = 20;
const OVERLAP_MS = 5 * 60 * 1000;
const DAY_MS = 24 * 3600 * 1000;
const KEEP_CLOSED_MS = 30 * DAY_MS;
const LINKED_REPOS = 10;
/** The status updates read: the newest few (GitHub gives them newest first). */
export const UPDATES = 5;
/** The saved views read. */
export const VIEWS = 20;

// ---- the queries ----

export const ISSUE_FACTS = `fragment IssueFacts on Issue {
  id number title url state stateReason(enableDuplicate: true) createdAt updatedAt closedAt
  author { login __typename }
  labels(first: 20) { nodes { name color } }
  assignees(first: 10) { nodes { login } }
  milestone { number title dueOn }
  issueType { name }
  comments { totalCount }
  parent { number title repository { nameWithOwner } }
  subIssuesSummary { total completed }
  issueDependenciesSummary { blockedBy blocking }
  closedByPullRequestsReferences(first: 5, includeClosedPrs: true) { nodes { number state repository { nameWithOwner } } }
}`;

export const PR_FACTS = `fragment PrFacts on PullRequest {
  id number title url state isDraft createdAt updatedAt closedAt mergedAt
  author { login __typename }
  labels(first: 20) { nodes { name color } }
  assignees(first: 10) { nodes { login } }
  milestone { number title dueOn }
  comments { totalCount }
  baseRefName headRefName additions deletions changedFiles
  mergeable reviewDecision
  reviewRequests(first: 10) { nodes { requestedReviewer { __typename ... on User { login } ... on Bot { login } ... on Team { slug } } } }
  latestReviews(first: 10) { nodes { author { login } state submittedAt } }
  closingIssuesReferences(first: 5) { nodes { number repository { nameWithOwner } } }
  commits(last: 1) { nodes { commit { statusCheckRollup { state contexts(first: 1) { totalCount checkRunCountsByState { state count } statusContextCountsByState { state count } } } } } }
}`;

/** A merged pull request, as far as People needs it (who, what it closes, the filters'): no checks, reviews or files. */
export const MERGED_FACTS = `fragment MergedFacts on PullRequest {
  id number title url state isDraft createdAt updatedAt closedAt mergedAt
  author { login __typename }
  labels(first: 20) { nodes { name color } }
  assignees(first: 10) { nodes { login } }
  milestone { number title dueOn }
  closingIssuesReferences(first: 5) { nodes { number repository { nameWithOwner } } }
}`;

export const REPO_QUERY = `query RepoItems($owner: String!, $name: String!, $since: DateTime, $states: [IssueState!], $issuesAfter: String, $prsAfter: String, $withMeta: Boolean!, $withIssues: Boolean!, $withPrs: Boolean!, $closedSince: DateTime, $closedAfter: String, $withClosed: Boolean!, $mergedAfter: String, $withMerged: Boolean!) {
  rateLimit { cost remaining limit resetAt }
  viewer { login }
  repository(owner: $owner, name: $name) {
    nameWithOwner url isArchived isPrivate viewerPermission
    defaultBranchRef @include(if: $withMeta) { name target { ... on Commit { statusCheckRollup { state } } } }
    latestRelease @include(if: $withMeta) { tagName publishedAt url }
    milestones(states: OPEN, first: 25, orderBy: {field: DUE_DATE, direction: ASC}) @include(if: $withMeta) { nodes { number title dueOn url progressPercentage open: issues(states: OPEN) { totalCount } closed: issues(states: CLOSED) { totalCount } } }
    labels(first: 100) @include(if: $withMeta) { nodes { name color } }
    issues(first: 100, after: $issuesAfter, filterBy: {since: $since, states: $states}, orderBy: {field: UPDATED_AT, direction: DESC}) @include(if: $withIssues) { pageInfo { hasNextPage endCursor } nodes { ...IssueFacts } }
    pullRequests(states: OPEN, first: 50, after: $prsAfter, orderBy: {field: UPDATED_AT, direction: DESC}) @include(if: $withPrs) { pageInfo { hasNextPage endCursor } nodes { ...PrFacts } }
    closed: issues(first: 100, after: $closedAfter, filterBy: {since: $closedSince, states: [CLOSED]}, orderBy: {field: UPDATED_AT, direction: DESC}) @include(if: $withClosed) { pageInfo { hasNextPage endCursor } nodes { ...IssueFacts } }
    merged: pullRequests(states: MERGED, first: 30, after: $mergedAfter, orderBy: {field: UPDATED_AT, direction: DESC}) @include(if: $withMerged) { pageInfo { hasNextPage endCursor } nodes { ...MergedFacts } }
  }
}
${ISSUE_FACTS}
${PR_FACTS}
${MERGED_FACTS}`;

const FIELD_NAME = `field { ... on ProjectV2FieldCommon { name dataType } }`;
export const FIELD_VALUES = `fieldValues(first: 20) { nodes { __typename
      ... on ProjectV2ItemFieldSingleSelectValue { name optionId ${FIELD_NAME} }
      ... on ProjectV2ItemFieldIterationValue { title iterationId ${FIELD_NAME} }
      ... on ProjectV2ItemFieldTextValue { text ${FIELD_NAME} }
      ... on ProjectV2ItemFieldNumberValue { number ${FIELD_NAME} }
      ... on ProjectV2ItemFieldDateValue { date ${FIELD_NAME} } } }`;
/** An archived issue the first time a Project is read: who has it and the filters' facts, for what was done lately. */
export const ARCHIVED_ISSUE = `fragment ArchivedIssue on Issue {
  id url createdAt author { login __typename }
  labels(first: 20) { nodes { name color } }
  assignees(first: 10) { nodes { login } }
  milestone { number title dueOn }
}`;
export const PROJECT_FACTS = `fragment ProjectFacts on ProjectV2 {
  id number title url closed public
  repositories(first: ${LINKED_REPOS}) @include(if: $withMeta) { nodes { nameWithOwner } }
  fields(first: 50) @include(if: $withMeta) { nodes { __typename
    ... on ProjectV2FieldCommon { id name dataType }
    ... on ProjectV2SingleSelectField { options { id name color } }
    ... on ProjectV2IterationField { configuration { iterations { id title startDate duration } completedIterations { id title startDate duration } } } } }
  statusUpdates(first: ${UPDATES}) @include(if: $withMeta) { totalCount nodes { id status body startDate targetDate createdAt updatedAt creator { login } } }
  views(first: ${VIEWS}) @include(if: $withMeta) { nodes { id number name layout filter
    sortByFields(first: 5) { nodes { direction field { ... on ProjectV2FieldCommon { name dataType } } } }
    groupByFields(first: 3) { nodes { ... on ProjectV2FieldCommon { name dataType } } }
    verticalGroupByFields(first: 1) { nodes { ... on ProjectV2FieldCommon { name dataType } } } } }
  archived: items(first: 100, archivedStates: [ARCHIVED]) @include(if: $withMeta) { nodes { id type
    ${FIELD_VALUES.replace("fieldValues(first: 20)", "fieldValues(first: 20) @include(if: $withArchived)")}
    content { __typename
    ... on DraftIssue { id title }
    ... on Issue { number title state stateReason closedAt updatedAt repository { nameWithOwner } ...ArchivedIssue @include(if: $withArchived) }
    ... on PullRequest { number title state closedAt mergedAt updatedAt repository { nameWithOwner } ...MergedFacts @include(if: $withArchived) } } } }
  items(first: 100, after: $after) { pageInfo { hasNextPage endCursor } nodes {
    id isArchived type updatedAt
    ${FIELD_VALUES}
    content { __typename
      ... on DraftIssue { id title createdAt updatedAt creator { login } assignees(first: 10) { nodes { login } } }
      ... on Issue { ...IssueFacts repository { nameWithOwner } }
      ... on PullRequest { ...PrFacts repository { nameWithOwner } } } } }
}`;

const projectQuery = (ownerType) => `query ProjectItems($login: String!, $number: Int!, $after: String, $withMeta: Boolean!, $withArchived: Boolean!) {
  rateLimit { cost remaining limit resetAt }
  viewer { login }
  owner: ${ownerType === "org" ? "organization" : "user"}(login: $login) { projectV2(number: $number) { ...ProjectFacts } }
}
${PROJECT_FACTS}
${ISSUE_FACTS}
${PR_FACTS}
${ARCHIVED_ISSUE}
${MERGED_FACTS}`;
export const PROJECT_QUERY = { user: projectQuery("user"), org: projectQuery("org") };

// ---- what an answer says, as items ----

const lower = (v) => (typeof v === "string" ? v.toLowerCase() : null);
const names = (conn, k = "name") => (conn?.nodes ?? []).map((n) => n?.[k]).filter((x) => typeof x === "string");
const isBot = (author) => author?.__typename === "Bot" || /\[bot\]$/.test(author?.login ?? "");
const login = (author) => (author?.login ? (author.__typename === "Bot" && !author.login.endsWith("[bot]") ? `${author.login}[bot]` : author.login) : "ghost");
const refKey = (n) => (n?.repository?.nameWithOwner && n.number ? keyOf(n.repository.nameWithOwner, n.number) : null);

const FAILING = ["FAILURE", "ERROR", "TIMED_OUT", "STARTUP_FAILURE", "ACTION_REQUIRED", "CANCELLED"];
const PENDING = ["PENDING", "QUEUED", "IN_PROGRESS", "WAITING", "EXPECTED", "REQUESTED"];

/** A pull request's checks in counts: {failing, pending, passing, total}. */
export function checkCounts(contexts) {
  const out = { failing: 0, pending: 0, passing: 0, total: contexts?.totalCount ?? 0 };
  for (const c of [...(contexts?.checkRunCountsByState ?? []), ...(contexts?.statusContextCountsByState ?? [])]) {
    if (FAILING.includes(c.state)) out.failing += c.count;
    else if (PENDING.includes(c.state)) out.pending += c.count;
    else out.passing += c.count;
  }
  return out;
}

const base = (n, repo, kind) => ({
  key: keyOf(repo, n.number),
  kind,
  repo,
  number: n.number,
  id: n.id,
  url: n.url,
  title: n.title ?? "",
  author: login(n.author),
  bot: isBot(n.author),
  createdAt: n.createdAt,
  updatedAt: n.updatedAt,
  closedAt: n.closedAt ?? null,
  labels: names(n.labels),
  assignees: names(n.assignees, "login"),
  milestone: n.milestone?.title ?? null,
  comments: n.comments?.totalCount ?? 0,
});

export function issueOf(n, repo) {
  return {
    ...base(n, repo, "issue"),
    state: lower(n.state) ?? "open",
    reason: lower(n.stateReason),
    type: n.issueType?.name ?? null,
    parent: refKey(n.parent),
    // Its parent's title, for Tree's row of a parent that is not in this project (another repo's, off the board).
    parentTitle: n.parent ? n.parent.title ?? null : undefined,
    subIssues: n.subIssuesSummary?.total ? { total: n.subIssuesSummary.total, completed: n.subIssuesSummary.completed } : null,
    blockedBy: n.issueDependenciesSummary?.blockedBy ?? 0,
    blocking: n.issueDependenciesSummary?.blocking ?? 0,
    closedBy: (n.closedByPullRequestsReferences?.nodes ?? []).map((p) => ({ key: refKey(p), state: lower(p.state) })).filter((p) => p.key),
  };
}

export function prOf(n, repo) {
  const rollup = n.commits?.nodes?.[0]?.commit?.statusCheckRollup ?? null;
  const reviews = n.latestReviews?.nodes ?? [];
  return {
    ...base(n, repo, "pr"),
    state: n.mergedAt || n.state === "MERGED" ? "merged" : lower(n.state) ?? "open",
    draft: n.isDraft === true,
    mergedAt: n.mergedAt ?? null,
    base: n.baseRefName ?? null,
    head: n.headRefName ?? null,
    additions: n.additions ?? 0,
    deletions: n.deletions ?? 0,
    files: n.changedFiles ?? 0,
    mergeable: n.mergeable ?? "UNKNOWN",
    review: n.reviewDecision ?? null,
    // A bot asked for a review keeps its `[bot]` (as an author does), a team is `team:<slug>`.
    reviewRequests: (n.reviewRequests?.nodes ?? []).map((r) => (r?.requestedReviewer?.login ? login(r.requestedReviewer) : r?.requestedReviewer?.slug ? `team:${r.requestedReviewer.slug}` : null)).filter(Boolean),
    reviews: reviews.map((r) => ({ by: r.author?.login ?? "ghost", state: r.state, at: r.submittedAt })).filter((r) => r.at),
    closes: (n.closingIssuesReferences?.nodes ?? []).map(refKey).filter(Boolean),
    checks: lower(rollup?.state),
    checkCounts: rollup ? checkCounts(rollup.contexts) : null,
  };
}

/** The kinds of a Project's fields an item's values are kept of (its Title, labels, assignees… are the item's own). */
export const VALUE_TYPES = ["SINGLE_SELECT", "ITERATION", "TEXT", "NUMBER", "DATE"];

/** A Project item's field values by the field's name: a single select's option, an iteration's title, a text, a number or a date. */
export function fieldsOf(fieldValues) {
  const out = {};
  for (const v of fieldValues?.nodes ?? []) {
    const name = v?.field?.name;
    if (!name || (v.field.dataType && !VALUE_TYPES.includes(v.field.dataType))) continue;
    if ("optionId" in v) out[name] = v.name;
    else if ("iterationId" in v) out[name] = v.title;
    else if ("text" in v) out[name] = v.text;
    else if ("number" in v) out[name] = v.number;
    else if ("date" in v) out[name] = v.date;
  }
  return out;
}

export function draftOf(node) {
  const c = node.content;
  return {
    key: `draft:${node.id}`,
    kind: "draft",
    repo: null,
    number: null,
    id: c.id,
    url: null,
    title: c.title ?? "",
    author: c.creator?.login ?? "ghost",
    bot: false,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt ?? node.updatedAt,
    closedAt: null,
    state: "open",
    labels: [],
    assignees: names(c.assignees, "login"),
    milestone: null,
    comments: 0,
  };
}

/** A Project's field as the page and `apply` use it: {id, name, type, options?, iterations?}. */
function fieldDef(f) {
  const type = { SINGLE_SELECT: "single", ITERATION: "iteration", TEXT: "text", NUMBER: "number", DATE: "date" }[f.dataType] ?? lower(f.dataType);
  const def = { id: f.id, name: f.name, type };
  if (f.options) def.options = f.options.map((o) => ({ id: o.id, name: o.name, color: o.color }));
  if (f.configuration) {
    const it = (list, done) => (list ?? []).map((i) => ({ id: i.id, title: i.title, startDate: i.startDate, duration: i.duration, done }));
    def.iterations = [...it(f.configuration.iterations, false), ...it(f.configuration.completedIterations, true)].sort((a, b) => (a.startDate < b.startDate ? -1 : 1));
  }
  return def;
}

// ---- reading into the snapshot ----

/** What reading a Project gave an item, kept when its repo is read after (its place on the board too: a saved view with no sort goes by it). */
const keepProject = (old) => (old ? { inProject: old.inProject, projectItem: old.projectItem, archived: old.archived, fields: old.fields, position: old.position } : {});
const strip = (v) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined));

/** A status update as kept: {id, status (on-track, at-risk…, or null), body, start, target, at, updatedAt, by}. */
export function updateOf(n) {
  return {
    id: n.id,
    status: typeof n.status === "string" ? n.status.toLowerCase().replace(/_/g, "-") : null,
    body: typeof n.body === "string" ? n.body : "",
    start: n.startDate ?? null,
    target: n.targetDate ?? null,
    at: n.createdAt ?? null,
    updatedAt: n.updatedAt ?? n.createdAt ?? null,
    by: n.creator?.login ?? "ghost",
  };
}
const fieldOf = (f) => (f?.name ? { name: f.name, type: f.dataType ?? null } : null);
/** A saved view as kept: {id, number, name, layout (board, table, roadmap), filter, sort, group, columns}. The filter is GitHub's text, never read here. */
export function viewOf(n) {
  const layout = String(n.layout ?? "").replace(/_LAYOUT$/, "").toLowerCase() || "table";
  return {
    id: n.id,
    number: n.number,
    name: typeof n.name === "string" ? n.name : `View ${n.number}`,
    layout,
    filter: typeof n.filter === "string" ? n.filter : "",
    sort: n.sortByFields ? (n.sortByFields.nodes ?? []).map((x) => (fieldOf(x?.field) ? { ...fieldOf(x.field), desc: x.direction === "DESC" } : null)).filter(Boolean) : null,
    group: n.groupByFields ? (n.groupByFields.nodes ?? []).map(fieldOf).filter(Boolean) : null,
    columns: n.verticalGroupByFields ? fieldOf((n.verticalGroupByFields.nodes ?? [])[0]) : null,
  };
}

function noteRate(snap, data) {
  const r = data?.rateLimit;
  if (!r) return;
  snap.rate = { remaining: r.remaining, limit: r.limit, resetAt: r.resetAt, used: (snap.rate?.used ?? 0) + (r.cost ?? 0) };
  if (data.viewer?.login) {
    snap.viewer = data.viewer.login;
    HEARD.set(snap, data.viewer.login);
  }
}
/** Who GitHub said the viewer is in an answer of this read (not what the snapshot kept from before): by snapshot, in memory only. */
const HEARD = new WeakMap();

/** What an item read with fewer facts (MergedFacts, ArchivedIssue) says, laid over what the snapshot knew of it. */
const BRIEF = ["key", "kind", "repo", "number", "id", "url", "title", "author", "bot", "createdAt", "updatedAt", "closedAt", "state", "labels", "assignees", "milestone"];
const overlay = (old, fresh, more = []) => (old ? { ...old, ...Object.fromEntries([...BRIEF, ...more].filter((k) => fresh[k] !== undefined).map((k) => [k, fresh[k]])) } : fresh);
/** A merged pull request read with MergedFacts, over what the snapshot knew of it (its checks and reviews from when it was open). */
const mergedOf = (n, repo, old) => overlay(old, prOf(n, repo), ["mergedAt", "draft", "closes"]);

/**
 * Reads one repo into the snapshot (its changed issues, its open pull
 * requests, its facts, the pull requests merged lately). The first time (and
 * once for a snapshot from before it was so) it also reads what was done in
 * the last CLOSED_DAYS: the issues closed in that window (`closed`: false for
 * a Project's linked repo, whose closed issues off the board count for
 * nothing) and, page by page, the pull requests merged in it; after that
 * `since` brings the issues closed since, and the newest merged ones are
 * enough (a page more only while they all are newer than `since`).
 */
export async function syncRepo(snap, repo, started, { closed = true } = {}) {
  const [owner, name] = repo.split("/");
  const known = snap.repos[repo] ?? Object.entries(snap.repos).find(([k]) => k.toLowerCase() === repo.toLowerCase())?.[1];
  const since = known?.since ?? null;
  const windowFrom = new Date(Date.parse(started) - CLOSED_DAYS * DAY_MS).toISOString();
  const first = !known?.doneFrom || !since;
  const mergedEdge = first ? windowFrom : since;
  let issuesAfter = null;
  let prsAfter = null;
  let closedAfter = null;
  let mergedAfter = null;
  let pages = 0;
  const issues = [];
  const prs = [];
  const merged = [];
  let meta = null;
  for (;;) {
    const withMeta = pages === 0;
    const data = await graphql(REPO_QUERY, {
      owner,
      name,
      since,
      states: since ? null : ["OPEN"],
      issuesAfter,
      prsAfter,
      withMeta,
      withIssues: withMeta || issuesAfter !== null,
      withPrs: withMeta || prsAfter !== null,
      closedSince: windowFrom,
      closedAfter,
      withClosed: (withMeta && first && closed) || closedAfter !== null,
      mergedAfter,
      withMerged: withMeta || mergedAfter !== null,
    });
    noteRate(snap, data);
    const r = data.repository;
    if (!r) throw new GhError("notfound", `no repo ${repo}, or gh's login may not see it`);
    if (withMeta) meta = r;
    issues.push(...(r.issues?.nodes ?? []), ...(r.closed?.nodes ?? []));
    prs.push(...(r.pullRequests?.nodes ?? []));
    merged.push(...(r.merged?.nodes ?? []));
    pages += 1;
    const next = (conn, max) => (conn?.pageInfo?.hasNextPage && pages < max ? conn.pageInfo.endCursor : null);
    issuesAfter = next(r.issues, ISSUE_PAGES);
    prsAfter = next(r.pullRequests, PR_PAGES);
    closedAfter = next(r.closed, ISSUE_PAGES);
    // Merged ones, newest change first: a page more only while the last one read changed after the edge.
    const last = r.merged?.nodes?.at(-1);
    mergedAfter = last && last.updatedAt >= mergedEdge ? next(r.merged, PR_PAGES) : null;
    if (!issuesAfter && !prsAfter && !closedAfter && !mergedAfter) break;
  }
  const full = meta.nameWithOwner;
  if (full !== repo) for (const k of Object.keys(snap.repos)) if (k.toLowerCase() === repo.toLowerCase() && k !== full) delete snap.repos[k];
  for (const n of issues) {
    const item = issueOf(n, full);
    snap.items[item.key] = strip({ ...item, ...keepProject(snap.items[item.key]) });
  }
  const open = new Set();
  for (const n of prs) {
    const item = prOf(n, full);
    open.add(item.key);
    snap.items[item.key] = strip({ ...item, ...keepProject(snap.items[item.key]) });
  }
  const mergedNow = new Map(merged.map((m) => [keyOf(full, m.number), m]));
  // A pull request that was open and is not now: merged, or closed.
  for (const item of Object.values(snap.items)) {
    if (item.kind !== "pr" || item.repo !== full || item.state !== "open" || open.has(item.key) || mergedNow.has(item.key)) continue;
    Object.assign(item, { state: "closed", closedAt: started });
  }
  // The merged ones, with who opened them and what they close (what People counts as done); those merged before
  // what the snapshot keeps are left out unless it holds them already.
  const keepFrom = Date.parse(started) - KEEP_CLOSED_MS;
  for (const [key, m] of mergedNow) {
    const old = snap.items[key];
    if (!old && Date.parse(m.mergedAt ?? m.updatedAt ?? started) < keepFrom) continue;
    snap.items[key] = strip({ ...mergedOf(m, full, old), ...keepProject(old) });
  }
  // A merged pull request that closes an issue: the issue knows it, even when the issue itself did not change.
  for (const [prKey, m] of mergedNow) {
    for (const ref of m.closingIssuesReferences?.nodes ?? []) {
      const issue = snap.items[refKey(ref)];
      if (issue?.kind !== "issue") continue;
      issue.closedBy = [...(issue.closedBy ?? []).filter((p) => p.key !== prKey), { key: prKey, state: "merged" }];
    }
  }
  const release = meta.latestRelease ? { tag: meta.latestRelease.tagName, at: meta.latestRelease.publishedAt, url: meta.latestRelease.url } : null;
  const mergedAfterRelease = release ? merged.filter((m) => m.mergedAt > release.at).length : null;
  snap.repos[full] = {
    url: meta.url,
    archived: meta.isArchived === true,
    // Whether anyone may read what is written there: a proposal to a public repo says so.
    private: meta.isPrivate !== false,
    permission: meta.viewerPermission ?? null,
    defaultBranch: meta.defaultBranchRef?.name ?? null,
    mainChecks: lower(meta.defaultBranchRef?.target?.statusCheckRollup?.state),
    release,
    mergedSinceRelease: mergedAfterRelease === null ? null : { count: mergedAfterRelease, more: mergedAfterRelease >= merged.length && mergedAfterRelease >= 30 },
    milestones: (meta.milestones?.nodes ?? []).map((m) => ({ number: m.number, title: m.title, dueOn: m.dueOn ?? null, url: m.url, open: m.open?.totalCount ?? 0, closed: m.closed?.totalCount ?? 0, progress: Math.round(m.progressPercentage ?? 0) })),
    labels: (meta.labels?.nodes ?? []).map((l) => ({ name: l.name, color: l.color })),
    since: new Date(Date.parse(started) - OVERLAP_MS).toISOString(),
    // From when what was done is in the snapshot whole (the window read the first time, kept since).
    doneFrom: first ? windowFrom : known.doneFrom,
    syncedAt: started,
    error: null,
  };
  return full;
}

/** Reads a GitHub Project into the snapshot: its fields, its items with their values, and the repos it links. */
export async function syncProject(snap, entry, started) {
  const p = entry.project;
  const seen = new Set();
  let after = null;
  let pages = 0;
  let meta = null;
  // The archived items' facts (who has them, their field values) the first time; after, what the snapshot holds of
  // them stays, and their state is read every time.
  const withArchived = !snap.project?.archivedRead;
  // The items' order on the board, as GitHub lists them: what a saved view sorts by when it sorts by no one field.
  let position = 0;
  for (;;) {
    const data = await graphql(PROJECT_QUERY[p.ownerType], { login: p.owner, number: p.number, after, withMeta: pages === 0, withArchived });
    noteRate(snap, data);
    const proj = data.owner?.projectV2;
    if (!proj) throw new GhError("notfound", `no Project #${p.number} of ${p.owner}, or gh's login may not see it`);
    if (pages === 0) meta = proj;
    for (const node of proj.items?.nodes ?? []) {
      const c = node?.content;
      if (!c) continue;
      const kind = c.__typename;
      let item;
      if (kind === "DraftIssue") item = draftOf(node);
      else if (kind === "Issue" && c.repository) item = issueOf(c, c.repository.nameWithOwner);
      else if (kind === "PullRequest" && c.repository) item = prOf(c, c.repository.nameWithOwner);
      else continue;
      Object.assign(item, { inProject: true, projectItem: node.id, archived: node.isArchived === true, fields: fieldsOf(node.fieldValues), position: position++ });
      seen.add(item.key);
      snap.items[item.key] = strip(item);
    }
    pages += 1;
    after = proj.items?.pageInfo?.hasNextPage && pages < ITEM_PAGES ? proj.items.pageInfo.endCursor : null;
    if (!after) break;
  }
  // The archived ones (GitHub lists them apart): kept as on the Project and archived, out of the views (People
  // counts those done lately). Their state is read every time; who has them and their values, the first time.
  for (const node of meta.archived?.nodes ?? []) {
    const c = node?.content;
    if (!c) continue;
    const draft = c.__typename === "DraftIssue";
    if (!draft && !c.repository) continue;
    const key = draft ? `draft:${node.id}` : keyOf(c.repository.nameWithOwner, c.number);
    const old = snap.items[key];
    const pr = c.__typename === "PullRequest";
    const shell = draft
      ? { key, kind: "draft", repo: null, number: null, id: c.id, url: null, title: c.title ?? "", author: "ghost", bot: false, state: "open", labels: [], assignees: [], milestone: null, comments: 0, fields: {} }
      : { key, kind: pr ? "pr" : "issue", repo: c.repository.nameWithOwner, number: c.number, title: c.title ?? "", author: "ghost", bot: false, state: "open", labels: [], assignees: [], milestone: null, comments: 0, fields: {} };
    let item = old ?? shell;
    if (!draft && c.author !== undefined) item = pr ? mergedOf(c, c.repository.nameWithOwner, old) : overlay(old, issueOf(c, c.repository.nameWithOwner), ["reason"]);
    if (!draft) {
      const state = c.state === "MERGED" || c.mergedAt ? "merged" : lower(c.state) ?? "open";
      item = { ...item, title: c.title ?? item.title, state, closedAt: c.closedAt ?? null, updatedAt: c.updatedAt ?? item.updatedAt, ...(pr ? { mergedAt: c.mergedAt ?? null } : { reason: lower(c.stateReason) }) };
    }
    const fields = node.fieldValues ? fieldsOf(node.fieldValues) : item.fields ?? {};
    snap.items[key] = strip({ ...item, inProject: true, projectItem: node.id, archived: true, fields });
    seen.add(key);
  }
  // Only the fields that hold a value of their own (Title, Assignees, Labels… are the item's, not settable here).
  const fields = (meta.fields?.nodes ?? []).filter((f) => f?.id && f.name && VALUE_TYPES.includes(f.dataType)).map(fieldDef);
  const status = fields.find((f) => f.type === "single" && f.name.toLowerCase() === "status") ?? null;
  snap.project = {
    id: meta.id,
    number: meta.number,
    title: meta.title,
    url: meta.url,
    closed: meta.closed === true,
    public: meta.public === true,
    owner: p.owner,
    ownerType: p.ownerType,
    fields,
    // The rest of its fields (Title, Assignees, Labels…): named, to say why they are not set from here.
    others: (meta.fields?.nodes ?? []).filter((f) => f?.name && !VALUE_TYPES.includes(f.dataType)).map((f) => f.name),
    status: status?.name ?? null,
    repos: (meta.repositories?.nodes ?? []).map((r) => r.nameWithOwner),
    // Whether its archived items were read whole once (see withArchived).
    archivedRead: true,
    // Its status updates, newest first (null: its GitHub has none to read), and how many it has in all.
    updates: meta.statusUpdates ? (meta.statusUpdates.nodes ?? []).filter((n) => n?.id).map(updateOf) : null,
    updatesTotal: meta.statusUpdates?.totalCount ?? 0,
    // Its saved views, as GitHub keeps them.
    views: (meta.views?.nodes ?? []).filter((n) => n?.id && Number.isInteger(n.number)).map(viewOf),
  };
  // What left the Project since: a draft is gone; an issue or a pull request stays as a repo's.
  for (const item of Object.values(snap.items)) {
    if (item.inProject !== true || seen.has(item.key)) continue;
    if (item.kind === "draft") delete snap.items[item.key];
    else Object.assign(item, { inProject: false, projectItem: null, archived: false, fields: {} });
  }
  const linked = [];
  for (const repo of snap.project.repos) {
    try {
      linked.push(await syncRepo(snap, repo, started, { closed: false }));
    } catch (e) {
      if (!(e instanceof GhError) || e.kind !== "notfound") throw e;
      snap.repos[repo] = { ...(snap.repos[repo] ?? {}), error: e.message };
    }
  }
  for (const item of Object.values(snap.items)) if (item.inProject !== true) Object.assign(item, { inProject: false, projectItem: null, archived: false, fields: {} });
  return { title: meta.title, linked };
}

/** Each issue's pull requests: what GitHub says closes it, and the pull requests read that say they close it. */
function link(snap) {
  const byIssue = new Map();
  for (const pr of Object.values(snap.items)) {
    if (pr.kind !== "pr") continue;
    for (const k of pr.closes ?? []) {
      if (!byIssue.has(k)) byIssue.set(k, []);
      byIssue.get(k).push({ key: pr.key, state: pr.state });
    }
  }
  for (const issue of Object.values(snap.items)) {
    if (issue.kind !== "issue") continue;
    const all = new Map((issue.closedBy ?? []).map((p) => [p.key, p]));
    for (const p of byIssue.get(issue.key) ?? []) all.set(p.key, p);
    for (const p of all.values()) if (snap.items[p.key]) p.state = snap.items[p.key].state;
    issue.linkedPrs = [...all.values()];
  }
}

function prune(snap, started) {
  const edge = Date.parse(started) - KEEP_CLOSED_MS;
  for (const [k, item] of Object.entries(snap.items)) {
    if (item.state === "open" || item.inProject) continue;
    if (Date.parse(item.closedAt ?? item.updatedAt ?? started) < edge) delete snap.items[k];
  }
}

/** Whether the hour's rate is too low to read now: {resetAt} or null. */
export function rateLow(snap) {
  const r = snap.rate;
  return r && typeof r.remaining === "number" && r.remaining < MIN_RATE && Date.parse(r.resetAt) > Date.now() ? { remaining: r.remaining, resetAt: r.resetAt } : null;
}

/**
 * Reads the project from GitHub into its snapshot, unless a sync of it runs
 * already ({busy: true}) or the rate is low ({skipped: "rate"}). An error
 * GitHub gave is kept in the snapshot (`error`) for the page to say.
 */
export async function sync(entry, { projects = null } = {}) {
  const release = lock(entry.id);
  if (!release) return { busy: true };
  try {
    let snap = loadSnapshot(entry.id);
    /**
     * Nothing of what was read as another account is kept (that account may see repos this one does not): read again
     * from nothing. Its rate neither: GitHub's rate is each account's.
     */
    const anew = (viewer) => {
      snap = emptySnapshot(viewer);
    };
    // Read as another login before (opened --as another since): first of all, so neither its rate nor an error is taken for this one's.
    if (entry.login && readAs(snap) && !sameLogin(readAs(snap), entry.login)) anew(entry.login);
    const low = rateLow(snap);
    if (low) return { skipped: "rate", ...low, note: `GitHub's rate for this hour is low (${low.remaining} left): it reads again after ${low.resetAt}` };
    const started = now();
    if (snap.rate) snap.rate.used = 0;
    /** Reads it all as the account the calls here go as: who GitHub said the viewer is in this read, or null when no answer said. */
    const readAll = async () => {
      const acct = current();
      HEARD.delete(snap);
      snap.host = { name: acct.host, login: acct.login, lacks: lacking(acct.caps) };
      if (entry.kind === "project") {
        const got = await syncProject(snap, entry, started);
        projects?.update(entry.id, { title: got.title, linked: got.linked });
      } else {
        for (const repo of entry.repos) {
          try {
            await syncRepo(snap, repo, started);
          } catch (e) {
            if (!(e instanceof GhError) || e.kind !== "notfound" || entry.repos.length === 1) throw e;
            snap.repos[repo] = { ...(snap.repos[repo] ?? {}), error: e.message };
          }
        }
      }
      return HEARD.get(snap) ?? null;
    };
    let became = null;
    let lostTo = false;
    try {
      // As the project's account, on its host: who "me" is, and what that GitHub has.
      await withAccount(
        entry,
        async () => {
          const acct = current();
          // Read as another login before (it was opened --as another since): none of that is kept.
          if (readAs(snap) && !sameLogin(readAs(snap), acct.login)) anew(acct.login);
          // Only what an answer of this read said vouches for who gh's own account is (a read that heard none, such as
          // repos all not found, says nothing of it).
          const heard = await readAll();
          if (acct.via !== "gh" || !heard) return;
          sawViewer(acct, heard);
          if (sameLogin(heard, acct.login)) return;
          // The variable set here holds another login's token (this process was started where it is another's, or
          // another shell opened the project as its own): not taken back, and nothing read here is kept.
          if (pinnedHere(acct)) throw otherVar(acct, heard);
          // An older gh's account is another login now (the person switched gh): the project goes as that one from
          // now on, read again from nothing as it. Only if it still goes as it did when this read began (looked at
          // under projects.json's lock): opened as another account meanwhile, this read is void.
          const took = (projects ?? new Projects()).updateIf(entry.id, (e) => e.via === "gh" && sameLogin(e.login, acct.login) && (e.source ?? null) === (acct.source ?? null), { login: heard });
          if (!took) {
            lostTo = true;
            return;
          }
          became = { from: acct.login, to: heard };
          entry.login = heard;
          anew(became.to);
          await as({ ...acct, login: became.to }, readAll);
        },
        projects ?? undefined,
      );
      snap.error = null;
    } catch (e) {
      if (!(e instanceof GhError)) throw e;
      snap.error = { kind: e.kind, message: e.message, fix: e.fix, at: started, ...(e.detail && typeof e.detail === "object" ? { who: e.detail } : {}) };
      // An error of this process only (its token variable not set here, or another login's): kept in its memory,
      // never in the snapshot another process shows and waits on. Nothing of this read is kept.
      if (e.detail?.absent || e.detail?.other) {
        localError(entry.id, entry.login, snap.error);
        return { error: snap.error };
      }
      localError(entry.id, null, null);
      if (stale(entry, snap)) {
        // The project goes as another login than this snapshot was read as. The error is that login's (it failed
        // before its read began): kept on an empty snapshot of its own, for the page and open to say (and not
        // tried again at each look). Else (opened as another meanwhile) it is not that one's: nothing is kept.
        const goes = loginNow(entry);
        if (!sameLogin(goes, entry.login)) return { error: snap.error, stale: true };
        snap = { ...emptySnapshot(goes), error: snap.error };
      }
      saveSnapshot(entry.id, snap);
      return { error: snap.error };
    }
    if (lostTo) return { stale: true, note: "the project was opened as another account while it was read: what was read is not kept" };
    link(snap);
    prune(snap, started);
    snap.syncedAt = started;
    snap.format = 1;
    // The project was opened as another login while this read: what was read is not kept.
    if (stale(entry, snap)) return { stale: true, note: "the project goes as another login now: it is read again as that one" };
    localError(entry.id, null, null);
    saveSnapshot(entry.id, snap);
    return { syncedAt: started, items: Object.keys(snap.items).length, rate: snap.rate, ...(became ? { account: `gh goes as ${became.to} now (it went as ${became.from}): the project goes as ${became.to} from now on, read again from nothing` } : {}) };
  } finally {
    release();
  }
}

/** The login the project goes as now (projects.json, read now). */
const loginNow = (entry) => new Projects().entries().find((e) => e.id === entry.id)?.login ?? null;
/** Whether a snapshot was read as another login than the one the project goes as now. */
function stale(entry, snap) {
  const now = loginNow(entry);
  const was = readAs(snap);
  return !!(now && was && !sameLogin(now, was));
}
