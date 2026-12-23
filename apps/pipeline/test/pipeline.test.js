// The tome-pipeline skill: what `check` reads in pipeline.json, a run carried
// from start to end (order, steps taken from earlier runs, retries, time
// limits, a question for a person, an agent), `resume`, the lock, the
// server's rules (only opened pipelines, only files of their runs), and the
// comments on a step that an agent takes and answers.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

// Never this machine's own home: a skill installed for every session goes to ~/.claude/skills.
process.env.HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-pipeline-userhome-")));
process.env.TOME_PIPELINE_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-pipeline-home-")));
const scripts = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../skills/tome-pipeline/scripts");
const { answer, checkPipeline, cleanAnchor, Comments, handle, holder, lastLine, layout, listRuns, makePipeline, makeSkill, parseDuration, parseSets, Pipelines, readPipeline, readStatus, relParts, runPipeline, runsDir, shell, skillState, skillZip, threadState, view } = await import(path.join(scripts, "pipeline.mjs"));

/** A pipeline's folder with these steps and files; `calls.log` beside it gets a line per step that ran. */
function folder(steps, files = {}, extra = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-pipeline-")));
  fs.mkdirSync(path.join(dir, "steps"));
  fs.writeFileSync(path.join(dir, "pipeline.json"), JSON.stringify({ format: 1, title: "Test", steps, ...extra }));
  for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), text);
  return dir;
}
const calls = (dir) => {
  try {
    return fs.readFileSync(path.join(dir, "calls.log"), "utf8").trim().split("\n").filter(Boolean);
  } catch {
    return [];
  }
};
/** A sh step's script: notes the call, then the body. */
const sh = (body) => `echo "$STEP" >> "$PIPELINE_DIR/calls.log"\n${body}\n`;
const quiet = { say: () => {} };
const lines = () => {
  const out = [];
  return { say: (l) => out.push(l), out };
};

test("paths and durations", () => {
  assert.deepEqual(relParts("steps/a.sh"), ["steps", "a.sh"]);
  for (const bad of ["", "/etc/passwd", "../x", "a/../b", ".git/config", "a\\b"]) assert.equal(relParts(bad), null, bad);
  assert.equal(parseDuration("90s"), 90000);
  assert.equal(parseDuration("15m"), 900000);
  assert.equal(parseDuration("2h"), 7200000);
  assert.equal(parseDuration(30), 30000);
  assert.equal(parseDuration("soon"), null);
});

test("check: what is wrong in pipeline.json, and which steps are not written yet", () => {
  const dir = folder(
    [
      { id: "fetch", kind: "sh", run: "steps/fetch.sh", out: ["a.txt"] },
      { id: "write", kind: "agent", prompt: "steps/write.md", needs: ["fetch"], out: ["b.md"] },
      { id: "pick", kind: "human", needs: ["write"], choices: "write/b.md" },
      { id: "cmd", kind: "sh", run: "echo hi > x.txt", needs: ["pick"] },
    ],
    { "steps/fetch.sh": "true" },
  );
  const ok = checkPipeline(dir);
  assert.deepEqual(ok.problems, []);
  assert.deepEqual(ok.todo, [{ step: "write", missing: "steps/write.md" }]);
  assert.deepEqual(layout(readPipeline(dir).steps), { at: { fetch: [0, 0], write: [1, 0], pick: [2, 0], cmd: [3, 0] }, lanes: {} });
  assert.deepEqual(readPipeline(dir).steps.find((s) => s.id === "pick").out, ["answer.txt"]);

  fs.writeFileSync(
    path.join(dir, "pipeline.json"),
    JSON.stringify({
      format: 2,
      steps: [
        { id: "A", kind: "sh", run: "x" },
        { id: "a", kind: "bash", run: "x" },
        { id: "a", kind: "sh", run: "x" },
        { id: "b", kind: "agent", prompt: "../p.md" },
        { id: "c", kind: "sh", needs: ["d", "nope"], run: "x", retry: 99, timeout: "soon", colour: 1 },
        { id: "d", kind: "sh", needs: ["c"], run: "x", out: ["_log.txt"] },
        { id: "e", kind: "human", choices: "c/x.md" },
      ],
    }),
  );
  const problems = checkPipeline(dir).problems.join("\n");
  for (const want of [/format 2/, /steps\[0\]: id is lowercase/, /step "a": kind is one of/, /a second step "a"/, /an agent step needs prompt/, /an agent step needs out/, /needs "nope", which is not a step/, /retry is a whole number/, /timeout is like/, /unknown field colour/, /out "_log.txt"/, /go round in a circle: (c → d → c|d → c → d)/, /choices come from "c", which it does not need/]) {
    assert.match(problems, want);
  }
});

test("a run: steps in order, side by side, files passed on; the next run takes unchanged steps from it", async () => {
  const dir = folder(
    [
      { id: "fetch", kind: "sh", run: "steps/fetch.sh", out: ["a.txt"], fresh: true },
      { id: "upper", kind: "sh", run: "steps/upper.mjs", needs: ["fetch"], out: ["b.txt"] },
      { id: "count", kind: "sh", run: "steps/count.sh", needs: ["fetch"], out: ["c.txt"] },
      { id: "join", kind: "sh", run: 'cat "$IN_UPPER/b.txt" "$IN_COUNT/c.txt" > d.txt; echo join >> "$PIPELINE_DIR/calls.log"', needs: ["upper", "count"], out: ["d.txt"] },
    ],
    {
      "steps/fetch.sh": sh("printf 'news' > a.txt"),
      "steps/upper.mjs": 'import fs from "node:fs";\nfs.appendFileSync(process.env.PIPELINE_DIR + "/calls.log", "upper\\n");\nfs.writeFileSync("b.txt", fs.readFileSync(process.env.IN_FETCH + "/a.txt", "utf8").toUpperCase());\n',
      "steps/count.sh": sh('wc -c < "$IN_FETCH/a.txt" | tr -d " " > c.txt'),
    },
  );
  const first = await runPipeline(dir, quiet);
  assert.equal(first.state, "done");
  assert.deepEqual(new Set(calls(dir)), new Set(["fetch", "upper", "count", "join"]));
  assert.equal(calls(dir).at(-1), "join");
  const run1 = path.join(dir, "runs", first.run);
  assert.equal(fs.readFileSync(path.join(run1, "join/d.txt"), "utf8"), "NEWS4\n");
  assert.ok(fs.existsSync(path.join(run1, "fetch/_log.txt")));

  // fetch reads the outside world and runs again; it made the same file, so the rest is taken from run 1.
  fs.writeFileSync(path.join(dir, "calls.log"), "");
  const out = lines();
  const second = await runPipeline(dir, out);
  assert.deepEqual(calls(dir), ["fetch"]);
  assert.deepEqual(Object.fromEntries(Object.entries(second.steps).map(([k, s]) => [k, [s.state, s.from ?? null]])), { fetch: ["done", null], upper: ["skipped", first.run], count: ["skipped", first.run], join: ["skipped", first.run] });
  assert.equal(fs.readFileSync(path.join(dir, "runs", second.run, "join/d.txt"), "utf8"), "NEWS4\n");
  assert.match(out.out.at(-1), /^DONE Test · run \S+ · took \d+(\.\d)?s$/);

  // A changed script runs again, and the steps after it whose input changed.
  fs.writeFileSync(path.join(dir, "calls.log"), "");
  fs.writeFileSync(path.join(dir, "steps/count.sh"), sh('echo "n=$(wc -c < "$IN_FETCH/a.txt" | tr -d " ")" > c.txt'));
  const third = await runPipeline(dir, quiet);
  assert.deepEqual(calls(dir), ["fetch", "count", "join"]);
  assert.equal(fs.readFileSync(path.join(dir, "runs", third.run, "join/d.txt"), "utf8"), "NEWSn=4\n");
  assert.deepEqual(listRuns(dir), [third.run, second.run, first.run]);

  // --all runs everything; --only runs one step with what it needs from the latest runs.
  fs.writeFileSync(path.join(dir, "calls.log"), "");
  await runPipeline(dir, { ...quiet, all: true });
  assert.deepEqual(new Set(calls(dir)), new Set(["fetch", "upper", "count", "join"]));
  fs.writeFileSync(path.join(dir, "calls.log"), "");
  const only = await runPipeline(dir, { ...quiet, only: "upper" });
  assert.deepEqual(calls(dir), ["upper"]);
  assert.deepEqual(Object.fromEntries(Object.entries(only.steps).map(([k, s]) => [k, s.state])), { fetch: "skipped", upper: "done", count: "off", join: "off" });
});

