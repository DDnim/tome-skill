// Accounts, as the second review of step ③ asked (each test turns one of its
// repros round): "me" is the login a call goes as, from the moment a project
// is opened --as another (nothing read as the other is shown; a status
// update whose answer was lost is looked for as the one that sent it, and
// never sent again as another); gh's own account (a token only in GH_TOKEN,
// a gh older than 2.81) opens, reads and writes, and a variable holding
// another login's token now sends nothing until the project is read again;
// one login's trouble on a host is not another's; a missing scope names the
// login and gh's three steps when it is not the active one; a token gh gives
// with a byte that is not visible ASCII is never used nor said; a host is
// named by gh's own rule. Against the fake gh.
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
const FAKE = path.join(dir, "fake-gh.mjs");
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-project-accounts-gh-")));
const LOG = path.join(tmp, "gh.log");
process.env.TOME_PROJECT_GH = FAKE;
process.env.FAKE_GH_LOG = LOG;
process.env.TOME_PROJECT_SETTLE_MS = "0";
// An unclear try may be sent again at once (not 2 minutes later).
process.env.TOME_PROJECT_RETRY_MS = "0";
for (const k of ["GH_TOKEN", "GITHUB_TOKEN", "GH_ENTERPRISE_TOKEN", "GITHUB_ENTERPRISE_TOKEN", "GH_HOST"]) Reflect.deleteProperty(process.env, k);

const { parseSpec, Projects, loadSnapshot, dataDir, hostOf } = await import(path.join(scripts, "store.mjs"));
const { sync } = await import(path.join(scripts, "sync.mjs"));
const { apply } = await import(path.join(scripts, "apply.mjs"));
const { Comments } = await import(path.join(scripts, "comments.mjs"));
const { Proposals } = await import(path.join(scripts, "proposals.mjs"));
const { handle } = await import(path.join(scripts, "project.mjs"));
const { checkLogin } = await import(path.join(scripts, "host.mjs"));

/** Made-up tokens: none may ever be seen outside gh. */
const TOKENS = { monalisa: "gho_fakeTokenOfMonalisa0000000001", hubot: "gho_fakeTokenOfHubot000000000000002", admin: "ghe_fakeTokenOfOctoAdmin0000000003", ci: "ghs_fakeTokenOnlyInTheVariable00005", ciHubot: "ghs_fakeTokenOfHubotInTheVariable06" };
const GHE = "ghe.example.com";
const PROJECT_URL = "https://github.com/orgs/octo-org/projects/7";
const P = "org:octo-org:7";
const K = (n, repo = "octo-org/app") => `${repo}#${n}`;
const DAY = 864e5;
const ago = (d) => new Date(Date.now() - d * DAY).toISOString();

let homes = 0;
let worlds = 0;
let ports = 4970;
function setup(edit) {
  process.env.TOME_PROJECT_HOME = path.join(tmp, `home-${++homes}`);
  const w = makeWorld();
  edit(w);
  const file = path.join(tmp, `world-${++worlds}.json`);
  fs.writeFileSync(file, JSON.stringify(w));
  process.env.FAKE_GH_WORLD = file;
  return {
    file,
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
const cli = (...args) => spawnSync(process.execPath, [path.join(scripts, "project.mjs"), ...args], { env: process.env, encoding: "utf8" });
const cliIn = (input, ...args) => spawnSync(process.execPath, [path.join(scripts, "project.mjs"), ...args], { env: process.env, encoding: "utf8", input });
function req(method, target, body) {
  const url = new URL(target, "http://x");
  const headers = { host: "127.0.0.1:4840", ...(method !== "GET" ? { origin: "http://127.0.0.1:4840", "sec-fetch-site": "same-origin", "x-tome-project": "1", "content-type": "application/json" } : {}) };
  return { method, path: decodeURIComponent(url.pathname), query: url.searchParams, headers, body: Buffer.from(body === undefined ? "" : JSON.stringify(body)), hosts: [] };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));
/** Every file under the home, as text. */
const homeText = () => {
  const out = [];
  const walk = (d) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p);
      else out.push(fs.readFileSync(p, "utf8"));
    }
  };
  if (fs.existsSync(process.env.TOME_PROJECT_HOME)) walk(process.env.TOME_PROJECT_HOME);
  return out.join("\n");
};
/** The page sends one proposal, as the person's Apply does, and waits for it. */
async function sendFromPage(ctx, entryId, pid) {
  const list = json(await handle(ctx, req("GET", `/api/project?id=${entryId}`))).proposals.list;
  const res = await handle(ctx, req("POST", `/api/proposals/send?id=${entryId}`, { picks: [{ id: pid, rev: list.find((p) => p.id === pid).rev }] }));
  assert.equal(res.status, 200, res.body.toString());
  await Promise.all([...(ctx.sending ?? [])]);
}

