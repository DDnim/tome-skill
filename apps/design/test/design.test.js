// The tome-design skill: the design's files as the page reads them, what
// `check` says, and the server's rules (only opened designs, only files in
// their folder, boards in a sandbox, comments).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Its notes go to a folder of the test's own.
process.env.TOME_DESIGN_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-design-home-")));
const scripts = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../skills/tome-design/scripts");
const { checkDesign, cleanAnchor, Comments, Designs, handle, shell, threadState, htmlProblems, makeDesign, readIndex, relParts, withProbe } = await import(path.join(scripts, "design.mjs"));

const PAGE = '<!doctype html><html><head><meta charset="utf-8"></head><body><p>hi</p></body></html>';

function folder(index = { title: "Flow", boards: [{ file: "Main.html", x: 0, y: 0, w: 390, h: 844 }, { file: "screens/Home.html", title: "Home", x: 470, y: 0, w: 390, h: 844 }] }) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-design-")));
  fs.mkdirSync(path.join(dir, "screens"));
  fs.mkdirSync(path.join(dir, ".git"));
  fs.writeFileSync(path.join(dir, "design.json"), JSON.stringify(index));
  fs.writeFileSync(path.join(dir, "Main.html"), PAGE);
  fs.writeFileSync(path.join(dir, "screens/Home.html"), PAGE);
  fs.writeFileSync(path.join(dir, "logo.svg"), "<svg/>");
  fs.writeFileSync(path.join(dir, ".git/config"), "secret");
  return dir;
}
function req(method, target, body, headers = {}) {
  const url = new URL(target, "http://x");
  const h = { host: "127.0.0.1:4760", ...headers };
  if (method !== "GET" && !("x-tome-design" in headers)) h["x-tome-design"] = "1";
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  return { method, path: decodeURIComponent(url.pathname), query: url.searchParams, headers: h, body: Buffer.from(body === undefined ? "" : JSON.stringify(body)) };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));

test("paths inside a design: no way out, nothing hidden", () => {
  assert.deepEqual(relParts("screens/Home.html"), ["screens", "Home.html"]);
  for (const bad of ["", "/etc/passwd", "../x.html", "a/../b.html", ".git/config", "a/.hidden/b.html", "a\\b.html", "a//b.html", "a\0.html"]) assert.equal(relParts(bad), null, bad);
});

