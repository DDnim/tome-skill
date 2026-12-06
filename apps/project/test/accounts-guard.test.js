// gh's own account, as the third review of step ③ asked (each test turns
// one of its repros round): who gh goes as is asked before changes, kept
// for the process only when a token variable set in it pins it, else asked
// again in each batch (an older gh, whose stored login the person may
// switch); a project of a variable that the process has not sends nothing
// and is not taken over; only an answer of this read says who the viewer
// is; the take-over looks at projects.json under its lock; an error of a
// login newly opened is kept; Undo goes only as the login a change was made
// as; another login's rate does not stop a read; a variable's token GitHub
// does not take is said so; gh is asked with GH_HOST set to the host (it
// lists a host other than github.com that has only a variable only then);
// gh 2.40 to 2.80. Against the fake gh.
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
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-project-accounts-guard-")));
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
let ports = 4990;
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

// ---- 1. who gh's own account is: kept for the process only when a variable set in it pins it ----

test("an older gh (gh's stored login): asked who gh is once in each batch; switched in a terminal between two applies, the second sends nothing", async () => {
  const world = setup((w) => {
    twoLogins(w);
    w.oldGh = true;
  });
  const projects = new Projects();
  const acct = await defaultAccount("github.com");
  assert.deepEqual(acct, { login: "monalisa", via: "gh", source: null });
  const e = projects.add(parseSpec(["octo-org/app"]), acct);
  assert.ok((await sync(e, { projects })).syncedAt);
  const s1 = recorder();
  const one = await applyNow(e.id, { for: "chat", ops: [{ do: "label", item: "#62", add: ["docs"] }, { do: "label", item: "#61", add: ["docs"] }] });
  assert.equal(one.done.length, 2, JSON.stringify(one));
  assert.equal(s1().filter((c) => c.op === "Viewer").length, 1, "asked once for the batch of two");
  assert.deepEqual(mutations(s1()).map((c) => c.as), ["monalisa", "monalisa"]);

  world.change(switchTo("hubot"));
  const s2 = recorder();
  const two = await applyNow(e.id, label("#62", "chore"));
  assert.equal(two.done.length, 0, JSON.stringify(two));
  assert.match(two.failed[0].why, /gh goes as hubot on github\.com now, and this project was read as monalisa: nothing was sent/);
  assert.ok(s2().some((c) => c.op === "Viewer"), "asked again: the answer of the batch before is not kept");
  assert.deepEqual(mutations(s2()), []);
  assert.equal(new Projects().get(e.id).login, "monalisa");
});

test("an older gh, the page's own route: a comment sent from the page after gh auth switch is not sent as hubot", async () => {
  const world = setup((w) => {
    twoLogins(w);
    w.oldGh = true;
  });
  const projects = new Projects();
  const e = projects.add(parseSpec(["octo-org/app"]), await defaultAccount("github.com"));
  const ctx = { projects };
  assert.ok((await sync(e, { projects })).syncedAt);
  const r = await applyNow(e.id, { for: "chat", ops: [{ do: "comment", item: "#62", body: "Looked at it." }] });
  const pid = r.waiting[0].proposal;
  world.change(switchTo("hubot"));
  const since = recorder();
  const list = json(await handle(ctx, req("GET", `/api/project?id=${e.id}`))).proposals.list;
  const res = await handle(ctx, req("POST", `/api/proposals/send?id=${e.id}`, { picks: [{ id: pid, rev: list.find((p) => p.id === pid).rev }] }));
  assert.equal(res.status, 200);
  await Promise.all([...(ctx.sending ?? [])]);
  assert.deepEqual(mutations(since()), []);
  const p = json(await handle(ctx, req("GET", `/api/project?id=${e.id}`))).proposals.list.find((x) => x.id === pid);
  assert.equal(p.state, "failed");
  assert.equal(p.problem?.code, "account");
  assert.equal(world.get().repos["octo-org/app"].issues.find((i) => i.number === 62).thread.length, 1, "no comment was made");
});

