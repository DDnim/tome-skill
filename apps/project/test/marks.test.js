// The person's marks against the fake gh: made with a key on the page
// (label, milestone, assignee, close or reopen, a Project's Status and other
// fields) and kept, nothing sent; sent by the page's process as the changes
// that can be undone are (read again, the old value kept, Undo, already so);
// one item turned down among others (a label its repo lacks, an archived
// repo) and the rest sent; marks and words on one item going apart (the
// words to the agent, the marks from the page) and no agent taking or
// sending a mark; Review's "Move these"; and the write calls only from the
// page itself.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { makeWorld } from "./world.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const scripts = path.join(dir, "../../../skills/tome-project/scripts");
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-project-marks-")));
const LOG = path.join(tmp, "gh.log");
process.env.TOME_PROJECT_GH = path.join(dir, "fake-gh.mjs");
process.env.FAKE_GH_LOG = LOG;
process.env.TOME_PROJECT_HOME = path.join(tmp, "home-0");
process.env.TOME_PROJECT_SETTLE_MS = "0";
process.env.TOME_PROJECT_SEND_GAP_MS = "20";
process.env.TOME_PROJECT_RETRY_MS = "0";

const { parseSpec, Projects, loadSnapshot, dataDir } = await import(path.join(scripts, "store.mjs"));
const { sync } = await import(path.join(scripts, "sync.mjs"));
const { apply, Changes } = await import(path.join(scripts, "apply.mjs"));
const { Marks, marksForAgent } = await import(path.join(scripts, "marks.mjs"));
const { proposalsList } = await import(path.join(scripts, "proposals.mjs"));
const { Comments } = await import(path.join(scripts, "comments.mjs"));
const { handle } = await import(path.join(scripts, "project.mjs"));
const { review } = await import(path.join(scripts, "views.mjs"));

const K = (n, repo = "octo-org/app") => `${repo}#${n}`;
let n = 0;
function setup(edit) {
  process.env.TOME_PROJECT_HOME = path.join(tmp, `home-${++n}`);
  const w = makeWorld();
  edit?.(w);
  const file = path.join(tmp, `world-${n}.json`);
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
function recorder() {
  const start = calls().length;
  return () => calls().slice(start);
}
const mutations = (list) => list.filter((c) => c.graphql === "mutation");
async function openRepos() {
  const projects = new Projects();
  const entry = projects.add(parseSpec(["octo-org/app", "octo-org/web"]));
  await sync(entry, { projects });
  return { entry, snap: () => loadSnapshot(entry.id) };
}
async function openProject() {
  const projects = new Projects();
  const entry = projects.add(parseSpec(["https://github.com/orgs/octo-org/projects/7"]));
  await sync(entry, { projects });
  return { entry: projects.get(entry.id), snap: () => loadSnapshot(entry.id) };
}
function req(method, target, body, headers = {}) {
  const url = new URL(target, "http://x");
  const h = { host: "127.0.0.1:4840", ...(method !== "GET" ? { origin: `http://${headers.host ?? "127.0.0.1:4840"}`, "sec-fetch-site": "same-origin", "x-tome-project": "1", "content-type": "application/json" } : {}), ...headers };
  delete h.hosts;
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  return { method, path: url.pathname, query: url.searchParams, headers: h, body: Buffer.from(body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body)), hosts: headers.hosts ?? [] };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));
const page = async (ctx, entry) => json(await handle(ctx, req("GET", `/api/project?id=${entry.id}`)));
const mark = async (ctx, entry, body) => {
  const r = await handle(ctx, req("POST", `/api/marks/set?id=${entry.id}`, body));
  assert.equal(r.status, 200, r.body.toString());
  return json(r);
};
/** The person's Send: the marks as the page shows them, with their revs; then what the page's process does with them. */
async function sendShown(ctx, entry, which = () => true) {
  const shown = (await page(ctx, entry)).marks.filter(which);
  const r = json(await handle(ctx, req("POST", `/api/marks/send?id=${entry.id}`, { picks: shown.map((m) => ({ id: m.id, rev: m.rev })) })));
  await Promise.all([...(ctx.sending ?? [])]);
  return r;
}
const issue = (w, num, repo = "octo-org/app") => w.repos[repo].issues.find((i) => i.number === num) ?? w.repos[repo].pulls.find((i) => i.number === num);