test("a failing step: retried, then the run stops, says where, and resume carries it on", async () => {
  const dir = folder(
    [
      { id: "flaky", kind: "sh", run: "steps/flaky.sh", out: ["f.txt"], retry: 1 },
      { id: "tts", kind: "sh", run: "steps/tts.sh", needs: ["flaky"], out: ["v.txt"] },
      { id: "render", kind: "sh", run: "steps/render.sh", needs: ["tts"], out: ["r.txt"] },
    ],
    {
      "steps/flaky.sh": sh('[ "$TRY" = 1 ] && { echo "first try fails" >&2; exit 1; }\necho ok > f.txt'),
      "steps/tts.sh": sh('[ -f "$PIPELINE_DIR/broken" ] && { echo "sentence 12 was cut" >&2; exit 2; }\necho voice > v.txt'),
      "steps/render.sh": sh('cat "$IN_TTS/v.txt" > r.txt'),
      broken: "",
    },
  );
  const out = lines();
  const failed = await runPipeline(dir, out);
  assert.equal(failed.state, "failed");
  assert.equal(failed.steps.flaky.state, "done");
  assert.equal(failed.steps.flaky.tries, 2);
  assert.equal(failed.steps.tts.state, "failed");
  assert.equal(failed.steps.tts.error, "exit 2");
  assert.equal(failed.steps.render.state, "pending");
  const last = out.out.at(-1);
  assert.match(last, /^FAIL Test · run \S+ · tts · exit 2 · log .*tts\/_log\.txt · after fixing: node .* resume /);
  assert.match(fs.readFileSync(path.join(dir, "runs", failed.run, "tts/_log.txt"), "utf8"), /sentence 12 was cut/);

  fs.rmSync(path.join(dir, "broken"));
  fs.writeFileSync(path.join(dir, "calls.log"), "");
  const resumed = await runPipeline(dir, { ...quiet, resume: true });
  assert.equal(resumed.run, failed.run);
  assert.equal(resumed.state, "done");
  assert.deepEqual(calls(dir), ["tts", "render"]);

  fs.writeFileSync(path.join(dir, "calls.log"), "");
  const again = await runPipeline(dir, { ...quiet, resume: true, from: "tts" });
  assert.equal(again.state, "done");
  assert.deepEqual(calls(dir), ["tts", "render"]);
});

test("a step over its time limit is stopped", async () => {
  const dir = folder([{ id: "slow", kind: "sh", run: "sleep 20; touch x.txt", out: ["x.txt"], timeout: 0.3 }]);
  const t0 = Date.now();
  const st = await runPipeline(dir, quiet);
  assert.ok(Date.now() - t0 < 8000);
  assert.equal(st.state, "failed");
  assert.match(st.steps.slow.error, /timed out/);
});

test("a step that is not written yet fails the run and says so", async () => {
  const dir = folder([{ id: "later", kind: "sh", run: "steps/later.sh", out: ["x.txt"] }]);
  const st = await runPipeline(dir, quiet);
  assert.equal(st.state, "failed");
  assert.match(st.steps.later.error, /not written yet: steps\/later\.sh/);
});

test("a question for a person: the run waits, the answer lets it go on, the same question later takes the answer", async () => {
  const dir = folder(
    [
      { id: "options", kind: "sh", run: "printf -- '- Cheaper AI\\n- Free models\\n# not a choice\\n' > o.md", out: ["o.md"] },
      { id: "pick", kind: "human", ask: "Which cover line?", needs: ["options"], choices: "options/o.md" },
      { id: "cover", kind: "sh", run: 'cat "$IN_PICK/answer.txt" > cover.txt', needs: ["pick"], out: ["cover.txt"] },
    ],
    {},
  );
  const out = lines();
  const waiting = await runPipeline(dir, out);
  assert.equal(waiting.state, "waiting");
  assert.equal(waiting.steps.pick.state, "waiting");
  assert.match(out.out.at(-1), /^WAIT Test · run \S+ · pick waits for a person: Which cover line\? · answer: node .* answer .* pick "…" --resume$/);
  const v = view(dir, "x");
  assert.deepEqual(v.steps.find((s) => s.id === "pick").choicesList, ["Cheaper AI", "Free models"]);

  assert.throws(() => answer(dir, "cover", "x"), /not a question/);
  const a = answer(dir, "pick", "Free models");
  assert.equal(a.run, waiting.run);
  assert.equal(readStatus(dir, waiting.run).steps.pick.state, "done");
  const done = await runPipeline(dir, { ...quiet, resume: true });
  assert.equal(done.state, "done");
  assert.equal(fs.readFileSync(path.join(dir, "runs", done.run, "cover/cover.txt"), "utf8"), "Free models\n");

  const next = await runPipeline(dir, quiet);
  assert.equal(next.state, "done");
  assert.equal(next.steps.pick.state, "skipped");
});

