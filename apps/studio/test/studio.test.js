// The tome-studio-abstract runtime: the rule language; YAML, CSV and notes;
// a work's things from Markdown files, CSV rows and files with a note beside
// them, with their links and what the rules find; what the grammar check
// says; turns (what changed, what waits to be taken, undo, turns that
// overlap); the comment queue; the server's calls; and the copy of the
// runtime a studio keeps in its scripts/.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import net from "node:net";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const runtime = path.join(here, "../../../skills/tome-studio-abstract/scripts");
const { parse, evaluate, fill, ExprError } = await import(path.join(runtime, "expr.mjs"));
const { parseYaml, parseCsv, splitNote, fieldType, readLink, checkGrammar, readWork } = await import(path.join(runtime, "model.mjs"));
const { Comments, Turns, threadState, cleanAnchor } = await import(path.join(runtime, "work.mjs"));
const { syncInto } = await import(path.join(runtime, "studio.mjs"));

const tmp = (p) => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), p)));
function write(root, files) {
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), typeof text === "string" ? text : JSON.stringify(text, null, 2));
  }
  return root;
}

/** A small studio with every source, view, kind of check and move. */
const GRAMMAR = {
  name: "tome-test",
  title: "测试",
  things: {
    人物: { folder: "人物", fields: { 阵营: ["主角方", "反派"], 年龄: "number", 关系: "→人物[]" } },
    章节: { folder: "章节", sort: "序号", fields: { 序号: "number", 出场: "→人物[]" } },
    商品: { folder: "商品", title: "名称", fields: { 名称: "text", 成本: "number" } },
    日价格: { table: "data/daily.csv", key: ["sku", "date"], fields: { sku: "→商品", date: "date", price: "number" } },
    图: { files: "media", match: "*.png", fields: { 说明: "text", 人物: "→人物[]" } },
  },
  links: [{ id: "关系", from: "人物", field: "关系", to: "人物", directed: false }],
  views: [
    { id: "关系图", type: "graph", things: ["人物"], color: "阵营" },
    { id: "故事线", type: "timeline", things: ["章节"], at: "序号" },
    { id: "阵营板", type: "board", things: ["人物"], by: "阵营" },
    { id: "价格", type: "table", things: ["日价格"], columns: ["sku", "date", "price"] },
    { id: "稿子", type: "doc", things: ["章节"] },
  ],
  checks: [
    { id: "没出场", each: "人物", rule: "count(incoming(章节.出场)) == 0", say: "{name} 没出场" },
    { id: "低于成本", each: "日价格", rule: "price < sku.成本", say: "{sku.名称} {date} 卖 {price}", level: "bad" },
    { id: "跳价", each: "日价格", rule: "prev(price) != null and abs(price / prev(price) - 1) > 0.15", say: "{date}: {prev(price)} → {price}" },
    { id: "人设", ask: "人设对得上吗？" },
  ],
  moves: [
    { id: "写小传", on: "人物", say: "补人物小传" },
    { id: "跑", run: "scripts/run.mjs", say: "跑脚本" },
  ],
  outputs: [{ id: "稿子", file: "稿子.md" }],
};
const SKILL = "---\nname: tome-test\ndescription: test\n---\n\n## 动作：写小传\n\n写。\n";
// The script move: changes a thing, writes a new one, says what it did.
const RUN = `import fs from "node:fs";
fs.appendFileSync("商品/A.md", "\\n跑过了\\n");
fs.mkdirSync("人物", { recursive: true });
fs.writeFileSync("人物/新人.md", "---\\n阵营: 主角方\\n---\\n脚本写的\\n");
console.log("done " + process.env.STUDIO_MOVE + " in " + (process.env.STUDIO_WORK === process.cwd()));
`;