test("a mark of each kind is kept and nothing is sent; sent from the page it is the changes that can be undone: read again, old value, Changes, Undo, already so", async () => {
  const gh = setup((w) => {
    // #61 is closed with nobody asking the page: reopen is its mark.
    Object.assign(issue(w, 61), { state: "CLOSED", stateReason: "COMPLETED", closedAt: new Date().toISOString() });
  });
  const { entry } = await openRepos();
  const ctx = {};
  const since = recorder();
  await mark(ctx, entry, { items: [K(71), K(70)], kind: "label", name: "docs", to: "add" });
  await mark(ctx, entry, { items: [K(71)], kind: "milestone", to: "v0.9" });
  await mark(ctx, entry, { items: [K(71)], kind: "assignee", name: "hubot", to: "add" });
  await mark(ctx, entry, { items: [K(58)], kind: "close", reason: "duplicate", duplicateOf: K(66) });
  await mark(ctx, entry, { items: [K(61)], kind: "reopen" });
  // Only what is not so already: #70 has v1.0, and bug.
  const none = await mark(ctx, entry, { items: [K(70)], kind: "milestone", to: "v1.0" });
  assert.deepEqual(none.marks.filter((m) => m.do === "milestone"), []);
  assert.deepEqual(mutations(since()), [], "making marks sends nothing");
  const shown = (await page(ctx, entry)).marks;
  assert.deepEqual(shown.map((m) => [m.item, m.do, m.what.split(" · ").slice(1).join(" · "), m.state]).sort(), [
    [K(58), "close", "close · duplicate of app#66", "waiting"],
    [K(61), "reopen", "reopen", "waiting"],
    [K(70), "label", "label + docs", "waiting"],
    [K(71), "assignee", "assignee + hubot", "waiting"],
    [K(71), "label", "label + docs", "waiting"],
    [K(71), "milestone", "milestone → v0.9", "waiting"],
  ].sort());
  for (const m of shown) assert.match(m.rev, /^[0-9a-f]{16}$/);
  // #70 got docs on GitHub meanwhile: sending it changes nothing, and says so.
  gh.change((w) => issue(w, 70).labels.push("docs"));
  const r = await sendShown(ctx, entry);
  assert.equal(r.started.length, 6);
  assert.deepEqual(r.refused, []);
  const w = gh.get();
  assert.deepEqual(issue(w, 71).labels, ["docs"]);
  assert.equal(issue(w, 71).milestone, "v0.9");
  assert.deepEqual(issue(w, 71).assignees, ["hubot"]);
  assert.equal(issue(w, 58).state, "CLOSED");
  assert.equal(issue(w, 58).stateReason, "DUPLICATE");
  assert.equal(issue(w, 61).state, "OPEN");
  const sent = mutations(since());
  assert.deepEqual([...new Set(sent.map((c) => c.field))].sort(), ["addAssigneesToAssignable", "addLabelsToLabelable", "closeIssue", "reopenIssue", "updateIssue"]);
  assert.ok(!sent.some((c) => c.input?.labelableId === "I_octo-org/app#70"), "already so: not sent");
  // Each read again before it went, its old value kept, by the person, from their marks.
  const log = new Changes(entry.id).load().list;
  assert.equal(log.length, 5);
  for (const c of log) {
    assert.equal(c.by, "page");
    assert.equal(c.for, "marks");
    assert.match(c.mark, /^m\d+$/);
  }
  assert.deepEqual(log.find((c) => c.do === "milestone").from, null);
  assert.deepEqual(log.find((c) => c.do === "close").from, { state: "open" });
  const after = await page(ctx, entry);
  assert.deepEqual(after.marks, [], "sent: no longer marks");
  assert.equal(after.items.find((i) => i.key === K(71)).milestone, "v0.9", "read again after");
  assert.equal(new Marks(entry.id).load().list.find((m) => m.target.key === K(70)).sent.unchanged, "label + docs: already so");
  // Undo, as any change.
  const back = json(await handle(ctx, req("POST", `/api/undo?id=${entry.id}`, { change: log.find((c) => c.do === "milestone").id })));
  assert.ok(back.undone, JSON.stringify(back));
  assert.equal(issue(gh.get(), 71).milestone, null);
});

