// The tome-video skill: the project it reads and writes, the server's rules
// (only its own page, only opened projects' files) and the comments an agent
// takes. Nothing is rendered: the project's segments and stills commands are
// small scripts of the test's own.
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const tmp = (name) => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), name)));
// Its notes go to a folder of the test's own (the commands it runs get it too).
const home = (process.env.TOME_VIDEO_HOME = tmp("tome-video-home-"));
const script = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../skills/tome-video/scripts/video.mjs");
const { CONFIG, handle, readConfig, shell, spot, threadState } = await import(script);

// One server of the test's own, on a free port: `open` and `comments --wait` find
// it and use it, so they start none of their own.
let server;
let state;
before(async () => {
  server = spawn(process.execPath, [script, "serve", "--port", "0"], { stdio: "ignore" });
  const file = path.join(home, "servers/main.json");
  await until(() => fs.existsSync(file));
  state = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(state.pid, server.pid);
});
// A stills command stays running: end those this process started, also when a test failed.
const contexts = [];
after(async () => {
  for (const ctx of contexts) ctx.projects?.live.forEach((p) => p.stop());
  if (!server || server.exitCode !== null) return;
  const gone = new Promise((r) => server.once("exit", r));
  server.kill("SIGTERM");
  await gone;
});

async function until(done, ms = 10000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await done();
    if (v) return v;
    if (Date.now() > end) throw new Error("it took too long");
    await new Promise((r) => setTimeout(r, 50));
  }
}

/** A command of video.mjs; its JSON. */
async function cli(...args) {
  const { stdout } = await promisify(execFile)(process.execPath, [script, ...args, "--port", "0"], { timeout: 30000 });
  return JSON.parse(stdout);
}

const SEGMENTS = [
  { id: "S01", group: "g1", groupTitle: "Opening", text: "hello", start: 0, end: 60, frame: 30, audio: "public/s01.wav" },
  { id: "S02", text: "second", start: 60, end: 200 },
];

// Draws nothing: writes a file for each job, and says a box `title` is in every
// still and a box `logo` in the first segment's. Keeps what it was asked.
const FAKE_STILLS = `
import fs from "node:fs";
import readline from "node:readline";
for await (const line of readline.createInterface({ input: process.stdin })) {
  const batch = JSON.parse(line);
  fs.appendFileSync("asked.jsonl", line + "\\n");
  console.log("bundling… (not JSON)");
  for (const j of batch.jobs) {
    if (j.frame === 999) { console.log(JSON.stringify({ key: j.key, error: "no such frame" })); continue; }
    if (j.frame === 998) continue;
    fs.writeFileSync(j.out, "png " + j.key);
    const boxes = [{ id: "title", x: 10.4, y: 20.6, w: 100, h: 50, k: -1 }, { id: "broken", x: 1 }];
    if (j.frame < 60) boxes.push({ id: "logo", x: 0, y: 0, w: 5, h: 5, k: 2 });
    console.log(JSON.stringify({ key: j.key, out: j.out, boxes, texts: [{ text: "Big Title", x: 1, y: 2, w: 3, h: 4 }, { text: "  ", x: 1, y: 2, w: 3, h: 4 }, { text: "hello", x: 1, y: 2, w: 3, h: 4, line: true }] }));
  }
  console.log(JSON.stringify({ done: true }));
}
`;

const write = (root, rel, body) => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), typeof body === "string" ? body : JSON.stringify(body));
};
const read = (root, rel) => fs.readFileSync(path.join(root, rel), "utf8");

/** A project folder; `config` is added to its tome-video.json. */
function folder(config = {}) {
  const root = tmp("tome-video-");
  write(root, CONFIG, { title: "Promo", segments: "node segments.mjs", stills: "node stills.mjs", layout: "src/layout.json", watch: ["segments.json"], howto: ["lines are in segments.json", "then make the voice"], ...config });
  write(root, "segments.json", { segments: SEGMENTS });
  write(root, "segments.mjs", 'import fs from "node:fs";\nprocess.stdout.write(fs.readFileSync("segments.json", "utf8"));\n');
  write(root, "stills.mjs", FAKE_STILLS);
  write(root, "src/layout.json", {});
  write(root, "src/Title.tsx", "export const a = 'Big Title';\n");
  write(root, "public/s01.wav", "0123456789");
  write(root, "node_modules/x/secret.txt", "no");
  write(root, ".env", "no");
  return root;
}

function req(method, target, body, headers = {}) {
  const url = new URL(target, "http://x");
  const h = { host: "127.0.0.1:4800", ...headers };
  if (method !== "GET" && method !== "HEAD" && !("x-tome-video" in headers)) h["x-tome-video"] = "1";
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  return { method, path: decodeURIComponent(url.pathname), query: url.searchParams, headers: h, body: Buffer.from(body === undefined ? "" : JSON.stringify(body)) };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));

/** A new project, opened, and what its page can ask about it. */
async function opened(config) {
  const root = folder(config);
  const { id } = await cli("open", root);
  const ctx = { build: "b1" };
  contexts.push(ctx);
  const get = async (route) => json(await handle(ctx, req("GET", `${route}?id=${id}`)));
  const post = (route, body) => handle(ctx, req("POST", `${route}${route.includes("?") ? "&" : "?"}id=${id}`, body));
  const project = () => get("/api/project");
  /** The project once nothing is being drawn. */
  const drawn = () => until(async () => {
    const v = await project();
    return v.busy.length === 0 && v;
  });
  const threads = async () => (await get("/api/comments")).threads;
  const take = async (ms = 1000) => json(await handle(ctx, req("POST", `/api/comments/take?id=${id}&ms=${ms}`)));
  const asked = () => read(root, "asked.jsonl").trim().split("\n").map((l) => JSON.parse(l));
  return { root, id, ctx, get, post, project, drawn, threads, take, asked };
}

