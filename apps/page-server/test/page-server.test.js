// The page server every tome skill shares (shared/page-server.mjs): each
// skill's copy is the source, no skill keeps a server of its own, and the
// server starts, is found again, says how it is, and stops.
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
};

process.env.TOME_ECHO_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-echo-home-")));
const { shell, handle } = await import("./fixture/echo.mjs");
const { refuse } = await import(SOURCE);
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
  }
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
  assert.deepEqual(await shell.status(), { running: false, kind: "echo", root: shell.home, state: shell.stateFile, log: shell.logFile, opened: undefined });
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

test("handle is the fixture's: a request it is given", async () => {
  const out = await handle({ build: "b" }, req({ host: "127.0.0.1:1" }, "GET", "/x"));
  assert.equal(out.body.toString(), "GET /x 0");
});