test("an agent step: its prompt with where the inputs are and what to write, on stdin of the agent's command", async () => {
  const dir = folder(
    [
      { id: "notes", kind: "sh", run: "echo facts > n.txt", out: ["n.txt"] },
      { id: "write", kind: "agent", prompt: "steps/write.md", needs: ["notes"], out: ["script.md"], model: "opus" },
    ],
    {
      "steps/write.md": "Write a short script from the notes.",
      "steps/agent.mjs": 'import fs from "node:fs";\nlet s = "";\nprocess.stdin.on("data", (d) => (s += d)).on("end", () => fs.writeFileSync("script.md", `model=${process.env.AGENT_MODEL}\\n${s}`));\n',
    },
    { agent: ["node", "steps/agent.mjs"] },
  );
  const st = await runPipeline(dir, quiet);
  assert.equal(st.state, "done");
  const got = fs.readFileSync(path.join(dir, "runs", st.run, "write/script.md"), "utf8");
  assert.match(got, /^model=opus\nWrite a short script from the notes\./);
  assert.match(got, /- notes: .*\/notes \(n\.txt\)/);
  assert.match(got, /Write these files in the folder .*\/write: script\.md/);
  assert.ok(fs.existsSync(path.join(dir, "runs", st.run, "write/_prompt.md")));
});

const todayHere = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

test("params: checked; given with --set or taken from the default; only for the steps that read them; a changed one runs those again", async () => {
  const bad = folder([{ id: "a", kind: "sh", run: "true" }], {}, { params: [{ name: "Bad" }, { name: "x", steps: ["nope"], colour: 1 }, { name: "x" }, { name: "y", default: 3 }] });
  const problems = checkPipeline(bad).problems.join("\n");
  for (const re of [/params\[0\]: name is lowercase/, /param "x": steps names "nope"/, /param "x": unknown field colour/, /a second param "x"/, /param "y": default is a text/]) assert.match(problems, re);
  assert.deepEqual(parseSets(["who=Ann", "note=a=b", "empty="]), { who: "Ann", note: "a=b", empty: "" });
  assert.throws(() => parseSets(["Who"]), /--set takes name=value/);

  const dir = folder(
    [
      { id: "greet", kind: "sh", run: "steps/greet.sh", out: ["g.txt"] },
      { id: "post", kind: "sh", run: "steps/post.sh", needs: ["greet"], out: ["p.txt"], outside: "posts it" },
    ],
    {
      "steps/greet.sh": sh('echo "hi $PARAM_WHO on $PARAM_DAY trial=${PARAM_TRIAL-unset}" > g.txt'),
      "steps/post.sh": sh('echo "posted trial=[$PARAM_TRIAL] who=$PARAM_WHO day=${PARAM_DAY-unset}" > p.txt'),
    },
    { params: [{ name: "who", note: "who it is for" }, { name: "day", default: "{today}", steps: ["greet"] }, { name: "trial", default: "", steps: ["post"] }] },
  );
  assert.deepEqual(readPipeline(dir).problems, []);
  assert.equal(readPipeline(dir).steps.find((s) => s.id === "post").outside, "posts it");
  await assert.rejects(runPipeline(dir, quiet), /needs --set who=…: who it is for/);
  await assert.rejects(runPipeline(dir, { ...quiet, set: { wo: "x" } }), /no param "wo": this pipeline has who, day, trial/);
  await assert.rejects(runPipeline(folder([{ id: "a", kind: "sh", run: "touch a", out: ["a"] }]), { ...quiet, set: { who: "x" } }), /no params/);

  const out = lines();
  const first = await runPipeline(dir, { ...out, set: { who: "Ann", trial: "1" } });
  const today = todayHere();
  assert.equal(first.state, "done");
  assert.deepEqual([first.params, first.set], [{ who: "Ann", day: today, trial: "1" }, ["who", "trial"]]);
  assert.equal(out.out[1], `params who=Ann · day=${today} (default) · trial=1`);
  const file = (run, f) => fs.readFileSync(path.join(dir, "runs", run, f), "utf8");
  assert.equal(file(first.run, "greet/g.txt"), `hi Ann on ${today} trial=unset\n`);
  assert.equal(file(first.run, "post/p.txt"), "posted trial=[1] who=Ann day=unset\n");

  // The trial made real: carrying the run on, only the step that reads trial runs again.
  fs.writeFileSync(path.join(dir, "calls.log"), "");
  const real = await runPipeline(dir, { ...out, resume: true, set: { trial: "" } });
  assert.equal(real.run, first.run);
  assert.deepEqual(calls(dir), ["post"]);
  assert.equal(file(first.run, "post/p.txt"), "posted trial=[] who=Ann day=unset\n");
  assert.deepEqual([real.params.trial, real.was], ["", { trial: "1" }]);
  assert.equal(out.out.findLast((l) => l.startsWith("params ")), `params who=Ann · day=${today} (default) · trial=(empty) (was 1)`);

  // A new run with the same values takes every step; another value runs the steps that read it, and those after.
  fs.writeFileSync(path.join(dir, "calls.log"), "");
  const same = await runPipeline(dir, { ...quiet, set: { who: "Ann" } });
  assert.deepEqual([calls(dir), same.steps.greet.state, same.steps.post.state], [[], "skipped", "skipped"]);
  await runPipeline(dir, { ...quiet, set: { who: "Bob" } });
  assert.deepEqual(calls(dir), ["greet", "post"]);
  // `outside` is for people, like a note: a change to it runs nothing again.
  const v = JSON.parse(fs.readFileSync(path.join(dir, "pipeline.json"), "utf8"));
  v.steps[1].outside = "posts it on the wall";
  fs.writeFileSync(path.join(dir, "pipeline.json"), JSON.stringify(v));
  fs.writeFileSync(path.join(dir, "calls.log"), "");
  await runPipeline(dir, { ...quiet, set: { who: "Bob" } });
  assert.deepEqual(calls(dir), []);

  // An agent step is told the params it reads.
  const ag = folder(
    [{ id: "write", kind: "agent", prompt: "steps/write.md", out: ["w.md"] }],
    { "steps/write.md": "Write it.", "steps/agent.mjs": 'import fs from "node:fs";\nlet s = "";\nprocess.stdin.on("data", (d) => (s += d)).on("end", () => fs.writeFileSync("w.md", `${process.env.PARAM_TOPIC}\\n${s}`));\n' },
    { agent: ["node", "steps/agent.mjs"], params: [{ name: "topic", default: "" }] },
  );
  const st = await runPipeline(ag, { ...quiet, set: { topic: "cats" } });
  assert.match(fs.readFileSync(path.join(ag, "runs", st.run, "write/w.md"), "utf8"), /^cats\nWrite it\.[\s\S]*\nParams of this run: topic = cats\n/);
});

test("runs: kept in another folder when pipeline.json says so", async () => {
  const away = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-pipeline-away-")));
  const dir = folder([{ id: "a", kind: "sh", run: "echo a > a.txt", out: ["a.txt"] }], {}, { runs: path.join(away, "r") });
  const st = await runPipeline(dir, quiet);
  assert.equal(st.state, "done");
  assert.equal(runsDir(dir), path.join(away, "r"));
  assert.ok(fs.existsSync(path.join(away, "r", st.run, "a/a.txt")));
  assert.ok(!fs.existsSync(path.join(dir, "runs")));
  assert.deepEqual(listRuns(dir), [st.run]);
  const home = process.env.HOME;
  try {
    process.env.HOME = away;
    fs.writeFileSync(path.join(dir, "pipeline.json"), JSON.stringify({ format: 1, title: "Test", runs: "~/elsewhere", steps: [] }));
    assert.equal(runsDir(dir), path.join(away, "elsewhere"));
  } finally {
    process.env.HOME = home;
  }
});

