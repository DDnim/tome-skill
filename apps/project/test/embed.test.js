// An app embeds the page (`?embed=team`, docs/EMBED.md): the page server says
// it can be, and lists the opened projects as works (their data folder, their
// address on the page), also from a real process; and without `?embed=team`
// or the app's host object nothing of the page changes (every embed rule of
// the stylesheet is under `.embed`, every embed path of the script behind
// EMBED). Nothing here reaches GitHub: gh is the fake one, and only
// `/__tome/…` is asked.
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
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-project-embed-")));
process.env.TOME_PROJECT_HOME = path.join(tmp, "home");
process.env.TOME_PROJECT_GH = path.join(dir, "fake-gh.mjs");
process.env.FAKE_GH_LOG = path.join(tmp, "gh.log");
process.env.FAKE_GH_WORLD = path.join(tmp, "world.json");
fs.writeFileSync(process.env.FAKE_GH_WORLD, JSON.stringify(makeWorld()));

const { parseSpec, Projects, dataDir } = await import(path.join(scripts, "store.mjs"));
const { shell } = await import(path.join(scripts, "project.mjs"));
const { tables } = await import(path.join(scripts, "page/words.js"));

function ask(port, p) {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: "127.0.0.1", port, path: p, headers: { host: `127.0.0.1:${port}` } }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve({ status: res.statusCode, text, body: /json/.test(res.headers["content-type"] ?? "") ? JSON.parse(text) : null });
      });
    });
    r.on("error", reject);
    r.end();
  });
}

test("the page can be embedded, and its works are the opened projects: their data folder and /p/<id>", async () => {
  assert.equal(shell.embed, true);
  const projects = new Projects();
  const repos = projects.add(parseSpec(["octo-org/app", "octo-org/web"]));
  const board = projects.add(parseSpec(["https://github.com/orgs/octo-org/projects/7"]));
  const works = await shell.worksOf({});
  const of = (e) => works.find((w) => w.id === e.id);
  assert.deepEqual(of(repos), { id: repos.id, root: dataDir(repos.id), url: `/p/${repos.id}`, title: "octo-org/app, octo-org/web" });
  // A Project not read yet: its address; once read, its title.
  assert.deepEqual(of(board), { id: board.id, root: dataDir(board.id), url: `/p/${board.id}`, title: "https://github.com/orgs/octo-org/projects/7" });
  projects.update(board.id, { title: "Tome skills roadmap" });
  assert.equal((await shell.worksOf({})).find((w) => w.id === board.id).title, "Tome skills roadmap");
  for (const w of works) {
    assert.ok(path.isAbsolute(w.root), w.root);
    assert.ok(w.root.startsWith(process.env.TOME_PROJECT_HOME), w.root);
  }
  // Read, nothing was asked of gh.
  assert.equal(fs.existsSync(process.env.FAKE_GH_LOG), false);
});

test("a running page answers /__tome/use with embed, and /__tome/works with the opened projects", async () => {
  const entry = new Projects().add(parseSpec(["octo-org/app"]));
  const started = await shell.ensure(0);
  try {
    const use = await ask(started.port, "/__tome/use");
    assert.equal(use.status, 200);
    assert.equal(use.body.embed, true);
    assert.equal(use.body.shell, 1);
    // In a browser the shell every skill brings, and what the page asks for in one.
    assert.match((await ask(started.port, `/p/${entry.id}?shell=1`)).text, /__tome\/shell\.js/);
    assert.match((await ask(started.port, "/__tome/embed.js")).text, /export function shellOf/);
    const works = await ask(started.port, "/__tome/works");
    assert.equal(works.status, 200);
    assert.deepEqual(
      works.body.works.find((w) => w.id === entry.id),
      { id: entry.id, root: dataDir(entry.id), url: `/p/${entry.id}`, title: "octo-org/app" },
    );
  } finally {
    await shell.stop();
  }
  // Asking these is not reading a project: gh was never asked.
  assert.equal(fs.existsSync(process.env.FAKE_GH_LOG), false);
});

