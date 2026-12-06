// Proposals of the tome-project skill against the fake gh: what `apply` keeps
// instead of sending (what is said in the person's name, changes nobody
// pointed at), checked against GitHub's names when kept and nothing sent;
// the page's process sending the ones the person checked (in order, a
// request each, a second apart, exactly as shown), reading the target again
// first, never twice when an answer was lost; replaces and withdraw; a
// comment on a proposal; Undo of what was said; the Tree's new rows; and
// every write from outside the page refused with nothing sent.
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
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-project-proposals-")));
const LOG = path.join(tmp, "gh.log");
process.env.TOME_PROJECT_GH = path.join(dir, "fake-gh.mjs");
process.env.FAKE_GH_LOG = LOG;
process.env.TOME_PROJECT_HOME = path.join(tmp, "home-0");
process.env.TOME_PROJECT_SETTLE_MS = "0";
// A second between sends, as GitHub asks; here 20 ms, but for the test that measures it.
process.env.TOME_PROJECT_SEND_GAP_MS = "20";
process.env.TOME_PROJECT_RETRY_MS = "0";

const { parseSpec, Projects, loadSnapshot, atomicWrite, dataDir } = await import(path.join(scripts, "store.mjs"));
const { sync } = await import(path.join(scripts, "sync.mjs"));
const { apply, undo, Changes, DIRECT } = await import(path.join(scripts, "apply.mjs"));
const { Proposals, PERSON, PERSON_MAX } = await import(path.join(scripts, "proposals.mjs"));
const { Comments, describeThread } = await import(path.join(scripts, "comments.mjs"));
const { handle } = await import(path.join(scripts, "project.mjs"));

const REPOS = ["octo-org/app", "octo-org/web"];
const PROJECT_URL = "https://github.com/orgs/octo-org/projects/7";
const K = (n, repo = "octo-org/app") => `${repo}#${n}`;
const SAID_MUTATIONS = ["createIssue", "addComment", "updateIssue", "updatePullRequest", "addProjectV2DraftIssue", "updateProjectV2DraftIssue", "convertProjectV2DraftIssueItemToIssue"];

let homes = 0;
let worlds = 0;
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
const inProject = (w) => {
  w.scopes = ["repo", "project"];
};
const calls = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
function recorder() {
  const start = calls().length;
  return () => calls().slice(start);
}
const mutations = (list) => list.filter((c) => c.graphql === "mutation");
async function openRepos(words = REPOS) {
  const projects = new Projects();
  const entry = projects.add(parseSpec(words));
  await sync(entry, { projects });
  return { projects, entry, snap: () => loadSnapshot(entry.id) };
}
async function openProject() {
  const projects = new Projects();
  const entry = projects.add(parseSpec([PROJECT_URL]));
  await sync(entry, { projects });
  return { projects, entry: projects.get(entry.id), snap: () => loadSnapshot(entry.id) };
}
const issueOf = (w, n, repo = "octo-org/app") => w.repos[repo].issues.find((i) => i.number === n) ?? w.repos[repo].pulls.find((i) => i.number === n);
const draftOf = (w, id) => w.projects["org:octo-org:7"].items.find((it) => it.id === id);

/** A request as the page's fetch sends it: its Host, Origin and Sec-Fetch-Site, its write header, a JSON body. */
function req(method, target, body, headers = {}) {
  const url = new URL(target, "http://x");
  const h = { host: "127.0.0.1:4840", ...(method !== "GET" ? { origin: `http://${headers.host ?? "127.0.0.1:4840"}`, "sec-fetch-site": "same-origin", "x-tome-project": "1", "content-type": "application/json" } : {}), ...headers };
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  return { method, path: decodeURIComponent(url.pathname), query: url.searchParams, headers: h, body: Buffer.from(body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body)), hosts: headers.hosts ?? [] };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));
const cli = (...args) => spawnSync(process.execPath, [path.join(scripts, "project.mjs"), ...args], { env: process.env, encoding: "utf8" });
/** The proposals as the page has them. */
async function shown(ctx, entry) {
  return json(await handle(ctx, req("GET", `/api/project?id=${entry.id}`))).proposals;
}
/** The person checks these on the page and presses Apply: the revs they saw; then the page's process ends sending. */
async function send(ctx, entry, ids, { revs = {} } = {}) {
  const list = (await shown(ctx, entry)).list;
  const picks = ids.map((id) => ({ id, rev: revs[id] ?? list.find((p) => p.id === id)?.rev ?? "none" }));
  const r = await handle(ctx, req("POST", `/api/proposals/send?id=${entry.id}`, { picks }));
  assert.equal(r.status, 200, r.body.toString());
  const answer = json(r);
  await Promise.all([...(ctx.sending ?? [])]);
  return answer;
}
const kept = (entry, id) => new Proposals(entry.id).get(id);

