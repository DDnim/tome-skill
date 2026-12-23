// The tome-md skill: what the page relies on (the file's blocks and lines)
// and the server's rules (only opened files, only its own page, comments).
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Its notes go to a folder of the test's own.
process.env.TOME_MD_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-md-home-")));
const scripts = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../skills/tome-md/scripts");
const { Comments, Docs, handle, isDoc, shell, threadState } = await import(path.join(scripts, "md.mjs"));
const { changedBlocks, changesOf, locate, placeEdit, split } = await import(path.join(scripts, "page/doc.js"));

function folder() {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-md-")));
  fs.mkdirSync(path.join(dir, ".git"));
  fs.mkdirSync(path.join(dir, "notes/img"), { recursive: true });
  fs.writeFileSync(path.join(dir, "notes/a.md"), "# A\n\nfirst\n");
  fs.writeFileSync(path.join(dir, "notes/img/p.png"), "png");
  fs.writeFileSync(path.join(dir, "notes/secret.txt"), "no");
  fs.writeFileSync(path.join(dir, ".git/config.png"), "no");
  return dir;
}
function req(method, target, body, headers = {}) {
  const url = new URL(target, "http://x");
  const h = { host: "127.0.0.1:4750", ...headers };
  if (method !== "GET" && !("x-tome-md" in headers)) h["x-tome-md"] = "1";
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  return { method, path: decodeURIComponent(url.pathname), query: url.searchParams, headers: h, body: Buffer.from(body === undefined ? "" : JSON.stringify(body)) };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));
/** A request to a running page, as this machine asks it. */
function ask(port, p) {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: "127.0.0.1", port, path: p, headers: { host: `127.0.0.1:${port}` } }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString("utf8") }));
    });
    r.on("error", reject);
    r.end();
  });
}

test("blocks: the lines they came from, what is shown, what changed", () => {
  const text = "---\ntitle: x\n---\n# Head\n\npara one\nline two\n\n- a\n- b\n\n<script>alert(1)</script>\n\n![p](img/a.png) [l](https://x.example) [j](javascript:1)\n";
  const d = split(text);
  assert.equal(d.front, "title: x");
  assert.deepEqual(d.blocks.map((b) => [b.line, b.end]), [[4, 4], [6, 7], [9, 10], [12, 12], [14, 14]]);
  assert.deepEqual(d.blocks.map((b) => b.heading), ["Head", "Head", "Head", "Head", "Head"]);
  const html = d.blocks.map((b) => b.html).join("");
  // What is written as HTML is shown, not run; a picture's source is the page's to set; a link goes to the web or nowhere.
  assert.ok(!html.includes("<script") && html.includes("&lt;script&gt;"));
  assert.ok(html.includes('<img data-src="img/a.png"') && !/<img[^>]* src=/.test(html));
  assert.ok(html.includes('href="https://x.example"') && !html.includes("javascript:"));
  const e = split(text.replace("para one", "para 1") + "\nnew\n");
  assert.deepEqual(changedBlocks(d.blocks, e.blocks), [1, 5]);
  assert.equal(split("no front\n").front, null);
  assert.equal(split("a\r\n\r\nb\r\n").blocks[1].line, 3);
});

test("what changed since the person looked: what each part was, what came, what went", () => {
  const blocks = (s) => split(s).blocks;
  const before = blocks("# A\n\nfirst\n\nsecond\n\nthird\n\nlast\n");
  assert.deepEqual(changesOf(before, before), []);
  // One rewritten, one taken out, one put in at the end.
  const after = blocks("# A\n\nfirst\n\nsecond, better\n\nlast\n\nmore\n");
  assert.deepEqual(
    changesOf(before, after).map((c) => [c.at, c.before, c.after]),
    [
      [2, "second", "second, better"],
      [3, "third", null],
      [4, null, "more"],
    ],
  );
  // Long texts are shown where they differ, with some words around it.
  const long = "word ".repeat(40);
  const [c] = changesOf(blocks(`${long}old ${long}`), blocks(`${long}new ${long}`));
  assert.equal(c.show[0], "…word word word word old word word word word…");
  assert.equal(c.show[1], "…word word word word new word word word word…");
  assert.ok(c.before.length > 300);
});

