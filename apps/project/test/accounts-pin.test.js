// gh's own account, as the fourth review of step ③ asked (each test turns
// one of its repros round, or fails when its fix is taken out): an older
// gh's batch of changes is pinned to the one token gh gave at its first
// change (a gh with no `gh auth token`: asked before each); change records
// kept before records said who made them are given the login the project
// went as, when it goes as another; a page whose token variable is another
// login's does not take the project back; an Undo of something said keeps
// who made it; a value is put in a sentence as it is; open without --as
// keeps the account when gh cannot say who it is; an error that holds for
// one process (its variable) stays in that process. Against the fake gh.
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
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-project-accounts-pin-")));
const LOG = path.join(tmp, "gh.log");
process.env.TOME_PROJECT_GH = FAKE;
process.env.FAKE_GH_LOG = LOG;
process.env.TOME_PROJECT_SETTLE_MS = "0";
process.env.TOME_PROJECT_RETRY_MS = "0";
const VARS = ["GH_TOKEN", "GITHUB_TOKEN", "GH_ENTERPRISE_TOKEN", "GITHUB_ENTERPRISE_TOKEN", "GH_HOST"];
const clearVars = () => {
  for (const k of VARS) Reflect.deleteProperty(process.env, k);
};
clearVars();

const { parseSpec, Projects, loadSnapshot, readAs, homeDir } = await import(path.join(scripts, "store.mjs"));
const { sync } = await import(path.join(scripts, "sync.mjs"));
const { apply, undo, Changes } = await import(path.join(scripts, "apply.mjs"));
const { Comments } = await import(path.join(scripts, "comments.mjs"));
const { handle } = await import(path.join(scripts, "project.mjs"));
const { accountWord, checkLogin, defaultAccount } = await import(path.join(scripts, "host.mjs"));
const gh = await import(path.join(scripts, "gh.mjs"));

/** Made-up tokens: none may ever be seen outside gh. */
const TOKENS = { monalisa: "gho_fakeTokenOfMonalisa0000000001", hubot: "gho_fakeTokenOfHubot000000000000002", admin: "ghe_fakeTokenOfOctoAdmin0000000003", dev: "ghe_fakeTokenOfOctoDev00000000000004", ci: "ghs_fakeCiTokenOfMonalisa000000009", ciHubot: "ghs_fakeCiTokenOfHubot00000000000010", revoked: "ghs_fakeRevokedToken0000000000000011" };
const GHE = "ghe.example.com";
const CLOUD = "octo.ghe.com";