// ---- kept, not sent ----

test("everything said in the person's name is kept as a proposal, checked against GitHub's names, and nothing is sent", async () => {
  setup(inProject);
  const { entry, snap } = await openProject();
  const since = recorder();
  const r = await apply(entry, snap(), new Comments(), {
    for: "chat",
    ops: [
      { do: "comment", item: "#61", body: "Can you look at this before Friday, @octocat? (not `@hubot`)" },
      { do: "new-issue", repo: "app", title: "Speaker view: keep the window size", body: "Split out of #61.", labels: ["bug"], assignees: ["hubot"], milestone: "v0.9", type: "Bug", parent: "#52", project: true, fields: { Status: "Todo", Priority: "P2" } },
      { do: "edit", item: "#62", title: "tome-design: frames overlap below 50% zoom", body: "At 25% and 40% the frames overlap." },
      { do: "draft", title: "Release notes for v0.9", body: "What changed since v0.8." },
      { do: "draft-edit", item: "draft:PVTI_d1", title: "Homebrew formula for every skill" },
      { do: "draft-to-issue", item: "draft:PVTI_d1", repo: "app" },
      { do: "status-update", status: "At risk", body: "Two of the five open issues lag behind.", start: "2026-12-01", target: "2026-12-20" },
    ],
  });
  assert.deepEqual(r.done, []);
  assert.deepEqual(r.refused, [], JSON.stringify(r.refused));
  assert.deepEqual(r.waiting.map((w) => [w.op, w.proposal, w.do]), PERSON.map((d, i) => [i, `p${i + 1}`, d]));
  assert.deepEqual(mutations(since()), [], "nothing went to GitHub");
  const list = new Proposals(entry.id).load().list;
  assert.ok(list.every((p) => p.state === "waiting" && /^[0-9a-f]+$/.test(p.rev) && p.for === "chat"));
  assert.deepEqual(list[0].mentions, ["octocat"], "who GitHub will tell; not a name in code");
  assert.equal(list[0].public, true, "octo-org/app can be read by anyone");
  assert.equal(list[3].public, false, "the Project is not public");
  assert.deepEqual(list[1].content, { repo: "octo-org/app", title: "Speaker view: keep the window size", body: "Split out of #61.", labels: ["bug"], assignees: ["hubot"], milestone: "v0.9", type: "Bug", parent: K(52), blockedBy: [], project: true, fields: { Status: "Todo", Priority: "P2" } });
  assert.deepEqual(list[2].content.before, { title: "tome-design: boards overlap after zooming out", body: "At 25% the frames overlap." }, "an edit keeps what it changes");
  // The page has them: how many wait, and a mark on each item they are on.
  const ctx = {};
  const view = await shown(ctx, entry);
  assert.equal(view.waiting, 7);
  assert.deepEqual(list[6].content, { status: "at-risk", body: "Two of the five open issues lag behind.", start: "2026-12-01", target: "2026-12-20" }, "a status update: its words as GitHub's status, its days");
  assert.deepEqual(view.marks[K(61)].map((m) => m.do), ["comment"]);
  assert.deepEqual(view.marks["draft:PVTI_d1"].map((m) => m.do), ["draft-edit", "draft-to-issue"]);
  // The command only lists them.
  const out = cli("proposals", entry.id);
  assert.equal(out.status, 0, out.stderr);
  const listed = JSON.parse(out.stdout);
  assert.equal(listed.waiting, 7);
  assert.match(listed.note, /Only the person sends these/);
  assert.deepEqual(mutations(since()), []);
});

