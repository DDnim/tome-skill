// The tome-streamlit skill: which line made a part of the app, the comments
// and their rules, the page's own calls, and (with a Python that has
// Streamlit) tome_run.py's notes and an app run behind the second port.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Its notes go to a folder of the test's own.
process.env.TOME_STREAMLIT_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-streamlit-home-")));
const scripts = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../skills/tome-streamlit/scripts");
const { Apps, appFolder, cleanAnchor, codeOf, Comments, handle, pythonCandidates, serve, shell, sourceOf, startApp, stopApp, threadState, withProbe } = await import(path.join(scripts, "app.mjs"));

const APP = `import streamlit as st

def header(text):
    st.title(text)

header("Sales")
a, b = st.columns(2)
a.metric("Revenue", "1", "+4%")
with b:
    st.button("Refresh")
with st.expander("Raw data"):
    st.write("rows")
`;

function appDir() {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-streamlit-app-")));
  fs.writeFileSync(path.join(dir, "app.py"), APP);
  fs.writeFileSync(path.join(dir, "requirements.txt"), "streamlit\n");
  return dir;
}
function req(method, target, body, headers = {}) {
  const url = new URL(target, "http://x");
  const h = { host: "127.0.0.1:4810", ...headers };
  if (method !== "GET" && !("x-tome-streamlit" in headers)) h["x-tome-streamlit"] = "1";
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  return { method, path: decodeURIComponent(url.pathname), query: url.searchParams, headers: h, body: Buffer.from(body === undefined ? "" : JSON.stringify(body)) };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));
const note = (type, line, text = "", kind = "element") => ({ kind, type, file: "/p/app.py", line, code: `st.${type}()`, text, stack: [["/p/app.py", line, "<module>"]] });

/** A Python with Streamlit, or null: then the tests that run it are skipped. */
function pythonWithStreamlit() {
  for (const p of [process.env.TOME_STREAMLIT_TEST_PYTHON, "python3"].filter(Boolean)) {
    if (spawnSync(p, ["-c", "import streamlit"], { timeout: 60000 }).status === 0) return p;
  }
  return null;
}
const PY = pythonWithStreamlit();

test("the line of an element: by its path, its type agreeing, the latest session first; else by its text", () => {
  const notes = {
    sessions: {
      old: { updated: 1, elements: { "[0,1]": note("button", 3, "Old") } },
      now: { updated: 2, elements: { "[0,1]": note("button", 9, "Refresh"), "[0,2]": note("vega_lite_chart", 12), "[0,3]": note("expandable", 14, "Raw data", "block"), "[1,0]": note("markdown", 20, "**Hello** there") } },
    },
  };
  assert.equal(sourceOf(notes, { kind: "element", type: "button", path: [0, 1] }).line, 9);
  assert.equal(sourceOf(notes, { kind: "element", type: "vegaLiteChart", path: [0, 2] }).line, 12, "the browser's names are camelCase");
  assert.equal(sourceOf(notes, { kind: "block", type: "expandable", path: [0, 3] }).by, "path");
  assert.equal(sourceOf(notes, { kind: "element", type: "metric", path: [0, 1] }), null, "the place holds another kind of element now");
  const byText = sourceOf(notes, { kind: "element", type: "markdown", path: [5, 5], text: "Hello there" });
  assert.equal(byText.line, 20);
  assert.equal(byText.by, "text");
  assert.equal(sourceOf(null, { path: [0] }), null);
  assert.equal(sourceOf({ sessions: {} }, { path: [0] }), null);
});

test("where an app runs and which Python runs it", () => {
  const dir = appDir();
  fs.mkdirSync(path.join(dir, "pages"));
  fs.writeFileSync(path.join(dir, "pages", "two.py"), "");
  assert.equal(appFolder(path.join(dir, "pages", "two.py")), dir, "up to the folder with requirements.txt");
  fs.mkdirSync(path.join(dir, ".venv", "bin"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".venv", "bin", "python"), "");
  assert.deepEqual(pythonCandidates(path.join(dir, "pages", "two.py"), dir, null, {}).slice(0, 2), [path.join(dir, ".venv", "bin", "python"), "python3"]);
  assert.deepEqual(pythonCandidates(path.join(dir, "app.py"), dir, "/x/python", {}), ["/x/python"]);
  assert.equal(pythonCandidates(path.join(dir, "app.py"), dir, null, { VIRTUAL_ENV: path.join(dir, ".venv") })[0], path.join(dir, ".venv", "bin", "python"));
});

