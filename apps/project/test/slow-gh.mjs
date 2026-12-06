#!/usr/bin/env node
// The fake gh, slowed: a GraphQL request naming an operation listed in
// $SLOW_OPS (comma-separated, such as "RepoIds,AddComment") waits $SLOW_MS
// first, so a test can make two processes' steps cross (the agent's apply
// asking GitHub while the page sends). Everything else is fake-gh.mjs.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const input = Buffer.concat(chunks);
const text = input.toString("utf8");
const ops = (process.env.SLOW_OPS ?? "").split(",").filter(Boolean);
if (ops.some((op) => new RegExp(`(query|mutation) ${op}\\b`).test(text))) await new Promise((r) => setTimeout(r, Number(process.env.SLOW_MS ?? 600)));
const fake = path.join(path.dirname(fileURLToPath(import.meta.url)), "fake-gh.mjs");
const child = spawn(process.execPath, [fake, ...process.argv.slice(2)], { stdio: ["pipe", "inherit", "inherit"] });
child.stdin.end(input);
child.on("close", (code) => process.exit(code ?? 1));