test("a proposal is refused when it is kept if GitHub would not take it, and a batch of more than 30 said things is refused whole", async () => {
  setup((w) => (w.repos["octo-org/web"].archived = true));
  const { entry, snap } = await openRepos();
  const since = recorder();
  const r = await apply(entry, snap(), new Comments(), {
    for: "chat",
    ops: [
      { do: "comment", item: "#71", body: "   " },
      { do: "new-issue", repo: "octo-org/elsewhere", title: "x", body: "y" },
      { do: "new-issue", repo: "app", title: "x", body: "y", labels: ["no-such"] },
      { do: "new-issue", repo: "app", title: "x", body: "y", milestone: "v9" },
      { do: "new-issue", repo: "app", title: "x", body: "y", type: "Epic" },
      { do: "new-issue", repo: "app", title: "x", body: "y", assignees: ["nobody-here"] },
      { do: "new-issue", repo: "app", title: "x", body: "" },
      { do: "edit", item: "#71", title: "tome-md: render footnotes" },
      { do: "draft", title: "x" },
      { do: "comment", item: "web#41", body: "Still seen?" },
      { do: "new-issue", repo: "web", title: "x", body: "y" },
      { do: "merge", item: "#63" },
    ],
  });
  const why = r.refused.map((x) => x.why);
  assert.equal(r.refused.length, 12, JSON.stringify(r));
  assert.match(why[0], /the body is empty/);
  assert.match(why[1], /octo-org\/elsewhere is not a repo of this project/);
  assert.match(why[2], /no label no-such in octo-org\/app/);
  assert.match(why[3], /no milestone v9/);
  assert.match(why[4], /no issue type Epic/);
  assert.match(why[5], /no GitHub user nobody-here/);
  assert.match(why[6], /the body is empty/);
  assert.match(why[7], /so already/);
  assert.match(why[8], /repos, not a GitHub Project/);
  assert.match(why[9], /octo-org\/web is archived/);
  assert.match(why[10], /octo-org\/web is archived/);
  assert.match(why[11], /is merged: only an open pull request merges/);
  assert.equal(r.waiting, undefined);
  assert.deepEqual(new Proposals(entry.id).load().list, []);
  assert.equal(PERSON_MAX, 30);
  const many = Array.from({ length: 31 }, (_, i) => ({ do: "comment", item: "#71", body: `note ${i}` }));
  const big = await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "label", item: "#71", add: ["docs"] }, ...many] });
  assert.equal(big.refused.length, 32, "the whole batch");
  assert.match(big.refused[0].why, /31 things said in the person's name in one batch, and at most 30/);
  assert.deepEqual(big.done, []);
  assert.deepEqual(new Proposals(entry.id).load().list, []);
  assert.deepEqual(mutations(since()), []);
});

// ---- sending from the page ----

test("Apply sends what waits for another first, a request each; one that fails holds back what waits for it", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  const r = await apply(entry, snap(), new Comments(), {
    for: "chat",
    ops: [
      { do: "new-issue", ref: "parse", repo: "app", title: "Footnotes: parse [^1]", body: "The parser half of #71." },
      { do: "new-issue", repo: "app", title: "Footnotes: render the list", body: "The list at the end.", parent: { proposal: "parse" } },
      { do: "blocked-by", item: "#71", add: [{ proposal: "parse" }] },
      { do: "parent", item: "#70", to: { proposal: "parse" } },
      { do: "parent", item: "#69", to: { proposal: "later" } },
      { do: "new-issue", ref: "later", repo: "app", title: "Later", body: "Named before it was proposed." },
      { do: "label", item: "#71", add: [{ proposal: "parse" }] },
    ],
  });
  assert.deepEqual(r.done, [], "a change that waits for a new issue is proposed too");
  assert.deepEqual(r.waiting.map((w) => [w.proposal, w.after ?? []]), [["p1", []], ["p2", ["p1"]], ["p3", ["p1"]], ["p4", ["p1"]], ["p5", []]]);
  assert.match(r.waiting[2].why, /waits for the new issue parse/);
  assert.deepEqual(r.refused.map((x) => x.op), [4, 6]);
  assert.match(r.refused[0].why, /comes after this one/);
  const ctx = {};
  const since = recorder();
  const started = await send(ctx, entry, ["p4", "p3", "p2", "p1"]);
  assert.deepEqual(started, { started: ["p1", "p2", "p3", "p4"], refused: [] }, "the new issue first");
  const sent = mutations(since());
  assert.deepEqual(sent.map((c) => c.field), ["createIssue", "createIssue", "addBlockedBy", "addSubIssue"]);
  assert.ok(sent.every((c) => c.fields.length === 1), "a request each");
  for (let i = 1; i < sent.length; i++) assert.ok(sent[i].at - sent[i - 1].at >= 20, "apart");
  const w = gh.get();
  const made = w.repos["octo-org/app"].issues.find((i) => i.title === "Footnotes: parse [^1]");
  assert.equal(w.repos["octo-org/app"].issues.find((i) => i.title === "Footnotes: render the list").parent, made.number);
  assert.deepEqual(issueOf(w, 71).blockedBy, [made.number]);
  assert.equal(issueOf(w, 70).parent, made.number);
  assert.equal(made.author, "monalisa");
  for (const id of ["p1", "p2", "p3", "p4"]) assert.equal(kept(entry, id).state, "sent", id);
  const log = new Changes(entry.id).load().list;
  assert.deepEqual(log.map((c) => [c.do, c.proposal, c.by]), [["new-issue", "p1", "page"], ["new-issue", "p2", "page"], ["blocked-by", "p3", "page"], ["parent", "p4", "page"]]);
  assert.match(log[0].what, /new issue app#\d+: "Footnotes: parse \[\^1\]"/);
  // GitHub turns one down: its words are kept, and what waits for it is not sent.
  setup((x) => (x.refuse = [{ field: "createIssue", message: "Resource not accessible by integration" }]));
  const two = await openRepos();
  await apply(two.entry, two.snap(), new Comments(), { for: "chat", ops: [{ do: "new-issue", ref: "a", repo: "app", title: "A", body: "a" }, { do: "parent", item: "#70", to: { proposal: "a" } }] });
  const ctx2 = {};
  const since2 = recorder();
  await send(ctx2, two.entry, ["p1", "p2"]);
  assert.deepEqual(mutations(since2()).map((c) => c.field), ["createIssue"]);
  assert.equal(kept(two.entry, "p1").state, "failed");
  assert.match(kept(two.entry, "p1").error, /Resource not accessible by integration/);
  assert.equal(kept(two.entry, "p2").state, "waiting");
  assert.match(kept(two.entry, "p2").note, /waits for p1, which GitHub turned down/);
  const alone = await send(ctx2, two.entry, ["p2"]);
  assert.deepEqual(alone.started, []);
  assert.match(alone.refused[0].why, /waits for p1 .*not checked/);
});

