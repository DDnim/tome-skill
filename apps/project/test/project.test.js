// The tome-project skill against a fake gh (fake-gh.mjs) that answers from a
// made-up GitHub (world.mjs): reading repos and a Project into the snapshot
// and reading again only what changed; Now and every Review rule; the
// filters; `apply` sending only the changes that can be undone, only on what
// the person pointed at, recording each and putting it back; comments whose
// group becomes its items when sent; a Project's fields and drafts; the one
// sentence when gh's login lacks the project scope; the server answering for
// opened projects only; and the page's words in three languages.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { makeWorld } from "./world.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const scripts = path.join(dir, "../../../skills/tome-project/scripts");
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-project-")));
const LOG = path.join(tmp, "gh.log");
process.env.TOME_PROJECT_GH = path.join(dir, "fake-gh.mjs");
process.env.FAKE_GH_LOG = LOG;
process.env.TOME_PROJECT_HOME = path.join(tmp, "home-0");
// A Project is read again at once after a change (not 5 seconds later).
process.env.TOME_PROJECT_SETTLE_MS = "0";

const { parseSpec, Projects, loadSnapshot, findItem, Fail } = await import(path.join(scripts, "store.mjs"));
const { sync, MIN_RATE, syncEvery } = await import(path.join(scripts, "sync.mjs"));
const { nowGroups, review, pick, expandGroup, lineOf, ALL_RULES } = await import(path.join(scripts, "views.mjs"));
const { apply, undo, Changes, CHAT_MAX, DIRECT } = await import(path.join(scripts, "apply.mjs"));
const { Comments, cleanAnchor, describeThread } = await import(path.join(scripts, "comments.mjs"));
const { detail, logTail, DATA_NOTE } = await import(path.join(scripts, "show.mjs"));
const { handle, settle, summary, tick } = await import(path.join(scripts, "project.mjs"));
const { SCOPE_FIX } = await import(path.join(scripts, "gh.mjs"));

const REPOS = ["octo-org/app", "octo-org/web"];
const PROJECT_URL = "https://github.com/orgs/octo-org/projects/7";
const K = (n, repo = "octo-org/app") => `${repo}#${n}`;
const DIRECT_MUTATIONS = new Set(["addLabelsToLabelable", "removeLabelsFromLabelable", "addAssigneesToAssignable", "removeAssigneesFromAssignable", "updateIssue", "updatePullRequest", "updateIssueIssueType", "addSubIssue", "removeSubIssue", "addBlockedBy", "removeBlockedBy", "closeIssue", "reopenIssue", "closePullRequest", "reopenPullRequest", "updateProjectV2ItemFieldValue", "clearProjectV2ItemFieldValue", "addProjectV2ItemById", "deleteProjectV2Item", "archiveProjectV2Item", "unarchiveProjectV2Item"]);

let homes = 0;
let worlds = 0;
/** A new made-up GitHub (edited by `edit`) and a new home for the skill's own files. */
function setup(edit) {
  process.env.TOME_PROJECT_HOME = path.join(tmp, `home-${++homes}`);
  const w = makeWorld();
  edit?.(w);
  const file = path.join(tmp, `world-${++worlds}.json`);
  fs.writeFileSync(file, JSON.stringify(w));
  process.env.FAKE_GH_WORLD = file;
  return {
    get: () => JSON.parse(fs.readFileSync(file, "utf8")),
    change(f) {
      const v = JSON.parse(fs.readFileSync(file, "utf8"));
      f(v);
      fs.writeFileSync(file, JSON.stringify(v));
    },
  };
}
const calls = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
/** What gh was asked from now on: `mark()` then `since()`. */
function recorder() {
  const start = calls().length;
  return () => calls().slice(start);
}
const mutations = (list) => list.filter((c) => c.graphql === "mutation");

async function openRepos(words = REPOS) {
  const projects = new Projects();
  const entry = projects.add(parseSpec(words));
  const r = await sync(entry, { projects });
  return { projects, entry, r, snap: () => loadSnapshot(entry.id) };
}
async function openProject() {
  const projects = new Projects();
  const entry = projects.add(parseSpec([PROJECT_URL]));
  const r = await sync(entry, { projects });
  return { projects, entry: projects.get(entry.id), r, snap: () => loadSnapshot(entry.id) };
}
const issueOf = (w, n, repo = "octo-org/app") => w.repos[repo].issues.find((i) => i.number === n) ?? w.repos[repo].pulls.find((i) => i.number === n);

// ---- reading ----

test("open: words become a project (repos, or a Project's address); a Project is opened alone", () => {
  const a = parseSpec(["octo-org/app", "https://github.com/octo-org/web", "OCTO-ORG/APP"]);
  assert.equal(a.kind, "repos");
  assert.deepEqual(a.repos, ["octo-org/app", "octo-org/web"]);
  assert.equal(a.key, "repos:octo-org/app,octo-org/web");
  const p = parseSpec([PROJECT_URL + "/views/2"]);
  assert.equal(p.kind, "project");
  assert.deepEqual(p.project, { ownerType: "org", owner: "octo-org", number: 7, url: PROJECT_URL });
  assert.deepEqual(parseSpec(["https://github.com/users/monalisa/projects/12"]).project, { ownerType: "user", owner: "monalisa", number: 12, url: "https://github.com/users/monalisa/projects/12" });
  assert.throws(() => parseSpec([PROJECT_URL, "octo-org/app"]), /opened alone/);
  assert.throws(() => parseSpec(["not a repo"]), /not a repo/);
});

test("sync reads each repo in one query: open issues and pull requests, milestones, labels, release, default branch", async () => {
  setup();
  const since = recorder();
  const { r, snap } = await openRepos();
  assert.ok(r.syncedAt, JSON.stringify(r));
  const queries = since().filter((c) => c.graphql === "query");
  assert.deepEqual(queries.map((c) => c.op), ["RepoItems", "RepoItems"], "one query a repo");
  assert.deepEqual(queries[0].variables.states, ["OPEN"], "the first time: the open issues");
  assert.equal(queries[0].variables.since, null);
  const s = snap();
  assert.equal(s.viewer, "monalisa");
  assert.equal(s.items[K(53)], undefined, "a closed issue is not read the first time");
  const pr = s.items[K(65)];
  assert.equal(pr.kind, "pr");
  assert.equal(pr.checks, "failure");
  assert.deepEqual(pr.checkCounts, { failing: 3, pending: 0, passing: 3, total: 6 });
  assert.deepEqual(pr.closes, [K(61)]);
  assert.equal(s.items[K(68)].bot, true);
  assert.equal(s.items[K(68)].author, "dependabot[bot]");
  assert.equal(s.items[K(64)].mergeable, "CONFLICTING");
  const i61 = s.items[K(61)];
  assert.deepEqual(i61.linkedPrs.map((p) => `${p.key} ${p.state}`).sort(), [`${K(63)} merged`, `${K(65)} open`]);
  assert.deepEqual(s.items[K(52)].subIssues, { total: 2, completed: 1 });
  assert.equal(s.items[K(54)].parent, K(52));
  assert.equal(s.items[K(54)].blockedBy, 1);
  const repo = s.repos["octo-org/app"];
  assert.equal(repo.release.tag, "v0.8.0");
  assert.equal(repo.mergedSinceRelease.count, 1);
  assert.deepEqual(repo.milestones.map((m) => [m.title, m.open]), [["v0.9", 3], ["v1.0", 3]]);
  assert.equal(s.repos["octo-org/web"].mainChecks, "failure");
  assert.ok(s.rate.remaining < 5000 && s.rate.used >= 2);
});