test("in a Project: S marks the Status, ⇧S another single-select or iteration field; a draft takes only fields, an item off the board none", async () => {
  const gh = setup((w) => (w.scopes = ["repo", "project"]));
  const { entry, snap } = await openProject();
  const ctx = {};
  const since = recorder();
  const draft = Object.values(snap().items).find((i) => i.kind === "draft").key;
  const a = await mark(ctx, entry, { items: [K(62), draft], kind: "field", field: "status", to: "ready" });
  assert.deepEqual(a.marks.map((m) => [m.item, m.op]), [
    [K(62), { do: "field", field: "Status", to: "Ready" }],
    [draft, { do: "field", field: "Status", to: "Ready" }],
  ]);
  await mark(ctx, entry, { items: [K(62)], kind: "field", field: "Iteration", to: "Iteration 9" });
  const no = await mark(ctx, entry, { items: [draft, K(71)], kind: "label", name: "bug", to: "add" });
  assert.deepEqual(no.refused, [{ item: draft, code: "draft" }]);
  const off = await mark(ctx, entry, { items: [K(70)], kind: "field", field: "Status", to: "Todo" });
  assert.deepEqual(off.refused, [{ item: K(70), code: "not-in-project" }]);
  const bad = await handle(ctx, req("POST", `/api/marks/set?id=${entry.id}`, { items: [K(62)], kind: "field", field: "Status", to: "Nowhere" }));
  assert.equal(bad.status, 400);
  assert.deepEqual(mutations(since()), []);
  await sendShown(ctx, entry);
  const p = gh.get().projects["org:octo-org:7"];
  assert.equal(p.items.find((it) => it.id === "PVTI_62").values.Status, "Ready");
  assert.equal(p.items.find((it) => it.id === "PVTI_62").values.Iteration, "Iteration 9");
  assert.equal(p.items.find((it) => it.id === "PVTI_d1").values.Status, "Ready");
  assert.deepEqual(issue(gh.get(), 71).labels, ["bug"]);
  const log = new Changes(entry.id).load().list;
  assert.equal(log.length, 4);
  assert.ok(log.every((c) => c.mark && c.by === "page"));
  assert.deepEqual(log.find((c) => c.item === K(62) && c.op.field === "Status").from, "Todo");
});

test("a mark is changed with its key again, taken back with ×, kept on disk for the next page, and never two marks of one kind on an item", async () => {
  setup();
  const { entry } = await openRepos();
  const ctx = {};
  const since = recorder();
  await mark(ctx, entry, { items: [K(70)], kind: "label", name: "docs", to: "add" });
  await mark(ctx, entry, { items: [K(70)], kind: "label", name: "bug", to: "remove" });
  let r = await mark(ctx, entry, { items: [K(70)], kind: "label", name: "chore", to: "add" });
  assert.deepEqual(r.marks.map((m) => m.op), [{ do: "label", add: ["docs", "chore"], remove: ["bug"] }]);
  r = await mark(ctx, entry, { items: [K(70)], kind: "label", name: "docs", to: null });
  assert.deepEqual(r.marks.map((m) => m.op), [{ do: "label", add: ["chore"], remove: ["bug"] }]);
  // Removing a label the item does not have, or adding one it has: nothing to keep.
  r = await mark(ctx, entry, { items: [K(71)], kind: "label", name: "bug", to: "remove" });
  assert.deepEqual(r.marks, []);
  await mark(ctx, entry, { items: [K(71)], kind: "close", reason: "not_planned" });
  r = await mark(ctx, entry, { items: [K(71)], kind: "close", reason: "completed" });
  assert.deepEqual(r.marks.map((m) => m.op), [{ do: "close", reason: "completed" }], "the close mark changed, not a second one");
  const id = r.marks[0].id;
  // A new process (the page's server again) has them: kept on disk.
  const again = new Marks(entry.id).load().list.filter((m) => m.state === "waiting");
  assert.equal(again.length, 2);
  const drop = json(await handle(ctx, req("POST", `/api/marks/drop?id=${entry.id}`, { mark: id })));
  assert.deepEqual(drop, { dropped: id });
  assert.deepEqual((await page(ctx, entry)).marks.map((m) => m.item), [K(70)]);
  r = await mark(ctx, entry, { items: [K(70)], kind: "label", clear: true });
  assert.deepEqual(r.marks, []);
  assert.deepEqual((await page(ctx, entry)).marks, []);
  assert.deepEqual(mutations(since()), []);
});

