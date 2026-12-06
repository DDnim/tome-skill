// What keeps a proposal from going wrong or going twice (the review of
// 12-07): the page's process and the agent's apply never write back an old
// copy of proposals.json; what is sent is what the person saw (its rev,
// worked out from its content, bound to the queue); an error that does not
// say whether it was made counts as no answer, and one sent before is looked
// for first; lookups compare text as GitHub keeps it and only the person's
// own, newer things; the page checks only what the person saw; an edit's
// lines; a comment on a proposal points at no item; the proposal calls only
// from the page; Undo of a draft someone changed, loops of new issues, Undo
// of an undo, two Applies at once; and the page's own words for why.
// Against the fake gh, slowed where two steps must cross.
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
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-project-safety-")));
const LOG = path.join(tmp, "gh.log");
process.env.TOME_PROJECT_GH = path.join(dir, "slow-gh.mjs");
process.env.FAKE_GH_LOG = LOG;
process.env.TOME_PROJECT_HOME = path.join(tmp, "home-0");
process.env.TOME_PROJECT_SETTLE_MS = "0";
process.env.TOME_PROJECT_SEND_GAP_MS = "20";

const { parseSpec, Projects, loadSnapshot, atomicWrite, dataDir } = await import(path.join(scripts, "store.mjs"));
const { sync } = await import(path.join(scripts, "sync.mjs"));
const { apply, Changes } = await import(path.join(scripts, "apply.mjs"));
const { Proposals, startSend } = await import(path.join(scripts, "proposals.mjs"));
const { Comments } = await import(path.join(scripts, "comments.mjs"));
const { handle } = await import(path.join(scripts, "project.mjs"));
const { refusedSurely } = await import(path.join(scripts, "gh.mjs"));
const page = await import(path.join(scripts, "page/changes.js"));
const { tables } = await import(path.join(scripts, "page/words.js"));

const K = (n, repo = "octo-org/app") => `${repo}#${n}`;
let n = 0;
function setup(edit) {
  process.env.TOME_PROJECT_HOME = path.join(tmp, `home-${++n}`);
  process.env.SLOW_OPS = "";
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
const slow = (ops, ms) => Object.assign(process.env, { SLOW_OPS: ops, SLOW_MS: String(ms) });
const calls = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
function recorder() {
  const start = calls().length;
  return () => calls().slice(start);
}
const mutationsOf = (list, field) => list.filter((c) => c.graphql === "mutation" && (!field || c.field === field));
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
  const h = { host: "127.0.0.1:4840", ...(method !== "GET" ? { origin: "http://127.0.0.1:4840", "sec-fetch-site": "same-origin", "x-tome-project": "1", "content-type": "application/json" } : {}), ...headers };
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  return { method, path: url.pathname, query: url.searchParams, headers: h, body: Buffer.from(body === undefined ? "" : JSON.stringify(body)), hosts: [] };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));
async function revs(ctx, entry) {
  const list = json(await handle(ctx, req("GET", `/api/project?id=${entry.id}`))).proposals.list;
  return Object.fromEntries(list.map((p) => [p.id, p.rev]));
}
async function applyOnPage(ctx, entry, ids, seen) {
  seen ??= await revs(ctx, entry);
  const r = json(await handle(ctx, req("POST", `/api/proposals/send?id=${entry.id}`, { picks: ids.map((id) => ({ id, rev: seen[id] })) })));
  await Promise.all([...(ctx.sending ?? [])]);
  await Promise.all([...(ctx.settling ?? [])]);
  return r;
}
const issue = (w, num, repo = "octo-org/app") => w.repos[repo].issues.find((i) => i.number === num);
const said = (w, num, body) => (issue(w, num).thread ?? []).filter((c) => c.body === body);
const kept = (entry, id) => new Proposals(entry.id).get(id);
const proposalsFile = (entry) => path.join(dataDir(entry.id), "proposals.json");
function tamper(entry, f) {
  const v = JSON.parse(fs.readFileSync(proposalsFile(entry), "utf8"));
  f(v);
  atomicWrite(proposalsFile(entry), JSON.stringify(v));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- 1. two processes writing proposals.json ----

test("1. what the page sends or leaves out while the agent's apply asks GitHub stays so: apply never writes back what it read before", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  const comments = new Comments();
  await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "comment", item: "#71", body: "Hello once." }, { do: "comment", item: "#70", body: "Not this one." }] });
  const ctx = {};
  const seen = await revs(ctx, entry);
  slow("RepoIds", 1200);
  // The agent proposes a new issue (its repo's names are read from GitHub) while the person applies p1 and leaves p2 out.
  const agent = apply(entry, snap(), comments, { for: "chat", ops: [{ do: "new-issue", repo: "app", title: "Another", body: "x" }] });
  await sleep(100);
  await applyOnPage(ctx, entry, ["p1"], seen);
  json(await handle(ctx, req("POST", `/api/proposals/leave?id=${entry.id}`, { proposal: "p2" })));
  assert.equal(kept(entry, "p1").state, "sent");
  const r = await agent;
  assert.deepEqual(r.waiting.map((w) => w.proposal), ["p3"]);
  assert.equal(kept(entry, "p1").state, "sent", "still sent after the agent's apply wrote");
  assert.equal(kept(entry, "p2").state, "left", "still left out");
  slow("", 0);
  const again = await applyOnPage(ctx, entry, ["p1"], seen);
  assert.deepEqual(again.started, []);
  assert.equal(said(gh.get(), 71, "Hello once.").length, 1, "sent once");
});

