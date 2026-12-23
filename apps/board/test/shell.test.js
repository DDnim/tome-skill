import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { changedIds } from "../src/regions.js";
import { changesOf, outsideEdit, selectedOf, tiesOf } from "../src/shell.js";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src");
/** As comments.jsx names things, in short. */
const nameOf = (els) => (els.length === 0 ? "Area" : `${els.find((e) => e.type !== "text")?.type ?? "text"}:${els.find((e) => e.type === "text")?.text ?? ""}`);
const box = (id, text) => [
  { id, type: "rectangle", x: 0, boundElements: [{ type: "text", id: id + "t" }] },
  { id: id + "t", type: "text", text, containerId: id },
];
const arrow = (id, from, to) => ({ id, type: "arrow", startBinding: { elementId: from }, endBinding: { elementId: to } });
const fields = (s) => s.items.map((x) => [x.label, x.value]);

test("in a shell: what is chosen, what arrows tie it to, and the board", () => {
  const elements = [...box("a", "Login"), ...box("b", "Home"), arrow("x", "a", "b")];
  assert.deepEqual(tiesOf(elements[0], elements, nameOf), ["→ rectangle:Home"]);
  assert.deepEqual(tiesOf(elements[2], elements, nameOf), ["← rectangle:Login"]);
  assert.deepEqual(tiesOf(elements[4], elements, nameOf), ["← rectangle:Login", "→ rectangle:Home"]);

  const rect = { x: 0, y: 0, width: 180.4, height: 90 };
  const one = selectedOf({ chosen: { ids: ["a", "at"], rect }, elements, nameOf, state: "Saved" });
  assert.equal(one.name, "rectangle:Login");
  assert.deepEqual(fields(one.sections[0]), [["Text", "Login"], ["Connected", "→ rectangle:Home"], ["Size", "180 × 90"]]);
  // A text in a shape is not a shape of its own.
  assert.deepEqual(fields(one.sections[1]), [["State", "Saved"], ["Shapes", "3"]]);

  const all = selectedOf({ chosen: { ids: elements.map((e) => e.id), rect }, elements, nameOf, state: "Saved" });
  assert.deepEqual(fields(all.sections[0]).map((x) => x[1]), ["Login", "Home", "–", "180 × 90"]);
  // An empty area, and nothing: the board alone.
  assert.equal(selectedOf({ chosen: { ids: [], rect }, elements, nameOf, state: "Saved" }).name, "Area");
  const none = selectedOf({ chosen: null, elements, nameOf, state: "Saved" });
  assert.equal(none.name, "");
  assert.equal(none.sections.length, 1);
});

test("in a shell: an edit from outside, by what a person counts", () => {
  const before = [...box("a", "Login"), ...box("old", "Old")];
  const tied = { ...before[0], boundElements: [...before[0].boundElements, { type: "arrow", id: "x" }] };
  const after = [tied, before[1], ...box("b", "Home"), arrow("x", "a", "b")];
  const edit = outsideEdit(before, after, changedIds(before, after));
  // The box and the arrow; not the box that only got the arrow, nor the texts apart.
  assert.deepEqual(edit, { ids: ["b", "x"], added: 2, edited: 0, removed: 1 });
  const [c] = changesOf([{ id: "1", at: "2026-01-01T00:00:00Z", ...edit }], after, nameOf);
  assert.match(c.title, /rectangle:Home/);
  assert.deepEqual(c.actions.map((x) => x.id), ["see:1"]);

  // A shape's text changed: the shape. The last edit first.
  const said = [before[0], { ...before[1], text: "Sign in" }, before[2], before[3]];
  const second = outsideEdit(before, said, changedIds(before, said));
  assert.deepEqual([second.ids, second.added, second.edited, second.removed], [["a"], 0, 1, 0]);
  assert.deepEqual(changesOf([{ id: "1", at: "", ...edit }, { id: "2", at: "", ...second }], said, nameOf).map((x) => x.id), ["2", "1"]);
  // Only taken away: nothing to look at.
  const gone = outsideEdit(before, before.slice(0, 2), []);
  assert.equal(gone.removed, 1);
  assert.equal(changesOf([{ id: "3", at: "", ...gone }], before.slice(0, 2), nameOf)[0].actions, undefined);
});

test("in a shell: told and asked as docs/EMBED.md says, and only in one", () => {
  const main = fs.readFileSync(path.join(src, "main.jsx"), "utf8");
  for (const type of ["work", "tools", "zoom", "selected", "threads", "changes"]) assert.match(main, new RegExp(`shell\\.tell\\("${type}"`), type);
  for (const m of ["zoomBy", "fit", "act", "say", "thread", "unpoint"]) assert.match(main, new RegExp(`shellAsks = \\{[\\s\\S]*\\b${m}: `), m);
  assert.match(main, /shell\.on \? Object\.fromEntries\(Object\.keys\(shellAsks\)/);
  const embed = fs.readFileSync(path.join(src, "embed.js"), "utf8");
  assert.match(embed, /if \(!EMBED \|\| !host\?\.shell\) return;/);
  // What only a shell's page has starts with `.embed.shelled`.
  const css = fs.readFileSync(path.join(src, "page.css"), "utf8");
  const tail = css.slice(css.indexOf("-- in an app's shell")).replace(/^[\s\S]*?\*\//, "").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const rule of tail.match(/^[^\s@}][^{]*\{/gm)) assert.match(rule, /^\.embed\.shelled /, rule);
});
