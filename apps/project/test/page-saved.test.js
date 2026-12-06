// What the page works out apart from the page for a GitHub Project's saved
// views, its status updates and the GitHub a project goes to: how a view
// opens (its layout, grouping and order), the count beside it, a status
// update's words, the login and host shown, what a GitHub lacks, and a
// proposed status update in Changes (all text escaped).
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const scripts = path.join(dir, "../../../skills/tome-project/scripts");
const saved = await import(path.join(scripts, "page/saved.js"));
// The order of a view's items is worked out by the server, and the page follows it.
const { orderOf } = await import(path.join(scripts, "saved.mjs"));
const updates = await import(path.join(scripts, "page/updates.js"));
const changes = await import(path.join(scripts, "page/changes.js"));
const { tables } = await import(path.join(scripts, "page/words.js"));
const { fill } = await import(path.join(scripts, "page/words.js"));
/** The page's t in English: the page's own filling. */
const t = (s, v = {}) => fill(s, v);
const zh = (s, v = {}) => t(tables.zh[s] ?? s, v);

test("every {name} of every sentence is filled, each time it appears, in English, Chinese and Japanese", () => {
  for (const [en, zhText] of Object.entries(tables.zh)) {
    const names = [...new Set([...en.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))];
    const values = Object.fromEntries(names.map((n) => [n, "X"]));
    for (const [lang, text] of [["en", en], ["zh", zhText], ["ja", tables.ja[en]]]) {
      if (typeof text !== "string") continue;
      assert.doesNotMatch(fill(text, values), /\{\w+\}/, `${lang}: ${text}`);
    }
  }
  assert.equal(fill("{a} and {a}", { a: "monalisa" }), "monalisa and monalisa");
});
const day = (iso) => String(iso).slice(0, 10);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const FIELDS = [
  { name: "Status", type: "single", options: [{ name: "Todo" }, { name: "In progress" }, { name: "Done" }] },
  { name: "Iteration", type: "iteration", iterations: [{ title: "Iteration 8" }, { title: "Iteration 9" }] },
  { name: "Estimate", type: "number" },
];
const item = (key, position, fields = {}, extra = {}) => ({ key, position, fields, title: key, ...extra });

test("a saved view opens in its layout: a Board view by its column field, a Table view grouped as it is, a Roadmap view as a List with its timeline on GitHub", () => {
  const board = { layout: "board", columns: { name: "Status", type: "SINGLE_SELECT" }, group: [], sort: [] };
  assert.deepEqual(saved.layoutOf(board, FIELDS), { view: "board", columns: "Status", groupBy: undefined, timeline: false });
  // Board's columns by a field Board cannot split by (or a field gone): Board as the project has it.
  assert.equal(saved.layoutOf({ ...board, columns: { name: "Estimate", type: "NUMBER" } }, FIELDS).columns, null);
  assert.equal(saved.layoutOf({ ...board, columns: null }, FIELDS).columns, null);
  const table = (group) => saved.layoutOf({ layout: "table", group, sort: null }, FIELDS);
  assert.deepEqual(table([{ name: "Status", type: "SINGLE_SELECT" }]), { view: "list", columns: null, groupBy: "field:Status", timeline: false });
  assert.equal(table([{ name: "Iteration", type: "ITERATION" }]).groupBy, "field:Iteration");
  assert.equal(table([{ name: "Assignees", type: "ASSIGNEES" }]).groupBy, "assignee");
  assert.equal(table([{ name: "Labels", type: "LABELS" }]).groupBy, "label");
  assert.equal(table([{ name: "Milestone", type: "MILESTONE" }]).groupBy, "milestone");
  assert.equal(table([{ name: "Repository", type: "REPOSITORY" }]).groupBy, "repo");
  // Not grouped, a grouping List has not, or a GitHub that does not tell (null): List's own grouping stays.
  assert.equal(table([]).groupBy, undefined);
  assert.equal(table([{ name: "Due", type: "DATE" }]).groupBy, undefined);
  assert.equal(table(null).groupBy, undefined);
  assert.deepEqual(saved.layoutOf({ layout: "roadmap", group: null, sort: null }, FIELDS), { view: "list", columns: null, groupBy: undefined, timeline: true });
  // What the view bar says of it.
  assert.deepEqual(saved.shownBy(board), { by: "columns", field: "Status" });
  assert.deepEqual(saved.shownBy({ layout: "table", group: [{ name: "Status" }] }), { by: "group", field: "Status" });
  assert.deepEqual(saved.shownBy({ layout: "roadmap", group: null }), { by: null, field: null });
});