test("the next sync asks only for issues changed since (filterBy.since) and keeps the rest; a pull request no longer open is merged or closed", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  const before = snap();
  gh.change((w) => {
    const i = issueOf(w, 70);
    i.title = "tome-md: wide tables scroll sideways";
    i.updatedAt = new Date().toISOString();
    Object.assign(issueOf(w, 67), { state: "MERGED", mergedAt: new Date().toISOString() });
    Object.assign(issueOf(w, 72), { state: "CLOSED", closedAt: new Date().toISOString() });
    Object.assign(issueOf(w, 69), { state: "CLOSED", stateReason: "NOT_PLANNED", updatedAt: new Date().toISOString() });
  });
  const since = recorder();
  await sync(entry);
  const q = since().filter((c) => c.op === "RepoItems");
  assert.equal(q.length, 2);
  assert.equal(q[0].variables.states, null, "after the first time: every state");
  assert.ok(q[0].variables.since && q[0].variables.since < before.syncedAt, "since the last sync, a little before");
  const s = snap();
  assert.equal(s.items[K(70)].title, "tome-md: wide tables scroll sideways");
  assert.equal(s.items[K(71)].title, before.items[K(71)].title, "what did not change is kept");
  assert.equal(s.items[K(67)].state, "merged");
  assert.equal(s.items[K(72)].state, "closed");
  assert.equal(s.items[K(69)].state, "closed");
  assert.equal(s.items[K(69)].reason, "not_planned");
});

test("sync never runs twice at once, and does not read when the hour's rate is low", async () => {
  setup((w) => (w.rate.remaining = MIN_RATE));
  const { entry, snap } = await openRepos(["octo-org/app"]);
  assert.ok(snap().rate.remaining < MIN_RATE);
  const since = recorder();
  const r = await sync(entry);
  assert.equal(r.skipped, "rate");
  assert.deepEqual(since(), [], "nothing was asked");
  setup();
  const two = await openRepos(["octo-org/app"]);
  const [a, b] = await Promise.all([sync(two.entry), sync(two.entry)]);
  assert.equal([a, b].filter((x) => x.busy).length, 1, "one of two at once is busy");
});

test("a repo that is not there, among others, is said and the rest is read", async () => {
  setup();
  const { snap } = await openRepos(["octo-org/app", "octo-org/no-such-repo"]);
  const s = snap();
  assert.match(s.repos["octo-org/no-such-repo"].error, /Could not resolve/);
  assert.ok(s.items[K(71)]);
  setup((w) => (w.loggedOut = true));
  const out = await openRepos(["octo-org/app"]);
  assert.equal(out.r.error.kind, "auth");
  assert.equal(out.r.error.fix, "gh auth login");
});

// ---- Now, Review, filters ----

test("Now: what waits for the person, by why; and for everyone", async () => {
  setup();
  const { snap } = await openRepos();
  const s = snap();
  const me = Object.fromEntries(nowGroups(s, "me").map((g) => [g.id, g.items]));
  assert.deepEqual(me["review-requested"], [K(72)]);
  assert.deepEqual(me["needs-work"], [K(65)]);
  assert.deepEqual(me["ready-to-merge"], [K(67)]);
  assert.deepEqual(me["not-triaged"].sort(), [K(71), K(40, "octo-org/web")].sort());
  assert.deepEqual(me["assigned-quiet"], [K(69)]);
  assert.deepEqual(me["from-bots"], [K(68)]);
  const all = Object.fromEntries(nowGroups(s, "everyone").map((g) => [g.id, g.items]));
  assert.deepEqual(all["needs-work"].sort(), [K(64), K(65)].sort());
  assert.deepEqual(all["assigned-quiet"].sort(), [K(60), K(69)].sort());
});

test("review: every rule finds what it looks for", async () => {
  setup();
  const { snap } = await openRepos();
  const found = review(snap());
  const by = (rule) => found.filter((f) => f.rule === rule);
  const items = (rule) => by(rule).flatMap((f) => f.items).sort();
  assert.deepEqual(items("checks-failing"), [K(65)]);
  assert.match(by("checks-failing")[0].detail, /3 of 6 failing/);
  assert.deepEqual(items("conflicts"), [K(64)]);
  assert.deepEqual(items("ready-to-merge"), [K(67)]);
  assert.deepEqual(items("review-waiting"), [K(72)]);
  assert.deepEqual(items("from-bot"), [K(68)]);
  assert.deepEqual(items("not-triaged"), [K(40, "octo-org/web"), K(71)].sort());
  assert.deepEqual(items("looks-duplicate"), [K(58), K(66)].sort());
  assert.match(by("looks-duplicate")[0].detail, /a hint/);
  assert.deepEqual(items("assigned-quiet"), [K(60), K(69)].sort());
  assert.deepEqual(items("merged-still-open"), [K(61)]);
  assert.equal(by("milestone-due").length, 1);
  assert.equal(by("milestone-due")[0].milestone, "v0.9");
  assert.deepEqual(items("milestone-due"), [K(61), K(62), K(66)].sort());
  assert.deepEqual(by("main-failing").map((f) => f.repo), ["octo-org/web"]);
  assert.deepEqual(by("unreleased").map((f) => [f.repo, f.count]), [["octo-org/app", 1]]);
  for (const rule of ["no-status", "not-on-board"]) assert.equal(by(rule).length, 0, `${rule} is a Project's`);
});