test("what was shown is what is sent: a mark changed after the page read it is not sent, and says so", async () => {
  setup();
  const { entry } = await openRepos();
  const ctx = {};
  await mark(ctx, entry, { items: [K(71)], kind: "label", name: "docs", to: "add" });
  const shown = (await page(ctx, entry)).marks;
  // Changed in another tab.
  await mark(ctx, entry, { items: [K(71)], kind: "label", name: "chore", to: "add" });
  const since = recorder();
  const r = json(await handle(ctx, req("POST", `/api/marks/send?id=${entry.id}`, { picks: shown.map((m) => ({ id: m.id, rev: m.rev })) })));
  assert.deepEqual(r.started, []);
  assert.equal(r.refused[0].changed, true);
  assert.deepEqual(mutations(since()), []);
});

test("across repos: a label one repo lacks, an archived repo: that one is not sent and says why in the page's words; the others are sent", async () => {
  const gh = setup();
  const { entry } = await openRepos();
  const ctx = {};
  await mark(ctx, entry, { items: [K(70), K(41, "octo-org/web")], kind: "label", name: "enhancement", to: "add" });
  await mark(ctx, entry, { items: [K(71), K(40, "octo-org/web")], kind: "assignee", name: "hubot", to: "add" });
  const shown = (await page(ctx, entry)).marks;
  assert.equal(shown.find((m) => m.item === K(41, "octo-org/web")).warn, "missing", "the page says so before it is sent");
  // web is archived after the page read it.
  gh.change((w) => (w.repos["octo-org/web"].archived = true));
  const since = recorder();
  const r = await sendShown(ctx, entry);
  assert.equal(r.started.length, 4);
  const w = gh.get();
  assert.deepEqual(issue(w, 70).labels, ["bug", "enhancement"]);
  assert.deepEqual(issue(w, 71).assignees, ["hubot"]);
  assert.deepEqual(issue(w, 41, "octo-org/web").labels, ["bug"]);
  assert.deepEqual(issue(w, 40, "octo-org/web").assignees, []);
  const left = (await page(ctx, entry)).marks;
  assert.deepEqual(left.map((m) => [m.item, m.state, m.problem]).sort(), [
    [K(40, "octo-org/web"), "failed", { by: "check", code: "archived" }],
    [K(41, "octo-org/web"), "failed", { by: "check", code: "missing" }],
  ]);
  assert.deepEqual(mutations(since()).map((c) => c.field).sort(), ["addAssigneesToAssignable", "addLabelsToLabelable"]);
});

test("a mark and words on one item go apart: the words to the agent, the marks from the page; no agent takes, applies or sends a mark", async () => {
  setup();
  const { entry, snap } = await openRepos();
  const ctx = {};
  const comments = new Comments();
  // One entry on the page: a mark and a sentence on #71.
  await mark(ctx, entry, { items: [K(71)], kind: "label", name: "bug", to: "add" });
  const thread = json(await handle(ctx, req("POST", `/api/comments?id=${entry.id}`, { op: "new", anchor: { items: [K(71)] }, text: "Ask which iOS they use." }))).thread;
  // Not sent yet: the agent's wait gets nothing; `comments` shows the mark as the person's draft.
  assert.deepEqual(comments.take(entry), []);
  const drafts = marksForAgent(entry);
  assert.deepEqual(drafts.map((d) => [d.marks, d.state, d.item, d.what]), [[true, "pending", K(71), ["label + bug"]]]);
  assert.match(drafts[0].note, /Not for you to send, apply or act on/);
  // Send all: the page sends the words to the agent and its marks itself.
  json(await handle(ctx, req("POST", `/api/comments?id=${entry.id}`, { op: "send-all" })));
  const since = recorder();
  await sendShown(ctx, entry);
  assert.deepEqual(mutations(since()).map((c) => c.field), ["addLabelsToLabelable"]);
  const taken = comments.take(entry);
  assert.equal(taken.length, 1);
  assert.equal(taken[0].thread.id, thread.id);
  assert.deepEqual(taken[0].thread.messages.map((m) => m.text), ["Ask which iOS they use."], "the words only");
  // The agent's apply has no way to a mark: not a proposal, not a kind.
  const r = await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "mark", item: "#71" }] });
  assert.match(r.refused[0].why, /not a change made from here/);
  assert.deepEqual(proposalsList(entry, { all: true }), []);
  const m = new Marks(entry.id).load().list[0];
  const viaApply = json(await handle(ctx, req("POST", `/api/proposals/send?id=${entry.id}`, { picks: [{ id: m.id, rev: m.rev }] })));
  assert.deepEqual(viaApply.started, []);
  assert.match(viaApply.refused[0].why, /no such proposal/);
});

