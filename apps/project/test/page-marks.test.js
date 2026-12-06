// What the page works out for the person's marks and for what cannot be
// taken back, apart from the page: what a key's picker offers and what an
// option marks, a mark's words, the entries of "Not sent yet", what Send all
// sends, the facts a button shows, and the server's codes in the page's words.
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const page = await import(path.join(dir, "../../../skills/tome-project/scripts/page/marks.js"));
const { tables } = await import(path.join(dir, "../../../skills/tome-project/scripts/page/words.js"));
const t = (s, v = {}) => Object.entries(v).reduce((out, [k, x]) => out.replace(`{${k}}`, String(x)), s);
const refOf = (k) => `#${k.split("#")[1]}`;
const show = { t, refOf };

const p = {
  viewer: "monalisa",
  repoFacts: {
    "octo-org/app": { labels: [{ name: "bug", color: "d73a4a" }, { name: "docs", color: "0075ca" }], milestones: [{ title: "v0.3", dueOn: "2026-12-20T00:00:00Z" }, { title: "v0.4" }] },
    "octo-org/web": { labels: [{ name: "bug", color: "d73a4a" }], milestones: [{ title: "v0.3" }] },
  },
  project: { fields: [{ name: "Status", type: "single", options: [{ name: "Todo" }, { name: "In Progress" }, { name: "Done" }] }, { name: "Sprint", type: "iteration", iterations: [{ title: "Sprint 1" }] }, { name: "Note", type: "text" }] },
  items: [
    { key: "octo-org/app#1", kind: "issue", repo: "octo-org/app", number: 1, state: "open", labels: ["bug"], assignees: ["hubot"], milestone: "v0.3", fields: { Status: "Todo" } },
    { key: "octo-org/web#2", kind: "issue", repo: "octo-org/web", number: 2, state: "open", labels: [], assignees: [], milestone: null, fields: { Status: "Todo" } },
    { key: "octo-org/app#3", kind: "pr", repo: "octo-org/app", number: 3, state: "closed", labels: [], assignees: ["octocat"], milestone: null, fields: {} },
    { key: "octo-org/app#4", kind: "issue", repo: "octo-org/app", number: 4, state: "closed", title: "Old", labels: [], assignees: [], fields: {} },
  ],
};
const [one, two, pr, old] = p.items;
const mark = (item, op, extra = {}) => ({ id: `m${Math.random()}`, item: item.key, do: op.do, slot: op.do === "reopen" ? "close" : op.do === "field" ? `field:${op.field}` : op.do, op, state: "waiting", rev: "r", at: "2026-12-07T10:00:00Z", ...extra });

test("a mark in a few words, a chip each", () => {
  assert.deepEqual(page.markWords(mark(one, { do: "label", add: ["docs"], remove: ["bug"] }), show), ["+ docs", "− bug"]);
  assert.deepEqual(page.markWords(mark(one, { do: "assignee", add: ["octocat"], remove: [] }), show), ["+ @octocat"]);
  assert.deepEqual(page.markWords(mark(one, { do: "milestone", to: "v0.4" }), show), ["→ v0.4"]);
  assert.deepEqual(page.markWords(mark(one, { do: "milestone", to: null }), show), ["→ no milestone"]);
  assert.deepEqual(page.markWords(mark(one, { do: "close", reason: "duplicate", duplicateOf: "octo-org/app#41" }), show), ["close · duplicate of #41"]);
  assert.deepEqual(page.markWords(mark(one, { do: "close", reason: "not_planned" }), show), ["close · not planned"]);
  assert.deepEqual(page.markWords(mark(pr, { do: "reopen" }), show), ["reopen"]);
  assert.deepEqual(page.markWords(mark(one, { do: "field", field: "Status", to: "Done" }), show), ["Status → Done"]);
});

test("L on items of two repos: their labels once each, where each stands, and where one is missing", () => {
  const marks = [mark(two, { do: "label", add: ["bug"], remove: [] })];
  const pk = page.pickerFor("label", { items: [one, two], p, marks, t, refOf });
  assert.equal(pk.multi, true);
  assert.deepEqual(pk.options.map((o) => [o.value, o.now, o.to, o.sub ?? null]), [
    ["bug", "on", "remove", null], // one has it, two is marked to have it
    ["docs", "off", "add", "not in web"],
  ]);
  // Many-name toggles: off → add, on → remove, some → add, off by a mark → as it is.
  assert.equal(page.toggleTo({ now: "mixed", marked: { add: 0, remove: 0 } }), "add");
  assert.equal(page.toggleTo({ now: "off", marked: { add: 0, remove: 1 } }), null);
  const req = page.markRequest(pk, pk.options[1], [one.key, two.key]);
  assert.deepEqual(req, { items: [one.key, two.key], kind: "label", name: "docs", to: "add" });
});

