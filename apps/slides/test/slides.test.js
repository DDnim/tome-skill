// The tome-slides skill: the deck's files as the page reads them, what
// `check` says, the print page, and the server's rules (only opened decks,
// only files in their folder, slides in a sandbox, comments).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Its notes go to a folder of the test's own.
process.env.TOME_SLIDES_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-slides-home-")));
const scripts = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../skills/tome-slides/scripts");
const { checkDeck, cleanAnchor, Comments, Decks, handle, shell, threadState, htmlProblems, makeDeck, printPage, readIndex, relParts, withProbe } = await import(path.join(scripts, "slides.mjs"));

const PAGE = '<!doctype html><html><head><meta charset="utf-8"></head><body><p>hi</p></body></html>';

function folder(index = { title: "Q3", slides: [{ file: "01.html", notes: "Say hi." }, { file: "part/02.html", title: "Plan", transition: "slide" }] }) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-slides-")));
  fs.mkdirSync(path.join(dir, "part"));
  fs.mkdirSync(path.join(dir, ".git"));
  fs.mkdirSync(path.join(dir, "exports"));
  fs.writeFileSync(path.join(dir, "deck.json"), JSON.stringify(index));
  fs.writeFileSync(path.join(dir, "01.html"), PAGE);
  fs.writeFileSync(path.join(dir, "part/02.html"), PAGE);
  fs.writeFileSync(path.join(dir, "theme.css"), "body{}");
  fs.writeFileSync(path.join(dir, "exports/old.html"), PAGE);
  fs.writeFileSync(path.join(dir, ".git/config"), "secret");
  return dir;
}
function req(method, target, body, headers = {}) {
  const url = new URL(target, "http://x");
  const h = { host: "127.0.0.1:4770", ...headers };
  if (method !== "GET" && !("x-tome-slides" in headers)) h["x-tome-slides"] = "1";
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  return { method, path: decodeURIComponent(url.pathname), query: url.searchParams, headers: h, body: Buffer.from(body === undefined ? "" : JSON.stringify(body)) };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));

test("paths inside a deck: no way out, nothing hidden", () => {
  assert.deepEqual(relParts("part/02.html"), ["part", "02.html"]);
  for (const bad of ["", "/etc/passwd", "../x.html", "a/../b.html", ".git/config", "a/.hidden/b.html", "a\\b.html", "a//b.html", "a\0.html"]) assert.equal(relParts(bad), null, bad);
});