test("a saved view's items in its order (the server's, the page follows it): its one sort field (an option or iteration as GitHub orders them, none last), else as on the board", () => {
  const list = [item("a", 3, { Status: "Done", Estimate: 2, Iteration: "Iteration 9" }), item("b", 1, { Status: "Todo", Estimate: 8 }), item("c", 2, {}), item("d", 0, { Status: "In progress", Estimate: 2, Iteration: "Iteration 8" })];
  const by = (sort) => [...list].sort(orderOf({ sort }, FIELDS)).map((i) => i.key);
  assert.deepEqual(by(null), ["d", "b", "c", "a"], "a GitHub that does not tell: the board's order");
  assert.deepEqual(by([]), ["d", "b", "c", "a"], "no sort: the board's order");
  assert.deepEqual(by([{ name: "Status", type: "SINGLE_SELECT", desc: false }]), ["b", "d", "a", "c"], "Todo, In progress, Done (not A to Z), none last");
  assert.deepEqual(by([{ name: "Status", type: "SINGLE_SELECT", desc: true }]), ["a", "d", "b", "c"], "the other way, none still last");
  assert.deepEqual(by([{ name: "Estimate", type: "NUMBER", desc: false }]), ["d", "a", "b", "c"], "numbers as numbers; a tie in the board's order");
  assert.deepEqual(by([{ name: "Iteration", type: "ITERATION", desc: false }]), ["d", "a", "b", "c"]);
  assert.deepEqual(by([{ name: "Title", type: "TITLE", desc: true }]), ["d", "c", "b", "a"]);
  // More than one sort field: the board's order (the page does not sort by two).
  assert.deepEqual(by([{ name: "Status", type: "SINGLE_SELECT" }, { name: "Estimate", type: "NUMBER" }]), ["d", "b", "c", "a"]);
  // An item with no place on the board (not read yet): last.
  assert.deepEqual([item("x", undefined), item("y", 0)].sort(orderOf({ sort: [] }, FIELDS)).map((i) => i.key), ["y", "x"]);
  // The page follows the order the server gave; an item it did not give (a filter's on top changes nothing) last.
  assert.deepEqual([...list].sort(saved.inOrder(["c", "a", "d", "b"])).map((i) => i.key), ["c", "a", "d", "b"]);
  assert.deepEqual([item("z", 0), ...list.slice(0, 2)].sort(saved.inOrder(["b", "a"])).map((i) => i.key), ["b", "a", "z"]);
});

test("a saved view's count shows in the rail only once it was picked at this sync", () => {
  const kept = { 3: { asked: "2026-12-07T10:00:00Z", n: 12 } };
  assert.equal(saved.railCount(kept, { number: 3 }, "2026-12-07T10:00:00Z"), 12);
  assert.equal(saved.railCount(kept, { number: 3 }, "2026-12-07T10:02:00Z"), null, "read again since: not shown until picked again");
  assert.equal(saved.railCount(kept, { number: 4 }, "2026-12-07T10:00:00Z"), null, "never picked: nothing");
  assert.equal(saved.railCount({}, { number: 0 }, null), null);
});