/** A work of the test studio. */
function work(extra = {}) {
  return write(tmp("tome-studio-work-"), {
    "人物/林雪.md": '---\n阵营: 主角方\n年龄: 19\n关系:\n  - "[[沈砚]] 师兄"\n---\n## 小传\n\n渔家女。\n',
    "人物/沈砚.md": "---\n阵营: 主角方\n---\n",
    "人物/陆九.md": "---\n阵营: 中立\n---\n",
    "章节/第1章.md": '---\n序号: 1\n出场:\n  - "[[林雪]]"\n  - "[[沈砚]]"\n  - "[[白先生]]"\n---\n## 正文\n\n雾。\n',
    "商品/A.md": "---\n名称: 豆子\n成本: 48\n---\n",
    "data/daily.csv": "sku,date,price\nA,2026-03-01,78\nA,2026-03-02,40\nA,2026-03-03,78\n",
    "media/码头.png": "png",
    "media/码头.md": '---\n说明: 早上的码头\n人物:\n  - "[[林雪]]"\n---\n',
    "media/没有说明.png": "png",
    ...extra,
  });
}

test("rules: a small language with no way out of it", () => {
  const world = { things: [], kinds: new Set(), byId: new Map(), field: (t, n) => (Object.hasOwn(t?.values ?? {}, n) ? t.values[n] : null), incoming: () => [], prev: () => null };
  const ev = (src, values = {}) => evaluate(parse(src), { id: "t", kind: "k", values }, world);
  assert.equal(ev("1 + 2 * 3"), 7);
  assert.equal(ev("(1 + 2) * 3 >= 9 and not false"), true);
  assert.equal(ev('a == "x" or b > 2', { a: "y", b: 3 }), true);
  assert.equal(ev("empty(a) && !empty(b)", { a: [], b: "z" }), true);
  assert.equal(ev("abs(a - 10)", { a: 4 }), 6);
  assert.equal(ev("len(a)", { a: [1, 2] }), 2);
  assert.equal(ev("days(a, b)", { a: "2026-03-01", b: "2026-03-08" }), 7, "from a to b");
  assert.equal(ev('contains(a, "雾")', { a: "雾港" }), true);
  assert.equal(ev("missing"), null);
  assert.equal(ev("constructor"), null, "a field that is not there, even one every object has");
  assert.equal(fill("{a} 和 {a + 1}", { id: "t", kind: "k", values: { a: 1 } }, world), "1 和 2");
  for (const bad of ["a +", "process.exit(1)", "x[0]", "eval(1)", "toString(1)", "1 ;", "a = = b", "`a`"]) {
    assert.throws(() => parse(bad), ExprError, bad);
  }
});

test("YAML, CSV and notes as a studio reads them", () => {
  assert.deepEqual(parseYaml('a: 1\nb: "[[x]] y"\nc:\n  - "[[p]]"\n  - q\nd: |\n  one\n  two\ne: true\nf: 2026-03-01\n'), { a: 1, b: "[[x]] y", c: ["[[p]]", "q"], d: "one\ntwo", e: true, f: "2026-03-01" });
  assert.deepEqual(parseCsv('a,b\n"x, y","he said ""hi"""\n"two\nlines",3\n'), [["a", "b"], ["x, y", 'he said "hi"'], ["two\nlines", "3"]]);
  assert.deepEqual(splitNote("---\na: 1\n---\nbody\n"), { fields: { a: 1 }, body: "body\n", bodyLine: 4 });
  assert.deepEqual(splitNote("no fields\n").fields, {});
  assert.deepEqual(fieldType("→人物[]"), { type: "link", to: "人物", many: true });
  assert.deepEqual(fieldType(["a", "b"]), { type: "option", options: ["a", "b"] });
  assert.equal(fieldType("colour"), null);
  assert.deepEqual(readLink("[[沈砚]] 师兄"), { name: "沈砚", label: "师兄" });
  assert.deepEqual(readLink("[[人物/沈砚.md|砚]]"), { name: "沈砚", label: null });
  assert.deepEqual(readLink("A01"), { name: "A01", label: null });
});

