// What cannot be taken back, against the fake gh: a merge, a branch
// deleted, an issue moved or deleted, a review. The agent's apply proposes
// them and nothing is sent; Apply never sends one; only its own button does,
// from this computer: the first click reads the facts fresh from GitHub, the
// second sends it once they are read again and still so (a merge with the
// head commit the person saw). New commits, a conflict, a draft, one's own
// pull request to approve: not sent, with the reason as a code. An unclear
// answer is looked for before the button sends again, and nothing sends it
// again by itself. A page shared over Tailscale is refused, and so is any
// request not from the page. Undo's notes and refusals as codes.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { makeWorld } from "./world.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const scripts = path.join(dir, "../../../skills/tome-project/scripts");
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-project-own-")));
const LOG = path.join(tmp, "gh.log");
process.env.TOME_PROJECT_GH = path.join(dir, "fake-gh.mjs");
process.env.FAKE_GH_LOG = LOG;
process.env.TOME_PROJECT_HOME = path.join(tmp, "home-0");
process.env.TOME_PROJECT_SETTLE_MS = "0";
process.env.TOME_PROJECT_SEND_GAP_MS = "20";
process.env.TOME_PROJECT_RETRY_MS = "0";

const { parseSpec, Projects, loadSnapshot, atomicWrite, dataDir } = await import(path.join(scripts, "store.mjs"));
const { sync } = await import(path.join(scripts, "sync.mjs"));
const { apply, undo, Changes } = await import(path.join(scripts, "apply.mjs"));
const { Proposals, revOf, OWN_KINDS } = await import(path.join(scripts, "proposals.mjs"));
const { Comments } = await import(path.join(scripts, "comments.mjs"));
const { handle, HERE, markHere } = await import(path.join(scripts, "project.mjs"));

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
const mutations = (list, field) => list.filter((c) => c.graphql === "mutation" && (!field || c.field === field));
const OWN_MUTATIONS = ["mergePullRequest", "deleteRef", "transferIssue", "deleteIssue", "addPullRequestReview"];
async function openRepos() {
  const projects = new Projects();
  const entry = projects.add(parseSpec(["octo-org/app", "octo-org/web"]));
  await sync(entry, { projects });
  return { entry, snap: () => loadSnapshot(entry.id) };
}
/** A request as the page's fetch sends it, from this computer unless `here` is false (its socket's address, which the server tags). */
function req(method, target, body, headers = {}, { here = true } = {}) {
  const url = new URL(target, "http://x");
  const h = { host: "127.0.0.1:4840", ...(method !== "GET" ? { origin: `http://${headers.host ?? "127.0.0.1:4840"}`, "sec-fetch-site": "same-origin", "x-tome-project": "1", "content-type": "application/json" } : {}), ...headers };
  delete h.hosts;
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  if (here !== null) Object.defineProperty(h, HERE, { value: here, enumerable: false });
  return { method, path: url.pathname, query: url.searchParams, headers: h, body: Buffer.from(body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body)), hosts: headers.hosts ?? [] };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));
const kept = (entry, id) => new Proposals(entry.id).get(id);
const pr = (w, num, repo = "octo-org/app") => w.repos[repo].pulls.find((p) => p.number === num);
const issue = (w, num, repo = "octo-org/app") => w.repos[repo].issues.find((i) => i.number === num);
/** The first click: the facts, read fresh. */
async function facts(ctx, entry, id) {
  const r = await handle(ctx, req("POST", `/api/proposals/facts?id=${entry.id}`, { proposal: id }));
  assert.equal(r.status, 200, r.body.toString());
  return json(r);
}
/** The second click, with what the first showed; then what the page's process does. */
async function confirm(ctx, entry, f, extra = {}) {
  const r = await handle(ctx, req("POST", `/api/proposals/confirm?id=${entry.id}`, { proposal: f.proposal, rev: f.rev, ...(f.facts.headOid ? { expectedHeadOid: f.facts.headOid } : {}), ...extra }));
  assert.equal(r.status, 200, r.body.toString());
  await Promise.all([...(ctx.sending ?? [])]);
  return json(r);
}
async function propose(entry, snap, ops) {
  const r = await apply(entry, snap(), new Comments(), { for: "chat", ops });
  assert.deepEqual(r.refused, [], JSON.stringify(r.refused));
  return r.waiting.map((w) => w.proposal);
}

