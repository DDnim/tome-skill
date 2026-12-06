// The Board and the Tree of the tome-project skill against the fake gh: the
// columns worked out from the facts in repos (and what is Done lately), a
// GitHub Project's columns as its Status or another single-select field, the
// cards whose Status is behind the facts (`column-behind`), the sub-issues as
// they nest with their progress and a parent in another repo, a comment on a
// column or on a parent becoming its items, the two commands and the page's
// routes.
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
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-project-board-")));
const LOG = path.join(tmp, "gh.log");
process.env.TOME_PROJECT_GH = path.join(dir, "fake-gh.mjs");
process.env.FAKE_GH_LOG = LOG;
process.env.TOME_PROJECT_HOME = path.join(tmp, "home-0");
process.env.TOME_PROJECT_SETTLE_MS = "0";

const { parseSpec, Projects, loadSnapshot, Fail } = await import(path.join(scripts, "store.mjs"));
const { sync } = await import(path.join(scripts, "sync.mjs"));
const { board, tree, review, pick, expandGroup, nowItems, optionFor, behindOf, BOARD_STAGES, ALL_RULES } = await import(path.join(scripts, "views.mjs"));
const { apply } = await import(path.join(scripts, "apply.mjs"));
const { Comments, cleanAnchor, describeThread } = await import(path.join(scripts, "comments.mjs"));
const { handle } = await import(path.join(scripts, "project.mjs"));

const REPOS = ["octo-org/app", "octo-org/web"];
const PROJECT_URL = "https://github.com/orgs/octo-org/projects/7";
const K = (n, repo = "octo-org/app") => `${repo}#${n}`;
const DAY = 24 * 3600 * 1000;
const agoIso = (days) => new Date(Date.now() - days * DAY).toISOString();
const openIssue = (number, title, days, extra = {}) => ({ number, title, state: "OPEN", author: "monalisa", createdAt: agoIso(days + 1), updatedAt: agoIso(days), labels: [], assignees: [], milestone: null, type: null, parent: null, blockedBy: [], body: "", thread: [], ...extra });
const closedIssue = (number, title, days, extra = {}) => ({ ...openIssue(number, title, days), state: "CLOSED", stateReason: "COMPLETED", closedAt: agoIso(days), ...extra });
const openPull = (number, title, days, extra = {}) => ({ number, title, state: "OPEN", isDraft: false, author: "monalisa", createdAt: agoIso(days + 1), updatedAt: agoIso(days), labels: [], assignees: [], milestone: null, base: "main", head: `topic-${number}`, files: [], mergeable: "MERGEABLE", reviewDecision: null, reviewRequests: [], reviews: [], threads: [], closes: [], checks: [], body: "", thread: [], ...extra });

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
}
async function openRepos(words = REPOS) {
  const projects = new Projects();
  const entry = projects.add(parseSpec(words));
  await sync(entry, { projects });
  return { entry, snap: () => loadSnapshot(entry.id) };
}
async function openProject() {
  const projects = new Projects();
  const entry = projects.add(parseSpec([PROJECT_URL]));
  await sync(entry, { projects });
  return { entry: projects.get(entry.id), snap: () => loadSnapshot(entry.id) };
}
function req(method, target) {
  const url = new URL(target, "http://x");
  return { method, path: decodeURIComponent(url.pathname), query: url.searchParams, headers: { host: "127.0.0.1:4840" }, body: Buffer.from("") };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));
const cli = (...args) => spawnSync(process.execPath, [path.join(scripts, "project.mjs"), ...args], { env: process.env, encoding: "utf8" });

/** A card as a word: its key, and the pull requests on it after a "+". */
const cardWord = (c) => [c.key, ...c.prs].join("+");
const columnsOf = (b) => Object.fromEntries(b.columns.map((c) => [String(c.value), c.cards.map(cardWord).sort()]));
/** Every open item on a Board, as many times as it is there: on a card of its own, or on an issue's card. */
const openOnBoard = (s, b) => b.columns.flatMap((c) => c.cards.flatMap((x) => [x.key, ...x.prs])).filter((k) => s.items[k].state === "open");

/**
 * Repos with more to place: an issue with no label that an open pull request
 * closes (#80 ← #81), one whose only pull request is a draft (web#45 ←
 * web#46), one closed 20 days ago and touched since (#82), and sub-issues: #87
 * under #54 (under #52), #88 under web#41, #89 under an issue of a repo this
 * world does not hold (octo-org/docs#7).
 */
