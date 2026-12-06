// Sending again without sending twice (the second review of 12-07): what
// an unclear answer may have made is looked for by time, page by page, back
// to that try, and when that cannot be done it is said and nothing is sent;
// an unclear one is not sent again while its last request may still land;
// only an unclear try is looked for, among what was made after it, never
// what another change made, and a change it recorded already is it; every
// kind shows on the page all that changes what is sent; the lock is taken
// over by one process only, and one left behind holds a process 2 s at most;
// one a live process still sends stays sending everywhere; two Undos at once
// put back once, and Undo compares text as the lookups do. Against the fake
// gh, slowed where two processes must cross; a second page process is
// child-send.mjs.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { makeWorld } from "./world.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const scripts = path.join(dir, "../../../skills/tome-project/scripts");
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-project-again-")));
const LOG = path.join(tmp, "gh.log");
process.env.TOME_PROJECT_GH = path.join(dir, "slow-gh.mjs");
process.env.FAKE_GH_LOG = LOG;
process.env.TOME_PROJECT_HOME = path.join(tmp, "home-0");
process.env.TOME_PROJECT_SETTLE_MS = "0";
process.env.TOME_PROJECT_SEND_GAP_MS = "20";
process.env.TOME_PROJECT_RETRY_MS = "0";

const { parseSpec, Projects, loadSnapshot, atomicWrite, dataDir, withLock, takeOver } = await import(path.join(scripts, "store.mjs"));
const { sync } = await import(path.join(scripts, "sync.mjs"));
const { apply, Changes, undo } = await import(path.join(scripts, "apply.mjs"));
const { Proposals, startSend, proposalsView, leave } = await import(path.join(scripts, "proposals.mjs"));
const { Comments } = await import(path.join(scripts, "comments.mjs"));
const { handle } = await import(path.join(scripts, "project.mjs"));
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
const calls = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
function recorder() {
  const start = calls().length;
  return () => calls().slice(start);
}
const mutationsOf = (list, field) => list.filter((c) => c.graphql === "mutation" && (!field || c.field === field));
const queriesOf = (list, op) => list.filter((c) => c.graphql === "query" && c.op === op);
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
function req(method, target, body) {
  const url = new URL(target, "http://x");
  const h = { host: "127.0.0.1:4840", ...(method !== "GET" ? { origin: "http://127.0.0.1:4840", "sec-fetch-site": "same-origin", "x-tome-project": "1", "content-type": "application/json" } : {}) };
  return { method, path: url.pathname, query: url.searchParams, headers: h, body: Buffer.from(body === undefined ? "" : JSON.stringify(body)), hosts: [] };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));
const revs = (entry) => Object.fromEntries(proposalsView(entry).list.map((p) => [p.id, p.rev]));
/** Sends as the page's process does, and waits for the end. */
async function sendNow(entry, ids, seen = revs(entry)) {
  const r = startSend(entry, ids.map((id) => ({ id, rev: seen[id] })), { by: "page" });
  if (r.started.length) await r.run();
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
/** As if the person's process had sent it at `at` and no clear answer came. */
const unclearAt = (entry, id, at) => tamper(entry, (v) => Object.assign(v.list.find((p) => p.id === id), { state: "unsure", tried: { first: at, at, unclear: at } }));
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const later = (iso, ms) => new Date(Date.parse(iso) + ms).toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(ms, f) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (f()) return true;
    await sleep(25);
  }
  return false;
}
/** A second page process sending the picks: only this test's own child. */
const child = (entry, picks, env) => spawn(process.execPath, [path.join(dir, "child-send.mjs"), entry.id, JSON.stringify(picks)], { env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
const ended = (proc) => new Promise((r) => (proc.exitCode !== null || proc.signalCode !== null ? r() : proc.on("close", r)));
const en = (text, values = {}) => Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), text);

// ---- 1. looked for by time, page by page ----