test("a work's things come from Markdown files, CSV rows and files with a note; links become edges; rules find what they say", () => {
  const dir = work();
  const m = readWork(GRAMMAR, dir);
  const kinds = (k) => m.things.filter((t) => t.kind === k);
  assert.deepEqual(kinds("人物").map((t) => t.id).sort(), ["人物/林雪.md", "人物/沈砚.md", "人物/陆九.md"]);
  assert.deepEqual(kinds("日价格").map((t) => t.id), ["data/daily.csv#A · 2026-03-01", "data/daily.csv#A · 2026-03-02", "data/daily.csv#A · 2026-03-03"]);
  assert.equal(kinds("日价格")[1].row, 3, "a row's line in the file");
  assert.equal(kinds("商品")[0].title, "豆子");
  const pic = kinds("图").find((t) => t.id === "media/码头.png");
  assert.equal(pic.note, "media/码头.md");
  assert.equal(pic.values.说明, "早上的码头");
  assert.equal(kinds("图").find((t) => t.id === "media/没有说明.png").note, null, "a file with no note beside it is still a thing");
  assert.equal(kinds("图").length, 2, "the note is not a thing of its own");

  const edge = m.edges.find((e) => e.field === "关系");
  assert.deepEqual([edge.from, edge.to, edge.label, edge.directed], ["人物/林雪.md", "人物/沈砚.md", "师兄", false]);
  assert.ok(m.edges.some((e) => e.from === "data/daily.csv#A · 2026-03-01" && e.to === "商品/A.md"), "a CSV cell links too");
  assert.ok(m.edges.some((e) => e.from === "media/码头.png" && e.to === "人物/林雪.md"), "a file's note links too");

  const problems = m.problems.map((p) => `${p.thing} ${p.field}: ${p.problem}`);
  assert.ok(problems.includes('章节/第1章.md 出场: "白先生" is no 人物'), problems.join("\n"));
  assert.ok(problems.includes('人物/陆九.md 阵营: "中立" is not one of 主角方 / 反派'), problems.join("\n"));

  const hits = Object.fromEntries(m.checks.map((c) => [c.id, c.ask ? "ask" : c.hits.map((h) => h.say)]));
  assert.deepEqual(hits.没出场, ["陆九 没出场"]);
  assert.deepEqual(hits.低于成本, ["豆子 2026-03-02 卖 40"]);
  assert.deepEqual(hits.跳价, ["2026-03-02: 78 → 40", "2026-03-03: 40 → 78"]);
  assert.equal(hits.人设, "ask");
});

test("the grammar check says what is wrong and where", () => {
  const dir = write(tmp("tome-studio-g-"), { "SKILL.md": SKILL, "scripts/run.mjs": RUN });
  assert.deepEqual(checkGrammar(GRAMMAR, dir), []);
  const said = (g, d = dir) => checkGrammar(g, d).join("\n");
  const spanned = structuredClone(GRAMMAR);
  spanned.views[1].spans = [{ things: "人物", from: "年龄", to: "年龄", lane: "人物", open: "未完" }];
  assert.deepEqual(checkGrammar(spanned, dir), [], "a timeline's spans name a kind and its fields");
  const broken = structuredClone(GRAMMAR);
  broken.name = "Test";
  broken.colour = "red";
  broken.things.人物.fields.年龄 = "integer";
  broken.things.章节.fields.出场 = "→角色[]";
  broken.things.日价格.folder = "x";
  broken.views.push({ id: "关系图", type: "pie", things: ["人物"] });
  broken.views[2].by = "年龄";
  broken.views[1].spans = [{ things: "伏笔", from: "埋" }, { things: "人物", from: "生日", to: "死" }];
  broken.checks[0].rule = "count(incoming(章节.出场) ==";
  broken.checks[1].rule = "price < 成本";
  broken.moves.push({ id: "写结局", on: "人物" }, { id: "跑别的", run: "scripts/none.mjs" });
  const s = said(broken);
  for (const want of [
    /^name: a name like "tome-novel"/m,
    /^colour: not part of the grammar/m,
    /^things\.人物\.fields\.年龄: "integer" is not a type/m,
    /^things\.章节\.fields\.出场: "→角色" names no kind of thing/m,
    /^things\.日价格: exactly one source/m,
    /^views\[5\] \(关系图\): an id used twice/m,
    /^views\[5\] \(关系图\)\.type: one of graph, timeline, board, table, doc/m,
    /^views\[1\] \(故事线\)\.spans\[0\]\.things: one kind of thing/m,
    /^views\[1\] \(故事线\)\.spans\[1\]\.from: the field of 人物 where a bar starts/m,
    /^views\[1\] \(故事线\)\.spans\[1\]\.to: the field of 人物 where a bar ends/m,
    /^views\[2\] \(阵营板\)\.by: a field that is one of some options/m,
    /^checks\[0\] \(没出场\)\.rule: the rule ends too soon/m,
    /^checks\[1\] \(低于成本\)\.rule: "成本" is not a field of 日价格/m,
    /^moves\[2\] \(写结局\): SKILL\.md has no section on it \("## 动作：写结局"\)/m,
    /^moves\[3\] \(跑别的\)\.run: scripts\/none\.mjs is not in the studio's folder/m,
  ]) {
    assert.match(s, want);
  }
  assert.match(said(GRAMMAR, tmp("tome-studio-g-")), /^SKILL\.md: a studio has one/m);
});