test("a variable set in this process pins gh's own account: asked once in the process, and the answer of one host never stands for another's", async () => {
  const world = setup((w) => {
    w.scopes = ["repo", "project"];
    w.accounts = {};
    w.tokens = { "github.com": [{ login: "monalisa", token: TOKENS.ci }], [CLOUD]: [{ login: "monalisa", token: TOKENS.ci }] };
    hostWorld(w, CLOUD, "monalisa", ["monalisa", "octo-dev"]);
  });
  process.env.GH_TOKEN = TOKENS.ci;
  try {
    const projects = new Projects();
    const a = projects.add(parseSpec(["octo-org/app"]), await defaultAccount("github.com"));
    const b = projects.add(parseSpec([`${CLOUD}/octo-org/app`]), await defaultAccount(CLOUD));
    assert.equal(accountWord(a), "monalisa ($GH_TOKEN)");
    assert.equal(accountWord(b), "monalisa ($GH_TOKEN)");
    // Both read in a terminal (another process). Since, on octo.ghe.com, the variable's token is octo-dev's.
    for (const e of [a, b]) assert.equal(cli("sync", e.id).status, 0);
    world.change((w) => {
      w.tokens[CLOUD] = [{ login: "octo-dev", token: TOKENS.ci }];
    });
    const s1 = recorder();
    assert.equal((await applyNow(a.id, label("#62", "docs"))).done.length, 1);
    assert.equal((await applyNow(a.id, label("#61", "docs"))).done.length, 1);
    assert.equal(s1().filter((c) => c.op === "Viewer").length, 1, "once in the process: the variable's token is one login's");
    const s2 = recorder();
    const r = await applyNow(b.id, label("#62", "docs"));
    assert.equal(r.done.length, 0, JSON.stringify(r));
    assert.match(r.failed[0].why, /gh goes as octo-dev on octo\.ghe\.com now/);
    assert.ok(s2().some((c) => c.op === "Viewer" && c.host === CLOUD), "asked on that host");
    assert.deepEqual(mutations(s2()), []);
  } finally {
    clearVars();
  }
});

// ---- 2. a project of a variable that this process has not ----