test("the index as the page reads it, and what is wrong with it", () => {
  const dir = folder();
  const index = readIndex(dir);
  assert.equal(index.title, "Flow");
  assert.deepEqual(index.boards.map((b) => [b.file, b.title, b.exists]), [["Main.html", null, true], ["screens/Home.html", "Home", true]]);
  assert.deepEqual(index.problems, []);
  assert.deepEqual(checkDesign(dir), []);

  fs.writeFileSync(
    path.join(dir, "design.json"),
    JSON.stringify({ boards: [{ file: "Main.html", x: 0, y: 0, w: 390, h: 844 }, { file: "Main.html", x: 0, y: 0, w: 1, h: 1 }, { file: "../out.html", x: 0, y: 0, w: 100, h: 100 }, { file: "Gone.html", x: 100, y: 0, w: 390, h: 100 }], notes: [{ x: 0 }] }),
  );
  const problems = checkDesign(dir).map((p) => `${p.file}: ${p.problem}`).join("\n");
  for (const words of ["`title` is missing", "listed twice", "boards[2].file", "Gone.html: boards[3] names it", "overlap", "notes[0] needs", "screens/Home.html: an HTML file that design.json does not list"]) assert.match(problems, new RegExp(words.replace(/[`[\]().]/g, "\\$&")), words);
  fs.writeFileSync(path.join(dir, "design.json"), "{ not json");
  assert.match(readIndex(dir).problems[0].problem, /not JSON/);
});

test("what check says about a board's HTML", () => {
  assert.deepEqual(htmlProblems(PAGE), []);
  assert.deepEqual(htmlProblems('<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter"></head><body><a href="https://example.com">x</a></body></html>'), []);
  const bad = htmlProblems('<div><img src="https://example.com/a.png"><iframe></iframe><style>b{background:url(https://x.example/b.png)}</style></div>').join("\n");
  for (const words of ["not a whole page", "meta charset", "<iframe>", "loads from the web", "CSS url()"]) assert.ok(bad.includes(words), words);
});

test("a new design: its folder and index, a free name", () => {
  const parent = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-design-new-")));
  const a = makeDesign("登录 / 流程", parent);
  const b = makeDesign("登录 / 流程", parent);
  assert.equal(path.basename(a), "登录 - 流程");
  assert.equal(path.basename(b), "登录 - 流程 2");
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(a, "design.json"), "utf8")), { title: "登录 / 流程", boards: [], notes: [] });
  assert.equal(makeDesign("..", parent), path.join(parent, "design"));
});

test("the probe goes into a board's HTML", () => {
  assert.equal(withProbe("<html><body>x</body></html>"), '<html><body>x<script src="/probe.js"></script></body></html>');
  assert.equal(withProbe("x"), 'x<script src="/probe.js"></script>');
});

test("only opened designs, only their own files, boards in a sandbox", async () => {
  const dir = folder();
  const ctx = {};
  const d = new Designs().add(dir);
  assert.throws(() => new Designs().add(path.join(dir, "screens")), /no design\.json/);
  const list = json(await handle(ctx, req("GET", "/api/designs"))).designs;
  assert.ok(list.some((x) => x.id === d.id && x.boards === 2));
  const design = json(await handle(ctx, req("GET", `/api/design?id=${d.id}`)));
  assert.equal(design.boards.length, 2);
  assert.ok(design.rev && design.boards.every((b) => b.rev));

  const board = await handle(ctx, req("GET", `/f/${d.id}/screens/Home.html`));
  assert.equal(board.status, 200);
  assert.match(board.body.toString(), /<script src="\/probe\.js"><\/script><\/body>/);
  assert.match(board.headers["Content-Security-Policy"], /^sandbox allow-scripts;/);
  assert.match(board.headers["Content-Security-Policy"], /connect-src 'none'/);
  assert.equal((await handle(ctx, req("GET", `/f/${d.id}/logo.svg`))).type, "image/svg+xml");
  for (const bad of [`/f/${d.id}/.git/config`, `/f/${d.id}/../x`, `/f/${d.id}/nothing.png`, `/f/0000000000000000/Main.html`]) assert.notEqual((await handle(ctx, req("GET", bad))).status, 200, bad);
  // A link out of the folder is not followed.
  fs.symlinkSync("/etc/hosts", path.join(dir, "hosts.txt"));
  assert.equal((await handle(ctx, req("GET", `/f/${d.id}/hosts.txt`))).status, 404);

  // A change to a board: a new revision of it and of the whole.
  fs.writeFileSync(path.join(dir, "Main.html"), PAGE.replace("hi", "changed"));
  const after = json(await handle(ctx, req("GET", `/api/wait?id=${d.id}&rev=${design.rev}&ms=0`)));
  assert.notEqual(after.rev, design.rev);
  assert.notEqual(after.boards[0].rev, design.boards[0].rev);
  assert.equal(after.boards[1].rev, design.boards[1].rev);
  assert.equal(json(await handle(ctx, req("GET", `/api/wait?id=${d.id}&rev=${after.rev}&ms=0`))).rev, after.rev);
});

test("an app embeds its page and finds a design's page by its folder (/__tome/use, /__tome/works)", async () => {
  assert.equal(shell.embed, true);
  const dir = folder();
  const ctx = {};
  const d = new Designs().add(dir);
  const works = await shell.worksOf(ctx);
  assert.deepEqual(works.find((w) => w.root === dir), { id: d.id, root: dir, url: `/d/${d.id}`, title: "Flow" });
  const listed = json(await handle(ctx, req("GET", "/api/designs"))).designs.find((x) => x.root === dir);
  assert.equal(listed.id, d.id, "/api/designs is as it was");
});

test("only its own page may ask", async () => {
  const ctx = {};
  assert.equal((await handle(ctx, req("GET", "/api/designs", undefined, { host: "evil.example:4760" }))).status, 403);
  assert.equal((await handle(ctx, req("GET", "/api/designs", undefined, { origin: "http://evil.example" }))).status, 403);
  // A board's scripts run in a sandbox: their origin is "null".
  assert.equal((await handle(ctx, req("GET", "/api/designs", undefined, { origin: "null" }))).status, 403);
  assert.equal((await handle(ctx, req("GET", "/api/designs", undefined, { "sec-fetch-site": "cross-site" }))).status, 403);
  assert.equal((await handle(ctx, req("POST", "/api/comments?id=x", {}, { "x-tome-design": null }))).status, 403);
  assert.equal((await handle(ctx, req("GET", "/page.js"))).status, 200);
  assert.equal((await handle(ctx, req("GET", "/d/0123456789abcdef"))).type, "text/html; charset=utf-8");
  assert.equal((await handle(ctx, req("GET", "/.hidden"))).status, 404);
});

test("comments: saved, sent, taken by a waiting agent, answered", async () => {
  const dir = folder();
  const ctx = {};
  const d = new Designs().add(dir);
  const post = (body) => handle(ctx, req("POST", `/api/comments?id=${d.id}`, body));
  const where = { board: "Main.html", rect: [10, 20, 100, 40.4], element: { path: "#go", tag: "button", text: "Sign in", html: "<button id=go>Sign in</button>" } };
  const note = json(await post({ op: "new", anchor: where, text: "  bigger  " })).thread;
  assert.equal(note.n, 1);
  assert.deepEqual(note.anchor.rect, [10, 20, 100, 40]);
  assert.equal(note.messages[0].text, "bigger");
  assert.equal(note.sent, null);
  const whole = json(await post({ op: "new", anchor: null, text: "darker overall", send: true })).thread;
  assert.ok(whole.sent);

  const taken = json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`)));
  // Sent alone: the pending one stays, until it is sent too.
  assert.deepEqual([taken.thread.n, taken.also.length], [2, 0]);
  assert.equal(taken.thread.board, null);
  assert.equal(json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`))).thread, null);
  await post({ op: "send", id: note.id });
  const later = json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`))).thread;
  assert.equal(later.n, 1);
  assert.equal(later.board, "Main.html");
  assert.equal(later.file, path.join(dir, "Main.html"));
  assert.equal(later.element.path, "#go");

  assert.equal(json(await post({ op: "resolve", id: note.id })).thread.resolved, true);
  const r = json(await handle(ctx, req("GET", `/api/comments?id=${d.id}`)));
  assert.equal(r.threads.length, 2);
  assert.equal(r.listening, true); // an agent asked a moment ago
  for (const bad of [{ op: "new", text: "" }, { op: "new", anchor: { board: "../x.html", rect: [0, 0, 1, 1] }, text: "x" }, { op: "new", anchor: { board: "Main.html" }, text: "x" }, { op: "nothing", id: note.id }]) assert.equal((await post(bad)).status, 400, JSON.stringify(bad));
  assert.deepEqual(cleanAnchor({ board: "Main.html", rect: [0, 0, 1, 1], elements: [{ path: "p", tag: "p", text: "t", html: "<p>t</p>" }] }).elements, [{ path: "p", tag: "p", text: "t" }]);
});