test("a turn keeps what changed; a new thing waits to be taken; undo puts things back and leaves what changed again since", () => {
  const dir = work();
  const turns = new Turns(dir);
  const isThing = (rel) => /^(人物|章节|商品)\/.*\.md$/.test(rel);
  const t = turns.begin({ why: "test" });
  fs.appendFileSync(path.join(dir, "人物/林雪.md"), "\n她怕水。\n");
  fs.writeFileSync(path.join(dir, "人物/阿蛮.md"), "---\n阵营: 主角方\n---\n");
  fs.writeFileSync(path.join(dir, "稿子.md"), "稿子\n");
  fs.rmSync(path.join(dir, "人物/陆九.md"));
  const ended = turns.end(t.id, isThing);
  assert.deepEqual(ended.changes.map((c) => [c.path, c.was === null, c.now === null]), [
    ["人物/林雪.md", false, false],
    ["人物/陆九.md", false, true],
    ["稿子.md", true, false],
  ]);
  assert.deepEqual(ended.proposals, ["人物/阿蛮.md"]);
  assert.equal(fs.existsSync(path.join(dir, "人物/阿蛮.md")), false, "a new thing leaves the work until it is taken");
  assert.deepEqual(turns.proposals().map((p) => [p.rel, p.turn]), [["人物/阿蛮.md", t.id]]);
  const m = readWork(GRAMMAR, dir, turns.proposals());
  assert.equal(m.things.find((x) => x.id === "人物/阿蛮.md").proposed, t.id, "it is read, marked as proposed");

  turns.settle(t.id, "人物/阿蛮.md", true);
  assert.ok(fs.existsSync(path.join(dir, "人物/阿蛮.md")));
  assert.deepEqual(turns.proposals(), []);
  assert.throws(() => turns.settle(t.id, "人物/阿蛮.md", true), /no proposal/);

  // 稿子.md changes again after the turn: undo leaves it and says so.
  fs.writeFileSync(path.join(dir, "稿子.md"), "改过的稿子\n");
  const { kept } = turns.undo(t.id);
  assert.deepEqual(kept, ["稿子.md"]);
  assert.equal(fs.readFileSync(path.join(dir, "稿子.md"), "utf8"), "改过的稿子\n");
  assert.doesNotMatch(fs.readFileSync(path.join(dir, "人物/林雪.md"), "utf8"), /她怕水/);
  assert.ok(fs.existsSync(path.join(dir, "人物/陆九.md")), "a removed file comes back");
  assert.equal(fs.existsSync(path.join(dir, "人物/阿蛮.md")), false, "what was taken from the turn goes with it");
  assert.throws(() => turns.undo(t.id), /undone already/);

  const u = turns.begin({});
  fs.writeFileSync(path.join(dir, "人物/苏晚.md"), "x");
  turns.end(u.id, isThing);
  turns.settle(u.id, "人物/苏晚.md", false);
  assert.equal(fs.existsSync(path.join(dir, "人物/苏晚.md")), false, "a dropped proposal is gone");
});

test("what the person took is kept as it was then, so that the page can show it as a change", () => {
  const dir = work();
  const turns = new Turns(dir);
  const turn = turns.begin({ threads: ["x"] });
  fs.writeFileSync(path.join(dir, "人物/新人.md"), "---\n年龄: 30\n---\n新来的\n");
  turns.end(turn.id, (rel) => /^人物\/.*\.md$/.test(rel));
  const taken = turns.settle(turn.id, "人物/新人.md", true);
  const change = taken.changes.find((c) => c.path === "人物/新人.md");
  assert.equal(change.was, null);
  assert.match(turns.blob(change.now).toString("utf8"), /新来的/);
});