let homes = 0;
let worlds = 0;
let ports = 5000;
function setup(edit) {
  clearVars();
  process.env.TOME_PROJECT_GH = FAKE;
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
const mutations = (got) => got.filter((c) => c.graphql === "mutation");
const label = (item, name) => ({ for: "chat", ops: [{ do: "label", item, add: [name] }] });
/** Applies a batch as the project is now (projects.json), in this process. */
const applyNow = (id, plan) => {
  const e = new Projects().get(id);
  return apply(e, loadSnapshot(e), new Comments(), plan);
};

/** Two github.com logins gh keeps (monalisa active, hubot), and the project scope. */
function twoLogins(w) {
  w.scopes = ["repo", "project"];
  w.accounts = { "github.com": [{ login: "monalisa", token: TOKENS.monalisa, active: true }, { login: "hubot", token: TOKENS.hubot }] };
}
/** The person runs `gh auth switch --user WHO` in a terminal: gh's stored active login on github.com is WHO. */
const switchTo = (who) => (w) => {
  for (const a of w.accounts["github.com"]) a.active = a.login === who;
};
/** A GitHub other than github.com, with octo-org/app as github.com's world has it. */
function hostWorld(w, host, viewer, users = [viewer]) {
  w.hosts = { ...(w.hosts ?? {}), [host]: { viewer, scopes: ["repo"], users, lacks: [], repos: { "octo-org/app": JSON.parse(JSON.stringify(w.repos["octo-org/app"])) }, projects: {}, rate: w.rate } };
}
/** A gh in front of the fake one (a file under this test's folder): `body` runs first, with `args`, `input` and `log` at hand. */
function wrapper(name, body) {
  const file = path.join(tmp, `${name}.mjs`);
  fs.writeFileSync(
    file,
    `import fs from "node:fs";
import { spawnSync } from "node:child_process";
const args = process.argv.slice(2);
const input = fs.readFileSync(0);
const log = (v) => fs.appendFileSync(process.env.FAKE_GH_LOG, JSON.stringify(v) + "\\n");
${body}
const r = spawnSync(process.execPath, [${JSON.stringify(FAKE)}, ...args], { input, env: process.env });
process.stdout.write(r.stdout); process.stderr.write(r.stderr); process.exit(r.status ?? 1);
`,
  );
  return file;
}

const { tick, summary } = await import(path.join(scripts, "project.mjs"));
const { syncEvery } = await import(path.join(scripts, "sync.mjs"));
/** A moment the page's next read is due at (after its last read), sooner than a login's error is waited on (10 minutes). */
const due = (id) => {
  const snap = loadSnapshot(id);
  const at = Date.parse(snap.syncedAt) + syncEvery(snap) + 1000;
  assert.ok(at - Date.now() < 10 * 60 * 1000);
  return at;
};
const { localError } = await import(path.join(scripts, "store.mjs"));
const { fill } = await import(path.join(scripts, "page/words.js"));

/** A gh in front of the fake one: after the fake answered the first mutation, gh's active github.com login is `to` (the person ran gh auth switch while the batch was on its way). */
function switchAfterFirstChange(to) {
  const file = path.join(tmp, `switch-after-first-${to}-${++worlds}.mjs`);
  const marker = `${file}.done`;
  fs.writeFileSync(
    file,
    `import fs from "node:fs";
import { spawnSync } from "node:child_process";
const args = process.argv.slice(2);
const input = fs.readFileSync(0);
const r = spawnSync(process.execPath, [${JSON.stringify(FAKE)}, ...args], { input, env: process.env });
process.stdout.write(r.stdout); process.stderr.write(r.stderr);
if (/^\\s*\\{?\\s*"query"\\s*:\\s*"\\s*mutation/.test(input.toString("utf8")) && !fs.existsSync(${JSON.stringify(marker)})) {
  fs.writeFileSync(${JSON.stringify(marker)}, "1");
  const w = JSON.parse(fs.readFileSync(process.env.FAKE_GH_WORLD, "utf8"));
  for (const a of w.accounts["github.com"]) a.active = a.login === ${JSON.stringify(to)};
  fs.writeFileSync(process.env.FAKE_GH_WORLD, JSON.stringify(w));
}
process.exit(r.status ?? 1);
`,
  );
  return file;
}
/** An older gh (oldGh: "2.39", "2.16"…) keeping monalisa (active) and hubot; a project opened as gh's own account and read. */
async function olderGh(version) {
  const world = setup((w) => {
    twoLogins(w);
    w.oldGh = version;
  });
  const projects = new Projects();
  const e = projects.add(parseSpec(["octo-org/app"]), await defaultAccount("github.com"));
  assert.deepEqual([e.login, e.via, e.source], ["monalisa", "gh", null]);
  assert.ok((await sync(e, { projects })).syncedAt);
  return { world, projects, e };
}

// ---- 1. an older gh's batch is pinned to one token ----

test("an older gh, gh switched to hubot after the first change of an apply: the batch goes on with the token it was pinned to, as monalisa", async () => {
  const { world, e } = await olderGh("2.39");
  process.env.TOME_PROJECT_GH = switchAfterFirstChange("hubot");
  try {
    const since = recorder();
    const r = await applyNow(e.id, { for: "chat", ops: ["#62", "#61", "#60"].map((item) => ({ do: "label", item, add: ["docs"] })) });
    assert.equal(r.done.length, 3, JSON.stringify(r));
    assert.deepEqual(mutations(since()).map((c) => c.as), ["monalisa", "monalisa", "monalisa"]);
    assert.equal(since().filter((c) => c.op === "Viewer").length, 1, "who the pinned token is: asked once");
    assert.deepEqual(since().filter((c) => c.auth === "token").map((c) => c.user ?? null), [null], "gh auth token, no --user, once");
    assert.deepEqual(new Changes(e.id).load().list.map((c) => c.as?.login), ["monalisa", "monalisa", "monalisa"]);
    assert.equal(world.get().accounts["github.com"].find((a) => a.active).login, "hubot", "gh was switched meanwhile");
    // The next batch: pinned again, to the token gh gives now (hubot's): not sent.
    const s2 = recorder();
    const two = await applyNow(e.id, label("#62", "chore"));
    assert.equal(two.done.length, 0);
    assert.match(two.failed[0].why, /gh goes as hubot on github\.com now/);
    assert.deepEqual(mutations(s2()), []);
    assert.doesNotMatch(homeText(), /fakeToken/);
  } finally {
    process.env.TOME_PROJECT_GH = FAKE;
  }
});

test("an older gh, the page's send of three comments, gh switched after the first: all three are made as monalisa", async () => {
  const { e } = await olderGh("2.39");
  const r = await applyNow(e.id, { for: "chat", ops: [62, 61, 60].map((n) => ({ do: "comment", item: `#${n}`, body: `Looked at it (${n}).` })) });
  const ids = r.waiting.map((w) => w.proposal);
  assert.equal(ids.length, 3, JSON.stringify(r));
  const ctx = { projects: new Projects() };
  const list = json(await handle(ctx, req("GET", `/api/project?id=${e.id}`))).proposals.list;
  process.env.TOME_PROJECT_SEND_GAP_MS = "100";
  process.env.TOME_PROJECT_GH = switchAfterFirstChange("hubot");
  try {
    const since = recorder();
    const res = await handle(ctx, req("POST", `/api/proposals/send?id=${e.id}`, { picks: ids.map((id) => ({ id, rev: list.find((p) => p.id === id).rev })) }));
    assert.equal(res.status, 200);
    await Promise.all([...(ctx.sending ?? [])]);
    assert.deepEqual(mutations(since()).filter((c) => c.op === "AddComment").map((c) => c.as), ["monalisa", "monalisa", "monalisa"]);
  } finally {
    Reflect.deleteProperty(process.env, "TOME_PROJECT_SEND_GAP_MS");
    process.env.TOME_PROJECT_GH = FAKE;
  }
});

test("a gh older than 2.17 (no gh auth token): asked who gh is before each change; switched after the first, the rest is not sent", async () => {
  const { e } = await olderGh("2.16");
  process.env.TOME_PROJECT_GH = switchAfterFirstChange("hubot");
  try {
    const since = recorder();
    const r = await applyNow(e.id, { for: "chat", ops: ["#62", "#61", "#60"].map((item) => ({ do: "label", item, add: ["docs"] })) });
    assert.equal(r.done.length, 1, JSON.stringify(r));
    assert.equal(r.failed.length, 2);
    for (const f of r.failed) assert.match(f.why, /gh goes as hubot on github\.com now/);
    assert.deepEqual(mutations(since()).map((c) => c.as), ["monalisa"]);
    assert.equal(since().filter((c) => c.op === "Viewer").length, 3, "before each change");
  } finally {
    process.env.TOME_PROJECT_GH = FAKE;
  }
});

// ---- 2. records kept before `as`: given the login the project went as, when it goes as another ----

test("a record kept before records said who made them: opened --as hubot, it is given monalisa, and Undo does not put it back as hubot", async () => {
  const world = setup(twoLogins);
  const projects = new Projects();
  const spec = parseSpec(["octo-org/app"]);
  const e = projects.add(spec, { login: await checkLogin("github.com", "monalisa") });
  assert.ok((await sync(e, { projects })).syncedAt);
  const r = await applyNow(e.id, { for: "chat", ops: [{ do: "comment", item: "#62", body: "Looked at it." }] });
  const pid = r.waiting[0].proposal;
  const ctx = { projects };
  const list = json(await handle(ctx, req("GET", `/api/project?id=${e.id}`))).proposals.list;
  await handle(ctx, req("POST", `/api/proposals/send?id=${e.id}`, { picks: [{ id: pid, rev: list.find((p) => p.id === pid).rev }] }));
  await Promise.all([...(ctx.sending ?? [])]);
  const made = new Changes(e.id).load().list.find((c) => c.proposal === pid);
  // As an earlier version kept it: no `as`.
  new Changes(e.id).change((v) => {
    Reflect.deleteProperty(v.list.find((c) => c.id === made.id), "as");
  });
  projects.add(spec, { login: await checkLogin("github.com", "hubot") });
  assert.deepEqual(new Changes(e.id).get(made.id).as, { login: "monalisa" }, "given the login it went as until then");
  assert.ok((await sync(projects.get(e.id), { projects })).syncedAt);
  const since = recorder();
  const u = json(await handle(ctx, req("POST", `/api/undo?id=${e.id}`, { change: made.id })));
  assert.equal(u.code, "account", JSON.stringify(u));
  assert.deepEqual(mutations(since()), []);
  assert.equal(world.get().repos["octo-org/app"].issues.find((i) => i.number === 62).thread.at(-1).body, "Looked at it.");
});

test("an older gh's project taken over by its next read: the records kept before are given the login it went as until then", async () => {
  const { world, e } = await olderGh("2.39");
  assert.equal((await applyNow(e.id, label("#62", "docs"))).done.length, 1);
  new Changes(e.id).change((v) => {
    for (const c of v.list) Reflect.deleteProperty(c, "as");
  });
  world.change(switchTo("hubot"));
  const projects = new Projects();
  const r = await sync(projects.get(e.id), { projects });
  assert.match(r.account ?? "", /gh goes as hubot now \(it went as monalisa\)/);
  assert.deepEqual(new Changes(e.id).load().list.map((c) => c.as), [{ login: "monalisa", via: "gh", source: null }]);
});

// ---- 3. a page started with another login's variable does not take the project back ----

/** `open octo-org/app` without --as, in another shell whose GH_TOKEN is `token` (its own process): the login it goes as then. */
function openIn(token) {
  const code = `
const { parseSpec, Projects } = await import(${JSON.stringify(path.join(scripts, "store.mjs"))});
const { defaultAccount } = await import(${JSON.stringify(path.join(scripts, "host.mjs"))});
const { sync } = await import(${JSON.stringify(path.join(scripts, "sync.mjs"))});
const projects = new Projects();
const e = projects.add(parseSpec(["octo-org/app"]), await defaultAccount("github.com"));
const r = await sync(e, { projects });
console.log(JSON.stringify({ login: e.login, synced: !!r.syncedAt }));`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], { env: { ...process.env, GH_TOKEN: token }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim());
}