test("1. a crash in the middle of twelve new issues, the rest sent first: the first is found all the same, pages back, and never made twice", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  const ops = Array.from({ length: 12 }, (_, i) => ({ do: "new-issue", repo: "app", title: `N${i + 1}`, body: `b${i + 1}`, ...(i === 0 ? { blockedBy: ["#49"] } : {}) }));
  assert.equal((await apply(entry, snap(), new Comments(), { for: "chat", ops })).waiting.length, 12);
  const seen = revs(entry);
  // The page's process dies while p1's blocker is added (its issue is made).
  const a = child(entry, Object.keys(seen).map((id) => ({ id, rev: seen[id] })), { SLOW_OPS: "AddBlockedBy", SLOW_MS: "2000" });
  assert.ok(await until(8000, () => gh.get().repos["octo-org/app"].issues.some((i) => i.title === "N1")), "N1 made");
  await sleep(200);
  a.kill("SIGKILL");
  await ended(a);
  await sleep(2500); // its gh request, left running, ends
  const states = new Proposals(entry.id).load().list.map((p) => p.state);
  assert.deepEqual([states[0], new Set(states.slice(1))], ["unsure", new Set(["waiting"])]);
  // The rest go first; and sixty more of the person's are made: N1 is far past their newest fifty.
  assert.equal((await sendNow(entry, Object.keys(seen).slice(1))).started.length, 11);
  gh.change((w) => {
    for (let i = 0; i < 60; i++) w.repos["octo-org/app"].issues.push({ number: 500 + i, title: `Other ${i}`, body: "", state: "OPEN", author: "monalisa", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), labels: [], assignees: [], thread: [] });
  });
  const since = recorder();
  await sendNow(entry, ["p1"]);
  assert.equal(kept(entry, "p1").state, "sent");
  assert.equal(kept(entry, "p1").sent.found, true);
  assert.ok(queriesOf(since(), "LookIssues").length >= 2, "looked a page further back");
  assert.equal(mutationsOf(since(), "createIssue").length, 0);
  assert.equal(gh.get().repos["octo-org/app"].issues.filter((i) => i.title === "N1").length, 1, "made once");
});

test("1. a comment and a draft are found pages back, back to their unclear try", async () => {
  const gh = setup((w) => (w.scopes = ["repo", "project"]));
  const { entry, snap } = await openProject();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#62", body: "Found pages back." }, { do: "draft", title: "Paged draft", body: "x" }] });
  const T = ago(10 * 60 * 1000);
  unclearAt(entry, "p1", T);
  unclearAt(entry, "p2", T);
  gh.change((w) => {
    const thread = (issue(w, 62).thread ??= []);
    thread.push({ id: "IC_mine", by: "monalisa", at: later(T, 5000), body: "Found pages back." });
    for (let i = 0; i < 60; i++) thread.push({ id: `IC_chat${i}`, by: "hubot", at: later(T, 10000 + i), body: `chatter ${i}` });
    const items = w.projects["org:octo-org:7"].items;
    items.push({ id: "PVTI_mine", archived: false, values: {}, draft: { id: "DI_mine", title: "Paged draft", body: "x", creator: "monalisa", createdAt: later(T, 5000), assignees: [] } });
    for (let i = 0; i < 60; i++) items.push({ id: `PVTI_more${i}`, archived: false, values: {}, draft: { id: `DI_more${i}`, title: `More ${i}`, body: "", creator: "hubot", createdAt: later(T, 10000 + i), assignees: [] } });
  });
  const since = recorder();
  await sendNow(entry, ["p1", "p2"]);
  assert.equal(kept(entry, "p1").sent?.made?.commentId, "IC_mine");
  assert.equal(kept(entry, "p2").sent?.made?.itemId, "PVTI_mine");
  assert.ok(queriesOf(since(), "LookComments").length >= 2 && queriesOf(since(), "LookDrafts").length >= 2, "a page further back");
  assert.equal(mutationsOf(since()).filter((m) => ["addComment", "addProjectV2DraftIssue"].includes(m.field)).length, 0, "nothing sent again");
});