test("the index as the page reads it, and what is wrong with it", () => {
  const dir = folder();
  const index = readIndex(dir);
  assert.equal(index.title, "Q3");
  assert.deepEqual(index.size, [1920, 1080]);
  assert.equal(index.transition, "fade");
  assert.deepEqual(index.slides.map((s) => [s.file, s.title, s.notes, s.transition, s.exists]), [["01.html", null, "Say hi.", null, true], ["part/02.html", "Plan", "", "slide", true]]);
  assert.deepEqual(index.problems, []);
  // What export made is not a slide.
  assert.deepEqual(checkDeck(dir), []);

  fs.writeFileSync(
    path.join(dir, "deck.json"),
    JSON.stringify({ size: [10, 10], transition: "spin", slides: [{ file: "01.html", notes: 3 }, { file: "01.html" }, { file: "../out.html" }, { file: "Gone.html", transition: "zoom" }] }),
  );
  const problems = checkDeck(dir).map((p) => `${p.file}: ${p.problem}`).join("\n");
  for (const words of ["`title` is missing", "`size` is [width, height]", "`transition` is one of", "slides[0].notes is text", "listed twice", "slides[2].file", "slides[3].transition", "Gone.html: slides[3] names it", "part/02.html: an HTML file that deck.json does not list"]) assert.match(problems, new RegExp(words.replace(/[`[\]().]/g, "\\$&")), words);
  assert.equal(readIndex(dir).size.join(), "1920,1080");
  fs.writeFileSync(path.join(dir, "deck.json"), "{ not json");
  assert.match(readIndex(dir).problems[0].problem, /not JSON/);
});

test("what check says about a slide's HTML", () => {
  assert.deepEqual(htmlProblems(PAGE), []);
  assert.deepEqual(htmlProblems('<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter"></head><body><a href="https://example.com">x</a><li data-step="2">b</li></body></html>'), []);
  const bad = htmlProblems('<div><img src="https://example.com/a.png"><iframe></iframe><style>b{background:url(https://x.example/b.png)}</style><p data-step="first">x</p></div>').join("\n");
  for (const words of ["not a whole page", "meta charset", "<iframe>", "loads from the web", "CSS url()", "data-step is a whole number"]) assert.ok(bad.includes(words), words);
});

test("a new deck: its folder and index, a free name", () => {
  const parent = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-slides-new-")));
  const a = makeDeck("季度 / 回顾", parent);
  const b = makeDeck("季度 / 回顾", parent);
  assert.equal(path.basename(a), "季度 - 回顾");
  assert.equal(path.basename(b), "季度 - 回顾 2");
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(a, "deck.json"), "utf8")), { title: "季度 / 回顾", size: [1920, 1080], slides: [] });
  assert.equal(makeDeck("..", parent), path.join(parent, "deck"));
  // A claude-slides deck is not taken for one.
  fs.mkdirSync(path.join(parent, "cs/project"), { recursive: true });
  fs.writeFileSync(path.join(parent, "cs/project/deck.json"), "{}");
  assert.throws(() => Decks.rootOf(path.join(parent, "cs")), /claude-slides deck/);
});

test("the probe goes into a slide's HTML", () => {
  assert.equal(withProbe("<html><body>x</body></html>"), '<html><body>x<script src="/probe.js"></script></body></html>');
  assert.equal(withProbe("x"), 'x<script src="/probe.js"></script>');
});

test("the print page: every slide that exists, at the deck's size", async () => {
  const dir = folder({ title: "A <b> & c", size: [1280, 720], slides: [{ file: "01.html" }, { file: "Gone.html" }, { file: "part/02.html", title: '"Plan"' }] });
  const d = new Decks().add(dir);
  const html = printPage(new Decks().read(d.id));
  assert.match(html, /@page \{ size: 1280px 720px; margin: 0; \}/);
  assert.equal((html.match(/<iframe /g) ?? []).length, 2);
  assert.match(html, new RegExp(`src="/f/${d.id}/part/02\\.html\\?clip=1&amp;r=`));
  assert.match(html, /<title>A &lt;b&gt; &amp; c<\/title>/);
  assert.match(html, /title="&quot;Plan&quot;"/);
  const r = await handle({}, req("GET", `/print/${d.id}`));
  assert.equal(r.status, 200);
  assert.equal(r.type, "text/html; charset=utf-8");
  assert.equal((await handle({}, req("GET", "/print/0000000000000000"))).status, 404);
});

test("only opened decks, only their own files, slides in a sandbox", async () => {
  const dir = folder();
  const ctx = {};
  const d = new Decks().add(dir);
  assert.throws(() => new Decks().add(path.join(dir, "part")), /no deck\.json/);
  const list = json(await handle(ctx, req("GET", "/api/decks"))).decks;
  assert.ok(list.some((x) => x.id === d.id && x.slides === 2));
  const deck = json(await handle(ctx, req("GET", `/api/deck?id=${d.id}`)));
  assert.equal(deck.slides.length, 2);
  assert.deepEqual(deck.size, [1920, 1080]);
  assert.ok(deck.rev && deck.slides.every((s) => s.rev));

  const slide = await handle(ctx, req("GET", `/f/${d.id}/part/02.html`));
  assert.equal(slide.status, 200);
  assert.match(slide.body.toString(), /<script src="\/probe\.js"><\/script><\/body>/);
  assert.match(slide.headers["Content-Security-Policy"], /^sandbox allow-scripts;/);
  assert.match(slide.headers["Content-Security-Policy"], /connect-src 'none'/);
  assert.equal((await handle(ctx, req("GET", `/f/${d.id}/theme.css`))).type, "text/css; charset=utf-8");
  for (const bad of [`/f/${d.id}/.git/config`, `/f/${d.id}/../x`, `/f/${d.id}/nothing.png`, `/f/0000000000000000/01.html`]) assert.notEqual((await handle(ctx, req("GET", bad))).status, 200, bad);
  // A link out of the folder is not followed.
  fs.symlinkSync("/etc/hosts", path.join(dir, "hosts.txt"));
  assert.equal((await handle(ctx, req("GET", `/f/${d.id}/hosts.txt`))).status, 404);
  const base = json(await handle(ctx, req("GET", `/api/deck?id=${d.id}`)));

  // A change to a slide: a new revision of it and of the whole.
  fs.writeFileSync(path.join(dir, "01.html"), PAGE.replace("hi", "changed"));
  const after = json(await handle(ctx, req("GET", `/api/wait?id=${d.id}&rev=${base.rev}&ms=0`)));
  assert.notEqual(after.rev, base.rev);
  assert.notEqual(after.slides[0].rev, base.slides[0].rev);
  assert.equal(after.slides[1].rev, base.slides[1].rev);
  assert.equal(json(await handle(ctx, req("GET", `/api/wait?id=${d.id}&rev=${after.rev}&ms=0`))).rev, after.rev);
  // What export writes does not count as a change.
  fs.writeFileSync(path.join(dir, "exports/Q3.pdf"), "%PDF");
  assert.equal(json(await handle(ctx, req("GET", `/api/wait?id=${d.id}&rev=${after.rev}&ms=0`))).rev, after.rev);
  // …and is downloaded from a plain link.
  const pdf = await handle(ctx, req("GET", `/export/${d.id}.pdf`));
  assert.equal(pdf.status, 200);
  assert.equal(pdf.type, "application/pdf");
  assert.match(pdf.headers["Content-Disposition"], /^attachment; filename="Q3\.pdf"; filename\*=UTF-8''Q3\.pdf$/);
  assert.equal(pdf.body.toString(), "%PDF");
  assert.equal((await handle(ctx, req("GET", `/export/${d.id}.pptx`))).status, 404);
  assert.equal((await handle(ctx, req("GET", `/export/${d.id}.html`))).status, 404);
  assert.equal((await handle(ctx, req("POST", `/api/export?id=${d.id}&kind=png`, {}, { "x-tome-slides": "1" }))).status, 400);
});

test("only its own page may ask", async () => {
  const ctx = {};
  assert.equal((await handle(ctx, req("GET", "/api/decks", undefined, { host: "evil.example:4770" }))).status, 403);
  assert.equal((await handle(ctx, req("GET", "/api/decks", undefined, { origin: "http://evil.example" }))).status, 403);
  // A slide's scripts run in a sandbox: their origin is "null".
  assert.equal((await handle(ctx, req("GET", "/api/decks", undefined, { origin: "null" }))).status, 403);
  assert.equal((await handle(ctx, req("GET", "/api/decks", undefined, { "sec-fetch-site": "cross-site" }))).status, 403);
  assert.equal((await handle(ctx, req("POST", "/api/comments?id=x", {}, { "x-tome-slides": null }))).status, 403);
  for (const f of ["/page.js", "/probe.js", "/print.js", "/page.css"]) assert.equal((await handle(ctx, req("GET", f))).status, 200, f);
  assert.equal((await handle(ctx, req("GET", "/d/0123456789abcdef"))).type, "text/html; charset=utf-8");
  assert.equal((await handle(ctx, req("GET", "/.hidden"))).status, 404);
});

test("comments: saved, sent, taken by a waiting agent, answered", async () => {
  const dir = folder();
  const ctx = {};
  const d = new Decks().add(dir);
  const post = (body) => handle(ctx, req("POST", `/api/comments?id=${d.id}`, body));
  const where = { slide: "part/02.html", rect: [10, 20, 100, 40.4], element: { path: "h2", tag: "h2", text: "Plan", html: "<h2>Plan</h2>" } };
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
  assert.equal(taken.thread.slide, null);
  assert.equal(taken.thread.file, path.join(dir, "deck.json"));
  assert.equal(json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`))).thread, null);
  await post({ op: "send", id: note.id });
  const later = json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`))).thread;
  assert.equal(later.n, 1);
  assert.equal(later.slide, "part/02.html");
  assert.equal(later.number, 2);
  assert.equal(later.file, path.join(dir, "part/02.html"));
  assert.equal(later.element.path, "h2");

  assert.equal(json(await post({ op: "resolve", id: note.id })).thread.resolved, true);
  const r = json(await handle(ctx, req("GET", `/api/comments?id=${d.id}`)));
  assert.equal(r.threads.length, 2);
  assert.equal(r.listening, true); // an agent asked a moment ago
  for (const bad of [{ op: "new", text: "" }, { op: "new", anchor: { slide: "../x.html", rect: [0, 0, 1, 1] }, text: "x" }, { op: "new", anchor: { slide: "01.html" }, text: "x" }, { op: "new", anchor: { board: "01.html", rect: [0, 0, 1, 1] }, text: "x" }, { op: "nothing", id: note.id }]) assert.equal((await post(bad)).status, 400, JSON.stringify(bad));
  assert.deepEqual(cleanAnchor({ slide: "01.html", rect: [0, 0, 1, 1], elements: [{ path: "p", tag: "p", text: "t", html: "<p>t</p>" }] }).elements, [{ path: "p", tag: "p", text: "t" }]);
});

test("review: pending ones change, go together, queue in order, and come back", async () => {
  const ctx = {};
  const a = new Decks().add(folder());
  const c = new Decks().add(folder());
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

  // An agent comes back: everything queued, of every deck, in the order sent; each says what it is.
  const got = await take(1000);
  const list = [got.thread, ...got.also];
  assert.deepEqual(list.map(said), ["alone, first in line", "first, changed", "third"]);
  assert.deepEqual(list.map((x) => x.batch), [null, all.batch, null]);
  assert.deepEqual(list.map((x) => x.state), ["taken", "taken", "taken"]);
  assert.deepEqual(Object.keys(got.thread), ["id", "n", "deck", "slide", "number", "file", "rect", "element", "elements", "messages", "steps", "state", "sent", "batch", "resolved"]);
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
  const d = new Decks().add(dir);
  const post = (body) => handle(ctx, req("POST", `/api/comments?id=${d.id}`, body));
  const where = { slide: "01.html", rect: [0, 0, 10, 10] };
  const x = json(await post({ op: "new", anchor: where, text: "bigger", send: true })).thread;
  const comments = new Comments();
  // Only a comment an agent took.
  assert.throws(() => comments.status(x.id, "looking"), /not one an agent took/);
  const got = json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`))).thread;
  assert.deepEqual(got.steps, []);
  assert.deepEqual(comments.status(x.id, "  reading 01.html  ").added, []);
  // Words the person adds while it works stay with the work: still taken, not queued again.
  await post({ op: "say", id: x.id, text: "and bolder", send: true });
  let t = json(await handle(ctx, req("GET", `/api/comments?id=${d.id}`))).threads[0];
  assert.equal(threadState(t), "taken");
  assert.equal(json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`))).thread, null);
  const step = comments.status(x.id, "changing the title");
  assert.deepEqual(step.added.map((m) => m.text), ["and bolder"]);
  assert.deepEqual(step.thread.steps.map((s) => s.text), ["reading 01.html", "changing the title"]);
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