test("items: the filters, and one line an item with the title quoted", async () => {
  setup();
  const { snap } = await openRepos();
  const s = snap();
  const keys = (f) => pick(s, f).map((x) => x.item.key).sort();
  assert.deepEqual(keys({ milestone: "v0.9" }), [K(61), K(62), K(66)].sort());
  assert.deepEqual(keys({ milestone: "none", kind: "issue", repo: "web" }), [K(40, "octo-org/web"), K(41, "octo-org/web")].sort());
  assert.deepEqual(keys({ label: "dependencies" }), [K(68)]);
  assert.deepEqual(keys({ assignee: "@me" }), [K(52), K(54), K(61), K(69)].sort());
  assert.deepEqual(keys({ assignee: "octocat", kind: "issue" }), [K(58), K(62)].sort());
  assert.deepEqual(keys({ repo: "octo-org/web", kind: "pr" }), [K(42, "octo-org/web")]);
  assert.deepEqual(keys({ text: "safari" }), [K(58), K(66)].sort());
  const needs = pick(s, { needs: "me" });
  assert.equal(needs[0].why, "review-requested");
  const line = lineOf(s.items[K(65)], s, "needs-work");
  assert.match(line, /^\[needs-work\] octo-org\/app#65 {2}pr {2}open/);
  assert.match(line, /3 of 6 checks failing/);
  assert.ok(line.endsWith(JSON.stringify("tome-slides: speaker view keeps its window size")));
});

test("show: a pull request's checks with the failing job's log, reviews, open threads and files; an issue's sub-issues and parent; marked as data", async () => {
  setup();
  const { snap } = await openRepos();
  const s = snap();
  const pr = await detail(s.items[K(65)]);
  assert.equal(pr.detail.note, DATA_NOTE);
  const checks = pr.detail.checks;
  assert.deepEqual(checks.slice(0, 3).map((c) => c.state), ["failure", "failure", "failure"], "the failing ones first");
  assert.equal(checks[0].name, "CI / test (20)");
  assert.deepEqual(checks[0].log, ["npm test", "✖ speaker view keeps its size (12ms)", "  AssertionError: 1280 !== 960", "Error: Process completed with exit code 1."], "the failed step's lines from run view, no timestamps, BOM or escapes");
  assert.deepEqual(checks[1].log, ["node --test", "timeout after 30s", "Error: The operation was canceled."], "else the whole job's, from gh api with --allow-escape-sequences");
  assert.equal(checks[2].name, "CI / e2e");
  assert.equal(checks[2].log, undefined);
  assert.match(checks[2].logNote, /no log for this job/, "a log GitHub does not have is said");
  assert.ok(calls().some((c) => c.runView === "9001" && c.repo === "octo-org/app" && c.failed));
  assert.ok(checks.some((c) => c.name === "preview/deploy" && c.state === "success"));
  assert.deepEqual(pr.detail.files.map((f) => f.path), ["skills/tome-slides/scripts/page/present.js", "apps/slides/test/slides.test.js"]);
  const conflict = await detail(s.items[K(64)]);
  assert.equal(conflict.detail.reviews[0].state, "CHANGES_REQUESTED");
  assert.equal(conflict.detail.threads[0].path, "skills/tome-design/scripts/page/canvas.js");
  assert.equal(conflict.detail.threads[0].line, 88);
  assert.equal(conflict.detail.mergeState, "DIRTY");
  const parent = await detail(s.items[K(52)]);
  assert.deepEqual(parent.detail.subIssues.map((x) => `${x.key} ${x.state}`), [`${K(53)} closed`, `${K(54)} open`]);
  const child = await detail(s.items[K(54)]);
  assert.equal(child.detail.parent.key, K(52));
  assert.deepEqual(child.detail.blockedBy.map((x) => x.key), [K(49)]);
  const i62 = await detail(s.items[K(62)]);
  assert.deepEqual(i62.detail.pullRequests.map((x) => x.key), [K(64)]);
  assert.equal(i62.detail.comments[0].text, "I have a fix in #64.");
});

test("logTail: the lines up to the last error, without timestamps and colours", () => {
  const text = ["2026-01-01T00:00:00.1Z ##[group]Setup", "2026-01-01T00:00:00.2Z a", "2026-01-01T00:00:00.3Z ##[endgroup]", "2026-01-01T00:00:01Z \u001b[31mfail\u001b[0m", "2026-01-01T00:00:02Z ##[error]boom", "2026-01-01T00:00:03Z Post job cleanup."].join("\n");
  assert.deepEqual(logTail(text), ["a", "fail", "Error: boom"]);
  assert.deepEqual(logTail("x\ny\nPost job cleanup.\nz"), ["x", "y"]);
  assert.deepEqual(logTail("\ufeff2026-01-01T00:00:00Z ^[[36;1mecho hi^[[0m\n\u0007bell"), ["echo hi", "bell"], "gh's ^[ escapes and control characters go");
  assert.equal(logTail(Array.from({ length: 50 }, (_, i) => `l${i}`).join("\n"), 3).length, 3);
});

// ---- apply and undo ----

test("apply sends each change that can be undone, records it with its old value, and undo puts it back", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  const comments = new Comments();
  const since = recorder();
  const r = await apply(entry, snap(), comments, {
    for: "chat",
    ops: [
      { do: "label", item: "#71", add: ["bug"] },
      { do: "assignee", item: "#71", add: ["@me", "hubot"] },
      { do: "milestone", item: "#71", to: "v0.9" },
      { do: "type", item: "#71", to: "bug" },
      { do: "close", item: "#58", reason: "duplicate", duplicateOf: "#66" },
      { do: "parent", item: "#70", to: "#52" },
      { do: "blocked-by", item: "#70", add: ["#49"] },
      { do: "close", item: "app#72" },
      { do: "label", item: "#68", remove: ["dependencies"] },
    ],
  });
  assert.deepEqual(r.refused, []);
  assert.deepEqual(r.failed, []);
  assert.equal(r.undo.length, 9);
  const sent = mutations(since()).map((c) => c.field);
  assert.deepEqual(sent, ["addLabelsToLabelable", "addAssigneesToAssignable", "updateIssue", "updateIssueIssueType", "closeIssue", "addSubIssue", "addBlockedBy", "closePullRequest", "removeLabelsFromLabelable"]);
  const dup = mutations(since()).find((c) => c.field === "closeIssue").input;
  assert.equal(dup.stateReason, "DUPLICATE");
  assert.equal(dup.duplicateIssueId, "I_octo-org/app#66");
  let w = gh.get();
  assert.deepEqual(issueOf(w, 71).labels, ["bug"]);
  assert.deepEqual(issueOf(w, 71).assignees, ["monalisa", "hubot"]);
  assert.equal(issueOf(w, 71).milestone, "v0.9");
  assert.equal(issueOf(w, 71).type, "Bug");
  assert.equal(issueOf(w, 58).state, "CLOSED");
  assert.equal(issueOf(w, 58).duplicateOf, 66);
  assert.equal(issueOf(w, 70).parent, 52);
  assert.deepEqual(issueOf(w, 70).blockedBy, [49]);
  assert.equal(issueOf(w, 72).state, "CLOSED");
  assert.deepEqual(issueOf(w, 68).labels, []);
  const s = snap();
  assert.deepEqual(s.items[K(71)].labels, ["bug"], "the snapshot follows");
  assert.equal(s.items[K(58)].state, "closed");
  const log = new Changes(entry.id).load().list;
  assert.equal(log.length, 9);
  const m = log.find((c) => c.do === "milestone");
  assert.deepEqual([m.from, m.to, m.for, m.by, m.item], [null, "v0.9", "chat", "agent", K(71)]);
  assert.equal(m.what, "milestone none → v0.9");
  assert.ok(m.at);
  // Again: nothing to send.
  const again = await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "label", item: "#71", add: ["bug"] }] });
  assert.equal(again.done[0].unchanged, true);
  assert.equal(again.done[0].what, "label + bug: already so", "what is so already is named");
  // Undo each, newest first.
  const undoSince = recorder();
  for (const id of [...r.undo].reverse()) {
    const u = await undo(entry, snap(), id);
    assert.ok(u.undone, JSON.stringify(u));
  }
  assert.deepEqual(mutations(undoSince()).map((c) => c.field), ["addLabelsToLabelable", "reopenPullRequest", "removeBlockedBy", "removeSubIssue", "reopenIssue", "updateIssueIssueType", "updateIssue", "removeAssigneesFromAssignable", "removeLabelsFromLabelable"]);
  w = gh.get();
  const first = makeWorld();
  for (const n of [71, 58, 70, 72, 68]) {
    const a = issueOf(w, n);
    const b = issueOf(first, n);
    assert.deepEqual([a.state, a.labels, a.assignees, a.milestone, a.type ?? null, a.parent ?? null, a.blockedBy ?? []], [b.state, b.labels, b.assignees, b.milestone, b.type ?? null, b.parent ?? null, b.blockedBy ?? []], `#${n} is as it was`);
  }
  const after = new Changes(entry.id).load().list;
  assert.equal(after.length, 18);
  assert.ok(after.filter((c) => !c.undoOf).every((c) => c.undone));
  const twice = await undo(entry, snap(), r.undo[0]);
  assert.match(twice.refused, /put back already/);
});

test("undo leaves an item that changed since it was sent, and says what it is now", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  const r = await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "milestone", item: "#71", to: "v0.9" }] });
  gh.change((w) => (issueOf(w, 71).milestone = "v1.0"));
  const since = recorder();
  const u = await undo(entry, snap(), r.undo[0]);
  assert.match(u.refused, /no longer what c1 made it/);
  assert.equal(u.now, "v1.0");
  assert.deepEqual(mutations(since()), []);
  assert.equal(issueOf(gh.get(), 71).milestone, "v1.0");
});