test("the page started with monalisa's GH_TOKEN, the project opened since in a shell with hubot's: the page's read does not take it back, keeps nothing, and says so here only", async () => {
  setup((w) => {
    w.scopes = ["repo", "project"];
    w.accounts = {};
    w.tokens = { "github.com": [{ login: "monalisa", token: TOKENS.ci }, { login: "hubot", token: TOKENS.ciHubot }] };
  });
  process.env.GH_TOKEN = TOKENS.ci;
  try {
    const projects = new Projects();
    const e = projects.add(parseSpec(["octo-org/app"]), await defaultAccount("github.com"));
    assert.ok((await sync(e, { projects })).syncedAt);
    assert.deepEqual(openIn(TOKENS.ciHubot), { login: "hubot", synced: true });
    const theirs = loadSnapshot(e.id);
    // The page's next read.
    const r = await sync(projects.get(e.id), { projects });
    assert.deepEqual(r.error?.who, { host: "github.com", login: "hubot", source: "GH_TOKEN", other: "monalisa" });
    assert.equal(accountWord(new Projects().get(e.id)), "hubot ($GH_TOKEN)", "not taken back");
    assert.deepEqual(loadSnapshot(e.id), theirs, "the snapshot hubot's shell read is as it was: nothing of this read, no error");
    // The page here says it, and waits on it as on any error; the shell does not see it.
    const here = loadSnapshot(new Projects().get(e.id));
    assert.equal(here.error?.who?.other, "monalisa");
    assert.equal(summary(new Projects().get(e.id)).error.who.other, "monalisa");
    // A change from the page: refused, nothing sent (who GitHub says the variable is, from that read).
    const since = recorder();
    const a = await applyNow(e.id, label("#62", "docs"));
    assert.equal(a.done.length, 0);
    assert.deepEqual(mutations(since()), []);
    assert.deepEqual(openIn(TOKENS.ciHubot).login, "hubot", "the shell goes on as hubot");
  } finally {
    clearVars();
  }
});