test("A: the people seen and you, a name looked up on GitHub, no bots; M: the open milestones, none, and taking the mark back", () => {
  const a = page.pickerFor("assignee", { items: [one], p: { ...p, items: [...p.items, { ...old, assignees: ["dependabot[bot]"] }] }, marks: [], t, refOf, extra: ["mona-x"] });
  assert.deepEqual(a.options.map((o) => [o.value, o.now, o.sub ?? null]), [["monalisa", "off", "you"], ["hubot", "on", null], ["octocat", "off", null], ["mona-x", "off", null]]);
  assert.deepEqual(page.filterOptions(a.options, "@octo").map((o) => o.value), ["octocat"]);
  const m = page.pickerFor("milestone", { items: [one, two], p, marks: [mark(two, { do: "milestone", to: "v0.3" })], t, refOf });
  assert.deepEqual(m.options.map((o) => [o.value, o.now, o.sub ?? null]), [["v0.3", "on", "due 2026-12-20"], ["v0.4", "off", "not in web"], [null, "off", null], ["", undefined, null]]);
  assert.deepEqual(page.markRequest(m, m.options[2], [one.key]), { items: [one.key], kind: "milestone", to: null });
  assert.deepEqual(page.markRequest(m, m.options[3], [one.key]), { items: [one.key], kind: "milestone", clear: true });
});

test("E: close as completed, not planned or a duplicate of an issue chosen next; reopen what is closed", () => {
  const e = page.pickerFor("close", { items: [one, pr], p, marks: [], t, refOf });
  assert.deepEqual(e.options.map((o) => o.value), ["completed", "not_planned", "duplicate", "reopen"]);
  const next = page.markRequest(e, e.options[2], [one.key]);
  assert.deepEqual(next, { next: { kind: "duplicate" } });
  const d = page.pickerFor("duplicate", { items: [one], p, marks: [], t, refOf });
  assert.deepEqual(d.options.map((o) => o.value), [two.key, old.key], "issues only, the open first, never itself");
  assert.deepEqual(page.markRequest(d, d.options[0], [one.key]), { items: [one.key], kind: "close", reason: "duplicate", duplicateOf: two.key });
  const closedOnly = page.pickerFor("close", { items: [pr], p, marks: [], t, refOf });
  assert.deepEqual(closedOnly.options.map((o) => o.value), ["reopen"]);
  assert.deepEqual(page.markRequest(closedOnly, closedOnly.options[0], [pr.key]), { items: [pr.key], kind: "reopen" });
});

test("S: the Status's options; ⇧S: a single-select or iteration field first, then its values", () => {
  const s = page.pickerFor("field", { items: [one, two], p, marks: [], t, refOf, field: "Status" });
  assert.deepEqual(s.options.map((o) => [o.value, o.now]), [["Todo", "on"], ["In Progress", "off"], ["Done", "off"], [null, "off"]]);
  assert.deepEqual(page.markRequest(s, s.options[1], [one.key]), { items: [one.key], kind: "field", field: "Status", to: "In Progress" });
  const which = page.pickerFor("field", { items: [one], p, marks: [], t, refOf });
  assert.deepEqual(which.options.map((o) => o.value), ["Status", "Sprint"], "a text field is not one");
  assert.deepEqual(page.markRequest(which, which.options[1], [one.key]), { next: { kind: "field", field: "Sprint" } });
});

test("Not sent yet: an entry an item with marks, with what the person wrote on that item alone; the rest of their comments apart", () => {
  const onOne = { id: "c1", anchor: { items: [{ key: one.key }] }, messages: [{ at: "2026-12-07T09:00:00Z" }] };
  const onTwo = { id: "c2", anchor: { items: [{ key: one.key }, { key: two.key }] }, messages: [{ at: "2026-12-07T11:00:00Z" }] };
  const onPart = { id: "c3", anchor: { items: [{ key: one.key }], part: { kind: "check", name: "ci" } }, messages: [{ at: "2026-12-07T12:00:00Z" }] };
  const marks = [mark(one, { do: "label", add: ["docs"], remove: [] }), mark(one, { do: "milestone", to: "v0.4" }), mark(two, { do: "close", reason: "completed" }, { state: "sent" })];
  const out = page.pendingEntries([onOne, onTwo, onPart], marks);
  assert.deepEqual(out.map((x) => (x.thread ? x.thread.id : `${x.key}:${x.marks.length}:${x.threads.map((y) => y.id)}`)), ["octo-org/app#1:2:c1", "c2", "c3"]);
});