test("a comment finds its text again after the file changed", () => {
  const blocks = split("# T\n\nadded\n\nalpha beta\n\nalpha beta\n\nlast\n").blocks;
  const raw = (i) => blocks[i].raw;
  assert.equal(locate(blocks, { quote: "alpha  beta", lines: [7, 7] }, raw), 3);
  assert.equal(locate(blocks, { quote: "alpha beta", lines: [3, 3] }, raw), 2);
  assert.equal(locate(blocks, { quote: "gone words", lines: [9, 9] }, raw), 4);
  assert.equal(locate(blocks, { quote: "gone words", lines: [99, 99] }, raw), 4);
  assert.equal(locate(blocks, null, raw), -1);
});

test("only opened files, and their own pictures", async () => {
  const dir = folder();
  const docs = new Docs();
  const ctx = { build: "b1" };
  assert.ok(isDoc("a.MD") && isDoc("b.markdown") && !isDoc("c.txt"));
  assert.deepEqual(json(await handle(ctx, req("GET", "/api/docs"))).docs, []);
  assert.throws(() => docs.add(path.join(dir, "notes/secret.txt")), /not a Markdown file/);
  assert.throws(() => docs.add(path.join(dir, "notes/none.md")), /no such file/);
  const doc = docs.add(path.join(dir, "notes/a.md"));
  const got = json(await handle(ctx, req("GET", `/api/doc?id=${doc.id}`)));
  assert.deepEqual([got.name, got.text, got.file], ["a.md", "# A\n\nfirst\n", path.join(dir, "notes/a.md")]);
  assert.equal((await handle(ctx, req("GET", "/api/doc?id=0000000000000000"))).status, 404);
  const asset = async (src) => (await handle(ctx, req("GET", `/api/asset?id=${doc.id}&src=${encodeURIComponent(src)}`))).status;
  assert.equal(await asset("img/p.png"), 200);
  for (const bad of ["secret.txt", "../.git/config.png", "../../x.png", "/etc/x.png", "https://x.example/a.png", "img/none.png"]) assert.notEqual(await asset(bad), 200, bad);
  // The file changes under the page; then it is closed.
  const w = (rev, ms) => handle(ctx, req("GET", `/api/wait?id=${doc.id}&rev=${rev}&ms=${ms}`));
  assert.deepEqual(json(await w(got.rev, 1)), { rev: got.rev });
  setTimeout(() => fs.writeFileSync(doc.file, "# A\n\nby an agent\n"), 300);
  assert.equal(json(await w(got.rev, 5000)).text, "# A\n\nby an agent\n");
  docs.remove(doc.id);
  assert.equal((await handle(ctx, req("GET", `/api/doc?id=${doc.id}`))).status, 404);
});

test("only its own page may ask", async () => {
  const ctx = { build: "b1" };
  const status = async (headers) => (await handle(ctx, req("GET", "/api/docs", undefined, headers))).status;
  assert.equal(await status({}), 200);
  assert.equal(await status({ host: "evil.example:4750" }), 403);
  assert.equal(await status({ host: "127.0.0.1.evil.example:4750" }), 403);
  assert.equal(await status({ origin: "https://evil.example" }), 403);
  assert.equal(await status({ origin: "http://127.0.0.1:4720" }), 403);
  assert.equal(await status({ "sec-fetch-site": "cross-site" }), 403);
  assert.equal(await status({ host: "localhost:9999", origin: "http://localhost:9999" }), 200);
  assert.equal((await handle(ctx, req("POST", "/api/comments?id=x", { op: "new", text: "x" }, { "x-tome-md": null }))).status, 403);
  // The page itself, and nothing hidden beside it.
  for (const route of ["/", "/d/0123456789abcdef", "/page.js", "/doc.js", "/vendor/marked.esm.js"]) assert.equal((await handle(ctx, req("GET", route))).status, 200, route);
  for (const missing of ["/.x", "/vendor/../../md.mjs", "/nothing.js"]) assert.equal((await handle(ctx, req("GET", missing))).status, 404, missing);
});