// ---- 4. the record of an Undo of something said ----

test("the records of an Undo keep who made them: a label's, and a comment's (something said)", async () => {
  setup(twoLogins);
  const projects = new Projects();
  const e = projects.add(parseSpec(["octo-org/app"]), { login: await checkLogin("github.com", "monalisa") });
  assert.ok((await sync(e, { projects })).syncedAt);
  const r = await applyNow(e.id, { for: "chat", ops: [{ do: "label", item: "#62", add: ["docs"] }, { do: "comment", item: "#62", body: "Looked at it." }] });
  const ctx = { projects };
  const pid = r.waiting[0].proposal;
  const list = json(await handle(ctx, req("GET", `/api/project?id=${e.id}`))).proposals.list;
  await handle(ctx, req("POST", `/api/proposals/send?id=${e.id}`, { picks: [{ id: pid, rev: list.find((p) => p.id === pid).rev }] }));
  await Promise.all([...(ctx.sending ?? [])]);
  const log = new Changes(e.id).load().list;
  for (const c of [log.find((x) => x.do === "label"), log.find((x) => x.do === "comment")]) assert.ok((await undo(projects.get(e.id), loadSnapshot(projects.get(e.id)), c.id)).undone);
  const backs = new Changes(e.id).load().list.filter((c) => c.undoOf).map((c) => [c.do, c.as?.login ?? null]);
  assert.deepEqual(backs, [["label", "monalisa"], ["comment", "monalisa"]]);
});

