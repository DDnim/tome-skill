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
// A Project's workflows play only when its `workflows` turn them on.

import fs from "node:fs";

const WORLD = process.env.FAKE_GH_WORLD;
const LOG = process.env.FAKE_GH_LOG;
const args = process.argv.slice(2);
const stdin = fs.readFileSync(0, "utf8");
const world = JSON.parse(fs.readFileSync(WORLD, "utf8"));
const save = () => fs.writeFileSync(WORLD, JSON.stringify(world, null, 2));
const log = (entry) => LOG && fs.appendFileSync(LOG, JSON.stringify(entry) + "\n");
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
  return i ? { id: (isPr ? ID.pr : ID.issue)(repo, n), number: n, title: i.title, state: i.state ?? "OPEN", url: `https://github.com/${repo}/${isPr ? "pull" : "issues"}/${n}`, repository: { nameWithOwner: repo } } : null;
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
  return ref(r, n) ?? { id: ID.issue(r, n), number: n, title: i.parent.title ?? "", state: "OPEN", url: `https://github.com/${r}/issues/${n}`, repository: { nameWithOwner: r } };
}

function issueNode(repo, i) {
  const r = world.repos[repo];
  // Its sub-issues, of any repo of the world.
  const kids = Object.entries(world.repos).flatMap(([name, x]) => x.issues.filter((c) => parentKey(name, c) === `${repo}#${i.number}`).map((c) => ({ repo: name, c })));
  const children = kids.map((x) => x.c);
  const prs = r.pulls.filter((p) => (p.closes ?? []).includes(i.number));
  const type = i.type ? (r.issueTypes ?? []).find((t) => t.name === i.type) : null;
  return {
    __typename: "Issue",
    id: ID.issue(repo, i.number),
    number: i.number,
    title: i.title,
    url: `https://github.com/${repo}/issues/${i.number}`,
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
    closedByPullRequestsReferences: { nodes: prs.map((p) => ({ number: p.number, state: p.state ?? "OPEN", url: `https://github.com/${repo}/pull/${p.number}`, title: p.title, repository: { nameWithOwner: repo } })) },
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
  };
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
    url: `https://github.com/${repo}/pull/${p.number}`,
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
    head: { nodes: [{ commit: { oid: "0".repeat(40), statusCheckRollup: rollup ? { state: rollup, contexts: { nodes: checkNodes(p.checks) } } : null } }] },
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

const projectUrl = (p) => `https://github.com/${p.ownerType === "org" ? "orgs" : "users"}/${p.owner}/projects/${p.number}`;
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
    const repository = { nameWithOwner: repo, url: `https://github.com/${repo}`, isArchived: r.archived === true, viewerPermission: r.archived ? "READ" : "ADMIN" };
    if (v.withMeta) {
      repository.defaultBranchRef = { name: r.defaultBranch ?? "main", target: { statusCheckRollup: r.mainChecks ? { state: r.mainChecks } : null } };
      repository.latestRelease = r.release ?? null;
      repository.milestones = { nodes: (r.milestones ?? []).filter((m) => (m.state ?? "OPEN") === "OPEN").map((m) => { const all = [...r.issues, ...r.pulls].filter((i) => i.milestone === m.title); const closed = all.filter((i) => i.state && i.state !== "OPEN").length; return { number: m.number, title: m.title, dueOn: m.dueOn ?? null, url: `https://github.com/${repo}/milestone/${m.number}`, progressPercentage: all.length ? (closed / all.length) * 100 : 0, open: { totalCount: all.length - closed }, closed: { totalCount: closed } }; }) };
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
    const proj = { id: p.id, number: p.number, title: p.title, url: projectUrl(p), closed: p.closed === true, items: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: p.items.filter((it) => !it.archived).map((it) => itemNode(p, it)) } };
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
    return out({ data: { ...(op === "ItemDetail" ? { rateLimit: rate() } : {}), repository: { item: node } } });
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
    return out({ data: { repository: { id: ID.repo(repo), labels: { nodes: (r.labels ?? []).map((l) => ({ id: ID.label(repo, l.name), name: l.name })) }, milestones: { nodes: (r.milestones ?? []).map((m) => ({ id: ID.milestone(repo, m.number), title: m.title, number: m.number, state: m.state ?? "OPEN" })) }, issueTypes: { nodes: (r.issueTypes ?? []).map((t) => ({ id: ID.type(t.name), name: t.name, isEnabled: true })) } } } });
  }
  if (op === "UserId") {
    if (!(world.users ?? []).includes(v.login) && v.login !== world.viewer) return out({ data: { user: null }, errors: [{ type: "NOT_FOUND", message: `Could not resolve to a User with the login of '${v.login}'.` }] }, { code: 1 });
    return out({ data: { user: { id: ID.user(v.login), login: v.login } } });
  }
  return out({ errors: [{ message: `the fake gh does not know the query ${op}` }] }, { code: 1, err: `gh: unknown query ${op}` });
}