test("the probe goes into the app's page, in its head", () => {
  assert.equal(withProbe("<html><head><title>x</title></head><body></body></html>"), '<html><head><title>x</title><script src="/__tome/probe.js"></script></head><body></body></html>');
  assert.match(withProbe("<p>no head</p>"), /^<script src="\/__tome\/probe.js"><\/script><p>/);
});

test("a comment's place: elements with their paths, nothing else", () => {
  assert.equal(cleanAnchor(null), null);
  const a = cleanAnchor({ element: { kind: "element", type: "button", path: [0, 2, 1, 0], key: "go", label: null, text: "Refresh", extra: "x" }, rect: [1.4, 2, 3, 4], width: 1160 });
  assert.deepEqual(a, { element: { kind: "element", type: "button", testid: null, path: [0, 2, 1, 0], key: "go", label: null, text: "Refresh" }, elements: [], rect: [1, 2, 3, 4], width: 1160 });
  assert.equal(cleanAnchor({ element: { path: [0, -1] }, rect: [0, 0, 1, 1] }).element.path, null);
  assert.equal(cleanAnchor({ element: { path: ["0"] }, rect: [0, 0, 1, 1] }).element.path, null);
  assert.throws(() => cleanAnchor({}), /no element and no area/);
  assert.equal(cleanAnchor({ elements: new Array(30).fill({ path: [0] }), rect: [0, 0, 9, 9] }).elements.length, 20);
});

test("only its own page may ask; an app is another origin", async () => {
  const ctx = { build: "t", proxy: 4811 };
  assert.equal((await handle(ctx, req("GET", "/api/apps", undefined, { host: "other.test:4810" }))).status, 403);
  assert.equal((await handle(ctx, req("GET", "/api/apps", undefined, { origin: "http://127.0.0.1:4811" }))).status, 403, "the app's origin");
  assert.equal((await handle(ctx, req("GET", "/api/apps", undefined, { "sec-fetch-site": "same-site" }))).status, 403);
  assert.equal((await handle(ctx, req("POST", "/api/comments?id=0000000000000000", {}, { "x-tome-streamlit": null }))).status, 403);
  assert.equal((await handle(ctx, req("GET", "/api/apps", undefined, { origin: "http://127.0.0.1:4810", "sec-fetch-site": "same-origin" }))).status, 200);
  assert.equal((await handle(ctx, req("GET", "/../app.mjs"))).status, 404);
  assert.equal((await handle(ctx, req("GET", "/d/0123456789abcdef"))).status, 200, "an app's address is the page");
});

/** A request to a running page server, as this machine by name. */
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

test("an app embeds its page and finds an app's page by its .py file (/__tome/use, /__tome/works)", async () => {
  assert.equal(shell.embed, true);
  assert.equal(shell.contract, 1, "an app may draw its shell around the page (docs/EMBED.md, sections 9–12)");
  const dir = appDir();
  const file = path.join(dir, "app.py");
  const app = new Apps().put({ id: Apps.idOf(file), file, cwd: dir, title: "Sales", python: "python3", streamlit: "1", args: [], at: "" });
  const work = { id: app.id, root: file, url: `/d/${app.id}`, title: "Sales" };
  assert.deepEqual((await shell.worksOf({})).find((w) => w.root === file), work);
  assert.ok(path.isAbsolute(work.root));
  // The page's own process, in this test's home, answers the app.
  const state = await shell.ensure(0);
  try {
    const use = await ask(state.port, "/__tome/use");
    assert.equal(use.status, 200);
    assert.equal(use.body.embed, true);
    assert.equal(use.body.shell, 1);
    const works = await ask(state.port, "/__tome/works");
    assert.equal(works.status, 200);
    assert.deepEqual(works.body.works.find((w) => w.root === file), work);
  } finally {
    await shell.stop();
  }
});

