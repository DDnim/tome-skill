#!/usr/bin/env node
// A fake `gh` for the tests: it answers what tome-project asks GitHub from a
// world kept in a JSON file ($FAKE_GH_WORLD), in the shape GitHub's GraphQL
// API answers, and changes that world when a mutation comes. Every call is
// written to $FAKE_GH_LOG (one JSON line each), so a test sees what was sent.
// Nothing here reaches the network.
//
// The world: {viewer, scopes, loggedOut, rate: {remaining, limit, resetAt},
// cwdRepo, users: [login], jobLogs: {jobId: text}, pageSize (how many closed
// issues or merged pull requests a page holds; default: all),
// repos: {"owner/name": {labels, milestones, issueTypes, defaultBranch,
//   mainChecks, release, issues: [...], pulls: [...]}},
// projects: {"org:owner:7": {id, number, title, closed, repos, fields, items,
//   workflows: {itemClosed, autoClose}}}}. An issue's `parent`: a number (of
// its repo), "owner/name#n" (another repo's), or {repo, number, title} (an
// issue of a repo this world does not hold).
//
// As GitHub does: without "project" in `scopes`, a query that names a
// Project's object is turned down whole (errors only, no data, exit 1).
// A Project's workflows play only when its `workflows` turn them on:
// itemClosed and autoClose at once, itemAdded (Status Todo) when an item is
// added, autoAddSubIssues (a parent's new sub-issue added to the Project)
// `world.workflowDelayMs` later, at the first call after that, as GitHub's
// take a few seconds. Mutations: each alias of a request on its own, nothing
// taken back when one fails, nothing kept apart when the same comes twice;
// `world.refuse` turns one down, `world.lose` loses its answer (see
// mutations()); `world.failQueries` [op]: those queries answer with an error
// that says nothing (GitHub could not be read). A repo's `private`, a
// Project's `public`: who may read it. What cannot be taken back: a repo's
// `mergeMethods` ({merge, squash, rebase}, all allowed unless false),
// `defaultMergeMethod` (MERGE), `deleteBranchOnMerge`, `permission` (ADMIN);
// a pull request's `headOid`, `tipOid` (its branch's tip, when commits came on
// it after it was closed), `branchGone`, `crossRepo`, `viewerCanDelete…`;
// an issue's `canDelete` (true unless false). An issue moved keeps its id
// (`world.moved`); one deleted is gone. The lookups (LookIssues,
// LookComments, LookDrafts) come a page at a time, the page's size as the
// query asks, with offsets for cursors.

//
// Hosts and accounts, as gh 2.83 does them (measured): `world.accounts`
// {host: [{login, token, active, broken}]} are gh's logins (default: the
// viewer on github.com, active); `world.hosts` {host: a world of its own,
// with `lacks`: [capability…] what that GitHub Enterprise Server has not}.
// A call goes to `--hostname H` (else $GH_HOST, else github.com) with the
// token gh would take: on github.com and *.ghe.com GH_TOKEN, then
// GITHUB_TOKEN; on a GitHub Enterprise Server GH_ENTERPRISE_TOKEN, then
// GITHUB_ENTERPRISE_TOKEN (GH_TOKEN is not read there); else the host's
// active login. A host with no login is still asked, with no token (gh does
// so when it is logged in elsewhere), and answers 401. The viewer is the
// token's login. Logged: the host and the login, never a token. A query
// naming what the host lacks is turned down whole, as GitHub's validation
// does. `auth token --hostname H --user U` and `auth status --json hosts`
// answer as gh does (exit 1 with no token; status exit 0, with {} for a
// host it has no login on). `world.tokens` {host: [{login, token}]}: tokens
// GitHub takes that gh does not keep (one only in GH_TOKEN, as in a
// Codespace or CI: measured with an empty GH_CONFIG_DIR, `auth status`
// lists it, active, its tokenSource the variable's name; a host other than
// github.com that has only a variable is listed only when GH_HOST names it;
// a variable's token GitHub does not take is listed with state "error",
// login "" and gh's words in `error`: a 401, or for a host the world has no
// GitHub at, a lookup that found no such host). `world.oldGh`: an older gh,
// true or "2.39" (older than 2.40: `auth status --json` and `auth token
// --user` are unknown flags; `auth token` alone works), "2.80" (2.40 to
// 2.80: `auth status --json` is unknown, `auth token --user` works), or
// "2.16" (older than 2.17: no `auth token` at all, an unknown command).

import fs from "node:fs";

const WORLD = process.env.FAKE_GH_WORLD;
const LOG = process.env.FAKE_GH_LOG;
const args = process.argv.slice(2);
const stdin = fs.readFileSync(0, "utf8");
const root = JSON.parse(fs.readFileSync(WORLD, "utf8"));
/** The host this call goes to. */
const HOST = String(args.includes("--hostname") ? args[args.indexOf("--hostname") + 1] : process.env.GH_HOST || "github.com").toLowerCase();
const WEB = `https://${HOST}`;
const SERVER = HOST !== "github.com" && !HOST.endsWith(".ghe.com");
/** The world of that host: github.com's is the root. A host the world has no GitHub at answers nothing. */
const world = HOST === "github.com" ? root : root.hosts?.[HOST] ?? { repos: {}, projects: {}, unknownHost: true };
const accounts = root.accounts ?? (root.loggedOut ? {} : { "github.com": [{ login: root.viewer, token: root.token ?? "gho_fakeTokenOfMonalisa0000000001", active: true }] });
const keptViewer = world.viewer;
const save = () => {
  const now = world.viewer;
  world.viewer = keptViewer;
  if (!world.unknownHost) fs.writeFileSync(WORLD, JSON.stringify(root, null, 2));
  world.viewer = now;
};
const log = (entry) => LOG && fs.appendFileSync(LOG, JSON.stringify(HOST === "github.com" || !entry || typeof entry !== "object" ? entry : { ...entry, host: HOST }) + "\n");
const nowIso = () => new Date().toISOString();

/** Answers and ends; the world is kept as it is now (the rate left, what a change made). */
function out(value, { code = 0, err = "" } = {}) {
  save();
  if (value !== undefined) process.stdout.write(typeof value === "string" ? value : JSON.stringify(value));
  if (err) process.stderr.write(err);
  process.exit(code);
}

// ---- ids ----

const ID = {
  issue: (repo, n) => `I_${repo}#${n}`,
  pr: (repo, n) => `PR_${repo}#${n}`,
  label: (repo, name) => `LA_${repo}:${name}`,
  milestone: (repo, number) => `MI_${repo}:${number}`,
  user: (login) => `U_${login}`,
  type: (name) => `IT_${name}`,
  repo: (repo) => `R_${repo}`,
};
function byId(id) {
  // An issue moved to another repo keeps its id.
  const moved = world.moved?.[id];
  if (moved) {
    const item = world.repos[moved.repo]?.issues.find((x) => x.number === moved.number);
    return item ? { kind: "issue", repo: moved.repo, item } : null;
  }
  const m = /^(I|PR)_(.+)#(\d+)$/.exec(id ?? "");
  if (!m) return null;
  const r = world.repos[m[2]];
  if (!r) return null;
  const list = m[1] === "I" ? r.issues : r.pulls;
  const item = list.find((x) => x.number === Number(m[3]));
  return item ? { kind: m[1] === "I" ? "issue" : "pr", repo: m[2], item } : null;
}
const loginOf = (id) => (String(id).startsWith("U_") ? String(id).slice(2) : null);

// ---- nodes in GitHub's shape ----

const BOT = /\[bot\]$/;
const author = (login) => (login ? (BOT.test(login) ? { login: login.replace(BOT, ""), __typename: "Bot" } : { login, __typename: "User" }) : null);
const labelColor = (repo, name) => world.repos[repo]?.labels?.find((l) => l.name === name)?.color ?? "ededed";
const labels = (repo, names) => ({ nodes: (names ?? []).map((name) => ({ id: ID.label(repo, name), name, color: labelColor(repo, name) })) });
const users = (logins) => ({ nodes: (logins ?? []).map((login) => ({ id: ID.user(login), login })) });
function milestone(repo, title) {
  const m = world.repos[repo]?.milestones?.find((x) => x.title === title);
  return m ? { id: ID.milestone(repo, m.number), number: m.number, title: m.title, dueOn: m.dueOn ?? null } : null;
}
const ref = (repo, n) => {
  const i = world.repos[repo]?.issues.find((x) => x.number === n) ?? world.repos[repo]?.pulls.find((x) => x.number === n);
  const isPr = Boolean(world.repos[repo]?.pulls.find((x) => x.number === n));
  return i ? { id: (isPr ? ID.pr : ID.issue)(repo, n), number: n, title: i.title, state: i.state ?? "OPEN", url: `${WEB}/${repo}/${isPr ? "pull" : "issues"}/${n}`, repository: { nameWithOwner: repo } } : null;
};
const said = (c) => ({ author: author(c.by), createdAt: c.at, body: c.body, url: null });

function projectItemsOf(repo, number) {
  const nodes = [];
  for (const p of Object.values(world.projects ?? {})) {
    for (const it of p.items) {
      if (it.content?.repo !== repo || it.content?.number !== number) continue;
      nodes.push({ id: it.id, isArchived: it.archived === true, project: { id: p.id, title: p.title, number: p.number, url: projectUrl(p) }, fieldValues: valuesOf(p, it) });
    }
  }
  return { nodes };
}

/** An issue's parent as "owner/name#n", or null. */
const parentKey = (repo, i) => (typeof i.parent === "number" ? `${repo}#${i.parent}` : typeof i.parent === "string" ? i.parent : i.parent ? `${i.parent.repo}#${i.parent.number}` : null);
function parentRef(repo, i) {
  const k = parentKey(repo, i);
  if (!k) return null;
  const [r, n] = [k.slice(0, k.lastIndexOf("#")), Number(k.slice(k.lastIndexOf("#") + 1))];
  return ref(r, n) ?? { id: ID.issue(r, n), number: n, title: i.parent.title ?? "", state: "OPEN", url: `${WEB}/${r}/issues/${n}`, repository: { nameWithOwner: r } };
}