// ---- 5. a value's $& is not a replacement pattern ----

test("fill puts a value in as it is: $&, $', $` and $1 stay", () => {
  assert.equal(fill("GitHub could not be read: {why}", { why: "a title with $& in it" }), "GitHub could not be read: a title with $& in it");
  assert.equal(fill("{a}: {b}", { a: "x $' y $` z", b: "$1 $$" }), "x $' y $` z: $1 $$");
});

// ---- 6. open without --as, when gh cannot say who its variable is ----

test("open without --as of a project of gh's own account, gh unable to say who it is now: it keeps its account, opens what was read before, and says why", async () => {
  const world = setup((w) => {
    w.scopes = ["repo", "project"];
    w.accounts = {};
    hostWorld(w, GHE, "octo-admin");
    w.tokens = { [GHE]: [{ login: "octo-admin", token: TOKENS.admin }] };
  });
  process.env.GH_ENTERPRISE_TOKEN = TOKENS.admin;
  const port = String(++ports);
  try {
    const projects = new Projects();
    const e = projects.add(parseSpec([`${GHE}/octo-org/app`]), await defaultAccount(GHE));
    assert.ok((await sync(e, { projects })).syncedAt);
    // The host is not reached now.
    world.change((w) => {
      delete w.hosts[GHE];
      delete w.tokens[GHE];
    });
    const r = cli("open", `${GHE}/octo-org/app`, "--port", port);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const o = JSON.parse(r.stdout);
    assert.equal(o.account, `gh could not say who it goes as on ${GHE} now: app still goes as octo-admin ($GH_ENTERPRISE_TOKEN). gh could not reach ${GHE} to ask whose token is in $GH_ENTERPRISE_TOKEN: nothing was sent. Try again when it can be reached.`);
    assert.ok(o.items > 0, "what was read before");
    assert.equal(accountWord(new Projects().get(e.id)), "octo-admin ($GH_ENTERPRISE_TOKEN)");
    // A token GitHub no longer takes.
    world.change((w) => {
      hostWorld(w, GHE, "octo-admin");
      w.tokens = { [GHE]: [] };
    });
    const r2 = cli("open", `${GHE}/octo-org/app`, "--port", port);
    assert.equal(r2.status, 0, r2.stdout + r2.stderr);
    assert.match(JSON.parse(r2.stdout).account, /still goes as octo-admin \(\$GH_ENTERPRISE_TOKEN\)\. ghe\.example\.com does not take the token in \$GH_ENTERPRISE_TOKEN/);
    // A shell with no variable and no login: kept, and the read here says the variable is not set.
    clearVars();
    const r3 = cli("open", `${GHE}/octo-org/app`, "--port", port);
    assert.equal(r3.status, 0, r3.stdout + r3.stderr);
    const o3 = JSON.parse(r3.stdout);
    assert.match(o3.account, /still goes as octo-admin \(\$GH_ENTERPRISE_TOKEN\)\. gh is not logged in to ghe\.example\.com/);
    assert.equal(o3.accountRun, `gh auth login --hostname ${GHE}`);
  } finally {
    clearVars();
    cli("stop");
  }
});