test("a status update in the page's words: its status, who, how long ago, its dates, its first lines", () => {
  const at = Date.parse("2026-12-07T12:00:00Z");
  for (const [s, w] of [["on-track", "On track"], ["at-risk", "At risk"], ["off-track", "Off track"], ["complete", "Complete"], ["inactive", "Inactive"], [null, "No status"]]) assert.equal(updates.statusText(s, t), w);
  assert.equal(updates.statusClass("at-risk"), "risk");
  assert.equal(updates.statusClass(null), "none");
  const u = { status: "at-risk", by: "monalisa", at: "2026-11-27T09:00:00Z", start: "2026-11-20", target: "2026-12-20", body: "a\n\nb\nc\nd" };
  assert.equal(updates.updateLine(u, { t, day, at }), "monalisa · 10 days ago · start 2026-11-20 · target 2026-12-20");
  assert.equal(updates.updateLine({ ...u, at: "2026-12-07T01:00:00Z", start: null, target: null }, { t, day, at }), "monalisa · today");
  assert.equal(updates.updateLine({ ...u, at: "2026-12-06T01:00:00Z", start: null }, { t, day, at }), "monalisa · yesterday · target 2026-12-20");
  assert.deepEqual(updates.firstLines(u.body, 3), { text: "a\nb\nc", more: true }, "blank lines are not counted");
  assert.deepEqual(updates.firstLines("one", 3), { text: "one", more: false });
  assert.deepEqual(updates.firstLines(null, 3), { text: "", more: false });
  // In Chinese: every hole filled.
  assert.equal(updates.updateLine(u, { t: zh, day, at }), "monalisa · 10 天前 · 开始 2026-11-20 · 目标 2026-12-20");
  const f = { update: { status: "on-track", at: "2026-11-27T09:00:00Z" }, closedSince: ["octo-org/app#1", "octo-org/app#2"], open: 5 };
  assert.equal(updates.oldUpdateText(f, { t, day }), "The last one says On track, from 2026-11-27. Since then 2 items were closed, and 5 are open.");
  assert.doesNotMatch(updates.oldUpdateText(f, { t: zh, day }), /\{/);
});

test("the login a project goes as, and the host only when it is not github.com; what a GitHub lacks, in the page's words", () => {
  assert.deepEqual(updates.whoOf({ name: "github.com", login: "monalisa" }, "hubot"), { login: "monalisa", host: null, from: null });
  assert.deepEqual(updates.whoOf({ name: "ghe.example.com", login: "octo-admin" }, null), { login: "octo-admin", host: "ghe.example.com", from: null });
  assert.deepEqual(updates.whoOf(null, "monalisa"), { login: "monalisa", host: null, from: null }, "a project read before it kept a login: the viewer");
  // gh's own account: where it comes from is said (a token variable's name, never the token).
  const env = updates.whoOf({ name: "github.com", login: "monalisa", via: "gh", source: "GH_TOKEN" }, null);
  assert.deepEqual(env, { login: "monalisa", host: null, from: "$GH_TOKEN" });
  assert.equal(updates.whoText(env, t), "monalisa ($GH_TOKEN)");
  assert.equal(updates.whoText(updates.whoOf({ name: "github.com", login: "monalisa", via: "gh", source: null }, null), zh), "monalisa（gh 自己的）");
  assert.equal(updates.whoText(updates.whoOf({ name: "github.com", login: "monalisa" }, null), t), "monalisa");
  // A missing scope, for the account it went as.
  assert.match(updates.loginWords({ kind: "scope", who: { login: "hubot", host: "github.com", active: "monalisa" } }, t), /gh's login hubot .* active account on github\.com \(monalisa\)/);
  assert.match(updates.loginWords({ kind: "scope", who: { login: "monalisa", host: "github.com", source: "GH_TOKEN" } }, t), /the token in \$GH_TOKEN \(monalisa\)/);
  assert.match(updates.loginWords({ kind: "scope", who: { login: "monalisa", host: "github.com" } }, zh), /monalisa/);
  assert.match(updates.loginWords({ kind: "auth", who: { host: "ghe.example.com" } }, t), /not logged in to ghe\.example\.com/);
  assert.equal(updates.loginWords({ kind: "auth", who: { host: "github.com", source: "GH_TOKEN" } }, t), "github.com does not take the token in $GH_TOKEN: set it to a good token, or unset it and log gh in.");
  assert.equal(updates.loginWords({ kind: "auth", who: { host: "github.com", source: "GH_TOKEN", rejected: true } }, t), "github.com does not take the token in $GH_TOKEN: set it to a good token, or unset it and log gh in.");
  // A project of a variable that the page's process has not.
  const absent = { kind: "auth", who: { host: "github.com", login: "monalisa", source: "GH_TOKEN", absent: true } };
  assert.match(updates.loginWords(absent, t), /^This project goes as monalisa by \$GH_TOKEN, and GH_TOKEN is not set where the page runs: nothing is read or sent\./);
  assert.ok(["monalisa", "$GH_TOKEN"].every((w) => updates.loginWords(absent, zh).includes(w)));
  assert.equal(updates.lacksNote({ name: "github.com", lacks: [] }, t), null);
  assert.equal(updates.lacksNote({ name: "ghe.example.com", lacks: ["subIssues", "statusUpdates"] }, t), "ghe.example.com has no sub-issues, status updates: what needs them is refused here, with that reason.");
  assert.equal(updates.lacksNote({ name: "ghe.example.com", lacks: ["subIssues", "statusUpdates"] }, zh), "ghe.example.com 没有子 issue、进展更新：需要它们的操作在这里会被拒绝，并说明原因。");
  assert.equal(updates.viewRefused({ name: "ghe.example.com", lacks: [] }, t), null);
  assert.match(updates.viewRefused({ name: "ghe.example.com", lacks: ["itemsQuery"] }, t), /^ghe\.example\.com cannot filter by a saved view \(GitHub Enterprise Server adds it in 3\.20\)/);
  for (const cap of ["subIssues", "issueTypes", "blockedBy", "duplicate", "closedByPrs", "itemsQuery", "archivedStates", "statusUpdates", "viewFields"]) assert.notEqual(updates.capText(cap, t), cap, `${cap} has words`);
});

test("a proposed status update in Changes: its head, its status and dates, its words, all escaped; a refusal for what a GitHub lacks in the page's words", () => {
  const x = { id: "p4", do: "status-update", state: "waiting", rev: "abc", what: "status update: at risk", target: { key: null }, content: { status: "at-risk", body: "Two lag <b>behind</b>.", start: "2026-12-01", target: "2026-12-20" } };
  const head = changes.proposalHead(x, { esc, t, refOf: (k) => k });
  assert.equal(head, "<b>Status update of the Project</b>");
  const body = changes.proposalBody(x, { esc, t, refOf: (k) => k });
  assert.match(body, /<span class="chip">At risk<\/span>/);
  assert.match(body, /start 2026-12-01/);
  assert.match(body, /target 2026-12-20/);
  assert.match(body, /<blockquote>Two lag &lt;b&gt;behind&lt;\/b&gt;\.<\/blockquote>/, "its words are text");
  assert.doesNotMatch(body, /<b>behind/);
  const noDates = changes.proposalBody({ ...x, content: { status: null, body: "Quiet week." } }, { esc, t, refOf: (k) => k });
  assert.match(noDates, /No status/);
  assert.doesNotMatch(noDates, /start|target/);
  assert.equal(updates.draftLine(x, { t, day }), "drafted by the agent · not on GitHub until you apply it · start 2026-12-01 · target 2026-12-20");
  // Held because the GitHub lacks it: the page's own words, never the code.
  const held = changes.problemText({ ...x, state: "failed", problem: { by: "check", code: "host" } }, t);
  assert.equal(held.kind, "held");
  assert.equal(held.text, "Not sent: this GitHub does not have what it needs (see Review).");
  assert.ok(changes.SAID_KINDS.includes("status-update"));
});