test("the queue Agent Tome reads: what waits for an agent, nothing taken", async () => {
  const dir = folder();
  const ctx = {};
  const d = new Designs().add(dir);
  const queue = async () => json(await handle(ctx, req("GET", "/api/queue"))).docs.find((x) => x.id === d.id);
  assert.deepEqual(await queue(), { id: d.id, root: dir, title: "Flow", arg: dir, queued: 0, since: null, listening: false });
  const sent = json(await handle(ctx, req("POST", `/api/comments?id=${d.id}`, { op: "new", anchor: null, text: "darker", send: true }))).thread;
  const q = await queue();
  assert.deepEqual([q.queued, q.since, q.listening], [1, sent.sent, false]);
  assert.equal((await queue()).queued, 1); // asking takes nothing
  assert.equal(json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`))).thread.id, sent.id);
  assert.deepEqual([(await queue()).queued, (await queue()).listening], [0, true]);
  assert.equal((await handle(ctx, req("GET", "/api/queue", undefined, { "sec-fetch-site": "cross-site" }))).status, 403);
});

test("review: pending ones change, go together, queue in order, and come back", async () => {
  const ctx = {};
  const a = new Designs().add(folder());
  const c = new Designs().add(folder());
  const post = (d, body) => handle(ctx, req("POST", `/api/comments?id=${d.id}`, body));
  const threads = async (d) => json(await handle(ctx, req("GET", `/api/comments?id=${d.id}`))).threads;
  const take = async (ms) => json(await handle(ctx, req("POST", `/api/comments/take?ms=${ms}`)));
  const said = (x) => x.messages.at(-1).text;
  const mk = async (d, text, send = false) => json(await post(d, { op: "new", anchor: null, text, send })).thread;

  // Kept pending: changed, deleted; only a pending one can be.
  const p1 = await mk(c, "first");
  const p2 = await mk(c, "second, to delete");
  const p3 = await mk(c, "third");
  assert.equal(threadState(p1), "pending");
  assert.equal(json(await post(c, { op: "edit", id: p1.id, text: " first, changed " })).thread.messages[0].text, "first, changed");
  assert.equal(json(await post(c, { op: "drop", id: p2.id })).thread, null);
  assert.deepEqual((await threads(c)).map(said), ["first, changed", "third"]);
  assert.equal((await post(c, { op: "edit", id: p1.id, text: "" })).status, 400);

  // A single one sent before them; then all pending go together, one batch, in the order written.
  const single = await mk(a, "alone, first in line", true);
  assert.equal((await post(a, { op: "edit", id: single.id, text: "x" })).status, 400);
  assert.equal((await post(a, { op: "drop", id: single.id })).status, 400);
  await new Promise((r) => setTimeout(r, 5)); // sent a moment later than it, as a person would
  const all = json(await post(c, { op: "send-all" }));
  assert.deepEqual(all.threads.map(said), ["first, changed", "third"]);
  assert.match(all.batch, /^[0-9a-f]{8}$/);
  assert.deepEqual((await threads(c)).map((x) => [threadState(x), x.batch]), [["queued", all.batch], ["queued", all.batch]]);
  assert.deepEqual(json(await post(c, { op: "send-all" })), { threads: [], batch: null });

  // One of the batch withdrawn goes back to pending, alone; sent again it is no longer in the batch.
  assert.equal(threadState(json(await post(c, { op: "unsend", id: p3.id })).thread), "pending");
  assert.equal((await threads(c)).find((x) => x.id === p3.id).batch, null);
  assert.equal((await post(c, { op: "unsend", id: p3.id })).status, 400);
  await post(c, { op: "send", id: p3.id });
  assert.equal((await post(c, { op: "send", id: p3.id })).status, 400);

  // An agent comes back: everything queued, of every design, in the order sent; each says what it is.
  const got = await take(1000);
  const list = [got.thread, ...got.also];
  assert.deepEqual(list.map(said), ["alone, first in line", "first, changed", "third"]);
  assert.deepEqual(list.map((x) => x.batch), [null, all.batch, null]);
  assert.deepEqual(list.map((x) => x.state), ["taken", "taken", "taken"]);
  assert.deepEqual(Object.keys(got.thread), ["id", "n", "design", "board", "file", "rect", "element", "elements", "messages", "steps", "state", "sent", "batch", "resolved"]);
  assert.equal((await take(1)).thread, null);
  assert.equal((await post(c, { op: "unsend", id: p1.id })).status, 400);

  // Answered; a reply kept pending, then deleted: the thread is answered again. One the agent answered is not taken again.
  const comments = new Comments();
  comments.say(p1.id, "agent", "changed it");
  assert.equal(threadState((await threads(c))[0]), "answered");
  await post(c, { op: "say", id: p1.id, text: "and the title too" });
  assert.equal(threadState((await threads(c))[0]), "pending");
  assert.equal(json(await post(c, { op: "drop", id: p1.id })).thread.messages.length, 2);
  assert.equal(threadState((await threads(c))[0]), "answered");
  const queued = await mk(c, "answered before it was taken", true);
  comments.say(queued.id, "agent", "answered from the list");
  assert.equal((await take(1)).thread, null);
  assert.deepEqual(json(await post(c, { op: "send-all" })).threads, []);
});

test("an agent at work: what it does shows, and words the person adds meanwhile reach it", async () => {
  const dir = folder();
  const ctx = {};
  const d = new Designs().add(dir);
  const post = (body) => handle(ctx, req("POST", `/api/comments?id=${d.id}`, body));
  const where = { board: "Main.html", rect: [0, 0, 10, 10] };
  const x = json(await post({ op: "new", anchor: where, text: "bigger", send: true })).thread;
  const comments = new Comments();
  // Only a comment an agent took.
  assert.throws(() => comments.status(x.id, "looking"), /not one an agent took/);
  const got = json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`))).thread;
  assert.deepEqual(got.steps, []);
  assert.deepEqual(comments.status(x.id, "  reading Main.html  ").added, []);
  // Words the person adds while it works stay with the work: still taken, not queued again.
  await post({ op: "say", id: x.id, text: "and bolder", send: true });
  let t = json(await handle(ctx, req("GET", `/api/comments?id=${d.id}`))).threads[0];
  assert.equal(threadState(t), "taken");
  assert.equal(json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`))).thread, null);
  const step = comments.status(x.id, "changing .title");
  assert.deepEqual(step.added.map((m) => m.text), ["and bolder"]);
  assert.deepEqual(step.thread.steps.map((s) => s.text), ["reading Main.html", "changing .title"]);
  // Added after the last step: the reply is refused once, saying them; then it goes.
  await post({ op: "say", id: x.id, text: "blue, too", send: true });
  assert.throws(() => comments.say(x.id, "agent", "done"), /"blue, too"/);
  comments.say(x.id, "agent", "bigger, bolder and blue");
  t = json(await handle(ctx, req("GET", `/api/comments?id=${d.id}`))).threads[0];
  assert.equal(threadState(t), "answered");
  assert.equal(t.steps.length, 2);
  // The person's next words start a new round: the steps go.
  await post({ op: "say", id: x.id, text: "smaller again", send: true });
  t = json(await handle(ctx, req("GET", `/api/comments?id=${d.id}`))).threads[0];
  assert.deepEqual([threadState(t), t.steps.length], ["queued", 0]);
});

test("every word the page says has its 中文 and 日本語", () => {
  const src = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  const said = new Set([...src.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]));
  assert.ok(said.size > 10);
  for (const name of ["zh", "ja"]) {
    const table = src.slice(src.indexOf(`const ${name} = {`), src.indexOf("};", src.indexOf(`const ${name} = {`)));
    const keys = new Set([...table.matchAll(/^\s*"((?:[^"\\]|\\.)*)":/gm)].map((m) => m[1]));
    assert.deepEqual([...said].filter((s) => !keys.has(s)), [], `missing in ${name}`);
    assert.deepEqual([...keys].filter((s) => !said.has(s)), [], `unused in ${name}`);
  }
});