test("apply refuses, with why, every change that is not one that can be undone, and sends none of them", async () => {
  setup();
  const { entry, snap } = await openRepos();
  const since = recorder();
  const kinds = ["comment", "new-issue", "sub-issue", "edit", "title", "body", "review", "merge", "delete-branch", "transfer", "delete", "lock", "draft", "convert-draft", "status-update", "rename-repo", ""];
  const r = await apply(entry, snap(), new Comments(), { for: "chat", ops: kinds.map((k) => ({ do: k, item: "#71", text: "hello" })) });
  assert.equal(r.done.length, 0);
  assert.equal(r.refused.length, kinds.length);
  for (const x of r.refused) assert.ok(x.why.length > 10, x.why);
  assert.match(r.refused.find((x) => x.do === "comment").why, /in the person's name/);
  assert.match(r.refused.find((x) => x.do === "merge").why, /cannot be taken back/);
  assert.match(r.refused.find((x) => x.do === "rename-repo").why, /not a change made from here/);
  assert.deepEqual(since(), [], "GitHub was not asked anything");
  for (const d of DIRECT) assert.ok(!kinds.includes(d));
  // What GitHub has no such thing for: refused, and nothing sent.
  const bad = await apply(entry, snap(), new Comments(), {
    for: "chat",
    ops: [
      { do: "label", item: "#71", add: ["no-such-label"] },
      { do: "milestone", item: "#71", to: "v9" },
      { do: "close", item: "#71", reason: "duplicate" },
      { do: "type", item: "#65", to: "Bug" },
      { do: "field", item: "#71", field: "Status", to: "Ready" },
      { do: "label", item: "#999", add: ["bug"] },
    ],
  });
  assert.equal(bad.done.length, 0);
  assert.deepEqual(bad.refused.map((x) => x.op), [0, 1, 2, 3, 4, 5]);
  assert.match(bad.refused[0].why, /making a label is not a change made from here/);
  assert.match(bad.refused[3].why, /does not apply to a pull request/);
  assert.match(bad.refused[4].why, /repos, not a GitHub Project/);
  assert.match(bad.refused[5].why, /not an item of this project/);
  assert.deepEqual(mutations(since()), []);
});

test("apply changes only what the person pointed at: a comment's items and those named in it; at most 5 items from the chat", async () => {
  setup();
  const { entry, snap } = await openRepos();
  const comments = new Comments();
  const since = recorder();
  const none = await apply(entry, snap(), comments, { ops: [{ do: "label", item: "#71", add: ["bug"] }] });
  assert.match(none.refused[0].why, /no "for"/);
  const t = comments.add(entry, snap(), { anchor: { items: [K(62)] }, text: "close the duplicate of this, #66 too", send: true });
  const r = await apply(entry, snap(), comments, {
    for: t.id,
    ops: [
      { do: "label", item: "#62", add: ["docs"] },
      { do: "milestone", item: "#66", to: "v1.0" },
      { do: "label", item: "#64", add: ["docs"] },
    ],
  });
  assert.deepEqual(r.done.map((d) => d.item), [K(62), K(66)], "the comment's item and the one named in it");
  assert.equal(r.refused.length, 1);
  assert.match(r.refused[0].why, /comment 1 does not point at app#64/);
  assert.deepEqual(new Changes(entry.id).load().list.map((c) => c.for), [{ thread: t.id, n: 1 }, { thread: t.id, n: 1 }]);
  const byNumber = await apply(entry, snap(), comments, { for: "comment 1", ops: [{ do: "label", item: "#62", remove: ["docs"] }] });
  assert.equal(byNumber.done.length, 1);
  const draft = comments.add(entry, snap(), { anchor: { items: [K(71)] }, text: "label this", send: false });
  const notSent = await apply(entry, snap(), comments, { for: draft.id, ops: [{ do: "label", item: "#71", add: ["bug"] }] });
  assert.match(notSent.refused[0].why, /has not been sent by the person/);
  comments.resolve(t.id, true);
  const resolved = await apply(entry, snap(), comments, { for: t.id, ops: [{ do: "label", item: "#62", add: ["docs"] }] });
  assert.match(resolved.refused[0].why, /resolved/);
  const six = [71, 70, 69, 66, 62, 61].map((n) => ({ do: "label", item: `#${n}`, add: ["docs"] }));
  assert.equal(CHAT_MAX, 5);
  const tooMany = await apply(entry, snap(), comments, { for: "chat", ops: six });
  assert.equal(tooMany.done.length, 0);
  assert.equal(tooMany.refused.length, 6);
  assert.match(tooMany.refused[0].why, /at most 5 go from the chat/);
  const five = await apply(entry, snap(), comments, { for: "chat", ops: six.slice(0, 5) });
  assert.equal(five.done.length, 5);
  assert.equal(mutations(since()).length, 2 + 1 + 5);
});

test("a group a comment points at becomes its items when it is sent, and stays so", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  const comments = new Comments();
  const kept = comments.add(entry, snap(), { anchor: { items: [], group: { view: "now", who: "me", id: "not-triaged" }, label: "New, not triaged" }, text: "label these", send: false });
  assert.equal(kept.anchor.expandedAt, undefined, "a pending one is not expanded yet");
  const sent = comments.send(kept.id, snap()).thread;
  assert.deepEqual(sent.anchor.items.map((i) => i.key).sort(), [K(40, "octo-org/web"), K(71)].sort());
  assert.ok(sent.anchor.expandedAt);
  const review = comments.add(entry, snap(), { anchor: { items: [], group: { view: "review", rule: "looks-duplicate", items: [K(66), K(58)] } }, text: "close one", send: true });
  assert.deepEqual(review.anchor.items.map((i) => i.key).sort(), [K(58), K(66)].sort());
  const list = comments.add(entry, snap(), { anchor: { items: [], group: { view: "list", by: "milestone", value: "v0.9", show: "issue", filter: { repo: "app" } } }, text: "move these", send: true });
  assert.deepEqual(list.anchor.items.map((i) => i.key).sort(), [K(61), K(62), K(66)].sort());
  const part = comments.add(entry, snap(), { anchor: { items: [K(65)], part: { kind: "check", name: "CI / test (20)" } }, text: "why?", send: true });
  assert.deepEqual(part.anchor.part, { kind: "check", name: "CI / test (20)" });
  assert.throws(() => cleanAnchor(snap(), { items: [K(65), K(64)], part: { kind: "check", name: "x" } }), /a part is of one item/);
  assert.throws(() => cleanAnchor(snap(), { items: ["octo-org/app#999"] }), /not an item/);
  // The items change on GitHub: the comment keeps what it pointed at, and tells how they are now.
  gh.change((w) => Object.assign(issueOf(w, 71), { labels: ["bug"], updatedAt: new Date().toISOString(), title: "tome-md: footnotes" }));
  await sync(entry);
  const again = comments.find(kept.id).thread;
  assert.deepEqual(again.anchor.items.map((i) => i.key).sort(), [K(40, "octo-org/web"), K(71)].sort());
  const told = describeThread(entry, snap(), again, "x");
  assert.equal(told.about, "group");
  assert.deepEqual(told.items.find((i) => i.key === K(71)).now, { title: "tome-md: footnotes", state: "open" });
  assert.deepEqual(expandGroup(snap(), { view: "now", who: "me", id: "not-triaged" }), [K(40, "octo-org/web")]);
});

// ---- a GitHub Project ----

test("a Project opens from its address: its fields, its items with their values, drafts, and the repos it links", async () => {
  setup((w) => (w.scopes = ["repo", "project"]));
  const { entry, r, snap } = await openProject();
  assert.ok(r.syncedAt, JSON.stringify(r));
  assert.equal(entry.title, "Tome skills roadmap");
  assert.deepEqual(entry.linked, ["octo-org/app"]);
  const s = snap();
  assert.equal(s.project.status, "Status");
  assert.deepEqual(s.project.fields.map((f) => `${f.name}:${f.type}`), ["Status:single", "Priority:single", "Iteration:iteration", "Estimate:number"]);
  assert.deepEqual(s.project.fields.find((f) => f.name === "Iteration").iterations.map((i) => [i.title, i.done]), [["Iteration 7", true], ["Iteration 8", false], ["Iteration 9", false]]);
  assert.deepEqual(s.items[K(52)].fields, { Status: "In progress", Priority: "P1", Iteration: "Iteration 8", Estimate: 5 }, "the Title value is not a field");
  assert.equal(s.items[K(52)].projectItem, "PVTI_52");
  const draft = s.items["draft:PVTI_d1"];
  assert.equal(draft.kind, "draft");
  assert.equal(draft.repo, null);
  assert.equal(draft.number, null);
  assert.equal(draft.fields.Status, "Todo");
  assert.equal(draft.fields.Title, undefined);
  assert.deepEqual(s.project.fields.map((f) => f.name), ["Status", "Priority", "Iteration", "Estimate"], "only the fields that hold values");
  assert.equal(s.items[K(44)].archived, true);
  assert.equal(s.items[K(71)].inProject, false, "open in a linked repo, not on the board");
  assert.equal(findItem(s, "draft:PVTI_d1").title, "Homebrew formula: one command installs every skill");
  const sum = summary(entry);
  assert.equal(sum.kind, "project");
  assert.equal(sum.project.url, PROJECT_URL);
  assert.equal(sum.project.status, "Status");
  assert.ok(sum.items.some((i) => i.key === "draft:PVTI_d1"));
  assert.deepEqual(pick(s, { field: "Status=In progress" }).map((x) => x.item.key).sort(), [K(52), K(64)].sort());
  assert.deepEqual(pick(s, { field: "Status=" }).map((x) => x.item.key), [K(49)]);
  assert.ok(!pick(s, {}).some((x) => x.item.key === K(71)), "only what is on the board");
  const found = review(s);
  assert.deepEqual(found.find((f) => f.rule === "no-status").items, [K(49)]);
  const off = found.find((f) => f.rule === "not-on-board").items;
  assert.ok(off.includes(K(71)) && !off.includes(K(52)));
  assert.ok(!off.includes(K(44)), "an archived item is on the Project, not off it");
  assert.ok(!pick(s, {}).some((x) => x.item.key === K(44)), "and out of the views");
  assert.deepEqual(expandGroup(s, { view: "list", by: "field:Status", value: "Ready", show: "all", filter: {} }), [K(61)]);
  const d = await detail(s.items["draft:PVTI_d1"]);
  assert.equal(d.detail.body, "brew install … for every skill at once.");
  const i52 = await detail(s.items[K(52)], { projectId: s.project.id });
  assert.equal(i52.fields.Priority, "P1");
  assert.deepEqual(i52.projects, [{ title: "Tome skills roadmap", number: 7, url: PROJECT_URL }], "with a Project open, the Projects it is in");
});

test("a Project's views: Now and the pull request rules take the board and the pull requests closing an issue on it; new means no Status; List is the board", async () => {
  setup((w) => (w.scopes = ["repo", "project"]));
  const { snap } = await openProject();
  const s = snap();
  assert.equal(s.items[K(65)].inProject, false, "#65 is not on the board; it closes #61, which is");
  const groups = (who) => Object.fromEntries(nowGroups(s, who).map((g) => [g.id, g.items]));
  assert.deepEqual(groups("me"), { "needs-work": [K(65)], "not-triaged": [K(49)] }, "a pull request off the board that closes no board issue (#72, #67, the bot's #68) waits nowhere");
  assert.deepEqual(groups("everyone"), { "needs-work": [K(65), K(64)], "not-triaged": [K(49)] });
  assert.deepEqual(pick(s, { needs: "me" }).map((x) => [x.item.key, x.why]), [[K(65), "needs-work"], [K(49), "not-triaged"]], "items --needs gives the same");
  assert.ok(!pick(s, {}).some((x) => x.item.key === K(65)), "List is the board only");
  assert.deepEqual(expandGroup(s, { view: "now", who: "me", id: "not-triaged" }), [K(49)]);
  assert.match(lineOf(s.items[K(49)], s, "not-triaged"), / · no Status · /, "its line says why");
  const found = review(s);
  const items = (rule) => found.filter((f) => f.rule === rule).flatMap((f) => f.items).sort();
  assert.deepEqual(items("checks-failing"), [K(65)]);
  assert.deepEqual(items("conflicts"), [K(64)]);
  assert.deepEqual(items("ready-to-merge"), [], "#67 is not on the board and closes nothing on it");
  assert.deepEqual(items("from-bot"), []);
  assert.deepEqual(items("no-status"), [K(49)]);
  assert.equal(found.filter((f) => f.rule === "not-triaged").length, 0, "with a Status field, no-status stands for not-triaged");
  assert.deepEqual(items("not-on-board"), [K(54), K(58), K(60), K(66), K(67), K(69), K(70), K(71), K(72)].sort(), "issues; pull requests that close nothing on the board and are not a bot's");
  // A Project without a Status field, and repos, keep the rule of labels, milestone, assignee and type.
  setup((w) => {
    w.scopes = ["repo", "project"];
    const p = w.projects["org:octo-org:7"];
    p.fields = p.fields.filter((f) => f.name !== "Status");
    p.items.push({ id: "PVTI_71", content: { repo: "octo-org/app", number: 71 }, values: { Priority: "P2" } });
  });
  const plain = (await openProject()).snap();
  assert.equal(plain.project.status, null);
  assert.deepEqual(Object.fromEntries(nowGroups(plain, "me").map((g) => [g.id, g.items]))["not-triaged"], [K(71)]);
  assert.deepEqual(review(plain).filter((f) => f.rule === "not-triaged").flatMap((f) => f.items), [K(71)]);
  assert.equal(review(plain).filter((f) => f.rule === "no-status").length, 0);
});

test("a Project's field values, archiving and adding are sent, recorded and undone", async () => {
  const gh = setup((w) => (w.scopes = ["repo", "project"]));
  const { entry, snap } = await openProject();
  const since = recorder();
  const r = await apply(entry, snap(), new Comments(), {
    for: "chat",
    ops: [
      { do: "field", item: "#62", field: "status", to: "ready" },
      { do: "field", item: "#62", field: "Iteration", to: "Iteration 9" },
      { do: "field", item: "#52", field: "Estimate", to: 8 },
      { do: "field", item: "draft:PVTI_d1", field: "Priority", to: null },
      { do: "archive", item: "#64" },
      { do: "add-to-project", item: "#71" },
      { do: "archive", item: "draft:PVTI_d1" },
    ],
  });
  assert.deepEqual(r.refused, []);
  assert.deepEqual(r.failed, []);
  const sent = mutations(since());
  assert.deepEqual(sent.map((c) => c.field), ["updateProjectV2ItemFieldValue", "updateProjectV2ItemFieldValue", "updateProjectV2ItemFieldValue", "clearProjectV2ItemFieldValue", "archiveProjectV2Item", "addProjectV2ItemById", "archiveProjectV2Item"]);
  assert.deepEqual(sent[0].input, { projectId: "PVT_roadmap7", itemId: "PVTI_62", fieldId: "F_status", value: { singleSelectOptionId: "O_ready" } });
  assert.deepEqual(sent[1].input.value, { iterationId: "IT_9" });
  assert.deepEqual(sent[2].input.value, { number: 8 });
  const p = gh.get().projects["org:octo-org:7"];
  const item = (id) => p.items.find((x) => x.id === id);
  assert.equal(item("PVTI_62").values.Status, "Ready");
  assert.equal(item("PVTI_62").values.Iteration, "Iteration 9");
  assert.equal(item("PVTI_52").values.Estimate, 8);
  assert.equal(item("PVTI_d1").values.Priority, undefined);
  assert.equal(item("PVTI_64").archived, true);
  assert.ok(p.items.some((x) => x.content?.number === 71));
  let s = snap();
  assert.equal(s.items[K(62)].fields.Status, "Ready");
  assert.equal(s.items[K(71)].inProject, true);
  const log = new Changes(entry.id).load().list;
  assert.equal(log[0].what, "Status Todo → Ready");
  // Read again: what was archived stays on the Project, archived, and out of Review.
  await sync(entry);
  s = snap();
  assert.equal(s.items["draft:PVTI_d1"].archived, true, "an archived draft is kept");
  assert.equal(s.items[K(64)].archived, true);
  assert.equal(s.items[K(64)].inProject, true);
  assert.ok(!review(s).find((f) => f.rule === "not-on-board").items.includes(K(64)));
  const again = await apply(entry, s, new Comments(), { for: "chat", ops: [{ do: "add-to-project", item: "#64" }] });
  assert.match(again.done[0].what, /archived \(unarchive brings it back\)/);
  const undoSince = recorder();
  for (const id of [...r.undo].reverse()) assert.ok((await undo(entry, snap(), id)).undone);
  assert.deepEqual(mutations(undoSince()).map((c) => c.field), ["unarchiveProjectV2Item", "deleteProjectV2Item", "unarchiveProjectV2Item", "updateProjectV2ItemFieldValue", "updateProjectV2ItemFieldValue", "updateProjectV2ItemFieldValue", "updateProjectV2ItemFieldValue"]);
  const back = gh.get().projects["org:octo-org:7"];
  const first = makeWorld().projects["org:octo-org:7"];
  for (const x of first.items) assert.deepEqual(back.items.find((y) => y.id === x.id).values, x.values, x.id);
  assert.ok(!back.items.some((x) => x.content?.number === 71));
  const bad = await apply(entry, snap(), new Comments(), {
    for: "chat",
    ops: [
      { do: "field", item: "#62", field: "Status", to: "Blocked" },
      { do: "field", item: "#62", field: "Title", to: "x" },
      { do: "field", item: "#71", field: "Status", to: "Ready" },
      { do: "label", item: "draft:PVTI_d1", add: ["bug"] },
    ],
  });
  assert.equal(bad.done.length, 0);
  assert.match(bad.refused[0].why, /no option Blocked \(Todo, In progress, Ready, Done\)/);
  assert.match(bad.refused[1].why, /not set from here/);
  assert.match(bad.refused[2].why, /not in the Project/);
  assert.match(bad.refused[3].why, /does not apply to a draft/);
});

const PROJECT = "org:octo-org:7";
const cardOf = (w, n) => w.projects[PROJECT].items.find((x) => x.content?.number === n);
const changeOf = (entry, id) => new Changes(entry.id).load().list.find((c) => c.id === id);

test("undo in a Project puts back what its own workflows did after the change, seen when it was read again: the Status of a closed issue, an issue closed by Done", async () => {
  const gh = setup((w) => (w.scopes = ["repo", "project"]));
  const { entry, projects, snap } = await openProject();
  const r = await apply(entry, snap(), new Comments(), {
    for: "chat",
    ops: [
      { do: "label", item: "#52", add: ["docs"] },
      { do: "close", item: "#62", reason: "not-planned" },
      { do: "field", item: "#61", field: "Status", to: "Done" },
    ],
  });
  assert.equal(r.undo.length, 3);
  let w = gh.get();
  assert.equal(cardOf(w, 62).values.Status, "Done", "the workflow moved the closed issue's card");
  assert.equal(issueOf(w, 61).state, "CLOSED", "the workflow closed the issue set to Done");
  const [c1, c2, c3] = r.undo;
  assert.deepEqual(changeOf(entry, c2).watch, { half: "status", field: "Status", value: "Todo" }, "what the Status should stay when no workflow acts");
  assert.deepEqual(changeOf(entry, c3).watch, { half: "state", value: "open" });
  assert.equal(changeOf(entry, c2).workflow, undefined, "nothing is said of a workflow before the Project is read again");
  // The read a few seconds later: what each workflow did is kept on the change that it answered.
  const s = await settle(entry, projects, r.undo);
  assert.equal(s.readAgain, "after the Project's own workflows");
  assert.deepEqual(s.workflows, [
    { change: c2, item: K(62), did: "Status Todo → Done" },
    { change: c3, item: K(61), did: "closed it" },
  ]);
  assert.equal(changeOf(entry, c1).workflow, undefined);
  assert.deepEqual([changeOf(entry, c2).workflow.from, changeOf(entry, c2).workflow.to], ["Todo", "Done"]);
  assert.deepEqual([changeOf(entry, c3).workflow.half, changeOf(entry, c3).workflow.from, changeOf(entry, c3).workflow.to], ["state", "open", "closed"]);
  const u2 = await undo(entry, snap(), c2);
  assert.deepEqual(u2.also, ["Status Done → Todo, as it was (the Project had moved it)"]);
  const u3 = await undo(entry, snap(), c3);
  assert.deepEqual(u3.also, ["reopened, as it was (the Project had closed it)"]);
  w = gh.get();
  assert.equal(issueOf(w, 62).state, "OPEN");
  assert.equal(issueOf(w, 62).stateReason, "REOPENED");
  assert.equal(cardOf(w, 62).values.Status, "Todo");
  assert.equal(cardOf(w, 61).values.Status, "Ready");
  assert.equal(issueOf(w, 61).state, "OPEN");
  assert.equal(snap().items[K(62)].fields.Status, "Todo");
  assert.match(changeOf(entry, u3.change).what, /also: reopened/);
  // An undo is a change too: it watches what it left (the Status it put back), and the read after it finds nothing more.
  assert.deepEqual(changeOf(entry, u2.change).watch, { half: "status", field: "Status", value: "Todo" });
  assert.deepEqual(changeOf(entry, u3.change).watch, { half: "state", value: "open" });
  for (const u of [u2, u3]) assert.equal((await settle(entry, projects, [u.change])).workflows, undefined);
});

test("undo leaves the other half alone when no workflow was seen: workflows off and changed by hand later, or never read again", async () => {
  // (a) Workflows off: closing leaves the card; the person moves it to Done by hand later; undo reopens and leaves the card.
  // (b) Workflows off: Status set, the issue stays open; someone closes it on purpose later; undo puts the Status back and leaves it closed.
  const gh = setup((w) => {
    w.scopes = ["repo", "project"];
    w.projects[PROJECT].workflows = { itemClosed: false, autoClose: false };
  });
  const { entry, projects, snap } = await openProject();
  const r = await apply(entry, snap(), new Comments(), {
    for: "chat",
    ops: [
      { do: "close", item: "#62" },
      { do: "field", item: "#61", field: "Status", to: "Done" },
    ],
  });
  let w = gh.get();
  assert.equal(cardOf(w, 62).values.Status, "Todo", "no workflow: the card stays");
  assert.equal(issueOf(w, 61).state, "OPEN", "no workflow: the issue stays open");
  const s = await settle(entry, projects, r.undo);
  assert.equal(s.workflows, undefined, "nothing was done by the Project");
  for (const id of r.undo) assert.equal(changeOf(entry, id).workflow, undefined);
  gh.change((x) => {
    cardOf(x, 62).values.Status = "Done";
    Object.assign(issueOf(x, 61), { state: "CLOSED", stateReason: "COMPLETED", closedAt: new Date().toISOString() });
  });
  await sync(entry, { projects });
  const since = recorder();
  const a = await undo(entry, snap(), r.undo[0]);
  assert.ok(a.undone);
  assert.equal(a.also, undefined);
  const b = await undo(entry, snap(), r.undo[1]);
  assert.ok(b.undone);
  assert.equal(b.also, undefined);
  assert.deepEqual(mutations(since()).map((c) => c.field), ["reopenIssue", "updateProjectV2ItemFieldValue"], "only what was sent is put back");
  w = gh.get();
  assert.equal(issueOf(w, 62).state, "OPEN");
  assert.equal(cardOf(w, 62).values.Status, "Done", "the card the person moved stays where they put it");
  assert.equal(cardOf(w, 61).values.Status, "Ready");
  assert.equal(issueOf(w, 61).state, "CLOSED", "the issue closed on purpose stays closed");
  // Workflows on, but the Project was never read again after the change (the process ended): no record, nothing extra.
  const gh2 = setup((x) => (x.scopes = ["repo", "project"]));
  const two = await openProject();
  const r2 = await apply(two.entry, two.snap(), new Comments(), { for: "chat", ops: [{ do: "close", item: "#62" }] });
  assert.equal(cardOf(gh2.get(), 62).values.Status, "Done");
  const u = await undo(two.entry, two.snap(), r2.undo[0]);
  assert.equal(u.also, undefined);
  assert.equal(cardOf(gh2.get(), 62).values.Status, "Done");
  assert.equal(issueOf(gh2.get(), 62).state, "OPEN");
});

test("in one batch the Project's step goes to the change that it answered, not to one whose own later change covers it", async () => {
  const gh = setup((w) => (w.scopes = ["repo", "project"]));
  const { entry, projects, snap } = await openProject();
  // Closed, then given a Status of the person's choosing: the Status is theirs, nothing to put back on undo of the close.
  const r = await apply(entry, snap(), new Comments(), {
    for: "chat",
    ops: [
      { do: "close", item: "#62", reason: "not-planned" },
      { do: "field", item: "#62", field: "Status", to: "Ready" },
      { do: "field", item: "#61", field: "Status", to: "Done" },
      { do: "close", item: "#61" },
    ],
  });
  assert.deepEqual(r.done.map((d) => Boolean(d.unchanged)), [false, false, false, true], "#61 was closed by its Status already");
  const s = await settle(entry, projects, r.undo);
  assert.deepEqual(s.workflows, [{ change: r.undo[2], item: K(61), did: "closed it" }]);
  assert.equal(cardOf(gh.get(), 62).values.Status, "Ready");
  const u = await undo(entry, snap(), r.undo[0]);
  assert.equal(u.also, undefined);
  assert.equal(cardOf(gh.get(), 62).values.Status, "Ready", "the Status set after the close stays");
});

test("the command's apply reads the Project again before it ends, and keeps what its workflows did; its undo puts that back", async () => {
  const gh = setup((w) => (w.scopes = ["repo", "project"]));
  const { entry } = await openProject();
  const env = { ...process.env, TOME_PROJECT_SETTLE_MS: "0" };
  const cli = (args, input) => spawnSync(process.execPath, [path.join(scripts, "project.mjs"), ...args], { env, input, encoding: "utf8" });
  const a = cli(["apply", entry.id, "-"], JSON.stringify({ for: "chat", ops: [{ do: "close", item: "#62" }] }));
  assert.equal(a.status, 0, a.stderr);
  const out = JSON.parse(a.stdout);
  assert.equal(out.readAgain, "after the Project's own workflows");
  assert.deepEqual(out.workflows, [{ change: out.undo[0], item: K(62), did: "Status Todo → Done" }]);
  assert.equal(changeOf(entry, out.undo[0]).workflow.to, "Done", "kept in the change log by the command's own process");
  const u = cli(["undo", entry.id, out.undo[0]]);
  assert.equal(u.status, 0, u.stderr);
  assert.deepEqual(JSON.parse(u.stdout).also, ["Status Done → Todo, as it was (the Project had moved it)"]);
  assert.equal(cardOf(gh.get(), 62).values.Status, "Todo");
  assert.equal(issueOf(gh.get(), 62).state, "OPEN");
});

test("an archived repo's issues and pull requests are not changed from here, and say so", async () => {
  setup((w) => (w.repos["octo-org/web"].archived = true));
  const { entry, snap } = await openRepos();
  assert.equal(snap().repos["octo-org/web"].archived, true);
  const since = recorder();
  const r = await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "label", item: "web#41", add: ["bug"] }, { do: "close", item: "web#40" }] });
  assert.equal(r.done.length, 0);
  for (const x of r.refused) assert.match(x.why, /octo-org\/web is archived/);
  assert.deepEqual(since(), [], "GitHub was not asked");
});