// ---- projects ----

test("a project: tome-video.json, what it must say and what it need not", () => {
  const root = folder();
  assert.deepEqual(spot(root), { root, file: path.join(root, CONFIG) });
  const c = readConfig(root);
  assert.deepEqual([c.title, c.layout, c.watch, c.howto], ["Promo", "src/layout.json", ["segments.json"], "lines are in segments.json\nthen make the voice"]);
  assert.deepEqual([c.versions, c.video, c.stillsDir, c.code, c.fps, c.width, c.height], [null, null, "out/tome-video", ["src"], 30, 1920, 1080]);
  write(root, CONFIG, { segments: "a", stills: "b" });
  assert.throws(() => readConfig(root), /"layout" is missing/);
  write(root, CONFIG, "not json");
  assert.throws(() => readConfig(root), /not JSON/);
});

test("tome-video.<name>.json is a project of its own in the same folder", async () => {
  const a = await opened();
  const file = path.join(a.root, "tome-video.trial.json");
  write(a.root, "tome-video.trial.json", { segments: "node segments.mjs", stills: "node stills.mjs", layout: "src/layout.trial.json", stillsDir: "out/trial" });
  assert.deepEqual(spot(file), { root: a.root, file });
  assert.equal(readConfig(file).title, "tome-video.trial.json");
  const b = await cli("open", file);
  assert.notEqual(b.id, a.id);
  const list = (await cli("list")).filter((p) => p.root === a.root || p.root === file);
  assert.deepEqual(list.map((p) => p.title), ["Promo", "tome-video.trial.json"]);
  const v = json(await handle(a.ctx, req("GET", `/api/project?id=${b.id}`)));
  assert.deepEqual([v.root, v.stillsRel], [a.root, "out/trial"]);
  // Its own comments.
  await handle(a.ctx, req("POST", `/api/comments?id=${b.id}`, { op: "new", anchor: null, text: "for the trial" }));
  assert.deepEqual(await a.threads(), []);
  // Its own layout file.
  await handle(a.ctx, req("POST", `/api/move?id=${b.id}`, { element: "title", dx: 3 }));
  assert.deepEqual([JSON.parse(read(a.root, "src/layout.trial.json")), JSON.parse(read(a.root, "src/layout.json"))], [{ title: { dx: 3 } }, {}]);
  json(await handle(a.ctx, req("GET", `/api/project?id=${b.id}`)));
  await until(async () => json(await handle(a.ctx, req("GET", `/api/project?id=${b.id}`))).busy.length === 0);
  // `<folder>/tome-video.json` is the folder's own project.
  assert.equal((await cli("open", path.join(a.root, CONFIG))).id, a.id);
});

test("segments: what the command prints, read again when a watched file changes", async () => {
  const p = await opened();
  const v = await p.project();
  assert.deepEqual([v.title, v.root, v.segmentsError, v.versionsOn, v.video], ["Promo", p.root, null, false, null]);
  assert.deepEqual(v.segments, [
    { id: "S01", group: "g1", groupTitle: "Opening", text: "hello", start: 0, end: 60, frame: 30, audio: "public/s01.wav" },
    { id: "S02", group: "", groupTitle: "", text: "second", start: 60, end: 200, frame: 100, audio: null },
  ]);
  assert.ok(v.audio.S01);
  assert.deepEqual(json(await handle(p.ctx, req("GET", `/api/project?id=${p.id}&rev=${v.rev}&ms=1`))), { rev: v.rev });
  // It changes under the page.
  const waiting = handle(p.ctx, req("GET", `/api/project?id=${p.id}&rev=${v.rev}&ms=8000`));
  write(p.root, "segments.json", { segments: [{ ...SEGMENTS[0], text: "changed" }, { id: "no frames" }] });
  fs.utimesSync(path.join(p.root, "segments.json"), new Date(), new Date(Date.now() + 5000));
  assert.deepEqual(json(await waiting).segments.map((s) => [s.id, s.text]), [["S01", "changed"]]);
  // A command that fails says why; the last segments stay.
  write(p.root, "segments.mjs", 'console.error("broken script"); process.exit(1);\n');
  fs.utimesSync(path.join(p.root, "segments.json"), new Date(), new Date(Date.now() + 10000));
  const broken = await p.project();
  assert.match(broken.segmentsError, /broken script/);
  assert.equal(broken.segments[0].text, "changed");
});

test("check: what is wrong with a project", async () => {
  const root = folder();
  assert.deepEqual(await cli("check", root), { problems: 0, issues: [] });
  write(root, "segments.json", { segments: [SEGMENTS[0], { id: "S01", start: 9, end: 9, audio: "public/none.wav" }] });
  fs.rmSync(path.join(root, "src/layout.json"));
  await assert.rejects(cli("check", root), (e) => {
    const found = JSON.parse(e.stdout);
    assert.equal(e.code, 1);
    assert.equal(found.problems, 4);
    assert.deepEqual(found.issues.map((i) => i.problem.split(" (")[0]), ["two segments are S01", "S01 ends before it starts", "S01: no voice file public/none.wav", "no layout file src/layout.json"]);
    return true;
  });
});