test("1. past 300 read without reaching its try, it cannot be told whether it was made: not sent, and the page says what to do", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body: "Lost in the crowd." }] });
  const T = ago(10 * 60 * 1000);
  unclearAt(entry, "p1", T);
  gh.change((w) => {
    const thread = (issue(w, 71).thread ??= []);
    for (let i = 0; i < 320; i++) thread.push({ id: `IC_c${i}`, by: "hubot", at: later(T, 1000 + i), body: `chatter ${i}` });
  });
  const since = recorder();
  await sendNow(entry, ["p1"]);
  const p = kept(entry, "p1");
  assert.equal(p.state, "unsure");
  assert.deepEqual(p.problem, { by: "lost", code: "too-far" });
  assert.equal(mutationsOf(since(), "addComment").length, 0, "not sent");
  assert.equal(queriesOf(since(), "LookComments").length, 6, "300, then it stops");
  const shown = proposalsView(entry).list.find((x) => x.id === "p1");
  assert.match(page.problemText(shown, en).text, /could not be looked for far enough back. Look on GitHub/);
});

// ---- 2. an unclear one waits while its last request may still land ----

test("2. the page's process ends while it sends, and its request lands later: not sent again until it may have, then found (sent once)", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body: "Orphan check." }] });
  const seen = revs(entry);
  process.env.TOME_PROJECT_RETRY_MS = "3000";
  try {
    const a = child(entry, [{ id: "p1", rev: seen.p1 }], { SLOW_OPS: "AddComment", SLOW_MS: "1200" });
    assert.ok(await until(8000, () => kept(entry, "p1").state === "sending"));
    await sleep(200);
    a.kill("SIGTERM");
    await ended(a);
    // Applied again at once: not now.
    const r = startSend(entry, [{ id: "p1", rev: seen.p1 }]);
    assert.deepEqual(r.started, []);
    assert.ok(r.refused[0].wait > 0 && r.refused[0].wait <= 3, JSON.stringify(r.refused));
    // On the page: it counts down, and cannot be checked meanwhile.
    const shown = proposalsView(entry).list.find((x) => x.id === "p1");
    assert.ok(shown.retryAt);
    assert.equal(page.checked(shown, { check: new Map([["p1", true]]), seen: new Map([["p1", shown.rev]]) }), false);
    assert.equal(page.problemText(shown, en).retry, true);
    // Its request lands meanwhile; once the time has passed, it is looked for and found.
    assert.ok(await until(6000, () => !proposalsView(entry).list.find((x) => x.id === "p1").retryAt));
    await sendNow(entry, ["p1"], seen);
    assert.equal(kept(entry, "p1").state, "sent");
    assert.equal(kept(entry, "p1").sent.found, true);
    assert.equal(said(gh.get(), 71, "Orphan check.").length, 1, "once");
  } finally {
    process.env.TOME_PROJECT_RETRY_MS = "0";
  }
});

test("2. the countdown: how long, not checked until it ends, then as any unclear one", () => {
  const x = { id: "p1", rev: "r", state: "unsure", retryAt: new Date(Date.now() + 5000).toISOString(), problem: { by: "lost", code: "no-answer" } };
  const opts = { check: new Map([["p1", true]]), seen: new Map([["p1", "r"]]) };
  assert.equal(page.retryIn(x), 5);
  assert.equal(page.checked(x, opts), false);
  const t = (text, v = {}) => en(tables.zh[text] ?? `(no zh) ${text}`, v);
  assert.match(page.problemText(x, t).text, /5 秒后/);
  assert.equal(page.retryIn(x, Date.now() + 6000), 0);
  const after = { ...x, retryAt: undefined };
  assert.equal(page.checked(after, opts), true);
  assert.ok(!page.problemText(after, t).retry);
});

// ---- 3. looked for only after an unclear try; never what another made ----