test("the page reads by itself every 2 minutes, or less often when a sync costs more (about 500 points an hour)", async () => {
  assert.equal(syncEvery({}), 120000);
  assert.equal(syncEvery({ rate: { used: 10 } }), 120000);
  assert.equal(syncEvery({ rate: { used: 28 } }), 201600);
  setup();
  const { entry, projects, snap } = await openRepos(["octo-org/app"]);
  const s = snap();
  s.rate.used = 28;
  const at = Date.parse(s.syncedAt);
  const ctx = { projects, seen: new Map([[entry.id, at]]) };
  fs.writeFileSync(path.join(process.env.TOME_PROJECT_HOME, "data", entry.id, "snapshot.json"), JSON.stringify(s));
  assert.deepEqual(tick(ctx, at + 150000), [], "not yet");
  ctx.seen.set(entry.id, at + 200000);
  assert.deepEqual(tick(ctx, at + 210000), [entry.id], "now");
  while (ctx.running?.size) await new Promise((done) => setTimeout(done, 20));
});

test("without the project scope: one sentence and the command for the person; repos still open", async () => {
  setup();
  const { r, snap, entry } = await openProject();
  assert.equal(r.error.kind, "scope");
  assert.equal(r.error.fix, SCOPE_FIX);
  assert.equal(SCOPE_FIX, "gh auth refresh -s project");
  assert.match(r.error.message, /^Reading a GitHub Project needs the project scope/);
  assert.equal(snap().error.kind, "scope");
  assert.equal(summary(entry).error.fix, "gh auth refresh -s project");
  const repos = await openRepos(["octo-org/app"]);
  assert.ok(repos.r.syncedAt);
  // The command says it too, and runs nothing for the person.
  const since = recorder();
  const cli = spawnSync(process.execPath, [path.join(scripts, "project.mjs"), "sync", entry.id], { env: process.env, encoding: "utf8" });
  assert.equal(cli.status, 1);
  assert.equal(JSON.parse(cli.stdout).run, "gh auth refresh -s project");
  assert.ok(since().every((c) => c.graphql === "query"), "no auth command was run");
});