test("stills: the command's boxes and texts; old after the code or a move changed", async () => {
  const p = await opened();
  assert.equal((await p.post("/api/stills", { frames: [30, 100, -1, "x"] })).status, 200);
  let v = await p.drawn();
  assert.deepEqual(Object.keys(v.stills), ["30", "100"]);
  const s = v.stills["30"];
  assert.deepEqual([s.file, s.error, s.old], ["f30.png", null, false]);
  // The picture itself, and the moves it was drawn with: a shell is told which pictures are others.
  assert.match(s.sum, /^[0-9a-f]{16}$/);
  assert.deepEqual(s.drawn, { title: {}, logo: {} });
  assert.deepEqual(s.boxes, [{ id: "title", x: 10, y: 21, w: 100, h: 50, k: 1 }, { id: "logo", x: 0, y: 0, w: 5, h: 5, k: 2 }]);
  assert.deepEqual(s.texts.map((t) => [t.text, t.line]), [["Big Title", undefined], ["hello", true]]);
  assert.equal(read(p.root, "out/tome-video/f30.png"), "png 30");
  assert.deepEqual(p.asked()[0], { jobs: [{ key: "30", frame: 30, out: path.join(p.root, "out/tome-video/f30.png") }, { key: "100", frame: 100, out: path.join(p.root, "out/tome-video/f100.png") }], layout: {}, versions: {} });
  // A move made outside the page: only the stills that show that element are old.
  write(p.root, "src/layout.json", { logo: { dx: 1 } });
  v = await p.project();
  assert.deepEqual([v.stills["30"].old, v.stills["100"].old], [true, false]);
  write(p.root, "src/layout.json", {});
  // The code changed: all of them are.
  fs.utimesSync(path.join(p.root, "src/Title.tsx"), new Date(), new Date(Date.now() + 5000));
  v = await p.project();
  assert.deepEqual([v.stills["30"].old, v.stills["100"].old], [true, true]);
  // One that fails, and one the command says nothing about.
  await p.post("/api/stills", { frames: [999, 998] });
  v = await p.drawn();
  assert.deepEqual([v.stills["999"].error, v.stills["998"].error], ["no such frame", "no still came back"]);
});

test("stills: a command that ends is said to have ended", async () => {
  const p = await opened({ stills: "exit 3" });
  await p.post("/api/stills", { frames: [30] });
  const v = await p.drawn();
  assert.match(v.stillsError, /ended \(3\)/);
  assert.match(v.stills["30"].error, /ended \(3\)/);
});

test("the stills command of `video.mjs stills` prints each file and its elements", async () => {
  const p = await opened();
  const out = await cli("stills", p.root, "S01");
  assert.deepEqual(out, { stills: [{ segment: "S01", frame: 30, file: path.join(p.root, "out/tome-video/f30.png"), error: null, elements: ["title", "logo"] }] });
});

test("a move is written back to the layout file, and the stills showing it are drawn again", async () => {
  const p = await opened();
  await p.post("/api/stills", { frames: [30, 100] });
  await p.drawn();
  const move = async (b) => json(await p.post("/api/move", b)).layout;
  assert.deepEqual(await move({ element: "title", dx: 4.6, dy: 0.2, s: 1.23456, other: 1 }), { title: { dx: 5, s: 1.235 } });
  assert.equal(read(p.root, "src/layout.json"), JSON.stringify({ title: { dx: 5, s: 1.235 } }, null, 1) + "\n");
  let v = await p.drawn();
  assert.deepEqual([v.stills["30"].old, v.stills["100"].old], [false, false]);
  assert.deepEqual(p.asked().at(-1).layout, { title: { dx: 5, s: 1.235 } });
  // Only the first segment shows the logo; the keys are kept in order; the frame on screen goes first.
  assert.deepEqual(Object.keys(await move({ element: "logo", dy: -3, frame: 30 })), ["logo", "title"]);
  await p.drawn();
  assert.deepEqual(p.asked().at(-1).jobs.map((j) => j.frame), [30]);
  // No move left, a scale out of range, and a reset take the element out.
  assert.deepEqual(await move({ element: "logo", dx: 0, s: 100 }), { title: { dx: 5, s: 1.235 } });
  assert.deepEqual(await move({ element: "title", reset: true }), {});
  assert.equal((await p.post("/api/move", { dx: 1 })).status, 400);
  await p.drawn();
});

test("a text in the picture: changed in the code when it is there once, else the agent's", async () => {
  const p = await opened();
  await p.post("/api/stills", { frames: [30] });
  await p.drawn();
  const change = async (from, to) => json(await p.post("/api/text", { segment: "S01", frame: 30, rect: [1, 2, 3, 4], from, to }));
  assert.deepEqual(await change("Big Title", "Big Title"), { same: true });
  assert.deepEqual(await change("Big Title", "$& New"), { changed: { file: "src/Title.tsx", line: 1, n: 1 } });
  assert.equal(read(p.root, "src/Title.tsx"), "export const a = '$& New';\n");
  await p.drawn();
  assert.deepEqual(await p.threads(), []);
  write(p.root, "src/Other.tsx", "\n'twice' 'twice'\n");
  const r = await change("twice", "once");
  assert.deepEqual(r.places, ["src/Other.tsx:2 (×2)"]);
  assert.equal(read(p.root, "src/Other.tsx"), "\n'twice' 'twice'\n");
  const { thread } = await p.take();
  assert.deepEqual([thread.id, thread.kind, thread.rect, thread.text], [r.sent, "text", [1, 2, 3, 4], { from: "twice", to: "once", places: r.places }]);
});