function issueNode(repo, i) {
  const r = world.repos[repo];
  // Its sub-issues, of any repo of the world.
  const kids = Object.entries(world.repos).flatMap(([name, x]) => x.issues.filter((c) => parentKey(name, c) === `${repo}#${i.number}`).map((c) => ({ repo: name, c })));
  const children = kids.map((x) => x.c);
  const prs = r.pulls.filter((p) => (p.closes ?? []).includes(i.number));
  const type = i.type ? (r.issueTypes ?? []).find((t) => t.name === i.type) : null;
  return lacking({
    __typename: "Issue",
    id: i.nodeId ?? ID.issue(repo, i.number),
    number: i.number,
    title: i.title,
    url: `${WEB}/${repo}/issues/${i.number}`,
    state: i.state ?? "OPEN",
    stateReason: i.stateReason ?? null,
    createdAt: i.createdAt,
    updatedAt: i.updatedAt,
    closedAt: i.closedAt ?? null,
    author: author(i.author),
    labels: labels(repo, i.labels),
    assignees: users(i.assignees),
    milestone: milestone(repo, i.milestone),
    issueType: type ? { id: ID.type(type.name), name: type.name } : null,
    comments: { totalCount: (i.thread ?? []).length },
    parent: parentRef(repo, i),
    subIssuesSummary: { total: children.length, completed: children.filter((x) => x.state === "CLOSED").length },
    issueDependenciesSummary: { blockedBy: (i.blockedBy ?? []).length, blocking: r.issues.filter((x) => (x.blockedBy ?? []).includes(i.number)).length },
    closedByPullRequestsReferences: { nodes: prs.map((p) => ({ number: p.number, state: p.state ?? "OPEN", url: `${WEB}/${repo}/pull/${p.number}`, title: p.title, repository: { nameWithOwner: repo } })) },
    repository: { nameWithOwner: repo },
    // What one item's whole view asks (aliases of ItemDetail and ItemNow).
    body: i.body ?? "",
    thread: { totalCount: (i.thread ?? []).length, nodes: (i.thread ?? []).map(said) },
    subs: { nodes: kids.map((x) => ref(x.repo, x.c.number)) },
    parentIssue: parentRef(repo, i),
    blockers: { nodes: (i.blockedBy ?? []).map((n) => ref(repo, n)).filter(Boolean) },
    blockedBy: { nodes: (i.blockedBy ?? []).map((n) => ref(repo, n)).filter(Boolean) },
    blocks: { nodes: r.issues.filter((x) => (x.blockedBy ?? []).includes(i.number)).map((x) => ref(repo, x.number)) },
    prs: { nodes: prs.map((p) => ref(repo, p.number)) },
    projects: projectItemsOf(repo, i.number),
    projectItems: projectItemsOf(repo, i.number),
  });
}
/** As an older GitHub Enterprise Server: what it has not is not there (the query cannot have asked for it). */
const LACK_FIELDS = { subIssues: ["parent", "subIssuesSummary", "subs", "parentIssue"], issueTypes: ["issueType"], blockedBy: ["issueDependenciesSummary", "blockers", "blockedBy", "blocks"], closedByPrs: ["closedByPullRequestsReferences", "prs"] };
function lacking(node) {
  for (const cap of world.lacks ?? []) for (const f of LACK_FIELDS[cap] ?? []) delete node[f];
  return node;
}

const FAILED = ["FAILURE", "TIMED_OUT", "CANCELLED", "STARTUP_FAILURE", "ACTION_REQUIRED"];
function rollupState(checks) {
  if (!checks?.length) return null;
  const states = checks.map((c) => (c.context ? c.state : c.status !== "COMPLETED" ? "PENDING" : c.conclusion));
  if (states.some((s) => FAILED.includes(s) || s === "ERROR")) return "FAILURE";
  if (states.some((s) => s === "PENDING" || s === "EXPECTED")) return "PENDING";
  return "SUCCESS";
}
function counts(checks) {
  const runs = new Map();
  const ctx = new Map();
  for (const c of checks ?? []) {
    if (c.context) ctx.set(c.state, (ctx.get(c.state) ?? 0) + 1);
    else {
      const s = c.status !== "COMPLETED" ? c.status : c.conclusion;
      runs.set(s, (runs.get(s) ?? 0) + 1);
    }
  }
  const list = (m) => [...m].map(([state, count]) => ({ state, count }));
  return { totalCount: (checks ?? []).length, checkRunCountsByState: list(runs), statusContextCountsByState: list(ctx) };
}
function checkNodes(checks) {
  return (checks ?? []).map((c) =>
    c.context
      ? { __typename: "StatusContext", context: c.context, state: c.state, description: c.description ?? null, targetUrl: c.url ?? null }
      : { __typename: "CheckRun", name: c.name, status: c.status ?? "COMPLETED", conclusion: c.status && c.status !== "COMPLETED" ? null : c.conclusion, detailsUrl: c.url ?? null, databaseId: c.jobId ?? null, title: c.title ?? null, summary: null, startedAt: c.startedAt ?? null, completedAt: c.completedAt ?? null, checkSuite: { app: { slug: c.app ?? "github-actions" }, workflowRun: c.workflow ? { databaseId: 1, workflow: { name: c.workflow } } : null } },
  );
}

function prNode(repo, p) {
  const rollup = rollupState(p.checks);
  const reviews = (p.reviews ?? []).map((r) => ({ author: { login: r.by }, state: r.state, submittedAt: r.at, body: r.body ?? "", url: null }));
  return {
    __typename: "PullRequest",
    id: ID.pr(repo, p.number),
    number: p.number,
    title: p.title,
    url: `${WEB}/${repo}/pull/${p.number}`,
    state: p.state ?? "OPEN",
    isDraft: p.isDraft === true,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    closedAt: p.closedAt ?? null,
    mergedAt: p.mergedAt ?? null,
    author: author(p.author),
    labels: labels(repo, p.labels),
    assignees: users(p.assignees),
    milestone: milestone(repo, p.milestone),
    comments: { totalCount: (p.thread ?? []).length },
    baseRefName: p.base ?? "main",
    headRefName: p.head ?? `branch-${p.number}`,
    additions: (p.files ?? []).reduce((n, f) => n + f.additions, 0),
    deletions: (p.files ?? []).reduce((n, f) => n + f.deletions, 0),
    changedFiles: (p.files ?? []).length,
    mergeable: p.mergeable ?? "MERGEABLE",
    mergeStateStatus: p.mergeStateStatus ?? (p.mergeable === "CONFLICTING" ? "DIRTY" : rollup === "FAILURE" ? "UNSTABLE" : "CLEAN"),
    reviewDecision: p.reviewDecision ?? null,
    // As GitHub does: a bot asked (`name[bot]` in the world) is a Bot named without the [bot]; `team:slug`, a Team.
    reviewRequests: { nodes: (p.reviewRequests ?? []).map((who) => ({ requestedReviewer: who.startsWith("team:") ? { __typename: "Team", slug: who.slice(5) } : author(who) })) },
    latestReviews: { nodes: reviews },
    reviewsAll: { nodes: reviews },
    closingIssuesReferences: { nodes: (p.closes ?? []).map((n) => ref(repo, n)).filter(Boolean) },
    issues: { nodes: (p.closes ?? []).map((n) => ref(repo, n)).filter(Boolean) },
    commits: { nodes: [{ commit: { statusCheckRollup: rollup ? { state: rollup, contexts: counts(p.checks) } : null } }] },
    head: { nodes: [{ commit: { oid: p.headOid ?? "0".repeat(40), statusCheckRollup: rollup ? { state: rollup, contexts: { nodes: checkNodes(p.checks) } } : null } }] },
    repository: { nameWithOwner: repo },
    body: p.body ?? "",
    thread: { totalCount: (p.thread ?? []).length, nodes: (p.thread ?? []).map(said) },
    threads: { nodes: (p.threads ?? []).map((t, i) => ({ id: `PRRT_${p.number}_${i}`, isResolved: t.resolved === true, isOutdated: t.outdated === true, path: t.path, line: t.line ?? null, comments: { nodes: t.comments.map(said) } })) },
    changed: { nodes: (p.files ?? []).map((f) => ({ path: f.path, additions: f.additions, deletions: f.deletions, changeType: f.change ?? "MODIFIED" })) },
    projects: projectItemsOf(repo, p.number),
    projectItems: projectItemsOf(repo, p.number),
  };
}

// ---- Projects ----

const projectUrl = (p) => `${WEB}/${p.ownerType === "org" ? "orgs" : "users"}/${p.owner}/projects/${p.number}`;
function valuesOf(p, it) {
  const nodes = [];
  // As GitHub does: the item's title is a value too, of the field Title (TITLE).
  const title = it.draft ? it.draft.title : world.repos[it.content?.repo]?.[["issues", "pulls"].find((k) => world.repos[it.content.repo][k].some((x) => x.number === it.content.number))]?.find((x) => x.number === it.content.number)?.title;
  const values = { ...(p.fields.some((f) => f.dataType === "TITLE") && title ? { [p.fields.find((f) => f.dataType === "TITLE").name]: title } : {}), ...(it.values ?? {}) };
  for (const [name, v] of Object.entries(values)) {
    const f = p.fields.find((x) => x.name === name);
    if (!f || v === null || v === undefined) continue;
    const field = { id: f.id, name: f.name, dataType: f.dataType };
    if (f.dataType === "SINGLE_SELECT") nodes.push({ __typename: "ProjectV2ItemFieldSingleSelectValue", name: v, optionId: f.options.find((o) => o.name === v)?.id, field });
    else if (f.dataType === "ITERATION") nodes.push({ __typename: "ProjectV2ItemFieldIterationValue", title: v, iterationId: f.iterations.find((x) => x.title === v)?.id, field });
    else if (f.dataType === "NUMBER") nodes.push({ __typename: "ProjectV2ItemFieldNumberValue", number: v, field });
    else if (f.dataType === "DATE") nodes.push({ __typename: "ProjectV2ItemFieldDateValue", date: v, field });
    else nodes.push({ __typename: "ProjectV2ItemFieldTextValue", text: v, field });
  }
  return { nodes };
}
function fieldNode(f) {
  const n = { __typename: f.dataType === "SINGLE_SELECT" ? "ProjectV2SingleSelectField" : f.dataType === "ITERATION" ? "ProjectV2IterationField" : "ProjectV2Field", id: f.id, name: f.name, dataType: f.dataType };
  if (f.options) n.options = f.options;
  if (f.iterations) {
    const it = (done) => f.iterations.filter((x) => (x.done === true) === done).map(({ done: _, ...x }) => x);
    n.configuration = { iterations: it(false), completedIterations: it(true) };
  }
  return n;
}
function draftContent(d) {
  return { __typename: "DraftIssue", id: d.id, title: d.title, body: d.body ?? "", createdAt: d.createdAt, updatedAt: d.updatedAt, creator: { login: d.creator }, assignees: users(d.assignees) };
}
function itemNode(p, it) {
  let content = null;
  if (it.draft) content = draftContent(it.draft);
  else if (it.content) {
    const r = world.repos[it.content.repo];
    const i = r?.issues.find((x) => x.number === it.content.number);
    const pr = r?.pulls.find((x) => x.number === it.content.number);
    content = i ? issueNode(it.content.repo, i) : pr ? prNode(it.content.repo, pr) : null;
  }
  return { id: it.id, isArchived: it.archived === true, type: it.draft ? "DRAFT_ISSUE" : "ISSUE", updatedAt: it.updatedAt ?? nowIso(), fieldValues: valuesOf(p, it), content, project: { id: p.id, title: p.title, number: p.number, url: projectUrl(p) } };
}
function projectByItem(id) {
  for (const p of Object.values(world.projects ?? {})) {
    const it = p.items.find((x) => x.id === id);
    if (it) return { p, it };
  }
  return null;
}
const projectById = (id) => Object.values(world.projects ?? {}).find((p) => p.id === id);
const lacks = (cap) => (world.lacks ?? []).includes(cap);