/** The files in a zip: {name: {text, mode}}, each checked against its CRC-32. */
function unzip(buf) {
  const out = {};
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let at = buf.readUInt32LE(end + 16);
  for (let i = 0; i < buf.readUInt16LE(end + 10); i++) {
    assert.equal(buf.readUInt32LE(at), 0x02014b50);
    const nameLen = buf.readUInt16LE(at + 28);
    const name = buf.subarray(at + 46, at + 46 + nameLen).toString("utf8");
    const off = buf.readUInt32LE(at + 42);
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    const raw = buf.subarray(start, start + buf.readUInt32LE(at + 20));
    const data = buf.readUInt16LE(at + 10) === 8 ? zlib.inflateRawSync(raw) : raw;
    assert.equal(data.length, buf.readUInt32LE(at + 24), name);
    if (zlib.crc32) assert.equal(zlib.crc32(data), buf.readUInt32LE(at + 16), name);
    out[name] = { text: data.toString("utf8"), mode: buf.readUInt32LE(at + 38) >>> 16 };
    at += 46 + nameLen + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return out;
}

test("skill: installed in the project or for every session, as a copy or a link; made again, renamed, taken away, given away as a zip", async () => {
  const proj = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-pipeline-proj-")));
  fs.mkdirSync(path.join(proj, ".claude"));
  fs.mkdirSync(path.join(proj, ".agents/skills"), { recursive: true });
  const dir = path.join(proj, "pipes/card");
  fs.mkdirSync(path.join(dir, "steps"), { recursive: true });
  const index = {
    format: 1,
    title: "Greeting card",
    note: "Writes a greeting, asks which, posts the card.",
    params: [{ name: "who", note: "who it is for" }],
    skill: { name: "greeting-card", description: "Makes a greeting card. Use when asked for one." },
    steps: [
      { id: "greet", title: "Greet", kind: "sh", run: "steps/greet.sh", out: ["options.md"] },
      { id: "pick", title: "Pick", kind: "human", ask: "Which line?", needs: ["greet"], choices: "greet/options.md" },
      { id: "post", title: "Post", kind: "sh", run: "steps/post.sh", needs: ["pick"], out: ["card.txt"], outside: "posts the card on the wall" },
    ],
  };
  const save = () => fs.writeFileSync(path.join(dir, "pipeline.json"), JSON.stringify(index, null, 2));
  save();
  fs.writeFileSync(path.join(dir, "steps/greet.sh"), 'printf -- "- Hello $PARAM_WHO\\n- Hi $PARAM_WHO\\n" > options.md\n');
  fs.writeFileSync(path.join(dir, "steps/post.sh"), 'cat "$IN_PICK/answer.txt" > card.txt\n');
  fs.writeFileSync(path.join(dir, ".env"), "SECRET=1\n");
  fs.mkdirSync(path.join(dir, "runs"));
  fs.writeFileSync(path.join(dir, "runs/old.txt"), "not copied");

  assert.deepEqual(checkPipeline(dir).todo.map((x) => [x.skill, x.state]), [["greeting-card", "missing"]]);
  const { text } = makeSkill(dir, { print: true });
  assert.ok(text.startsWith('---\nname: greeting-card\ndescription: "Makes a greeting card. Use when asked for one."\nargument-hint: "[who]"\n---\n'));
  for (const re of [/\| `who` \| \(none: ask for it\) \| who it is for\. \|/, /## Before you start[\s\S]*- `post` \(Post\): posts the card on the wall/, /`WAIT … · <step> waits for a person: <question> · answer: …` \| 3 \|/, /`node "<this skill's folder>\/scripts\/pipeline\.mjs"`/, /- `post\/card\.txt` \(Post\)/, /The pipeline, in its own words: Writes a greeting/]) assert.match(text, re);
  assert.ok(!text.includes(dir) && !text.includes(os.tmpdir()), "a copy's SKILL.md names no path of this machine");
  assert.ok(!fs.existsSync(path.join(proj, ".claude/skills")), "--print writes nothing");

  const made = makeSkill(dir);
  const sk = path.join(proj, ".claude/skills/greeting-card");
  assert.deepEqual(made, { skill: "greeting-card", at: "project", mode: "copy", file: path.join(sk, "SKILL.md"), links: [path.join(proj, ".agents/skills/greeting-card")], state: "written" });
  assert.equal(fs.readlinkSync(made.links[0]), "../../.claude/skills/greeting-card");
  for (const f of ["scripts/pipeline.mjs", "scripts/page-server.mjs", "scripts/page/page.js", "pipeline/steps/greet.sh", "pipeline/steps/post.sh"]) assert.ok(fs.existsSync(path.join(sk, f)), f);
  for (const f of ["pipeline/.env", "pipeline/runs"]) assert.ok(!fs.existsSync(path.join(sk, f)), f);
  const copied = JSON.parse(fs.readFileSync(path.join(sk, "pipeline/pipeline.json"), "utf8"));
  assert.deepEqual([copied.skill, copied.runs, copied.steps.length], [undefined, "~/.tome-pipeline/runs/greeting-card", 3]);
  assert.equal(makeSkill(dir).state, "unchanged");
  let st = skillState(dir);
  assert.deepEqual([st.state, st.count, st.places.map((x) => [x.at, x.state, x.mode])], ["ok", 1, [["project", "ok", "copy"], ["user", "missing", null]]]);
  assert.deepEqual(checkPipeline(dir).todo, []);

  // The copy runs by itself, its runs out of the skill's folder.
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-pipeline-otherhome-")));
  const env = { ...process.env, HOME: home, TOME_PIPELINE_HOME: path.join(home, ".notes") };
  const run = spawnSync(process.execPath, [path.join(sk, "scripts/pipeline.mjs"), "run", path.join(sk, "pipeline"), "--set", "who=Ann"], { env, encoding: "utf8" });
  assert.equal(run.status, 3, run.stderr);
  assert.match(run.stdout, /\nWAIT Greeting card · run \S+ · pick waits for a person: Which line\?/);
  const go = spawnSync(process.execPath, [path.join(sk, "scripts/pipeline.mjs"), "answer", path.join(sk, "pipeline"), "pick", "Hi Ann", "--resume"], { env, encoding: "utf8" });
  assert.equal(go.status, 0, go.stderr);
  const [runName] = fs.readdirSync(path.join(home, ".tome-pipeline/runs/greeting-card")).filter((n) => !n.startsWith("."));
  assert.equal(fs.readFileSync(path.join(home, ".tome-pipeline/runs/greeting-card", runName, "post/card.txt"), "utf8"), "Hi Ann\n");
  assert.ok(!fs.existsSync(path.join(sk, "pipeline/runs")));

  // The copy uses the page that runs, of another build, and never takes it over.
  const cli = (script, ...args) => spawnSync(process.execPath, [script, ...args, "--port", "0"], { env, encoding: "utf8" });
  const main = JSON.parse(cli(path.join(scripts, "pipeline.mjs"), "open").stdout);
  try {
    const byCopy = cli(path.join(sk, "scripts/pipeline.mjs"), "open", path.join(sk, "pipeline"));
    assert.equal(byCopy.status, 0, byCopy.stderr);
    assert.deepEqual([JSON.parse(byCopy.stdout).pid, JSON.parse(byCopy.stdout).reused], [main.pid, true]);
  } finally {
    cli(path.join(scripts, "pipeline.mjs"), "stop");
  }

  // A change to a step: the skill is to be made again, and making it takes the change.
  fs.appendFileSync(path.join(dir, "steps/greet.sh"), "# more\n");
  assert.equal(skillState(dir).state, "stale");
  assert.deepEqual(checkPipeline(dir).todo.map((x) => [x.at, x.state]), [["project", "stale"]]);
  assert.equal(makeSkill(dir).state, "written");
  assert.match(fs.readFileSync(path.join(sk, "pipeline/steps/greet.sh"), "utf8"), /# more/);

  // A path of this machine stops a copy: the copy installed can not be made again; as a link it can, and stays one.
  fs.appendFileSync(path.join(dir, "steps/post.sh"), '. "$HOME/lib.sh"\n');
  st = skillState(dir);
  assert.deepEqual([st.state, st.places[0].state, st.copy.ok], ["stale", "blocked", false]);
  assert.match(st.copy.stops.join("\n"), /steps\/post\.sh uses \$HOME: a path of this machine/);
  const blocked = checkPipeline(dir).todo;
  assert.deepEqual(blocked.map((x) => [x.at, x.state]), [["project", "blocked"]]);
  assert.match(blocked[0].fix, / skill "[^"]+" --link$/);
  assert.throws(() => makeSkill(dir), /steps\/post\.sh uses \$HOME: a path of this machine/);
  const linked = makeSkill(dir, { mode: "link" });
  assert.deepEqual([linked.mode, linked.state], ["link", "written"]);
  assert.match(linked.copy, /can not be copied \(1 path of this machine\)/);
  assert.ok(!fs.existsSync(path.join(sk, "pipeline")) && !fs.existsSync(path.join(sk, "scripts")), "the copy went");
  const ltext = fs.readFileSync(linked.file, "utf8");
  assert.ok(ltext.includes(`Pipeline: \`${dir}\``) && ltext.includes("this file only points at it"));
  assert.equal(skillState(dir).state, "ok");
  assert.deepEqual([makeSkill(dir).mode, makeSkill(dir).state], ["link", "unchanged"]);
  // The page reads what SKILL.md says from the server, only for an opened pipeline.
  const opened = new Pipelines().add(dir);
  assert.equal(json(await handle({}, req("GET", `/api/skill?id=${opened.id}&mode=link`))).text, ltext);
  assert.equal((await handle({}, req("GET", "/api/skill?id=0123456789abcdef"))).status, 404);
  assert.equal(json(await handle({}, req("GET", `/api/pipeline?id=${opened.id}`))).skill.state, "ok");

  // For every session: ~/.claude/skills, with a link in each agents' folder that is there; installed from the page.
  const user = process.env.HOME;
  const usk = path.join(user, ".claude/skills/greeting-card");
  fs.mkdirSync(path.join(user, ".codex/skills"), { recursive: true });
  const refused = await handle({}, req("POST", `/api/skill?id=${opened.id}`, { at: "user" }));
  assert.deepEqual([refused.status, json(refused).detail.split("\n")[0]], [400, "this pipeline can not be copied into a skill:"]);
  assert.equal((await handle({}, req("POST", `/api/skill?id=${opened.id}`, { at: "user" }, { "x-tome-pipeline": null }))).status, 403);
  const u = json(await handle({}, req("POST", `/api/skill?id=${opened.id}`, { at: "user", mode: "link" })));
  assert.deepEqual([u.at, u.mode, u.file, u.links], ["user", "link", path.join(usk, "SKILL.md"), [path.join(user, ".codex/skills/greeting-card")]]);
  assert.match(fs.readFileSync(u.file, "utf8"), / skill "[^"]+" --user -->/);
  st = skillState(dir);
  assert.deepEqual([st.state, st.count, st.places.map((x) => [x.at, x.state, x.mode])], ["ok", 2, [["project", "ok", "link"], ["user", "ok", "link"]]]);
  assert.deepEqual(st.places[1].agents, [{ dir: path.join(user, ".codex/skills"), linked: true }]);
  // An agents' folder not chosen loses its link; remove takes one place away with its links, the other stays.
  assert.deepEqual(json(await handle({}, req("POST", `/api/skill?id=${opened.id}`, { at: "user", agents: [] }))).links, []);
  assert.ok(!fs.existsSync(path.join(user, ".codex/skills/greeting-card")));
  makeSkill(dir, { at: "user" });
  assert.deepEqual(makeSkill(dir, { at: "user", remove: true }).removed, [path.join(user, ".codex/skills/greeting-card"), usk]);
  assert.deepEqual(skillState(dir).places.map((x) => x.state), ["ok", "missing"]);
  assert.deepEqual(makeSkill(dir, { at: "user", remove: true }).removed, []);

  // Another name: the one under the old name shows, and making it again takes that one away (as it was: a link).
  index.skill.name = "card";
  save();
  st = skillState(dir);
  assert.deepEqual([st.state, st.places[0].state, st.places[0].old], ["stale", "renamed", [sk]]);
  assert.deepEqual(checkPipeline(dir).todo.map((x) => [x.at, x.state]), [["project", "renamed"]]);
  const renamed = makeSkill(dir);
  assert.deepEqual([renamed.mode, renamed.removed], ["link", [path.join(proj, ".agents/skills/greeting-card"), sk]]);
  assert.ok(fs.existsSync(path.join(proj, ".claude/skills/card/SKILL.md")) && !fs.existsSync(sk));
  assert.equal(skillState(dir).state, "ok");

  // Given away: only a copy, as a zip of one folder; a param whose default is a path of this machine is told.
  assert.throws(() => skillZip(dir), /only a copy is given away/);
  assert.equal((await handle({}, req("GET", `/api/skill.zip?id=${opened.id}`))).status, 400);
  fs.writeFileSync(path.join(dir, "steps/post.sh"), 'cat "$IN_PICK/answer.txt" > card.txt\n');
  fs.chmodSync(path.join(dir, "steps/post.sh"), 0o755);
  index.params[0].default = "/srv/people";
  save();
  const z = await handle({}, req("GET", `/api/skill.zip?id=${opened.id}`));
  assert.deepEqual([z.status, z.type, z.headers["Content-Disposition"]], [200, "application/zip", 'attachment; filename="card.zip"']);
  const files = unzip(z.body);
  assert.deepEqual(Object.keys(files).filter((n) => !n.startsWith("card/scripts/page/")).sort(), ["card/SKILL.md", "card/pipeline/pipeline.json", "card/pipeline/steps/greet.sh", "card/pipeline/steps/post.sh", "card/scripts/embed.js", "card/scripts/host.js", "card/scripts/page-server.mjs", "card/scripts/pipeline.mjs", "card/scripts/shell.css", "card/scripts/shell.js"]);
  assert.equal(files["card/pipeline/steps/post.sh"].mode & 0o777, 0o755);
  assert.match(files["card/SKILL.md"].text, /^---\nname: card\n[\s\S]*`<this skill's folder>\/pipeline`/);
  assert.equal(JSON.parse(files["card/pipeline/pipeline.json"].text).runs, "~/.tome-pipeline/runs/card");
  assert.equal(files["card/scripts/pipeline.mjs"].text, fs.readFileSync(path.join(scripts, "pipeline.mjs"), "utf8"));
  assert.match(skillZip(dir).warn.join("\n"), /^param "who" defaults to \/srv\/people, a path of this machine/);

  // A SKILL.md not made from this pipeline stays as it is; skill.to puts it elsewhere.
  fs.mkdirSync(path.join(proj, ".claude/skills/mine"));
  fs.writeFileSync(path.join(proj, ".claude/skills/mine/SKILL.md"), "mine");
  index.skill.name = "mine";
  save();
  assert.equal(skillState(dir).state, "foreign");
  assert.throws(() => makeSkill(dir), /was not made from this pipeline/);
  assert.equal(fs.readFileSync(path.join(proj, ".claude/skills/mine/SKILL.md"), "utf8"), "mine");
  index.skill.to = "../../skill-here";
  save();
  assert.equal(makeSkill(dir).file, path.join(proj, "skill-here/SKILL.md"));

  // A pipeline with no .claude/ above it and no skill.to has nowhere to put one.
  const lone = folder([{ id: "a", kind: "sh", run: "touch a", out: ["a"] }], {}, { skill: { name: "lone", description: "x" } });
  assert.equal(skillState(lone).state, "nowhere");
  assert.throws(() => makeSkill(lone), /no \.claude\/ folder above/);
  assert.match(checkPipeline(folder([{ id: "a", kind: "sh", run: "true" }], {}, { skill: { name: "Bad Name", results: ["a/x"] } })).problems.join("\n"), /skill: name is lowercase[\s\S]*description says[\s\S]*results "a\/x"/);
});

test("a step says when its files change: its script or prompt, and what it reads", () => {
  const dir = folder(
    [
      { id: "a", kind: "sh", run: "steps/a.sh", in: ["conf.json"], out: ["a.txt"] },
      { id: "b", kind: "agent", prompt: "steps/b.md", needs: ["a"], out: ["b.md"] },
      { id: "c", kind: "human", needs: ["b"] },
    ],
    { "steps/a.sh": "true", "conf.json": "{}" },
  );
  const now = () => Object.fromEntries(view(dir, "x").steps.map((s) => [s.id, s.source]));
  const first = now();
  assert.equal(first.c, null, "a question has no file");
  assert.deepEqual(now(), first, "nothing changed");
  fs.writeFileSync(path.join(dir, "steps/a.sh"), "true # again");
  const second = now();
  assert.notEqual(second.a, first.a);
  assert.equal(second.b, first.b);
  fs.writeFileSync(path.join(dir, "conf.json"), '{"x":1}');
  assert.notEqual(now().a, second.a);
  fs.writeFileSync(path.join(dir, "steps/b.md"), "write it");
  assert.notEqual(now().b, first.b, "written now");
});

test("one run at a time; a run whose process is gone shows as interrupted", async () => {
  const dir = folder([{ id: "a", kind: "sh", run: "echo > a.txt", out: ["a.txt"] }]);
  fs.mkdirSync(path.join(dir, "runs"));
  fs.writeFileSync(path.join(dir, "runs/.lock"), JSON.stringify({ pid: process.pid, run: "x" }));
  assert.equal(holder(dir).pid, process.pid);
  await assert.rejects(runPipeline(dir, quiet), /already running/);
  fs.rmSync(path.join(dir, "runs/.lock"));

  const st = await runPipeline(dir, quiet);
  const file = path.join(dir, "runs", st.run, "status.json");
  fs.writeFileSync(file, JSON.stringify({ ...st, state: "running", steps: { a: { state: "running", startedAt: new Date().toISOString() } } }));
  const v = view(dir, "x");
  assert.equal(v.run.state, "interrupted");
  assert.equal(v.run.steps.a.state, "interrupted");
  assert.match(lastLine(dir, readPipeline(dir), { ...st, state: "failed", steps: { a: { state: "failed", error: "exit 1", tries: 1 } } }), /^FAIL Test · run \S+ · a · exit 1 · log /);
});

function req(method, target, body, headers = {}) {
  const url = new URL(target, "http://x");
  const h = { host: "127.0.0.1:4780", ...headers };
  if (method !== "GET" && !("x-tome-pipeline" in headers)) h["x-tome-pipeline"] = "1";
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  return { method, path: decodeURIComponent(url.pathname), query: url.searchParams, headers: h, body: Buffer.from(body === undefined ? "" : JSON.stringify(body)) };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));

test("the server: only this machine, only opened pipelines, only the files of their runs", async () => {
  const parent = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-pipeline-new-")));
  const made = makePipeline("News: daily", parent);
  assert.equal(path.basename(made), "News- daily");
  assert.equal(fs.readFileSync(path.join(made, ".gitignore"), "utf8"), "runs/\n");
  assert.equal(path.basename(makePipeline("News: daily", parent)), "News- daily 2");

  const dir = folder([
    { id: "pic", kind: "sh", run: "printf 'a,b\\n1,2\\n' > t.csv; echo log-line", out: ["t.csv"] },
    { id: "ask", kind: "human", needs: ["pic"] },
  ]);
  const st = await runPipeline(dir, quiet);
  const d = new Pipelines().add(dir);
  const ctx = {};

  assert.equal((await handle(ctx, req("GET", "/api/pipelines", undefined, { host: "evil.test" }))).status, 403);
  assert.equal((await handle(ctx, req("GET", "/api/pipelines", undefined, { origin: "http://evil.test" }))).status, 403);
  const list = json(await handle(ctx, req("GET", "/api/pipelines")));
  assert.equal(list.pipelines[0].id, d.id);
  assert.deepEqual(list.pipelines[0].last, { run: st.run, state: "waiting" });
  assert.equal((await handle(ctx, req("GET", "/api/pipeline?id=0123456789abcdef"))).status, 404);

  const v = json(await handle(ctx, req("GET", `/api/pipeline?id=${d.id}`)));
  assert.equal(v.run.run, st.run);
  assert.deepEqual(v.steps.map((s) => [s.id, s.at]), [["pic", [0, 0]], ["ask", [1, 0]]]);
  assert.equal(v.skill, null);
  assert.deepEqual(json(await handle(ctx, req("GET", `/api/skill?id=${d.id}`))), { text: null });
  const step = json(await handle(ctx, req("GET", `/api/step?id=${d.id}&run=${st.run}&step=pic`)));
  assert.match(step.log.text, /log-line/);
  assert.deepEqual(step.files.map((f) => f.file), ["t.csv"]);

  const file = await handle(ctx, req("GET", `/o/${d.id}/${st.run}/pic/t.csv`));
  assert.equal(file.status, 200);
  assert.match(file.type, /^text\/plain/);
  assert.match(file.headers["Content-Security-Policy"], /sandbox/);
  // The page as it was when it started, when its file is gone (a skill's copy taken away while it serves).
  assert.equal(String((await handle({ page: new Map([["gone.js", Buffer.from("kept")]]) }, req("GET", "/gone.js"))).body), "kept");
  assert.match(String((await handle(ctx, req("GET", "/"))).body), /<html/);
  const part = await handle(ctx, req("GET", `/o/${d.id}/${st.run}/pic/t.csv`, undefined, { range: "bytes=0-2" }));
  assert.equal(part.status, 206);
  assert.equal(part.headers["Content-Range"], "bytes 0-2/8");
  for (const bad of [`/o/${d.id}/${st.run}/pic/..%2F..%2F..%2Fpipeline.json`, `/o/${d.id}/..%2F..%2Fx/pic/t.csv`, `/o/${d.id}/${st.run}/pic/.hidden`, `/o/0123456789abcdef/${st.run}/pic/t.csv`]) {
    assert.notEqual((await handle(ctx, req("GET", bad))).status, 200, bad);
  }

  // An answer needs the page's header; it is written into the run that waits.
  assert.equal((await handle(ctx, req("POST", `/api/answer?id=${d.id}`, { step: "ask", text: "yes" }, { "x-tome-pipeline": null }))).status, 403);
  assert.equal((await handle(ctx, req("POST", `/api/answer?id=${d.id}`, { step: "ask", text: " " }))).status, 400);
  assert.equal((await handle(ctx, req("GET", "/"))).status, 200);
  assert.equal((await handle(ctx, req("GET", `/p/${d.id}`))).status, 200);
  assert.equal((await handle(ctx, req("GET", "/page.js"))).status, 200);
  assert.equal((await handle(ctx, req("GET", "/pipeline.mjs"))).status, 404);
});

test("comments: on a step or the whole pipeline, saved, sent, taken by a waiting agent with the file to change, answered", async () => {
  const dir = folder([
    { id: "fetch", kind: "sh", run: "steps/fetch.sh", out: ["a.txt"] },
    { id: "chart", kind: "sh", title: "Chart", run: "steps/chart.sh", needs: ["fetch"] },
  ], { "steps/fetch.sh": sh("echo a > a.txt"), "steps/chart.sh": sh("echo no such column >&2; exit 1") });
  const st = await runPipeline(dir, quiet);
  assert.equal(st.state, "failed");
  const d = new Pipelines().add(dir);
  const ctx = {};
  const post = (body) => handle(ctx, req("POST", `/api/comments?id=${d.id}`, body));
  const note = json(await post({ op: "new", anchor: { step: "fetch" }, text: "  keep a copy?  " })).thread;
  assert.equal(note.n, 1);
  assert.deepEqual(note.anchor, { step: "fetch", title: "fetch", run: null });
  assert.equal(note.messages[0].text, "keep a copy?");
  assert.equal(note.sent, null);
  const fix = json(await post({ op: "new", anchor: { step: "chart", run: st.run }, text: "the column is called area now", send: true })).thread;
  assert.ok(fix.sent);

  const taken = json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`)));
  // Only the one sent goes, the pending one stays; the agent gets the file to change, the run's log, and how to run it again.
  assert.deepEqual([taken.thread.n, ...taken.also.map((x) => x.n)], [2]);
  const chart = taken.thread;
  assert.deepEqual([chart.step, chart.title, chart.kind, chart.file, chart.run, chart.stepState, chart.state], ["chart", "Chart", "sh", path.join(dir, "steps/chart.sh"), st.run, "failed", "taken"]);
  assert.equal(chart.log, path.join(dir, "runs", st.run, "chart", "_log.txt"));
  assert.match(chart.rerun, /resume ".*" --from chart$/);
  assert.equal(json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`))).thread, null);

  assert.equal(json(await post({ op: "say", id: note.id, text: "and the date?", send: true })).thread.taken, null);
  assert.equal(json(await handle(ctx, req("POST", "/api/comments/take?ms=0"))).thread.id, note.id);
  assert.equal(json(await post({ op: "resolve", id: note.id })).thread.resolved, true);
  const r = json(await handle(ctx, req("GET", `/api/comments?id=${d.id}`)));
  assert.equal(r.threads.length, 2);
  assert.equal(r.listening, true); // an agent asked a moment ago
  assert.equal(json(await handle(ctx, req("GET", "/api/pipelines"))).pipelines.find((x) => x.id === d.id).open, 1);
  for (const bad of [{ op: "new", text: "" }, { op: "new", anchor: { step: "nothing" }, text: "x" }, { op: "new", anchor: { step: "chart", run: "2000-01-01_000000" }, text: "x" }, { op: "new", anchor: "chart", text: "x" }, { op: "nothing", id: note.id }]) assert.equal((await post(bad)).status, 400, JSON.stringify(bad));
  assert.equal((await handle(ctx, req("POST", `/api/comments?id=${d.id}`, { op: "new", text: "x" }, { "x-tome-pipeline": null }))).status, 403);
  assert.deepEqual(cleanAnchor(dir, { step: "chart" }), { step: "chart", title: "Chart", run: null });
});

