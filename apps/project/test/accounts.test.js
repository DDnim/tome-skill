// Another account, another GitHub: each project's calls go as its own login
// on its own host (gh's token for that login in that one call's environment
// only), several at once with nothing crossing; a token is never shown,
// kept or logged; a host or login gh has not sends nothing and says what
// the person runs; a GitHub Enterprise Server gets its own token variable,
// is asked once a day what it has, and is sent only queries it can answer;
// what it lacks is refused before anything is sent. Against the fake gh.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { makeWorld } from "./world.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const scripts = path.join(dir, "../../../skills/tome-project/scripts");
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-project-accounts-")));
const LOG = path.join(tmp, "gh.log");
process.env.TOME_PROJECT_GH = path.join(dir, "fake-gh.mjs");
process.env.FAKE_GH_LOG = LOG;
process.env.TOME_PROJECT_SETTLE_MS = "0";

const { parseSpec, Projects, loadSnapshot } = await import(path.join(scripts, "store.mjs"));
const { sync } = await import(path.join(scripts, "sync.mjs"));
const { apply } = await import(path.join(scripts, "apply.mjs"));
const { Comments } = await import(path.join(scripts, "comments.mjs"));
const { handle } = await import(path.join(scripts, "project.mjs"));
const { ALL, CAPS, fit } = await import(path.join(scripts, "caps.mjs"));
const { Proposals } = await import(path.join(scripts, "proposals.mjs"));

/** Made-up tokens: none may ever be seen outside gh. */
const TOKENS = { monalisa: "gho_fakeTokenOfMonalisa0000000001", hubot: "gho_fakeTokenOfHubot000000000000002", admin: "ghe_fakeTokenOfOctoAdmin0000000003", stray: "gho_fakeStrayTokenInTheEnv00000004" };
const GHE = "ghe.example.com";
const NOLOGIN = "ghe-nologin.example.com";
const EVERYTHING = ["subIssues", "issueTypes", "blockedBy", "duplicate", "closedByPrs", "itemsQuery", "archivedStates", "statusUpdates", "viewFields"];

const DAY = 864e5;
const ago = (days) => new Date(Date.now() - days * DAY).toISOString();
const issue = (number, title, days, extra = {}) => ({ number, title, state: "OPEN", author: "octo-admin", createdAt: ago(days + 1), updatedAt: ago(days), labels: [], assignees: [], milestone: null, type: null, parent: null, blockedBy: [], body: "", thread: [], ...extra });
/** A GitHub Enterprise Server of an older version: `lacks` what it has not. */
function serverWorld(lacks) {
  return {
    viewer: "octo-admin",
    scopes: ["repo", "project"],
    users: ["octo-admin", "octo-dev"],
    lacks,
    repos: {
      "octo-corp/api": {
        defaultBranch: "main",
        mainChecks: "SUCCESS",
        release: null,
        labels: [{ name: "bug", color: "d73a4a" }],
        milestones: [],
        issueTypes: [{ name: "Bug" }],
        issues: [issue(5, "Sign-in times out behind the proxy", 1, { labels: ["bug"], type: "Bug" }), issue(6, "Rate limits per token", 2, { parent: 5, blockedBy: [5], assignees: ["octo-dev"] }), issue(7, "Old export", 30, { state: "CLOSED", stateReason: "COMPLETED", closedAt: ago(20) })],
        pulls: [],
      },
    },
    projects: {
      "org:octo-corp:2": {
        id: "PVT_corp2",
        number: 2,
        owner: "octo-corp",
        ownerType: "org",
        title: "Platform",
        closed: false,
        repos: ["octo-corp/api"],
        fields: [
          { id: "F_title", name: "Title", dataType: "TITLE" },
          { id: "F_status", name: "Status", dataType: "SINGLE_SELECT", options: [{ id: "O_todo", name: "Todo", color: "GRAY" }, { id: "O_done", name: "Done", color: "GREEN" }] },
        ],
        items: [
          { id: "PVTI_c5", content: { repo: "octo-corp/api", number: 5 }, values: { Status: "Todo" } },
          { id: "PVTI_c6", content: { repo: "octo-corp/api", number: 6 }, values: {} },
          { id: "PVTI_c7", content: { repo: "octo-corp/api", number: 7 }, archived: true, values: { Status: "Done" } },
        ],
        statusUpdates: [{ id: "PVTSU_c1", status: "AT_RISK", body: "Proxy work slips.", start: null, target: null, by: "octo-admin", at: ago(20) }],
        views: [{ number: 1, name: "Open bugs", layout: "TABLE_LAYOUT", filter: "label:bug", group: ["Status"], sort: [] }],
      },
    },
  };
}
function accounts(w) {
  w.scopes = ["repo", "project"];
  w.accounts = {
    "github.com": [{ login: "monalisa", token: TOKENS.monalisa, active: true }, { login: "hubot", token: TOKENS.hubot }],
    [GHE]: [{ login: "octo-admin", token: TOKENS.admin, active: true }],
  };
  w.hosts = { [GHE]: serverWorld(EVERYTHING), [NOLOGIN]: serverWorld([]) };
}