/** Two github.com logins gh keeps (monalisa active, hubot), and the project scope. */
function twoLogins(w) {
  w.scopes = ["repo", "project"];
  w.accounts = { "github.com": [{ login: "monalisa", token: TOKENS.monalisa, active: true }, { login: "hubot", token: TOKENS.hubot }] };
}

// ---- 1. "me" is the account the call goes as ----

test("opened --as another login: read again at once from nothing, and @me, Now and People are that login's", async () => {
  const gh = setup(twoLogins);
  const port = String(++ports);
  try {
    const first = cli("open", PROJECT_URL, "--port", port);
    assert.equal(first.status, 0, first.stderr);
    const id = JSON.parse(first.stdout).id;
    assert.equal(JSON.parse(cli("status", id).stdout).viewer, "monalisa");
    const since = recorder();
    const second = cli("open", PROJECT_URL, "--as", "hubot", "--port", port);
    assert.equal(second.status, 0, second.stderr);
    assert.match(JSON.parse(second.stdout).account, /goes as hubot on github\.com from now on \(it went as monalisa\): read again now/);
    // Read again at once (the snapshot was a minute old), as hubot, from nothing: the linked repo's issues
    // whole, not only those changed since monalisa's read.
    const read = since().filter((c) => c.graphql === "query");
    assert.ok(read.some((c) => c.op === "ProjectItems" && c.as === "hubot"));
    const repo = read.filter((c) => c.op === "RepoItems");
    assert.ok(repo.length && repo.every((c) => c.as === "hubot" && !c.variables.since), JSON.stringify(repo.map((c) => c.variables)));
    const st = JSON.parse(cli("status", id).stdout);
    assert.equal(st.viewer, "hubot");
    assert.equal(st.account, "hubot");
    // @me is hubot: the login the request goes as.
    const sent = recorder();
    const r = cliIn(JSON.stringify({ for: "chat", ops: [{ do: "assignee", item: "#62", add: ["@me"] }] }), "apply", id, "-");
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const m = sent().filter((c) => c.graphql === "mutation");
    assert.equal(m.length, 1);
    assert.equal(m[0].as, "hubot");
    assert.deepEqual(m[0].input.assigneeIds, ["U_hubot"]);
    const assignees = gh.get().repos["octo-org/app"].issues.find((i) => i.number === 62).assignees;
    assert.ok(assignees.includes("hubot") && !assignees.includes("monalisa"), JSON.stringify(assignees));
    // People's "you" is hubot.
    const people = JSON.parse(cli("people", id, "--json").stdout);
    const you = people.people.filter((x) => x.you);
    assert.deepEqual(you.map((x) => x.login), ["hubot"], JSON.stringify(people.people.map((x) => [x.login, x.you])));
  } finally {
    cli("stop");
  }
});

test("what was read as another login is never given as this one's, even before it is read again", async () => {
  setup(twoLogins);
  const projects = new Projects();
  const spec = parseSpec([PROJECT_URL]);
  const e0 = projects.add(spec);
  assert.ok((await sync(e0, { projects })).syncedAt);
  assert.ok(Object.keys(loadSnapshot(projects.get(e0.id)).items).length > 0);
  // Opened as hubot; not read yet (a sync that failed, or one still running in another process).
  projects.add(spec, { login: await checkLogin(spec.host, "hubot") });
  const entry = projects.get(e0.id);
  const snap = loadSnapshot(entry);
  assert.equal(snap.viewer, "hubot", "me is the project's login");
  assert.deepEqual(snap.items, {}, "nothing monalisa read is shown as hubot's");
  const page = json(await handle({}, req("GET", `/api/project?id=${entry.id}`)));
  assert.equal(page.viewer, "hubot");
  assert.deepEqual(page.items, []);
  assert.deepEqual(page.host.login, "hubot");
});