test("turns that overlap keep their changes apart", () => {
  const dir = work();
  const turns = new Turns(dir);
  const agent = turns.begin({ threads: ["a"] });
  const script = turns.begin({ move: "跑" });
  fs.writeFileSync(path.join(dir, "价格规则.yaml"), "rules: []\n");
  assert.deepEqual(turns.end(script.id).changes.map((c) => c.path), ["价格规则.yaml"]);
  fs.writeFileSync(path.join(dir, "实验报告.md"), "报告\n");
  assert.deepEqual(turns.end(agent.id).changes.map((c) => c.path), ["实验报告.md"], "the script's file is the script's");
  turns.undo(agent.id);
  assert.ok(fs.existsSync(path.join(dir, "价格规则.yaml")), "undoing the agent leaves the script's file");
  assert.equal(fs.existsSync(path.join(dir, "实验报告.md")), false);

  // A proposal taken while another turn is open is not that turn's new thing.
  const isThing = (rel) => rel.startsWith("人物/");
  const p = turns.begin({});
  fs.writeFileSync(path.join(dir, "人物/阿蛮.md"), "x");
  turns.end(p.id, isThing);
  const open = turns.begin({});
  turns.settle(p.id, "人物/阿蛮.md", true);
  const e = turns.end(open.id, isThing);
  assert.deepEqual([e.changes, e.proposals], [[], []]);
  assert.ok(fs.existsSync(path.join(dir, "人物/阿蛮.md")));
});

test("comments: kept, sent, taken by an agent in the order sent, answered", () => {
  const dir = work();
  const c = new Comments(dir);
  const kept = c.add({ anchor: { thing: "人物/林雪.md", label: "人物 · 林雪" }, text: "她多大？", send: false });
  assert.equal(threadState(kept), "pending");
  const first = c.add({ anchor: null, text: "整体看看", send: true });
  const second = c.add({ anchor: { thing: "人物/沈砚.md", field: "关系" }, text: "关系对吗", send: true, move: { id: "写小传", on: "人物/沈砚.md" } });
  assert.equal(threadState(first), "queued");
  const taken = c.take(() => ({ id: "turn-1" }));
  assert.deepEqual(taken.map((t) => t.id), [first.id, second.id]);
  assert.ok(taken.every((t) => t.turn === "turn-1" && threadState(t) === "taken"));
  assert.deepEqual(c.take(() => ({ id: "turn-2" })), [], "nothing is taken twice");
  c.say(first.id, "agent", "看过了");
  assert.equal(threadState(c.load().threads.find((t) => t.id === first.id)), "answered");
  assert.equal(threadState(c.load().threads.find((t) => t.id === kept.id)), "pending", "a kept comment waits until it is sent");
  assert.throws(() => c.add({ anchor: null, text: "  ", send: true }), /no text/);
});

test("an agent at work: what it does shows, and words the person adds meanwhile reach it", () => {
  const dir = work();
  const c = new Comments(dir);
  const x = c.add({ anchor: { thing: "人物/林雪.md" }, text: "年龄写清楚", send: true });
  assert.throws(() => c.status(x.id, "在看"), /not one an agent took/);
  const [got] = c.take(() => ({ id: "turn-1" }));
  assert.deepEqual(got.steps, []);
  assert.deepEqual(c.status(x.id, "  读 人物/林雪.md  ").added, []);
  // Words the person adds while it works stay with the work: still taken, not taken again.
  c.say(x.id, "user", "顺便写生日", { send: true });
  assert.equal(threadState(c.load().threads[0]), "taken");
  assert.deepEqual(c.take(() => ({ id: "turn-2" })), []);
  const step = c.status(x.id, "改 年龄 一栏");
  assert.deepEqual(step.added.map((m) => m.text), ["顺便写生日"]);
  assert.deepEqual(step.thread.steps.map((s) => s.text), ["读 人物/林雪.md", "改 年龄 一栏"]);
  // Added after the last step: the reply is refused once, saying them; then it goes.
  c.say(x.id, "user", "星座也要", { send: true });
  assert.throws(() => c.say(x.id, "agent", "改好了"), /"星座也要"/);
  c.say(x.id, "agent", "年龄、生日、星座都写上了");
  let t = c.load().threads[0];
  assert.deepEqual([threadState(t), t.steps.length], ["answered", 2]);
  // The person's next words start a new round: the steps go.
  c.say(x.id, "user", "再短一点", { send: true });
  t = c.load().threads[0];
  assert.deepEqual([threadState(t), t.steps.length], ["queued", 0]);
});