let homes = 0;
let worlds = 0;
function setup(edit = accounts) {
  process.env.TOME_PROJECT_HOME = path.join(tmp, `home-${++homes}`);
  const w = makeWorld();
  edit(w);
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
function recorder() {
  const start = calls().length;
  return () => calls().slice(start);
}
const cli = (...args) => spawnSync(process.execPath, [path.join(scripts, "project.mjs"), ...args], { env: process.env, encoding: "utf8" });
const hostOfLine = (c) => c.host ?? "github.com";
const req = (target) => {
  const url = new URL(target, "http://x");
  return { method: "GET", path: url.pathname, query: url.searchParams, headers: { host: "127.0.0.1:4840" }, body: Buffer.from("") };
};
const json = (r) => JSON.parse(r.body.toString("utf8"));

/** Four projects: two github.com logins, a GitHub Enterprise Server's repo and its Project. */
function openFour() {
  const projects = new Projects();
  const mine = projects.add(parseSpec(["octo-org/app"]));
  const bots = projects.add(parseSpec(["octo-org/web"]), { login: "hubot" });
  const corp = projects.add(parseSpec([`${GHE}/octo-corp/api`]));
  const board = projects.add(parseSpec([`https://${GHE}/orgs/octo-corp/projects/2`]));
  return { projects, mine, bots, corp, board };
}

test("two logins and two GitHubs read at once: each call goes as its project's account to its host, and nothing crosses", async () => {
  setup();
  const { projects, mine, bots, corp, board } = openFour();
  // Read once (each opened without --as takes gh's current account on its host), then again with stray token
  // variables: a project going as a login gh keeps never goes as a variable's token (gh would take it before
  // its own logins).
  const both = recorder();
  for (const r of await Promise.all([mine, bots, corp, board].map((e) => sync(e, { projects })))) assert.ok(r.syncedAt, JSON.stringify(r));
  const since = recorder();
  process.env.GH_TOKEN = TOKENS.stray;
  process.env.GH_ENTERPRISE_TOKEN = TOKENS.stray;
  process.env.GH_HOST = GHE;
  let results;
  try {
    results = await Promise.all([mine, bots, corp, board].map((e) => sync(projects.get(e.id), { projects })));
  } finally {
    delete process.env.GH_TOKEN;
    delete process.env.GH_ENTERPRISE_TOKEN;
    delete process.env.GH_HOST;
  }
  for (const r of results) assert.ok(r.syncedAt, JSON.stringify(r));
  // Without --as, each goes as gh's current account on its host, kept from then on.
  assert.equal(projects.get(mine.id).login, "monalisa");
  assert.equal(projects.get(corp.id).login, "octo-admin");
  assert.equal(projects.get(corp.id).host, GHE);
  assert.equal(projects.get(bots.id).login, "hubot");
  assert.equal(loadSnapshot(mine.id).viewer, "monalisa");
  assert.equal(loadSnapshot(bots.id).viewer, "hubot", "me is the project's account");
  assert.equal(loadSnapshot(corp.id).viewer, "octo-admin");
  assert.deepEqual(loadSnapshot(mine.id).host, { name: "github.com", login: "monalisa", lacks: [] });
  assert.deepEqual(loadSnapshot(board.id).host, { name: GHE, login: "octo-admin", lacks: EVERYTHING });
  const log = since();
  const asked = log.filter((c) => c.graphql);
  assert.ok(asked.length >= 4);
  for (const c of asked) {
    if (c.op === "Capabilities") continue;
    const who = c.op === "RepoItems" ? { app: "monalisa", web: "hubot", api: "octo-admin" }[c.variables.name] : c.op === "ProjectItems" ? "octo-admin" : null;
    if (who) assert.equal(c.as, who, `${c.op} ${JSON.stringify(c.variables)} went as ${c.as}`);
    // Each host's own token variable, never the one in the environment.
    assert.equal(c.tokenVar, hostOfLine(c) === GHE ? "GH_ENTERPRISE_TOKEN" : "GH_TOKEN");
    assert.equal(hostOfLine(c), c.as === "octo-admin" ? GHE : "github.com", "the host goes with the login");
  }
  // gh is asked for a login's token by host and login only, and asked nothing else of its logins.
  const auth = log.filter((c) => c.auth);
  assert.ok(auth.some((c) => c.auth === "token" && c.host === "github.com" && c.user === "hubot"));
  assert.ok(auth.some((c) => c.auth === "token" && c.host === GHE && c.user === "octo-admin"));
  assert.ok(auth.every((c) => (c.auth === "token" && c.user) || c.auth === "status"), "a token asked always names its login");
  assert.ok(!log.some((c) => c.unauthenticated || c.badToken), "every call had its token");
  assert.ok(!log.some((c) => c.unknown), "gh was asked nothing else");
  // The GitHub Enterprise Server was asked once what it has (the two projects there read at once, as one account); github.com never.
  const caps = both().filter((c) => c.op === "Capabilities");
  assert.equal(caps.length, 1);
  assert.equal(hostOfLine(caps[0]), GHE);
  const hosts = JSON.parse(fs.readFileSync(path.join(process.env.TOME_PROJECT_HOME, "hosts.json"), "utf8"));
  assert.deepEqual(Object.keys(hosts), [GHE]);
  assert.deepEqual(Object.entries(hosts[GHE].caps).filter(([, v]) => v === false).map(([k]) => k).sort(), [...EVERYTHING].sort());
  // Read again: not asked again within the day; asked again once it is a day old.
  const again = recorder();
  await sync(corp, { projects });
  assert.equal(again().filter((c) => c.op === "Capabilities").length, 0);
  hosts[GHE].at = ago(1.1);
  fs.writeFileSync(path.join(process.env.TOME_PROJECT_HOME, "hosts.json"), JSON.stringify(hosts));
  const later = recorder();
  await sync(corp, { projects });
  assert.equal(later().filter((c) => c.op === "Capabilities").length, 1);
});

test("a GitHub Enterprise Server that lacks things: only queries it can answer are sent, what it lacks is not there, and what needs it is refused before anything is sent", async () => {
  const gh = setup();
  const { projects, corp, board } = openFour();
  // The fake turns down whole any query naming what the host lacks: reading at all means none did.
  assert.ok((await sync(corp, { projects })).syncedAt);
  assert.ok((await sync(board, { projects })).syncedAt);
  const snap = loadSnapshot(board.id);
  const six = snap.items["octo-corp/api#6"];
  assert.equal(six.parent ?? null, null, "no parent: it has no sub-issues");
  assert.equal(six.blockedBy ?? 0, 0, "no blockers");
  assert.equal(snap.items["octo-corp/api#5"].type ?? null, null, "no issue types");
  assert.equal(snap.project.updates, null, "no status updates there (not an empty list)");
  assert.deepEqual(snap.project.views.map((v) => [v.number, v.name, v.filter, v.sort, v.group]), [[1, "Open bugs", "label:bug", null, null]], "its views, without the sort and grouping it cannot tell");
  // Its archived item, read from the items list (it cannot ask for them apart).
  assert.equal(snap.items["octo-corp/api#7"].archived, true);
  // Refused here, with why, nothing sent.
  const since = recorder();
  const r = await apply(board, snap, new Comments(), {
    for: "chat",
    ops: [
      { do: "parent", item: "#6", to: "#5" },
      { do: "blocked-by", item: "#6", add: ["#5"] },
      { do: "type", item: "#6", to: "Bug" },
      { do: "close", item: "#6", reason: "duplicate", duplicateOf: "#5" },
      { do: "status-update", status: "on-track", body: "Back on track." },
      { do: "new-issue", repo: "api", title: "Split the proxy work", body: "The proxy part.", parent: "#5" },
    ],
  });
  assert.deepEqual(r.done, [], JSON.stringify(r));
  assert.ok(!r.waiting || r.waiting === 0 || r.waiting.length === 0, JSON.stringify(r));
  const why = Object.fromEntries((r.refused ?? []).map((x) => [x.op ?? x.i, x.why]));
  assert.match(why[0], new RegExp(`^${GHE.replace(/\./g, "\\.")} has no sub-issues: GitHub Enterprise Server adds it in a later version\\.`));
  assert.match(why[1], /has no blockers \(blocked by\)/);
  assert.match(why[2], /has no issue types/);
  assert.match(why[3], /has no closing an issue as a duplicate/);
  assert.match(why[4], /has no a Project's status updates/);
  assert.match(why[5], /has no sub-issues/);
  assert.deepEqual(since().filter((c) => c.graphql === "mutation"), [], "nothing sent");
  assert.deepEqual(new Proposals(board.id).load().list, [], "nothing kept to send later");
  // What it can do is sent, as its account, with its token variable.
  const ok = recorder();
  const done = await apply(board, loadSnapshot(board.id), new Comments(), { for: "chat", ops: [{ do: "label", item: "#6", add: ["bug"] }] });
  assert.equal(done.done.length, 1, JSON.stringify(done));
  const m = ok().filter((c) => c.graphql === "mutation");
  assert.equal(m.length, 1);
  assert.equal(m[0].host, GHE);
  assert.equal(m[0].as, "octo-admin");
  assert.equal(m[0].tokenVar, "GH_ENTERPRISE_TOKEN");
  assert.deepEqual(gh.get().hosts[GHE].repos["octo-corp/api"].issues.find((i) => i.number === 6).labels, ["bug"]);
  // A saved view cannot be asked there: listed, and asking is refused with why (nothing sent).
  const views = cli("views", board.id, "--json");
  assert.equal(views.status, 0, views.stderr);
  const v = JSON.parse(views.stdout);
  assert.equal(v.canFilter, false);
  assert.match(v.why, /cannot filter by a saved view \(GitHub Enterprise Server adds it in 3\.20\)/);
  const before = recorder();
  const items = cli("items", board.id, "--view", "Open bugs");
  assert.notEqual(items.status, 0);
  assert.match(items.stdout + items.stderr, /has no filtering a Project's items by a saved view/);
  assert.ok(!before().some((c) => c.op === "ViewItems"));
  const page = await handle({}, req(`/api/view?id=${board.id}&view=1`));
  assert.equal(page.status, 400);
  assert.deepEqual(json(page).lacks, "itemsQuery");
  // The page is told what it lacks, and the project list shows the host.
  const s = json(await handle({}, req(`/api/project?id=${board.id}`)));
  assert.deepEqual(s.host, { name: GHE, login: "octo-admin", lacks: EVERYTHING });
  const list = json(await handle({}, req("/api/projects"))).projects.find((p) => p.id === board.id);
  assert.equal(list.host, GHE);
  assert.equal(list.login, "octo-admin");
});

test("github.com's queries are as they were: trimming leaves a query whole on a GitHub that has everything", async () => {
  const mods = ["sync.mjs", "proposals.mjs", "apply.mjs", "show.mjs", "saved.mjs", "own.mjs", "marks.mjs"];
  let n = 0;
  for (const m of mods) {
    const mod = await import(path.join(scripts, m));
    for (const [k, q] of Object.entries(mod)) {
      if (typeof q !== "string" || !/^\s*(query|mutation)\s/.test(q)) continue;
      n++;
      assert.equal(fit(q, ALL), q, `${m} ${k}`);
    }
  }
  assert.ok(n >= 10, `${n} queries`);
  // Lacking a thing takes out what names it, and only that; lacking nothing is the same text.
  const { PROJECT_QUERIES } = await import(path.join(scripts, "sync.mjs")).then((x) => ({ PROJECT_QUERIES: Object.values(x).filter((q) => typeof q === "string" && /query \w*Project/.test(q)) }));
  for (const q of PROJECT_QUERIES) {
    const none = fit(q, Object.fromEntries(CAPS.map((c) => [c, false])));
    assert.doesNotMatch(none, /statusUpdates|sortByFields|groupByFields|archivedStates|subIssues|issueType|blockedBy|closedByPullRequestsReferences/);
    assert.match(none, /views\(first/, "the views themselves stay");
    assert.equal((none.match(/\{/g) ?? []).length, (none.match(/\}/g) ?? []).length, "braces still pair");
  }
});

test("a token is never shown, kept or logged: not in what gh's calls print, the files kept, the page's answers, or the log", async () => {
  setup();
  const { projects, mine, bots, corp, board } = openFour();
  for (const e of [mine, bots, corp, board]) await sync(e, { projects });
  const outs = [];
  for (const args of [["status"], ["status", mine.id], ["items", bots.id], ["views", board.id], ["updates", board.id, "--json"], ["sync", corp.id], ["list"], ["show", mine.id, "#62"], ["review", board.id]]) {
    const r = cli(...args);
    outs.push(r.stdout, r.stderr);
  }
  // `status` lists gh's logins on each host and which each project goes as: never a token.
  const stOut = cli("status");
  const st = JSON.parse(stOut.stdout);
  assert.ok(st.gh?.logins?.["github.com"], stOut.stdout + stOut.stderr);
  assert.deepEqual(st.gh.logins["github.com"].map((a) => [a.login, a.active]), [["monalisa", true], ["hubot", false]]);
  assert.deepEqual(st.gh.logins[GHE].map((a) => a.login), ["octo-admin"]);
  assert.deepEqual(st.opened.map((p) => `${p.host} ${p.login}`).sort(), ["github.com hubot", "github.com monalisa", `${GHE} octo-admin`, `${GHE} octo-admin`].sort());
  assert.deepEqual(st.hosts[GHE].lacks, EVERYTHING);
  const ctx = {};
  outs.push(json(await handle(ctx, req("/api/projects"))) && (await handle(ctx, req("/api/projects"))).body.toString());
  for (const e of [mine, bots, corp, board]) outs.push((await handle(ctx, req(`/api/project?id=${e.id}`))).body.toString());
  // Every file this skill kept, and gh's log.
  const files = [];
  const walk = (d) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk(process.env.TOME_PROJECT_HOME);
  assert.ok(files.length >= 5, `${files.length} files`);
  const texts = [...outs, ...files.map((f) => fs.readFileSync(f, "utf8")), fs.readFileSync(LOG, "utf8")];
  for (const [who, token] of Object.entries(TOKENS)) for (const s of texts) assert.ok(!String(s).includes(token), `${who}'s token was seen`);
  // Nor a piece of one.
  for (const s of texts) assert.doesNotMatch(String(s), /gh[oe]_fake/);
});

test("a host or login gh has not: nothing is sent, and the person reads what to run", async () => {
  const gh = setup();
  // A host gh is not logged in to: refused before any request (gh would send one with no token).
  const since = recorder();
  const r = cli("open", `${NOLOGIN}/octo-corp/api`);
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, new RegExp(`gh auth login --hostname ${NOLOGIN.replace(/\./g, "\\.")}`));
  // `--as` a login gh has not on that host.
  const r2 = cli("open", "octo-org/app", "--as", "octocat");
  assert.notEqual(r2.status, 0);
  assert.match(r2.stdout + r2.stderr, /gh has no login as octocat on github\.com/);
  assert.match(r2.stdout + r2.stderr, /gh auth login/);
  const r3 = cli("open", "octo-org/app", "--as", "not a login");
  assert.notEqual(r3.status, 0);
  assert.match(r3.stdout + r3.stderr, /--as wants a GitHub login/);
  let log = since();
  assert.deepEqual(log.filter((c) => c.graphql || c.unauthenticated || c.badToken || c.rest), [], "no request went anywhere");
  assert.ok(log.every((c) => c.auth === "status"), "only gh's logins were asked");
  // A project whose login was logged out since: its read says which login, which host, and what to run; nothing sent.
  const projects = new Projects();
  const bots = projects.add(parseSpec(["octo-org/web"]), { login: "hubot" });
  assert.ok((await sync(bots, { projects })).syncedAt);
  gh.change((w) => (w.accounts["github.com"] = w.accounts["github.com"].filter((a) => a.login !== "hubot")));
  const after = recorder();
  const out = await sync(bots, { projects });
  assert.equal(out.error.kind, "auth");
  assert.equal(out.error.message, "gh has no login as hubot on github.com: nothing was sent. Run it once in a terminal:");
  assert.equal(out.error.fix, "gh auth login");
  assert.deepEqual(out.error.who, { login: "hubot", host: "github.com" });
  log = after();
  assert.ok(log.some((c) => c.auth === "token" && c.user === "hubot"));
  assert.deepEqual(log.filter((c) => c.graphql || c.unauthenticated || c.badToken), [], "nothing sent as no one");
  // The page shows it as one sentence with the command, and the project list still shows whose it is.
  const s = json(await handle({}, req(`/api/project?id=${bots.id}`)));
  assert.equal(s.error.kind, "auth");
  assert.deepEqual(s.error.who, { login: "hubot", host: "github.com" });
  // On another GitHub the command names it.
  const corp = projects.add(parseSpec([`${GHE}/octo-corp/api`]), { login: "octo-dev" });
  const bad = await sync(corp, { projects });
  assert.equal(bad.error.fix, `gh auth login --hostname ${GHE}`);
  assert.match(bad.error.message, /gh has no login as octo-dev on ghe\.example\.com: nothing was sent/);
});

test("opened again --as another login: from then on it goes as that one, and says so; gh's own current account is never switched", async () => {
  setup();
  const first = JSON.parse(cliOpenless("monalisa"));
  assert.equal(first.login, "monalisa");
  const r = spawnSync(process.execPath, [path.join(scripts, "project.mjs"), "status"], { env: process.env, encoding: "utf8" });
  assert.equal(JSON.parse(r.stdout).opened[0].login, "monalisa");
  const second = JSON.parse(cliOpenless("hubot"));
  assert.equal(second.login, "hubot");
  const projects = new Projects();
  assert.equal(projects.entries().length, 1, "the same project, another login");
  assert.equal(projects.entries()[0].login, "hubot");
  // gh's own current account stayed (only `auth token` and `auth status` were ever run).
  assert.ok(calls().filter((c) => c.auth).every((c) => c.auth === "token" || c.auth === "status"));
});
/** `open` as far as choosing the login (it would also start the page): the same choice the command makes. */
function cliOpenless(login) {
  const code = `
    const { parseSpec, Projects } = await import(${JSON.stringify(path.join(scripts, "store.mjs"))});
    const { checkLogin } = await import(${JSON.stringify(path.join(scripts, "host.mjs"))});
    const spec = parseSpec(["octo-org/app"]);
    const projects = new Projects();
    const e = projects.add(spec, { login: await checkLogin(spec.host, ${JSON.stringify(login)}) });
    console.log(JSON.stringify(e));`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], { env: process.env, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

test("two processes asking what two hosts have at once: each keeps its host's answer (hosts.json is read, changed and written under its lock)", async () => {
  setup((w) => {
    accounts(w);
    w.accounts["ghe-two.example.com"] = [{ login: "octo-admin", token: TOKENS.admin, active: true }];
    w.hosts["ghe-two.example.com"] = serverWorld(["statusUpdates"]);
  });
  const projects = new Projects();
  const a = projects.add(parseSpec([`${GHE}/octo-corp/api`]), { login: "octo-admin" });
  const b = projects.add(parseSpec(["ghe-two.example.com/octo-corp/api"]), { login: "octo-admin" });
  const run = (id) =>
    new Promise((resolve) => {
      const child = spawn(process.execPath, [path.join(scripts, "project.mjs"), "sync", id], { env: process.env });
      child.on("close", resolve);
    });
  await Promise.all([run(a.id), run(b.id)]);
  const hosts = JSON.parse(fs.readFileSync(path.join(process.env.TOME_PROJECT_HOME, "hosts.json"), "utf8"));
  assert.deepEqual(Object.keys(hosts).sort(), [GHE, "ghe-two.example.com"].sort());
  assert.equal(hosts["ghe-two.example.com"].caps.statusUpdates, false);
  assert.equal(hosts["ghe-two.example.com"].caps.subIssues, true);
});