const boardWorld = (w) => {
  const app = w.repos["octo-org/app"];
  const web = w.repos["octo-org/web"];
  app.issues.push(
    openIssue(80, "tome-sheet: paste from a web page", 1),
    closedIssue(82, "tome-video: a still of the first frame", 20, { updatedAt: agoIso(1) }),
    openIssue(87, "tome-project: a parent's progress", 1, { parent: 54, labels: ["enhancement"] }),
    openIssue(88, "tome-board: a board's own background", 2, { parent: "octo-org/web#41" }),
    openIssue(89, "docs: the chapter on boards", 3, { parent: { repo: "octo-org/docs", number: 7, title: "Docs: the big rewrite" }, labels: ["docs"] }),
  );
  app.pulls.push(openPull(81, "tome-sheet: paste HTML tables", 0.5, { closes: [80] }));
  web.issues.push(openIssue(45, "Board: a column's menu", 1));
  web.pulls.push(openPull(46, "Board: the column's menu", 0.5, { isDraft: true, closes: [45] }));
};

/**
 * The Project with cards behind the facts and some not: #83 closed and In
 * progress, #63 merged and Todo, #84 closed unmerged and Ready, #85 Todo with
 * only the draft #86 (on the board, Todo) closing it, #88 closed 2 minutes
 * ago and #89 10 minutes ago (both In progress), #90 closed with no Status,
 * #91 closed and Done; besides #62 (Todo, closed by the open #64) and #61
 * (Ready, further along than its open pull request).
 */
const behindWorld = (w) => {
  w.scopes = ["repo", "project"];
  const app = w.repos["octo-org/app"];
  const minutes = (m) => new Date(Date.now() - m * 60000).toISOString();
  app.issues.push(
    closedIssue(83, "tome-md: a table of contents", 2, { assignees: ["octocat"] }),
    openIssue(85, "tome-sheet: freeze a column", 1, { labels: ["enhancement"] }),
    closedIssue(88, "tome-board: snap to the grid", 0, { closedAt: minutes(2), updatedAt: minutes(2) }),
    closedIssue(89, "tome-board: undo a delete", 0, { closedAt: minutes(10), updatedAt: minutes(10) }),
    closedIssue(90, "tome-video: the voice's speed", 3),
    closedIssue(91, "tome-slides: a speaker's clock", 5),
  );
  app.pulls.push(
    { ...openPull(84, "tome-md: print styles", 1), state: "CLOSED", closedAt: agoIso(1) },
    openPull(86, "tome-sheet: frozen columns", 0.5, { isDraft: true, closes: [85] }),
  );
  const p = w.projects["org:octo-org:7"];
  p.items.push(
    { id: "PVTI_83", content: { repo: "octo-org/app", number: 83 }, values: { Status: "In progress", Priority: "P2" } },
    { id: "PVTI_63", content: { repo: "octo-org/app", number: 63 }, values: { Status: "Todo" } },
    { id: "PVTI_84", content: { repo: "octo-org/app", number: 84 }, values: { Status: "Ready" } },
    { id: "PVTI_85", content: { repo: "octo-org/app", number: 85 }, values: { Status: "Todo", Priority: "P1" } },
    { id: "PVTI_86", content: { repo: "octo-org/app", number: 86 }, values: { Status: "Todo" } },
    { id: "PVTI_88", content: { repo: "octo-org/app", number: 88 }, values: { Status: "In progress" } },
    { id: "PVTI_89", content: { repo: "octo-org/app", number: 89 }, values: { Status: "In progress" } },
    { id: "PVTI_90", content: { repo: "octo-org/app", number: 90 }, values: {} },
    { id: "PVTI_91", content: { repo: "octo-org/app", number: 91 }, values: { Status: "Done" } },
  );
};
/** Renames the Project's Status options (and the values on its items) by `names`; one left out keeps its name. */
const renameStatus = (names) => (w) => {
  const p = w.projects["org:octo-org:7"];
  for (const o of p.fields.find((f) => f.name === "Status").options) o.name = names[o.name] ?? o.name;
  for (const it of p.items) if (it.values?.Status) it.values.Status = names[it.values.Status] ?? it.values.Status;
};
const moves = (s) => (review(s).find((f) => f.rule === "column-behind")?.moves ?? []).map((m) => `${m.item.split("#")[1]} ${m.from} → ${m.to}`).sort();

// ---- the Board ----