test("apply proposes a merge, a branch deleted, an issue moved or deleted, a review: nothing is sent, each waits for its own button, and Apply never sends one", async () => {
  setup((w) => Object.assign(pr(w, 63), { head: "topic-63" }));
  const { entry, snap } = await openRepos();
  const since = recorder();
  const r = await apply(entry, snap(), new Comments(), {
    for: "chat",
    ops: [
      { do: "merge", item: "#67", method: "squash" },
      { do: "delete-branch", item: "#63" },
      { do: "transfer", item: "#44", to: "web" },
      { do: "delete-issue", item: "#49" },
      { do: "review", item: "#72", event: "approve", body: "Looks right." },
    ],
  });
  assert.deepEqual(r.refused, []);
  assert.deepEqual(r.done, []);
  assert.deepEqual(r.waiting.map((x) => [x.do, x.what]), [
    ["merge", "merge app#67 (squash)"],
    ["delete-branch", "delete the branch of app#63"],
    ["transfer", "move app#44 to octo-org/web"],
    ["delete-issue", "delete app#49"],
    ["review", "review app#72: approve"],
  ]);
  for (const x of r.waiting) assert.match(x.why, /only the person sends it, with its own button on the page \(never Apply, never a command\)/);
  assert.deepEqual(OWN_KINDS, ["merge", "delete-branch", "transfer", "delete-issue", "review"]);
  // As the page shows them: own, with the reason's code; checked at no point by Apply.
  const ctx = {};
  const list = json(await handle(ctx, req("GET", `/api/project?id=${entry.id}`))).proposals.list;
  assert.ok(list.every((p) => p.own === true && p.reason?.code === "own"));
  const sent = json(await handle(ctx, req("POST", `/api/proposals/send?id=${entry.id}`, { picks: list.map((p) => ({ id: p.id, rev: p.rev })) })));
  assert.deepEqual(sent.started, []);
  assert.ok(sent.refused.every((x) => x.own === true), JSON.stringify(sent.refused));
  await Promise.all([...(ctx.sending ?? [])]);
  // Things it is refused for: a merged one, an open one's branch, another owner, one's own pull request to approve.
  const bad = await apply(entry, snap(), new Comments(), {
    for: "chat",
    ops: [
      { do: "merge", item: "#63" },
      { do: "delete-branch", item: "#67" },
      { do: "transfer", item: "#44", to: "someone-else/app" },
      { do: "review", item: "#65", event: "approve" },
      { do: "review", item: "#72", event: "comment", body: "" },
      { do: "merge", item: "#70" },
    ],
  });
  assert.deepEqual(bad.refused.map((x) => x.op), [0, 1, 2, 3, 4, 5]);
  assert.match(bad.refused[0].why, /only an open pull request merges/);
  assert.match(bad.refused[1].why, /its branch is deleted after it is merged or closed/);
  assert.match(bad.refused[2].why, /only to a repo of the same owner/);
  assert.match(bad.refused[3].why, /own pull request, which takes only a comment review/);
  assert.match(bad.refused[4].why, /needs a body/);
  assert.match(bad.refused[5].why, /merge is for a pull request/);
  assert.deepEqual(mutations(since()), [], "nothing was sent");
});