// ---- the server ----

function req(method, target, body, headers = {}) {
  const url = new URL(target, "http://x");
  const h = { host: "127.0.0.1:4840", ...headers };
  if (method !== "GET" && !("x-tome-project" in headers)) h["x-tome-project"] = "1";
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  return { method, path: decodeURIComponent(url.pathname), query: url.searchParams, headers: h, body: Buffer.from(body === undefined ? "" : JSON.stringify(body)) };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));

test("the server answers for opened projects only, serves only its page, and takes writes only with its header", async () => {
  setup();
  const { entry, snap } = await openRepos();
  const ctx = {};
  const list = json(await handle(ctx, req("GET", "/api/projects")));
  assert.deepEqual(list.projects.map((p) => p.id), [entry.id]);
  assert.equal(list.projects[0].now, 7);
  const p = json(await handle(ctx, req("GET", `/api/project?id=${entry.id}`)));
  assert.equal(p.id, entry.id);
  assert.ok(p.items.length > 10);
  assert.ok(p.review.length > 5);
  assert.deepEqual(json(await handle(ctx, req("GET", `/api/project?id=${entry.id}&rev=${p.rev}`))), { rev: p.rev, same: true });
  const other = await handle(ctx, req("GET", "/api/project?id=0123456789abcdef"));
  assert.equal(other.status, 404);
  assert.equal((await handle(ctx, req("GET", `/api/item?id=0123456789abcdef&key=${encodeURIComponent(K(65))}`))).status, 404);
  const item = json(await handle(ctx, req("GET", `/api/item?id=${entry.id}&key=${encodeURIComponent(K(65))}`)));
  assert.equal(item.detail.checks[0].state, "failure");
  assert.equal((await handle(ctx, req("GET", `/api/item?id=${entry.id}&key=${encodeURIComponent("octo-org/elsewhere#1")}`))).status, 404);
  const noHeader = await handle(ctx, req("POST", `/api/comments?id=${entry.id}`, { op: "new", anchor: null, text: "x" }, { "x-tome-project": null }));
  assert.equal(noHeader.status, 403);
  const foreign = await handle(ctx, req("GET", "/api/projects", undefined, { host: "evil.example" }));
  assert.equal(foreign.status, 403);
  const made = json(await handle(ctx, req("POST", `/api/comments?id=${entry.id}`, { op: "new", anchor: { items: [K(65)], part: { kind: "check", name: "CI / test (20)" } }, text: "why does this fail?", send: true })));
  assert.equal(made.thread.anchor.items[0].key, K(65));
  const took = json(await handle(ctx, req("POST", `/api/comments/take?id=${entry.id}&ms=0`)));
  assert.equal(took.thread.id, made.thread.id);
  assert.equal(took.thread.about, "part");
  const page = await handle(ctx, req("GET", `/p/${entry.id}`));
  assert.equal(page.status, 200);
  assert.match(page.body.toString(), /page\.js/);
  for (const f of ["/page.js", "/page.css", "/words.js"]) assert.equal((await handle(ctx, req("GET", f))).status, 200, f);
  for (const bad of ["/../project.mjs", "/project.mjs", "/page/../store.mjs", "/.env", "/api/nothing"]) assert.equal((await handle(ctx, req("GET", bad))).status, 404, bad);
  // The page's Undo is the person's, and goes through the same checks.
  const r = await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "label", item: "#71", add: ["docs"] }] });
  const u = json(await handle(ctx, req("POST", `/api/undo?id=${entry.id}`, { change: r.undo[0] })));
  assert.ok(u.undone);
  assert.equal(new Changes(entry.id).load().list.at(-1).by, "page");
});