test("an anchor keeps only what it may say", () => {
  assert.throws(() => cleanAnchor({ file: "../etc/passwd" }), /anchor\.file/);
  assert.throws(() => cleanAnchor("x"), /anchor/);
  assert.deepEqual(cleanAnchor({ thing: "人物/林雪.md", lines: [5, 3], quote: "  雾  ", label: "x", other: 1 }), { thing: "人物/林雪.md", lines: [5, 5], quote: "雾", label: "x" });
  assert.equal(cleanAnchor(null), null);
});

// ---- the server, from a studio that holds a copy of the runtime ----

const studioDir = write(tmp("tome-studio-s-"), { "studio.json": GRAMMAR, "SKILL.md": SKILL, "scripts/run.mjs": RUN });
syncInto(studioDir);
process.env.TOME_TEST_HOME = tmp("tome-studio-home-");
const copy = await import(path.join(studioDir, "scripts/studio.mjs"));

function req(method, target, body, headers = {}) {
  const url = new URL(target, "http://x");
  const h = { host: "127.0.0.1:4850", ...headers };
  if (method !== "GET" && !("x-tome-studio" in headers)) h["x-tome-studio"] = "1";
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  return { method, path: decodeURIComponent(url.pathname), query: url.searchParams, headers: h, body: Buffer.from(body === undefined ? "" : JSON.stringify(body)) };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));

test("sync copies the runtime into a studio and leaves the studio's own scripts", () => {
  const files = JSON.parse(fs.readFileSync(path.join(studioDir, "scripts/.runtime.json"), "utf8")).files;
  for (const f of ["studio.mjs", "model.mjs", "expr.mjs", "work.mjs", "page-server.mjs", "page/page.js", "page/views.js", "page/index.html"]) assert.ok(files.includes(f), f);
  assert.ok(!files.includes("run.mjs"));
  assert.deepEqual(syncInto(studioDir, { check: true }), [], "nothing differs right after");
  fs.appendFileSync(path.join(studioDir, "scripts/model.mjs"), "\n// edited here\n");
  assert.deepEqual(syncInto(studioDir, { check: true }), [{ file: "model.mjs", state: "differs" }]);
  assert.deepEqual(syncInto(studioDir), [{ file: "model.mjs", state: "wrote" }]);
  assert.ok(fs.existsSync(path.join(studioDir, "scripts/run.mjs")), "the studio's own script stays");
  assert.throws(() => syncInto(tmp("tome-studio-none-")), /no studio\.json/);
});