test("3. one GitHub clearly turned down is sent again without looking: words the person wrote by hand are not taken for it, and Undo leaves them", async () => {
  const words = "Thanks, looking at it.";
  const gh = setup((w) => (w.refuse = [{ field: "addComment", type: "FORBIDDEN", once: true, message: "Resource not accessible by integration" }]));
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body: words }] });
  const seen = revs(entry);
  await sendNow(entry, ["p1"], seen);
  assert.equal(kept(entry, "p1").state, "failed");
  assert.ok(!kept(entry, "p1").tried.unclear, "a clear answer");
  gh.change((w) => issue(w, 71).thread.push({ id: "IC_byhand", by: "monalisa", at: new Date().toISOString(), body: words }));
  const since = recorder();
  await sendNow(entry, ["p1"], seen);
  const p = kept(entry, "p1");
  assert.equal(p.state, "sent");
  assert.ok(!p.sent.found);
  assert.notEqual(p.sent.made.commentId, "IC_byhand");
  assert.equal(queriesOf(since(), "LookComments").length, 0, "not looked for");
  const u = await undo(entry, loadSnapshot(entry.id), p.sent.change, { by: "page" });
  assert.ok(u.undone, JSON.stringify(u));
  const thread = issue(gh.get(), 71).thread;
  assert.ok(thread.some((c) => c.id === "IC_byhand"), "the person's own words stay");
  assert.equal(thread.filter((c) => c.body === words).length, 1);
});

test("3. two with the same words: what the first made is not taken for the second's", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  const comments = new Comments();
  await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "comment", item: "#71", body: "+1" }] });
  await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "comment", item: "#71", body: "+1" }] });
  await sendNow(entry, ["p1"]);
  gh.change((w) => (w.lose = [{ field: "addComment", made: false }]));
  await sendNow(entry, ["p2"]);
  assert.equal(kept(entry, "p2").state, "unsure");
  assert.deepEqual(kept(entry, "p2").problem, { by: "lost", code: "not-found" });
  await sendNow(entry, ["p2"]);
  const [p1, p2] = [kept(entry, "p1"), kept(entry, "p2")];
  assert.equal(p2.state, "sent");
  assert.notEqual(p2.sent.made.commentId, p1.sent.made.commentId);
  assert.equal(said(gh.get(), 71, "+1").length, 2);
  const owners = new Changes(entry.id).load().list.map((c) => c.made?.commentId);
  assert.equal(new Set(owners).size, owners.length, "one change for each comment");
});

test("3. a change it recorded before its process ended is it: no second record, nothing sent or looked for", async () => {
  setup();
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body: "Recorded." }] });
  await sendNow(entry, ["p1"]);
  const change = kept(entry, "p1").sent.change;
  // As if the process ended after recording it, before writing that it was sent.
  tamper(entry, (v) => {
    const p = v.list[0];
    delete p.sent;
    Object.assign(p, { state: "unsure", tried: { ...p.tried, unclear: p.tried.at } });
  });
  const before = new Changes(entry.id).load().list.length;
  const since = recorder();
  await sendNow(entry, ["p1"]);
  assert.equal(kept(entry, "p1").state, "sent");
  assert.equal(kept(entry, "p1").sent.change, change);
  assert.equal(new Changes(entry.id).load().list.length, before);
  assert.equal(since().filter((c) => c.graphql).length, 0);
});

test("3. a look that could not be made says it could not look, not that it was not there", async () => {
  const gh = setup((w) => (w.lose = [{ field: "addComment", made: false }]));
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body: "Where is it?" }] });
  await sendNow(entry, ["p1"]);
  const notThere = proposalsView(entry).list[0];
  assert.deepEqual(notThere.problem, { by: "lost", code: "not-found" });
  assert.match(page.problemText(notThere, en).text, /looked for there and is not there so far/);
  gh.change((w) => (w.failQueries = ["LookComments"]));
  const since = recorder();
  await sendNow(entry, ["p1"]);
  const couldNot = proposalsView(entry).list[0];
  assert.equal(couldNot.state, "unsure");
  assert.deepEqual(couldNot.problem, { by: "lost", code: "look-failed" });
  assert.match(page.problemText(couldNot, en).text, /could not be read to look for/);
  assert.match(kept(entry, "p1").note, /could not be read to look/);
  assert.equal(mutationsOf(since(), "addComment").length, 0);
});

