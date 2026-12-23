#!/usr/bin/env node
// Copies what every skill shares (shared/*.mjs, *.js, *.css) into each skill's scripts/
// folder, so that a skill's folder works alone when it is linked.
// apps/page-server/test holds the copies equal to the source.
//
//   node scripts/sync-shared.mjs          write the copies
//   node scripts/sync-shared.mjs --check  only say which differ (exits 1 if any)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const shared = path.join(repo, "shared");
const skills = path.join(repo, "skills");
const check = process.argv.includes("--check");

const sources = fs.readdirSync(shared).filter((f) => /\.(mjs|js|css)$/.test(f)).sort();
const targets = fs.readdirSync(skills).filter((d) => d.startsWith("tome-") && fs.statSync(path.join(skills, d, "scripts"), { throwIfNoEntry: false })?.isDirectory()).sort();
const differ = [];
for (const name of sources) {
  const text = fs.readFileSync(path.join(shared, name));
  for (const skill of targets) {
    const copy = path.join(skills, skill, "scripts", name);
    if (fs.existsSync(copy) && fs.readFileSync(copy).equals(text)) continue;
    differ.push(path.relative(repo, copy));
    if (!check) fs.writeFileSync(copy, text);
  }
}
if (check) {
  for (const f of differ) console.log(`differs: ${f}`);
  process.exit(differ.length ? 1 : 0);
}
for (const f of differ) console.log(`wrote ${f}`);