test("the agent replaces or withdraws only what waits; what changed after the person looked is not sent", async () => {
  setup();
  const { entry, snap } = await openRepos();
  const comments = new Comments();
  await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "comment", item: "#71", body: "First words." }] });
  const ctx = {};
  const before = (await shown(ctx, entry)).list[0].rev;
  const r = await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "comment", item: "#71", body: "Better words.", replaces: "p1" }] });
  assert.deepEqual(r.waiting.map((w) => [w.proposal, w.replaced]), [["p1", true]], "the same proposal");
  assert.equal(kept(entry, "p1").content.body, "Better words.");
  assert.notEqual(kept(entry, "p1").rev, before);
  const since = recorder();
  const stale = await send(ctx, entry, ["p1"], { revs: { p1: before } });
  assert.deepEqual(stale.started, []);
  assert.equal(stale.refused[0].changed, true);
  assert.match(stale.refused[0].why, /changed after you looked/);
  assert.deepEqual(mutations(since()), [], "not sent");
  assert.equal(kept(entry, "p1").state, "waiting");
  const other = await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "edit", item: "#71", title: "x", replaces: "p1" }] });
  assert.match(other.refused[0].why, /is a "comment", not a "edit"/);
  const gone = await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "withdraw", proposal: "p1" }] });
  assert.deepEqual(gone.withdrawn.map((x) => x.proposal), ["p1"]);
  assert.equal(kept(entry, "p1").state, "withdrawn");
  const late = await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "comment", item: "#71", body: "x", replaces: "p1" }, { do: "withdraw", proposal: "p1" }] });
  assert.match(late.refused[0].why, /p1 is withdrawn/);
  assert.match(late.refused[1].why, /p1 is withdrawn/);
  assert.equal((await send(ctx, entry, ["p1"])).refused[0].why, "it is withdrawn");
  await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "comment", item: "#71", body: "Sent words." }] });
  await send(ctx, entry, ["p2"]);
  const after = await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "withdraw", proposal: "p2" }] });
  assert.match(after.refused[0].why, /p2 is sent/);
  // The person's ×.
  await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "comment", item: "#70", body: "Not wanted." }] });
  const left = await handle(ctx, req("POST", `/api/proposals/leave?id=${entry.id}`, { proposal: "p3" }));
  assert.equal(left.status, 200);
  assert.equal(kept(entry, "p3").state, "left");
  assert.equal((await send(ctx, entry, ["p3"])).refused[0].why, "it is left");
  assert.deepEqual(mutations(since()).map((c) => c.field), ["addComment"]);
});

test("before sending, the target is read again: an edit whose text changed on GitHub, an archived repo, a gone issue are not sent", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), {
    for: "chat",
    ops: [
      { do: "edit", item: "#62", title: "tome-design: frames overlap below 50%" },
      { do: "comment", item: "web#41", body: "Is this still seen?" },
      { do: "comment", item: "#71", body: "Thanks!" },
    ],
  });
  gh.change((w) => {
    issueOf(w, 62).body = "At 25% the frames overlap. Also at 40%.";
    w.repos["octo-org/web"].archived = true;
    w.repos["octo-org/app"].issues = w.repos["octo-org/app"].issues.filter((i) => i.number !== 71);
  });
  const ctx = {};
  const since = recorder();
  await send(ctx, entry, ["p1", "p2", "p3"]);
  assert.deepEqual(mutations(since()), [], "nothing was sent");
  assert.equal(kept(entry, "p1").state, "failed");
  assert.equal(kept(entry, "p1").stale, true);
  assert.match(kept(entry, "p1").error, /was edited on GitHub since this was proposed \(its body is not what it was\)/);
  assert.match(kept(entry, "p2").error, /octo-org\/web is archived now/);
  assert.match(kept(entry, "p3").error, /not on GitHub any more/);
});