test("an app embeds its page and finds a deck's page by its folder (/__tome/use, /__tome/works)", async () => {
  assert.equal(shell.embed, true);
  const dir = folder();
  const ctx = {};
  const d = new Decks().add(dir);
  const works = await shell.worksOf(ctx);
  assert.deepEqual(works.find((w) => w.root === dir), { id: d.id, root: dir, url: `/d/${d.id}`, title: "Q3" });
  const listed = json(await handle(ctx, req("GET", "/api/decks"))).decks.find((x) => x.root === dir);
  assert.equal(listed.id, d.id, "/api/decks is as it was");
});

test("in an app's shell: the page tells it what it drew itself, a comment can be on a slide or on the deck", async () => {
  assert.equal(shell.contract, 1, "/__tome/use says it follows the shell");
  const src = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  // Asked for only in a shell: a server from before the file has none.
  assert.match(src, /host\?\.shell \? \(await import\("\/__tome\/embed\.js"\)\)\.shellOf\(host, tell\)/);
  for (const type of ["work", "views", "tools", "selected", "threads", "changes"]) assert.match(src, new RegExp(`shell\\.tell\\("${type}"`), type);
  const asks = src.slice(src.indexOf("const shellAsks = {"));
  for (const name of ["setView", "act", "say", "thread", "unpoint"]) assert.match(asks.slice(0, 3500), new RegExp(`\\b${name}: `), name);
  // Said with a slide chosen: the slide's whole size, no element. Said with nothing chosen: no place.
  const dir = folder();
  const ctx = {};
  const d = new Decks().add(dir);
  const post = (body) => handle(ctx, req("POST", `/api/comments?id=${d.id}`, body));
  const file = json(await handle(ctx, req("GET", `/api/deck?id=${d.id}`))).slides[0].file;
  assert.equal((await post({ op: "new", anchor: { slide: file, rect: [0, 0, 1920, 1080], element: null, elements: [] }, text: "too empty", send: true })).status, 200);
  assert.equal((await post({ op: "new", anchor: null, text: "two slides shorter", send: false })).status, 200);
  const [one, all] = json(await handle(ctx, req("GET", `/api/comments?id=${d.id}`))).threads;
  assert.deepEqual([one.anchor.slide, one.anchor.rect, one.anchor.element, threadState(one)], [file, [0, 0, 1920, 1080], null, "queued"]);
  assert.deepEqual([all.anchor, threadState(all)], [null, "pending"]);
});