test("a status update whose answer was lost, after the project was opened --as another: looked for as the one that sent it, never sent twice", async () => {
  const gh = setup(twoLogins);
  const projects = new Projects();
  const spec = parseSpec([PROJECT_URL]);
  const e0 = projects.add(spec);
  assert.ok((await sync(e0, { projects })).syncedAt);
  // Opened --as hubot, and read again (as open does).
  projects.add(spec, { login: await checkLogin(spec.host, "hubot") });
  assert.ok((await sync(projects.get(e0.id), { projects })).syncedAt);
  const entry = projects.get(e0.id);
  const r = await apply(entry, loadSnapshot(entry), new Comments(), { for: "chat", ops: [{ do: "status-update", status: "at-risk", body: "Proxy work slips a week." }] });
  assert.equal(r.waiting.length, 1, JSON.stringify(r));
  const pid = r.waiting[0].proposal;
  gh.change((w) => (w.lose = [{ field: "createProjectV2StatusUpdate", made: true }]));
  const ctx = {};
  await sendFromPage(ctx, entry.id, pid);
  const p = new Proposals(entry.id).get(pid);
  // Its answer was lost, and the look right after found it: made by hubot, the login it went as.
  assert.equal(p.state, "sent", JSON.stringify(p));
  assert.equal(p.tried.as.login, "hubot");
  // Applied again: nothing more is sent.
  await sendFromPage(ctx, entry.id, pid);
  const ups = gh.get().projects[P].statusUpdates.filter((u) => u.body === "Proxy work slips a week.");
  assert.deepEqual(ups.map((u) => u.by), ["hubot"]);
});

test("a try lost as one login, the project opened as another since: found among the first one's, or not sent again by itself", async () => {
  for (const made of [true, false]) {
    const gh = setup(twoLogins);
    const projects = new Projects();
    const spec = parseSpec([PROJECT_URL]);
    const e0 = projects.add(spec);
    assert.ok((await sync(e0, { projects })).syncedAt);
    const body = made ? "Sign-in shipped." : "Sign-in slips.";
    const r = await apply(projects.get(e0.id), loadSnapshot(projects.get(e0.id)), new Comments(), { for: "chat", ops: [{ do: "status-update", status: "on-track", body }] });
    const pid = r.waiting[0].proposal;
    // The answer is lost, and the look right after cannot read GitHub either.
    gh.change((w) => {
      w.lose = [{ field: "createProjectV2StatusUpdate", made }];
      w.failQueries = ["LookUpdates"];
    });
    const ctx = {};
    await sendFromPage(ctx, e0.id, pid);
    assert.equal(new Proposals(e0.id).get(pid).state, "unsure");
    assert.equal(new Proposals(e0.id).get(pid).tried.unclearAs.login, "monalisa");
    gh.change((w) => (w.failQueries = []));
    // Opened --as hubot and read again.
    projects.add(spec, { login: await checkLogin(spec.host, "hubot") });
    assert.ok((await sync(projects.get(e0.id), { projects })).syncedAt);
    assert.equal(loadSnapshot(projects.get(e0.id)).viewer, "hubot");
    const since = recorder();
    await sendFromPage(ctx, e0.id, pid);
    const p = new Proposals(e0.id).get(pid);
    const ups = (gh.get().projects[P].statusUpdates ?? []).filter((u) => u.body === body);
    const looked = since().filter((c) => c.op === "LookUpdates");
    assert.ok(looked.length >= 1, "looked for on GitHub first");
    assert.ok(!since().some((c) => c.graphql === "mutation"), "nothing sent again");
    if (made) {
      // monalisa's is there: it is that one.
      assert.equal(p.state, "sent", JSON.stringify(p));
      assert.deepEqual(ups.map((u) => u.by), ["monalisa"]);
    } else {
      // Not among monalisa's, and the project goes as hubot now: held for the person to look.
      assert.equal(p.state, "unsure");
      assert.deepEqual(p.problem, { by: "lost", code: "account", was: "monalisa", now: "hubot" });
      assert.match(p.note, /its unclear try went as monalisa, and the project goes as hubot now/);
      assert.equal(ups.length, 0);
      // Still held when applied again.
      await sendFromPage(ctx, e0.id, pid);
      assert.equal((gh.get().projects[P].statusUpdates ?? []).filter((u) => u.body === body).length, 0);
    }
  }
});