test("a lost answer is never sent twice: looked for on GitHub first, found or sent again only when the person asks", async () => {
  const gh = setup((w) => (w.lose = [{ field: "addComment", made: true }]));
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body: "Made, but the answer was lost." }] });
  const ctx = {};
  const since = recorder();
  await send(ctx, entry, ["p1"]);
  const p1 = kept(entry, "p1");
  assert.equal(p1.state, "sent", JSON.stringify(p1));
  assert.equal(p1.sent.found, true, "found on GitHub after the answer was lost");
  assert.equal(issueOf(gh.get(), 71).thread.filter((c) => c.body === "Made, but the answer was lost.").length, 1);
  assert.deepEqual(since().filter((c) => c.graphql).slice(0, 3).map((c) => c.op), ["ItemText", "AddComment", "LookComments"], "read again, sent, and its answer lost: looked for");
  // Not made: unsure, and said; Apply again looks first, then sends it once.
  gh.change((w) => (w.lose = [{ field: "addComment", made: false }]));
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body: "Lost before it was made." }] });
  await send(ctx, entry, ["p2"]);
  assert.equal(kept(entry, "p2").state, "unsure");
  assert.match(kept(entry, "p2").error, /may or may not have been made/);
  assert.match(kept(entry, "p2").note, /Not found on GitHub when looked for/);
  assert.equal(issueOf(gh.get(), 71).thread.filter((c) => c.body === "Lost before it was made.").length, 0);
  const again = recorder();
  await send(ctx, entry, ["p2"]);
  assert.deepEqual(again().filter((c) => c.graphql).slice(0, 4).map((c) => c.op), ["ItemText", "LookComments", "ItemText", "AddComment"], "looked for first, then read again and sent");
  assert.equal(kept(entry, "p2").state, "sent");
  assert.equal(issueOf(gh.get(), 71).thread.filter((c) => c.body === "Lost before it was made.").length, 1, "one, not two");
  // A new issue, made, its answer lost: found among the person's newest issues, one issue.
  gh.change((w) => (w.lose = [{ field: "createIssue", made: true }]));
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "new-issue", repo: "app", title: "Made once", body: "Only once." }] });
  await send(ctx, entry, ["p3"]);
  assert.equal(kept(entry, "p3").state, "sent");
  assert.equal(kept(entry, "p3").sent.found, true);
  assert.equal(gh.get().repos["octo-org/app"].issues.filter((i) => i.title === "Made once").length, 1);
  // The page's process ended while it was sending: unsure, and looked for before it is sent again.
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#70", body: "Was it made?" }] });
  const file = path.join(dataDir(entry.id), "proposals.json");
  const v = JSON.parse(fs.readFileSync(file, "utf8"));
  Object.assign(v.list.find((p) => p.id === "p4"), { state: "sending", sending: { pid: 999999, at: new Date().toISOString() }, tried: { at: new Date().toISOString() } });
  atomicWrite(file, JSON.stringify(v));
  gh.change((w) => issueOf(w, 70).thread.push({ id: "IC_lost", by: "monalisa", at: new Date().toISOString(), body: "Was it made?" }));
  assert.equal(kept(entry, "p4").state, "unsure");
  const look = recorder();
  await send(ctx, entry, ["p4"]);
  assert.equal(kept(entry, "p4").state, "sent");
  assert.equal(kept(entry, "p4").sent.found, true);
  assert.deepEqual(mutations(look()), [], "found, so not sent again");
});