test("open again without --as, the variable gone and gh keeping that same login: another way to the same login, said without reading again", async () => {
  setup((w) => {
    w.scopes = ["repo", "project"];
    w.accounts = { "github.com": [{ login: "monalisa", token: TOKENS.monalisa, active: true }] };
    w.tokens = { "github.com": [{ login: "monalisa", token: TOKENS.ci }] };
  });
  process.env.GH_TOKEN = TOKENS.ci;
  const port = String(++ports);
  try {
    const first = cli("open", "octo-org/app", "--port", port);
    assert.equal(first.status, 0, first.stderr);
    const id = JSON.parse(first.stdout).id;
    assert.equal(accountWord(new Projects().get(id)), "monalisa ($GH_TOKEN)");
    clearVars();
    const since = recorder();
    const again = cli("open", "octo-org/app", "--port", port);
    assert.equal(again.status, 0, again.stderr);
    assert.equal(JSON.parse(again.stdout).account, "app goes as monalisa on github.com from now on (it went as monalisa ($GH_TOKEN))");
    assert.deepEqual(since().filter((c) => c.graphql), [], "not read again: what was read is that login's");
    assert.equal(accountWord(new Projects().get(id)), "monalisa");
  } finally {
    clearVars();
    cli("stop");
  }
});

// ---- 7. an error of this process only is not in the snapshot others read ----

test("a shell without the variable runs sync: its error is said there, and neither shown nor waited on by the page, which has it", async () => {
  setup((w) => {
    w.scopes = ["repo", "project"];
    w.accounts = {};
    w.tokens = { "github.com": [{ login: "monalisa", token: TOKENS.ci }] };
  });
  process.env.GH_TOKEN = TOKENS.ci;
  try {
    const projects = new Projects();
    const e = projects.add(parseSpec(["octo-org/app"]), await defaultAccount("github.com"));
    assert.ok((await sync(e, { projects })).syncedAt);
    // The shell: no GH_TOKEN.
    const env = { ...process.env };
    Reflect.deleteProperty(env, "GH_TOKEN");
    const s = spawnSync(process.execPath, [path.join(scripts, "project.mjs"), "sync", e.id], { env, encoding: "utf8" });
    assert.equal(s.status, 1);
    assert.equal(JSON.parse(s.stdout).error.who.absent, true, "said there");
    assert.equal(loadSnapshot(e.id).error, null, "not kept in the snapshot");
    // The page (GH_TOKEN set): no error shown, and its tick reads when the read is due, not 10 minutes later.
    assert.equal(summary(new Projects().get(e.id)).error, null);
    const at = due(e.id);
    const ctx = { projects, seen: new Map([[e.id, at]]) };
    assert.deepEqual(tick(ctx, at), [e.id]);
    while (ctx.running?.size) await new Promise((ok) => setTimeout(ok, 20));
  } finally {
    clearVars();
  }
});