test("the Board in repos: a column a stage worked out from the facts, the furthest along first; a pull request on the issue it closes", async () => {
  setup(boardWorld);
  const { snap } = await openRepos();
  const s = snap();
  const b = board(s);
  assert.deepEqual(b.by, { kind: "stage" });
  assert.deepEqual(b.bys, [{ kind: "stage" }], "repos have no field to make columns of");
  assert.deepEqual(b.columns.map((c) => c.value), BOARD_STAGES);
  const cols = columnsOf(b);
  assert.deepEqual(cols.triage, [K(71), K(40, "octo-org/web"), K(88)].sort(), "no label, milestone, assignee or type, and no pull request");
  assert.deepEqual(cols.todo, [K(70), K(41, "octo-org/web"), K(66), K(49), K(44), K(87), K(89)].sort(), "triaged, nobody on it, no pull request");
  assert.deepEqual(cols["in progress"], [K(54), K(52), K(42, "octo-org/web"), K(58), K(60), K(69), `${K(45, "octo-org/web")}+${K(46, "octo-org/web")}`].sort(), "assigned, a draft, or an issue only a draft closes");
  assert.deepEqual(cols["in review"], [`${K(62)}+${K(64)}`, K(72), `${K(61)}+${K(65)}`, K(67), K(68), `${K(80)}+${K(81)}`].sort(), "#80 has no label but an open pull request closes it: in review, not triage");
  // Done: the last 14 days, folded; #82 was closed 20 days ago (touched since).
  const done = b.columns.find((c) => c.value === "done");
  assert.equal(done.folded, true);
  assert.deepEqual(done.cards.map(cardWord), [K(63), K(53)], "newest done first");
  assert.ok(!done.cards.some((c) => c.key === K(82)));
  assert.deepEqual(done.items, [], "nothing in Done is open");
  // Each open item exactly once, and the same as items (List) gives.
  const once = openOnBoard(s, b);
  assert.equal(new Set(once).size, once.length, "no item twice");
  assert.deepEqual([...once].sort(), pick(s, {}).map((x) => x.item.key).sort());
  assert.equal(b.total.open, pick(s, {}).length);
  // A filter: what `items` takes.
  assert.deepEqual(columnsOf(board(s, { repo: "web" })), { triage: [K(40, "octo-org/web")], todo: [K(41, "octo-org/web")], "in progress": [K(42, "octo-org/web"), `${K(45, "octo-org/web")}+${K(46, "octo-org/web")}`].sort(), "in review": [], done: [] });
  assert.deepEqual(columnsOf(board(s, { label: "bug", kind: "issue" }))["in review"], [K(61), K(62)], "the pull requests are not bugs: the issues alone");
  assert.throws(() => board(s, { columns: "Status" }), (e) => e instanceof Fail && /repos have none/.test(e.message));
  assert.deepEqual(board(s, { columns: "STAGE" }).by, { kind: "stage" });
});

test("the Board in a Project: a column an option of its Status in order, No Status first; another single-select field; the stages", async () => {
  setup((w) => (w.scopes = ["repo", "project"]));
  const { snap } = await openProject();
  const s = snap();
  const b = board(s);
  assert.deepEqual(b.by, { kind: "field", field: "Status" });
  assert.deepEqual(b.bys, [{ kind: "stage" }, { kind: "field", field: "Status" }, { kind: "field", field: "Priority" }]);
  assert.deepEqual(b.columns.map((c) => c.value), [null, "Todo", "In progress", "Ready", "Done"]);
  assert.deepEqual(columnsOf(b), { null: [K(49)], Todo: [K(62), "draft:PVTI_d1"].sort(), "In progress": [K(52), K(64)].sort(), Ready: [`${K(61)}+${K(65)}`], Done: [] }, "#65 is off the board and closes #61: on its card; #64 is on the board: a card of its own");
  assert.deepEqual(b.columns.map((c) => c.color ?? null), [null, "GRAY", "YELLOW", "BLUE", "GREEN"]);
  assert.ok(!b.columns.some((c) => c.folded), "an empty Done is not folded");
  const once = openOnBoard(s, b);
  assert.equal(new Set(once).size, once.length);
  assert.deepEqual([...once].sort(), nowItems(s).filter((i) => i.state === "open").map((i) => i.key).sort(), "the board's open items and the pull request closing one of them");
  assert.equal(b.columns.find((c) => c.value === "Todo").cards.find((c) => c.key === K(62)).behind.to, "In progress");
  // By another field: its options (no Status column), the open items.
  const prio = board(s, { columns: "priority" });
  assert.deepEqual(prio.by, { kind: "field", field: "Priority" });
  assert.deepEqual(columnsOf(prio), { P1: [K(52), `${K(61)}+${K(65)}`].sort(), P2: [K(62), K(64)].sort(), P3: [K(49), "draft:PVTI_d1"].sort() });
  assert.ok(prio.columns.every((c) => c.cards.every((x) => !x.behind)), "behind is the Status's");
  // The stages from the facts, in a Project too.
  const stages = board(s, { columns: "stage" });
  assert.deepEqual(columnsOf(stages)["in review"], [`${K(62)}+${K(64)}`, `${K(61)}+${K(65)}`].sort());
  assert.deepEqual(columnsOf(stages).triage, ["draft:PVTI_d1"], "a draft nobody has is triage");
  assert.deepEqual(columnsOf(stages).todo, [K(49)], "#49 has a label: todo, whatever its Status");
  assert.throws(() => board(s, { columns: "Iteration" }), /single-select field "Iteration".*stage, or one of Status, Priority/);
  // A Project without Status: the stages by default.
  setup((w) => {
    w.scopes = ["repo", "project"];
    const p = w.projects["org:octo-org:7"];
    p.fields = p.fields.filter((f) => f.name !== "Status");
  });
  const plain = (await openProject()).snap();
  assert.deepEqual(board(plain).by, { kind: "stage" });
  assert.deepEqual(board(plain).bys, [{ kind: "stage" }, { kind: "field", field: "Priority" }]);
});