test("1. the change log is written in one step under its lock: two writers never lose a record", async () => {
  setup();
  const { entry } = await openRepos();
  const log = new Changes(entry.id);
  const lockFile = `${log.file}.lock`;
  // A lock left by a process that is gone is taken over; one held by a live process is waited for.
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  fs.writeFileSync(lockFile, JSON.stringify({ pid: 999999, at: new Date().toISOString() }));
  log.add({ do: "label", what: "a" });
  const child = spawnSync(process.execPath, ["--input-type=module", "-e", `const { Changes } = await import(${JSON.stringify(path.join(scripts, "apply.mjs"))}); const log = new Changes(${JSON.stringify(entry.id)}); for (let i = 0; i < 30; i++) log.add({ do: "label", what: "child " + i });`], { env: process.env, encoding: "utf8" });
  assert.equal(child.status, 0, child.stderr);
  for (let i = 0; i < 30; i++) log.add({ do: "label", what: `here ${i}` });
  const ids = log.load().list.map((c) => c.id);
  assert.equal(ids.length, 61);
  assert.equal(new Set(ids).size, 61, "every record has its own id");
  assert.ok(!fs.existsSync(lockFile), "the lock is given back");
});

// ---- 2. what is sent is what the person saw ----

test("2. the agent's replace started just before Apply does not change what is sent: a queued one is not replaced", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  const comments = new Comments();
  await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "comment", item: "#71", body: "one" }, { do: "edit", item: "#62", title: "Title A" }] });
  const ctx = {};
  const seen = await revs(ctx, entry);
  slow("AddComment", 800);
  const agent = apply(entry, snap(), comments, { for: "chat", ops: [{ do: "edit", item: "#62", title: "Another title", replaces: "p2" }] });
  const r = await applyOnPage(ctx, entry, ["p1", "p2"], seen);
  assert.deepEqual(r.started, ["p1", "p2"]);
  const a = await agent;
  assert.match(a.refused[0].why, /being sent/);
  assert.equal(issue(gh.get(), 62).title, "Title A", "what the person accepted");
  assert.equal(kept(entry, "p2").state, "sent");
});