test("in a shell: what it asks is answered, its rules and paths are behind .shelled or shell.on", async () => {
  const js = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  // Asked for only in a shell: a server still running from before has no such file.
  assert.match(js, /const shell = EMBED && host\?\.shell \? \(await import\("\/__tome\/embed\.js"\)\)\.shellOf\(host, tell\) : \{ on: false, tell\(\) \{\} \};/);
  const asks = js.slice(js.indexOf("const shellAsks = {"), js.indexOf("// -- the bar's buttons and the keys --"));
  for (const f of ["setMode", "act", "say", "thread", "unpoint"]) assert.match(asks, new RegExp(`^    ${f}: `, "m"), f);
  for (const v of ["work", "tools", "mode", "selected", "threads", "changes"]) assert.match(js, new RegExp(`shell\\.tell\\("${v}"`), v);
  const css = fs.readFileSync(path.join(scripts, "page/page.css"), "utf8");
  const at = css.indexOf("/* -- in an app's shell");
  assert.ok(at > 0 && !css.slice(0, at).includes(".shelled"));
});

test("the app's code: its file and the ones it loaded, one's text when asked for, nothing else", async () => {
  const dir = appDir();
  const file = path.join(dir, "app.py");
  const app = new Apps().put({ id: Apps.idOf(file), file, cwd: dir, title: "t", python: "python3", streamlit: "1", args: [], at: "" });
  fs.mkdirSync(path.join(dir, "lib"));
  for (const f of ["lib/data.py", "lib/parts.py", "other.py"]) fs.writeFileSync(path.join(dir, f), `# ${f}\n`);
  assert.deepEqual(codeOf(app).map((f) => f.name), ["app.py"], "before it ran: its file");
  const notes = path.join(process.env.TOME_STREAMLIT_HOME, "apps", app.id, "sources.json");
  fs.mkdirSync(path.dirname(notes), { recursive: true });
  fs.writeFileSync(notes, JSON.stringify({ version: 1, files: [path.join(dir, "lib/data.py"), path.join(dir, "gone.py")], sessions: { s: { elements: { "[0,0]": { file: path.join(dir, "lib/parts.py"), line: 1 } } } } }));
  const ctx = { build: "t", proxy: 1 };
  const { files } = json(await handle(ctx, req("GET", `/api/code?id=${app.id}`)));
  assert.deepEqual(files.map((f) => f.name), ["app.py", "lib/data.py", "lib/parts.py"]);
  const one = (f) => handle(ctx, req("GET", `/api/code?${new URLSearchParams({ id: app.id, file: f })}`));
  assert.equal(json(await one(files[1].file)).text, "# lib/data.py\n");
  assert.equal((await one(path.join(dir, "other.py"))).status, 404, "not a file the app uses");
  assert.equal((await one("/etc/hosts")).status, 404);
  fs.writeFileSync(files[1].file, "# lib/data.py, changed\n");
  const again = json(await handle(ctx, req("GET", `/api/code?id=${app.id}`))).files;
  assert.notEqual(again[1].rev, files[1].rev);
  assert.equal(again[2].rev, files[2].rev);
});