test("a $GH_TOKEN project in a process without GH_TOKEN: nothing read or sent, not taken over, said with both ways out", async () => {
  setup((w) => {
    w.scopes = ["repo", "project"];
    // gh keeps hubot (active); monalisa's token is only in GH_TOKEN, in one terminal.
    w.accounts = { "github.com": [{ login: "hubot", token: TOKENS.hubot, active: true }] };
    w.tokens = { "github.com": [{ login: "monalisa", token: TOKENS.ci }] };
  });
  process.env.GH_TOKEN = TOKENS.ci;
  const id = new Projects().add(parseSpec(["octo-org/app"]), await defaultAccount("github.com")).id;
  const read = cli("sync", id);
  assert.equal(read.status, 0, read.stderr);
  assert.equal(accountWord(new Projects().get(id)), "monalisa ($GH_TOKEN)");

  // The page's process: no GH_TOKEN.
  clearVars();
  const since = recorder();
  const r = await sync(new Projects().get(id), { projects: new Projects() });
  assert.equal(r.error?.kind, "auth");
  assert.match(r.error.message, /goes as monalisa by \$GH_TOKEN on github\.com, and GH_TOKEN is not set in this process: nothing was read or sent\. Start the page from a shell where GH_TOKEN is set .* or open the project --as one of gh's logins/);
  assert.deepEqual(r.error.who, { host: "github.com", login: "monalisa", source: "GH_TOKEN", absent: true });
  assert.equal(accountWord(new Projects().get(id)), "monalisa ($GH_TOKEN)", "not taken over");
  // What was read in the terminal is still shown, with the error.
  const shown = loadSnapshot(new Projects().get(id));
  assert.ok(Object.keys(shown.items).length > 0);
  assert.equal(shown.error.who.absent, true);
  const a = await applyNow(id, label("#62", "docs"));
  assert.equal(a.done.length, 0);
  assert.match(a.failed[0].why, /GH_TOKEN is not set in this process/);
  assert.deepEqual(since().filter((c) => c.graphql || c.unauthenticated), [], "no request went: neither as hubot nor with no token");

  // The terminal (GH_TOKEN set) still goes as monalisa, by the variable.
  process.env.GH_TOKEN = TOKENS.ci;
  const s2 = recorder();
  const b = cliIn(JSON.stringify(label("#62", "docs")), "apply", id, "-");
  assert.equal(b.status, 0, b.stderr + b.stdout);
  assert.deepEqual(mutations(s2()).map((c) => [c.as, c.tokenVar]), [["monalisa", "GH_TOKEN"]]);
  clearVars();
});

test("a $GH_TOKEN project read by a process without GH_TOKEN, gh logged in only on another host: no request goes with no token", async () => {
  setup((w) => {
    w.scopes = ["repo", "project"];
    w.accounts = { [GHE]: [{ login: "octo-admin", token: TOKENS.admin, active: true }] };
    w.tokens = { "github.com": [{ login: "monalisa", token: TOKENS.ci }] };
    hostWorld(w, GHE, "octo-admin");
  });
  process.env.GH_TOKEN = TOKENS.ci;
  const acct = await defaultAccount("github.com");
  clearVars();
  const projects = new Projects();
  const e = projects.add(parseSpec(["octo-org/app"]), acct);
  const since = recorder();
  const r = await sync(e, { projects });
  assert.equal(r.error?.who?.absent, true);
  assert.deepEqual(since().filter((c) => c.unauthenticated || c.graphql), []);
});

test("only the variable it was opened from goes with the project; open without --as looks again (another name for it, or a login gh keeps)", async () => {
  setup((w) => {
    w.scopes = ["repo", "project"];
    w.accounts = { "github.com": [{ login: "hubot", token: TOKENS.hubot, active: true }] };
    w.tokens = { "github.com": [{ login: "monalisa", token: TOKENS.ci }, { login: "octocat", token: TOKENS.ciHubot }] };
  });
  const port = String(++ports);
  try {
    // Opened where only GITHUB_TOKEN is set.
    process.env.GITHUB_TOKEN = TOKENS.ci;
    const first = cli("open", "octo-org/app", "--port", port);
    assert.equal(first.status, 0, first.stderr);
    const id = JSON.parse(first.stdout).id;
    assert.equal(accountWord(new Projects().get(id)), "monalisa ($GITHUB_TOKEN)");
    // A process that has both: GH_TOKEN (another login's, which gh would take first) is not passed on.
    process.env.GH_TOKEN = TOKENS.ciHubot;
    const s1 = recorder();
    assert.equal((await applyNow(id, label("#62", "docs"))).done.length, 1);
    assert.deepEqual(mutations(s1()).map((c) => [c.as, c.tokenVar]), [["monalisa", "GITHUB_TOKEN"]]);
    // The variable renamed: open again without --as takes the new name (the same login: nothing read again).
    clearVars();
    process.env.GH_TOKEN = TOKENS.ci;
    const renamed = cli("open", "octo-org/app", "--port", port);
    assert.equal(renamed.status, 0, renamed.stderr);
    assert.equal(JSON.parse(renamed.stdout).account, undefined);
    assert.equal(accountWord(new Projects().get(id)), "monalisa ($GH_TOKEN)");
    // No variable now: open without --as goes as the login gh keeps, and says so.
    clearVars();
    const kept = cli("open", "octo-org/app", "--port", port);
    assert.equal(kept.status, 0, kept.stderr);
    assert.match(JSON.parse(kept.stdout).account, /goes as hubot on github\.com from now on \(it went as monalisa \(\$GH_TOKEN\)\)/);
    assert.equal(accountWord(new Projects().get(id)), "hubot");
    assert.doesNotMatch(homeText(), /fakeCi|fakeToken/);
  } finally {
    clearVars();
    cli("stop");
  }
});

// ---- 3. only an answer of this read says who the viewer is ----

test("a read that heard no viewer (its repos all not found) does not vouch for the login: the next change of the host asks who it is", async () => {
  const world = setup((w) => {
    w.scopes = ["repo", "project"];
    w.accounts = {};
    w.tokens = { "github.com": [{ login: "monalisa", token: TOKENS.ci }, { login: "hubot", token: TOKENS.ciHubot }] };
    w.repos["octo-org/extra"] = JSON.parse(JSON.stringify(w.repos["octo-org/web"]));
  });
  const projects = new Projects();
  const viaGh = { login: "monalisa", via: "gh", source: "GH_TOKEN" };
  const x = projects.add(parseSpec(["octo-org/web", "octo-org/extra"]), viaGh);
  const z = projects.add(parseSpec(["octo-org/app"]), viaGh);
  // Read earlier in a terminal whose GH_TOKEN is monalisa's.
  process.env.GH_TOKEN = TOKENS.ci;
  for (const e of [x, z]) assert.equal(cli("sync", e.id).status, 0);
  // This process has hubot's token; hubot cannot see web or extra.
  process.env.GH_TOKEN = TOKENS.ciHubot;
  try {
    world.change((w) => {
      delete w.repos["octo-org/web"];
      delete w.repos["octo-org/extra"];
    });
    const rx = await sync(projects.get(x.id), { projects });
    assert.ok(rx.syncedAt && !rx.account);
    const since = recorder();
    const a = await applyNow(z.id, label("#62", "docs"));
    assert.equal(a.done.length, 0, JSON.stringify(a));
    assert.match(a.failed[0].why, /gh goes as hubot on github\.com now, and this project was read as monalisa/);
    assert.ok(since().some((c) => c.op === "Viewer"));
    assert.deepEqual(mutations(since()), []);
  } finally {
    clearVars();
  }
});

// ---- 4. gh is asked with GH_HOST set to the host ----

test("a host other than github.com with only a variable: gh lists it only when GH_HOST names it, and the project is opened as it", async () => {
  setup((w) => {
    w.scopes = ["repo", "project"];
    w.accounts = {};
    w.tokens = { [GHE]: [{ login: "octo-admin", token: TOKENS.admin }], [CLOUD]: [{ login: "octo-dev", token: TOKENS.ci }] };
    hostWorld(w, GHE, "octo-admin");
    hostWorld(w, CLOUD, "octo-dev");
  });
  const status = (env) => {
    const r = spawnSync(process.execPath, [FAKE, "auth", "status", "--json", "hosts", "--hostname", env.host], { env: { ...process.env, ...env.vars }, encoding: "utf8" });
    return JSON.parse(r.stdout).hosts;
  };
  // The fake gh as measured: not listed without GH_HOST, listed with it.
  assert.deepEqual(status({ host: GHE, vars: { GH_ENTERPRISE_TOKEN: TOKENS.admin } }), {});
  assert.equal(status({ host: GHE, vars: { GH_ENTERPRISE_TOKEN: TOKENS.admin, GH_HOST: GHE } })[GHE][0].login, "octo-admin");
  assert.deepEqual(status({ host: CLOUD, vars: { GH_TOKEN: TOKENS.ci } }), {});
  // tome-project asks with GH_HOST: opened as gh's own there.
  process.env.GH_ENTERPRISE_TOKEN = TOKENS.admin;
  process.env.GH_TOKEN = TOKENS.ci;
  try {
    assert.deepEqual(await defaultAccount(GHE), { login: "octo-admin", via: "gh", source: "GH_ENTERPRISE_TOKEN" });
    assert.deepEqual(await defaultAccount(CLOUD), { login: "octo-dev", via: "gh", source: "GH_TOKEN" });
    const projects = new Projects();
    const e = projects.add(parseSpec([`${GHE}/octo-org/app`]), await defaultAccount(GHE));
    assert.ok((await sync(e, { projects })).syncedAt);
    assert.equal(loadSnapshot(projects.get(e.id)).viewer, "octo-admin");
  } finally {
    clearVars();
  }
});

test("a variable's token gh could not ask with: GitHub not taking it, and a host not reached, are told apart", async () => {
  setup((w) => {
    w.accounts = {};
    w.tokens = {};
  });
  process.env.GH_TOKEN = TOKENS.revoked;
  process.env.GH_ENTERPRISE_TOKEN = TOKENS.revoked;
  try {
    await assert.rejects(defaultAccount("github.com"), (e) => e.kind === "auth" && /GitHub does not take the token in \$GH_TOKEN/.test(e.message) && e.detail.rejected === true && e.fix === null);
    // A host with no GitHub at it (the fake: no such host).
    await assert.rejects(defaultAccount(GHE), (e) => e.kind === "gh" && e.message === `gh could not reach ${GHE} to ask whose token is in $GH_ENTERPRISE_TOKEN: nothing was sent. Try again when it can be reached.`);
  } finally {
    clearVars();
  }
});

// ---- 5. an error of the login newly opened is kept ----

test("opened --as a login whose first read fails before it begins: the error is kept for that login, and the page's looks do not start it again", async () => {
  setup((w) => {
    w.accounts = { "github.com": [{ login: "monalisa", token: TOKENS.monalisa, active: true }], [GHE]: [{ login: "octo-admin", token: TOKENS.admin, active: true }, { login: "octo-dev", token: TOKENS.dev }] };
    hostWorld(w, GHE, "octo-admin", ["octo-admin", "octo-dev"]);
  });
  // gh gives octo-dev's token with a NUL in it: never used.
  process.env.TOME_PROJECT_GH = wrapper("nul-for-octo-dev", `if (args[0] === "auth" && args[1] === "token" && args.includes("octo-dev")) { log({ auth: "token", user: "octo-dev", wrapper: true }); process.stdout.write("ghe_madeUp\\u0000Part\\n"); process.exit(0); }`);
  try {
    const projects = new Projects();
    const spec = parseSpec([`${GHE}/octo-org/app`]);
    const e = projects.add(spec, { login: "octo-admin" });
    assert.ok((await sync(e, { projects })).syncedAt);
    // A day and more later (the capabilities answer is old): opened --as octo-dev.
    const hostsFile = path.join(homeDir(), "hosts.json");
    const hosts = JSON.parse(fs.readFileSync(hostsFile, "utf8"));
    hosts[GHE].at = new Date(Date.now() - 2 * 864e5).toISOString();
    fs.writeFileSync(hostsFile, JSON.stringify(hosts));
    projects.add(spec, { login: "octo-dev" });
    const r = await sync(projects.get(e.id), { projects });
    assert.equal(r.error?.kind, "auth");
    const shown = loadSnapshot(projects.get(e.id));
    assert.equal(shown.error?.kind, "auth", "kept, for open and the page to say");
    assert.equal(shown.error.who.login, "octo-dev");
    assert.equal(shown.viewer, "octo-dev");
    assert.deepEqual(shown.items, {}, "nothing of octo-admin's read");
    const ctx = { projects };
    const since = recorder();
    for (let k = 0; k < 3; k++) {
      const p = json(await handle(ctx, req("GET", `/api/project?id=${e.id}`)));
      assert.equal(p.error?.who?.login, "octo-dev");
      await new Promise((ok) => setTimeout(ok, 200));
    }
    assert.equal(since().filter((c) => c.auth === "token" && c.user === "octo-dev").length, 0, "not started again at each look");
  } finally {
    process.env.TOME_PROJECT_GH = FAKE;
  }
});

test("a project opened before logins were kept, gh switched since, whose first read as gh's login now fails: the error is that login's, and kept", async () => {
  const world = setup((w) => {
    w.accounts = { "github.com": [{ login: "monalisa", token: TOKENS.monalisa, active: true }], [GHE]: [{ login: "octo-admin", token: TOKENS.admin, active: true }, { login: "octo-dev", token: TOKENS.dev }] };
    hostWorld(w, GHE, "octo-admin", ["octo-admin", "octo-dev"]);
  });
  process.env.TOME_PROJECT_GH = wrapper("nul-for-octo-dev-2", `if (args[0] === "auth" && args[1] === "token" && args.includes("octo-dev")) { process.stdout.write("ghe_madeUp\\u0000Part\\n"); process.exit(0); }`);
  try {
    const projects = new Projects();
    const spec = parseSpec([`${GHE}/octo-org/app`]);
    const e = projects.add(spec, { login: "octo-admin" });
    assert.ok((await sync(e, { projects })).syncedAt);
    // As one opened before: no login kept. The capabilities answer is old, and gh is switched to octo-dev.
    projects.update(e.id, { login: undefined });
    const hostsFile = path.join(homeDir(), "hosts.json");
    const hosts = JSON.parse(fs.readFileSync(hostsFile, "utf8"));
    hosts[GHE].at = new Date(Date.now() - 2 * 864e5).toISOString();
    fs.writeFileSync(hostsFile, JSON.stringify(hosts));
    world.change((w) => {
      for (const a of w.accounts[GHE]) a.active = a.login === "octo-dev";
    });
    const r = await sync(projects.get(e.id), { projects });
    assert.equal(r.error?.kind, "auth", JSON.stringify(r));
    assert.equal(new Projects().get(e.id).login, "octo-dev");
    const shown = loadSnapshot(projects.get(e.id));
    assert.equal(shown.error?.who?.login, "octo-dev", "kept for octo-dev");
    assert.deepEqual(shown.items, {});
  } finally {
    process.env.TOME_PROJECT_GH = FAKE;
  }
});

// ---- 6. Undo goes as the login the change was made as ----

test("a comment sent as monalisa, the project --as hubot since: Undo does not delete it as hubot, and says who sent it", async () => {
  const world = setup(twoLogins);
  const projects = new Projects();
  const spec = parseSpec(["octo-org/app"]);
  const e = projects.add(spec);
  assert.ok((await sync(e, { projects })).syncedAt);
  const r = await applyNow(e.id, { for: "chat", ops: [{ do: "comment", item: "#62", body: "Looked at it." }] });
  const pid = r.waiting[0].proposal;
  const ctx = {};
  const list = json(await handle(ctx, req("GET", `/api/project?id=${e.id}`))).proposals.list;
  await handle(ctx, req("POST", `/api/proposals/send?id=${e.id}`, { picks: [{ id: pid, rev: list.find((p) => p.id === pid).rev }] }));
  await Promise.all([...(ctx.sending ?? [])]);
  const made = new Changes(e.id).load().list.find((c) => c.proposal === pid);
  assert.deepEqual(made.as, { login: "monalisa" });
  // A label set as monalisa too.
  const l = await applyNow(e.id, label("#61", "docs"));
  const labelled = new Changes(e.id).get(l.done[0].change);
  assert.deepEqual(labelled.as, { login: "monalisa" });

  projects.add(spec, { login: await checkLogin("github.com", "hubot") });
  assert.ok((await sync(projects.get(e.id), { projects })).syncedAt);
  const since = recorder();
  for (const c of [made, labelled]) {
    const u = await undo(projects.get(e.id), loadSnapshot(projects.get(e.id)), c.id);
    assert.equal(u.code, "account", JSON.stringify(u));
    assert.equal(u.refused, `${c.id} was made as monalisa, and the project goes as hubot now: not put back. Open the project as monalisa again to put it back, or put it back on GitHub.`);
    assert.deepEqual([u.was, u.now], ["monalisa", "hubot"]);
  }
  assert.deepEqual(mutations(since()), []);
  assert.equal(world.get().repos["octo-org/app"].issues.find((i) => i.number === 62).thread.at(-1).body, "Looked at it.");
  // As monalisa again: put back, and the undo is kept as made by monalisa.
  projects.add(spec, { login: "monalisa" });
  assert.ok((await sync(projects.get(e.id), { projects })).syncedAt);
  const u = await undo(projects.get(e.id), loadSnapshot(projects.get(e.id)), labelled.id);
  assert.equal(u.undone, labelled.id, JSON.stringify(u));
  assert.deepEqual(new Changes(e.id).get(u.change).as, { login: "monalisa" });
});

// ---- 7. the take-over looks at projects.json under its lock ----

test("open --as monalisa lands while the page reads a $GH_TOKEN project as hubot's token: the take-over leaves the person's choice, and the read is void", async () => {
  setup((w) => {
    w.scopes = ["repo", "project"];
    w.accounts = { "github.com": [{ login: "monalisa", token: TOKENS.monalisa, active: true }, { login: "hubot", token: TOKENS.hubot }] };
    w.tokens = { "github.com": [{ login: "monalisa", token: TOKENS.ci }, { login: "hubot", token: TOKENS.ciHubot }] };
  });
  const projects = new Projects();
  const e = projects.add(parseSpec(["octo-org/app"]), { login: "monalisa", via: "gh", source: "GH_TOKEN" });
  process.env.TOME_PROJECT_GH = wrapper(
    "racing-open",
    `const flag = process.env.TOME_PROJECT_HOME + "/raced";
if (args[1] === "graphql" && /RepoItems/.test(String(input)) && !fs.existsSync(flag)) {
  fs.writeFileSync(flag, "1");
  const { Projects, parseSpec } = await import(${JSON.stringify(path.join(scripts, "store.mjs"))});
  new Projects().add(parseSpec(["octo-org/app"]), { login: "monalisa" });
}`,
  );
  process.env.GH_TOKEN = TOKENS.ciHubot;
  try {
    const r = await sync(projects.get(e.id), { projects });
    assert.equal(r.stale, true, JSON.stringify(r));
    const now = new Projects().get(e.id);
    assert.deepEqual([now.login, now.via, now.source], ["monalisa", undefined, undefined], "as open --as left it");
    assert.notEqual(readAs(loadSnapshot(e.id)), "hubot", "nothing read as hubot was kept");
  } finally {
    process.env.TOME_PROJECT_GH = FAKE;
    clearVars();
  }
});

test("open --as another lands while a read of a login gh keeps is on its way: what was read is not kept", async () => {
  setup(twoLogins);
  const projects = new Projects();
  const e = projects.add(parseSpec(["octo-org/app"]), { login: "monalisa" });
  process.env.TOME_PROJECT_GH = wrapper(
    "racing-as",
    `const flag = process.env.TOME_PROJECT_HOME + "/raced";
if (args[1] === "graphql" && /RepoItems/.test(String(input)) && !fs.existsSync(flag)) {
  fs.writeFileSync(flag, "1");
  const { Projects, parseSpec } = await import(${JSON.stringify(path.join(scripts, "store.mjs"))});
  new Projects().add(parseSpec(["octo-org/app"]), { login: "hubot" });
}`,
  );
  try {
    const r = await sync(projects.get(e.id), { projects });
    assert.equal(r.stale, true, JSON.stringify(r));
    const raw = loadSnapshot(e.id);
    assert.equal(raw.syncedAt, null, "monalisa's read was not saved");
    assert.deepEqual(raw.items, {});
  } finally {
    process.env.TOME_PROJECT_GH = FAKE;
  }
});

// ---- 8. another login's rate ----

test("monalisa's low rate does not stop hubot's first read", async () => {
  setup((w) => {
    twoLogins(w);
    w.rate.remaining = 240;
  });
  const projects = new Projects();
  const spec = parseSpec(["octo-org/app"]);
  const e = projects.add(spec);
  assert.ok((await sync(e, { projects })).syncedAt);
  assert.equal((await sync(projects.get(e.id), { projects })).skipped, "rate", "monalisa's own read waits");
  projects.add(spec, { login: await checkLogin("github.com", "hubot") });
  const r = await sync(projects.get(e.id), { projects });
  assert.ok(r.syncedAt, JSON.stringify(r));
  const shown = loadSnapshot(projects.get(e.id));
  assert.equal(shown.viewer, "hubot");
  assert.ok(Object.keys(shown.items).length > 0);
});

// ---- 9. a variable's token GitHub does not take ----

test("a $GH_TOKEN project whose token GitHub no longer takes: said so, not gh auth login", async () => {
  setup((w) => {
    w.scopes = ["repo", "project"];
    w.accounts = {};
    w.tokens = { "github.com": [{ login: "monalisa", token: TOKENS.ci }] };
  });
  const projects = new Projects();
  const e = projects.add(parseSpec(["octo-org/app"]), { login: "monalisa", via: "gh", source: "GH_TOKEN" });
  process.env.GH_TOKEN = TOKENS.revoked;
  try {
    const r = await sync(e, { projects });
    assert.equal(r.error.kind, "auth");
    assert.equal(r.error.fix, null);
    assert.equal(r.error.message, "GitHub does not take the token in $GH_TOKEN: set it to a good token, or unset it and log gh in. Nothing was sent.");
    assert.deepEqual(r.error.who, { host: "github.com", source: "GH_TOKEN", rejected: true });
    assert.doesNotMatch(homeText(), /fakeRevoked/);
  } finally {
    clearVars();
  }
});

// ---- 10. gh that could not be started ----

test("gh that could not be started: one fixed sentence, none of what Node said (it may hold the environment or the words)", async () => {
  setup();
  // Its words refused by Node (a NUL): thrown before anything starts.
  await assert.rejects(
    gh.as({ host: "github.com", login: "monalisa", caps: null }, () => gh.run(["api", "graphql", "-f", "query=secretWords\u0000part"])),
    (e) => e.kind === "nogh" && e.message === "gh could not be started (its command or its environment was refused): nothing was sent.",
  );
  // A gh that is not executable: its code only, not its path.
  const file = path.join(tmp, "not-executable-gh");
  fs.writeFileSync(file, "#!/bin/sh\nexit 0\n", { mode: 0o644 });
  process.env.TOME_PROJECT_GH = file;
  try {
    await assert.rejects(gh.run(["auth", "status"], { bare: true }), (e) => e.kind === "nogh" && e.message === "gh could not be started (EACCES): nothing was sent." && !e.message.includes(tmp));
  } finally {
    process.env.TOME_PROJECT_GH = FAKE;
  }
});

// ---- 11. gh 2.40 to 2.80 ----

test("gh 2.40 to 2.80 (no auth status --json, auth token --user works): gh's own without --as, --as refused, a login kept before still goes as it", async () => {
  setup((w) => {
    twoLogins(w);
    w.oldGh = "2.80";
  });
  assert.deepEqual(await defaultAccount("github.com"), { login: "monalisa", via: "gh", source: null });
  await assert.rejects(checkLogin("github.com", "hubot"), (e) => e.kind === "nogh" && /--as needs gh 2\.81\.0 or newer/.test(e.message));
  // A project kept as hubot (opened --as on a newer gh): its token comes with gh auth token --user.
  const projects = new Projects();
  const e = projects.add(parseSpec(["octo-org/app"]), { login: "hubot" });
  const since = recorder();
  assert.ok((await sync(e, { projects })).syncedAt);
  assert.ok(since().filter((c) => c.graphql).every((c) => c.as === "hubot"));
  assert.ok(since().some((c) => c.auth === "token" && c.user === "hubot"));
  // Older than 2.40: no gh auth token --user either, and it says what to update to.
  setup((w) => {
    twoLogins(w);
    w.oldGh = "2.39";
  });
  const p2 = new Projects();
  const e2 = p2.add(parseSpec(["octo-org/app"]), { login: "hubot" });
  const r = await sync(e2, { projects: p2 });
  assert.equal(r.error?.kind, "nogh");
  assert.match(r.error.message, /update gh to 2\.81\.0 or newer/);
});
