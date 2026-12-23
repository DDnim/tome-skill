// The tome-sheet page embedded in an app (docs/EMBED.md): the server says it
// can be, lists the opened files as its works, and without `?embed=team` (or
// the app's host object) the page is as it was.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Its notes go to a folder of the test's own.
process.env.TOME_SHEET_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-sheet-home-")));
const here = path.dirname(fileURLToPath(import.meta.url));
const scripts = path.join(here, "../../../skills/tome-sheet/scripts");
const { Files, shell } = await import(path.join(scripts, "sheet.mjs"));

function folder() {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-sheet-")));
}
function ask(port, p) {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: "127.0.0.1", port, method: "GET", path: p, headers: { host: `127.0.0.1:${port}` } }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks).toString("utf8")) }));
    });
    r.on("error", reject);
    r.end();
  });
}

test("an app embeds its page and finds a file's page by its path (/__tome/use, /__tome/works)", async () => {
  assert.equal(shell.embed, true);
  // And follows the shell's contract (docs/EMBED.md, sections 9-12).
  assert.equal(shell.contract, 1);
  const dir = folder();
  const file = path.join(dir, "prices.csv");
  fs.writeFileSync(file, "item,price\napple,120\npear,90\n");
  const doc = new Files().add(file);
  const works = await shell.worksOf({});
  assert.deepEqual(works.find((w) => w.root === file), { id: doc.id, root: file, url: `/d/${doc.id}`, title: "prices.csv" });
  assert.ok(path.isAbsolute(works[0].root));

  const state = await shell.ensure(0);
  try {
    const use = await ask(state.port, "/__tome/use");
    assert.equal(use.status, 200);
    assert.equal(use.body.embed, true);
    assert.equal(use.body.shell, 1);
    // Asking does not count as the page being in use.
    assert.equal(use.body.inUse, false);
    const listed = await ask(state.port, "/__tome/works");
    assert.equal(listed.status, 200);
    assert.deepEqual(listed.body.works.find((w) => w.root === file), { id: doc.id, root: file, url: `/d/${doc.id}`, title: "prices.csv" });
  } finally {
    await shell.stop();
  }
});

test("without ?embed=team the page is as it was: every embedded rule and path is behind `.embed` / EMBED", () => {
  const css = fs.readFileSync(path.join(scripts, "page/page.css"), "utf8");
  const at = css.indexOf("/* -- embedded in an app");
  assert.ok(at > 0, "the embedded rules are in a section of their own");
  assert.equal(css.slice(0, at).includes("embed"), false, "nothing before it speaks of embed");
  const rules = css.slice(at).replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors = [...rules.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) => m[1].trim());
  assert.ok(selectors.length > 10);
  for (const list of selectors) for (const one of list.split(",")) assert.match(one.trim(), /^(html\.embed|\.embed)\b/, `not under .embed: ${one.trim()}`);

  const js = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  assert.match(js, /const EMBED = new URLSearchParams\(location\.search\)\.get\("embed"\) === "team" \|\| Boolean\(host\?\.embed\);/);
  // Telling the host, its colours, `ready`: nothing unless embedded.
  for (const fn of ["tell", "applyTheme", "maybeReady"]) assert.match(js, new RegExp(`\\nfunction ${fn}\\([^\\n]*\\) \\{\\n\\s*if \\(!EMBED`), fn);
  // The class, the host's language, the box over the sheet, window.tomeEmbed: only when embedded.
  assert.equal(js.match(/classList\.add\("embed"\)/g).length, 1);
  assert.match(js, /if \(EMBED\) \{\n\s*document\.documentElement\.classList\.add\("embed"\);/);
  assert.match(js, /const language = \(EMBED && host\?\.lang\) \|\| navigator\.language \|\| "en";/);
  assert.match(js, /const ask = EMBED \? document\.createElement\("div"\) : null;/);
  // Check and Changes at the formula bar, and the scheme for the page's own colours: only when embedded.
  assert.match(js, /if \(ask\) \{[\s\S]{0,400}class="views"/);
  assert.match(js, /function applyTheme\([\s\S]{0,400}dataset\.scheme = theme\.scheme;/);
  assert.equal(js.match(/window\.tomeEmbed =/g).length, 1);
  assert.match(js, /if \(EMBED\) \{\n\s*window\.tomeEmbed = \{/);
  // The host's methods the page has.
  for (const m of ["setTheme", "closeBubble", "sendAll", "showPanel", "focusBoard"]) assert.match(js, new RegExp(`\\n\\s*${m}: `), m);
});