test("the server: its own page only; a work; a comment the agent takes; a move; a script that writes back; a proposal taken; undo", async () => {
  const ctx = {};
  const call = async (...a) => copy.handle(ctx, req(...a));
  assert.equal((await call("POST", "/api/comments?id=x", { op: "new" }, { "x-tome-studio": null })).status, 403, "a write needs the page's header");
  assert.equal((await call("GET", "/api/works", undefined, { host: "evil.example:4850" })).status, 403);

  const dir = work();
  const w = new copy.Works(process.env.TOME_TEST_HOME).add(dir);
  const d = json(await call("GET", `/api/work?id=${w.id}`));
  assert.equal(d.studio.name, "tome-test");
  assert.deepEqual(d.grammarProblems, []);
  assert.equal(d.things.length, 3 + 1 + 1 + 3 + 2);
  assert.ok(d.checks.find((c) => c.id === "没出场").hits.length === 1);
  assert.equal((await call("GET", `/api/work?id=nope`)).status, 404);

  // A comment, sent; the agent takes it and a turn begins.
  const th = json(await call("POST", `/api/comments?id=${w.id}`, { op: "new", anchor: { thing: "人物/林雪.md" }, text: "加一句", send: true })).thread;
  const got = json(await call("POST", `/api/comments/take?id=${w.id}&ms=0`)).thread;
  assert.equal(got.id, th.id);
  assert.ok(got.turn);
  assert.equal(got.at.thing.file, path.join(dir, "人物/林雪.md"));

  // An agent's move needs the thing it is done on; then it goes to the queue.
  assert.equal((await call("POST", `/api/move?id=${w.id}`, { move: "写小传" })).status, 400);
  const mv = json(await call("POST", `/api/move?id=${w.id}`, { move: "写小传", on: "人物/沈砚.md" })).thread;
  assert.deepEqual(mv.move, { id: "写小传", on: "人物/沈砚.md" });
  const took = json(await call("POST", `/api/comments/take?id=${w.id}&ms=0`)).thread;
  assert.equal(took.move.id, "写小传");

  // A script's move runs now, and says in its thread what it did.
  const run = json(await call("POST", `/api/move?id=${w.id}`, { move: "跑" })).thread;
  let t;
  for (let i = 0; i < 100; i++) {
    t = new Comments(dir).load().threads.find((x) => x.id === run.id);
    if (t.run?.state !== "running") break;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.equal(t.run.state, "done", JSON.stringify(t));
  assert.match(t.messages.at(-1).text, /改了 1 个文件[\s\S]*新东西 1 个[\s\S]*done 跑 in true/);
  const after = json(await call("GET", `/api/work?id=${w.id}`));
  assert.deepEqual(after.proposals, [{ path: "人物/新人.md", turn: t.turn }]);
  assert.ok(after.things.find((x) => x.id === "人物/新人.md").proposed);

  assert.equal((await call("POST", `/api/proposal?id=${w.id}`, { turn: t.turn, path: "人物/新人.md", take: true })).status, 200);
  assert.ok(fs.existsSync(path.join(dir, "人物/新人.md")));
  assert.equal((await call("POST", `/api/undo?id=${w.id}`, { turn: t.turn })).status, 200);
  assert.equal(fs.existsSync(path.join(dir, "人物/新人.md")), false);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, "商品/A.md"), "utf8"), /跑过了/);

  // Only files the page shows, inside the work.
  assert.equal((await call("GET", `/api/file?id=${w.id}&path=media/码头.png`)).status, 200);
  assert.equal((await call("GET", `/api/file?id=${w.id}&path=../x.md`)).status, 400);
  assert.equal((await call("GET", `/api/file?id=${w.id}&path=.studio/comments.json`)).status, 400);
});

// ---- embedded in an app (docs/EMBED.md) ----

const repo = path.resolve(here, "../../..");

test("the works an app asks for: each opened work's folder and its address on the page", () => {
  const ctx = {};
  const dir = work();
  const w = new copy.Works(process.env.TOME_TEST_HOME).add(dir);
  const listed = copy.openWorks(ctx);
  assert.deepEqual(listed.find((x) => x.root === dir), { id: w.id, root: dir, url: `/w/${w.id}`, title: path.basename(dir) });
  for (const x of listed) assert.ok(path.isAbsolute(x.root) && /^\/w\/[0-9a-f]{16}$/.test(x.url), JSON.stringify(x));
  assert.ok(ctx.works, "the same list the page's own calls use");
});

/** A free port of this machine. */
const freePort = () =>
  new Promise((done, fail) => {
    const s = net.createServer();
    s.once("error", fail);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => done(port));
    });
  });