test("Send all sends the marks as shown: not those being sent, and not an unclear one whose last try may still land", () => {
  const soon = new Date(Date.now() + 60000).toISOString();
  const marks = [mark(one, { do: "label", add: ["docs"], remove: [] }, { id: "m1", rev: "a" }), mark(two, { do: "milestone", to: "v0.3" }, { id: "m2", state: "sending" }), mark(pr, { do: "reopen" }, { id: "m3", state: "unsure", retryAt: soon }), mark(old, { do: "reopen" }, { id: "m4", state: "failed", rev: "d" })];
  assert.deepEqual(page.sendableMarks(marks), [{ id: "m1", rev: "a" }, { id: "m4", rev: "d" }]);
  assert.match(page.markProblem(marks[2], t), /in \d+ s/);
  assert.equal(page.markProblem({ ...marks[3], problem: { by: "check", code: "missing" } }, t), "Not in this item's repo: a label or milestone of that name is not there.");
  assert.equal(page.markProblem({ ...marks[0], warn: "archived" }, t), "The repo is archived: GitHub lets nothing change its issues and pull requests.");
});

test("what cannot be taken back: its buttons say what they send, and its facts show red what should make the person look twice", () => {
  const x = { do: "merge", content: { item: "octo-org/app#60" } };
  const f = { base: "main", headOid: "c".repeat(40), method: "squash", methods: ["merge", "squash"], checks: "failure", review: "REVIEW_REQUIRED", mergeable: "MERGEABLE", deleteBranch: true };
  assert.equal(page.ownOpenWord(x, show), "Merge #60…");
  assert.equal(page.ownSendWord(x, f, show), "Merge #60 into main (squash)");
  assert.equal(page.ownSendWord(x, f, { ...show, method: "merge" }), "Merge #60 into main (merge commit)");
  const rows = page.ownFacts(x, f, { t });
  assert.deepEqual(rows.map((r) => [r.k, r.v, r.bad]), [
    ["Into", "main", false],
    ["Head commit", "ccccccc", false],
    ["Checks", "failing", true],
    ["Review decision", "review required", true],
    ["Conflicts", "none", false],
    ["Its branch after", "deleted (the repo's setting)", false],
  ]);
  const move = page.ownFacts({ do: "transfer" }, { from: "octo-org/app", to: "octo-org/web", lost: ["docs"] }, { t });
  assert.deepEqual(move.find((r) => r.k === "Labels lost there"), { k: "Labels lost there", v: "docs", bad: true });
  assert.equal(page.ownSendWord({ do: "review", content: { item: "octo-org/app#72" } }, { event: "request-changes" }, show), "Send the review: request changes");
});

test("every code the server gives has the page's words, in Chinese and Japanese too", () => {
  const why = ["gone", "merged", "closed", "archived", "archived-to", "draft", "permission", "conflicts", "unknown", "method", "open", "cross-repo", "branch-gone", "no-repo", "same-repo", "other-owner", "own", "head-moved"];
  const fallback = page.ownWhy("?", t);
  for (const c of why) assert.notEqual(page.ownWhy(c, t), fallback, c);
  for (const c of ["changed", "not-in-project", "undone", "undoing", "undo-of-undo", "own", "no-undo", "draft-made-issue"]) assert.notEqual(page.undoText({ refused: "English", code: c }, t), "English", c);
  for (const n of [{ code: "edit-history" }, { code: "issue-stays" }, { code: "workflow-status", field: "Status", from: "Done", to: "Todo" }, { code: "workflow-state", to: "open" }, { code: "workflow-not-back", words: "x" }]) assert.ok(page.noteText(n, t), n.code);
  for (const c of ["draft", "not-in-project", "no-project", "sending", "gone", "changed", "marked", "no-option"]) assert.notEqual(page.markRefused(c, t), c, c);
  // In the other languages too: the tables hold every word these give.
  for (const lang of ["zh", "ja"]) {
    const tl = (s, v = {}) => {
      assert.ok(tables[lang][s], `${lang}: ${s}`);
      return t(tables[lang][s], v);
    };
    for (const c of why) page.ownWhy(c, tl);
    page.ownFacts({ do: "merge" }, { checks: "success", review: "APPROVED", mergeable: "CONFLICTING" }, { t: tl });
  }
});