test("the versions file: read, chosen, written back, and a new line goes to the agent", async () => {
  const p = await opened({ versions: "src/versions.json" });
  assert.deepEqual((await p.project()).versions, {});
  const file = { S01: { chosen: "gone", extra: "kept", list: [{ id: "a" }, { id: "b", label: "Bigger", note: "n", line: "hello there", audio: "public/s01.wav", mine: 1 }, { label: "no id" }] }, S02: { list: [] } };
  write(p.root, "src/versions.json", file);
  let v = await p.project();
  assert.equal(v.versionsOn, true);
  assert.deepEqual(v.versions, { S01: { chosen: "a", list: [{ id: "a", label: "a" }, { id: "b", label: "Bigger", note: "n", line: "hello there", audio: "public/s01.wav" }] } });
  assert.ok(v.audio["S01~b"]);
  // A still of a version that is not chosen has its own key.
  await p.post("/api/stills", { frames: [30], versions: [{ frame: 30, segment: "S01", version: "b" }] });
  v = await p.drawn();
  assert.match(v.stills["30~S01~b"].file, /^v30-[0-9a-f]{16}\.png$/);
  assert.deepEqual(p.asked().flatMap((b) => b.jobs).find((j) => j.versions)?.versions, { S01: "b" });
  const chosen = json(await p.post("/api/version", { segment: "S01", chosen: "b", frame: 30 }));
  assert.equal(chosen.versions.S01.chosen, "b");
  // Only `chosen` is written; what the page does not know stays.
  assert.deepEqual(JSON.parse(read(p.root, "src/versions.json")), { ...file, S01: { ...file.S01, chosen: "b" } });
  await p.drawn();
  assert.deepEqual(p.asked().at(-1).versions, { S01: "b" });
  const { thread } = await p.take();
  assert.deepEqual([thread.id, thread.kind, thread.line, thread.version], [chosen.sent, "line", { from: "hello", to: "hello there" }, "b"]);
  assert.deepEqual([thread.versions.file, thread.versions.chosen], [path.join(p.root, "src/versions.json"), "b"]);
  // Version a has no line of its own: nothing for the agent.
  assert.equal(json(await p.post("/api/version", { segment: "S01", chosen: "a" })).sent, null);
  await p.drawn();
  // The still of the chosen frame was drawn with a; choosing b outside the page makes it old.
  write(p.root, "src/versions.json", { ...file, S01: { ...file.S01, chosen: "b" } });
  assert.equal((await p.project()).stills["30"].old, true);
  assert.equal((await p.post("/api/version", { segment: "S01", chosen: "z" })).status, 404);
  const none = await opened();
  assert.equal((await none.post("/api/version", { segment: "S01", chosen: "a" })).status, 400);
});

// ---- the server ----

test("an app embeds its page and finds a project's page by its folder or its file (/__tome/use, /__tome/works)", async () => {
  assert.equal(shell.embed, true);
  const a = await opened();
  const file = path.join(a.root, "tome-video.cut.json");
  write(a.root, "tome-video.cut.json", { title: "Cut", segments: "node segments.mjs", stills: "node stills.mjs", layout: "src/layout.cut.json" });
  const b = await cli("open", file);
  const works = await shell.worksOf({});
  assert.deepEqual(works.find((w) => w.root === a.root), { id: a.id, root: a.root, url: `/v/${a.id}`, title: "Promo" });
  assert.deepEqual(works.find((w) => w.root === file), { id: b.id, root: file, url: `/v/${b.id}`, title: "Cut" });
  // The server's own answers, as an app asks them.
  const use = await (await fetch(`${state.url}__tome/use`)).json();
  assert.equal(use.embed, true);
  const listed = (await (await fetch(`${state.url}__tome/works`)).json()).works;
  assert.deepEqual(listed.find((w) => w.root === a.root), { id: a.id, root: a.root, url: `/v/${a.id}`, title: "Promo" });
  assert.ok(listed.every((w) => path.isAbsolute(w.root) && w.url.startsWith("/v/")));
});

