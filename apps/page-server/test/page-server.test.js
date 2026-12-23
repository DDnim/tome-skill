// The page server every tome skill shares (shared/page-server.mjs): each
// skill's copy is the source, no skill keeps a server of its own, the
// server starts, is found again, says how it is, and stops; and shared, it
// lets in only the tailnet with the key.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../..");
const SOURCE = path.join(repo, "shared/page-server.mjs");
const SCRIPTS = {
  "tome-board": "board.mjs",
  "tome-md": "md.mjs",
  "tome-design": "design.mjs",
  "tome-slides": "slides.mjs",
  "tome-pipeline": "pipeline.mjs",
  "tome-etl": "etl.mjs",
  "tome-streamlit": "app.mjs",
  "tome-video": "video.mjs",
  "tome-sheet": "sheet.mjs",
  "tome-game": "game.mjs",
  "tome-project": "project.mjs",
  "tome-studio-abstract": "studio.mjs",
  "tome-novel": "studio.mjs",
  "tome-feed": "feed.mjs",
};

process.env.TOME_ECHO_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-echo-home-")));
const { shell, handle } = await import("./fixture/echo.mjs");
const { PageServer, refuse, admit, isTailnet, tailnetAddress, SHARE_PARAM, queueOf, worksOf } = await import(SOURCE);
after(() => shell.stop());