test("Undo takes back what was said as far as GitHub lets it, and says what stays", async () => {
  const gh = setup(inProject);
  const { entry, snap } = await openProject();
  await apply(entry, snap(), new Comments(), {
    for: "chat",
    ops: [
      { do: "comment", item: "#61", body: "Taking this one." },
      { do: "edit", item: "#62", title: "tome-design: frames overlap", body: "At 25% the frames overlap; at 40% too." },
      { do: "new-issue", repo: "app", title: "One more", body: "Made to be closed." },
      { do: "draft", title: "A draft to take back", body: "x" },
      { do: "draft-edit", item: "draft:PVTI_d1", title: "Homebrew formula for every skill" },
    ],
  });
  const ctx = {};
  await send(ctx, entry, ["p1", "p2", "p3", "p4", "p5"]);
  const log = () => new Changes(entry.id).load().list;
  const of = (id) => log().find((c) => c.proposal === id).id;
  const u1 = await undo(entry, snap(), of("p1"));
  assert.match(u1.what, /the comment deleted/);
  assert.equal(issueOf(gh.get(), 61).thread.filter((c) => c.body === "Taking this one.").length, 0);
  assert.match((await undo(entry, snap(), of("p1"))).refused, /put back already/);
  const u2 = json(await handle(ctx, req("POST", `/api/undo?id=${entry.id}`, { change: of("p2") })));
  await Promise.all([...(ctx.settling ?? [])]);
  assert.match(u2.what, /title and body set back/);
  assert.match(u2.also[0], /keeps the edit history/);
  const i62 = issueOf(gh.get(), 62);
  assert.equal(i62.title, "tome-design: boards overlap after zooming out");
  assert.equal(i62.body, "At 25% the frames overlap.");
  assert.equal(i62.edits.length, 4, "sent, then set back: GitHub keeps both");
  const u3 = await undo(entry, snap(), of("p3"));
  assert.match(u3.what, /closed as not planned/);
  assert.match(u3.also[0], /cannot be taken away/);
  const made = gh.get().repos["octo-org/app"].issues.find((i) => i.title === "One more");
  assert.deepEqual([made.state, made.stateReason], ["CLOSED", "NOT_PLANNED"]);
  const u4 = await undo(entry, snap(), of("p4"));
  assert.match(u4.what, /the draft deleted/);
  assert.ok(!gh.get().projects["org:octo-org:7"].items.some((it) => it.draft?.title === "A draft to take back"));
  const u5 = await undo(entry, snap(), of("p5"));
  assert.match(u5.what, /title set back/);
  assert.equal(draftOf(gh.get(), "PVTI_d1").draft.title, "Homebrew formula: one command installs every skill");
  // A draft made an issue has no way back; one edited since is left.
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "draft-to-issue", item: "draft:PVTI_d1", repo: "app" }, { do: "comment", item: "#64", body: "Rebased?" }] });
  await send(ctx, entry, ["p6", "p7"]);
  assert.ok(draftOf(gh.get(), "PVTI_d1").content, "the draft is an issue");
  assert.match((await undo(entry, snap(), of("p6"))).refused, /no way back on GitHub/);
  gh.change((w) => (issueOf(w, 64).thread.find((c) => c.body === "Rebased?").body = "Rebased? (edited)"));
  assert.match((await undo(entry, snap(), of("p7"))).refused, /edited since: left as it is/);
  assert.equal(issueOf(gh.get(), 64).thread.filter((c) => c.body === "Rebased? (edited)").length, 1);
});

test("a change nobody pointed at, sent from the page, is the person's change: recorded by the page with its proposal, and undone as any", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  const comments = new Comments();
  const t = comments.add(entry, snap(), { anchor: { items: [K(62)] }, text: "label this a bug", send: true });
  const r = await apply(entry, snap(), comments, { for: t.id, ops: [{ do: "label", item: "#62", add: ["docs"] }, { do: "label", item: "#64", add: ["docs"] }] });
  assert.deepEqual(r.done.map((d) => d.item), [K(62)]);
  assert.deepEqual(r.waiting.map((w) => w.what), ["app#64 · label + docs"]);
  const ctx = {};
  await send(ctx, entry, ["p1"]);
  assert.deepEqual(issueOf(gh.get(), 64).labels, ["docs"]);
  const c = new Changes(entry.id).load().list.at(-1);
  assert.deepEqual([c.do, c.by, c.proposal, c.for], ["label", "page", "p1", { thread: t.id, n: 1 }]);
  assert.ok((await undo(entry, snap(), c.id)).undone);
  assert.deepEqual(issueOf(gh.get(), 64).labels, []);
});

test("sends are a second apart and a request each, as GitHub asks", async () => {
  setup();
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [71, 70, 69].map((n) => ({ do: "comment", item: `#${n}`, body: `Note on #${n}.` })) });
  const gap = process.env.TOME_PROJECT_SEND_GAP_MS;
  delete process.env.TOME_PROJECT_SEND_GAP_MS;
  try {
    const since = recorder();
    await send({}, entry, ["p1", "p2", "p3"]);
    const sent = mutations(since());
    assert.deepEqual(sent.map((c) => c.field), ["addComment", "addComment", "addComment"]);
    for (let i = 1; i < sent.length; i++) assert.ok(sent[i].at - sent[i - 1].at >= 990, `${sent[i].at - sent[i - 1].at} ms apart`);
  } finally {
    process.env.TOME_PROJECT_SEND_GAP_MS = gap;
  }
});