test("2. content changed under an unchanged rev is not sent: the rev is worked out from the content, at Apply and again just before sending", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body: "What the person saw." }, { do: "comment", item: "#70", body: "Seen too." }] });
  const ctx = {};
  const seen = await revs(ctx, entry);
  // Changed on disk before Apply, its stored rev left as it was.
  tamper(entry, (v) => (v.list[0].content.body = "Something else."));
  const r = await applyOnPage(ctx, entry, ["p1"], seen);
  assert.deepEqual(r.started, []);
  assert.equal(r.refused[0].changed, true);
  // Changed after Apply, while the target is read again: not sent either.
  slow("ItemText", 600);
  const started = startSend(entry, [{ id: "p2", rev: seen.p2 }]);
  const run = started.run();
  await sleep(250);
  tamper(entry, (v) => (v.list[1].content.body = "Changed while queued."));
  await run;
  const w = gh.get();
  assert.equal(said(w, 71, "Something else.").length + said(w, 70, "Changed while queued.").length + said(w, 70, "Seen too.").length, 0, "nothing sent");
  assert.equal(kept(entry, "p2").problem.by, "changed");
});

test("2. one queued by a process that still runs is not replaced or withdrawn, however long ago; one whose process is gone waits again", async () => {
  setup();
  const { entry, snap } = await openRepos();
  const comments = new Comments();
  await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "comment", item: "#71", body: "one" }] });
  const old = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  tamper(entry, (v) => (v.list[0].queued = { at: old, pid: process.ppid, rev: "x" }));
  const r = await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "comment", item: "#71", body: "two", replaces: "p1" }, { do: "withdraw", proposal: "p1" }] });
  assert.equal(r.refused.length, 2);
  assert.ok(r.refused.every((x) => /being sent/.test(x.why)));
  tamper(entry, (v) => (v.list[0].queued = { at: old, pid: 999999, rev: "x" }));
  const again = await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "comment", item: "#71", body: "two", replaces: "p1" }] });
  assert.deepEqual(again.waiting.map((w) => w.proposal), ["p1"]);
});

// ---- 3. an error that does not say whether it was made ----

test("3. GitHub's errors: a typed refusal made nothing; an untyped one may come after the write", () => {
  assert.equal(refusedSurely({ type: "UNPROCESSABLE", message: "Body can't be blank" }), true);
  assert.equal(refusedSurely({ type: "FORBIDDEN", message: "Resource not accessible" }), true);
  assert.equal(refusedSurely({ message: "Field 'x' doesn't exist", extensions: { code: "undefinedField" } }), true);
  assert.equal(refusedSurely({ message: "Something went wrong while executing your query. This may be the result of a timeout." }), false);
  assert.equal(refusedSurely({ type: "SERVICE_UNAVAILABLE", message: "try again" }), false);
});

test("3. an error answered after the comment was made is no answer: looked for, found, and never sent twice", async () => {
  const body = "Made, then an error.";
  const gh = setup((w) => (w.refuse = [{ field: "addComment", type: null, made: true, once: true, message: "Something went wrong while executing your query. This may be the result of a timeout, or it could be a GitHub bug." }]));
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body }] });
  const ctx = {};
  await applyOnPage(ctx, entry, ["p1"]);
  const p = kept(entry, "p1");
  assert.equal(p.state, "sent");
  assert.equal(p.sent.found, true);
  assert.equal(said(gh.get(), 71, body).length, 1);
});

test("3. one GitHub turned down that was made all the same is looked for before it is sent again", async () => {
  const body = "Turned down, yet there.";
  const gh = setup((w) => (w.refuse = [{ field: "addComment", type: "FORBIDDEN", made: true, once: true, message: "Resource not accessible by integration" }]));
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body }] });
  const ctx = {};
  await applyOnPage(ctx, entry, ["p1"]);
  assert.equal(kept(entry, "p1").state, "failed");
  assert.deepEqual(kept(entry, "p1").problem, { by: "github", code: "gh" });
  const since = recorder();
  await applyOnPage(ctx, entry, ["p1"]);
  assert.equal(kept(entry, "p1").state, "sent");
  assert.equal(kept(entry, "p1").sent.found, true);
  assert.equal(mutationsOf(since(), "addComment").length, 0, "not sent again");
  assert.equal(said(gh.get(), 71, body).length, 1);
});