test("every skill's page-server.mjs is the shared one (run scripts/sync-shared.mjs after changing it)", () => {
  const source = fs.readFileSync(SOURCE);
  const skills = fs.readdirSync(path.join(repo, "skills")).filter((d) => d.startsWith("tome-"));
  assert.deepEqual(skills.sort(), Object.keys(SCRIPTS).sort(), "a skill this test does not know");
  for (const skill of skills) {
    const copy = path.join(repo, "skills", skill, "scripts/page-server.mjs");
    assert.ok(fs.existsSync(copy), `${skill}: no page-server.mjs`);
    assert.ok(fs.readFileSync(copy).equals(source), `${skill}: its page-server.mjs is not shared/page-server.mjs`);
  }
  const r = spawnSync(process.execPath, [path.join(repo, "scripts/sync-shared.mjs"), "--check"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout);
});

test("no skill keeps a server of its own", () => {
  for (const [skill, file] of Object.entries(SCRIPTS)) {
    const src = fs.readFileSync(path.join(repo, "skills", skill, "scripts", file), "utf8");
    assert.match(src, /^import \{[^}]*\bPageServer\b[^}]*\} from "\.\/page-server\.mjs";$/m, `${skill}: imports the shared server`);
    assert.match(src, /const no = refuse\(req, \{ write: WRITE_HEADER[^}]*\}\);\n\s*if \(no\) return text\(403, no\);/, `${skill}: its handle refuses as the others do`);
    for (const own of [/\bhttp\.createServer\(\);\n\s*server\.once\("error"/, /async function ping\(/, /const stateFile = /, /async function ensure\(/, /"127\\\.0\\\.0\\\.1\|localhost\)/, /process\.on\("SIGTERM", bye\)/]) {
      assert.doesNotMatch(src, own, `${skill}: ${own}`);
    }
    assert.match(src, /if \(command === "status"/, `${skill}: status`);
    assert.match(src, /if \(command === "share"\) return print\(await shell(Of\(vault\))?\.share\(!flags\.has\("off"\), port\)\);/, `${skill}: share`);
    assert.match(src, /\["--all", ("--resume", )?"--off",/, `${skill}: --off`);
    assert.match(src, /print\(shell\.phone\(state, /, `${skill}: open prints the tailnet's link`);
    assert.match(src, /if \(route === "GET \/api\/queue"\) return json\(200, queueOf\(/, `${skill}: answers GET /api/queue`);
  }
});

test("the queue: sent and not taken, the oldest first, read only", () => {
  const say = (from, extra = {}) => ({ messages: [{ from: "user", text: "a" }, ...(from === "agent" ? [{ from: "agent", text: "b" }] : [])], sent: null, taken: null, ...extra });
  const threads = [
    say("user"), // pending: kept, not sent
    say("user", { sent: "2026-12-09T05:00:02Z" }), // queued
    say("user", { sent: "2026-12-09T05:00:01Z", batch: "b" }), // queued, sent earlier
    say("user", { sent: "2026-12-09T04:00:00Z", taken: "2026-12-09T04:00:01Z" }), // taken
    say("agent", { sent: "2026-12-09T03:00:00Z" }), // answered
    say("user", { sent: "2026-12-09T02:00:00Z", resolved: true }), // closed
  ];
  const before = JSON.stringify(threads);
  assert.deepEqual(queueOf([{ id: "a1", root: "/x/Flow", title: "Flow", threads, listening: false }, { id: "b2", root: "/x/Empty", threads: [], listening: 1, arg: "Empty" }]), {
    docs: [
      { id: "a1", root: "/x/Flow", title: "Flow", arg: "/x/Flow", queued: 2, since: "2026-12-09T05:00:01Z", listening: false },
      { id: "b2", root: "/x/Empty", title: "", arg: "Empty", queued: 0, since: null, listening: true },
    ],
  });
  assert.equal(JSON.stringify(threads), before);
});

const req = (headers, method = "GET", p = "/api/x") => ({ method, path: p, headers, query: new URLSearchParams(), body: Buffer.alloc(0) });

test("only this machine by name, the page's own origin, and writes with the skill's header", () => {
  const o = { write: "x-tome-echo" };
  assert.equal(refuse(req({ host: "127.0.0.1:4750" }), o), null);
  assert.equal(refuse(req({ host: "localhost:9999", origin: "http://localhost:9999" }), o), null);
  for (const host of [undefined, "evil.example:4750", "127.0.0.1.evil.example:4750", "evil.localhost:4750", "127.0.0.1", "100.65.1.2:4750"]) {
    assert.equal(refuse(req({ host }), o), "Host not allowed", String(host));
  }
  assert.equal(refuse(req({ host: "127.0.0.1:4750", origin: "http://evil.example" }), o), "Origin not allowed");
  assert.equal(refuse(req({ host: "127.0.0.1:4750", origin: "http://localhost:4750" }), o), "Origin not allowed");
  assert.equal(refuse(req({ host: "127.0.0.1:4750", "sec-fetch-site": "cross-site" }), o), "not from the page");
  assert.equal(refuse(req({ host: "127.0.0.1:4750", "sec-fetch-site": "cross-site" }, "GET", "/page.js"), o), null);
  assert.equal(refuse(req({ host: "127.0.0.1:4750", "sec-fetch-site": "cross-site" }, "GET", "/o/x"), { ...o, paths: ["/api/", "/o/"], page: "the board page" }), "not from the board page");
  assert.equal(refuse(req({ host: "127.0.0.1:4750" }, "POST"), o), "not from the page");
  assert.equal(refuse(req({ host: "127.0.0.1:4750", "x-tome-echo": "1" }, "POST"), o), null);
  // Shared: its Tailscale address too, with the same rules.
  const shared = (headers, method) => ({ ...req(headers, method), hosts: ["100.65.1.2"] });
  assert.equal(refuse(shared({ host: "100.65.1.2:4750", origin: "http://100.65.1.2:4750" }), o), null);
  assert.equal(refuse(shared({ host: "100.65.1.2:4750", origin: "http://100.65.1.2:4750", "x-tome-echo": "1" }, "POST"), o), null);
  assert.equal(refuse(shared({ host: "100.65.1.2:4750" }, "POST"), o), "not from the page");
  assert.equal(refuse(shared({ host: "100.65.1.2:4750", origin: "http://127.0.0.1:4750" }), o), "Origin not allowed");
  assert.equal(refuse(shared({ host: "100x65x1x2:4750" }), o), "Host not allowed");
  assert.equal(refuse(shared({ host: "192.168.1.5:4750" }), o), "Host not allowed");
});

test("the Tailscale address: 100.64.0.0/10, IPv4, not internal", () => {
  for (const a of ["100.64.0.1", "100.101.102.103", "100.127.255.254", "::ffff:100.98.20.6"]) assert.ok(isTailnet(a), a);
  for (const a of ["100.63.0.1", "100.128.0.1", "10.0.0.1", "192.168.1.5", "127.0.0.1", "::1", "fd7a:115c:a1e0::1", undefined, "1100.65.1.1"]) assert.ok(!isTailnet(a), String(a));
  const nets = { lo0: [{ family: "IPv4", internal: true, address: "127.0.0.1" }], en0: [{ family: "IPv4", internal: false, address: "192.168.1.5" }], utun4: [{ family: "IPv6", internal: false, address: "fd7a:115c:a1e0::1" }, { family: "IPv4", internal: false, address: "100.101.102.103" }] };
  assert.equal(tailnetAddress(nets), "100.101.102.103");
  assert.equal(tailnetAddress({ en0: nets.en0 }), null);
});

test("the door on the Tailscale address: only the tailnet, and only with the key (in the link once, then a cookie)", () => {
  const door = { key: "k".repeat(24), cookieName: "tome-echo-main" };
  const ask = (o) => admit({ remote: "100.98.20.6", method: "GET", url: "/", ...o }, door);
  // Not from the tailnet: no, even with the key.
  assert.equal(admit({ remote: "192.168.1.9", method: "GET", url: `/?${SHARE_PARAM}=${door.key}` }, door).status, 403);
  assert.equal(admit({ remote: "127.0.0.1", method: "GET", url: "/", cookie: `tome-echo-main=${door.key}` }, door).status, 403);
  // No key, a wrong one, another page's cookie: no.
  assert.equal(ask({}).status, 403);
  assert.equal(ask({ url: `/d/x?${SHARE_PARAM}=wrong` }).status, 403);
  assert.equal(ask({ cookie: `tome-md-main=${door.key}` }).status, 403);
  assert.equal(ask({ cookie: `tome-echo-main=${door.key.slice(1)}x` }).status, 403);
  // The link: the key kept as a cookie, the same address opened again without it.
  const link = ask({ url: `/d/x?b=a%20b&${SHARE_PARAM}=${door.key}` });
  assert.equal(link.status, 303);
  assert.equal(link.headers.Location, "/d/x?b=a+b");
  assert.equal(link.headers["Set-Cookie"], `tome-echo-main=${door.key}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000`);
  // A write never takes the key from the link.
  assert.equal(ask({ method: "POST", url: `/api/x?${SHARE_PARAM}=${door.key}` }).status, 403);
  // The cookie lets everything in (the page's own rules come after).
  assert.deepEqual(ask({ cookie: `a=1; tome-echo-main=${door.key}` }), { pass: true });
  assert.deepEqual(ask({ method: "POST", url: "/api/x", cookie: `tome-echo-main=${door.key}` }), { pass: true });
});

test("open's link from the tailnet: the same page and its query, at the Tailscale address, with the key", () => {
  const state = { tailscale: `http://100.101.102.103:4750/?${SHARE_PARAM}=abc` };
  assert.deepEqual(shell.phone(state, { url: "http://127.0.0.1:4750/d/1?b=x", pid: 1 }), { url: "http://127.0.0.1:4750/d/1?b=x", tailscale: `http://100.101.102.103:4750/d/1?b=x&${SHARE_PARAM}=abc`, pid: 1 });
  assert.deepEqual(shell.phone({}, { url: "http://127.0.0.1:4750/" }), { url: "http://127.0.0.1:4750/" });
});

function ask(port, { method = "GET", path: p = "/", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: "127.0.0.1", port, method, path: p, headers: { host: `127.0.0.1:${port}`, ...headers } }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString("utf8") }));
    });
    r.on("error", reject);
    r.end(body);
  });
}

test("started once, found again, noted, answering with the page's headers, and stopped", async () => {
  assert.deepEqual(await shell.status(), { running: false, kind: "echo", root: shell.home, state: shell.stateFile, log: shell.logFile, share: false, opened: undefined });
  const first = await shell.ensure(0);
  assert.equal(first.reused, false);
  const note = JSON.parse(fs.readFileSync(shell.stateFile, "utf8"));
  assert.deepEqual(Object.keys(note), ["pid", "url", "port", "root", "kind", "startedAt", "home", "script", "log", "build"]);
  assert.equal(note.url, `http://127.0.0.1:${note.port}/`);
  assert.equal(note.kind, "echo");
  assert.equal(note.root, process.env.TOME_ECHO_HOME);
  assert.equal(note.build, shell.build());
  assert.equal(fs.statSync(shell.stateFile).mode & 0o777, 0o600);

  const again = await shell.ensure(0);
  assert.equal(again.reused, true);
  assert.equal(again.pid, first.pid);
  const st = await shell.status((url) => [{ url }]);
  assert.equal(st.running, true);
  assert.equal(st.port, note.port);
  assert.deepEqual(st.opened, [{ url: note.url }]);

  const page = await ask(note.port, { path: "/d/x" });
  assert.equal(page.status, 200);
  assert.equal(page.text, "GET /d/x 0");
  assert.equal(page.headers["content-security-policy"], "default-src 'self'");
  assert.equal(page.headers["x-frame-options"], "DENY");
  assert.equal(page.headers["x-content-type-options"], "nosniff");
  assert.equal((await ask(note.port, { headers: { host: `evil.example:${note.port}` } })).status, 403);
  assert.equal((await ask(note.port, { method: "POST", path: "/api/x", body: "hi" })).status, 403);
  assert.equal((await ask(note.port, { method: "POST", path: "/api/x", headers: { "x-tome-echo": "1" }, body: "hi" })).text, "POST /api/x 2");
  assert.equal((await ask(note.port, { path: "/%00" })).status, 400);

  assert.deepEqual(await shell.stop(), { stopped: true, pid: first.pid });
  assert.equal(fs.existsSync(shell.stateFile), false);
  assert.equal((await shell.status()).running, false);
  assert.deepEqual(await shell.stop(), { stopped: false, note: "it was not running" });
});

test("another build: replaced, unless replace is false (a copy that must not take the page over)", async () => {
  const first = await shell.ensure(0);
  try {
    const copy = new PageServer({ name: "tome-echo", kind: "echo", script: shell.script, home: () => process.env.TOME_ECHO_HOME, build: () => "b2", replace: false });
    assert.deepEqual([(await copy.ensure(0)).pid, (await copy.ensure(0)).reused], [first.pid, true]);
    const newer = new PageServer({ name: "tome-echo", kind: "echo", script: shell.script, home: () => process.env.TOME_ECHO_HOME, build: () => "b2" });
    const replaced = await newer.ensure(0);
    assert.equal(replaced.reused, false);
    assert.notEqual(replaced.pid, first.pid);
  } finally {
    await shell.stop();
  }
});

test("in use: another build of the same copy keeps it; its page offers the new files and starts again with them", async () => {
  const first = await shell.ensure(0);
  try {
    const own = (await ask(first.port, { path: "/__tome/use" })).text;
    assert.equal(JSON.parse(own).inUse, false, "asking whether it runs does not make it in use");
    await ask(first.port, { path: "/d/x" });
    const u = JSON.parse((await ask(first.port, { path: "/__tome/use" })).text);
    assert.deepEqual([u.inUse, u.pid, u.stale, u.trial], [true, first.pid, false, false]);

    const page = await ask(first.port, { path: "/page" });
    assert.match(page.text, /<script src="\/__tome\/newer.js"><\/script><\/head>/);
    assert.doesNotMatch((await ask(first.port, { path: "/board" })).text, /newer\.js/, "a board with a policy of its own is left as it is");
    assert.match((await ask(first.port, { path: "/__tome/newer.js" })).text, /刷新，换新版/);

    const newer = new PageServer({ name: "tome-echo", kind: "echo", script: shell.script, home: () => process.env.TOME_ECHO_HOME, build: () => "b2" });
    const kept = await newer.ensure(0);
    assert.deepEqual([kept.pid, kept.reused, kept.stale], [first.pid, true, true]);

    assert.equal((await ask(first.port, { method: "POST", path: "/__tome/restart", headers: { "x-tome-page": "1" } })).status, 409, "its own files did not change");
    const t = new Date(Date.now() + 5000);
    fs.utimesSync(SOURCE, t, t); // its files changed on disk
    assert.equal(JSON.parse((await ask(first.port, { path: "/__tome/use" })).text).stale, true);
    assert.equal((await ask(first.port, { method: "POST", path: "/__tome/restart" })).status, 403, "only its page starts it again");
    assert.equal((await ask(first.port, { method: "POST", path: "/__tome/restart", headers: { "x-tome-page": "1" } })).status, 202);
    let again = null;
    for (let i = 0; i < 80 && !(again && again.pid !== first.pid); i++) {
      await new Promise((r) => setTimeout(r, 100));
      again = await shell.running();
    }
    assert.notEqual(again?.pid, first.pid);
    assert.equal(again.port, first.port, "at the same address");
    assert.equal(JSON.parse((await ask(again.port, { path: "/__tome/use" })).text).stale, false);
  } finally {
    await shell.stop();
  }
});

test("works: an absolute root and a path of the page, the rest left out", () => {
  assert.deepEqual(
    worksOf([
      { id: "a", root: "/w/a", url: "/d/a", title: "A" },
      { id: 7, root: "/w/b", url: "/d/b", title: "" },
      { root: "/w/c", url: "/d/c" },
      { id: "rel", root: "w/rel", url: "/d/rel" },
      { id: "abs", root: "/w/abs", url: "http://evil.example/" },
      { id: "net", root: "/w/net", url: "//evil.example/" },
      null,
    ]),
    [
      { id: "a", root: "/w/a", url: "/d/a", title: "A" },
      { id: "7", root: "/w/b", url: "/d/b" },
      { id: "/w/c", root: "/w/c", url: "/d/c" },
    ],
  );
  assert.deepEqual(worksOf(null), []);
});

test("embed and works: off unless the skill says; an app reads them from /__tome/", async () => {
  const first = await shell.ensure(0);
  try {
    const u = JSON.parse((await ask(first.port, { path: "/__tome/use" })).text);
    assert.equal(u.embed, false, "a page says it can be embedded only when its skill says so");
    assert.equal(u.shell, 0);
    const none = await ask(first.port, { path: "/__tome/works" });
    assert.equal(none.status, 404);
    assert.equal(JSON.parse(none.text).works, null);
    assert.match((await ask(first.port, { path: "/__tome/newer.js" })).text, /get\("embed"\) === "team" \|\| window\.tomeHost\) return;/, "the bar stays out of an embedded page");
  } finally {
    await shell.stop();
  }
  fs.writeFileSync(path.join(shell.home, "works.json"), JSON.stringify([{ id: "x", root: "/w/x", url: "/d/x", title: "X" }, { id: "bad", root: "rel", url: "/d/bad" }]));
  process.env.TOME_ECHO_EMBED = "1";
  process.env.TOME_ECHO_WORKS = "1";
  try {
    const on = await shell.ensure(0);
    const u = JSON.parse((await ask(on.port, { path: "/__tome/use" })).text);
    assert.equal(u.embed, true);
    assert.equal(u.shell, 0, "embeddable, but it does not follow a shell's sections yet");
    assert.equal(u.inUse, false, "asking does not make it in use");
    const w = await ask(on.port, { path: "/__tome/works" });
    assert.equal(w.status, 200);
    assert.deepEqual(JSON.parse(w.text), { works: [{ id: "x", root: "/w/x", url: "/d/x", title: "X" }] });
    assert.equal((await ask(on.port, { path: "/__tome/works", headers: { host: "evil.example:1" } })).status, 403, "only this machine by name");
    assert.equal(JSON.parse((await ask(on.port, { path: "/__tome/use" })).text).inUse, false, "reading the works does not make it in use");
  } finally {
    delete process.env.TOME_ECHO_EMBED;
    delete process.env.TOME_ECHO_WORKS;
    fs.rmSync(path.join(shell.home, "works.json"), { force: true });
    await shell.stop();
  }
});