// ---- 4. all that is sent is on the page ----

test("4. every kind shows everything that changes what is sent: a draft made an issue names its repo", async () => {
  setup((w) => (w.scopes = ["repo", "project"]));
  const { entry, snap } = await openProject();
  const comments = new Comments();
  const on52 = comments.add(entry, snap(), { anchor: { items: [K(52)] }, text: "tidy the board", send: true });
  const batches = [
    [{ do: "comment", item: "#62", body: "Looks <b>right</b> & \"done\"." }],
    [
      { do: "new-issue", ref: "a", repo: "app", title: "Speaker view: keep the size", body: "Line one\nLine two", labels: ["bug"], assignees: ["hubot"], milestone: "v0.9", type: "Bug", parent: "#61", blockedBy: ["#49"], project: true, fields: { Status: "Todo", Priority: "P2" } },
      { do: "new-issue", repo: "app", title: "Its follow-up", body: "z", parent: { proposal: "a" } },
    ],
    [{ do: "edit", item: "#62", title: "A clearer title", body: "New first line\nNew second line" }],
    [{ do: "draft", title: "Release notes", body: "What changed.", assignees: ["hubot"] }],
    [{ do: "draft-edit", item: "draft:PVTI_d1", title: "Homebrew formula, renamed" }],
    [{ do: "draft-to-issue", item: "draft:PVTI_d1", repo: "app" }],
    [{ do: "label", item: "#62", add: ["docs"], remove: ["bug"] }],
    [{ do: "assignee", item: "#62", add: ["octocat"] }],
    [{ do: "milestone", item: "#62", to: "v1.0" }],
    [{ do: "type", item: "#62", to: "Feature" }],
    [{ do: "parent", item: "#62", to: "#61" }],
    [{ do: "blocked-by", item: "#62", add: ["#49"] }],
    [{ do: "close", item: "#44", reason: "duplicate", duplicateOf: "#61" }],
    [{ do: "field", item: "#62", field: "Priority", to: "P1" }],
  ];
  for (const ops of batches) {
    const r = await apply(entry, snap(), comments, { for: on52.id, ops });
    assert.deepEqual(r.refused, [], JSON.stringify(r.refused));
  }
  const list = proposalsView(entry).list;
  assert.deepEqual(new Set(list.map((x) => x.do)), new Set(["comment", "new-issue", "edit", "draft", "draft-edit", "draft-to-issue", "label", "assignee", "milestone", "type", "parent", "blocked-by", "close", "field"]));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  const refOf = (k) => (k.startsWith("draft:") ? "Draft" : `#${k.split("#")[1]}`);
  const shows = { esc, t: en, refOf };
  for (const x of list) {
    const text = unesc((page.proposalHead(x, shows) + " " + page.proposalBody(x, shows)).replace(/<[^>]+>/g, " "));
    // Each value of what is sent, as the page words it: an item by its ref (a draft by its title), a new issue proposed with it by its id, a repo whole.
    const want = [];
    const walk = (k, v) => {
      if (v === null || v === undefined || v === false || v === "") return;
      if (k === "before" || k === "do") return; // what it is checked against, and the kind itself (the head's word)
      if (Array.isArray(v)) return v.forEach((y) => walk(k, y));
      if (typeof v === "object" && typeof v.proposal === "string") return want.push(v.proposal);
      if (typeof v === "object") return Object.entries(v).forEach(([k2, y]) => (k === "fields" ? want.push(`${k2}: ${y}`) : walk(k2, y)));
      if (v === true) return want.push(k === "project" ? "in the Project" : k);
      const s = String(v);
      if (k === "item" && s.startsWith("draft:")) return want.push(x.target.title);
      if (/^[\w.-]+\/[\w.-]+#\d+$/.test(s)) return want.push(refOf(s));
      if (k === "body" || k === "title") return want.push(...s.split("\n"));
      want.push(s);
    };
    walk("content", x.content);
    for (const id of x.needs) want.push(id);
    for (const w of want) assert.ok(text.includes(w), `${x.id} (${x.do}): "${w}" is not on the page: ${text.replace(/\s+/g, " ")}`);
  }
  const d2i = list.find((x) => x.do === "draft-to-issue");
  assert.match(unesc(page.proposalHead(d2i, shows).replace(/<[^>]+>/g, " ")), /octo-org\/app/);
});

// ---- 5. the lock ----

test("5. a lock left with a live pid holds a process about 2 s, not 10", () => {
  const file = path.join(tmp, "lock-1", "x.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.lock`, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  const t0 = Date.now();
  withLock(file, () => fs.writeFileSync(file, "{}"));
  const took = Date.now() - t0;
  assert.ok(took >= 1500 && took < 3500, `${took} ms`);
  assert.ok(!fs.existsSync(`${file}.lock`));
});

test("5. a left lock is taken over by one process at a time, which removes only the very lock it judged left", () => {
  const lockFile = path.join(tmp, "lock-2", "x.json.lock");
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  const left = JSON.stringify({ pid: 999999, at: ago(60000), n: "a" });
  fs.writeFileSync(lockFile, left);
  assert.equal(takeOver(lockFile, left), true);
  assert.ok(!fs.existsSync(lockFile));
  // Judged left, but another process took it over and made its own in between: that one stays.
  const live = JSON.stringify({ pid: process.pid, at: new Date().toISOString(), n: "b" });
  fs.writeFileSync(lockFile, live);
  assert.equal(takeOver(lockFile, left), false);
  assert.equal(fs.readFileSync(lockFile, "utf8"), live);
  // Another process is taking it over this moment: not this one.
  fs.writeFileSync(lockFile, left);
  fs.writeFileSync(`${lockFile}.take`, JSON.stringify({ pid: process.ppid, at: new Date().toISOString() }));
  assert.equal(takeOver(lockFile, left), false);
  assert.equal(fs.readFileSync(lockFile, "utf8"), left);
  // That one's process is gone: its .take goes, and the next try takes the lock over.
  fs.writeFileSync(`${lockFile}.take`, JSON.stringify({ pid: 999999, at: new Date().toISOString() }));
  assert.equal(takeOver(lockFile, left), false);
  assert.equal(takeOver(lockFile, left), true);
  assert.deepEqual(fs.readdirSync(path.dirname(lockFile)), [], "nothing left there");
});

test("5. processes that find a lock left behind at once never hold it together", async () => {
  const file = path.join(tmp, "lock-3", "count.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ n: 0 }));
  fs.writeFileSync(`${file}.lock`, JSON.stringify({ pid: 999999, at: ago(60000) }));
  const start = Date.now() + 400;
  const code = `const { withLock } = await import(${JSON.stringify(path.join(scripts, "store.mjs"))}); const fs = await import("node:fs"); const nap = new Int32Array(new SharedArrayBuffer(4)); while (Date.now() < ${start}) {} for (let i = 0; i < 25; i++) withLock(${JSON.stringify(file)}, () => { const v = JSON.parse(fs.readFileSync(${JSON.stringify(file)}, "utf8")); Atomics.wait(nap, 0, 0, 1); fs.writeFileSync(${JSON.stringify(file)}, JSON.stringify({ n: v.n + 1 })); });`;
  const procs = Array.from({ length: 6 }, () => spawn(process.execPath, ["--input-type=module", "-e", code], { stdio: ["ignore", "ignore", "pipe"] }));
  const errs = [];
  for (const p of procs) p.stderr.on("data", (d) => errs.push(String(d)));
  await Promise.all(procs.map(ended));
  assert.deepEqual(errs, []);
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).n, 150);
});

// ---- 6. one still being sent ----

test("6. one a live process still sends, past the time it once had, stays sending everywhere: not unsure, not checked, not left out", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body: "A long send." }] });
  const seen = revs(entry);
  process.env.TOME_PROJECT_STUCK_MS = "1200";
  try {
    const a = child(entry, [{ id: "p1", rev: seen.p1 }], { SLOW_OPS: "AddComment", SLOW_MS: "3500" });
    assert.ok(await until(8000, () => kept(entry, "p1").state === "sending"));
    await sleep(2200); // past 1200 ms since it was marked sending
    assert.equal(kept(entry, "p1").state, "sending");
    const shown = proposalsView(entry).list.find((x) => x.id === "p1");
    assert.equal(shown.state, "sending");
    assert.equal(page.canSend(shown), false, "no check box");
    assert.throws(() => leave(entry, "p1"), /being sent/);
    assert.match(startSend(entry, [{ id: "p1", rev: seen.p1 }]).refused[0].why, /being sent already/);
    await ended(a);
    assert.equal(kept(entry, "p1").state, "sent");
    assert.equal(said(gh.get(), 71, "A long send.").length, 1);
  } finally {
    delete process.env.TOME_PROJECT_STUCK_MS;
  }
});