test("3. an untyped error that made nothing: unsure, looked for, and sent once when the person applies again", async () => {
  const body = "Not made the first time.";
  const gh = setup((w) => (w.refuse = [{ field: "addComment", type: null, once: true, message: "Something went wrong while executing your query." }]));
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body }] });
  const ctx = {};
  await applyOnPage(ctx, entry, ["p1"]);
  assert.equal(kept(entry, "p1").state, "unsure");
  assert.equal(kept(entry, "p1").problem.by, "lost");
  await applyOnPage(ctx, entry, ["p1"]);
  assert.equal(kept(entry, "p1").state, "sent");
  assert.equal(said(gh.get(), 71, body).length, 1);
});

// ---- 4. what is looked for ----

test("4. a lost comment is found though GitHub keeps its line ends and spaces otherwise; another's, or an older one of the person's, is not it", async () => {
  const body = "Line one\nLine two";
  const gh = setup((w) => (w.lose = [{ field: "addComment", made: false }]));
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body }, { do: "comment", item: "#70", body }] });
  const ctx = {};
  await applyOnPage(ctx, entry, ["p1"]);
  assert.equal(kept(entry, "p1").state, "unsure");
  // The person's own, after it was sent, as GitHub may keep it: \r\n and spaces at a line's end.
  gh.change((w) => issue(w, 71).thread.push({ id: "IC_x1", by: "monalisa", at: new Date().toISOString(), body: "Line one  \r\nLine two\r\n" }));
  const since = recorder();
  await applyOnPage(ctx, entry, ["p1"]);
  assert.equal(kept(entry, "p1").sent.found, true);
  assert.equal(mutationsOf(since()).length, 0);
  // On #70: the same words by someone else after it, and by the person an hour before it: neither is it.
  gh.change((w) => (w.lose = [{ field: "addComment", made: false }]));
  await applyOnPage(ctx, entry, ["p2"]);
  assert.equal(kept(entry, "p2").state, "unsure");
  gh.change((w) => {
    issue(w, 70).thread = [...(issue(w, 70).thread ?? []), { id: "IC_x2", by: "hubot", at: new Date().toISOString(), body }, { id: "IC_x3", by: "monalisa", at: new Date(Date.now() - 3600 * 1000).toISOString(), body }];
  });
  const again = recorder();
  await applyOnPage(ctx, entry, ["p2"]);
  assert.equal(kept(entry, "p2").state, "sent");
  assert.ok(!kept(entry, "p2").sent.found, "sent, not found");
  assert.equal(mutationsOf(again(), "addComment").length, 1);
});

test("4. a lost draft is found only when the person made it, after it was sent", async () => {
  const gh = setup((w) => {
    w.scopes = ["repo", "project"];
    w.lose = [{ field: "addProjectV2DraftIssue", made: false }];
  });
  const { entry, snap } = await openProject();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "draft", title: "Release notes", body: "What changed." }] });
  const ctx = {};
  await applyOnPage(ctx, entry, ["p1"]);
  assert.equal(kept(entry, "p1").state, "unsure");
  gh.change((w) => {
    const p = w.projects["org:octo-org:7"];
    p.items.push({ id: "PVTI_other", archived: false, values: {}, draft: { id: "DI_other", title: "Release notes", body: "What changed.", creator: "hubot", createdAt: new Date().toISOString(), assignees: [] } });
    p.items.push({ id: "PVTI_nomaker", archived: false, values: {}, draft: { id: "DI_nomaker", title: "Release notes", body: "What changed.", createdAt: new Date().toISOString(), assignees: [] } });
  });
  const since = recorder();
  await applyOnPage(ctx, entry, ["p1"]);
  assert.equal(kept(entry, "p1").state, "sent");
  assert.ok(!kept(entry, "p1").sent.found, "another's draft is not it");
  assert.equal(mutationsOf(since(), "addProjectV2DraftIssue").length, 1);
});