test("Review's Move these: the cards behind the facts move at once, each in Changes with Undo; one moved since, or marked by the person, stays and says why", async () => {
  const gh = setup((w) => {
    w.scopes = ["repo", "project"];
    // #49 has a pull request in review that closes it: it is behind at no Status… given one that is behind.
    w.projects["org:octo-org:7"].items.find((it) => it.id === "PVTI_49").values.Status = "Todo";
    w.repos["octo-org/app"].pulls.find((p) => p.number === 67).closes = [49];
  });
  const { entry, snap } = await openProject();
  const ctx = {};
  const found = review(snap()).find((f) => f.rule === "column-behind");
  assert.ok(found?.moves.length >= 2, JSON.stringify(review(snap()).map((f) => [f.rule, f.moves])));
  const [first, second, ...rest] = found.moves;
  // The person marked the second already; the third moved on GitHub since the page read it.
  await mark(ctx, entry, { items: [second.item], kind: "field", field: "Status", to: "Done" });
  const since = recorder();
  const r = json(await handle(ctx, req("POST", `/api/marks/move?id=${entry.id}`, { moves: [first, second, ...rest, { item: first.item, from: "Done", to: first.to }].map((m) => ({ item: m.item, from: m.from, to: m.to })) })));
  await Promise.all([...(ctx.sending ?? [])]);
  assert.equal(r.started.length, 1 + rest.length);
  assert.deepEqual(r.refused.map((x) => [x.item, x.code]), [
    [second.item, "marked"],
    [first.item, "changed"],
  ]);
  const p = gh.get().projects["org:octo-org:7"];
  const valueOf = (key) => p.items.find((it) => `${it.content?.repo}#${it.content?.number}` === key).values.Status;
  assert.equal(valueOf(first.item), first.to);
  const log = new Changes(entry.id).load().list;
  const c = log.find((x) => x.item === first.item);
  assert.equal(c.for, "review");
  assert.equal(c.from, first.from);
  assert.ok(mutations(since()).every((x) => x.field === "updateProjectV2ItemFieldValue"));
  const back = json(await handle(ctx, req("POST", `/api/undo?id=${entry.id}`, { change: c.id })));
  assert.ok(back.undone, JSON.stringify(back));
  await Promise.all([...(ctx.settling ?? [])]);
  assert.equal(gh.get().projects["org:octo-org:7"].items.find((it) => `${it.content?.repo}#${it.content?.number}` === first.item).values.Status, first.from);
});

test("Move these sends over what the person was shown only: a card moved on GitHub since (the page not read again) is not moved over that, and says why", async () => {
  const gh = setup((w) => {
    w.scopes = ["repo", "project"];
    w.projects["org:octo-org:7"].items.find((it) => it.id === "PVTI_49").values.Status = "Todo";
    w.repos["octo-org/app"].pulls.find((p) => p.number === 67).closes = [49];
  });
  const { entry, snap } = await openProject();
  const ctx = {};
  const [mv] = review(snap()).find((f) => f.rule === "column-behind").moves;
  const valueOf = (key) => gh.get().projects["org:octo-org:7"].items.find((it) => `${it.content?.repo}#${it.content?.number}` === key).values.Status;
  // Someone sets it on GitHub after the page read it.
  const other = ["Todo", "In progress", "Ready", "Done"].find((x) => x !== mv.from && x !== mv.to);
  gh.change((w) => (w.projects["org:octo-org:7"].items.find((it) => `${it.content?.repo}#${it.content?.number}` === mv.item).values.Status = other));
  const since = recorder();
  const r = json(await handle(ctx, req("POST", `/api/marks/move?id=${entry.id}`, { moves: [{ item: mv.item, from: mv.from, to: mv.to }] })));
  await Promise.all([...(ctx.sending ?? [])]);
  assert.equal(r.started.length, 1, "the page's snapshot still says it is as shown");
  assert.equal(valueOf(mv.item), other, "what was set on GitHub stays");
  assert.deepEqual(mutations(since()), []);
  assert.equal(new Changes(entry.id).load().list.filter((c) => c.item === mv.item).length, 0);
  const m = new Marks(entry.id).load().list.find((x) => x.content.item === mv.item);
  assert.equal(m.content.op.from, mv.from, "the mark keeps what the person was shown");
  assert.equal(m.state, "failed");
  assert.deepEqual(m.problem, { by: "check", code: "changed" });
  // Marked again by the person (their own S), it is sent over what is there now.
  await mark(ctx, entry, { items: [mv.item], kind: "field", field: "Status", to: mv.to });
  const again = json(await handle(ctx, req("POST", `/api/marks/send?id=${entry.id}`, { picks: new Marks(entry.id).load().list.filter((x) => x.content.item === mv.item).map((x) => ({ id: x.id, rev: x.rev })) })));
  await Promise.all([...(ctx.sending ?? [])]);
  assert.equal(again.started.length, 1, JSON.stringify(again));
  assert.equal(valueOf(mv.item), mv.to);
  assert.equal(new Changes(entry.id).load().list.find((c) => c.item === mv.item).from, other);
});