test("without the project scope (gh's default login), repos work fully: show, the page's item, apply and undo never ask about a Project", async () => {
  const gh = setup();
  assert.deepEqual(gh.get().scopes, ["repo"]);
  const { entry, snap } = await openRepos();
  const since = recorder();
  const pr = await detail(snap().items[K(65)]);
  assert.equal(pr.detail.checks[0].state, "failure");
  assert.equal(pr.projects, undefined, "no Project is asked about");
  const cli = (args, input) => spawnSync(process.execPath, [path.join(scripts, "project.mjs"), ...args], { env: process.env, input, encoding: "utf8" });
  const shown = cli(["show", entry.id, "#62"]);
  assert.equal(shown.status, 0, shown.stderr);
  assert.equal(JSON.parse(shown.stdout).key, K(62));
  const ctx = {};
  const item = await handle(ctx, req("GET", `/api/item?id=${entry.id}&key=${encodeURIComponent(K(71))}`));
  assert.equal(item.status, 200, item.body.toString());
  assert.equal(json(item).detail.body, "Footnotes like [^1] show as text.");
  const r = await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "label", item: "#71", add: ["bug"] }, { do: "close", item: "#70" }] });
  assert.deepEqual([r.done.length, r.failed, r.refused], [2, [], []], JSON.stringify(r));
  assert.deepEqual(issueOf(gh.get(), 71).labels, ["bug"]);
  const u = json(await handle(ctx, req("POST", `/api/undo?id=${entry.id}`, { change: r.undo[0] })));
  assert.ok(u.undone, JSON.stringify(u));
  assert.ok((await undo(entry, snap(), r.undo[1])).undone);
  assert.deepEqual(issueOf(gh.get(), 71).labels, []);
  assert.equal(issueOf(gh.get(), 70).state, "OPEN");
  const a = cli(["apply", entry.id, "-"], JSON.stringify({ for: "chat", ops: [{ do: "label", item: "#71", add: ["docs"] }] }));
  assert.equal(a.status, 0, a.stderr);
  const done = JSON.parse(a.stdout);
  assert.equal(done.done[0].what, "label + docs");
  const back = cli(["undo", entry.id, done.undo[0]]);
  assert.equal(back.status, 0, back.stderr);
  assert.deepEqual(issueOf(gh.get(), 71).labels, []);
  const asked = since().filter((c) => c.graphql);
  assert.ok(asked.length > 8);
  assert.deepEqual(asked.filter((c) => c.project), [], "no query named a Project's object");
});