// ---- changes ----

const touch = (x) => (x.updatedAt = nowIso());
function mutation(field, input) {
  const target = (id) => {
    const t = byId(id);
    if (!t) out({ errors: [{ type: "NOT_FOUND", message: `Could not resolve to a node with the global id of '${id}'` }] }, { code: 1, err: "gh: not found" });
    return t;
  };
  const projectItem = () => {
    needScope();
    const p = projectById(input.projectId);
    const it = p?.items.find((x) => x.id === input.itemId);
    if (!it) out({ errors: [{ type: "NOT_FOUND", message: `Could not resolve to a ProjectV2Item with the id '${input.itemId}'` }] }, { code: 1, err: "gh: not found" });
    return { p, it };
  };
  const labelName = (id) => String(id).split(":").slice(1).join(":");
  const done = (extra = {}) => {
    out({ data: { [field]: { clientMutationId: null, ...extra } } });
  };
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
      const extra = Object.keys(input).filter((k) => !["id", "pullRequestId", "milestoneId"].includes(k));
      if (extra.length) return out({ errors: [{ message: `the fake gh takes only milestoneId here, not ${extra.join(", ")}` }] }, { code: 1 });
      const m = input.milestoneId ? world.repos[t.repo].milestones.find((x) => ID.milestone(t.repo, x.number) === input.milestoneId) : null;
      t.item.milestone = m?.title ?? null;
      touch(t.item);
      return done();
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
      if (child.item.parent && !input.replaceParent) return out({ errors: [{ message: "Sub issue may only have one parent" }] }, { code: 1 });
      child.item.parent = parent.item.number;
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
      const id = `PVTI_new${p.items.length + 1}`;
      p.items.push({ id, archived: false, content: { repo: t.repo, number: t.item.number }, values: {}, updatedAt: nowIso() });
      return done({ item: { id } });
    }
    case "deleteProjectV2Item": {
      const { p, it } = projectItem();
      p.items = p.items.filter((x) => x !== it);
      return done();
    }
    default:
      return out({ errors: [{ message: `the fake gh does not take the mutation ${field}` }] }, { code: 1, err: `gh: unknown mutation ${field}` });
  }
}

// ---- gh's words ----

if (world.loggedOut) out(undefined, { code: 4, err: "To get started with GitHub CLI, please run:  gh auth login\n" });

if (args[0] === "api" && args[1] === "graphql") {
  const { query: text, variables } = JSON.parse(stdin);
  const m = /^\s*(query|mutation)\s+(\w+)/.exec(text);
  const op = m?.[2] ?? "";
  // `project`: the query names a Project's object (what needs the project scope).
  const project = PROJECT_OBJECT.test(text);
  if (m?.[1] === "mutation") {
    const field = /\{\s*(\w+)\(input:/.exec(text)?.[1];
    log({ graphql: "mutation", op, field, input: variables.input, project });
    if (project) needScope();
    mutation(field, variables.input);
  } else {
    log({ graphql: "query", op, variables, project });
    if (project) needScope();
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
  log({ repoView: true });
  if (world.cwdRepo) out(world.cwdRepo + "\n");
  out(undefined, { code: 1, err: "no git remotes found\n" });
} else {
  log({ unknown: args });
  out(undefined, { code: 1, err: `the fake gh does not know: ${args.join(" ")}\n` });
}