/**
 * A Project's status update as GitHub answers it. In the world:
 * `project.statusUpdates` [{id, status: "ON_TRACK"…|null, body, start,
 * target, by, at, updatedAt}], newest first.
 */
const updateNode = (u) => ({ id: u.id, status: u.status ?? null, body: u.body ?? "", startDate: u.start ?? null, targetDate: u.target ?? null, createdAt: u.at, updatedAt: u.updatedAt ?? u.at, creator: { login: u.by } });
function updateById(id) {
  for (const p of Object.values(world.projects ?? {})) {
    const u = (p.statusUpdates ?? []).find((x) => x.id === id);
    if (u) return { p, u };
  }
  return null;
}
/**
 * A saved view as GitHub answers it. In the world: `project.views` [{number,
 * name, layout: "BOARD_LAYOUT"…, filter (null: none), sort: [{field, desc}],
 * group: [field], columns: field}] (fields by name). On a GitHub without the
 * view's sort and grouping, those are not there.
 */
function viewNode(p, x) {
  const common = (name) => {
    const f = p.fields.find((y) => y.name === name) ?? { name, dataType: name.toUpperCase() };
    return { name: f.name, dataType: f.dataType };
  };
  const n = { id: x.id ?? `PVTV_${p.number}_${x.number}`, number: x.number, name: x.name, layout: x.layout ?? "TABLE_LAYOUT", filter: x.filter ?? null };
  if (!lacks("viewFields")) {
    n.sortByFields = { nodes: (x.sort ?? []).map((s) => ({ direction: s.desc ? "DESC" : "ASC", field: common(s.field) })) };
    n.groupByFields = { nodes: (x.group ?? []).map(common) };
    n.verticalGroupByFields = { nodes: x.columns ? [common(x.columns)] : [] };
  }
  return n;
}
/**
 * The items a view's filter picks, as GitHub would (measured): `project.viewResults`
 * {filter: [item id]} when the world says so; else a few of GitHub's
 * qualifiers (is:issue — drafts too —, is:pr, is:draft, status:…, -status:…,
 * no:status, label:…, no:assignee). Never an error: a qualifier GitHub does
 * not know (`stauts:Todo`) picks nothing; an `is:`, `has:` or `no:` it does
 * not know is let pass, as is a free word here. Archived items never.
 */