test("the page embedded: it tells the app, the app drives it, nothing waits out of sight", () => {
  const src = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  // Only with `?embed=team` or the app's host object.
  assert.match(src, /const EMBED = new URLSearchParams\(location\.search\)\.get\("embed"\) === "team" \|\| Boolean\(host\?\.embed\)/);
  assert.match(src, /if \(!EMBED \|\| typeof host\?\.post !== "function"\) return;/);
  for (const type of ["ready", "commentsSent", "escapeUnhandled", "bubble", "board", "counts", "serverLost", "serverBack"]) assert.match(src, new RegExp(`tell\\("${type}"`), type);
  const api = src.slice(src.indexOf("window.tomeEmbed = {", src.indexOf("async function showDeck")));
  for (const name of ["setTheme", "closeBubble", "sendAll", "showPanel", "fit", "closeFocus", "focusBoard"]) assert.match(api.slice(0, 1200), new RegExp(`\\b${name}: `), name);
  // Out of sight the wait is aborted, and an abort is no error.
  assert.match(src, /document\.hidden && waiting\?\.abort\(\)/);
  assert.match(src, /if \(EMBED && e\?\.name === "AbortError"\) continue;/);
  // The ready hint fits the app's footer.
  const hint = src.match(/hint: t\("([^"]+)"\)/)[1];
  assert.ok(hint.length <= 120, hint);
  // The page's own look changes only under html.embed.
  const css = fs.readFileSync(path.join(scripts, "page/page.css"), "utf8");
  const part = css.slice(css.indexOf("/* -- embedded in an app"), css.indexOf("@media print"));
  for (const rule of part.split("\n").filter((l) => /^[^\s/@}].*\{/.test(l))) assert.match(rule, /^(html)?\.embed\b/, rule);
  // The probe takes the app's colours only when the page says so.
  const probe = fs.readFileSync(path.join(scripts, "page/probe.js"), "utf8");
  assert.match(probe, /if \(m\.embed\) \{/);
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
  const print = fs.readFileSync(path.join(scripts, "page/print.js"), "utf8");
  for (const name of ["zh", "ja", "en"]) assert.match(print, new RegExp(`${name}: \\{ wait: .*, ready: .*, print: .* \\}`), name);
});

test("the PowerPoint file: a zip of the parts, a picture and the notes on each slide", async () => {
  const zlib = await import("node:zlib");
  const { crc32, makePptx } = await import(path.join(scripts, "pptx.mjs"));
  assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926);
  const png = Buffer.from("89504e470d0a1a0a", "hex");
  const file = makePptx({
    title: "Q3 <plan> & more",
    size: [1920, 1080],
    slides: [
      { png, title: "Cover", notes: "Say hi.\n\n<b>& bye</b>", transition: "fade" },
      { png, title: "Plan", notes: "", transition: "slide" },
    ],
  });
  // Read it back: the central directory, then each entry.
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = file.readUInt16LE(end + 10);
  let at = file.readUInt32LE(end + 16);
  const parts = new Map();
  for (let i = 0; i < count; i++) {
    assert.equal(file.readUInt32LE(at), 0x02014b50);
    const method = file.readUInt16LE(at + 10);
    const crc = file.readUInt32LE(at + 16);
    const size = file.readUInt32LE(at + 20);
    const nameLen = file.readUInt16LE(at + 28);
    const local = file.readUInt32LE(at + 42);
    const name = file.subarray(at + 46, at + 46 + nameLen).toString("utf8");
    const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
    const body = file.subarray(start, start + size);
    const raw = method === 8 ? zlib.inflateRawSync(body) : body;
    assert.equal(crc32(raw), crc, name);
    parts.set(name, raw);
    at += 46 + nameLen;
  }
  assert.equal([...parts.keys()][0], "[Content_Types].xml");
  for (const name of ["ppt/presentation.xml", "ppt/slides/slide2.xml", "ppt/notesSlides/notesSlide1.xml", "ppt/notesMasters/notesMaster1.xml", "ppt/theme/theme2.xml"]) assert.ok(parts.has(name), name);
  assert.deepEqual(parts.get("ppt/media/slide1.png"), png);
  const xml = (name) => parts.get(name).toString("utf8");
  assert.match(xml("ppt/presentation.xml"), /<p:sldSz cx="12192000" cy="6858000"\/>/);
  assert.match(xml("ppt/slides/slide1.xml"), /<p:fade\/>/);
  assert.match(xml("ppt/slides/slide2.xml"), /<p:push dir="l"\/>/);
  const notes = xml("ppt/notesSlides/notesSlide1.xml");
  assert.match(notes, /<a:t>Say hi\.<\/a:t>.*<a:t>&lt;b&gt;&amp; bye&lt;\/b&gt;<\/a:t>/);
  assert.match(xml("docProps/core.xml"), /<dc:title>Q3 &lt;plan&gt; &amp; more<\/dc:title>/);
  assert.match(xml("[Content_Types].xml"), /notesSlide2\.xml/);
});
