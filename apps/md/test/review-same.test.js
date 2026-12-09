// Comments go out the same way in every tome skill: the rules that say what a
// thread waits for, the page's operations, and what an agent reads. Each
// skill keeps its own copy (no shared module yet); this keeps the copies alike.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const skills = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../skills");
const SCRIPTS = {
  "tome-md": "md.mjs",
  "tome-design": "design.mjs",
  "tome-slides": "slides.mjs",
  "tome-pipeline": "pipeline.mjs",
  "tome-etl": "etl.mjs",
  "tome-streamlit": "app.mjs",
  "tome-video": "video.mjs",
  "tome-board": "board.mjs",
  "tome-sheet": "sheet.mjs",
};
const read = (...p) => fs.readFileSync(path.join(skills, ...p), "utf8");

const RULES = [
  "const lastOf = (t) => t.messages[t.messages.length - 1];",
  "export function threadState(t) {",
  '  if (lastOf(t)?.from !== "user") return "answered";',
  '  return !t.sent ? "pending" : !t.taken ? "queued" : "taken";',
  "const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);",
  'const byQueue = (a, b) => cmp(a.sent ?? "", b.sent ?? "") || cmp(lastOf(a)?.at ?? "", lastOf(b)?.at ?? "") || a.n - b.n;',
];
const OPS = ["new", "say", "send", "send-all", "unsend", "edit", "drop", "resolve"];

test("every skill reads a thread's state the same way", () => {
  for (const [skill, file] of Object.entries(SCRIPTS)) {
    const src = read(skill, "scripts", file);
    for (const line of RULES) assert.ok(src.split("\n").includes(line), `${skill}: ${line}`);
    assert.ok(!src.includes("sendNotes"), `${skill}: a comment sent alone carries no others`);
  }
});

test("every skill's page asks the same operations, and an agent reads the same fields", () => {
  for (const [skill, file] of Object.entries(SCRIPTS)) {
    const src = read(skill, "scripts", file);
    for (const op of OPS) assert.ok(src.includes(`b.op === "${op}"`), `${skill}: op ${op}`);
    // A described thread: its state right after its messages (and the agent's steps, where comment-status is), its batch right after sent.
    assert.match(src, /messages: thread\.messages,\n(?:\s*steps: thread\.steps \?\? \[\],\n)?\s*state: threadState\(thread\),/, `${skill}: state`);
    assert.match(src, /sent: Boolean\(thread\.sent\),\n\s*batch: thread\.batch \?\? null,/, `${skill}: batch`);
    // The wait prints the first thread, the rest in `also`, and how to wait again.
    assert.match(src, /print\(\{ \.\.\.thread, also: also \?\? \[\], next: again \}\)/, `${skill}: --wait output`);
  }
});

test("every SKILL.md tells an agent about pending, queued and batches", () => {
  for (const skill of Object.keys(SCRIPTS)) {
    const doc = read(skill, "SKILL.md");
    for (const word of ["**Send**", "**Add to pending**", "**Send all**", "`pending`", "`queued`", "`batch`", "`also`"]) assert.ok(doc.includes(word), `${skill}: ${word}`);
    assert.ok(!doc.includes("**Add note**") && !doc.includes("**Send to Agent**"), `${skill}: the old buttons are gone`);
  }
});