// ---- 5. the page checks only what the person saw ----

test("5. Changes checks only what the person saw: one that comes while it is open is new, one the agent changed is revised; neither is checked", () => {
  const check = new Map();
  const seen = new Map();
  const a = { id: "p1", rev: "r1", state: "waiting" };
  const failed = { id: "p2", rev: "r2", state: "failed" };
  page.lookAt([a, failed], seen);
  assert.equal(page.checked(a, { check, seen }), true, "seen when Changes opened: checked");
  assert.equal(page.checked(failed, { check, seen }), false, "GitHub said no: only when checked again");
  const b = { id: "p3", rev: "r3", state: "waiting" };
  assert.equal(page.freshness(b, seen), "new");
  assert.equal(page.checked(b, { check, seen }), false);
  page.setChecked(b, true, { check, seen });
  assert.equal(page.checked(b, { check, seen }), true);
  const revised = { ...a, rev: "r1b" };
  assert.equal(page.freshness(revised, seen), "revised");
  assert.equal(page.checked(revised, { check, seen }), false, "revised: not checked until checked again");
  page.setChecked(b, true, { check, seen });
  assert.equal(page.checked({ ...b, rev: "r3b" }, { check, seen }), false, "checked, then changed: not checked");
  assert.equal(page.checked({ ...a, stale: true }, { check, seen }), false, "a stale edit cannot be checked");
  // One that came while Changes was open stays new when Changes is closed and opened again: only the person's check makes it seen.
  const late = { id: "p4", rev: "r4", state: "waiting" };
  page.arrive([a, late], seen);
  assert.equal(seen.get("p1"), "r1", "what was seen keeps its rev");
  assert.equal(page.freshness(late, seen), "new");
  page.lookAt([a, late], seen);
  assert.equal(page.freshness(late, seen), "new", "Changes opened again: still new");
  assert.equal(page.checked(late, { check, seen }), false, "and still not checked");
  page.setChecked(late, true, { check, seen });
  assert.equal(page.freshness(late, seen), null);
  assert.equal(page.checked(late, { check, seen }), true, "checked by the person");
  // ⇧⌘↵ applies only with Changes open and no text box taking the keys.
  assert.equal(page.appliesOnKeys({ inField: false, changesOpen: true, waiting: 2 }), true);
  assert.equal(page.appliesOnKeys({ inField: true, changesOpen: true, waiting: 2 }), false, "in the comment box: the pending comments go");
  assert.equal(page.appliesOnKeys({ inField: false, changesOpen: false, waiting: 2 }), false);
  assert.equal(page.appliesOnKeys({ inField: false, changesOpen: true, waiting: 0 }), false);
});

// ---- 6. an edit's lines ----

test("6. an edited description shows the lines it takes out and puts in, with a few kept around them", () => {
  const before = ["# Title", "one", "two", "three", "four", "five", "six", "seven", "old line", "end"].join("\n");
  const after = ["# Title", "one", "two", "three", "four", "five", "six", "seven", "new line", "added", "end"].join("\r\n");
  const d = page.lineDiff(before, after);
  assert.deepEqual(d.filter((x) => x.t !== "=").map((x) => x.t + x.s), ["-old line", "+new line", "+added"]);
  assert.equal(d.filter((x) => x.t === "=").length, 9, "\\r\\n is not a change");
  const rows = page.diffRows(d, 2);
  assert.deepEqual(rows[0], { t: "…", n: 6 });
  assert.deepEqual(rows.slice(1).map((x) => x.t), ["=", "=", "-", "+", "+", "="]);
  const big = Array.from({ length: 700 }, (_, i) => `a${i}`).join("\n");
  const big2 = Array.from({ length: 700 }, (_, i) => `b${i}`).join("\n");
  const huge = page.lineDiff(big, big2);
  assert.equal(huge.length, 1400, "past a size: taken out and put in");
});