test("its button: the facts read fresh from GitHub, and the second click sends it, recorded with no Undo", async () => {
  const gh = setup((w) => {
    Object.assign(pr(w, 67), { headOid: "c".repeat(40) });
    Object.assign(w.repos["octo-org/app"], { mergeMethods: { rebase: false }, defaultMergeMethod: "SQUASH", deleteBranchOnMerge: true });
  });
  const { entry, snap } = await openRepos();
  const ctx = {};
  const [merge, branch, move, del, rev] = await propose(entry, snap, [
    { do: "merge", item: "#67" },
    { do: "delete-branch", item: "#63" },
    { do: "transfer", item: "#44", to: "octo-org/web" },
    { do: "delete-issue", item: "#49" },
    { do: "review", item: "#72", event: "request-changes", body: "The IPv6 address needs brackets." },
  ]);
  // GitHub changed after the snapshot: the facts are read now, not from it.
  gh.change((w) => (pr(w, 67).reviewDecision = "CHANGES_REQUESTED"));
  const since = recorder();
  const f = await facts(ctx, entry, merge);
  assert.deepEqual(f.facts, {
    kind: "merge",
    item: K(67),
    title: "docs: Japanese README for tome-video",
    base: "main",
    head: "topic-67",
    headOid: "c".repeat(40),
    method: "squash",
    methods: ["merge", "squash"],
    checks: "success",
    review: "CHANGES_REQUESTED",
    mergeable: "MERGEABLE",
    draft: false,
    state: "open",
    deleteBranch: true,
    can: true,
    why: null,
    warn: ["changes-requested"],
  });
  assert.equal(f.rev, revOf(kept(entry, merge)));
  assert.deepEqual(mutations(since()), [], "opening the button sends nothing");
  const done = await confirm(ctx, entry, f);
  assert.deepEqual(done.started, [merge]);
  let w = gh.get();
  assert.equal(pr(w, 67).state, "MERGED");
  assert.equal(pr(w, 67).mergedWith, "squash");
  const m = mutations(since(), "mergePullRequest")[0];
  assert.deepEqual(m.input, { pullRequestId: "PR_octo-org/app#67", expectedHeadOid: "c".repeat(40), mergeMethod: "SQUASH" });
  const record = new Changes(entry.id).load().list.find((c) => c.proposal === merge);
  assert.equal(record.what, "merged app#67 into main (squash)");
  assert.equal(record.noUndoCode, "own");
  assert.equal(kept(entry, merge).state, "sent");
  const back = await undo(entry, snap(), record.id, { by: "page" });
  assert.equal(back.code, "own", JSON.stringify(back));
  assert.equal(pr(gh.get(), 67).state, "MERGED");

  const fb = await facts(ctx, entry, branch);
  assert.deepEqual([fb.facts.branch, fb.facts.state, fb.facts.exists, fb.facts.can], ["topic-63", "merged", true, true]);
  await confirm(ctx, entry, fb);
  assert.equal(pr(gh.get(), 63).branchGone, true);

  const fm = await facts(ctx, entry, move);
  assert.deepEqual([fm.facts.from, fm.facts.to, fm.facts.labels, fm.facts.lost, fm.facts.can], ["octo-org/app", "octo-org/web", ["docs"], ["docs"], true]);
  await confirm(ctx, entry, fm);
  w = gh.get();
  assert.equal(issue(w, 44), undefined);
  const there = w.repos["octo-org/web"].issues.find((i) => i.title === "CHANGELOG and version numbers");
  assert.ok(there);
  assert.deepEqual(there.labels, [], "docs is not in web, and was not made there");
  assert.match(new Changes(entry.id).load().list.find((c) => c.proposal === move).what, /^moved app#44 to octo-org\/web \(now #\d+\)$/);

  const fd = await facts(ctx, entry, del);
  assert.deepEqual([fd.facts.title, fd.facts.comments, fd.facts.subIssues, fd.facts.can], ["One command at the root runs every skill's tests", 0, 0, true]);
  await confirm(ctx, entry, fd);
  assert.equal(issue(gh.get(), 49), undefined);

  const fr = await facts(ctx, entry, rev);
  assert.deepEqual([fr.facts.event, fr.facts.body, fr.facts.own, fr.facts.can], ["request-changes", "The IPv6 address needs brackets.", false, true]);
  await confirm(ctx, entry, fr);
  assert.deepEqual(pr(gh.get(), 72).reviews.map((x) => [x.by, x.state, x.body]), [["monalisa", "CHANGES_REQUESTED", "The IPv6 address needs brackets."]]);
  assert.deepEqual(mutations(since()).map((c) => c.field), OWN_MUTATIONS);
  // Each in the log, none to undo.
  const log = new Changes(entry.id).load().list;
  assert.equal(log.filter((c) => c.noUndoCode === "own").length, 5);
});

test("read again before it is sent: new commits since it was read, a conflict, a draft, a way of merging not allowed, approving one's own: not sent, and why as a code", async () => {
  const gh = setup((w) => {
    pr(w, 42, "octo-org/web").author = "hubot";
  });
  const { entry, snap } = await openRepos();
  const ctx = {};
  const [merge, conflict, draft, review] = await propose(entry, snap, [
    { do: "merge", item: "#67" },
    { do: "merge", item: "#64" },
    { do: "merge", item: "web#42" },
    { do: "review", item: "#72", event: "comment", body: "Noted." },
  ]);
  const since = recorder();
  // New commits after the person read it: the merge is not sent.
  const f = await facts(ctx, entry, merge);
  gh.change((w) => (pr(w, 67).headOid = "d".repeat(40)));
  await confirm(ctx, entry, f);
  assert.equal(kept(entry, merge).state, "failed");
  assert.deepEqual(kept(entry, merge).problem, { by: "check", code: "head-moved" });
  assert.equal(pr(gh.get(), 67).state, "OPEN");
  // Read again: the new head is shown and sent.
  const again = await facts(ctx, entry, merge);
  assert.equal(again.facts.headOid, "d".repeat(40));
  // A way of merging the repo does not allow, chosen on the page: not sent.
  gh.change((w) => (w.repos["octo-org/app"].mergeMethods = { merge: false }));
  const methodFacts = await facts(ctx, entry, merge);
  assert.deepEqual([methodFacts.facts.method, methodFacts.facts.methods], ["squash", ["squash", "rebase"]]);
  await confirm(ctx, entry, methodFacts, { method: "merge" });
  assert.deepEqual(kept(entry, merge).problem, { by: "check", code: "method" });
  // A conflict, a draft: the facts say so, and a click is not sent.
  const fc = await facts(ctx, entry, conflict);
  assert.deepEqual([fc.facts.can, fc.facts.why], [false, "conflicts"]);
  await confirm(ctx, entry, fc);
  assert.deepEqual(kept(entry, conflict).problem, { by: "check", code: "conflicts" });
  const fd = await facts(ctx, entry, draft);
  assert.deepEqual([fd.facts.can, fd.facts.why], [false, "draft"]);
  // One's own pull request takes only a comment review: an approve kept (the file changed by hand) is not sent.
  const file = path.join(dataDir(entry.id), "proposals.json");
  const v = JSON.parse(fs.readFileSync(file, "utf8"));
  Object.assign(v.list.find((p) => p.id === review).content, { item: K(65), event: "approve" });
  atomicWrite(file, JSON.stringify(v));
  const fr = await facts(ctx, entry, review);
  assert.deepEqual([fr.facts.own, fr.facts.can, fr.facts.why], [true, false, "own"]);
  await confirm(ctx, entry, fr);
  assert.deepEqual(kept(entry, review).problem, { by: "check", code: "own" });
  assert.deepEqual(mutations(since()), [], "none was sent");
  // A rev the person did not see: not started.
  const stale = json(await handle(ctx, req("POST", `/api/proposals/confirm?id=${entry.id}`, { proposal: merge, rev: "0".repeat(16), expectedHeadOid: "d".repeat(40) })));
  assert.deepEqual(stale.started, []);
  assert.equal(stale.refused[0].changed, true);
});

test("an unclear answer: never sent again by itself; its button looks on GitHub first, and finds what the first try made", async () => {
  const gh = setup((w) => {
    w.lose = [{ field: "mergePullRequest", made: true }, { field: "addPullRequestReview", made: false }];
  });
  const { entry, snap } = await openRepos();
  const ctx = {};
  const [merge, review] = await propose(entry, snap, [
    { do: "merge", item: "#67" },
    { do: "review", item: "#72", event: "comment", body: "Seen on iPhone too." },
  ]);
  const since = recorder();
  // The merge was made and its answer lost: looked for at once, found, and recorded once.
  await confirm(ctx, entry, await facts(ctx, entry, merge));
  assert.equal(kept(entry, merge).state, "sent");
  assert.equal(kept(entry, merge).sent.found, true);
  assert.equal(mutations(since(), "mergePullRequest").length, 1);
  // The review's answer lost before it was made: unsure, and nothing sends it again by itself.
  await confirm(ctx, entry, await facts(ctx, entry, review));
  assert.equal(kept(entry, review).state, "unsure");
  assert.deepEqual(kept(entry, review).problem, { by: "lost", code: "not-found" });
  json(await handle(ctx, req("GET", `/api/project?id=${entry.id}`)));
  await sync(entry, { projects: new Projects() });
  await Promise.all([...(ctx.sending ?? []), ...(ctx.settling ?? [])]);
  assert.equal(mutations(since(), "addPullRequestReview").length, 1, "not sent again by itself");
  // The person presses it again: looked for (not there), then sent once.
  await confirm(ctx, entry, await facts(ctx, entry, review));
  assert.equal(kept(entry, review).state, "sent");
  assert.equal(mutations(since(), "addPullRequestReview").length, 2);
  assert.equal(pr(gh.get(), 72).reviews.length, 1);
  // Made, answer lost, pressed again: found, and not sent a second time.
  const [twice] = await propose(entry, snap, [{ do: "review", item: "#68", event: "comment", body: "Bump it after the release." }]);
  gh.change((w) => (w.lose = [{ field: "addPullRequestReview", made: true }]));
  await confirm(ctx, entry, await facts(ctx, entry, twice));
  assert.equal(kept(entry, twice).state, "sent");
  assert.equal(kept(entry, twice).sent.found, true);
  assert.equal(pr(gh.get(), 68).reviews.length, 1);
});

test("only on this computer: a shared page, or a request that only says it is local, is refused and gh is never asked; Apply and marks still work shared", async () => {
  setup();
  const { entry, snap } = await openRepos();
  const ctx = {};
  const [merge] = await propose(entry, snap, [{ do: "merge", item: "#67" }]);
  const p = kept(entry, merge);
  const since = recorder();
  const tailnet = { host: "100.70.1.2:4840", hosts: ["100.70.1.2"] };
  for (const call of ["facts", "confirm", "own"]) {
    const body = { proposal: merge, rev: p.rev, expectedHeadOid: "0".repeat(40), do: "merge", item: "#67" };
    const at = `/api/proposals/${call}?id=${entry.id}`;
    const shared = await handle(ctx, req("POST", at, body, tailnet, { here: false }));
    assert.equal(shared.status, 403, `${call} shared`);
    assert.match(shared.body.toString(), /only on this computer/);
    // The Host says 127.0.0.1, but the socket was the tailnet's.
    assert.equal((await handle(ctx, req("POST", at, body, {}, { here: false }))).status, 403, `${call} not here`);
    // Not tagged at all (no server put it there): refused.
    assert.equal((await handle(ctx, req("POST", at, body, {}, { here: null }))).status, 403, `${call} untagged`);
    // From this computer, but by the tailnet's name.
    assert.equal((await handle(ctx, req("POST", at, body, tailnet))).status, 403, `${call} by the tailnet's name`);
    // Not from the page.
    assert.equal((await handle(ctx, req("POST", at, body, { origin: "http://evil.example" }))).status, 403);
    assert.equal((await handle(ctx, req("POST", at, body, { "sec-fetch-site": "cross-site" }))).status, 403);
    assert.equal((await handle(ctx, req("POST", at, body, { "x-tome-project": null }))).status, 403);
    assert.equal((await handle(ctx, req("GET", at, undefined))).status, 405);
  }
  assert.deepEqual(since().filter((c) => c.graphql), [], "gh was never asked");
  assert.equal(kept(entry, merge).state, "waiting");
  // What can be undone still goes from a shared page.
  const marks = await handle(ctx, req("POST", `/api/marks/set?id=${entry.id}`, { items: [K(71)], kind: "label", name: "bug", to: "add" }, tailnet, { here: false }));
  assert.equal(marks.status, 200);
});

test("the server tags each request with where its socket came from: this computer's, or the tailnet's through the shared twin", async () => {
  const server = http.createServer();
  markHere(server);
  const seen = [];
  server.on("request", (r, res) => {
    seen.push(r.headers[HERE]);
    res.end("ok");
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address();
  await new Promise((done) => http.get({ host: "127.0.0.1", port, path: "/" }, (res) => res.resume().on("end", done)));
  // The shared twin hands its requests to the page's server as they are: the tailnet's address.
  const fake = Object.assign(new http.IncomingMessage({ remoteAddress: "100.70.1.2" }), { headers: { host: `127.0.0.1:${port}` }, url: "/", method: "POST" });
  server.emit("request", fake, { end() {} });
  const v6 = Object.assign(new http.IncomingMessage({ remoteAddress: "::ffff:127.0.0.1" }), { headers: {}, url: "/", method: "GET" });
  server.emit("request", v6, { end() {} });
  server.close();
  assert.deepEqual(seen, [true, false, true]);
  assert.equal(Object.keys(fake.headers).includes(String(HERE)), false, "not a header anyone can send");
});

test("the pull request's own Merge…: a proposal of the person's, the one that waits if there is one, sent by the same button", async () => {
  const gh = setup();
  const { entry } = await openRepos();
  const ctx = {};
  const r = json(await handle(ctx, req("POST", `/api/proposals/own?id=${entry.id}`, { do: "merge", item: "#67" })));
  assert.equal(r.proposal.do, "merge");
  assert.equal(r.proposal.own, true);
  assert.equal(r.proposal.for, "page");
  const again = json(await handle(ctx, req("POST", `/api/proposals/own?id=${entry.id}`, { do: "merge", item: "#67" })));
  assert.equal(again.proposal.id, r.proposal.id);
  const no = await handle(ctx, req("POST", `/api/proposals/own?id=${entry.id}`, { do: "delete-issue", item: "#70" }));
  assert.equal(no.status, 400);
  await confirm(ctx, entry, await facts(ctx, entry, r.proposal.id));
  assert.equal(pr(gh.get(), 67).state, "MERGED");
  assert.equal(new Changes(entry.id).load().list.at(-1).by, "page");
});

test("Undo's notes and refusals are codes the page words: an edit's history, an issue that stays, put back already, an undo's undo", async () => {
  setup();
  const { entry, snap } = await openRepos();
  const ctx = {};
  await apply(entry, snap(), new Comments(), { for: "chat", ops: [{ do: "edit", item: "#71", title: "tome-md: render footnotes as notes" }, { do: "new-issue", repo: "app", title: "Footnotes in tables", body: "Seen with [^2] in a cell." }] });
  const list = json(await handle(ctx, req("GET", `/api/project?id=${entry.id}`))).proposals.list;
  json(await handle(ctx, req("POST", `/api/proposals/send?id=${entry.id}`, { picks: list.map((p) => ({ id: p.id, rev: p.rev })) })));
  await Promise.all([...(ctx.sending ?? [])]);
  const log = new Changes(entry.id).load().list;
  const edit = await undo(entry, snap(), log.find((c) => c.do === "edit").id, { by: "page" });
  assert.deepEqual(edit.notes, [{ code: "edit-history" }]);
  const made = await undo(entry, snap(), log.find((c) => c.do === "new-issue").id, { by: "page" });
  assert.deepEqual(made.notes, [{ code: "issue-stays" }]);
  const twice = await undo(entry, snap(), log.find((c) => c.do === "edit").id, { by: "page" });
  assert.equal(twice.code, "undone");
  const ofUndo = await undo(entry, snap(), edit.change, { by: "page" });
  assert.equal(ofUndo.code, "undo-of-undo");
  // The log keeps them for the page too.
  assert.deepEqual(new Changes(entry.id).get(edit.change).notes, [{ code: "edit-history" }]);
});

test("a transfer: the labels the other repo lacks are lost there, unless the person chooses on its button to make them there", async () => {
  const gh = setup();
  const { entry, snap } = await openRepos();
  const ctx = {};
  const [move] = await propose(entry, snap, [{ do: "transfer", item: "#44", to: "web" }]);
  const f = await facts(ctx, entry, move);
  assert.deepEqual([f.facts.lost, f.facts.made, f.facts.createLabels], [["docs"], [], false]);
  const since = recorder();
  await confirm(ctx, entry, f, { createLabels: true });
  assert.equal(mutations(since(), "transferIssue")[0].input.createLabelsIfMissing, true);
  const w = gh.get();
  const there = w.repos["octo-org/web"].issues.find((i) => i.title === "CHANGELOG and version numbers");
  assert.deepEqual(there.labels, ["docs"]);
  // Not a word of the proposal changed: what the agent proposed is what was sent, with the person's choice.
  assert.equal(kept(entry, move).content.createLabels, false);
});