test("an item's key is one of the project's own: __proto__ and the like are a bad request (400), not a crash, and nothing is kept", async () => {
  setup((w) => (w.scopes = ["repo", "project"]));
  const { entry } = await openProject();
  const ctx = {};
  for (const items of [["__proto__"], ["constructor"], ["toString"], ["hasOwnProperty"], [K(52), "__proto__"]]) {
    const r = await handle(ctx, req("POST", `/api/marks/set?id=${entry.id}`, { items, kind: "label", name: "bug", to: "add" }));
    assert.equal(r.status, 400, `${items}: ${r.body}`);
  }
  // A key of the right shape that is not the project's: turned down by name.
  const gone = json(await handle(ctx, req("POST", `/api/marks/set?id=${entry.id}`, { items: [K(9999)], kind: "label", name: "bug", to: "add" })));
  assert.deepEqual(gone.refused, [{ item: K(9999), code: "gone" }]);
  // Move these and a close's duplicate: the same keys are no item.
  const mv = await handle(ctx, req("POST", `/api/marks/move?id=${entry.id}`, { moves: [{ item: "__proto__", from: null, to: "Done" }, { item: "constructor", from: null, to: "Done" }] }));
  assert.equal(mv.status, 200, String(mv.body));
  assert.deepEqual(json(mv).refused.map((x) => x.code), ["not-in-project", "not-in-project"]);
  const dup = await handle(ctx, req("POST", `/api/marks/set?id=${entry.id}`, { items: [K(52)], kind: "close", reason: "duplicate", duplicateOf: "__proto__" }));
  assert.equal(dup.status, 400, String(dup.body));
  assert.deepEqual(new Marks(entry.id).load().list, []);
});

test("the marks' calls only from the page: other origins, sites and hosts, GET, a body that is not JSON, no write header are refused; nothing is kept, gh is never asked", async () => {
  setup();
  const { entry } = await openRepos();
  const ctx = {};
  const since = recorder();
  const body = { items: [K(71)], kind: "label", name: "bug", to: "add" };
  const at = `/api/marks/set?id=${entry.id}`;
  const no = [
    req("POST", at, body, { origin: "http://evil.example" }),
    req("POST", at, body, { "sec-fetch-site": "cross-site" }),
    req("POST", at, body, { origin: null }),
    req("POST", at, body, { "sec-fetch-site": null }),
    req("POST", at, body, { "x-tome-project": null }),
    req("POST", at, body, { "content-type": "text/plain" }),
    req("POST", at, "label it", {}),
    req("GET", at),
    req("POST", at, body, { host: "evil.example:4840" }),
  ];
  for (const r of no) {
    const got = await handle(ctx, r);
    assert.ok(got.status >= 400, `${got.status} ${got.body}`);
  }
  assert.equal(fs.existsSync(path.join(dataDir(entry.id), "marks.json")), false);
  for (const call of ["send", "drop", "move"]) {
    const got = await handle(ctx, req("POST", `/api/marks/${call}?id=${entry.id}`, { picks: [{ id: "m1", rev: "x" }], mark: "m1", moves: [] }, { origin: "http://evil.example" }));
    assert.equal(got.status, 403);
  }
  // A page shared over Tailscale may make and send marks (they can be undone).
  const shared = await handle(ctx, req("POST", at, body, { host: "100.70.1.2:4840", hosts: ["100.70.1.2"] }));
  assert.equal(shared.status, 200);
  assert.deepEqual(mutations(since()), []);
});