test("the page's Undo in a Project reads it again after, as the command does", async () => {
  setup((w) => (w.scopes = ["repo", "project"]));
  const { entry, projects, snap } = await openProject();
  const r = await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "close", item: "#62" }] });
  await settle(entry, projects, r.undo);
  const ctx = { projects };
  const u = json(await handle(ctx, req("POST", `/api/undo?id=${entry.id}`, { change: r.undo[0] })));
  assert.deepEqual(u.also, ["Status Done → Todo, as it was (the Project had moved it)"]);
  assert.equal(ctx.settling.size, 1, "the read again runs on after the answer");
  await Promise.all([...ctx.settling]);
  assert.equal(snap().items[K(62)].fields.Status, "Todo");
  assert.equal(snap().items[K(62)].state, "open");
});

test("nothing but the changes that can be undone was ever sent to the fake GitHub", () => {
  const sent = mutations(calls());
  assert.ok(sent.length > 20);
  for (const c of sent) assert.ok(DIRECT_MUTATIONS.has(c.field), c.field);
});

// ---- the page's words ----

test("the page has every word it shows in Chinese and Japanese", async () => {
  const page = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  const keys = new Set([...page.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`)));
  assert.ok(keys.size > 150, `${keys.size} words`);
  const { tables } = await import(path.join(scripts, "page/words.js"));
  for (const lang of ["zh", "ja"]) {
    const missing = [...keys].filter((k) => typeof tables[lang][k] !== "string" || !tables[lang][k].trim());
    assert.deepEqual(missing, [], `${lang} lacks these`);
    const unused = Object.keys(tables[lang]).filter((k) => !keys.has(k));
    assert.deepEqual(unused, [], `${lang} has words the page no longer asks for`);
    for (const k of keys) {
      const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      assert.deepEqual(holes(tables[lang][k]), holes(k), `${lang}: ${k}`);
    }
  }
  assert.ok(!/(?<!function )\bt\(\s*[`a-z]/.test(page), "no word is built from a template");
  void ALL_RULES;
  void Fail;
});