test("without ?embed=team nothing changes: every embed rule of the stylesheet is under .embed", () => {
  const css = fs.readFileSync(path.join(scripts, "page/page.css"), "utf8");
  const at = css.indexOf("/* -- embedded in an app");
  assert.ok(at > 0, "the embed section");
  assert.doesNotMatch(css.slice(0, at), /embed/, "no embed rule before its section");
  // Each selector of each rule after it (inside an @media too) starts with .embed or html.embed.
  const rules = css.slice(at).replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors = [...rules.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) => m[1].trim()).filter((s) => !s.startsWith("@"));
  assert.ok(selectors.length > 10, `${selectors.length} rules`);
  for (const group of selectors) for (const s of group.split(/,(?![^(]*\))/).map((x) => x.trim().replace(/^@media[^{]*\{\s*/, ""))) assert.match(s, /^(html)?\.embed\b/, s);
});

test("without ?embed=team or the app's host object nothing changes: every embed path of the page is behind EMBED", () => {
  const js = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  assert.match(js, /const EMBED = new URLSearchParams\(location\.search\)\.get\("embed"\) === "team" \|\| Boolean\(host\?\.embed\);/);
  // What tells the host, takes its theme or says ready does nothing unless embedded.
  for (const f of ["tell", "applyTheme", "sayReady", "tellBubble", "tellCounts", "tellSent"]) {
    const body = js.match(new RegExp(`function ${f}\\([^)]*\\) \\{\\n\\s*(.+)`));
    assert.ok(body, f);
    assert.match(body[1], /^if \(!EMBED\b/, f);
  }
  // Each place the page is changed for the host is inside `if (EMBED)` (or an `EMBED &&` / `EMBED ?`).
  const lines = js.split("\n");
  const guarded = (i) => {
    let depth = 0;
    for (let j = i; j >= 0; j--) {
      const l = lines[j];
      if (j < i) depth += (l.match(/\}/g) ?? []).length - (l.match(/\{/g) ?? []).length;
      if (/\bEMBED\b/.test(l) && (j === i || depth < 0)) return true;
      if (/^(async )?function |^  (async )?function /.test(l) && depth < 0) return false;
    }
    return false;
  };
  for (const what of ['classList.add("embed")', "window.tomeEmbed =", 'classList.toggle("side-off"', "hostPanel = on ??", 'data-comment="', "tell(\"escapeUnhandled\")", "tell(\"board\"", "reading?.abort()", "await inSight()"]) {
    const at = lines.findIndex((l) => l.includes(what));
    assert.ok(at >= 0, what);
    assert.ok(guarded(at), `${what} (line ${at + 1}) is not behind EMBED`);
  }
  // The side panel is closed at first only when embedded.
  assert.match(js, /let sideOff = EMBED;/);
  // The language is the host's only when embedded.
  assert.match(js, /const language = \(EMBED && host\?\.lang\) \|\| navigator\.language \|\| "en";/);
});

test("the hint the app shows is one line of at most 120 characters in each language", () => {
  const js = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  const hint = js.match(/tell\("ready", \{ hint: t\("([^"]+)"\) \}\)/)?.[1];
  assert.ok(hint);
  for (const text of [hint, tables.zh[hint], tables.ja[hint]]) {
    assert.equal(typeof text, "string");
    assert.ok(text.length <= 120 && !text.includes("\n"), text);
  }
});

test("in a shell: every value and every ask, told and answered only there, and nothing goes to GitHub without the person's own button", () => {
  const js = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  assert.match(js, /const shell = EMBED && host\?\.shell \? \(await import\("\/__tome\/embed\.js"\)\)\.shellOf\(host, tell\) : \{ on: false, tell\(\) \{\} \};/);
  for (const type of ["work", "views", "tools", "selected", "threads", "changes"]) assert.match(js, new RegExp(`shell\\.tell\\("${type}"`), type);
  const asks = js.slice(js.indexOf("const shellAsks = {"), js.indexOf("const SEEN_CHANGE"));
  for (const name of ["setView", "act", "say", "thread", "unpoint", "closeBubble", "closeFocus"]) assert.match(asks, new RegExp(`\\n    ${name}: `), name);
  assert.match(js, /\.\.\.\(shell\.on \? shellAsks : \{\}\)/);
  // Apply and what cannot be taken back are only in Changes, where each proposal is whole: no control of the shell sends one.
  const part = js.slice(js.indexOf("// -- in a shell: what the person has in hand"), js.indexOf("  function startShell()"));
  assert.ok(part.length > 10000);
  assert.doesNotMatch(part, /applyChecked|sendOwn|api\.(apply|confirm|own|facts)\(/);
  // Send all, in a shell, is what its button counts: the comments. The marks (GitHub) have their own.
  const kept = part.match(/async function sendKept\(\) \{\n([\s\S]*?)\n  \}/)[1];
  assert.match(kept, /send-all/);
  assert.doesNotMatch(kept, /mark/i);
  assert.match(js, /if \(!shell\.on && appliesOnKeys\(/);
});

test("in a shell: every word is in both languages, and 中文 has no 看板 of its own", () => {
  const js = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  for (const [, text] of js.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) for (const lang of ["zh", "ja"]) assert.equal(typeof tables[lang][text], "string", `${lang}: ${text}`);
  assert.doesNotMatch(tables.zh["Board columns"], /看板/);
});