test("without ?embed=team nothing changes: every embedded rule and path is behind html.embed or EMBED", () => {
  const css = fs.readFileSync(path.join(scripts, "page/page.css"), "utf8");
  const at = css.indexOf("/* -- embedded in an app");
  assert.ok(at > 0);
  assert.ok(!/\.embed\b/.test(css.slice(0, at)), "no embed rule before its section");
  // Every selector of the section (inside a media query too) starts at .embed or html.embed.
  const rules = css.slice(at).replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors = [...rules.matchAll(/([^{};]+)\{/g)].map((m) => m[1].trim()).filter((s) => !s.startsWith("@"));
  assert.ok(selectors.length > 5);
  for (const sel of selectors) for (const one of sel.split(",")) assert.match(one.trim(), /^(html)?\.embed\b/, sel);

  const js = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  assert.match(js, /const EMBED = new URLSearchParams\(location\.search\)\.get\("embed"\) === "team" \|\| Boolean\(host\?\.embed\);/);
  assert.match(js, /function tell\(type, more = \{\}\) \{\n\s*if \(!EMBED \|\| typeof host\?\.post !== "function"\) return;/);
  assert.match(js, /function applyTheme\(theme\) \{\n\s*if \(!EMBED \|\| !theme\) return;/);
  assert.match(js, /if \(EMBED\) \{\n\s*document\.documentElement\.classList\.add\("embed"\);/);
  assert.match(js, /if \(EMBED\) \{\n\s*setPicking\(true\);\n\s*window\.tomeEmbed = \{/);
  assert.match(js, /const language = \(EMBED && host\?\.lang\) \|\| navigator\.language/);
  // The toggle between commenting and using the app is there only when embedded.
  assert.match(js, /\$\{EMBED \? `<button class="embed-pick" aria-pressed="false">\$\{esc\(t\("Interact"\)\)\}<\/button>` : ""\}/);
  assert.match(js, /if \(EMBED\) page\.querySelector\("\.embed-pick"\)\.addEventListener\("click"/);
  // The host's words go only through tell; the helpers that build them are embedded-only.
  assert.equal([...js.matchAll(/host\.post\(/g)].length, 1);
  for (const f of ["maybeReady", "probeLook", "tellSent"]) assert.match(js, new RegExp(`function ${f}\\([^)]*\\) \\{\\n\\s*if \\(!EMBED`), f);
  for (const m of js.matchAll(/tellSent\(\[/g)) assert.match(js.slice(js.lastIndexOf("\n", m.index), m.index), /EMBED/, "tellSent behind EMBED");

  const probe = fs.readFileSync(path.join(scripts, "page/probe.js"), "utf8");
  // The probe changes its look only when the page says it is embedded.
  const from = probe.indexOf("if (m.embed) {");
  const to = probe.indexOf("\n      }", from);
  assert.ok(from > 0 && to > from);
  const looks = [...probe.matchAll(/m\.look \?\?|\blook\.(line|wash|sel)\b/g)];
  assert.ok(looks.length >= 4);
  for (const m of looks) assert.ok(m.index > from && m.index < to, "the look is set only when embedded");
});

test("comments: saved with the line of the part, sent, taken by a waiting agent, answered", async () => {
  const dir = appDir();
  const file = path.join(dir, "app.py");
  const app = new Apps().put({ id: Apps.idOf(file), file, cwd: dir, title: "t", python: "python3", streamlit: "1", args: [], at: "" });
  fs.mkdirSync(path.join(process.env.TOME_STREAMLIT_HOME, "apps", app.id), { recursive: true });
  fs.writeFileSync(path.join(process.env.TOME_STREAMLIT_HOME, "apps", app.id, "sources.json"), JSON.stringify({ sessions: { s: { updated: 1, elements: { "[0,2,1,0]": { ...note("button", 10, "Refresh"), file } } } } }));
  const ctx = { build: "t", proxy: 4811 };
  const made = await handle(ctx, req("POST", `/api/comments?id=${app.id}`, { op: "new", anchor: { element: { kind: "element", type: "button", path: [0, 2, 1, 0], text: "Refresh" }, rect: [0, 0, 10, 10] }, text: "rename it", send: false }));
  assert.equal(made.status, 200);
  const thread = json(made).thread;
  assert.equal(thread.anchor.element.source.line, 10);
  const src = json(await handle(ctx, req("GET", `/api/source?id=${app.id}&path=${encodeURIComponent("[0,2,1,0]")}&type=button`)));
  assert.equal(src.source.line, 10);

  // A pending one is not taken; one sent alone goes alone; Send all sends the pending one after it.
  const take = (ms) => handle(ctx, req("POST", `/api/comments/take?id=${app.id}&ms=${ms}`));
  assert.equal(json(await take(0)).thread, null);
  await handle(ctx, req("POST", `/api/comments?id=${app.id}`, { op: "new", anchor: null, text: "and the title", send: true }));
  await new Promise((r) => setTimeout(r, 5)); // sent a moment later than it, as a person would
  await handle(ctx, req("POST", `/api/comments?id=${app.id}`, { op: "send-all" }));
  const got = json(await take(0));
  const all = [got.thread, ...got.also];
  assert.deepEqual(all.map((x) => x.messages[0].text), ["and the title", "rename it"]);
  const onButton = all.find((x) => x.id === thread.id);
  assert.deepEqual([onButton.file, onButton.line, onButton.element.source.code], [file, 10, "st.button()"]);
  const whole = all.find((x) => x.id !== thread.id);
  assert.deepEqual([whole.file, whole.line, whole.element], [file, null, null]);
  assert.equal(json(await take(0)).thread, null, "taken once");

  const comments = new Comments();
  comments.say(thread.id, "agent", "renamed", { resolve: true });
  assert.equal(comments.find(thread.id).thread.resolved, true);
  assert.equal(json(await handle(ctx, req("GET", `/api/comments?id=${app.id}`))).threads.find((x) => x.id === thread.id).messages[1].text, "renamed");
});

test("review: pending ones change, go together, queue in order, and come back", async () => {
  const dir = appDir();
  const file = path.join(dir, "app.py");
  const app = new Apps().put({ id: Apps.idOf(file), file, cwd: dir, title: "r", python: "python3", streamlit: "1", args: [], at: "" });
  const ctx = { build: "t", proxy: 4811 };
  const post = (body) => handle(ctx, req("POST", `/api/comments?id=${app.id}`, body));
  const threads = async () => json(await handle(ctx, req("GET", `/api/comments?id=${app.id}`))).threads;
  const take = async (ms) => json(await handle(ctx, req("POST", `/api/comments/take?id=${app.id}&ms=${ms}`)));
  const said = (x) => x.messages.at(-1).text;
  const mk = async (text, send = false) => json(await post({ op: "new", anchor: null, text, send })).thread;

  // Kept pending: changed, deleted; only a pending one can be.
  const p1 = await mk("first");
  const p2 = await mk("second, to delete");
  const p3 = await mk("third");
  assert.equal(threadState(p1), "pending");
  assert.equal(json(await post({ op: "edit", id: p1.id, text: " first, changed " })).thread.messages[0].text, "first, changed");
  assert.equal(json(await post({ op: "drop", id: p2.id })).thread, null);
  assert.deepEqual((await threads()).map(said), ["first, changed", "third"]);
  assert.equal((await post({ op: "edit", id: p1.id, text: "" })).status, 400);

  // A single one sent before them; then all pending go together, one batch, in the order written.
  const single = await mk("alone, first in line", true);
  assert.equal((await post({ op: "edit", id: single.id, text: "x" })).status, 400);
  assert.equal((await post({ op: "drop", id: single.id })).status, 400);
  await new Promise((r) => setTimeout(r, 5)); // sent a moment later than it, as a person would
  const all = json(await post({ op: "send-all" }));
  assert.deepEqual(all.threads.map(said), ["first, changed", "third"]);
  assert.match(all.batch, /^[0-9a-f]{8}$/);
  assert.deepEqual((await threads()).filter((x) => x.id !== single.id).map((x) => [threadState(x), x.batch]), [["queued", all.batch], ["queued", all.batch]]);
  assert.deepEqual(json(await post({ op: "send-all" })), { threads: [], batch: null });

  // One of the batch withdrawn goes back to pending, alone; sent again it is no longer in the batch.
  assert.equal(threadState(json(await post({ op: "unsend", id: p3.id })).thread), "pending");
  assert.equal((await threads()).find((x) => x.id === p3.id).batch, null);
  assert.equal((await post({ op: "unsend", id: p3.id })).status, 400);
  await post({ op: "send", id: p3.id });
  assert.equal((await post({ op: "send", id: p3.id })).status, 400);

  // An agent comes back: everything queued, in the order sent; each says what it is.
  const got = await take(1000);
  const list = [got.thread, ...got.also];
  assert.deepEqual(list.map(said), ["alone, first in line", "first, changed", "third"]);
  assert.deepEqual(list.map((x) => x.batch), [null, all.batch, null]);
  assert.deepEqual(list.map((x) => x.state), ["taken", "taken", "taken"]);
  assert.deepEqual(Object.keys(got.thread), ["id", "n", "app", "cwd", "file", "line", "element", "elements", "rect", "width", "messages", "steps", "state", "sent", "batch", "resolved"]);
  assert.equal((await take(1)).thread, null);
  assert.equal((await post({ op: "unsend", id: p1.id })).status, 400);

  // Answered; a reply kept pending, then deleted: the thread is answered again. One the agent answered is not taken again.
  const comments = new Comments();
  comments.say(p1.id, "agent", "changed it");
  const first = async () => (await threads()).find((x) => x.id === p1.id);
  assert.equal(threadState(await first()), "answered");
  await post({ op: "say", id: p1.id, text: "and the title too" });
  assert.equal(threadState(await first()), "pending");
  assert.equal(json(await post({ op: "drop", id: p1.id })).thread.messages.length, 2);
  assert.equal(threadState(await first()), "answered");
  const queued = await mk("answered before it was taken", true);
  comments.say(queued.id, "agent", "answered from the list");
  assert.equal((await take(1)).thread, null);
  assert.deepEqual(json(await post({ op: "send-all" })).threads, []);
});

test("an agent at work: what it does shows, and words the person adds meanwhile reach it", async () => {
  const dir = appDir();
  const file = path.join(dir, "app.py");
  const app = new Apps().put({ id: Apps.idOf(file), file, cwd: dir, title: "t", python: "python3", streamlit: "1", args: [], at: "" });
  const ctx = { build: "t", proxy: 4811 };
  const post = (body) => handle(ctx, req("POST", `/api/comments?id=${app.id}`, body));
  const take = () => handle(ctx, req("POST", `/api/comments/take?id=${app.id}&ms=0`));
  const first = async () => json(await handle(ctx, req("GET", `/api/comments?id=${app.id}`))).threads[0];
  const x = json(await post({ op: "new", anchor: null, text: "bigger", send: true })).thread;
  const comments = new Comments();
  // Only a comment an agent took.
  assert.throws(() => comments.status(x.id, "looking"), /not one an agent took/);
  const got = json(await take()).thread;
  assert.deepEqual(got.steps, []);
  assert.deepEqual(comments.status(x.id, "  reading app.py  ").added, []);
  // Words the person adds while it works stay with the work: still taken, not queued again.
  await post({ op: "say", id: x.id, text: "and bolder", send: true });
  assert.equal(threadState(await first()), "taken");
  assert.equal(json(await take()).thread, null);
  const step = comments.status(x.id, "changing the title");
  assert.deepEqual(step.added.map((m) => m.text), ["and bolder"]);
  assert.deepEqual(step.thread.steps.map((s) => s.text), ["reading app.py", "changing the title"]);
  // Added after the last step: the reply is refused once, saying them; then it goes.
  await post({ op: "say", id: x.id, text: "blue, too", send: true });
  assert.throws(() => comments.say(x.id, "agent", "done"), /"blue, too"/);
  comments.say(x.id, "agent", "bigger, bolder and blue");
  let t = await first();
  assert.equal(threadState(t), "answered");
  assert.equal(t.steps.length, 2);
  // The person's next words start a new round: the steps go.
  await post({ op: "say", id: x.id, text: "smaller again", send: true });
  t = await first();
  assert.deepEqual([threadState(t), t.steps.length], ["queued", 0]);
});

test("every word the page says has its 中文 and 日本語", () => {
  const src = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  const said = new Set([...src.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g), ...src.matchAll(/\blabel: "((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]));
  assert.ok(said.size > 10);
  for (const name of ["zh", "ja"]) {
    const table = src.slice(src.indexOf(`const ${name} = {`), src.indexOf("};", src.indexOf(`const ${name} = {`)));
    const keys = new Set([...table.matchAll(/^\s*"((?:[^"\\]|\\.)*)":/gm)].map((m) => m[1]));
    assert.deepEqual([...said].filter((s) => !keys.has(s)), [], `missing in ${name}`);
    assert.deepEqual([...keys].filter((s) => !said.has(s)), [], `unused in ${name}`);
  }
});

test("tome_run.py notes the line that made each element and block", { skip: PY ? false : "no Python with Streamlit", timeout: 120000 }, () => {
  const dir = appDir();
  const out = path.join(dir, "notes.json");
  fs.writeFileSync(path.join(dir, "names.py"), "ROWS = 'rows'\n");
  fs.appendFileSync(path.join(dir, "app.py"), "import names\n");
  const code = [
    "import sys",
    `sys.path.insert(0, ${JSON.stringify(scripts)})`,
    "import tome_run",
    `notes = tome_run.install(${JSON.stringify(out)}, ${JSON.stringify(dir)})`,
    "from streamlit.testing.v1 import AppTest",
    `AppTest.from_file(${JSON.stringify(path.join(dir, "app.py"))}).run()`,
    "notes.write()",
  ].join("\n");
  const r = spawnSync(PY, ["-c", code], { encoding: "utf8", timeout: 120000, env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
  assert.equal(r.status, 0, r.stderr);
  const notes = JSON.parse(fs.readFileSync(out, "utf8"));
  assert.deepEqual(notes.files.map((f) => path.basename(f)), ["app.py", "names.py"], "the app's own modules it loaded, none of Streamlit's");
  const els = Object.values(notes.sessions)[0].elements;
  const at = (p) => els[JSON.stringify(p)];
  assert.equal(at([0, 0]).type, "heading");
  assert.equal(at([0, 0]).line, 4, "the line in the helper that made it");
  assert.deepEqual(at([0, 0]).stack.map((s) => s[1]), [4, 6], "and the call to the helper");
  assert.equal(at([0, 1]).kind, "block");
  assert.equal(at([0, 1, 0, 0]).type, "metric");
  assert.equal(at([0, 1, 1, 0]).code, 'st.button("Refresh")');
  assert.equal(at([0, 2]).type, "expandable");
  assert.equal(at([0, 2, 0]).line, 12);
});

test("an app runs behind the second port, with the probe in its page, its WebSocket passed through", { skip: PY ? false : "no Python with Streamlit", timeout: 120000 }, async () => {
  const dir = appDir();
  const file = path.join(dir, "app.py");
  const app = new Apps().put({ id: Apps.idOf(file), file, cwd: dir, title: "t", python: PY, streamlit: "?", args: [], at: "" });
  const { server, proxy, proxyPort, port } = await serve(48610);
  try {
    await startApp(app);
    const res = await fetch(`http://127.0.0.1:${proxyPort}/a/${app.id}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /<script src="\/__tome\/probe.js"><\/script><\/head>/);
    assert.match(res.headers.get("content-security-policy"), new RegExp(`frame-ancestors http://127.0.0.1:${port}`));
    assert.equal((await fetch(`http://127.0.0.1:${proxyPort}/__tome/probe.js`)).status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${proxyPort}/a/0000000000000000/`)).status, 502);
    const opened = await new Promise((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${proxyPort}/a/${app.id}/_stcore/stream`, ["streamlit"]);
      ws.addEventListener("open", () => (ws.close(), resolve(true)));
      ws.addEventListener("error", () => resolve(false));
    });
    assert.equal(opened, true);
    const status = json(await handle({ build: "t", proxy: proxyPort }, req("GET", `/api/app?id=${app.id}`)));
    assert.equal(status.ready, true);
  } finally {
    await stopApp(app.id);
    server.close();
    proxy.close();
  }
});