test("another copy while the page is in use: a trial of its own, which that copy's later commands find", async () => {
  const copyScript = path.join(here, "fixture", "echo-copy.mjs");
  fs.rmSync(copyScript, { force: true });
  fs.linkSync(path.join(here, "fixture", "echo.mjs"), copyScript); // another path, the same imports
  const env = { home: process.env.TOME_ECHO_HOME, trial: process.env.TOME_PAGE_TRIAL };
  const restore = () => {
    process.env.TOME_ECHO_HOME = env.home;
    if (env.trial === undefined) delete process.env.TOME_PAGE_TRIAL;
    else process.env.TOME_PAGE_TRIAL = env.trial;
  };
  const copyOf = () => new PageServer({ name: "tome-echo", kind: "echo", script: copyScript, home: () => process.env.TOME_ECHO_HOME, build: () => "b2" });
  let trialPid = null;
  await shell.ensure(0);
  try {
    // Nobody uses it: replaced, as ever.
    const idle = await copyOf().ensure(0);
    assert.deepEqual([idle.reused, idle.trial, idle.script], [false, undefined, copyScript]);
    restore();
    await shell.stop();
    await shell.ensure(0);

    const held = await shell.running();
    await ask(held.port, { path: "/d/x" });
    const copy = copyOf();
    const trial = await copy.ensure(0);
    trialPid = trial.pid;
    assert.equal(copy.trial, true);
    assert.equal(trial.trial, true);
    assert.equal(trial.home, path.join(env.home, "trial", trial.home.split(path.sep).pop()));
    assert.notEqual(trial.pid, held.pid);
    restore();
    assert.equal((await shell.running())?.pid, held.pid, "the page in use goes on");

    const later = copyOf();
    assert.equal(later.trial, true, "a later command of that copy works in its trial");
    assert.equal(later.home, trial.home);
    assert.equal((await later.running())?.pid, trial.pid);
    await later.stop();
    restore();
    assert.equal(copyOf().trial, false, "once the trial ended, back home");
  } finally {
    restore();
    if (trialPid) {
      try {
        process.kill(trialPid, "SIGTERM");
      } catch {
        // ended already
      }
    }
    await shell.stop();
    fs.rmSync(copyScript, { force: true });
  }
});