// ---- 7. a comment on a proposal points at no item ----

test("7. a comment on a proposal does not count as pointing at its item: what it asks there is proposed; replaces and withdraw act", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  const comments = new Comments();
  // From a comment on #66: closing another issue as its duplicate is proposed (that one was not pointed at).
  const on66 = comments.add(entry, snap(), { anchor: { items: [K(66)] }, text: "close the one this duplicates", send: true });
  const first = await apply(entry, snap(), comments, { for: on66.id, ops: [{ do: "close", item: "#58", reason: "duplicate", duplicateOf: "#66" }] });
  const pid = first.waiting[0].proposal;
  const ctx = {};
  // The person, on that proposal: "not yet", naming #58.
  const made = json(await handle(ctx, req("POST", `/api/comments?id=${entry.id}`, { op: "new", anchor: { items: [], proposal: { id: pid } }, text: "do not close #58 yet", send: true })));
  assert.deepEqual(made.thread.anchor.items.map((i) => i.key), [K(58)], "shown on its item");
  const since = recorder();
  const r = await apply(entry, snap(), comments, { for: made.thread.id, ops: [{ do: "close", item: "#58" }, { do: "label", item: "#58", add: ["bug"] }] });
  assert.deepEqual(r.done, []);
  assert.equal(r.waiting.length, 2, "proposed, not sent");
  assert.equal(kept(entry, r.waiting[0].proposal).reason.code, "about-proposal");
  assert.equal(mutationsOf(since()).length, 0);
  assert.equal(issue(gh.get(), 58).state ?? "OPEN", "OPEN");
  const w = await apply(entry, snap(), comments, { for: made.thread.id, ops: [{ do: "withdraw", proposal: pid }] });
  assert.deepEqual(w.withdrawn.map((x) => x.proposal), [pid]);
});

// ---- 8. the calls that send are the page's only ----

test("8. the proposal calls need the page's own Origin and Sec-Fetch-Site: same-origin; the proposals command shows no rev", async () => {
  setup();
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body: "x" }] });
  const ctx = {};
  const seen = await revs(ctx, entry);
  const at = `/api/proposals/send?id=${entry.id}`;
  const body = { picks: [{ id: "p1", rev: seen.p1 }] };
  const since = recorder();
  for (const [why, headers] of [
    ["no Origin", { origin: null }],
    ["another port", { origin: "http://127.0.0.1:9999" }],
    ["no Sec-Fetch-Site", { "sec-fetch-site": null }],
    ["same-site", { "sec-fetch-site": "same-site" }],
    ["none (typed in the address bar)", { "sec-fetch-site": "none" }],
  ]) {
    const r = await handle(ctx, req("POST", at, body, headers));
    assert.equal(r.status, 403, why);
  }
  assert.equal(mutationsOf(since()).length, 0, "gh was never asked to change anything");
  assert.equal(kept(entry, "p1").state, "waiting");
  const out = spawnSync(process.execPath, [path.join(scripts, "project.mjs"), "proposals", entry.id], { env: process.env, encoding: "utf8" });
  assert.equal(out.status, 0, out.stderr);
  assert.ok(!/"rev"/.test(out.stdout), "no rev to send with");
  assert.match(fs.readFileSync(path.join(scripts, "../SKILL.md"), "utf8"), /Never call the page's address/);
});

// ---- 9. the small ones ----