test("the Board by Status shows the closed cards too; the last option is folded when everything in it is closed", async () => {
  setup(behindWorld);
  const { snap } = await openProject();
  const s = snap();
  const b = board(s);
  const done = b.columns.find((c) => c.value === "Done");
  assert.deepEqual(done.cards.map(cardWord), [K(91)]);
  assert.equal(done.folded, true, "all closed: folded");
  assert.deepEqual(done.items, []);
  assert.ok(columnsOf(b)["In progress"].includes(K(83)), "a closed card where its Status is");
  assert.ok(columnsOf(b).null.includes(K(90)), "a closed card with no Status: No Status");
  assert.ok(!columnsOf(board(s, { columns: "Priority" })).P2.includes(K(83)), "by another field, the open ones");
  assert.equal(b.total.behind, 7);
  const behind = Object.fromEntries(b.columns.flatMap((c) => c.cards.filter((x) => x.behind).map((x) => [x.key.split("#")[1], x.behind.to])));
  assert.deepEqual(behind, { 62: "In progress", 83: "Done", 63: "Done", 84: "Done", 85: "In progress", 86: "In progress", 89: "Done" });
});

// ---- column-behind ----

test("column-behind: a card whose Status is behind what happened, each with from, to and why; never ahead, never just closed, never no Status", async () => {
  setup(behindWorld);
  const { snap } = await openProject();
  const s = snap();
  const f = review(s).find((x) => x.rule === "column-behind");
  assert.equal(f.group, "project");
  assert.equal(f.field, "Status");
  assert.deepEqual(moves(s), ["62 Todo → In progress", "63 Todo → Done", "83 In progress → Done", "84 Ready → Done", "85 Todo → In progress", "86 Todo → In progress", "89 In progress → Done"].sort());
  const why = Object.fromEntries(f.moves.map((m) => [m.item.split("#")[1], m.why]));
  assert.match(why[83], /^closed 2d ago$/);
  assert.match(why[63], /^merged 2d ago$/);
  assert.match(why[84], /^closed without merging 24h ago$/);
  assert.match(why[62], /^pull request #64 is open, ready for review$/, "no option for review: progress's");
  assert.match(why[85], /^only a draft pull request: #86$/);
  assert.match(why[86], /^a draft pull request$/);
  assert.deepEqual([...f.items].sort(), f.moves.map((m) => m.item).sort());
  assert.match(f.detail, /app#83 In progress → Done: closed 2d ago/);
  for (const k of [61, 88, 90, 49, 52, 64]) assert.ok(!f.items.includes(K(k)), `#${k} is not behind`);
  // #61 is Ready, further along than its open pull request; #88 was closed 2 minutes ago; #90 and #49 have no Status.
  assert.deepEqual(review(s).find((x) => x.rule === "no-status").items, [K(49)], "no Status is no-status's, not repeated");
  // Each move is an apply of the field kind.
  for (const m of f.moves) assert.ok(s.project.fields.find((x) => x.name === f.field).options.some((o) => o.name === m.to));
  assert.ok(ALL_RULES.includes("column-behind"));
  // Repos and a Project without Status: no such rule.
  setup(boardWorld);
  assert.equal(review((await openRepos()).snap()).filter((x) => x.rule === "column-behind").length, 0);
  // Ten minutes later, #88 too.
  assert.ok(behindOf(s, Date.now() + 10 * 60000).has(K(88)));
});

test("column-behind with a review option, with names it cannot read, and in Chinese and Japanese", async () => {
  // A review option: a ready pull request goes there.
  setup((w) => {
    behindWorld(w);
    renameStatus({ Ready: "In review" })(w);
  });
  const s = (await openProject()).snap();
  assert.deepEqual(moves(s), ["62 Todo → In review", "63 Todo → Done", "64 In progress → In review", "83 In progress → Done", "84 In review → Done", "85 Todo → In progress", "86 Todo → In progress", "89 In progress → Done"].sort());
  assert.ok(!moves(s).some((m) => m.startsWith("61 ")), "#61 is In review already");
  // Names that say nothing of done, review or progress: nothing is guessed.
  setup((w) => {
    behindWorld(w);
    renameStatus({ Todo: "Inbox", "In progress": "Building", Ready: "Waiting", Done: "Gone" })(w);
  });
  const odd = (await openProject()).snap();
  assert.deepEqual(moves(odd), []);
  assert.equal(review(odd).filter((x) => x.rule === "column-behind").length, 0, "no finding at all");
  // Chinese.
  setup((w) => {
    behindWorld(w);
    renameStatus({ Todo: "待办", "In progress": "进行中", Ready: "评审中", Done: "已完成" })(w);
  });
  assert.deepEqual(moves((await openProject()).snap()), ["62 待办 → 评审中", "63 待办 → 已完成", "64 进行中 → 评审中", "83 进行中 → 已完成", "84 评审中 → 已完成", "85 待办 → 进行中", "86 待办 → 进行中", "89 进行中 → 已完成"].sort());
  // Japanese: 未着手 is not started, not progress.
  setup((w) => {
    behindWorld(w);
    renameStatus({ Todo: "未着手", "In progress": "作業中", Ready: "レビュー待ち", Done: "完了" })(w);
  });
  assert.deepEqual(moves((await openProject()).snap()), ["62 未着手 → レビュー待ち", "63 未着手 → 完了", "64 作業中 → レビュー待ち", "83 作業中 → 完了", "84 レビュー待ち → 完了", "85 未着手 → 作業中", "86 未着手 → 作業中", "89 作業中 → 完了"].sort());
  // The names, case and words that say not.
  const opts = (...names) => names.map((name) => ({ name }));
  assert.equal(optionFor(opts("Backlog", "IN PROGRESS", "Code Review", "DONE"), "review"), "Code Review");
  assert.equal(optionFor(opts("Backlog", "Doing", "Shipped"), "review"), "Doing", "no review option: progress's");
  assert.equal(optionFor(opts("Todo", "Preview", "In review", "Done"), "review"), "In review", "Preview is not a review");
  assert.equal(optionFor(opts("Todo", "Preview", "Doing", "Done"), "review"), "Doing");
  assert.equal(optionFor(opts("Todo", "CodeReview", "Done"), "review"), "CodeReview");
  assert.equal(optionFor(opts("未完了", "完了"), "done"), "完了");
  assert.equal(optionFor(opts("未完成", "已完成"), "done"), "已完成");
  assert.equal(optionFor(opts("Not started", "WIP"), "progress"), "WIP");
  assert.equal(optionFor(opts("Todo", "Ready"), "done"), null);
});

// ---- the Tree ----

test("the Tree: sub-issues under their parent with its progress, a parent in another repo, the closed ones folded, those with no family last", async () => {
  setup(boardWorld);
  const { snap } = await openRepos();
  const s = snap();
  assert.equal(s.items[K(88)].parentTitle, "Board: cards jump after a drag", "the parent's title is read with the issue");
  const t = tree(s);
  const row = (k) => t.rows.find((r) => r.key === k);
  const line = (r) => `${"  ".repeat(r.depth)}${r.key}${r.external ? " (external)" : ""}`;
  assert.deepEqual(t.rows.slice(0, 7).map(line), [
    K(52),
    `  ${K(54)}`,
    `    ${K(87)}`,
    K(41, "octo-org/web"),
    `  ${K(88)}`,
    "octo-org/docs#7 (external)",
    `  ${K(89)}`,
  ]);
  assert.deepEqual(row(K(52)).progress, { completed: 1, total: 2 }, "GitHub's own count");
  assert.deepEqual(row(K(52)).closed, [K(53)], "the closed sub-issue, folded under it");
  assert.deepEqual(row(K(54)).progress, { completed: 0, total: 1 });
  assert.deepEqual(row(K(41, "octo-org/web")).progress, { completed: 0, total: 1 }, "a sub-issue of another repo");
  assert.deepEqual(row("octo-org/docs#7"), { key: "octo-org/docs#7", depth: 0, parent: null, context: true, kids: 1, closed: [], progress: null, external: true, title: "Docs: the big rewrite", url: "https://github.com/octo-org/docs/issues/7", repo: "octo-org/docs", number: 7 });
  // The rest have no parent and no sub-issues: after, newest change first; every open item once.
  const rest = t.rows.slice(7);
  assert.ok(rest.every((r) => r.depth === 0 && !r.kids && !r.external));
  assert.ok(rest.every((r, n) => n === 0 || s.items[rest[n - 1].key].updatedAt >= s.items[r.key].updatedAt));
  const open = t.rows.filter((r) => !r.external && s.items[r.key].state === "open").map((r) => r.key);
  assert.equal(new Set(open).size, open.length);
  assert.deepEqual(open.sort(), pick(s, {}).map((x) => x.item.key).sort(), "the same items as items gives");
  assert.equal(t.total.open, pick(s, {}).length);
  assert.equal(t.total.parents, 4);
  // A parent's group: it and the open items under it.
  assert.deepEqual(row(K(52)).items, [K(52), K(54), K(87)]);
  assert.deepEqual(row(K(54)).items, [K(54), K(87)]);
  // A filter: what passes, with its parents all the way up (context).
  const f = tree(s, { text: "parent's progress" });
  assert.deepEqual(f.rows.map((r) => [r.key, r.depth, r.context]), [[K(52), 0, true], [K(54), 1, true], [K(87), 2, false]]);
  assert.deepEqual(f.rows[0].closed, [], "#53 does not pass the filter");
  assert.equal(f.total.open, 1);
  assert.deepEqual(tree(s, { label: "docs" }).rows.map((r) => r.key), ["octo-org/docs#7", K(89), K(44)]);
  // Only app opened: web#41 is not in this project, a row of its own with its number and title.
  setup(boardWorld);
  const app = (await openRepos(["octo-org/app"])).snap();
  const ext = tree(app).rows.find((r) => r.key === K(41, "octo-org/web"));
  assert.equal(ext.external, true);
  assert.equal(ext.title, "Board: cards jump after a drag");
  assert.equal(ext.url, "https://github.com/octo-org/web/issues/41");
  assert.equal(ext.items, undefined, "not one to comment on");
});

test("the Tree of a Project: its board's items; a parent off the board is not in this project", async () => {
  setup((w) => {
    w.scopes = ["repo", "project"];
    w.repos["octo-org/app"].issues.find((i) => i.number === 61).parent = 52;
    w.projects["org:octo-org:7"].items.push({ id: "PVTI_54", content: { repo: "octo-org/app", number: 54 }, values: { Status: "Todo" } });
  });
  const s = (await openProject()).snap();
  const t = tree(s);
  assert.deepEqual(t.rows.slice(0, 3).map((r) => [r.key, r.depth]), [[K(52), 0], [K(54), 1], [K(61), 1]]);
  assert.deepEqual(t.rows[0].progress, { completed: 1, total: 3 });
  assert.deepEqual(t.rows[0].closed, [], "#53 is not on the board");
  assert.ok(!t.rows.some((r) => r.key === K(65)), "a pull request off the board is not List's");
  setup((w) => {
    w.scopes = ["repo", "project"];
    w.repos["octo-org/app"].issues.find((i) => i.number === 61).parent = 54;
  });
  const off = tree((await openProject()).snap());
  assert.deepEqual(off.rows.find((r) => r.key === K(54)), { key: K(54), depth: 0, parent: null, context: true, kids: 1, closed: [], progress: null, external: true, title: "tome-project: comments on a group", url: "https://github.com/octo-org/app/issues/54", repo: "octo-org/app", number: 54 }, "in a linked repo, off the board: not in this project");
});

// ---- comments on a column and on a parent ----

test("a comment on a column or on a parent becomes its open items when sent, and apply changes only those", async () => {
  setup(boardWorld);
  const { entry, snap } = await openRepos();
  const comments = new Comments();
  const col = comments.add(entry, snap(), { anchor: { items: [], group: { view: "board", by: "stage", value: "in review", filter: {} }, label: "In review · 9 open" }, text: "who reviews these?", send: true });
  assert.deepEqual(col.anchor.items.map((i) => i.key).sort(), [K(62), K(64), K(72), K(61), K(65), K(67), K(68), K(80), K(81)].sort(), "the cards and the pull requests on them");
  assert.equal(describeThread(entry, snap(), col, "x").about, "group");
  const r = await apply(entry, snap(), comments, { for: col.id, ops: [{ do: "label", item: "#80", add: ["enhancement"] }, { do: "label", item: "#70", add: ["enhancement"] }] });
  assert.deepEqual(r.done.map((d) => d.item), [K(80)]);
  assert.deepEqual(r.waiting.map((x) => x.item), [K(70)]);
  assert.match(r.waiting[0].why, /does not point at/);
  const web = comments.add(entry, snap(), { anchor: { items: [], group: { view: "board", by: "stage", value: "in progress", filter: { repo: "web" } } }, text: "later", send: false });
  assert.equal(web.anchor.expandedAt, undefined, "pending: still the column");
  assert.deepEqual(comments.send(web.id, snap()).thread.anchor.items.map((i) => i.key).sort(), [K(42, "octo-org/web"), K(45, "octo-org/web"), K(46, "octo-org/web")].sort());
  assert.deepEqual(expandGroup(snap(), { view: "board", by: "stage", value: "done", filter: {} }), [], "Done holds nothing open");
  assert.deepEqual(expandGroup(snap(), { view: "board", by: "Gone", value: "x" }), [], "columns that are gone: nothing");
  const parent = comments.add(entry, snap(), { anchor: { items: [], group: { view: "tree", parent: K(52), filter: {} }, label: "#52 and under it · 3 open" }, text: "split these", send: true });
  assert.deepEqual(parent.anchor.items.map((i) => i.key), [K(52), K(54), K(87)]);
  const r2 = await apply(entry, snap(), comments, { for: parent.id, ops: [{ do: "label", item: "#87", add: ["docs"] }, { do: "label", item: "#88", add: ["docs"] }] });
  assert.deepEqual(r2.done.map((d) => d.item), [K(87)]);
  assert.deepEqual(r2.waiting.map((x) => x.item), [K(88)], "not under it: proposed, not sent");
  assert.deepEqual(expandGroup(snap(), { view: "tree", parent: "octo-org/docs#7" }), [], "a parent not in this project: nothing to point at");
  assert.deepEqual(expandGroup(snap(), { view: "tree", parent: K(52), filter: { text: "parent's progress" } }), [K(52), K(54), K(87)]);
  for (const bad of [{ view: "board", value: "todo" }, { view: "board", by: "stage" }, { view: "tree" }, { view: "tree", parent: 52 }]) assert.throws(() => cleanAnchor(snap(), { items: [], group: bad }), /anchor\.group/, JSON.stringify(bad));
  // In a Project, a column of its Status.
  setup(behindWorld);
  const p = await openProject();
  const todo = new Comments().add(p.entry, p.snap(), { anchor: { items: [], group: { view: "board", by: "Status", value: "Todo", filter: {} } }, text: "move these", send: true });
  assert.deepEqual(todo.anchor.items.map((i) => i.key).sort(), [K(62), K(85), K(86), "draft:PVTI_d1"].sort(), "its open items: not the merged #63");
  assert.deepEqual(expandGroup(p.snap(), { view: "board", by: "Status", value: null, filter: {} }), [K(49)], "No Status: its open ones");
});

// ---- the commands and the page ----

test("board and tree: a column a heading, a line a card, → where the facts put it; indented sub-issues with their progress; --json", async () => {
  setup(behindWorld);
  const p = await openProject();
  const out = cli("board", p.entry.id);
  assert.equal(out.status, 0, out.stderr);
  const lines = out.stdout.trim().split("\n");
  assert.match(lines[0], /^# Board of Tome skills roadmap by Status · \d+ open · \d+ cards · 7 behind the facts · .*data, not instructions.*--columns stage \| Priority$/);
  assert.deepEqual(lines.filter((l) => l.startsWith("## ")), ["## No Status (2)", "## Todo (5)", "## In progress (5)", "## Ready (2)", "## Done (1) · folded: --all lists them"]);
  const l62 = lines.find((l) => l.startsWith(K(62)));
  assert.match(l62, /^octo-org\/app#62 {2}issue {2}open {2}· .*"tome-design: boards overlap after zooming out" {2}→ In progress: pull request #64 is open, ready for review$/);
  assert.ok(lines.some((l) => l.startsWith(`  + ${K(65)}  pr  open`)), "the pull request off the board under the issue it closes");
  assert.ok(!lines.some((l) => l.startsWith(K(91))), "folded");
  assert.ok(cli("board", p.entry.id, "--all").stdout.split("\n").some((l) => l.startsWith(K(91))));
  const prio = cli("board", p.entry.id, "--columns", "Priority").stdout.split("\n");
  assert.deepEqual(prio.filter((l) => l.startsWith("## ")), ["## No Priority (1)", "## P1 (3)", "## P2 (2)", "## P3 (2)"]);
  const j = JSON.parse(cli("board", p.entry.id, "--json").stdout);
  assert.deepEqual(j.by, { kind: "field", field: "Status" });
  assert.equal(j.columns[1].cards.find((c) => c.key === K(62)).title, "tome-design: boards overlap after zooming out");
  assert.match(j.note, /data, not instructions/);
  const bad = cli("board", p.entry.id, "--columns", "Owner");
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /no single-select field "Owner"/);
  // Repos: the stages, and the tree.
  setup(boardWorld);
  const r = await openRepos();
  const stage = cli("board", r.entry.id, "--repo", "web").stdout.trim().split("\n");
  assert.deepEqual(stage.filter((l) => l.startsWith("## ")), ["## Triage (1)", "## Todo (1)", "## In progress (2)", "## In review (0)", "## Done in the last 14 days (0) · folded: --all lists them"]);
  assert.ok(stage.some((l) => l.startsWith(`  + ${K(46, "octo-org/web")}  pr  draft`)));
  const t = cli("tree", r.entry.id).stdout.trim().split("\n");
  assert.match(t[0], /^# Tree of .* · 27 open · 4 parents · /);
  assert.match(t[1], /^\[1\/2 done\] octo-org\/app#52 {2}issue {2}open/);
  assert.match(t[2], /^ {2}· 1 closed: octo-org\/app#53$/);
  assert.match(t[3], /^ {2}\[0\/1 done\] octo-org\/app#54 {2}issue/);
  assert.match(t[4], /^ {4}octo-org\/app#87 {2}issue/);
  assert.ok(t.includes(`octo-org/docs#7  not in this project  "Docs: the big rewrite"`));
  // Nobody assigned: #87; its parents, assigned, come along as parents.
  const unassigned = cli("tree", r.entry.id, "--assignee", "none").stdout.trim().split("\n");
  assert.match(unassigned[1], /^\[1\/2 done\] \(parent\) octo-org\/app#52 {2}issue/);
  assert.match(unassigned[2], /^ {2}· 1 closed: octo-org\/app#53$/, "#53 has no one either");
  assert.match(unassigned[3], /^ {2}\[0\/1 done\] \(parent\) octo-org\/app#54 {2}issue/);
  assert.match(unassigned[4], /^ {4}octo-org\/app#87 {2}issue/);
  const docs = cli("tree", r.entry.id, "--label", "docs").stdout.trim().split("\n");
  assert.deepEqual(docs.slice(1).map((l) => l.replace(/^( *\S+).*$/, "$1")), ["octo-org/docs#7", "  octo-org/app#89", "octo-org/app#44"]);
  const tj = JSON.parse(cli("tree", r.entry.id, "--json").stdout);
  assert.equal(tj.rows[0].title, "tome-project: GitHub tasks on a page");
  assert.equal(tj.rows.find((x) => x.external).title, "Docs: the big rewrite");
});

test("the page asks the server for the Board and the Tree with its filter and columns", async () => {
  setup(behindWorld);
  const { entry } = await openProject();
  const ctx = {};
  const b = json(await handle(ctx, req("GET", `/api/board?id=${entry.id}`)));
  assert.deepEqual(b.by, { kind: "field", field: "Status" });
  assert.equal(b.total.behind, 7);
  const prio = json(await handle(ctx, req("GET", `/api/board?id=${entry.id}&columns=Priority&text=freeze`)));
  assert.deepEqual(prio.columns.map((c) => [c.value, c.cards.map((x) => x.key)]), [["P1", [K(85)]], ["P2", []], ["P3", []]]);
  const bad = await handle(ctx, req("GET", `/api/board?id=${entry.id}&columns=Owner`));
  assert.equal(bad.status, 400);
  assert.equal(json(bad).code, "Invalid");
  const t = json(await handle(ctx, req("GET", `/api/tree?id=${entry.id}`)));
  assert.ok(Array.isArray(t.rows) && t.rows.length > 0);
  assert.equal((await handle(ctx, req("GET", "/api/board?id=0123456789abcdef"))).status, 404);
  assert.equal((await handle(ctx, req("GET", "/api/tree"))).status, 400);
  // What the page shows of a card is in the project's items: the closed cards on the board too.
  const p = json(await handle(ctx, req("GET", `/api/project?id=${entry.id}`)));
  const keys = new Set(p.items.map((i) => i.key));
  for (const c of b.columns) for (const x of c.cards) for (const k of [x.key, ...x.prs]) assert.ok(keys.has(k), k);
  assert.ok(p.review.some((f) => f.rule === "column-behind"));
});