test("the page's embed mode: told through the host, driven by it, no request open out of sight", () => {
  const src = fs.readFileSync(path.join(path.dirname(script), "page/page.js"), "utf8");
  const css = fs.readFileSync(path.join(path.dirname(script), "page/page.css"), "utf8");
  assert.match(src, /get\("embed"\) === "team" \|\| Boolean\(host\?\.embed\)/);
  assert.match(src, /typeof host\?\.post !== "function"/);
  for (const type of ["ready", "commentsSent", "escapeUnhandled", "bubble", "counts", "serverLost", "serverBack"]) assert.match(src, new RegExp(`tell\\("${type}"`), type);
  assert.match(src, /tell\("ready", \{ boards: [^}]*hint: T\.readyHint/);
  const driven = src.slice(src.indexOf("window.tomeEmbed = {\n"));
  for (const name of ["setTheme", "closeBubble", "sendAll", "showPanel"]) assert.match(driven, new RegExp(`\\b${name}:`), name);
  assert.match(src, /visibilitychange[\s\S]{0,80}document\.hidden\) waiting\?\.abort\(\)/);
  assert.match(src, /e\?\.name === "AbortError"\) continue/);
  // Every rule of the embed mode is under html.embed.
  const rules = css.slice(css.indexOf("html.embed {"));
  assert.ok(rules.length > 0);
  for (const sel of rules.replace(/\/\*[\s\S]*?\*\//g, "").match(/^[^@{}\s][^{}]*\{/gm)) assert.match(sel, /^(html)?\.embed\b/, sel);
});

test("in an app's shell: the page tells it what it drew itself, a comment can be on a segment or on the whole video", async () => {
  assert.equal(shell.contract, 1, "/__tome/use says it follows the shell");
  const src = fs.readFileSync(path.join(path.dirname(script), "page/page.js"), "utf8");
  // Asked for only in a shell: a server from before the file has none.
  assert.match(src, /host\?\.shell \? \(await import\("\/__tome\/embed\.js"\)\)\.shellOf\(host, tell\)/);
  for (const type of ["work", "views", "tools", "selected", "threads", "changes"]) assert.match(src, new RegExp(`shell\\.tell\\("${type}"`), type);
  const asks = src.slice(src.indexOf("const shellAsks = {"), src.indexOf("// ---- keys ----"));
  for (const name of ["setView", "act", "say", "thread", "unpoint"]) assert.match(asks, new RegExp(`\\b${name}: `), name);
  // Said with a segment chosen: that one, no place. Said with nothing chosen: no anchor.
  const { ctx, id } = await opened();
  const post = (body) => handle(ctx, req("POST", `/api/comments?id=${id}`, body));
  assert.equal((await post({ op: "new", anchor: { segment: "S01", frame: 30, kind: "segment", version: null }, text: "too slow", send: true })).status, 200);
  assert.equal((await post({ op: "new", anchor: null, text: "ten seconds shorter", send: false })).status, 200);
  const [one, all] = JSON.parse((await handle(ctx, req("GET", `/api/comments?id=${id}`))).body).threads;
  assert.deepEqual([one.anchor.segment, one.anchor.kind, one.anchor.rect ?? null, threadState(one)], ["S01", "segment", null, "queued"]);
  assert.deepEqual([all.anchor, threadState(all)], [null, "pending"]);
});

test("only its own page may ask", async () => {
  const ctx = { build: "b1" };
  const status = async (headers) => (await handle(ctx, req("GET", "/api/projects", undefined, headers))).status;
  assert.equal(await status({}), 200);
  assert.equal(await status({ host: "localhost:9999", origin: "http://localhost:9999" }), 200);
  for (const headers of [
    { host: null },
    { host: "evil.example:4800" },
    { host: "127.0.0.1.evil.example:4800" },
    { host: "evil.localhost:4800" },
    { host: "127.0.0.1" },
    { origin: "https://evil.example" },
    { origin: "http://127.0.0.1:4720" },
    { "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "same-site" },
  ]) assert.equal(await status(headers), 403, JSON.stringify(headers));
  // The page itself, from any link, but only from this host.
  assert.equal((await handle(ctx, req("GET", "/", undefined, { "sec-fetch-site": "cross-site" }))).status, 200);
  assert.equal((await handle(ctx, req("GET", "/", undefined, { host: "evil.example:4800" }))).status, 403);
  for (const route of ["/v/0123456789abcdef", "/page.js", "/page.css", "/rec-worklet.js"]) assert.equal((await handle(ctx, req("GET", route))).status, 200, route);
  for (const route of ["/.x", "/..%2Fvideo.mjs", "/nothing.js"]) assert.equal((await handle(ctx, req("GET", route))).status, 404, route);
});

test("every write needs the page's own header", async () => {
  const p = await opened();
  for (const route of ["stills", "move", "version", "recording", "recording/trim", "recording/use", "recording/drop", "text", "comments", "comments/take"]) {
    const r = await handle(p.ctx, req("POST", `/api/${route}?id=${p.id}`, { element: "title", dx: 9, op: "new", text: "x" }, { "x-tome-video": null, "x-tome-md": "1" }));
    assert.equal(r.status, 403, route);
  }
  assert.deepEqual([await p.threads(), JSON.parse(read(p.root, "src/layout.json"))], [[], {}]);
});

test("only the files of opened projects", async () => {
  const p = await opened();
  const outside = path.join(tmp("tome-video-out-"), "out.txt");
  fs.writeFileSync(outside, "no");
  fs.symlinkSync(outside, path.join(p.root, "public/link.txt"));
  const get = (rel, headers, id = p.id) => handle(p.ctx, req("GET", `/f/${id}/${rel}`, undefined, headers));
  const ok = await get("public/s01.wav");
  assert.deepEqual([ok.status, ok.type, ok.body.toString()], [200, "audio/wav", "0123456789"]);
  const part = async (range) => {
    const r = await get("public/s01.wav", { range });
    return [r.status, r.body.toString(), r.headers["Content-Range"]];
  };
  assert.deepEqual(await part("bytes=2-4"), [206, "234", "bytes 2-4/10"]);
  assert.deepEqual(await part("bytes=-3"), [206, "789", "bytes 7-9/10"]);
  assert.deepEqual(await part("bytes=20-"), [416, "", "bytes */10"]);
  for (const bad of [".env", "node_modules/x/secret.txt", "public/link.txt", "public", "public/none.wav", `..%2F${path.basename(p.root)}%2Fsegments.json`, "public%2F..%2F..%2Fx", "%2Fetc%2Fhosts", "public%5Cs01.wav"]) assert.equal((await get(bad)).status, 404, bad);
  // A folder that was never opened, and one that was closed.
  assert.equal((await get("segments.json", {}, "0123456789abcdef")).status, 404);
  assert.equal((await get("segments.json")).status, 200);
  await cli("close", p.root);
  assert.equal((await get("segments.json")).status, 404);
  for (const route of ["project", "comments"]) assert.equal((await handle(p.ctx, req("GET", `/api/${route}?id=${p.id}`))).status, 404, route);
  assert.equal((await p.post("/api/move", { element: "title", dx: 1 })).status, 404);
});

test("the running server holds to the same rules", async () => {
  const ask = (headers, method = "GET", route = "/api/ping") =>
    new Promise((resolve, reject) => {
      const r = http.request({ host: "127.0.0.1", port: state.port, method, path: route, headers }, (res) => {
        res.resume();
        res.on("end", () => resolve(res));
      });
      r.on("error", reject);
      r.end();
    });
  const ok = await ask({});
  assert.equal(ok.statusCode, 200);
  assert.match(ok.headers["content-security-policy"], /default-src 'self'/);
  assert.equal((await ask({ host: `evil.example:${state.port}` })).statusCode, 403);
  assert.equal((await ask({}, "POST", "/api/comments/take?ms=0")).statusCode, 403);
  assert.equal((await ask({ "x-tome-video": "1" }, "POST", "/api/comments/take?ms=0")).statusCode, 200);
});

// ---- comments ----

test("comments: saved, sent, taken once, answered, resolved", async () => {
  const p = await opened();
  const comment = (b) => p.post("/api/comments", b);
  assert.deepEqual(await p.get("/api/comments"), { threads: [], listening: false });

  // Saved while no agent listens: an agent that waits does not get it.
  const anchor = { segment: "S01", frame: 30.2, kind: "picture", rect: [1.4, 2, 3, 4], element: { id: "title", box: [1, 2, 3, 4.5] }, more: 1 };
  const made = json(await comment({ op: "new", anchor, text: " bigger " })).thread;
  assert.deepEqual([made.n, made.sent, made.taken, made.resolved, made.messages[0].text], [1, null, null, false, "bigger"]);
  assert.deepEqual(made.anchor, { segment: "S01", frame: 30, kind: "picture", rect: [1, 2, 3, 4], element: { id: "title", box: [1, 2, 3, 5] } });
  assert.deepEqual(await p.take(1), { thread: null });
  assert.equal((await p.get("/api/comments")).listening, true); // it asks again in a moment

  // Sent: the waiting agent gets it, once, with the segment and how the project is changed.
  await p.post("/api/stills", { frames: [30] });
  await p.drawn();
  assert.ok(json(await comment({ op: "send", id: made.id })).thread.sent);
  const got = await p.take();
  assert.deepEqual(got.also, []);
  const t = got.thread;
  assert.deepEqual([t.id, t.n, t.project, t.kind, t.frame, t.rect, t.element.id, t.sent], [made.id, 1, p.root, "picture", 30, [1, 2, 3, 4], "title", true]);
  assert.deepEqual([t.segment.text, t.still, t.layout, t.howto], ["hello", path.join(p.root, "out/tome-video/f30.png"), path.join(p.root, "src/layout.json"), "lines are in segments.json\nthen make the voice"]);
  assert.deepEqual(await p.take(1), { thread: null });

  // The agent answers (no new send); the person's next words go out again and open it again.
  const reply = await cli("comment-reply", made.id, "done", "--resolve");
  assert.deepEqual([reply.resolved, reply.messages.at(-1).from, reply.messages.at(-1).text], [true, "agent", "done"]);
  await comment({ op: "say", id: made.id, text: "even bigger" });
  let [now] = await p.threads();
  assert.deepEqual([now.resolved, now.sent, now.taken], [false, null, null]);
  assert.deepEqual(await p.take(1), { thread: null });
  await comment({ op: "say", id: made.id, text: "send it", send: true });
  assert.deepEqual((await p.take()).thread.messages.map((m) => m.from), ["user", "agent", "user", "user"]);

  await comment({ op: "resolve", id: made.id });
  assert.equal((await p.threads())[0].resolved, true);
  assert.equal((await p.get("/api/projects")).projects.find((x) => x.id === p.id).open, 0);
  assert.equal((await cli("comment-resolve", made.id, "--reopen")).resolved, false);
  await comment({ op: "resolve", id: made.id });
  await comment({ op: "resolve", id: made.id, resolved: false });
  assert.equal((await p.threads())[0].resolved, false);
  assert.deepEqual((await cli("comments", p.root)).map((x) => x.id), [made.id]);
  await cli("comment-resolve", made.id);
  assert.deepEqual(await cli("comments", p.root), []);
  assert.equal((await cli("comments", p.root, "--all")).length, 1);

  // A waiting agent gets what is sent while it waits.
  const waiting = p.take(5000);
  setTimeout(() => comment({ op: "new", anchor: null, text: "the whole video", send: true }), 200);
  const late = (await waiting).thread;
  assert.deepEqual([late.kind, late.segment, late.frame, late.still, late.n], ["project", null, null, null, 2]);

  // What is not a comment, and another project's.
  for (const bad of [{ op: "new", text: " " }, { op: "new", text: "x".repeat(8001) }, { op: "new", anchor: { kind: "segment" }, text: "x" }, { op: "new", anchor: { segment: "S01", kind: "line", line: { to: " " } }, text: "x" }, { op: "new", anchor: { segment: "S01", kind: "recording" }, text: "x" }, { op: "nothing", id: made.id }, { op: "say" }]) assert.equal((await comment(bad)).status, 400, JSON.stringify(bad).slice(0, 80));
  const other = await opened();
  assert.equal((await other.post("/api/comments", { op: "resolve", id: made.id })).status, 404);
  assert.equal((await comment({ op: "send", id: "nothing" })).status, 404);
});

test("comments: an agent at work shows what it does, and words the person adds meanwhile reach it", async () => {
  const p = await opened();
  const comment = (b) => p.post("/api/comments", b);
  const made = json(await comment({ op: "new", anchor: { segment: "S01", frame: 30, kind: "picture", rect: [1, 2, 3, 4] }, text: "bigger", send: true })).thread;
  // Only a comment an agent took.
  await assert.rejects(cli("comment-status", made.id, "looking"), /not one an agent took/);
  assert.deepEqual((await p.take()).thread.steps, []);
  assert.deepEqual((await cli("comment-status", made.id, "  reading Title.tsx  ")).added, []);
  // Words added while it works stay with the work: still taken, not queued again.
  await comment({ op: "say", id: made.id, text: "and bolder", send: true });
  assert.equal(threadState((await p.threads())[0]), "taken");
  assert.deepEqual(await p.take(1), { thread: null });
  const step = await cli("comment-status", made.id, "changing the title's size");
  assert.deepEqual([step.steps, step.added.map((m) => m.text)], [2, ["and bolder"]]);
  // Added after the last step: the reply is refused once, saying them; then it goes.
  await comment({ op: "say", id: made.id, text: "blue, too", send: true });
  await assert.rejects(cli("comment-reply", made.id, "done"), /"blue, too"/);
  await cli("comment-reply", made.id, "bigger, bolder and blue");
  let [t] = await p.threads();
  assert.deepEqual([threadState(t), t.steps.map((x) => x.text)], ["answered", ["reading Title.tsx", "changing the title's size"]]);
  // The person's next words start a new round: the steps go.
  await comment({ op: "say", id: made.id, text: "smaller again", send: true });
  [t] = await p.threads();
  assert.deepEqual([threadState(t), t.steps.length], ["queued", 0]);
});

test("comments: some kinds need no words", async () => {
  const p = await opened();
  const words = async (anchor) => json(await p.post("/api/comments", { op: "new", anchor: { segment: "S01", ...anchor }, text: "" })).thread.messages[0].text;
  assert.equal(await words({ kind: "version" }), "再做一个版本");
  assert.equal(await words({ kind: "line", line: { from: "a", to: "b" } }), "改这句台词，重新生成语音");
  assert.equal(await words({ kind: "text", text: { from: "a", to: "b" } }), "把画面上的「a」改成「b」");
  assert.equal(await words({ kind: "recording", recording: { file: "r.wav" } }), "用我录的这条（r.wav）替换这段的配音");
});

test("comments: one sent alone goes alone; Send all sends the pending ones together", async () => {
  const a = await opened();
  const b = await opened();
  const add = async (p, text, send) => json(await p.post("/api/comments", { op: "new", anchor: null, text, send })).thread;
  const texts = (got) => [got.thread, ...got.also].map((t) => t.messages.at(-1).text);

  // Kept pending; a resolved one and one the agent answered last are not pending; nor is another project's.
  await add(a, "note one");
  await add(a, "note two");
  const resolved = await add(a, "resolved note");
  await a.post("/api/comments", { op: "resolve", id: resolved.id });
  const answered = await add(a, "answered note");
  await cli("comment-reply", answered.id, "answer");
  await add(b, "the other project's note");
  assert.deepEqual(await a.take(1), { thread: null });

  // Sent alone: a new comment, more words on a thread, a thread sent, a kind the page sends at once.
  await add(a, "now send", true);
  assert.deepEqual(texts(await a.take()), ["now send"]);
  const talk = await add(a, "talk");
  await a.post("/api/comments", { op: "say", id: talk.id, text: "more", send: true });
  assert.deepEqual(texts(await a.take()), ["more"]);
  const one = await add(a, "to send");
  await a.post("/api/comments", { op: "send", id: one.id });
  assert.deepEqual(texts(await a.take()), ["to send"]);
  await a.post("/api/comments", { op: "new", anchor: { segment: "S01", kind: "version" }, text: "", send: true });
  assert.deepEqual(texts(await a.take()), ["再做一个版本"]);

  // Send all: the pending ones of that project, as one batch, in the order written.
  const all = json(await a.post("/api/comments", { op: "send-all" }));
  assert.deepEqual(all.threads.map((t) => t.messages.at(-1).text), ["note one", "note two"]);
  const got = await a.take();
  assert.deepEqual(texts(got), ["note one", "note two"]);
  assert.deepEqual([got.thread, ...got.also].map((t) => t.batch), [all.batch, all.batch]);
  assert.deepEqual((await a.threads()).filter((t) => !t.sent).map((t) => t.id), [resolved.id, answered.id]);
  assert.deepEqual(await b.take(1), { thread: null });
  assert.deepEqual((await b.threads()).map((t) => t.sent), [null]);
});

test("review: pending ones change, go together, queue in order, and come back", async () => {
  const p = await opened();
  const post = (body) => p.post("/api/comments", body);
  const said = (x) => x.messages.at(-1).text;
  const mk = async (text, send = false) => json(await post({ op: "new", anchor: null, text, send })).thread;

  // Kept pending: changed, deleted; only a pending one can be.
  const p1 = await mk("first");
  const p2 = await mk("second, to delete");
  const p3 = await mk("third");
  assert.equal(threadState(p1), "pending");
  assert.equal(json(await post({ op: "edit", id: p1.id, text: " first, changed " })).thread.messages[0].text, "first, changed");
  assert.equal(json(await post({ op: "drop", id: p2.id })).thread, null);
  assert.deepEqual((await p.threads()).map(said), ["first, changed", "third"]);
  assert.equal((await post({ op: "edit", id: p1.id, text: "" })).status, 400);

  // A single one sent before them; then all pending go together, one batch, in the order written.
  const single = await mk("alone, first in line", true);
  assert.equal((await post({ op: "edit", id: single.id, text: "x" })).status, 400);
  assert.equal((await post({ op: "drop", id: single.id })).status, 400);
  const all = json(await post({ op: "send-all" }));
  assert.deepEqual(all.threads.map(said), ["first, changed", "third"]);
  assert.match(all.batch, /^[0-9a-f]{8}$/);
  assert.deepEqual((await p.threads()).filter((x) => x.id !== single.id).map((x) => [threadState(x), x.batch]), [["queued", all.batch], ["queued", all.batch]]);
  assert.deepEqual(json(await post({ op: "send-all" })), { threads: [], batch: null });

  // One of the batch withdrawn goes back to pending, alone; sent again it is no longer in the batch.
  assert.equal(threadState(json(await post({ op: "unsend", id: p3.id })).thread), "pending");
  assert.equal((await p.threads()).find((x) => x.id === p3.id).batch, null);
  assert.equal((await post({ op: "unsend", id: p3.id })).status, 400);
  await post({ op: "send", id: p3.id });
  assert.equal((await post({ op: "send", id: p3.id })).status, 400);

  // An agent comes back: everything queued, in the order sent; each says what it is.
  const got = await p.take();
  const list = [got.thread, ...got.also];
  assert.deepEqual(list.map(said), ["alone, first in line", "first, changed", "third"]);
  assert.deepEqual(list.map((x) => x.batch), [null, all.batch, null]);
  assert.deepEqual(list.map((x) => x.state), ["taken", "taken", "taken"]);
  assert.deepEqual(Object.keys(got.thread), ["id", "n", "project", "kind", "segment", "frame", "rect", "element", "line", "text", "recording", "still", "layout", "version", "versions", "howto", "messages", "steps", "state", "sent", "batch", "resolved"]);
  assert.deepEqual(await p.take(1), { thread: null });
  assert.equal((await post({ op: "unsend", id: p1.id })).status, 400);

  // Answered; a reply kept pending, then deleted: the thread is answered again. One the agent answered is not taken again.
  await cli("comment-reply", p1.id, "changed it");
  const of = async (id) => (await p.threads()).find((x) => x.id === id);
  assert.equal(threadState(await of(p1.id)), "answered");
  await post({ op: "say", id: p1.id, text: "and the title too" });
  assert.equal(threadState(await of(p1.id)), "pending");
  assert.equal(json(await post({ op: "drop", id: p1.id })).thread.messages.length, 2);
  assert.equal(threadState(await of(p1.id)), "answered");
  const queued = await mk("answered before it was taken", true);
  await cli("comment-reply", queued.id, "answered from the list");
  assert.deepEqual(await p.take(1), { thread: null });
  assert.deepEqual(json(await post({ op: "send-all" })).threads, []);
});

test("comments --wait prints {…thread, also, next}: everything queued, in the order sent", async () => {
  const p = await opened();
  // Sent while no agent waits: they queue (one alone, then two together).
  await p.post("/api/comments", { op: "new", anchor: null, text: "alone", send: true });
  await p.post("/api/comments", { op: "new", anchor: null, text: "a note" });
  await p.post("/api/comments", { op: "new", anchor: { segment: "S02", kind: "segment" }, text: "go" });
  const { batch } = json(await p.post("/api/comments", { op: "send-all" }));
  const got = await cli("comments", p.root, "--wait");
  assert.deepEqual([got.messages[0].text, got.state, got.batch, got.also.map((t) => [t.messages[0].text, t.segment?.id ?? null, t.batch])], ["alone", "taken", null, [["a note", null, batch], ["go", "S02", batch]]]);
  assert.equal(got.project, p.root);
  assert.ok(got.next.endsWith(`comments ${JSON.stringify(p.root)} --wait`));

  // One sent while an agent waits goes to it at once, alone.
  const waiting = cli("comments", p.root, "--wait");
  await until(async () => {
    const res = await fetch(`${state.url}api/comments?id=${p.id}`);
    return (await res.json()).listening;
  });
  await p.post("/api/comments", { op: "new", anchor: null, text: "now" });
  await p.post("/api/comments", { op: "new", anchor: { segment: "S01", kind: "segment" }, text: "live", send: true });
  const live = await waiting;
  assert.deepEqual([live.messages[0].text, live.also], ["live", []]);
});

test("every word the page says has its 中文 and English", () => {
  const src = fs.readFileSync(path.join(path.dirname(script), "page/page.js"), "utf8");
  const zh = src.slice(src.indexOf("const T = ZH"), src.indexOf("\n  : {"));
  const en = src.slice(src.indexOf("\n  : {"), src.indexOf("\n    };"));
  // The names in a table: strings dropped first, so a colon in the words is not taken for one.
  const names = (table) => new Set([...table.replace(/"(?:[^"\\]|\\.)*"|`[^`]*`/g, '""').matchAll(/(?:^|[{,])\s*([a-zA-Z]\w*):/gm)].map((m) => m[1]));
  const said = new Set([...src.slice(src.indexOf("\n    };")).matchAll(/\bT\.(\w+)/g)].map((m) => m[1]));
  assert.ok(said.size > 40);
  for (const [name, table] of [["中文", names(zh)], ["English", names(en)]]) {
    assert.deepEqual([...said].filter((s) => !table.has(s)), [], `missing in ${name}`);
    assert.deepEqual([...table].filter((s) => !said.has(s)), [], `unused in ${name}`);
  }
});