test("unused for its idle time: it ends by itself, not while comments wait for an agent", async () => {
  const before = process.env.TOME_PAGE_IDLE_MIN;
  const queue = path.join(shell.home, "queue.json");
  process.env.TOME_PAGE_IDLE_MIN = "0.01"; // 600 ms
  try {
    fs.writeFileSync(queue, JSON.stringify({ docs: [{ id: "a", root: "/r", queued: 1 }] }));
    const first = await shell.ensure(0);
    await new Promise((r) => setTimeout(r, 2500));
    assert.equal((await shell.status()).running, true, "comments wait: it stays");
    fs.writeFileSync(queue, JSON.stringify({ docs: [{ id: "a", root: "/r", queued: 0 }] }));
    const gone = await waitFor(async () => !(await shell.status()).running, 5000);
    assert.ok(gone, "nothing waits: it ends");
    assert.equal(fs.existsSync(shell.stateFile), false);
    assert.throws(() => process.kill(first.pid, 0));
  } finally {
    if (before === undefined) delete process.env.TOME_PAGE_IDLE_MIN;
    else process.env.TOME_PAGE_IDLE_MIN = before;
    fs.rmSync(queue, { force: true });
    await shell.stop();
  }
});

test("handle is the fixture's: a request it is given", async () => {
  const out = await handle({ build: "b" }, req({ host: "127.0.0.1:1" }, "GET", "/x"));
  assert.equal(out.body.toString(), "GET /x 0");
});