function pickedBy(p, q) {
  const live = p.items.filter((it) => !it.archived);
  if (p.viewResults && Object.hasOwn(p.viewResults, q)) return live.filter((it) => p.viewResults[q].includes(it.id));
  const statusOf = (it) => (it.values ?? {}).Status ?? null;
  const contentOf = (it) => (it.content ? world.repos[it.content.repo]?.issues.find((x) => x.number === it.content.number) ?? world.repos[it.content.repo]?.pulls.find((x) => x.number === it.content.number) : null);
  const isPr = (it) => Boolean(it.content && world.repos[it.content.repo]?.pulls.some((x) => x.number === it.content.number));
  const unquote = (s) => s.replace(/^"|"$/g, "").toLowerCase();
  let out = live;
  for (const w of String(q).match(/-?[\w-]+:(?:"[^"]*"|\S+)|\S+/g) ?? []) {
    const [k, ...rest] = w.split(":");
    const val = unquote(rest.join(":"));
    if (w === "is:issue") out = out.filter((it) => !isPr(it));
    else if (w === "is:pr") out = out.filter(isPr);
    else if (w === "is:draft") out = out.filter((it) => Boolean(it.draft));
    else if (k === "status") out = out.filter((it) => (statusOf(it) ?? "").toLowerCase() === val);
    else if (k === "-status") out = out.filter((it) => (statusOf(it) ?? "").toLowerCase() !== val);
    else if (w === "no:status") out = out.filter((it) => !statusOf(it));
    else if (k === "label") out = out.filter((it) => (contentOf(it)?.labels ?? []).some((l) => l.toLowerCase() === val));
    else if (w === "no:assignee") out = out.filter((it) => !(contentOf(it)?.assignees ?? it.draft?.assignees ?? []).length);
    else if (rest.length && !["is", "has", "no", "-is", "-has", "-no"].includes(k)) out = [];
  }
  return out;
}

// ---- answers ----

const scopeError = () =>
  out(
    { errors: [{ type: "INSUFFICIENT_SCOPES", message: "Your token has not been granted the required scopes to execute this query. The 'id' field requires one of the following scopes: ['read:project'], but your token has only been granted the: ['gist', 'read:org', 'repo', 'workflow'] scopes. Please modify your token's scopes at: https://github.com/settings/tokens." }] },
    { code: 1, err: "gh: Your token has not been granted the required scopes to execute this query." },
  );
const needScope = () => !(world.scopes ?? []).includes("project") && scopeError();
/** As GitHub does: without the project scope, a query that names a Project's object is turned down whole (errors only, no data). */
const PROJECT_OBJECT = /projectItems|projectsV2|projectV2|ProjectV2/;
function rate() {
  const r = world.rate ?? { remaining: 4900, limit: 5000, resetAt: new Date(Date.now() + 3600e3).toISOString() };
  r.remaining = Math.max(0, r.remaining - 1);
  world.rate = r;
  return { cost: 1, remaining: r.remaining, limit: r.limit, resetAt: r.resetAt };
}
/** A connection's page: `world.pageSize` nodes from the cursor (an offset) on. */
function page(list, after, node) {
  const size = world.pageSize ?? Infinity;
  const from = after ? Number(after) : 0;
  const to = Math.min(list.length, from + size);
  return { pageInfo: { hasNextPage: to < list.length, endCursor: to < list.length ? String(to) : null }, nodes: list.slice(from, to).map(node) };
}
const notFound = (message, data = {}) => out({ data, errors: [{ type: "NOT_FOUND", path: ["repository"], message }] }, { code: 1, err: `gh: ${message}` });

function query(op, v, text) {
  if (op === "RepoItems") {
    const repo = `${v.owner}/${v.name}`;
    const r = world.repos[repo];
    if (!r) return notFound(`Could not resolve to a Repository with the name '${repo}'.`, { rateLimit: rate(), viewer: { login: world.viewer }, repository: null });
    const repository = { nameWithOwner: repo, url: `${WEB}/${repo}`, isArchived: r.archived === true, isPrivate: r.private === true, viewerPermission: r.archived ? "READ" : "ADMIN" };
    if (v.withMeta) {
      repository.defaultBranchRef = { name: r.defaultBranch ?? "main", target: { statusCheckRollup: r.mainChecks ? { state: r.mainChecks } : null } };
      repository.latestRelease = r.release ?? null;
      repository.milestones = { nodes: (r.milestones ?? []).filter((m) => (m.state ?? "OPEN") === "OPEN").map((m) => { const all = [...r.issues, ...r.pulls].filter((i) => i.milestone === m.title); const closed = all.filter((i) => i.state && i.state !== "OPEN").length; return { number: m.number, title: m.title, dueOn: m.dueOn ?? null, url: `${WEB}/${repo}/milestone/${m.number}`, progressPercentage: all.length ? (closed / all.length) * 100 : 0, open: { totalCount: all.length - closed }, closed: { totalCount: closed } }; }) };
      repository.labels = { nodes: (r.labels ?? []).map((l) => ({ name: l.name, color: l.color })) };
    }
    const newest = (a, b) => (a.updatedAt < b.updatedAt ? 1 : -1);
    if (v.withMerged) repository.merged = page(r.pulls.filter((p) => p.state === "MERGED").sort(newest), v.mergedAfter, (p) => prNode(repo, p));
    if (v.withClosed) repository.closed = page(r.issues.filter((i) => i.state === "CLOSED" && (!v.closedSince || i.updatedAt >= v.closedSince)).sort(newest), v.closedAfter, (i) => issueNode(repo, i));
    if (v.withIssues) {
      const states = v.states ?? null;
      const list = r.issues.filter((i) => (!states || states.includes(i.state ?? "OPEN")) && (!v.since || i.updatedAt >= v.since)).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
      repository.issues = { pageInfo: { hasNextPage: false, endCursor: null }, nodes: list.map((i) => issueNode(repo, i)) };
    }
    if (v.withPrs) repository.pullRequests = { pageInfo: { hasNextPage: false, endCursor: null }, nodes: r.pulls.filter((p) => (p.state ?? "OPEN") === "OPEN").map((p) => prNode(repo, p)) };
    return out({ data: { rateLimit: rate(), viewer: { login: world.viewer }, repository } });
  }
  if (op === "ProjectItems") {
    needScope();
    const kind = /organization\(login/.test(text) ? "org" : "user";
    const p = world.projects?.[`${kind}:${v.login}:${v.number}`];
    if (!p) return notFound(`Could not resolve to a ProjectV2 with the number ${v.number}.`, { rateLimit: rate(), viewer: { login: world.viewer }, owner: { projectV2: null } });
    // As GitHub does: items lists only those not archived; the query asks for the archived ones apart.
    const proj = { id: p.id, number: p.number, title: p.title, url: projectUrl(p), closed: p.closed === true, public: p.public === true, items: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: p.items.filter((it) => !it.archived).map((it) => itemNode(p, it)) } };
    if (v.withMeta) {
      // As the query asks: an archived item's state every time; who has it and its values only withArchived.
      proj.archived = {
        nodes: p.items.filter((it) => it.archived).map((it) => {
          const values = v.withArchived ? { fieldValues: valuesOf(p, it) } : {};
          if (it.draft) return { id: it.id, type: "DRAFT_ISSUE", ...values, content: { __typename: "DraftIssue", id: it.draft.id, title: it.draft.title } };
          const n = itemNode(p, it).content;
          const brief = { __typename: n.__typename, number: n.number, title: n.title, state: n.state, closedAt: n.closedAt, updatedAt: n.updatedAt, repository: n.repository, ...(n.__typename === "PullRequest" ? { mergedAt: n.mergedAt } : { stateReason: n.stateReason }) };
          return { id: it.id, type: n.__typename === "PullRequest" ? "PULL_REQUEST" : "ISSUE", ...values, content: v.withArchived ? n : brief };
        }),
      };
      proj.repositories = { nodes: (p.repos ?? []).map((nameWithOwner) => ({ nameWithOwner })) };
      proj.fields = { nodes: p.fields.map(fieldNode) };
      // Its status updates, newest first (GitHub's default order), as many as asked; its saved views.
      if (!lacks("statusUpdates")) {
        const n = Number(/statusUpdates\(first: (\d+)/.exec(text)?.[1] ?? 1);
        proj.statusUpdates = { totalCount: (p.statusUpdates ?? []).length, nodes: (p.statusUpdates ?? []).slice(0, n).map(updateNode) };
      }
      proj.views = { nodes: (p.views ?? []).map((x) => viewNode(p, x)) };
    }
    // An older GitHub Enterprise Server has no archivedStates: its items list holds the archived ones too.
    if (lacks("archivedStates")) {
      delete proj.archived;
      proj.items.nodes = p.items.map((it) => itemNode(p, it));
    }
    return out({ data: { rateLimit: rate(), viewer: { login: world.viewer }, owner: { projectV2: proj } } });
  }
  if (op === "ItemNow" || op === "ItemDetail") {
    const repo = `${v.owner}/${v.name}`;
    const r = world.repos[repo];
    if (!r) return notFound(`Could not resolve to a Repository with the name '${repo}'.`, { repository: null });
    const i = r.issues.find((x) => x.number === v.number);
    const p = r.pulls.find((x) => x.number === v.number);
    if (!i && !p) return notFound(`Could not resolve to an issue or pull request with the number of ${v.number}.`, { repository: { item: null } });
    const node = i ? issueNode(repo, i) : prNode(repo, p);
    return out({ data: { ...(op === "ItemDetail" ? { rateLimit: rate() } : {}), repository: { isArchived: r.archived === true, item: node } } });
  }
  if (op === "ItemText") {
    const repo = `${v.owner}/${v.name}`;
    const r = world.repos[repo];
    if (!r) return notFound(`Could not resolve to a Repository with the name '${repo}'.`, { repository: null });
    const i = r.issues.find((x) => x.number === v.number);
    const p = r.pulls.find((x) => x.number === v.number);
    if (!i && !p) return notFound(`Could not resolve to an issue or pull request with the number of ${v.number}.`, { repository: { isArchived: r.archived === true, item: null } });
    return out({ data: { repository: { isArchived: r.archived === true, item: i ? issueNode(repo, i) : prNode(repo, p) } } });
  }
  if (op === "DraftText") {
    needScope();
    const got = projectByItem(v.id);
    if (!got) return out({ data: { node: null }, errors: [{ type: "NOT_FOUND", message: `Could not resolve to a node with the global id of '${v.id}'` }] }, { code: 1, err: "gh: not found" });
    const n = itemNode(got.p, got.it);
    const content = got.it.draft ? { __typename: "DraftIssue", id: got.it.draft.id, title: got.it.draft.title, body: got.it.draft.body ?? "" } : n.content ? { __typename: n.content.__typename, id: n.content.id, number: n.content.number, url: n.content.url, repository: n.content.repository } : null;
    return out({ data: { node: { id: n.id, type: n.type, content } } });
  }
  if (op === "DraftWhole") {
    needScope();
    const got = projectByItem(v.id);
    if (!got) return out({ data: { node: null }, errors: [{ type: "NOT_FOUND", message: `Could not resolve to a node with the global id of '${v.id}'` }] }, { code: 1, err: "gh: not found" });
    const n = itemNode(got.p, got.it);
    return out({ data: { node: { id: n.id, content: n.content, fieldValues: n.fieldValues } } });
  }
  if (op === "LookIssues") {
    // As GitHub does: the newest first, the ones this login opened (found at once, unlike search).
    const repo = `${v.owner}/${v.name}`;
    const r = world.repos[repo];
    if (!r) return notFound(`Could not resolve to a Repository with the name '${repo}'.`, { repository: null });
    // A page of `first: N` after the cursor (an offset here).
    const all = r.issues.filter((i) => i.author === v.login).sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : b.number - a.number));
    const size = Number(/issues\(first: (\d+)/.exec(text)?.[1] ?? 10);
    const from = v.cursor ? Number(v.cursor) : 0;
    const mine = all.slice(from, from + size);
    return out({ data: { repository: { issues: { pageInfo: { hasNextPage: from + size < all.length, endCursor: String(from + size) }, nodes: mine.map((i) => ({ id: ID.issue(repo, i.number), number: i.number, url: `${WEB}/${repo}/issues/${i.number}`, title: i.title, body: i.body ?? "", createdAt: i.createdAt, author: { login: i.author } })) } } } });
  }
  if (op === "LookComments" || op === "CommentNow") {
    if (op === "CommentNow") {
      const got = findComment(v.id);
      if (!got) return out({ data: { node: null }, errors: [{ type: "NOT_FOUND", message: `Could not resolve to a node with the global id of '${v.id}'` }] }, { code: 1, err: "gh: not found" });
      return out({ data: { node: { __typename: "IssueComment", id: v.id, body: got.list[got.i].body } } });
    }
    const t = byId(v.id);
    if (!t) return out({ data: { node: null }, errors: [{ type: "NOT_FOUND", message: `Could not resolve to a node with the global id of '${v.id}'` }] }, { code: 1, err: "gh: not found" });
    // A page of `last: N` before the cursor (an offset here), oldest first in it.
    const all = (t.item.thread ?? []).map((c, k) => ({ id: commentId(t.repo, t.item, c, k), url: null, body: c.body, createdAt: c.at, author: author(c.by) }));
    const size = Number(/comments\(last: (\d+)/.exec(text)?.[1] ?? 20);
    const end = v.cursor ? Number(v.cursor) : all.length;
    const start = Math.max(0, end - size);
    return out({ data: { node: { __typename: t.kind === "pr" ? "PullRequest" : "Issue", comments: { pageInfo: { hasPreviousPage: start > 0, startCursor: String(start) }, nodes: all.slice(start, end) } } } });
  }
  if (op === "LookUpdates") {
    needScope();
    const p = projectById(v.id);
    if (!p) return out({ data: { node: null }, errors: [{ type: "NOT_FOUND", message: `Could not resolve to a node with the global id of '${v.id}'` }] }, { code: 1, err: "gh: not found" });
    // Newest first, a page of `first: N` from the cursor (an offset here).
    const size = Number(/statusUpdates\(first: (\d+)/.exec(text)?.[1] ?? 20);
    const all = p.statusUpdates ?? [];
    const from = v.cursor ? Number(v.cursor) : 0;
    const to = Math.min(all.length, from + size);
    return out({ data: { node: { statusUpdates: { pageInfo: { hasNextPage: to < all.length, endCursor: to < all.length ? String(to) : null }, nodes: all.slice(from, to).map(updateNode) } } } });
  }
  if (op === "UpdateNow") {
    needScope();
    const got = updateById(v.id);
    if (!got) return out({ data: { node: null }, errors: [{ type: "NOT_FOUND", message: `Could not resolve to a node with the global id of '${v.id}'` }] }, { code: 1, err: "gh: not found" });
    const n = updateNode(got.u);
    return out({ data: { node: { __typename: "ProjectV2StatusUpdate", id: n.id, body: n.body, status: n.status, startDate: n.startDate, targetDate: n.targetDate } } });
  }
  if (op === "ViewItems") {
    needScope();
    const p = projectById(v.id);
    if (!p) return out({ data: { node: null }, errors: [{ type: "NOT_FOUND", message: `Could not resolve to a node with the global id of '${v.id}'` }] }, { code: 1, err: "gh: not found" });
    // The items a filter picks, ids only, a page of 100 (`world.pageSize` when smaller) from the cursor: never an error.
    (world.viewQueries ??= []).push(v.q);
    const picked = pickedBy(p, v.q);
    const size = Math.min(100, world.pageSize ?? 100);
    const from = v.endCursor ? Number(v.endCursor) : 0;
    const to = Math.min(picked.length, from + size);
    return out({ data: { rateLimit: rate(), node: { items: { totalCount: picked.length, pageInfo: { hasNextPage: to < picked.length, endCursor: to < picked.length ? String(to) : null }, nodes: picked.slice(from, to).map((it) => ({ id: it.id })) } } } });
  }
  if (op === "LookDrafts") {
    needScope();
    const p = projectById(v.id);
    if (!p) return out({ data: { node: null }, errors: [{ type: "NOT_FOUND", message: `Could not resolve to a node with the global id of '${v.id}'` }] }, { code: 1, err: "gh: not found" });
    // A page of `last: N` before the cursor (an offset here), in the Project's order.
    const size = Number(/items\(last: (\d+)/.exec(text)?.[1] ?? 30);
    const end = v.cursor ? Number(v.cursor) : p.items.length;
    const start = Math.max(0, end - size);
    const nodes = p.items.slice(start, end).map((it) => ({ id: it.id, type: it.draft ? "DRAFT_ISSUE" : "ISSUE", createdAt: it.createdAt ?? it.draft?.createdAt ?? null, content: it.draft ? { __typename: "DraftIssue", id: it.draft.id, title: it.draft.title, body: it.draft.body ?? "", createdAt: it.draft.createdAt ?? null, creator: it.draft.creator ? { login: it.draft.creator } : null } : { __typename: "Issue" } }));
    return out({ data: { node: { items: { pageInfo: { hasPreviousPage: start > 0, startCursor: String(start) }, nodes } } } });
  }
  if (op === "DraftNow" || op === "DraftDetail") {
    needScope();
    const got = projectByItem(v.id);
    if (!got) return out({ data: { node: null }, errors: [{ type: "NOT_FOUND", message: `Could not resolve to a node with the global id of '${v.id}'` }] }, { code: 1, err: "gh: not found" });
    return out({ data: { node: itemNode(got.p, got.it) } });
  }
  if (op === "RepoIds") {
    const repo = `${v.owner}/${v.name}`;
    const r = world.repos[repo];
    if (!r) return notFound(`Could not resolve to a Repository with the name '${repo}'.`, { repository: null });
    return out({ data: { repository: { id: ID.repo(repo), isArchived: r.archived === true, labels: { nodes: (r.labels ?? []).map((l) => ({ id: ID.label(repo, l.name), name: l.name })) }, milestones: { nodes: (r.milestones ?? []).map((m) => ({ id: ID.milestone(repo, m.number), title: m.title, number: m.number, state: m.state ?? "OPEN" })) }, issueTypes: { nodes: (r.issueTypes ?? []).map((t) => ({ id: ID.type(t.name), name: t.name, isEnabled: true })) } } } });
  }
  // What cannot be taken back: a pull request with its repo's ways to merge, an issue with what deleting or moving it touches.
  if (op === "PrNow" || op === "ReviewsNow") {
    const repo = `${v.owner}/${v.name}`;
    const r = world.repos[repo];
    if (!r) return notFound(`Could not resolve to a Repository with the name '${repo}'.`, { repository: null });
    const p = r.pulls.find((x) => x.number === v.number);
    if (!p) return notFound(`Could not resolve to a PullRequest with the number of ${v.number}.`, { repository: { pullRequest: null } });
    if (op === "ReviewsNow") return out({ data: { repository: { pullRequest: { id: ID.pr(repo, p.number), reviews: { nodes: (p.reviews ?? []).map((x, k) => ({ id: x.id ?? `PRR_${p.number}_${k}`, url: null, body: x.body ?? "", state: x.state, submittedAt: x.at, author: { login: x.by } })) } } } } });
    const m = r.mergeMethods ?? {};
    const perm = r.permission ?? (r.archived ? "READ" : "ADMIN");
    const rollup = rollupState(p.checks);
    const pr = {
      id: ID.pr(repo, p.number),
      number: p.number,
      title: p.title,
      state: p.state ?? "OPEN",
      isDraft: p.isDraft === true,
      mergeable: p.state && p.state !== "OPEN" ? "UNKNOWN" : p.mergeable ?? "MERGEABLE",
      reviewDecision: p.reviewDecision ?? null,
      viewerDidAuthor: p.author === world.viewer,
      isCrossRepository: p.crossRepo === true,
      baseRefName: p.base ?? "main",
      headRefName: p.head ?? `branch-${p.number}`,
      headRefOid: p.headOid ?? "0".repeat(40),
      headRef: p.branchGone || p.crossRepo ? null : { id: `REF_${repo}:${p.head ?? `branch-${p.number}`}`, target: { oid: p.tipOid ?? p.headOid ?? "0".repeat(40) } },
      // As GitHub: not when commits came on the branch after the pull request was closed (`tipOid` other than its head),
      // and not while another open pull request is from the branch or into it.
      viewerCanDeleteHeadRef:
        !p.branchGone &&
        !p.crossRepo &&
        p.viewerCanDeleteHeadRef !== false &&
        (p.tipOid ?? p.headOid) === p.headOid &&
        !r.pulls.some((x) => x !== p && (x.state ?? "OPEN") === "OPEN" && [x.head ?? `branch-${x.number}`, x.base ?? "main"].includes(p.head ?? `branch-${p.number}`)) &&
        ["WRITE", "MAINTAIN", "ADMIN"].includes(perm),
      commits: { nodes: [{ commit: { oid: p.headOid ?? "0".repeat(40), statusCheckRollup: rollup ? { state: rollup } : null } }] },
    };
    return out({ data: { repository: { id: ID.repo(repo), nameWithOwner: repo, isArchived: r.archived === true, viewerPermission: perm, mergeCommitAllowed: m.merge !== false, squashMergeAllowed: m.squash !== false, rebaseMergeAllowed: m.rebase !== false, deleteBranchOnMerge: r.deleteBranchOnMerge === true, viewerDefaultMergeMethod: r.defaultMergeMethod ?? "MERGE", pullRequest: pr } } });
  }
  if (op === "BranchPrs") {
    const repo = `${v.owner}/${v.name}`;
    const r = world.repos[repo];
    if (!r) return notFound(`Could not resolve to a Repository with the name '${repo}'.`, { repository: null });
    const open = r.pulls.filter((x) => (x.state ?? "OPEN") === "OPEN");
    return out({ data: { repository: { asHead: { nodes: open.filter((x) => (x.head ?? `branch-${x.number}`) === v.branch).map((x) => ({ number: x.number, isCrossRepository: x.crossRepo === true })) }, asBase: { nodes: open.filter((x) => (x.base ?? "main") === v.branch).map((x) => ({ number: x.number })) } } } });
  }
  if (op === "IssueNow") {
    const repo = `${v.owner}/${v.name}`;
    const r = world.repos[repo];
    if (!r) return notFound(`Could not resolve to a Repository with the name '${repo}'.`, { repository: null });
    const i = r.issues.find((x) => x.number === v.number);
    if (!i) return notFound(`Could not resolve to an Issue with the number of ${v.number}.`, { repository: { issue: null } });
    const n = issueNode(repo, i);
    return out({ data: { repository: { id: ID.repo(repo), nameWithOwner: repo, isArchived: r.archived === true, viewerPermission: r.permission ?? (r.archived ? "READ" : "ADMIN"), issue: { id: n.id, number: i.number, title: i.title, state: i.state ?? "OPEN", viewerCanDelete: i.canDelete !== false, comments: { totalCount: (i.thread ?? []).length }, subIssues: { totalCount: n.subs.nodes.length }, labels: { nodes: (i.labels ?? []).map((name) => ({ name })) }, repository: { nameWithOwner: repo } } } } });
  }
  if (op === "IssueWhere") {
    const t = byId(v.id);
    if (!t || t.kind !== "issue") return out({ data: { node: null }, errors: [{ type: "NOT_FOUND", path: ["node"], message: `Could not resolve to a node with the global id of '${v.id}'` }] }, { code: 1, err: "gh: Could not resolve to a node\n" });
    return out({ data: { node: { id: v.id, number: t.item.number, url: `${WEB}/${t.repo}/issues/${t.item.number}`, repository: { nameWithOwner: t.repo } } } });
  }
  if (op === "RepoTo") {
    const repo = `${v.owner}/${v.name}`;
    const r = world.repos[repo];
    if (!r) return notFound(`Could not resolve to a Repository with the name '${repo}'.`, { repository: null });
    return out({ data: { repository: { id: ID.repo(repo), nameWithOwner: repo, isArchived: r.archived === true, viewerPermission: r.permission ?? (r.archived ? "READ" : "ADMIN"), owner: { login: v.owner }, labels: { nodes: (r.labels ?? []).map((l) => ({ name: l.name })) } } } });
  }
  if (op === "Assignable") {
    const repo = `${v.owner}/${v.name}`;
    if (!world.repos[repo]) return notFound(`Could not resolve to a Repository with the name '${repo}'.`, { repository: null });
    const q = String(v.q ?? "").toLowerCase();
    return out({ data: { repository: { assignableUsers: { nodes: [world.viewer, ...(world.users ?? [])].filter((x, k, a) => a.indexOf(x) === k && x.toLowerCase().includes(q)).map((login) => ({ login, name: null })) } } } });
  }
  if (op === "UserId") {
    if (!(world.users ?? []).includes(v.login) && v.login !== world.viewer) return out({ data: { user: null }, errors: [{ type: "NOT_FOUND", message: `Could not resolve to a User with the login of '${v.login}'.` }] }, { code: 1 });
    return out({ data: { user: { id: ID.user(v.login), login: v.login } } });
  }
  return out({ errors: [{ message: `the fake gh does not know the query ${op}` }] }, { code: 1, err: `gh: unknown query ${op}` });
}

// ---- changes ----

/** A mutation GitHub turned down: its part of the answer is null, with this error. */
class No {
  constructor(message, type = "UNPROCESSABLE") {
    this.error = { type, message };
  }
}
const touch = (x) => (x.updatedAt = nowIso());
const nextNumber = (r) => Math.max(0, ...r.issues.map((x) => x.number), ...r.pulls.map((x) => x.number)) + 1;
const repoById = (id) => (String(id).startsWith("R_") ? String(id).slice(2) : null);
/** A comment's id, kept on it (those of the world's file get one when first asked). */
function commentId(repo, item, c, i) {
  c.id ??= `IC_${repo}#${item.number}_${i}`;
  return c.id;
}
function findComment(id) {
  for (const [repo, r] of Object.entries(world.repos)) {
    for (const item of [...r.issues, ...r.pulls]) {
      const list = item.thread ?? [];
      const i = list.findIndex((c, k) => commentId(repo, item, c, k) === id);
      if (i >= 0) return { repo, item, list, i };
    }
  }
  return null;
}
/** A Project's workflows that act seconds later on GitHub: kept, and done when their time came (the next call after it). */
function later(effect) {
  (world.pending ??= []).push({ at: Date.now() + (world.workflowDelayMs ?? 0), ...effect });
}
function settlePending() {
  const due = (world.pending ?? []).filter((e) => e.at <= Date.now());
  if (!due.length) return;
  world.pending = world.pending.filter((e) => e.at > Date.now());
  for (const e of due) {
    const p = world.projects?.[e.project];
    if (!p || e.do !== "add") continue;
    if (p.items.some((it) => it.content?.repo === e.repo && it.content?.number === e.number)) continue;
    p.items.push({ id: `PVTI_auto${p.items.length + 1}`, archived: false, content: { repo: e.repo, number: e.number }, values: p.workflows?.itemAdded ? { Status: "Todo" } : {}, updatedAt: nowIso() });
  }
}
const projectKeyOf = (p) => Object.keys(world.projects ?? {}).find((k) => world.projects[k] === p);

function mutation(field, input) {
  const target = (id) => {
    const t = byId(id);
    if (!t) throw new No(`Could not resolve to a node with the global id of '${id}'`, "NOT_FOUND");
    return t;
  };
  const projectItem = () => {
    needScope();
    const p = projectById(input.projectId);
    const it = p?.items.find((x) => x.id === input.itemId);
    if (!it) throw new No(`Could not resolve to a ProjectV2Item with the id '${input.itemId}'`, "NOT_FOUND");
    return { p, it };
  };
  const labelName = (id) => String(id).split(":").slice(1).join(":");
  const done = (extra = {}) => ({ clientMutationId: null, ...extra });
  switch (field) {
    case "addLabelsToLabelable":
    case "removeLabelsFromLabelable": {
      const t = target(input.labelableId);
      const names = input.labelIds.map(labelName);
      t.item.labels = field.startsWith("add") ? [...new Set([...(t.item.labels ?? []), ...names])] : (t.item.labels ?? []).filter((x) => !names.includes(x));
      touch(t.item);
      return done();
    }
    case "addAssigneesToAssignable":
    case "removeAssigneesFromAssignable": {
      const t = target(input.assignableId);
      const logins = input.assigneeIds.map(loginOf);
      t.item.assignees = field.startsWith("add") ? [...new Set([...(t.item.assignees ?? []), ...logins])] : (t.item.assignees ?? []).filter((x) => !logins.includes(x));
      touch(t.item);
      return done();
    }
    case "updateIssue":
    case "updatePullRequest": {
      const t = target(input.id ?? input.pullRequestId);
      const extra = Object.keys(input).filter((k) => !["id", "pullRequestId", "milestoneId", "title", "body"].includes(k));
      if (extra.length) throw new No(`the fake gh takes only milestoneId, title and body here, not ${extra.join(", ")}`);
      if (world.repos[t.repo].archived) throw new No("Repository was archived so is read-only.");
      if ("milestoneId" in input) {
        const m = input.milestoneId ? world.repos[t.repo].milestones.find((x) => ID.milestone(t.repo, x.number) === input.milestoneId) : null;
        t.item.milestone = m?.title ?? null;
      }
      // As GitHub does: an edit of the title or body is kept in its history; sending what it is already changes nothing.
      for (const k of ["title", "body"]) {
        if (!(k in input) || (t.item[k] ?? "") === input[k]) continue;
        (t.item.edits ??= []).push({ field: k, from: t.item[k] ?? "", to: input[k], at: nowIso() });
        t.item[k] = input[k];
      }
      touch(t.item);
      const key = field === "updateIssue" ? "issue" : "pullRequest";
      return done({ [key]: { id: input.id ?? input.pullRequestId, title: t.item.title, body: t.item.body ?? "" } });
    }
    case "updateIssueIssueType": {
      const t = target(input.issueId);
      t.item.type = input.issueTypeId ? input.issueTypeId.slice(3) : null;
      touch(t.item);
      return done();
    }
    case "addSubIssue": {
      const parent = target(input.issueId);
      const child = target(input.subIssueId);
      if (child.item.parent && !input.replaceParent) throw new No("Sub issue may only have one parent");
      child.item.parent = parent.repo === child.repo ? parent.item.number : `${parent.repo}#${parent.item.number}`;
      touch(child.item);
      return done();
    }
    case "removeSubIssue": {
      const child = target(input.subIssueId);
      child.item.parent = null;
      touch(child.item);
      return done();
    }
    case "addBlockedBy":
    case "removeBlockedBy": {
      const t = target(input.issueId);
      const b = target(input.blockingIssueId);
      t.item.blockedBy = field.startsWith("add") ? [...new Set([...(t.item.blockedBy ?? []), b.item.number])] : (t.item.blockedBy ?? []).filter((n) => n !== b.item.number);
      touch(t.item);
      return done();
    }
    case "closeIssue": {
      const t = target(input.issueId);
      Object.assign(t.item, { state: "CLOSED", stateReason: input.stateReason ?? "COMPLETED", closedAt: nowIso(), duplicateOf: input.duplicateIssueId ? byId(input.duplicateIssueId).item.number : null });
      touch(t.item);
      // A Project's "Item closed" workflow: its card goes to Done (GitHub: a few seconds later).
      for (const p of Object.values(world.projects ?? {})) {
        if (!p.workflows?.itemClosed) continue;
        for (const it of p.items) if (it.content?.repo === t.repo && it.content?.number === t.item.number) it.values = { ...(it.values ?? {}), Status: "Done" };
      }
      return done();
    }
    case "reopenIssue": {
      const t = target(input.issueId);
      Object.assign(t.item, { state: "OPEN", stateReason: "REOPENED", closedAt: null, duplicateOf: null });
      touch(t.item);
      return done();
    }
    case "closePullRequest":
    case "reopenPullRequest": {
      const t = target(input.pullRequestId);
      Object.assign(t.item, field === "closePullRequest" ? { state: "CLOSED", closedAt: nowIso() } : { state: "OPEN", closedAt: null });
      touch(t.item);
      return done();
    }
    case "createIssue": {
      // As GitHub does: nothing keeps two of the same apart (clientMutationId is only given back).
      const repo = repoById(input.repositoryId);
      const r = world.repos[repo];
      if (!r) throw new No(`Could not resolve to a node with the global id of '${input.repositoryId}'`, "NOT_FOUND");
      if (r.archived) throw new No("Repository was archived so is read-only.");
      if (!input.title) throw new No("Title can't be blank");
      const number = nextNumber(r);
      const parent = input.parentIssueId ? target(input.parentIssueId) : null;
      const issue = {
        number,
        title: input.title,
        body: input.body ?? "",
        state: "OPEN",
        author: world.viewer,
        createdAt: nowIso(),
        updatedAt: nowIso(),
        labels: (input.labelIds ?? []).map(labelName),
        assignees: (input.assigneeIds ?? []).map(loginOf),
        milestone: input.milestoneId ? r.milestones.find((m) => ID.milestone(repo, m.number) === input.milestoneId)?.title ?? null : null,
        type: input.issueTypeId ? input.issueTypeId.slice(3) : null,
        parent: parent ? (parent.repo === repo ? parent.item.number : `${parent.repo}#${parent.item.number}`) : null,
        thread: [],
      };
      r.issues.push(issue);
      // A Project's workflow that adds a parent's new sub-issues: a few seconds later on GitHub.
      for (const p of Object.values(world.projects ?? {})) {
        if (!parent || !p.workflows?.autoAddSubIssues) continue;
        if (p.items.some((it) => it.content?.repo === parent.repo && it.content?.number === parent.item.number)) later({ do: "add", project: projectKeyOf(p), repo, number });
      }
      return done({ issue: { id: ID.issue(repo, number), number, url: `${WEB}/${repo}/issues/${number}`, title: issue.title } });
    }
    case "addComment": {
      const t = target(input.subjectId);
      if (world.repos[t.repo].archived) throw new No("Repository was archived so is read-only.");
      if (!input.body?.trim()) throw new No("Body can't be blank");
      world.nextComment = (world.nextComment ?? 0) + 1;
      const c = { id: `IC_new${world.nextComment}`, by: world.viewer, at: nowIso(), body: input.body };
      (t.item.thread ??= []).push(c);
      touch(t.item);
      return done({ commentEdge: { node: { id: c.id, url: `${WEB}/${t.repo}/issues/${t.item.number}#issuecomment-${world.nextComment}`, body: c.body, createdAt: c.at } } });
    }
    case "deleteIssueComment": {
      const got = findComment(input.id);
      if (!got) throw new No(`Could not resolve to a node with the global id of '${input.id}'`, "NOT_FOUND");
      got.list.splice(got.i, 1);
      return done();
    }
    case "updateProjectV2ItemFieldValue": {
      const { p, it } = projectItem();
      const f = p.fields.find((x) => x.id === input.fieldId);
      const v = input.value ?? {};
      it.values = { ...(it.values ?? {}), [f.name]: v.singleSelectOptionId ? f.options.find((o) => o.id === v.singleSelectOptionId).name : v.iterationId ? f.iterations.find((x) => x.id === v.iterationId).title : v.number ?? v.date ?? v.text };
      it.updatedAt = nowIso();
      // A Project's "Auto-close issue" workflow: an issue set to Done is closed (GitHub: within a second).
      if (p.workflows?.autoClose && f.name === "Status" && it.values.Status === "Done" && it.content) {
        const issue = world.repos[it.content.repo]?.issues.find((x) => x.number === it.content.number);
        if (issue && issue.state === "OPEN") Object.assign(issue, { state: "CLOSED", stateReason: "COMPLETED", closedAt: nowIso(), updatedAt: nowIso() });
      }
      return done();
    }
    case "clearProjectV2ItemFieldValue": {
      const { p, it } = projectItem();
      const f = p.fields.find((x) => x.id === input.fieldId);
      delete it.values[f.name];
      it.updatedAt = nowIso();
      return done();
    }
    case "archiveProjectV2Item":
    case "unarchiveProjectV2Item": {
      const { it } = projectItem();
      it.archived = field === "archiveProjectV2Item";
      it.updatedAt = nowIso();
      return done();
    }
    case "addProjectV2ItemById": {
      needScope();
      const p = projectById(input.projectId);
      const t = target(input.contentId);
      const had = p.items.find((x) => x.content?.repo === t.repo && x.content?.number === t.item.number);
      if (had) return done({ item: { id: had.id } });
      const id = `PVTI_new${p.items.length + 1}`;
      p.items.push({ id, archived: false, content: { repo: t.repo, number: t.item.number }, values: p.workflows?.itemAdded ? { Status: "Todo" } : {}, updatedAt: nowIso() });
      return done({ item: { id } });
    }
    case "addProjectV2DraftIssue": {
      needScope();
      const p = projectById(input.projectId);
      if (!p) throw new No(`Could not resolve to a ProjectV2 with the id '${input.projectId}'`, "NOT_FOUND");
      world.nextDraft = (world.nextDraft ?? 0) + 1;
      const n = world.nextDraft;
      const it = { id: `PVTI_draft${n}`, archived: false, draft: { id: `DI_draft${n}`, title: input.title, body: input.body ?? "", creator: world.viewer, createdAt: nowIso(), updatedAt: nowIso(), assignees: (input.assigneeIds ?? []).map(loginOf) }, values: p.workflows?.itemAdded ? { Status: "Todo" } : {}, updatedAt: nowIso() };
      p.items.push(it);
      return done({ projectItem: { id: it.id, content: { id: it.draft.id } } });
    }
    case "updateProjectV2DraftIssue": {
      needScope();
      const got = Object.values(world.projects ?? {}).flatMap((p) => p.items.map((it) => ({ p, it }))).find((x) => x.it.draft?.id === input.draftIssueId);
      if (!got) throw new No(`Could not resolve to a DraftIssue with the id '${input.draftIssueId}'`, "NOT_FOUND");
      for (const k of ["title", "body"]) if (k in input) got.it.draft[k] = input[k];
      got.it.draft.updatedAt = nowIso();
      got.it.updatedAt = nowIso();
      return done({ draftIssue: { id: got.it.draft.id, title: got.it.draft.title, body: got.it.draft.body } });
    }
    case "convertProjectV2DraftIssueItemToIssue": {
      needScope();
      const got = projectByItem(input.itemId);
      if (!got?.it.draft) throw new No(`Could not resolve to a draft item with the id '${input.itemId}'`, "NOT_FOUND");
      const repo = repoById(input.repositoryId);
      const r = world.repos[repo];
      if (!r) throw new No(`Could not resolve to a node with the global id of '${input.repositoryId}'`, "NOT_FOUND");
      const number = nextNumber(r);
      const d = got.it.draft;
      r.issues.push({ number, title: d.title, body: d.body ?? "", state: "OPEN", author: world.viewer, createdAt: nowIso(), updatedAt: nowIso(), labels: [], assignees: d.assignees ?? [], thread: [] });
      delete got.it.draft;
      got.it.content = { repo, number };
      got.it.updatedAt = nowIso();
      return done({ item: { id: got.it.id, content: { id: ID.issue(repo, number), number, url: `${WEB}/${repo}/issues/${number}` } } });
    }
    case "mergePullRequest": {
      const t = target(input.pullRequestId);
      const r = world.repos[t.repo];
      const p = t.item;
      if ((p.state ?? "OPEN") !== "OPEN") throw new No("Pull request is not open", "UNPROCESSABLE");
      if (p.isDraft) throw new No("Pull request is in draft state", "UNPROCESSABLE");
      if (p.mergeable === "CONFLICTING") throw new No("Pull request is not mergeable", "UNPROCESSABLE");
      if (input.expectedHeadOid && input.expectedHeadOid !== (p.headOid ?? "0".repeat(40))) throw new No("Head branch was modified. Review and try the merge again.", "UNPROCESSABLE");
      const method = String(input.mergeMethod ?? "MERGE").toLowerCase();
      if ((r.mergeMethods ?? {})[method] === false) throw new No(`${method} merges are not allowed on this repository`, "UNPROCESSABLE");
      Object.assign(p, { state: "MERGED", mergedAt: nowIso(), closedAt: nowIso(), mergedWith: method });
      if (r.deleteBranchOnMerge) p.branchGone = true;
      touch(p);
      return { pullRequest: { id: input.pullRequestId, state: "MERGED", mergedAt: p.mergedAt, mergeCommit: { oid: "m".repeat(40) } } };
    }
    case "deleteRef": {
      const m = /^REF_(.+):(.+)$/.exec(input.refId ?? "");
      const on = m ? (world.repos[m[1]]?.pulls ?? []).filter((x) => !x.crossRepo && (x.head ?? `branch-${x.number}`) === m[2]) : [];
      if (!on.length || on.every((x) => x.branchGone)) throw new No(`Could not resolve to a node with the global id of '${input.refId}'`, "NOT_FOUND");
      // As GitHub: every pull request from the branch loses it, and an open one is closed.
      for (const x of on) {
        x.branchGone = true;
        if ((x.state ?? "OPEN") === "OPEN") x.state = "CLOSED";
      }
      return done();
    }
    case "transferIssue": {
      const t = target(input.issueId);
      const to = repoById(input.repositoryId);
      const r = world.repos[to];
      if (!r) throw new No(`Could not resolve to a node with the global id of '${input.repositoryId}'`, "NOT_FOUND");
      if (t.kind !== "issue") throw new No("Only issues can be transferred", "UNPROCESSABLE");
      const from = world.repos[t.repo];
      from.issues = from.issues.filter((x) => x !== t.item);
      const id = t.item.nodeId ?? ID.issue(t.repo, t.item.number);
      const number = nextNumber(r);
      const have = new Set((r.labels ?? []).map((l) => l.name));
      const missing = (t.item.labels ?? []).filter((l) => !have.has(l));
      if (input.createLabelsIfMissing) r.labels = [...(r.labels ?? []), ...missing.map((name) => ({ name, color: labelColor(t.repo, name) }))];
      const moved = { ...t.item, number, nodeId: id, labels: input.createLabelsIfMissing ? t.item.labels : (t.item.labels ?? []).filter((l) => have.has(l)), milestone: null, parent: null, blockedBy: [] };
      touch(moved);
      r.issues.push(moved);
      (world.moved ??= {})[id] = { repo: to, number };
      return { issue: { id, number, url: `${WEB}/${to}/issues/${number}`, repository: { nameWithOwner: to } } };
    }
    case "deleteIssue": {
      const t = target(input.issueId);
      if (t.kind !== "issue") throw new No("Only issues can be deleted", "UNPROCESSABLE");
      if (t.item.canDelete === false) throw new No("You don't have permission to delete this issue", "FORBIDDEN");
      world.repos[t.repo].issues = world.repos[t.repo].issues.filter((x) => x !== t.item);
      if (world.moved) for (const [k, x] of Object.entries(world.moved)) if (x.repo === t.repo && x.number === t.item.number) delete world.moved[k];
      return done();
    }
    case "addPullRequestReview": {
      const t = target(input.pullRequestId);
      if (t.kind !== "pr") throw new No("not a pull request", "UNPROCESSABLE");
      if (t.item.author === world.viewer && input.event !== "COMMENT") throw new No(`Can not ${input.event === "APPROVE" ? "approve" : "request changes on"} your own pull request`, "UNPROCESSABLE");
      const state = { COMMENT: "COMMENTED", APPROVE: "APPROVED", REQUEST_CHANGES: "CHANGES_REQUESTED" }[input.event] ?? "COMMENTED";
      const list = (t.item.reviews ??= []);
      const review = { id: `PRR_${t.item.number}_${list.length}`, by: world.viewer, state, at: nowIso(), body: input.body ?? "", commit: input.commitOID ?? t.item.headOid ?? "0".repeat(40) };
      list.push(review);
      touch(t.item);
      return { pullRequestReview: { id: review.id, url: `${WEB}/${t.repo}/pull/${t.item.number}#pullrequestreview-${list.length}`, state, submittedAt: review.at } };
    }
    case "createProjectV2StatusUpdate": {
      needScope();
      const p = projectById(input.projectId);
      if (!p) throw new No(`Could not resolve to a node with the global id of '${input.projectId}'`, "NOT_FOUND");
      // As GitHub: something must be set; the status one of its five; dates YYYY-MM-DD; no check that the start is before the target.
      if (!input.body && !input.status && !input.startDate && !input.targetDate) throw new No("status, start date, target date or body must be present");
      if (input.status && !["INACTIVE", "ON_TRACK", "AT_RISK", "OFF_TRACK", "COMPLETE"].includes(input.status)) throw new No(`Argument 'status' on InputObject 'CreateProjectV2StatusUpdateInput' has an invalid value (${input.status}).`, "argumentLiteralsIncompatible");
      for (const d of [input.startDate, input.targetDate]) if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new No(`Could not coerce value "${d}" to Date`, "argumentLiteralsIncompatible");
      const u = { id: `PVTSU_${p.number}_${(world.updateSeq = (world.updateSeq ?? 0) + 1)}`, status: input.status ?? null, body: input.body ?? "", start: input.startDate ?? null, target: input.targetDate ?? null, by: world.viewer, at: nowIso() };
      (p.statusUpdates ??= []).unshift(u);
      return { statusUpdate: updateNode(u) };
    }
    case "deleteProjectV2StatusUpdate": {
      needScope();
      const got = updateById(input.statusUpdateId);
      if (!got) throw new No(`Could not resolve to a node with the global id of '${input.statusUpdateId}'`, "NOT_FOUND");
      got.p.statusUpdates = got.p.statusUpdates.filter((x) => x !== got.u);
      return { deletedStatusUpdateId: got.u.id };
    }
    case "deleteProjectV2Item": {
      const { p, it } = projectItem();
      p.items = p.items.filter((x) => x !== it);
      return done();
    }
    default:
      throw new No(`the fake gh does not take the mutation ${field}`);
  }
}

/**
 * Answers a request of mutations as GitHub does: each (an alias each, when
 * there are more) on its own; one turned down is null with its error, and
 * the others are made all the same, with nothing taken back. `world.refuse`
 * [{field, message, type}] turns one down (type FORBIDDEN unless given;
 * `type: null`, an error with no type, as GitHub's "Something went wrong";
 * `made: true`, it was made all the same and the answer is the error, as
 * a timeout after the write; `once: true`, only the next time). `world.lose`
 * [{field, made}] loses the answer once (made: true, it was made first): no
 * answer at all, gh ends 1.
 */
function mutations(text, variables) {
  const parts = [...text.matchAll(/(?:(\w+)\s*:\s*)?(\w+)\(input:\s*\$(\w+)\)/g)].map((m) => ({ alias: m[1] ?? m[2], field: m[2], input: variables[m[3]] }));
  const data = {};
  const errors = [];
  let lost = null;
  for (const part of parts) {
    const lose = (world.lose ?? []).findIndex((x) => x.field === part.field);
    const at = (world.refuse ?? []).findIndex((x) => x.field === part.field);
    const turn = at >= 0 ? world.refuse[at] : null;
    if (turn?.once) world.refuse.splice(at, 1);
    try {
      if (turn) {
        if (turn.made) mutation(part.field, part.input);
        throw new No(turn.message ?? "turned down", turn.type === undefined ? "FORBIDDEN" : turn.type);
      }
      if (lose >= 0) {
        lost = world.lose.splice(lose, 1)[0];
        if (!lost.made) break;
      }
      data[part.alias] = mutation(part.field, part.input);
      if (lost) break;
    } catch (e) {
      if (!(e instanceof No)) throw e;
      data[part.alias] = null;
      errors.push({ ...e.error, path: [part.alias] });
    }
  }
  if (lost) out(undefined, { code: 1, err: 'Post "https://api.github.com/graphql": read tcp 10.0.0.2:50000->140.82.112.6:443: read: connection reset by peer\n' });
  return out({ data, ...(errors.length ? { errors } : {}) }, errors.length ? { code: 1, err: `gh: ${errors[0].message}\n` } : {});
}

// ---- gh's words ----

let asWho = null;
/** What a log line says of who asked: the login on github.com when it is not the viewer of old; the host and the token's variable elsewhere. */
const whoLog = () => (asWho ? { as: asWho.login, ...(asWho.from !== "keyring" ? { tokenVar: asWho.from } : {}) } : {});

// ---- gh's logins ----

const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const loggedAnywhere = Object.values(accounts).some((list) => list.length);
/** Every token GitHub takes on a host: gh's logins' and those only in a variable. */
const known = (h) => [...(accounts[h] ?? []), ...(root.tokens?.[h] ?? [])];
/** How old a gh this is: null (2.81 or newer), "2.80", "2.39" or "2.16". */
const OLD = root.oldGh === true ? "2.39" : root.oldGh || null;
if (OLD === "2.16" && args[0] === "auth" && args[1] === "token") {
  log({ auth: "token", host: HOST, old: true });
  out(undefined, { code: 1, err: `unknown command "token" for "gh auth"\n\nUsage:  gh auth <command> [flags]\n` });
}
if (OLD && args[0] === "auth" && ((args[1] === "status" && args.includes("--json")) || ((OLD === "2.39" || OLD === "2.16") && args[1] === "token" && args.includes("--user")))) {
  log({ auth: args[1], host: HOST, old: true });
  out(undefined, { code: 1, err: `unknown flag: ${args[1] === "status" ? "--json" : "--user"}\n\nUsage:  gh auth ${args[1]} [flags]\n` });
}
/** The token gh would send to HOST, and where it took it from; null: none. */
function tokenFor() {
  const vars = SERVER ? ["GH_ENTERPRISE_TOKEN", "GITHUB_ENTERPRISE_TOKEN"] : ["GH_TOKEN", "GITHUB_TOKEN"];
  for (const v of vars) if (process.env[v]) return { token: process.env[v], from: v };
  const active = (accounts[HOST] ?? []).find((a) => a.active && !a.broken);
  return active ? { token: active.token, from: "keyring" } : null;
}
if (args[0] === "auth" && args[1] === "token") {
  // As gh: --user picks one of the host's logins; without it, the token variable first, then the active login.
  const user = opt("--user");
  const list = accounts[HOST] ?? [];
  log({ auth: "token", host: HOST, user });
  const vars = SERVER ? ["GH_ENTERPRISE_TOKEN", "GITHUB_ENTERPRISE_TOKEN"] : ["GH_TOKEN", "GITHUB_TOKEN"];
  const env = !user && vars.map((v) => process.env[v]).find(Boolean);
  const a = user ? list.find((x) => x.login.toLowerCase() === user.toLowerCase() && !x.broken) : list.find((x) => x.active && !x.broken);
  if (env) out(env + "\n");
  if (!a) out(undefined, { code: 1, err: user ? `no oauth token found for ${HOST} account ${user}\n` : `no oauth token found for ${HOST}\n` });
  out(a.token + "\n");
}
if (args[0] === "auth" && args[1] === "status") {
  // Always exit 0 with --json; a host it has no login on: {} and a line on stderr. A token variable shows as one
  // more account, active (why tome-project asks without them).
  const only = opt("--hostname")?.toLowerCase() ?? null;
  const hosts = {};
  const varOf = (h) => (h !== "github.com" && !h.endsWith(".ghe.com") ? ["GH_ENTERPRISE_TOKEN", "GITHUB_ENTERPRISE_TOKEN"] : ["GH_TOKEN", "GITHUB_TOKEN"]).find((v) => process.env[v]);
  // A host with a token variable and no login kept is listed too: github.com for GH_TOKEN; another only when GH_HOST names it (measured).
  const ghHost = String(process.env.GH_HOST ?? "").toLowerCase();
  const named = [...new Set([...Object.keys(accounts), ...(varOf("github.com") ? ["github.com"] : []), ...(ghHost && varOf(ghHost) ? [ghHost] : [])])];
  for (const h of named) {
    const list = accounts[h] ?? [];
    if (only && h !== only) continue;
    const envVar = varOf(h);
    const fromEnv = envVar ? known(h).find((a) => a.token === process.env[envVar]) : null;
    const rows = list.map((a) => (a.broken ? { state: "error", error: "failed to authenticate", active: a.active === true && !envVar, host: h, login: "", tokenSource: "keyring" } : { state: "success", active: a.active === true && !envVar, host: h, login: a.login, tokenSource: "keyring", scopes: "gist, read:org, repo", gitProtocol: "https" }));
    // A variable's token GitHub does not take: state "error", no login, gh's words (a 401; a host with no GitHub: no such host).
    const there = h === "github.com" || !!root.hosts?.[h];
    const said = there ? `non-200 OK status code: 401 Unauthorized body: "{\"message\":\"Bad credentials\",\"documentation_url\":\"https://docs.github.com/graphql\",\"status\":\"401\"}"` : `Post "https://${h}/api/graphql": dial tcp: lookup ${h}: no such host`;
    if (envVar) rows.unshift(fromEnv ? { state: "success", active: true, host: h, login: fromEnv.login, tokenSource: envVar, scopes: "", gitProtocol: "https" } : { state: "error", error: said, active: true, host: h, login: "", tokenSource: envVar });
    hosts[h] = args.includes("--active") ? rows.filter((r) => r.active) : rows;
  }
  log({ auth: "status", host: only });
  const none = only ? !hosts[only] : !Object.keys(hosts).length;
  out(JSON.stringify({ hosts }) + "\n", none ? { err: only ? `You are not logged into any accounts on ${only}\n` : "You are not logged into any GitHub hosts. To log in, run: gh auth login\n" } : {});
}

/** Who a call to GitHub goes as: the login whose token came. No token: as no one (401); a token of no login: 401. */
function caller() {
  const t = tokenFor();
  if (!t) {
    log({ unauthenticated: true, host: HOST, args: args.filter((a) => !a.startsWith("--")).slice(0, 2) });
    if (!loggedAnywhere) out(undefined, { code: 4, err: "To get started with GitHub CLI, please run:  gh auth login\n" });
    out(JSON.stringify({ message: "Requires authentication", documentation_url: "https://docs.github.com/graphql" }), { code: 1, err: "gh: Requires authentication (HTTP 401)\n" });
  }
  const a = known(HOST).find((x) => x.token === t.token && !x.broken);
  if (!a) {
    log({ badToken: true, host: HOST, from: t.from });
    out(JSON.stringify({ message: "Bad credentials", documentation_url: "https://docs.github.com/graphql" }), { code: 1, err: "gh: Bad credentials (HTTP 401)\n" });
  }
  return { login: a.login, from: t.from };
}
const LACK_MARKS = {
  subIssues: /\bsubIssues\b|\bparent\s*\{|subIssuesSummary|SubIssue\(/,
  issueTypes: /\bissueTypes?\b|IssueIssueType/,
  blockedBy: /\bblockedBy\(|\bblocking\(|issueDependenciesSummary|BlockedBy\(/,
  duplicate: /enableDuplicate|duplicateIssueId/,
  closedByPrs: /closedByPullRequestsReferences/,
  itemsQuery: /items\([^)]*\bquery:/,
  archivedStates: /archivedStates/,
  statusUpdates: /statusUpdates|StatusUpdate\(/,
  viewFields: /sortByFields|groupByFields|verticalGroupByFields/,
};
/** As GitHub's validation: a query naming a field its version has not is turned down whole, nothing run. */
function validate(op, text) {
  if (op === "Capabilities") return;
  for (const cap of world.lacks ?? []) {
    const m = LACK_MARKS[cap]?.exec(text);
    if (m) out({ errors: [{ path: ["query"], extensions: { code: "undefinedField", typeName: "Query", fieldName: m[0] }, locations: [{ line: 1, column: 1 }], message: `Field '${m[0]}' doesn't exist on type '${cap}'` }] }, { code: 1, err: `gh: Field '${m[0]}' doesn't exist\n` });
  }
}
/** What the Capabilities query answers on this host. */
function capabilities() {
  const lacks = new Set(world.lacks ?? []);
  const has = (c) => !lacks.has(c);
  const f = (name, args = []) => ({ name, args: args.map((a) => ({ name: a })) });
  const issue = [f("id"), f("number"), f("title"), f("stateReason", has("duplicate") ? ["enableDuplicate"] : []), f("labels", ["first"]), ...(has("subIssues") ? [f("subIssues", ["first"]), f("parent"), f("subIssuesSummary")] : []), ...(has("issueTypes") ? [f("issueType")] : []), ...(has("blockedBy") ? [f("blockedBy", ["first"]), f("blocking", ["first"]), f("issueDependenciesSummary")] : []), ...(has("closedByPrs") ? [f("closedByPullRequestsReferences", ["first", "includeClosedPrs"])] : [])];
  const project = [f("id"), f("title"), f("items", ["first", "after", "last", "before", "orderBy", ...(has("itemsQuery") ? ["query"] : []), ...(has("archivedStates") ? ["archivedStates"] : [])]), f("views", ["first"]), ...(has("statusUpdates") ? [f("statusUpdates", ["first", "orderBy"])] : [])];
  return {
    rateLimit: rate(),
    issue: { fields: issue },
    project: world.noProjects ? null : { fields: project },
    reason: { enumValues: ["COMPLETED", "NOT_PLANNED", "REOPENED", ...(has("duplicate") ? ["DUPLICATE"] : [])].map((name) => ({ name })) },
    closeIssue: { inputFields: ["issueId", "stateReason", "clientMutationId", ...(has("duplicate") ? ["duplicateIssueId"] : [])].map((name) => ({ name })) },
    statusUpdate: has("statusUpdates") ? { name: "ProjectV2StatusUpdate" } : null,
    viewSort: has("viewFields") ? { name: "ProjectV2SortByField" } : null,
  };
}

if (args[0] === "api" || (args[0] === "run" && args[1] === "view")) {
  const who = caller();
  world.viewer = who.login;
  asWho = { host: HOST, login: who.login, from: who.from };
}

if (args[0] === "api" && args[1] === "graphql") {
  const { query: text, variables } = JSON.parse(stdin);
  const m = /^\s*(query|mutation)\s+(\w+)/.exec(text);
  const op = m?.[2] ?? "";
  // `project`: the query names a Project's object (what needs the project scope).
  const project = PROJECT_OBJECT.test(text);
  settlePending();
  if (m?.[1] === "mutation") {
    const fields = [...text.matchAll(/(\w+)\(input:/g)].map((x) => x[1]);
    log({ graphql: "mutation", op, field: fields[0], fields, input: variables.input, project, at: Date.now(), ...whoLog() });
    validate(op, text);
    if (project) needScope();
    mutations(text, variables);
  } else {
    log({ graphql: "query", op, variables, project, ...whoLog() });
    validate(op, text);
    if (op === "Capabilities") out({ data: capabilities() });
    if (op === "Viewer") out({ data: { viewer: { login: world.viewer } } });
    if (project) needScope();
    if ((world.failQueries ?? []).includes(op)) out({ data: null, errors: [{ message: "Something went wrong while executing your query." }] }, { code: 1, err: "gh: Something went wrong while executing your query.\n" });
    query(op, variables, text);
  }
} else if (args[0] === "api") {
  // A job's whole log. Like gh 2.100: a log with terminal escapes comes only with --allow-escape-sequences.
  const allow = args.includes("--allow-escape-sequences");
  const where = args.filter((a) => !a.startsWith("--"))[1];
  log({ rest: where, allow });
  const job = /^repos\/[^/]+\/[^/]+\/actions\/jobs\/(\d+)\/logs$/.exec(where ?? "");
  const text = job ? world.apiLogs?.[job[1]] : null;
  if (!text) out(undefined, { code: 1, err: "gh: HTTP 410: Gone\n" });
  if (/\u001b/.test(text) && !allow) out(undefined, { code: 1, err: "the response contains terminal escape sequences; pass --allow-escape-sequences to output it anyway\n" });
  out(text);
} else if (args[0] === "run" && args[1] === "view") {
  // The failed step's lines of a job: `job<TAB>step<TAB>time text`, escapes written as ^[, a BOM before the first.
  const job = args[args.indexOf("--job") + 1];
  log({ runView: job, repo: args[args.indexOf("--repo") + 1], failed: args.includes("--log-failed") });
  const text = world.jobLogs?.[job];
  if (!text) out(undefined, { code: 1, err: "failed to get run log: log not found\n" });
  out(text.split("\n").map((l, i) => `test\tRun the tests\t${i === 0 ? "\ufeff" : ""}${l.replace(/\u001b/g, "^[")}`).join("\n") + "\n");
} else if (args[0] === "repo" && args[1] === "view") {
  // `--json nameWithOwner,url`: the folder's repo (`cwdRepo`, "owner/name" or "host/owner/name").
  log({ repoView: true });
  if (!root.cwdRepo) out(undefined, { code: 1, err: "no git remotes found\n" });
  const parts = root.cwdRepo.split("/");
  const [host, name] = parts.length === 3 ? [parts[0], parts.slice(1).join("/")] : ["github.com", root.cwdRepo];
  out(JSON.stringify({ nameWithOwner: name, url: `https://${host}/${name}` }) + "\n");
} else {
  log({ unknown: args });
  out(undefined, { code: 1, err: `the fake gh does not know: ${args.join(" ")}\n` });
}