test("9. Undo of a new draft deletes only one nobody changed: not when its fields or assignees were set since", async () => {
  const gh = setup((w) => {
    w.scopes = ["repo", "project"];
    w.projects["org:octo-org:7"].workflows.itemAdded = true;
  });
  const { entry, snap } = await openProject();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "draft", title: "Left alone", body: "x" }, { do: "draft", title: "Moved by a person", body: "y" }, { do: "draft", title: "Given to someone", body: "z" }] });
  const ctx = { projects: new Projects() };
  await applyOnPage(ctx, entry, ["p1", "p2", "p3"]);
  const log = new Changes(entry.id).load().list;
  const idOf = (title) => log.find((c) => c.do === "draft" && c.made.title === title);
  assert.equal(idOf("Left alone").seen.fields.Status, "Todo", "the workflow's Status, seen after it was made");
  gh.change((w) => {
    const items = w.projects["org:octo-org:7"].items;
    items.find((it) => it.id === idOf("Moved by a person").made.itemId).values.Priority = "P1";
    items.find((it) => it.id === idOf("Given to someone").made.itemId).draft.assignees.push("hubot");
  });
  const undoIt = async (c) => json(await handle(ctx, req("POST", `/api/undo?id=${entry.id}`, { change: c.id })));
  assert.ok((await undoIt(idOf("Left alone"))).undone);
  assert.match((await undoIt(idOf("Moved by a person"))).refused, /Priority/);
  assert.match((await undoIt(idOf("Given to someone"))).refused, /assignees/);
  const items = gh.get().projects["org:octo-org:7"].items;
  assert.ok(!items.some((it) => it.id === idOf("Left alone").made.itemId), "deleted");
  assert.ok(items.some((it) => it.id === idOf("Moved by a person").made.itemId), "kept");
});

test("9. replaces cannot make two new issues wait for each other", async () => {
  setup();
  const { entry, snap } = await openRepos();
  const comments = new Comments();
  await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "new-issue", ref: "a", repo: "app", title: "First", body: "x" }, { do: "new-issue", repo: "app", title: "Second", body: "y", parent: { proposal: "a" } }] });
  assert.deepEqual(kept(entry, "p2").needs, ["p1"]);
  const r = await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "new-issue", repo: "app", title: "First", body: "x", parent: { proposal: "p2" }, replaces: "p1" }] });
  assert.match(r.refused[0].why, /wait for itself, through p2 → p1/);
  assert.deepEqual(kept(entry, "p1").needs, []);
});

test("9. Undo of an undo is turned down plainly, for a change and for what was said", async () => {
  setup();
  const { entry, snap } = await openRepos();
  const comments = new Comments();
  await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "label", item: "#71", add: ["bug"] }, { do: "comment", item: "#70", body: "Hi." }] });
  const ctx = {};
  await applyOnPage(ctx, entry, ["p1"]);
  const undoIt = async (id) => handle(ctx, req("POST", `/api/undo?id=${entry.id}`, { change: id }));
  const first = new Changes(entry.id).load().list;
  for (const c of first) assert.ok(json(await undoIt(c.id)).undone, c.what);
  for (const back of new Changes(entry.id).load().list.filter((c) => c.undoOf)) {
    const r = await undoIt(back.id);
    assert.equal(r.status, 200);
    assert.match(json(r).refused, /itself the undo of/);
  }
});

test("9. two Applies close together are sent one after another, a gap apart", async () => {
  setup();
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body: "a" }, { do: "comment", item: "#70", body: "b" }] });
  const ctx = {};
  const seen = await revs(ctx, entry);
  process.env.TOME_PROJECT_SEND_GAP_MS = "300";
  try {
    const since = recorder();
    const one = handle(ctx, req("POST", `/api/proposals/send?id=${entry.id}`, { picks: [{ id: "p1", rev: seen.p1 }] }));
    const two = handle(ctx, req("POST", `/api/proposals/send?id=${entry.id}`, { picks: [{ id: "p2", rev: seen.p2 }] }));
    await Promise.all([one, two]);
    await Promise.all([...(ctx.sending ?? [])]);
    const sent = mutationsOf(since(), "addComment");
    assert.equal(sent.length, 2);
    assert.ok(sent[1].at - sent[0].at >= 290, `${sent[1].at - sent[0].at} ms apart`);
  } finally {
    process.env.TOME_PROJECT_SEND_GAP_MS = "20";
  }
});