// ---- 7. Undo ----

test("7. two Undos at once, the page's and the agent's: one puts it back, the other is refused", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body: "Undo me once." }, { do: "comment", item: "#70", body: "And me." }] });
  await sendNow(entry, ["p1", "p2"]);
  const [c1, c2] = [kept(entry, "p1").sent.change, kept(entry, "p2").sent.change];
  const since = recorder();
  // The agent's undo in its own process, slowed while it reads the comment; the page's Undo meanwhile.
  const agent = spawn(process.execPath, [path.join(scripts, "project.mjs"), "undo", entry.id, c1], { env: { ...process.env, SLOW_OPS: "CommentNow", SLOW_MS: "1200" }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  agent.stdout.on("data", (d) => (out += d));
  assert.ok(await until(5000, () => new Changes(entry.id).get(c1).undoing), "the agent claimed it");
  const ctx = {};
  const r = json(await handle(ctx, req("POST", `/api/undo?id=${entry.id}`, { change: c1 })));
  assert.match(r.refused, /being put back already/);
  await ended(agent);
  assert.ok(JSON.parse(out).undone, out);
  // In one process, too.
  process.env.SLOW_OPS = "CommentNow";
  process.env.SLOW_MS = "500";
  const both = await Promise.all([undo(entry, loadSnapshot(entry.id), c2, { by: "page" }), undo(entry, loadSnapshot(entry.id), c2)]);
  process.env.SLOW_OPS = "";
  assert.equal(both.filter((x) => x.undone).length, 1);
  assert.match(both.find((x) => x.refused).refused, /being put back already/);
  assert.equal(mutationsOf(since(), "deleteIssueComment").length, 2, "each deleted once");
  const w = gh.get();
  assert.equal(said(w, 71, "Undo me once.").length + said(w, 70, "And me.").length, 0);
  for (const c of [c1, c2]) assert.ok(!new Changes(entry.id).get(c).undoing && new Changes(entry.id).get(c).undone);
});

test("7. Undo compares text as the lookups do: a found comment GitHub keeps with \\r\\n and spaces at a line's end is deleted", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body: "Line one\nLine two" }] });
  const T = ago(60 * 1000);
  unclearAt(entry, "p1", T);
  gh.change((w) => issue(w, 71).thread.push({ id: "IC_crlf", by: "monalisa", at: later(T, 2000), body: "Line one  \r\nLine two\r\n" }));
  await sendNow(entry, ["p1"]);
  assert.equal(kept(entry, "p1").sent.made.commentId, "IC_crlf");
  const u = await undo(entry, loadSnapshot(entry.id), kept(entry, "p1").sent.change, { by: "page" });
  assert.ok(u.undone, JSON.stringify(u));
  assert.ok(!issue(gh.get(), 71).thread.some((c) => c.id === "IC_crlf"));
});
