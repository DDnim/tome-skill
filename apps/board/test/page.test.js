import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { emptyText, parseFile } from "../src/format.js";
import { tables } from "../src/i18n.js";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src");

test("a new board's text reads back as an empty drawing the plugin knows", () => {
  const text = emptyText();
  assert.match(text, /^---\n\nexcalidraw-plugin: parsed\n/);
  const parsed = parseFile(text, "a.excalidraw.md");
  assert.equal(parsed.markdown, true);
  assert.deepEqual(parsed.scene.elements, []);
});

test("every word the page says has its 中文 and 日本語", () => {
  const said = new Set();
  for (const f of fs.readdirSync(src).filter((f) => /\.jsx?$/.test(f) && f !== "i18n.js")) {
    for (const m of fs.readFileSync(path.join(src, f), "utf8").matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)) said.add(m[1]);
  }
  assert.ok(said.size > 10);
  for (const [lang, table] of Object.entries(tables)) {
    assert.deepEqual([...said].filter((s) => !(s in table)), [], `missing in ${lang}`);
    assert.deepEqual(Object.keys(table).filter((s) => !said.has(s)), [], `unused in ${lang}`);
  }
});

test("embedded in an app: the protocol of docs/EMBED.md, and nothing without it", () => {
  const read = (f) => fs.readFileSync(path.join(src, f), "utf8");
  const embed = read("embed.js");
  // Only with `?embed=team` or the app's host object.
  assert.match(embed, /get\("embed"\) === "team" \|\| Boolean\(host\?\.embed\)/);
  assert.match(embed, /typeof host\?\.post !== "function"\) return/);
  assert.match(embed, /tell\("ready"/);
  assert.match(embed, /window\.tomeEmbed = \{ setTheme/);
  const main = read("main.jsx");
  for (const m of ["setTheme", "closeBubble", "sendAll", "showPanel"]) assert.match(main, new RegExp(`window\\.tomeEmbed = \\{[\\s\\S]*\\b${m}\\b`), m);
  for (const type of ["bubble", "counts", "escapeUnhandled"]) assert.match(main, new RegExp(`tell\\("${type}"`), type);
  // Out of sight, the wait is called off; an abort is no error.
  assert.match(main, /visibilitychange", hide\)/);
  assert.match(main, /EMBED && e\?\.name === "AbortError"\) continue/);
  assert.match(read("comments.jsx"), /tell\("commentsSent"/);
  assert.match(read("api.js"), /AbortError"\) serverAnswered\(false\)/);
  // Every rule of the embedded look is under `.embed`.
  const css = read("page.css");
  const tail = css.slice(css.indexOf("html.embed {")).replace(/\/\*[\s\S]*?\*\//g, "");
  for (const rule of tail.match(/^[^\s@}][^{]*\{/gm)) assert.match(rule, /^(html)?\.embed\b|^\.embed /, rule);
});

test("embedded: in a browser without it, the page is as it was", async () => {
  const { EMBED, tell } = await import("../src/embed.js");
  assert.equal(EMBED, false);
  assert.equal(tell("ready"), undefined);
});