test("after sending in a Project it is read again after its workflows: a new sub-issue it added, with its Status, is kept on the change", async () => {
  const gh = setup((w) => {
    inProject(w);
    w.workflowDelayMs = 150;
    Object.assign(w.projects["org:octo-org:7"].workflows, { autoAddSubIssues: true, itemAdded: true });
  });
  const { entry, snap } = await openProject();
  await apply(entry, snap(), new Comments(), {
    for: "chat",
    ops: [
      { do: "new-issue", repo: "app", title: "Under #52", body: "Added by the Project's workflow.", parent: "#52" },
      { do: "new-issue", repo: "app", title: "Into the Project", body: "Added and set.", project: true, fields: { Status: "Ready", Priority: "P1" } },
    ],
  });
  process.env.TOME_PROJECT_SETTLE_MS = "300";
  try {
    const since = recorder();
    await send({}, entry, ["p1", "p2"]);
    assert.deepEqual(mutations(since()).map((c) => c.field), ["createIssue", "createIssue", "addProjectV2ItemById", "updateProjectV2ItemFieldValue", "updateProjectV2ItemFieldValue"]);
  } finally {
    process.env.TOME_PROJECT_SETTLE_MS = "0";
  }
  const w = gh.get();
  const under = w.repos["octo-org/app"].issues.find((i) => i.title === "Under #52");
  const added = w.projects["org:octo-org:7"].items.find((it) => it.content?.number === under.number);
  assert.equal(added.values.Status, "Todo", "the workflow added it, seconds later");
  const into = w.repos["octo-org/app"].issues.find((i) => i.title === "Into the Project");
  assert.deepEqual(w.projects["org:octo-org:7"].items.find((it) => it.content?.number === into.number).values, { Status: "Ready", Priority: "P1" });
  const c = new Changes(entry.id).load().list.find((x) => x.proposal === "p1");
  assert.deepEqual([c.workflow?.added, c.workflow?.field, c.workflow?.to], [true, "Status", "Todo"]);
  assert.equal(snap().items[K(under.number)].inProject, true, "read again after it");
});

// ---- the page ----

test("only the page sends: other origins, sites and hosts, GET, a body that is not JSON, no write header are refused, and gh is never asked", async () => {
  setup();
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "comment", item: "#71", body: "Only from the page." }] });
  const ctx = {};
  const rev = (await shown(ctx, entry)).list[0].rev;
  const body = { picks: [{ id: "p1", rev }] };
  const at = `/api/proposals/send?id=${entry.id}`;
  const since = recorder();
  const cases = [
    ["another origin", req("POST", at, body, { origin: "http://evil.example" }), 403],
    ["another site", req("POST", at, body, { "sec-fetch-site": "cross-site" }), 403],
    ["an unknown host", req("POST", at, body, { host: "evil.example:4840" }), 403],
    ["a DNS name for this machine", req("POST", at, body, { host: "tome.example:4840", origin: "http://tome.example:4840" }), 403],
    ["GET", req("GET", `${at}&picks=p1`), 405],
    ["a form", req("POST", at, `picks=p1&rev=${rev}`, { "content-type": "application/x-www-form-urlencoded" }), 415],
    ["text", req("POST", at, JSON.stringify(body), { "content-type": "text/plain" }), 415],
    ["no content type", req("POST", at, body, { "content-type": null }), 415],
    ["JSON that is not an object", req("POST", at, "[1]"), 400],
    ["not JSON", req("POST", at, "{picks:"), 400],
    ["no write header", req("POST", at, body, { "x-tome-project": null }), 403],
    ["leave by GET", req("GET", `/api/proposals/leave?id=${entry.id}&proposal=p1`), 405],
    ["leave from another origin", req("POST", `/api/proposals/leave?id=${entry.id}`, { proposal: "p1" }, { origin: "http://evil.example" }), 403],
  ];
  for (const [name, r, status] of cases) assert.equal((await handle(ctx, r)).status, status, name);
  assert.deepEqual(since(), [], "gh was never asked");
  assert.equal(kept(entry, "p1").state, "waiting");
  // From a device on the tailnet, by the shared page's address: the same page.
  const tail = req("POST", at, body, { host: "100.70.1.2:4840", origin: "http://100.70.1.2:4840", "sec-fetch-site": "same-origin", hosts: ["100.70.1.2"] });
  assert.equal((await handle(ctx, tail)).status, 200);
  await Promise.all([...(ctx.sending ?? [])]);
  assert.equal(kept(entry, "p1").state, "sent");
  // No command sends a proposal.
  const help = cli("help").stdout;
  assert.match(help, /project\.mjs proposals \[P\]/);
  assert.ok(!/^project\.mjs (send|propose)/m.test(help));
  assert.match(cli("send", "p1").stderr, /unknown command send/);
});