const TAILNET = tailnetAddress();

/** A request to the Tailscale address (null: no answer, the port is closed there). */
function askAt(address, port, { path: p = "/", headers = {}, method = "GET" } = {}) {
  return new Promise((resolve) => {
    const r = http.request({ host: address, port, method, path: p, headers: { host: `${address}:${port}`, ...headers }, timeout: 3000 }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString("utf8") }));
    });
    r.on("error", () => resolve(null));
    r.on("timeout", () => (r.destroy(), resolve(null)));
    r.end();
  });
}

test("shared: on the Tailscale address only, with the key; off again, gone there", { skip: TAILNET ? false : "this computer has no Tailscale address" }, async () => {
  assert.deepEqual(await shell.share(false, 0), { share: false, running: false });
  const on = await shell.share(true, 0);
  assert.equal(on.share, true);
  const { port } = new URL(on.url);
  assert.equal(on.tailscale.startsWith(`http://${TAILNET}:${port}/?${SHARE_PARAM}=`), true);
  const key = new URL(on.tailscale).searchParams.get(SHARE_PARAM);
  assert.equal(fs.statSync(shell.shareFile).mode & 0o777, 0o600);
  assert.equal((await shell.status()).tailscale, on.tailscale);
  assert.equal(JSON.parse(fs.readFileSync(shell.stateFile, "utf8")).tailscale, on.tailscale);

  // From this machine over the tailnet: no key, no; the link sets the cookie; the cookie is let in, by the page's rules.
  assert.equal((await askAt(TAILNET, port, { path: "/d/x" })).status, 403);
  const link = await askAt(TAILNET, port, { path: `/d/x?${SHARE_PARAM}=${key}` });
  assert.equal(link.status, 303);
  const cookie = link.headers["set-cookie"][0].split(";")[0];
  const page = await askAt(TAILNET, port, { path: "/d/x", headers: { cookie } });
  assert.equal(page.status, 200);
  assert.equal(page.text, "GET /d/x 0");
  assert.equal((await askAt(TAILNET, port, { method: "POST", path: "/api/x", headers: { cookie } })).status, 403);
  assert.equal((await askAt(TAILNET, port, { method: "POST", path: "/api/x", headers: { cookie, "x-tome-echo": "1", origin: `http://${TAILNET}:${port}` } })).text, "POST /api/x 0");
  // No other address of this machine answers.
  for (const list of Object.values(os.networkInterfaces())) {
    for (const e of list ?? []) if (e.family === "IPv4" && !e.internal && e.address !== TAILNET) assert.equal(await askAt(e.address, port), null, e.address);
  }
  // The same key again while it stays on; off, the address is closed and the key forgotten.
  assert.equal((await shell.share(true, 0)).tailscale, on.tailscale);
  assert.deepEqual(await shell.share(false, 0), { share: false, url: on.url });
  assert.equal(await askAt(TAILNET, port, { path: "/d/x", headers: { cookie } }), null);
  assert.equal(fs.existsSync(shell.shareFile), false);
  assert.equal((await shell.status()).tailscale, undefined);
  await shell.stop();
});