// ---- 2. gh's own account: a token variable, an older gh ----

/** gh keeps no login: monalisa's token is only in GH_TOKEN (a Codespace, a CI job). */
function onlyVariable(w) {
  w.scopes = ["repo", "project"];
  w.accounts = {};
  w.tokens = { "github.com": [{ login: "monalisa", token: TOKENS.ci }, { login: "hubot", token: TOKENS.ciHubot }] };
}

test("gh logged in only by GH_TOKEN: opened, read, changed and a proposal sent as gh's own account; no token asked of gh or seen anywhere", async () => {
  const gh = setup(onlyVariable);
  process.env.GH_TOKEN = TOKENS.ci;
  const port = String(++ports);
  const outs = [];
  try {
    const since = recorder();
    const o = cli("open", PROJECT_URL, "--port", port);
    outs.push(o.stdout, o.stderr);
    assert.equal(o.status, 0, o.stderr);
    const id = JSON.parse(o.stdout).id;
    const e = new Projects().get(id);
    assert.deepEqual([e.login, e.via, e.source], ["monalisa", "gh", "GH_TOKEN"]);
    const st = cli("status");
    outs.push(st.stdout, st.stderr);
    const status = JSON.parse(st.stdout);
    assert.equal(status.opened[0].account, "monalisa ($GH_TOKEN)");
    assert.deepEqual(status.gh.own["github.com"], { login: "monalisa", from: "GH_TOKEN" });
    assert.deepEqual(status.gh.logins, {}, "gh keeps no login");
    // A change, and a proposal sent from the page.
    const a = cliIn(JSON.stringify({ for: "chat", ops: [{ do: "label", item: "#62", add: ["docs"] }, { do: "comment", item: "#62", body: "Looked at it." }] }), "apply", id, "-");
    outs.push(a.stdout, a.stderr);
    assert.equal(a.status, 0, a.stderr + a.stdout);
    const plan = JSON.parse(a.stdout);
    assert.equal(plan.done.length, 1, a.stdout);
    await sendFromPage({}, id, plan.waiting[0].proposal);
    assert.equal(new Proposals(id).get(plan.waiting[0].proposal).state, "sent");
    const log = since();
    const asked = log.filter((c) => c.graphql);
    assert.ok(asked.length >= 4);
    assert.ok(asked.every((c) => c.as === "monalisa" && c.tokenVar === "GH_TOKEN"), "every call went as the variable's account");
    assert.ok(!log.some((c) => c.auth === "token"), "gh was never asked for a token");
    assert.ok(!log.some((c) => c.unauthenticated || c.badToken));
    // The first change in a process asked GitHub who gh goes as (1 point); a read heard it already in the page's.
    assert.ok(asked.some((c) => c.op === "Viewer"));
    const page = json(await handle({}, req("GET", `/api/project?id=${id}`)));
    assert.deepEqual([page.host.login, page.host.via, page.host.source], ["monalisa", "gh", "GH_TOKEN"]);
    outs.push(JSON.stringify(page));
  } finally {
    outs.push(cli("stop").stdout);
    Reflect.deleteProperty(process.env, "GH_TOKEN");
  }
  for (const text of [...outs, homeText(), fs.readFileSync(LOG, "utf8")]) assert.ok(!text.includes(TOKENS.ci), "the token is nowhere");
  void gh;
});