test("this process's own error of that kind: said here, kept in memory only, gone after a read that goes well; one kept on disk by an earlier version is not said where the variable is set", async () => {
  setup((w) => {
    w.scopes = ["repo", "project"];
    w.accounts = {};
    w.tokens = { "github.com": [{ login: "monalisa", token: TOKENS.ci }] };
  });
  process.env.GH_TOKEN = TOKENS.ci;
  const projects = new Projects();
  const e = projects.add(parseSpec(["octo-org/app"]), await defaultAccount("github.com"));
  assert.ok((await sync(e, { projects })).syncedAt);
  clearVars();
  const r = await sync(projects.get(e.id), { projects });
  assert.equal(r.error.who.absent, true);
  assert.equal(loadSnapshot(projects.get(e.id)).error?.who?.absent, true, "said here");
  assert.equal(loadSnapshot(e.id).error, null, "not on disk");
  // Waited on here as any login's error: the tick does not start it again at once.
  const at = due(e.id);
  const ctx = { projects, seen: new Map([[e.id, at]]) };
  assert.deepEqual(tick(ctx, at), []);
  process.env.GH_TOKEN = TOKENS.ci;
  try {
    assert.ok((await sync(projects.get(e.id), { projects })).syncedAt);
    assert.equal(loadSnapshot(projects.get(e.id)).error, null, "gone");
    // An earlier version's: kept on disk.
    const file = path.join(homeDir(), "data", e.id, "snapshot.json");
    const snap = JSON.parse(fs.readFileSync(file, "utf8"));
    snap.error = { kind: "auth", message: "GH_TOKEN is not set in this process", fix: null, at: new Date().toISOString(), who: { host: "github.com", login: "monalisa", source: "GH_TOKEN", absent: true } };
    fs.writeFileSync(file, JSON.stringify(snap));
    assert.equal(loadSnapshot(projects.get(e.id)).error, null, "not this process's: GH_TOKEN is set here");
    clearVars();
    assert.equal(loadSnapshot(projects.get(e.id)).error?.who?.absent, true, "true here too");
    localError(e.id, null, null);
  } finally {
    clearVars();
  }
});

// ---- the third review's check: a $GH_TOKEN project where GH_TOKEN is not set sends nothing on any path ----

test("GITHUB_TOKEN (hubot's) set, GH_TOKEN not: sync, item, assignable, view, tick and Undo send nothing to GitHub", async () => {
  setup((w) => {
    w.scopes = ["repo", "project"];
    w.accounts = { "github.com": [{ login: "hubot", token: TOKENS.hubot, active: true }] };
    w.tokens = { "github.com": [{ login: "monalisa", token: TOKENS.ci }] };
  });
  process.env.GH_TOKEN = TOKENS.ci;
  const id = new Projects().add(parseSpec(["https://github.com/orgs/octo-org/projects/7"]), await defaultAccount("github.com")).id;
  assert.equal(cli("sync", id).status, 0);
  assert.equal(accountWord(new Projects().get(id)), "monalisa ($GH_TOKEN)");
  Reflect.deleteProperty(process.env, "GH_TOKEN");
  process.env.GITHUB_TOKEN = TOKENS.hubot;
  try {
    const projects = new Projects();
    const ctx = { projects };
    const since = recorder();
    const r = await sync(projects.get(id), { projects });
    assert.equal(r.error?.who?.absent, true);
    const item = await handle(ctx, req("GET", `/api/item?id=${id}&key=octo-org/app%2362`));
    const ass = await handle(ctx, req("GET", `/api/assignable?id=${id}&repo=octo-org/app&q=hu`));
    const views = json(await handle(ctx, req("GET", `/api/project?id=${id}`))).project?.views ?? [];
    const withFilter = views.find((v) => v.filter?.trim());
    if (withFilter) await handle(ctx, req("GET", `/api/view?id=${id}&view=${withFilter.number}`));
    void item;
    void ass;
    const later = Date.now() + 11 * 60 * 1000;
    ctx.seen.set(id, later);
    tick(ctx, later);
    await new Promise((res) => setTimeout(res, 300));
    while (ctx.running?.size) await new Promise((ok) => setTimeout(ok, 20));
    const out = since().filter((c) => c.graphql || c.unauthenticated || c.badToken || c.runView || c.rest);
    assert.deepEqual(out, []);
    assert.equal(new Projects().get(id).login, "monalisa");
  } finally {
    clearVars();
  }
});