async function waitFor(done, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await done()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

test("the shell: `?shell=1` answers it, its frame gets the page with the app's host object, a page that cannot be embedded has neither", async () => {
  const plain = await shell.ensure(0);
  try {
    const off = await ask(plain.port, { path: "/page?shell=1" });
    assert.match(off.text, /<title>p<\/title>/, "not embeddable: the page as it is");
  } finally {
    await shell.stop();
  }
  process.env.TOME_ECHO_EMBED = "1";
  try {
    const on = await shell.ensure(0);
    const outer = await ask(on.port, { path: "/page?shell=1" });
    assert.match(outer.text, /\/__tome\/shell\.js/);
    assert.equal(outer.headers["x-frame-options"], "DENY", "nobody frames the shell");
    assert.match(outer.headers["content-security-policy"], /frame-ancestors 'none'/);
    const inner = await ask(on.port, { path: "/page?embed=team&host=shell" });
    assert.match(inner.text, /<script src="\/__tome\/host\.js"><\/script>/);
    assert.equal(inner.headers["x-frame-options"], "SAMEORIGIN", "only a page of the same origin frames it");
    // Everything else is as it was: the page alone, the page in another app, a board with a policy of its own.
    for (const p of ["/page", "/page?embed=team", "/page?host=shell"]) {
      const r = await ask(on.port, { path: p });
      assert.doesNotMatch(r.text, /__tome\/(host|shell)/, p);
      assert.equal(r.headers["x-frame-options"], "DENY", p);
    }
    assert.doesNotMatch((await ask(on.port, { path: "/board?shell=1" })).text, /__tome\/shell/);
    for (const [file, type] of [["shell.js", /javascript/], ["shell.css", /css/], ["host.js", /javascript/], ["embed.js", /javascript/]]) {
      const r = await ask(on.port, { path: `/__tome/${file}` });
      assert.equal(r.status, 200, file);
      assert.match(r.headers["content-type"], type);
    }
  } finally {
    delete process.env.TOME_ECHO_EMBED;
    await shell.stop();
  }
});

test("the shell knows no skill, and says every word in 中文 and 日本語", async () => {
  const src = fs.readFileSync(path.join(repo, "shared/shell.js"), "utf8");
  // `kind` picks an icon and nothing else.
  assert.equal([...src.matchAll(/\.kind\b(?!")/g)].length, 1);
  const said = new Set([...src.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]));
  for (const name of ["zh", "ja"]) {
    const part = src.slice(src.indexOf(`const ${name} = {`), src.indexOf("};", src.indexOf(`const ${name} = {`)));
    const keys = new Set([...part.matchAll(/^ {2}"((?:[^"\\]|\\.)*)":/gm)].map((m) => m[1]));
    assert.deepEqual([...said].filter((s) => !keys.has(s)), [], `missing in ${name}`);
    assert.deepEqual([...keys].filter((s) => !said.has(s)), [], `unused in ${name}`);
  }
  const { threadState } = await import(path.join(repo, "shared/embed.js"));
  const at = "2026-01-01T00:00:00Z";
  const now = Date.parse(at) + 60000;
  const mine = { messages: [{ from: "user", text: "x", at }] };
  assert.equal(threadState(mine, now), "pending");
  assert.equal(threadState({ ...mine, sent: at }, now), "queued");
  assert.equal(threadState({ ...mine, sent: at, taken: at }, now), "working");
  assert.equal(threadState({ ...mine, sent: at, taken: at }, now + 3600000), "taken");
  assert.equal(threadState({ messages: [...mine.messages, { from: "agent", text: "y", at }], sent: at, taken: at }, now), "answered");
  assert.equal(threadState({ ...mine, resolved: true }, now), "resolved");
});