test("the page served from a studio's copy says it can be embedded, lists its works, and takes the embed mode", async (t) => {
  // Its own home (no page of this machine is touched) and its own port.
  const home = tmp("tome-studio-embed-home-");
  const dir = work();
  const w = new copy.Works(home).add(dir);
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(studioDir, "scripts/studio.mjs"), "serve", "--port", String(port)], { env: { ...process.env, TOME_TEST_HOME: home, TOME_PAGE_TRIAL: "" }, stdio: ["ignore", "ignore", "pipe"] });
  t.after(() => child.kill("SIGTERM"));
  let err = "";
  child.stderr.on("data", (c) => (err += c));
  const base = `http://127.0.0.1:${port}`;
  let use = null;
  for (let i = 0; i < 100 && !use; i++) {
    use = await fetch(`${base}/__tome/use`).then((r) => (r.ok ? r.json() : null), () => null);
    if (!use) await new Promise((r) => setTimeout(r, 50));
  }
  assert.ok(use, `it started: ${err}`);
  assert.equal(use.embed, true);
  assert.equal(use.shell, 1, "it follows the shell contract (docs/EMBED.md, sections 9–12)");
  assert.equal(use.pid, child.pid);

  const works = await fetch(`${base}/__tome/works`).then((r) => r.json());
  assert.deepEqual(works.works, [{ id: w.id, root: dir, url: `/w/${w.id}`, title: path.basename(dir) }]);
  const foreign = await new Promise((done, fail) => http.get({ host: "127.0.0.1", port, path: "/__tome/works", headers: { host: "evil.example:1" } }, (r) => (r.resume(), done(r.statusCode))).on("error", fail));
  assert.equal(foreign, 403, "only this machine by name");

  // The work's address with ?embed=team is the page; no bar of a newer version is put in it by the server for the app.
  const html = await fetch(`${base}${works.works[0].url}?embed=team`).then((r) => r.text());
  assert.match(html, /<script type="module" src="\/page\.js"><\/script>/);
  const js = await fetch(`${base}/page.js`).then((r) => r.text());
  for (const s of ['get("embed") === "team"', "window.tomeHost", "window.tomeEmbed", '"ready"', '"commentsSent"', '"escapeUnhandled"', '"bubble"', '"counts"', '"serverLost"', '"serverBack"', "AbortController"]) assert.ok(js.includes(s), s);
  const css = await fetch(`${base}/page.css`).then((r) => r.text());
  assert.match(css, /html\.embed \{/);
  // In a shell: every value it tells and every thing it is asked is there; the shell's own files are the studio's copy.
  for (const s of ["work", "views", "tools", "zoom", "selected", "threads", "changes"]) assert.ok(js.includes(`shell.tell("${s}"`), `it tells ${s}`);
  for (const s of ["setView:", "zoomBy:", "act:", "say:", "thread:", "unpoint:"]) assert.ok(js.includes(s), `it answers ${s}`);
  assert.match(css, /\.shelled \.panel/);
  const shell = await fetch(`${base}${works.works[0].url}?shell=1`).then((r) => r.text());
  assert.match(shell, /\/__tome\/shell\.js/);
  assert.match(await fetch(`${base}${works.works[0].url}?embed=team&host=shell`).then((r) => r.text()), /\/__tome\/host\.js/);
  assert.match(await fetch(`${base}/__tome/embed.js`).then((r) => r.text()), /export function shellOf/);
  // The page of one work answers as before.
  const d = await fetch(`${base}/api/work?id=${w.id}`).then((r) => r.json());
  assert.equal(d.work.dir, dir);
});

test("every studio in this repo holds the runtime as it is, the shared page server included", () => {
  const runtime = path.join(repo, "skills/tome-studio-abstract/scripts");
  assert.ok(fs.readFileSync(path.join(runtime, "page-server.mjs")).equals(fs.readFileSync(path.join(repo, "shared/page-server.mjs"))), "the runtime's page server is the shared one");
  const studios = fs.readdirSync(path.join(repo, "skills")).filter((d) => d !== "tome-studio-abstract" && fs.existsSync(path.join(repo, "skills", d, "studio.json")));
  assert.ok(studios.includes("tome-novel"));
  for (const s of studios) assert.deepEqual(syncInto(path.join(repo, "skills", s), { check: true }), [], `${s}: run studio.mjs sync skills/${s}`);
  // A copy made now is the runtime, byte for byte.
  for (const f of JSON.parse(fs.readFileSync(path.join(studioDir, "scripts/.runtime.json"), "utf8")).files.filter((f) => f !== "model.mjs")) assert.ok(fs.readFileSync(path.join(studioDir, "scripts", f)).equals(fs.readFileSync(path.join(runtime, f))), f);
});