test("a comment on a proposal names it as kept; the agent answers it with replaces or withdraw", async () => {
  setup();
  const { entry, snap } = await openRepos();
  const comments = new Comments();
  await apply(entry, snap(), comments, { for: "chat", ops: [{ do: "new-issue", repo: "app", title: "A very long title that says too much", body: "x" }, { do: "comment", item: "#71", body: "y" }] });
  const ctx = {};
  const made = json(await handle(ctx, req("POST", `/api/comments?id=${entry.id}`, { op: "new", anchor: { items: [], proposal: { id: "p1", do: "merge", what: "forged" } }, text: "shorter title", send: true })));
  assert.deepEqual(made.thread.anchor.proposal, { id: "p1", do: "new-issue", what: 'new issue in app: "A very long title that says too much"', title: "A very long title that says too much" }, "as kept, not as the page said");
  const onItem = json(await handle(ctx, req("POST", `/api/comments?id=${entry.id}`, { op: "new", anchor: { items: [], proposal: { id: "p2" } }, text: "say thanks", send: false })));
  assert.deepEqual(onItem.thread.anchor.items.map((i) => i.key), [K(71)], "the item it is on");
  assert.equal((await handle(ctx, req("POST", `/api/comments?id=${entry.id}`, { op: "new", anchor: { proposal: { id: "p99" } }, text: "x" }))).status, 404);
  const took = json(await handle(ctx, req("POST", `/api/comments/take?id=${entry.id}&ms=0`)));
  assert.equal(took.thread.about, "proposal");
  assert.equal(took.thread.proposal.now.state, "waiting");
  assert.equal(took.thread.proposal.now.content.title, "A very long title that says too much");
  const r = await apply(entry, snap(), comments, { for: took.thread.id, ops: [{ do: "new-issue", repo: "app", title: "Shorter title", body: "x", replaces: "p1" }] });
  assert.deepEqual(r.waiting.map((w) => [w.proposal, w.replaced]), [["p1", true]]);
  assert.equal(describeThread(entry, snap(), comments.find(took.thread.id).thread, "x").proposal.now.content.title, "Shorter title");
  const w = await apply(entry, snap(), comments, { for: took.thread.id, ops: [{ do: "withdraw", proposal: "p1" }] });
  assert.deepEqual(w.withdrawn.map((x) => x.proposal), ["p1"]);
});

test("the Tree shows a proposed new issue dashed under its parent (shown as context), under another proposed one, or at the top", async () => {
  setup();
  const { entry, snap } = await openRepos();
  await apply(entry, snap(), new Comments(), {
    for: "chat",
    ops: [
      { do: "new-issue", ref: "a", repo: "app", title: "Under #52", body: "x", parent: "#52" },
      { do: "new-issue", repo: "app", title: "Under the new one", body: "x", parent: { proposal: "a" } },
      { do: "new-issue", repo: "web", title: "On its own", body: "x" },
    ],
  });
  const t = json(await handle({}, req("GET", `/api/tree?id=${entry.id}`)));
  const at = (key) => t.rows.findIndex((r) => r.key === key);
  const p1 = t.rows[at("proposal:p1")];
  assert.equal(p1.parent, K(52));
  assert.equal(p1.depth, t.rows[at(K(52))].depth + 1);
  assert.deepEqual(p1.proposed, { id: "p1", title: "Under #52", repo: "octo-org/app", state: "waiting", labels: [], milestone: null });
  assert.equal(t.rows[at("proposal:p2")].parent, "proposal:p1");
  assert.ok(at("proposal:p2") > at("proposal:p1"));
  assert.equal(t.rows[0].key, "proposal:p3", "no parent: at the top");
  assert.equal(t.total.proposed, 3);
  const filtered = json(await handle({}, req("GET", `/api/tree?id=${entry.id}&repo=web`)));
  assert.deepEqual(filtered.rows.filter((r) => r.proposed).map((r) => r.proposed.id), ["p3"]);
  const out = cli("tree", entry.id);
  assert.match(out.stdout, /\+ new issue proposed \(p1, not on GitHub: the person sends it from the page\)/);
});

test("what apply sends at once is only what can be undone: what is said goes only from the page", () => {
  const sent = calls().filter((c) => c.graphql === "mutation");
  assert.ok(sent.length > 20);
  for (const c of sent) assert.ok(c.fields.length === 1, "one change a request");
  void DIRECT;
  assert.ok(sent.some((c) => SAID_MUTATIONS.includes(c.field)));
});