test("comments: saved, sent, taken by a waiting agent, answered", async () => {
  const dir = folder();
  fs.writeFileSync(path.join(dir, "notes/b.md"), "# B\n");
  const docs = new Docs();
  const a = docs.add(path.join(dir, "notes/a.md"));
  const b = docs.add(path.join(dir, "notes/b.md"));
  const ctx = { build: "b1" };
  const post = (doc, body) => handle(ctx, req("POST", `/api/comments?id=${doc.id}`, body));
  const get = async (doc) => json(await handle(ctx, req("GET", `/api/comments?id=${doc.id}`)));
  const take = async (doc, ms) => json(await handle(ctx, req("POST", `/api/comments/take?ms=${ms}` + (doc ? `&id=${doc.id}` : "")))).thread;
  assert.deepEqual(await get(a), { threads: [], listening: false });

  // Saved while no agent listens: an agent that waits does not get it.
  const anchor = { quote: " first ", lines: [3, 3], heading: "A", more: 1 };
  const made = json(await post(a, { op: "new", anchor, text: " shorter " })).thread;
  assert.deepEqual([made.n, made.sent, made.anchor, made.messages[0].text], [1, null, { quote: "first", lines: [3, 3], heading: "A" }, "shorter"]);
  assert.equal(await take(null, 1), null);
  assert.equal((await get(b)).listening, true); // it asks again in a moment

  // Sent: the waiting agent gets it, once, with where it is.
  await post(a, { op: "send", id: made.id });
  assert.equal(await take(b, 1), null);
  const got = await take(a, 1000);
  assert.deepEqual([got.id, got.file, got.quote, got.lines, got.heading, got.sent], [made.id, a.file, "first", [3, 3], "A", true]);
  assert.equal(await take(null, 1), null);

  // The agent answers; the person's next words go out again; a talk about the whole file has no place.
  const comments = new Comments();
  comments.say(made.id, "agent", "done");
  await post(a, { op: "say", id: made.id, text: "even shorter", send: true });
  assert.deepEqual((await take(null, 1000)).messages.map((m) => m.from), ["user", "agent", "user"]);
  const waiting = take(null, 5000);
  setTimeout(() => post(b, { op: "new", anchor: null, text: "what is this file for?", send: true }), 200);
  const late = await waiting;
  assert.deepEqual([late.file, late.quote, late.lines, late.messages[0].text], [b.file, null, null, "what is this file for?"]);

  // Pending ones wait; sending one sends that one alone.
  const n1 = json(await post(b, { op: "new", anchor: null, text: "note one" })).thread;
  const n2 = json(await post(b, { op: "new", anchor: { quote: "B", lines: [1, 1] }, text: "note two" })).thread;
  await post(a, { op: "new", anchor: null, text: "a note on the other file" });
  assert.equal(await take(null, 1), null);
  const alone = json(await post(b, { op: "new", anchor: null, text: "now send", send: true })).thread;
  const one = json(await handle(ctx, req("POST", `/api/comments/take?ms=1000`)));
  assert.deepEqual([one.thread.id, one.also], [alone.id, []]);
  assert.deepEqual((await get(b)).threads.filter((x) => x.id === n1.id || x.id === n2.id).map((x) => x.sent), [null, null]);
  assert.equal(await take(null, 1), null);
  await post(a, { op: "drop", id: (await get(a)).threads.at(-1).id });
  await post(b, { op: "drop", id: n1.id });
  await post(b, { op: "drop", id: n2.id });
  comments.say(made.id, "agent", "ok", { resolve: true });
  assert.equal((await get(a)).threads[0].resolved, true);
  assert.equal((await post(a, { op: "resolve", id: made.id, resolved: false })).status, 200);
  assert.equal((await post(b, { op: "resolve", id: made.id })).status, 404);
  assert.equal(json(await handle(ctx, req("GET", "/api/docs"))).docs.find((d) => d.id === a.id).open, 1);
  for (const bad of [{ op: "new", text: "" }, { op: "new", anchor: { quote: "" }, text: "x" }, { op: "nothing", id: made.id }]) assert.equal((await post(a, bad)).status, 400, JSON.stringify(bad));
});