test("GH_TOKEN now holds another login's token: a change is refused and nothing is sent; a read keeps nothing and says so; open without --as makes it go as that login", async () => {
  setup(onlyVariable);
  process.env.GH_TOKEN = TOKENS.ci;
  const port = String(++ports);
  try {
    const projects = new Projects();
    const spec = parseSpec(["octo-org/app"]);
    const r0 = cli("sync", projects.add(spec).id);
    assert.equal(r0.status, 0, r0.stderr);
    const id = projects.entries()[0].id;
    assert.deepEqual([projects.get(id).login, projects.get(id).via], ["monalisa", "gh"]);
    process.env.GH_TOKEN = TOKENS.ciHubot;
    const since = recorder();
    // A change in a new process: GitHub says gh goes as hubot: not sent.
    const a = cliIn(JSON.stringify({ for: "chat", ops: [{ do: "label", item: "#62", add: ["docs"] }] }), "apply", id, "-");
    const plan = JSON.parse(a.stdout);
    assert.equal(plan.done.length, 0, a.stdout);
    assert.match(JSON.stringify(plan.failed), /gh goes as hubot on github\.com now, and this project was read as monalisa: nothing was sent/);
    assert.ok(!since().some((c) => c.graphql === "mutation"), "nothing was sent");
    // Read again: not taken over (the variable here is another login's, not gh switched); nothing of it kept.
    const s = cli("sync", id);
    assert.equal(s.status, 1, s.stdout);
    const said = JSON.parse(s.stdout).error;
    assert.deepEqual(said.who, { host: "github.com", login: "monalisa", source: "GH_TOKEN", other: "hubot" });
    assert.match(said.message, /goes as monalisa by \$GH_TOKEN on github\.com, and GH_TOKEN here holds hubot's token: nothing read here was kept\..* open it again here without --as to have it go as hubot from now on/);
    assert.equal(new Projects().get(id).login, "monalisa");
    const kept = loadSnapshot(new Projects().get(id));
    assert.equal(kept.viewer, "monalisa");
    assert.equal(kept.error, null, "said in that process only");
    // The way out it names: open here again without --as.
    const o = cli("open", "octo-org/app", "--port", port);
    assert.equal(o.status, 0, o.stderr);
    assert.match(JSON.parse(o.stdout).account, /goes as hubot \(\$GH_TOKEN\) on github\.com from now on \(it went as monalisa \(\$GH_TOKEN\)\): read again now/);
    assert.equal(loadSnapshot(new Projects().get(id)).viewer, "hubot");
    const b = cliIn(JSON.stringify({ for: "chat", ops: [{ do: "label", item: "#62", add: ["docs"] }] }), "apply", id, "-");
    assert.equal(JSON.parse(b.stdout).done.length, 1, b.stdout);
    assert.ok(!homeText().includes(TOKENS.ciHubot) && !homeText().includes(TOKENS.ci));
  } finally {
    Reflect.deleteProperty(process.env, "GH_TOKEN");
    cli("stop");
  }
});

test("a variable and logins gh keeps: without --as the variable's account, --as a kept login; a GitHub Enterprise Server is not logged in by GH_TOKEN", async () => {
  setup((w) => {
    w.scopes = ["repo", "project"];
    w.accounts = { "github.com": [{ login: "hubot", token: TOKENS.hubot, active: true }] };
    w.tokens = { "github.com": [{ login: "monalisa", token: TOKENS.ci }] };
    w.hosts = { [GHE]: { viewer: "octo-admin", scopes: ["repo"], users: [], lacks: [], repos: {}, projects: {} } };
  });
  process.env.GH_TOKEN = TOKENS.ci;
  try {
    const projects = new Projects();
    const own = await import(path.join(scripts, "host.mjs"));
    assert.deepEqual(await own.defaultAccount("github.com"), { login: "monalisa", via: "gh", source: "GH_TOKEN" });
    assert.equal(await checkLogin("github.com", "hubot"), "hubot", "--as names a login gh keeps");
    await assert.rejects(() => checkLogin("github.com", "monalisa"), /gh has no login as monalisa on github\.com/, "the variable's account is not a kept login");
    const viaGh = projects.add(parseSpec(["octo-org/app"]), await own.defaultAccount("github.com"));
    const kept = projects.add(parseSpec(["octo-org/web"]), { login: "hubot" });
    const since = recorder();
    assert.ok((await sync(viaGh, { projects })).syncedAt);
    assert.ok((await sync(kept, { projects })).syncedAt);
    const log = since();
    assert.ok(log.filter((c) => c.graphql && c.variables?.name === "app").every((c) => c.as === "monalisa"));
    assert.ok(log.filter((c) => c.graphql && c.variables?.name === "web").every((c) => c.as === "hubot"));
    assert.deepEqual(log.filter((c) => c.auth === "token").map((c) => c.user), ["hubot"], "a token asked only for the kept login");
    // GH_TOKEN is not a GitHub Enterprise Server's: not logged in there, and nothing sent to it.
    const there = recorder();
    await assert.rejects(() => own.defaultAccount(GHE), (e) => e.kind === "auth" && /gh is not logged in to ghe\.example\.com, and no GH_ENTERPRISE_TOKEN or GITHUB_ENTERPRISE_TOKEN is set for it/.test(e.message) && e.fix === `gh auth login --hostname ${GHE}`);
    assert.ok(!there().some((c) => c.graphql || c.unauthenticated));
  } finally {
    Reflect.deleteProperty(process.env, "GH_TOKEN");
  }
});

test("a gh older than 2.81: opened as gh's own account (GitHub says who), read and changed; --as is refused with the version it needs", async () => {
  setup((w) => {
    twoLogins(w);
    w.oldGh = true;
  });
  const projects = new Projects();
  const host = await import(path.join(scripts, "host.mjs"));
  const since = recorder();
  const acct = await host.defaultAccount("github.com");
  assert.deepEqual(acct, { login: "monalisa", via: "gh", source: null });
  assert.deepEqual(since().filter((c) => c.graphql).map((c) => c.op), ["Viewer"], "1 point: who gh goes as");
  const e = projects.add(parseSpec(["octo-org/app"]), acct);
  assert.ok((await sync(e, { projects })).syncedAt);
  const r = await apply(projects.get(e.id), loadSnapshot(projects.get(e.id)), new Comments(), { for: "chat", ops: [{ do: "label", item: "#62", add: ["docs"] }] });
  assert.equal(r.done.length, 1, JSON.stringify(r));
  // The apply's batch is pinned to the token gh gives (gh auth token, no --user); the read before is not.
  assert.deepEqual(since().filter((c) => c.auth === "token").map((c) => c.user ?? null), [null], "one token asked of gh, for the batch");
  await assert.rejects(() => checkLogin("github.com", "hubot"), (e2) => /--as needs gh 2\.81\.0 or newer/.test(e2.message));
  const o = cli("open", "octo-org/app", "--as", "hubot");
  assert.notEqual(o.status, 0);
  assert.match(o.stdout + o.stderr, /--as needs gh 2\.81\.0 or newer/);
});

// ---- 4. one login's trouble on a host is not another's ----

test("two projects on one GitHub Enterprise Server as two logins, read at once before the host is known: one's missing login is not the other's", async () => {
  setup((w) => {
    w.scopes = ["repo", "project"];
    w.accounts = { "github.com": [{ login: "monalisa", token: TOKENS.monalisa, active: true }], [GHE]: [{ login: "octo-admin", token: TOKENS.admin, active: true }] };
    const repo = (issues) => ({ defaultBranch: "main", mainChecks: "SUCCESS", release: null, labels: [], milestones: [], issueTypes: [], issues, pulls: [] });
    w.hosts = {
      [GHE]: {
        viewer: "octo-admin",
        scopes: ["repo", "project"],
        users: ["octo-admin", "octo-dev"],
        lacks: ["statusUpdates"],
        repos: { "octo-corp/api": repo([{ number: 5, title: "Sign-in times out", state: "OPEN", author: "octo-admin", createdAt: ago(2), updatedAt: ago(1), labels: [], assignees: [], milestone: null, type: null, parent: null, blockedBy: [], body: "", thread: [] }]), "octo-corp/web": repo([]) },
        projects: {},
      },
    };
  });
  const projects = new Projects();
  const gone = projects.add(parseSpec([`${GHE}/octo-corp/web`]), { login: "octo-dev" });
  const good = projects.add(parseSpec([`${GHE}/octo-corp/api`]), { login: "octo-admin" });
  const [a, b] = await Promise.all([sync(gone, { projects }), sync(good, { projects })]);
  assert.ok(b.syncedAt, JSON.stringify(b));
  assert.equal(loadSnapshot(good.id).error, null);
  assert.equal(a.error.kind, "auth");
  assert.deepEqual(a.error.who, { login: "octo-dev", host: GHE });
});

// ---- 5. the project scope, for the login that lacks it ----

test("no project scope: the active login is told one command; another login, gh's switch, refresh and switch back, by the person", async () => {
  setup((w) => {
    twoLogins(w);
    w.scopes = ["repo"];
  });
  const projects = new Projects();
  const hubots = projects.add(parseSpec([PROJECT_URL]), { login: "hubot" });
  const r = await sync(hubots, { projects });
  assert.equal(r.error.kind, "scope");
  assert.equal(r.error.fix, "gh auth switch --hostname github.com --user hubot && gh auth refresh -s project --hostname github.com && gh auth switch --hostname github.com --user monalisa");
  assert.match(r.error.message, /gh's login hubot does not have yet\. gh refreshes only the active account on github\.com \(monalisa\)/);
  assert.deepEqual(r.error.who, { login: "hubot", host: "github.com", active: "monalisa" });
  // The active login: one command.
  const spec = parseSpec([PROJECT_URL]);
  projects.add(spec, { login: "monalisa" });
  const m = await sync(projects.get(hubots.id), { projects });
  assert.equal(m.error.fix, "gh auth refresh -s project");
  assert.match(m.error.message, /gh's login monalisa does not have yet\. Run it once in a terminal:/);
  // gh's login is the person's: only `auth token` and `auth status` were ever run.
  assert.ok(calls().filter((c) => c.auth).every((c) => c.auth === "token" || c.auth === "status"));
});

// ---- 6. a token that is not visible ASCII ----

test("a token gh gives with a NUL in it is not used, and never said: not in the error, the snapshot or the page", async () => {
  setup(twoLogins);
  const odd = path.join(tmp, "nul-gh.mjs");
  fs.writeFileSync(
    odd,
    `import fs from "node:fs";
import { spawnSync } from "node:child_process";
const args = process.argv.slice(2);
if (args[0] === "auth" && args[1] === "token") {
  process.stdout.write("gho_SECRETpartOne\\u0000SECRETpartTwo\\n");
  process.exit(0);
}
const r = spawnSync(process.execPath, [${JSON.stringify(FAKE)}, ...args], { input: fs.readFileSync(0), env: process.env });
process.stdout.write(r.stdout);
process.stderr.write(r.stderr);
process.exit(r.status ?? 1);
`,
  );
  process.env.TOME_PROJECT_GH = odd;
  try {
    const projects = new Projects();
    const e = projects.add(parseSpec(["octo-org/app"]), { login: "monalisa" });
    const since = recorder();
    const r = await sync(e, { projects });
    assert.equal(r.error.kind, "auth");
    assert.doesNotMatch(JSON.stringify(r), /SECRET/);
    assert.doesNotMatch(fs.readFileSync(path.join(dataDir(e.id), "snapshot.json"), "utf8"), /SECRET/);
    assert.doesNotMatch(JSON.stringify(json(await handle({}, req("GET", `/api/project?id=${e.id}`)))), /SECRET/);
    assert.ok(!since().some((c) => c.graphql), "nothing was sent");
  } finally {
    process.env.TOME_PROJECT_GH = FAKE;
  }
});

// ---- 7. a host, by gh's own rule ----

test("a host as gh names it: any *.github.com is github.com, api.SUB.ghe.com is SUB.ghe.com, github.localhost is refused", () => {
  for (const [h, want] of [["www.github.com", "github.com"], ["API.GitHub.com", "github.com"], ["a.b.github.com", "github.com"], ["api.octo.ghe.com", "octo.ghe.com"], ["x.y.octo.ghe.com", "octo.ghe.com"], [GHE, GHE]]) assert.equal(hostOf(h), want, h);
  const plain = parseSpec(["octo-org/app"]);
  for (const w of ["www.github.com/octo-org/app", "https://www.github.com/octo-org/app", "api.github.com/octo-org/app"]) {
    const s = parseSpec([w]);
    assert.equal(s.host, "github.com", w);
    assert.equal(s.key, plain.key, `${w} is the same project`);
  }
  const tenant = parseSpec(["https://api.octo.ghe.com/orgs/octo-corp/projects/2"]);
  assert.equal(tenant.host, "octo.ghe.com");
  assert.equal(tenant.project.url, "https://octo.ghe.com/orgs/octo-corp/projects/2");
  for (const w of ["github.localhost/octo-org/app", "https://api.github.localhost/orgs/octo-org/projects/1"]) assert.throws(() => parseSpec([w]), /github\.localhost is GitHub's own development host/, w);
});