test("review: pending ones change, go together, queue in order, and come back", async () => {
  const one = (name) => folder([{ id: "fetch", kind: "sh", run: "steps/fetch.sh" }], { "steps/fetch.sh": sh("echo a") }, { title: name });
  const a = new Pipelines().add(one("A"));
  const c = new Pipelines().add(one("C"));
  const ctx = {};
  const post = (d, body) => handle(ctx, req("POST", `/api/comments?id=${d.id}`, body));
  const threads = async (d) => json(await handle(ctx, req("GET", `/api/comments?id=${d.id}`))).threads;
  const take = async (ms) => json(await handle(ctx, req("POST", `/api/comments/take?ms=${ms}`)));
  const said = (x) => x.messages.at(-1).text;
  const mk = async (d, text, send = false, anchor = null) => json(await post(d, { op: "new", anchor, text, send })).thread;

  // Kept pending: changed, deleted; only a pending one can be.
  const p1 = await mk(c, "first", false, { step: "fetch" });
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

  // An agent comes back: everything queued, of every pipeline, in the order sent; each says what it is.
  const got = await take(1000);
  const list = [got.thread, ...got.also];
  assert.deepEqual(list.map(said), ["alone, first in line", "first, changed", "third"]);
  assert.deepEqual(list.map((x) => x.batch), [null, all.batch, null]);
  assert.deepEqual(list.map((x) => x.state), ["taken", "taken", "taken"]);
  assert.deepEqual(Object.keys(got.thread), ["id", "n", "pipeline", "step", "title", "messages", "state", "sent", "batch", "resolved"]);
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

test("every word of the page has a Chinese and a Japanese version", async () => {
  const text = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  const used = new Set([...text.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]));
  for (const word of ["done", "failed", "waiting", "interrupted", "stopped", "running"]) used.add(word);
  const globalThisNavigator = globalThis.navigator;
  if (!globalThisNavigator) Object.defineProperty(globalThis, "navigator", { value: { language: "en" }, configurable: true });
  const { tables } = await import("data:text/javascript," + encodeURIComponent(text.split("// ---- embedded in an app ----")[0]));
  for (const lang of ["zh", "ja"]) for (const w of used) assert.ok(tables[lang][w], `${lang}: ${w}`);
});

/** A request to the page's server on this machine, as the app makes it. */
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

test("an app embeds the page and finds a pipeline's page by its folder (/__tome/use, /__tome/works)", async () => {
  assert.equal(shell.embed, true);
  const dir = folder([{ id: "a", kind: "sh", run: "echo > a.txt", out: ["a.txt"] }]);
  const d = new Pipelines().add(dir);
  const works = await shell.worksOf({});
  assert.deepEqual(works.find((w) => w.root === dir), { id: d.id, root: dir, url: `/p/${d.id}`, title: "Test" });
  assert.ok(works.every((w) => path.isAbsolute(w.root) && /^\/p\/[0-9a-f]{16}$/.test(w.url)));
  // The page's server of this test's home (never this machine's own), asked as the app asks it.
  assert.equal(shell.home, process.env.TOME_PIPELINE_HOME);
  try {
    const { port } = await shell.ensure(0);
    const use = JSON.parse((await ask(port, "/__tome/use")).text);
    assert.equal(use.embed, true);
    assert.equal(use.shell, 1, "and an app may draw its shell around it");
    const listed = await ask(port, "/__tome/works");
    assert.equal(listed.status, 200);
    assert.deepEqual(JSON.parse(listed.text).works.find((w) => w.root === dir), { id: d.id, root: dir, url: `/p/${d.id}`, title: "Test" });
    assert.equal((await ask(port, `/p/${d.id}?embed=team`)).status, 200);
  } finally {
    await shell.stop();
  }
});

/** Loads page.js on a stand-in for a browser: what it does to the document and tells the host. */
async function loadPage({ search = "", host = null } = {}) {
  const text = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  const seen = { classes: [], styles: {}, listeners: [], posted: [], root: { innerHTML: "" } };
  const saved = Object.fromEntries(["window", "location", "document", "requestAnimationFrame", "fetch", "setTimeout"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const later = globalThis.setTimeout;
  const put = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  // The page's timers do not keep the test running.
  put("setTimeout", (f, ms) => later(f, ms).unref());
  put("window", host ? { tomeHost: { ...host, post: (m) => seen.posted.push(m) } } : {});
  put("location", { search, pathname: "/" });
  put("document", { title: "", hidden: false, documentElement: { classList: { add: (c) => seen.classes.push(c) }, style: { setProperty: (k, v) => (seen.styles[k] = v) } }, getElementById: () => seen.root, addEventListener: (type) => seen.listeners.push(type) });
  put("requestAnimationFrame", (f) => later(f, 0).unref());
  put("fetch", async () => ({ ok: true, json: async () => ({ pipelines: [] }) }));
  try {
    await import("data:text/javascript," + encodeURIComponent(`${text}\n// ${search} ${Math.random()}`));
    for (let i = 0; i < 50 && !seen.root.innerHTML; i++) await new Promise((go) => later(go, 10));
    await new Promise((go) => later(go, 200));
    seen.tomeEmbed = globalThis.window.tomeEmbed;
    return seen;
  } finally {
    for (const [k, was] of Object.entries(saved)) {
      if (was) Object.defineProperty(globalThis, k, was);
      else delete globalThis[k];
    }
  }
}

test("embedded only with ?embed=team or the app's host object: otherwise the page is as it was", async () => {
  const plain = await loadPage();
  assert.match(plain.root.innerHTML, /class="list"/);
  assert.deepEqual([plain.classes, plain.styles, plain.listeners, plain.posted, plain.tomeEmbed], [[], {}, [], [], undefined]);

  const inApp = await loadPage({ host: { embed: "team", lang: "zh", theme: { scheme: "dark", vars: { "--bg": "#101010", color: "red" } } } });
  assert.deepEqual(inApp.classes, ["embed"]);
  assert.deepEqual(inApp.styles, { "--bg": "#101010", "color-scheme": "dark" });
  assert.match(inApp.root.innerHTML, /流水线/, "the app's language");
  assert.deepEqual(inApp.posted, [{ type: "ready" }]);
  assert.equal(typeof inApp.tomeEmbed.setTheme, "function");
  assert.equal(typeof inApp.tomeEmbed.closeBubble, "function");
  assert.ok(inApp.listeners.includes("keydown"), "Esc for the app");

  // In a browser with ?embed=team: it looks embedded, with nobody to tell.
  const browser = await loadPage({ search: "?embed=team" });
  assert.deepEqual([browser.classes, browser.posted], [["embed"], []]);

  // Every rule the page has for it is under .embed, after the rules it had.
  const css = fs.readFileSync(path.join(scripts, "page/page.css"), "utf8");
  const [before, embedded] = css.split("/* -- embedded in an app");
  const [after, shelled] = embedded.split("/* -- in an app's shell");
  assert.ok(after, "the embed rules are in their own part");
  assert.doesNotMatch(before, /embed/);
  const rules = ("/*" + after).replace(/\/\*[\s\S]*?\*\//g, "").match(/[^{}]+(?=\{)/g).map((x) => x.trim());
  assert.ok(rules.length > 10);
  for (const rule of rules) for (const one of rule.split(",")) assert.match(one.trim(), /^(html)?\.embed\b/, rule);
  assert.ok(shelled, "the shell's rules are in their own part, all under .shelled");
  for (const rule of ("/*" + shelled).replace(/\/\*[\s\S]*?\*\//g, "").match(/[^{}]+(?=\{)/g)) for (const one of rule.replace(/\([^()]*(\([^()]*\)[^()]*)*\)/g, "()").split(",")) assert.match(one.trim(), /^\.shelled\b/, rule);
  assert.doesNotMatch(before + after, /shelled/);
  // What the page says to the host and what the host may call: only when embedded.
  const js = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  assert.match(js, /function tell\(type, more = \{\}\) \{\n  if \(!EMBED \|\| typeof host\?\.post !== "function"\) return;/);
  assert.equal(js.match(/host\.post\(/g).length, 1);
  for (const m of js.matchAll(/window\.tomeEmbed = /g)) assert.match(js.slice(js.lastIndexOf("if (EMBED", m.index), m.index), /^if \(EMBED\) \{\n[^}]*$/, "tomeEmbed only when embedded");
});