test("review: pending ones change, go together, queue in order, and come back", async () => {
  const dir = folder();
  fs.writeFileSync(path.join(dir, "notes/c.md"), "# C\n");
  const docs = new Docs();
  const a = docs.add(path.join(dir, "notes/a.md"));
  const c = docs.add(path.join(dir, "notes/c.md"));
  const ctx = { build: "b1" };
  const post = (doc, body) => handle(ctx, req("POST", `/api/comments?id=${doc.id}`, body));
  const threads = async (doc) => json(await handle(ctx, req("GET", `/api/comments?id=${doc.id}`))).threads;
  const take = async (ms) => json(await handle(ctx, req("POST", `/api/comments/take?ms=${ms}`)));
  const said = (x) => x.messages.at(-1).text;
  const mk = async (doc, text, send = false) => json(await post(doc, { op: "new", anchor: null, text, send })).thread;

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

  // An agent comes back: everything queued, of every file, in the order sent; each says what it is.
  const got = await take(1000);
  const list = [got.thread, ...got.also];
  assert.deepEqual(list.map(said), ["alone, first in line", "first, changed", "third"]);
  assert.deepEqual(list.map((x) => x.batch), [null, all.batch, null]);
  assert.deepEqual(list.map((x) => x.state), ["taken", "taken", "taken"]);
  assert.deepEqual(Object.keys(got.thread), ["id", "n", "file", "quote", "lines", "heading", "messages", "state", "sent", "batch", "resolved"]);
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

test("edits: a rewritten part is a draft, saved by handing it to an agent; the page never writes the file", async () => {
  const dir = folder();
  const file = path.join(dir, "notes/e.md");
  const text = "# E\n\nfirst part\n\nsecond part\n\nthird part\n";
  fs.writeFileSync(file, text);
  const doc = new Docs().add(file);
  const ctx = { build: "b1" };
  const post = (body) => handle(ctx, req("POST", `/api/comments?id=${doc.id}`, body));
  const anchor = (line, quote) => ({ quote, lines: [line, line], heading: "E" });
  const draft = (line, before, after, more = {}) => post({ op: "new", anchor: anchor(line, before), text: "", edit: { before, after }, ...more });

  // A draft: no words needed, its lines are; one that changes nothing is refused.
  const one = json(await draft(3, "first part", "first part, rewritten")).thread;
  assert.deepEqual(one.edit, { before: "first part", after: "first part, rewritten" });
  assert.equal(threadState(one), "pending");
  assert.equal((await draft(3, "first part", "first part\n")).status, 400);
  assert.equal((await post({ op: "new", anchor: null, text: "", edit: { before: "a", after: "b" } })).status, 400);
  assert.equal((await post({ op: "new", anchor: anchor(3, "x"), text: "" })).status, 400);
  // Rewritten again while it is a draft; "" deletes the part.
  assert.equal(json(await post({ op: "edit", id: one.id, after: "first part, again" })).thread.edit.after, "first part, again");
  assert.equal((await post({ op: "edit", id: one.id, after: "first part" })).status, 400);
  const two = json(await draft(5, "second part", "")).thread;
  const three = json(await draft(7, "third part", "3")).thread;
  const plain = json(await post({ op: "new", anchor: null, text: "a comment, kept pending" })).thread;
  assert.equal((await post({ op: "edit", id: plain.id, after: "x" })).status, 400);

  // Save: the chosen edits and a note go together as one batch; the rest stays pending. The file is as it was.
  const saved = json(await post({ op: "send-all", ids: [one.id, two.id], note: " renumber the list too " }));
  assert.deepEqual(saved.threads.map((x) => x.edit?.after ?? x.messages[0].text), ["first part, again", "", "renumber the list too"]);
  assert.match(saved.batch, /^[0-9a-f]{8}$/);
  assert.equal((await post({ op: "edit", id: one.id, after: "late" })).status, 400);
  assert.equal((await post({ op: "send-all", ids: "x" })).status, 400);
  assert.equal(fs.readFileSync(file, "utf8"), text);
  const got = json(await handle(ctx, req("POST", "/api/comments/take?ms=500")));
  const list = [got.thread, ...got.also];
  assert.deepEqual(list.map((x) => [x.edit ?? null, x.lines, x.batch]), [
    [{ before: "first part", after: "first part, again" }, [3, 3], saved.batch],
    [{ before: "second part", after: "" }, [5, 5], saved.batch],
    [null, null, saved.batch],
  ]);
  const left = json(await handle(ctx, req("GET", `/api/comments?id=${doc.id}`))).threads.filter((x) => threadState(x) === "pending");
  assert.deepEqual(left.map((x) => x.id), [three.id, plain.id]);

  // Where an edit is on the page: over the part that still reads as before; written once the file holds it.
  const blocks = split(text).blocks;
  assert.deepEqual(placeEdit(blocks, text, one.edit, [3, 3]), { at: 1, written: false });
  const after = text.replace("first part", "first part, again").replace("second part\n\n", "");
  assert.deepEqual(placeEdit(split(after).blocks, after, { before: "first part", after: "first part, again" }, [3, 3]), { at: -1, written: true });
  assert.deepEqual(placeEdit(split(after).blocks, after, two.edit, [5, 5]), { at: -1, written: true });
  // Someone else rewrote that part meanwhile: nowhere, and not written.
  const other = text.replace("first part", "something else");
  assert.deepEqual(placeEdit(split(other).blocks, other, one.edit, [3, 3]), { at: -1, written: false });
  // Two parts that read the same: the one nearest to its old line.
  const twice = "same\n\nx\n\nsame\n";
  assert.equal(placeEdit(split(twice).blocks, twice, { before: "same", after: "y" }, [5, 5]).at, 2);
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

test("an app embeds its page and finds a file's page by the file (/__tome/use, /__tome/works)", async () => {
  assert.equal(shell.embed, true);
  // And follows the shell's contract (docs/EMBED.md, sections 9-12).
  assert.equal(shell.contract, 1);
  const dir = folder();
  const doc = new Docs().add(path.join(dir, "notes/a.md"));
  const work = { id: doc.id, root: path.join(dir, "notes/a.md"), url: `/d/${doc.id}`, title: "a.md" };
  assert.deepEqual((await shell.worksOf({})).find((w) => w.id === doc.id), work);
  assert.ok(path.isAbsolute(work.root));
  // The page server itself, in the test's own home.
  const run = await shell.ensure(0);
  try {
    const use = await ask(run.port, "/__tome/use");
    assert.equal(use.status, 200);
    assert.equal(JSON.parse(use.text).embed, true);
    assert.equal(JSON.parse(use.text).shell, 1);
    const works = await ask(run.port, "/__tome/works");
    assert.equal(works.status, 200);
    assert.deepEqual(JSON.parse(works.text).works.find((w) => w.id === doc.id), work);
  } finally {
    await shell.stop();
  }
});

test("without ?embed=team (and no app's host object) the page is as it was", () => {
  // Every rule embedding adds is under `.embed`, after its own heading; none before it.
  const css = fs.readFileSync(path.join(scripts, "page/page.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => (c.includes("-- embedded in an app") ? "@@EMBED@@" : ""));
  const [before, after] = css.split("@@EMBED@@");
  assert.ok(after, "the embed rules have their heading");
  assert.ok(!/\.embed\b/.test(before), "no embed rule among the page's own");
  const selectors = [...after.matchAll(/([^{}]+)\{/g)].map((m) => m[1].trim()).filter((x) => !x.startsWith("@media"));
  assert.ok(selectors.length > 10);
  for (const rule of selectors) for (const one of rule.split(/,(?![^(]*\))/)) assert.match(one.trim(), /^(html)?\.embed(\.shelled)?(\s|$)/, rule);
  // The page's script: telling, the theme and `ready` do nothing unless embedded; what the app drives is set only then.
  const src = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  const lines = src.split("\n");
  assert.match(src, /const EMBED = new URLSearchParams\(location\.search\)\.get\("embed"\) === "team" \|\| Boolean\(host\?\.embed\);/);
  for (const fn of ["function tell(", "function applyTheme(", "function sayReady("]) {
    const i = lines.findIndex((l) => l.startsWith(fn));
    assert.ok(i !== -1 && /^\s+if \(!EMBED\b/.test(lines[i + 1]), fn);
  }
  for (const what of ['classList.add("embed")', "window.tomeEmbed = ", 'document.addEventListener("visibilitychange", () => {']) {
    const at = lines.map((l, i) => (l.includes(what) ? i : -1)).filter((i) => i !== -1);
    assert.ok(at.length > 0, what);
    for (const i of at) assert.match(lines[i - 1], /^\s*if \(EMBED\) \{$/, `${what} (line ${i + 1})`);
  }
  // The comment box is only on an embedded page; the comments list opens by itself only on the page as it was.
  assert.ok(src.includes('${EMBED ? `<div class="bubble" hidden></div>` : ""}'));
  assert.ok(src.includes("if (innerWidth >= 900 && !EMBED) page.classList.add(\"panel-open\");"));
  assert.ok(src.includes("waiting = EMBED ? new AbortController() : null;"));
});