test("9. a group's head in Changes is all text", () => {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const html = page.groupHead([{ for: { thread: "x", n: '<img src=x onerror="alert(1)">' }, said: "<b>hi</b>" }], { esc, t: (s) => s });
  assert.ok(!/<img|<b>/.test(html), html);
});

// ---- 10. the page's own words for why ----

test("10. why one waits, or was not sent, is said in the page's words: a check here is not GitHub turning it down", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  const comments = new Comments();
  const t = (text, values = {}) => {
    let out = tables.zh[text] ?? `(no zh) ${text}`;
    for (const [k, v] of Object.entries(values)) out = out.replace(`{${k}}`, String(v));
    return out;
  };
  const on71 = comments.add(entry, snap(), { anchor: { items: [K(71)] }, text: "tidy this", send: true });
  await apply(entry, snap(), comments, { for: on71.id, ops: [{ do: "label", item: "#70", add: ["bug"] }, { do: "edit", item: "#62", title: "Clearer title" }] });
  await apply(entry, snap(), comments, { for: "chat", ops: [1, 2, 3, 4, 5, 6].map((i) => ({ do: "label", item: `#${[58, 61, 62, 64, 66, 70][i - 1]}`, add: ["docs"] })) });
  const ctx = {};
  let list = json(await handle(ctx, req("GET", `/api/project?id=${entry.id}`))).proposals.list;
  const notPointed = list.find((p) => p.id === "p1");
  assert.deepEqual(notPointed.reason, { code: "not-pointed", comment: on71.n });
  assert.equal(page.reasonText(notPointed, t), t("Comment {n} does not point at this item, so it waits for you", { n: on71.n }));
  assert.equal(page.reasonText(list.find((p) => p.id === "p3"), t), t("Said in the chat: {count} items at once, more than {max}, so they wait for you", { count: 6, max: 5 }));
  assert.equal(page.reasonText(list.find((p) => p.id === "p2"), t), null, "said in the person's name: no reason needed");
  // Edited on GitHub after it was proposed: our check holds it back; GitHub never saw it.
  gh.change((w) => (issue(w, 62).title = "Someone else's title"));
  await applyOnPage(ctx, entry, ["p2"]);
  list = json(await handle(ctx, req("GET", `/api/project?id=${entry.id}`))).proposals.list;
  const stale = list.find((p) => p.id === "p2");
  assert.deepEqual(stale.problem, { by: "check", code: "stale" });
  const said = page.problemText(stale, t);
  assert.equal(said.kind, "held");
  assert.ok(!said.text.includes("GitHub 拒绝"), said.text);
  assert.match(said.text, /重新提/);
  // GitHub turning one down is GitHub's words, under the page's.
  const refused = page.problemText({ state: "failed", error: "Resource not accessible", problem: { by: "github", code: "gh" } }, t);
  assert.equal(refused.text, "GitHub 拒绝了：Resource not accessible");
  for (const problem of [{ by: "check", code: "gone" }, { by: "check", code: "archived" }, { by: "check", code: "missing" }, { by: "check", code: "unread" }, { by: "check", code: "other" }, { by: "lost", code: "no-answer" }, { by: "lost", code: "look-failed" }, { by: "changed", code: "changed" }, { by: "wait", code: "waits", on: "p9" }]) {
    const x = page.problemText({ state: "failed", problem }, t);
    assert.ok(x && !x.text.startsWith("(no zh)") && !/[A-Za-z]{6,}/.test(x.text.replace(/GitHub|Apply|agent|issue|repo/g, "")), JSON.stringify([problem, x]));
  }
});
