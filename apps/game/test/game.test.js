// The tome-game skill: the text formats of a game's folder, what `check` says, a run that is
// the same every time, the library of engine modules and templates, and the servers' rules
// (only opened games, a game's code on a port that has no calls, comments with their moment).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Its notes and its library go to folders of the test's own.
const tmp = (name) => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `tome-game-${name}-`)));
process.env.TOME_GAME_HOME = tmp("home");
process.env.TOME_GAME_LIBRARY = path.join(tmp("lib"), "library");
const scripts = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../skills/tome-game/scripts");
const { cleanAnchor, cleanReplay, cleanShot, Comments, Games, handle, handlePlay, paintArt, shell, writeTuning } = await import(path.join(scripts, "game.mjs"));
const { paintSprite, parseLevel, parsePalette, parseSprite, swapped, tileAt, tilePlace } = await import(path.join(scripts, "lib/formats.mjs"));
const { boardsOf, decodeInput, loadGame, normalizeGame, openScene, ROWS, rowsOf, Run, sameState } = await import(path.join(scripts, "lib/run.mjs"));
const { holds, measure, spread, tally } = await import(path.join(scripts, "lib/tally.mjs"));
const font = await import(path.join(scripts, "lib/font.mjs"));
const here = path.dirname(fileURLToPath(import.meta.url));
const { checkGame } = await import(path.join(scripts, "lib/check.mjs"));
const { encodePng, pngSize } = await import(path.join(scripts, "lib/png.mjs"));
const sim = await import(path.join(scripts, "lib/sim.mjs"));
const library = await import(path.join(scripts, "lib/library.mjs"));

/** A game made from the factory's platformer, in a folder of its own. */
function game(title = "Test") {
  const lib = library.ensureLibrary();
  const dest = path.join(tmp("game"), "g");
  library.newGame(lib.root, "platformer", dest, { title });
  return fs.realpathSync(dest);
}
/** A game made from the factory's deckbuilder: cards clicked, fights counted. */
function cardGame(title = "Cards") {
  const lib = library.ensureLibrary();
  const dest = path.join(tmp("cards"), "g");
  library.newGame(lib.root, "deckbuilder", dest, { title });
  return fs.realpathSync(dest);
}
/** A game made from the factory's artillery: turns, throws, ground that is blown away. */
function crabGame(title = "Crabs") {
  const lib = library.ensureLibrary();
  const dest = path.join(tmp("crabs"), "g");
  library.newGame(lib.root, "artillery", dest, { title });
  return fs.realpathSync(dest);
}
function req(method, target, body, headers = {}, port = 4830) {
  const url = new URL(target, "http://x");
  const h = { host: `127.0.0.1:${port}`, ...headers };
  if (method !== "GET" && !("x-tome-game" in headers)) h["x-tome-game"] = "1";
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  return { method, path: decodeURIComponent(url.pathname), query: url.searchParams, headers: h, body: Buffer.from(body === undefined ? "" : JSON.stringify(body)) };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));
const edit = (file, fn) => fs.writeFileSync(file, fn(fs.readFileSync(file, "utf8")));

test("a palette, a sprite sheet and a level are text, and what is wrong is said with its line", () => {
  const pal = parsePalette(". transparent\nk #101010 ink\nw #FFFFFF white\nq nothing\nk #000000 again\n");
  assert.deepEqual(pal.order, [".", "k", "w"]);
  assert.deepEqual(pal.colors.w.rgba, [255, 255, 255, 255]);
  assert.deepEqual(pal.colors["."].rgba, [0, 0, 0, 0]);
  assert.deepEqual(pal.problems.map((p) => p.line), [4, 5]);

  const sheet = parseSprite("size 3 2\nframe a\n.k.\nwww\nframe b from a\n@1\nkkk\nanim go 8 a b\nswap dark w>k\n", pal);
  assert.deepEqual(sheet.problems, []);
  assert.deepEqual(sheet.order, ["a", "b"]);
  assert.deepEqual(sheet.frames.b.rows, [".k.", "kkk"]);
  // Row 0 of b was not written again: it is still the line of a's.
  assert.deepEqual(sheet.frames.b.lines, [3, 7]);
  assert.deepEqual([...sheet.frames.a.rgba.slice(4, 8)], [16, 16, 16, 255]);
  assert.deepEqual([...swapped(sheet, pal, "dark").a.slice(12, 16)], [16, 16, 16, 255]);
  const bad = parseSprite("size 3 2\nframe a\n.k\nwzw\nanim go 8 a nope\n", pal);
  assert.deepEqual(bad.problems.map((p) => p.line).sort(), [3, 4, 5]);

  const lv = parseLevel("title One\nlegend\n  # moss solid ground\n  P hero start here\nmap\n....\n.P.#\n####\n");
  assert.deepEqual(lv.problems, []);
  assert.equal(lv.title, "One");
  assert.deepEqual([lv.w, lv.h], [4, 3]);
  assert.equal(tileAt(lv, 1, 1), "P");
  assert.equal(tileAt(lv, 9, 9), ".");
  assert.equal(tilePlace(lv, "levels/one.txt", 1, 1), "levels/one.txt:7:2");
  assert.deepEqual(parseLevel("legend\n  # moss solid\nmap\n#?\n#\n").problems.map((p) => p.line), [4, 5]);
});

test("game.json as the page reads it: its boards in rows, and what is wrong with it", () => {
  const { game: g, problems } = normalizeGame({ title: "G", size: [320, 180], rules: "src/rules.js", draw: "src/draw.js", scenes: [{ name: "a", level: "levels/a.txt" }], palette: "art/palette.txt", art: ["art/hero.sprite"], data: ["data/x.json"], docs: ["GAME.md"] });
  assert.deepEqual(problems, []);
  const { boards, notes } = boardsOf(g);
  assert.deepEqual(boards.map((b) => b.id), ["play:a", "level:a", "palette", "art:art/hero.sprite", "tuning", "table:data/x.json", "doc:GAME.md"]);
  assert.deepEqual(notes.map((n) => n.text), ROWS.slice(0, 4));
  // A kept result of counted runs is a board of its own, in a row of its own.
  const counted = boardsOf(g, { runs: ["runs/a-bot.json"] });
  assert.equal(counted.boards.at(-1).id, "sim:runs/a-bot.json");
  assert.deepEqual(counted.notes.map((n) => n.text), ROWS);
  // A row under the one before it, a board beside the one before it.
  assert.ok(boards[1].y > boards[0].y + boards[0].h && boards[3].x > boards[2].x + boards[2].w);
  assert.ok(normalizeGame({ size: [4, 4], rules: "../x.js", scenes: [{ name: "a b" }] }).problems.length >= 3);
});

test("a game made from the factory template passes check, and check says what is broken", async () => {
  const root = game();
  assert.deepEqual(await checkGame(root), []);
  // A number in the tuning file that no slider is for.
  edit(path.join(root, "data/tuning.json"), (s) => s.replace('"gravity"', '"gravty"'));
  assert.match((await checkGame(root)).map((p) => `${p.file}: ${p.problem}`).join("\n"), /data\/tuning\.json.*gravty/);
  // Rules that roll dice of their own are not the same game twice.
  edit(path.join(root, "src/rules.js"), (s) => s.replace("s.tick++;", "s.tick++;\n  if (Math.random() < 0) return events;"));
  // A tile the legend does not know, and a pixel the palette does not.
  edit(path.join(root, "levels/1-1.txt"), (s) => s.replace("..P.", "..P?"));
  edit(path.join(root, "art/hero.sprite"), (s) => s.replace("....kkkGkkk.....", "....kkkZkkk....."));
  const said = (await checkGame(root)).map((p) => `${p.file}: ${p.problem}`).join("\n");
  assert.match(said, /src\/rules\.js.*Math\.random/);
  assert.match(said, /levels\/1-1\.txt:\d+.*`\?` is not in the legend/);
  assert.match(said, /art\/hero\.sprite:\d+.*`Z` is not in the palette/);
});

test("a run is the same every time: back, on again, and again under other numbers", async () => {
  const root = game();
  const g = await sim.load(root);
  const { scene, world } = openScene(g, "1-1");
  const run = new Run(g, scene, world, { seed: 1 });
  for (let i = 0; i < 200; i++) run.step({ right: true, jump: i > 60 && i < 80 });
  const end = JSON.parse(JSON.stringify(run.state));
  assert.equal(run.tick, 200);
  assert.ok(run.events.some((e) => e.what === "jump"));
  // Back to a tick, then on with what was pressed: the same end.
  run.seek(70);
  assert.equal(run.tick, 70);
  assert.ok(run.events.every((e) => e.tick <= 200));
  while (run.next());
  assert.ok(sameState(run.state, end));
  // The same keys as a file, in another run.
  const again = new Run(g, scene, world, {}).take(JSON.parse(JSON.stringify(run.toReplay())));
  while (again.next());
  assert.ok(sameState(again.state, end));
  // Under a weaker jump the same keys end elsewhere; the path before is given back.
  run.seek(120);
  const before = run.again({ tuning: { ...g.tuning, "jump.speed": 120 } });
  assert.equal(before.length, 200);
  assert.equal(run.tick, 120);
  run.seek(200);
  assert.ok(!sameState(run.state, end));
  // Another key from the middle on: what was pressed after it is gone.
  run.seek(50);
  run.step({ left: true });
  assert.equal(run.inputs.length, 51);
});

test("bots, targets and pictures without a screen", async () => {
  const root = game();
  const out = tmp("out");
  const r = await sim.simBot(root, { bot: "runner", scene: "1-1", seeds: 20, opts: { late: 6 }, out });
  assert.equal(r.won, 20);
  assert.ok(r.seconds.median > 8 && r.seconds.median < 14);
  assert.ok(fs.existsSync(r.replays.won));
  // The replay it kept ends where the bot's run did.
  const again = await sim.simReplay(root, r.replays.won, {});
  assert.equal(again.status.won, true);
  // A jump too weak for the first gap: every run ends in the pit, and the lost run is kept to look at.
  const weak = await sim.simBot(root, { bot: "runner", scene: "1-1", seeds: 5, set: { "jump.speed": 150 }, out });
  assert.equal(weak.won, 0);
  assert.ok(weak.ends["dead: pit"] === 5 && fs.existsSync(weak.replays.lost));
  const targets = await sim.simTargets(root, { out });
  assert.equal(targets.ok, true);
  assert.equal(targets.targets.length, 2);

  const shots = await sim.shotScene(root, { scene: "1-1", ticks: [0, 30], boxes: true, dir: out });
  assert.deepEqual(shots.shots.map((s) => s.tick), [0, 30]);
  for (const s of shots.shots) assert.deepEqual(pngSize(fs.readFileSync(s.png)), [s.w, s.h]);
  assert.equal(shots.shots[0].things[0].id, "hero");
  const whole = await sim.shotScene(root, { scene: "1-1", whole: true, dir: out });
  assert.equal(whole.shots[0].w / whole.shots[0].scale, 64 * 16);
  const sheet = await sim.shotSheet(root, "art/hero.sprite", { dir: out });
  assert.ok(pngSize(fs.readFileSync(sheet.png)) && sheet.frames.includes("idle"));
  assert.deepEqual(pngSize(encodePng({ w: 2, h: 1, data: new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 0, 0]) }, 3)), [6, 3]);
});

test("the library: the factory's once, then the person's own; modules pulled and promoted; a template saved", async () => {
  const lib = library.ensureLibrary();
  assert.equal(lib.root, process.env.TOME_GAME_LIBRARY);
  assert.ok(library.listEngine(path.join(lib.root, "engine")).some((m) => m.name === "body" && m.side === "rules" && m.needs.includes("tilemap")));
  assert.deepEqual(library.listTemplates(lib.root).map((t) => t.name), ["artillery", "deckbuilder", "platformer"]);
  // What the person changed or deleted in their library stays so: the factory offers a thing once.
  const text = path.join(lib.root, "engine/text.js");
  edit(text, (s) => s + "\n// mine\n");
  fs.rmSync(path.join(lib.root, "engine/camera.js"));
  assert.deepEqual(library.ensureLibrary().added, []);
  assert.match(fs.readFileSync(text, "utf8"), /\/\/ mine/);
  assert.ok(!fs.existsSync(path.join(lib.root, "engine/camera.js")));
  fs.copyFileSync(path.join(library.FACTORY, "engine/camera.js"), path.join(lib.root, "engine/camera.js"));
  edit(text, (s) => s.replace("\n// mine\n", ""));

  const root = game();
  const state = () => Object.fromEntries(library.engineStatus(root, lib.root).map((m) => [m.name, m.state]));
  assert.ok(Object.values(state()).every((s) => s === "same"));
  // Changed in the game; a newer one in the library; one written in the game.
  edit(path.join(root, "engine/rng.js"), (s) => s + "\nexport const coin = (at) => random(at) < 0.5;\n");
  edit(path.join(lib.root, "engine/pixels.js"), (s) => s.replace("· v1 ·", "· v2 ·") + "\nexport const nothing = 0;\n");
  fs.writeFileSync(path.join(root, "engine/spring.js"), 'import { overlap } from "./tilemap.js";\nexport const bounce = (a, b) => overlap(a, b);\n');
  assert.deepEqual([state().rng, state().pixels, state().spring], ["changed", "behind", "new"]);
  // pull takes the library's newer ones and leaves what the game changed.
  const pulled = library.enginePull(root, lib.root, []);
  assert.deepEqual(pulled.pulled.map((m) => m.name), ["pixels"]);
  assert.equal(state().rng, "changed");
  // promote takes the game's back: a version more, a header for the new one.
  assert.throws(() => library.enginePromote(root, lib.root, ["spring"], {}), /side/);
  const done = library.enginePromote(root, lib.root, ["rng", "spring"], { side: "rules" });
  assert.deepEqual(done.promoted.map((m) => [m.name, m.version]), [["rng", 2], ["spring", 1]]);
  assert.match(fs.readFileSync(path.join(lib.root, "engine/spring.js"), "utf8"), /^\/\/ engine\/spring\.js · v1 · rules\n/);
  assert.ok(Object.values(state()).every((s) => s === "same"));
  // A module of the rules that reads the clock is not taken.
  fs.writeFileSync(path.join(root, "engine/clock.js"), "export const now = () => Date.now();\n");
  assert.throws(() => library.enginePromote(root, lib.root, ["clock"], { side: "rules" }), /Date/);
  fs.rmSync(path.join(root, "engine/clock.js"));

  // The game as a template of the person's own, and a game from it.
  const saved = library.saveTemplate(lib.root, root, "my-kind", { title: "Mine", about: "what it is" });
  assert.ok(saved.engine.includes("spring"));
  assert.throws(() => library.saveTemplate(lib.root, root, "my-kind", {}), /--replace/);
  assert.throws(() => library.saveTemplate(lib.root, root, "My Kind", {}), /name/);
  const dest = path.join(tmp("game"), "second");
  library.newGame(lib.root, "my-kind", dest, { title: "Second" });
  assert.equal(JSON.parse(fs.readFileSync(path.join(dest, "game.json"), "utf8")).title, "Second");
  assert.ok(fs.existsSync(path.join(dest, "engine/spring.js")) && !fs.existsSync(path.join(dest, "template.json")));
  assert.deepEqual(await checkGame(dest), []);
  assert.throws(() => library.newGame(lib.root, "my-kind", dest, {}), /already|exists|empty/);
  assert.throws(() => library.newGame(lib.root, "no-such", path.join(tmp("game"), "x"), {}), /no template/);
});

test("a starter module the person never changed takes the skill's newer version; a changed one stays", () => {
  const lib = library.ensureLibrary();
  const file = path.join(lib.root, "engine/text.js");
  const now = fs.readFileSync(file, "utf8");
  const v1 = fs.readFileSync(path.join(here, "fixtures/text-v1.js"), "utf8");
  assert.notEqual(v1, now);
  fs.writeFileSync(file, v1);
  const got = library.ensureLibrary();
  assert.equal(got.updated.length, 1);
  assert.match(got.updated[0], /^engine\/text v\d+$/);
  assert.equal(fs.readFileSync(file, "utf8"), fs.readFileSync(path.join(library.FACTORY, "engine/text.js"), "utf8"));
  fs.writeFileSync(file, `${v1}\n// mine\n`);
  assert.deepEqual(library.ensureLibrary().updated, []);
  assert.match(fs.readFileSync(file, "utf8"), /\/\/ mine/);
  fs.writeFileSync(file, now);
});

test("runs added up: stages, what a run had, and a target held against the sum", () => {
  assert.deepEqual(spread([4, 1, 3, 2, 5]), { min: 1, q1: 2, median: 3, q3: 4, max: 5 });
  assert.equal(spread([]), null);
  const rec = (won, stages, having, hp) => ({ seed: 1, won, why: won ? "cleared" : `lost to ${stages[stages.length - 1].name}`, ticks: 120, score: { hp }, stages, with: having });
  const sum = tally([
    rec(true, [{ name: "a", passed: true, hp: 30 }, { name: "b", passed: true, hp: 12 }], ["pot"], 12),
    rec(true, [{ name: "a", passed: true, hp: 28 }, { name: "b", passed: true, hp: 8 }], ["pot", "tea"], 8),
    rec(false, [{ name: "a", passed: true, hp: 20 }, { name: "b", passed: false }], ["tea"], 0),
    rec(false, [{ name: "a", passed: false }], [], 0),
  ]);
  assert.equal(sum.share, 0.5);
  assert.deepEqual(sum.stages.map((s) => [s.name, s.reached, s.passed, s.ended]), [["a", 4, 3, 1], ["b", 3, 2, 1]]);
  assert.equal(sum.stages[1].values.hp.median, 12);
  assert.deepEqual(sum.ends, { cleared: 2, "lost to b": 1, "lost to a": 1 });
  // pot: both runs that had it won, neither of the two without it did.
  assert.deepEqual(sum.with.map((w) => [w.name, w.runs, w.delta]), [["pot", 2, 100], ["tea", 2, 0]]);
  assert.equal(measure(sum, "won"), 0.5);
  assert.equal(measure(sum, "stage.b"), 0.667);
  assert.equal(measure(sum, "stage.a.hp"), 28);
  assert.equal(measure(sum, "with.pot"), 100);
  assert.equal(measure(sum, "score.hp"), 8);
  assert.equal(measure(sum, "stage.nowhere"), null);
  assert.equal(measure(sum, "nonsense"), undefined);
  assert.equal(measure(sum, `had.${sum.with[0].name}`), sum.with[0].share);
  assert.equal(measure(sum, "had.nothing of the kind"), 0);
  assert.ok(holds({ min: 0.4, max: 0.6 }, 0.5) && !holds({ max: 0.4 }, 0.5) && !holds({ min: 0.1 }, null));
});

test("a click is an input: the thing clicked by its id, from a hand, a bot and a replay alike", async () => {
  const root = cardGame();
  assert.deepEqual(await checkGame(root), []);
  const g = await sim.load(root);
  const s = openScene(g, "night");
  const run = new Run(g, s.scene, s.world, { seed: 3 });
  const hand = () => g.rules.things(run.state, s.world).filter((t) => t.kind === "card");
  const first = hand()[0];
  assert.ok(first.tap && first.from.startsWith("data/cards.json#"));
  // Only what can be clicked says so: an enemy not until a card waits for its target.
  assert.ok(g.rules.things(run.state, s.world).filter((t) => t.kind === "foe").every((t) => !t.tap));
  run.step({ tap: first.id });
  assert.ok(!hand().some((t) => t.id === first.id));
  assert.deepEqual(decodeInput(run.inputs[0]), { tap: first.id });
  // The same clicks again give the same game; a click on what is not there does nothing.
  const again = new Run(g, s.scene, s.world, { seed: 3 });
  again.step(run.inputs[0]);
  assert.ok(sameState(run.state, again.state));
  const before = JSON.stringify({ ...run.state, t: 0, down: 0, tune: 0, fx: 0 });
  run.step({ tap: "card:999" });
  assert.equal(JSON.stringify({ ...run.state, t: 0, down: 0, tune: 0, fx: 0 }), before);

  // A bot gives the same input; its runs say how far they got and what they took.
  const out = tmp("out");
  const r = await sim.simBot(root, { bot: "greedy", scene: "night", seeds: 60, opts: {}, out });
  assert.equal(r.runs, 60);
  assert.deepEqual(r.stages.map((x) => x.name), ["student", "critic", "crowd+crowd", "inspector", "queue"]);
  assert.ok(r.stages[0].share > 0.9 && r.stages[0].values.hp.median > 30);
  assert.ok(r.with.length >= 6 && r.with.every((w) => typeof w.delta === "number" && w.runs > 0));
  assert.deepEqual((await sim.simBot(root, { bot: "greedy", scene: "night", seeds: 60, opts: {}, out })).ends, r.ends);
  const replay = await sim.simReplay(root, r.replays.won ?? r.replays.lost, {});
  assert.equal(replay.status.over, true);
  const targets = await sim.simTargets(root, { out });
  assert.equal(targets.ok, true);
  assert.ok(targets.targets.some((t) => t.of === "stage.inspector" && t.value > 0.5));
});

test("results kept in the game's folder: a board each, what they were before, and stale after a change", async () => {
  const root = cardGame("Kept");
  const out = tmp("out");
  const one = await sim.simBot(root, { bot: "greedy", scene: "night", seeds: 40, opts: {}, out, keep: true });
  assert.equal(one.kept, "runs/night-greedy.json");
  const kept = () => JSON.parse(fs.readFileSync(path.join(root, one.kept), "utf8"));
  assert.ok(kept().counted_under && kept().at && kept().before === undefined);
  await sim.simBot(root, { bot: "greedy", scene: "night", seeds: 40, opts: {}, out, keep: true, set: { "foe.hit": 2 } });
  assert.equal(kept().before.share, one.share);
  assert.ok(kept().share < one.share);
  assert.equal((await sim.simTargets(root, { out, keep: true })).kept, "runs/targets.json");

  const ctx = { port: 4830, play: 4831 };
  const d = new Games().add(root);
  const read = async () => json(await handle(ctx, req("GET", `/api/game?id=${d.id}`)));
  const g = await read();
  const board = (x, id) => x.boards.find((b) => b.id === id);
  assert.ok(board(g, "sim:runs/night-greedy.json") && board(g, "sim:runs/targets.json"));
  assert.ok(!board(g, "sim:runs/night-greedy.json").stale);
  // A note rewritten changes no run: the results stay fresh.
  edit(path.join(root, "RECIPE.md"), (s) => `${s}\nA line more.\n`);
  assert.ok(!board(await read(), "sim:runs/night-greedy.json").stale);
  // A card's number changed: the kept results were counted before it, and the cards' table (it shows what the runs said) is drawn again.
  edit(path.join(root, "data/cards.json"), (s) => s.replace('"deal": 6', '"deal": 7'));
  const h = await read();
  assert.equal(board(h, "sim:runs/night-greedy.json").stale, true);
  assert.notEqual(board(h, "table:data/cards.json").rev, board(g, "table:data/cards.json").rev);
  assert.equal(board(h, "doc:GAME.md").rev, board(g, "doc:GAME.md").rev);
  // The number brought back (the file written again, as it was): the results are as fresh as before it moved.
  edit(path.join(root, "data/cards.json"), (s) => s.replace('"deal": 7', '"deal": 6'));
  assert.ok(!board(await read(), "sim:runs/night-greedy.json").stale);
  edit(path.join(root, "data/cards.json"), (s) => s.replace('"deal": 6', '"deal": 7'));
  const again = await read();
  assert.equal(board(again, "sim:runs/night-greedy.json").stale, true);
  // Counted again, it is fresh; keeping a result changes no board but its own and the tables.
  await sim.simBot(root, { bot: "greedy", scene: "night", seeds: 40, opts: {}, out, keep: true });
  const k = await read();
  assert.ok(!board(k, "sim:runs/night-greedy.json").stale);
  assert.equal(board(k, "play:night").rev, board(again, "play:night").rev);
});

test("text in any script: the font file holds the glyphs the game's files use, and check says which it lacks", async () => {
  const root = cardGame("Glyphs");
  const file = path.join(root, "art/font.hex");
  assert.ok(font.glyphs().size > 50000);
  assert.ok(font.readCodes(fs.readFileSync(file, "utf8")).has(0x41));
  assert.match(fs.readFileSync(`${file}.license.txt`, "utf8"), /SIL OPEN FONT LICENSE Version 1\.1/);
  edit(path.join(root, "data/cards.json"), (s) => s.replace('"name": "Chop"', '"name": "快刀"'));
  const said = await checkGame(root);
  assert.equal(said.length, 1);
  assert.match(said[0].problem, /2 characters it has no glyph for \(快 刀\)/);
  const made = font.writeFont(root, normalizeGame(JSON.parse(fs.readFileSync(path.join(root, "game.json"), "utf8"))).game);
  assert.equal(made.added, "刀 快");
  assert.deepEqual(await checkGame(root), []);
  assert.match(fs.readFileSync(file, "utf8"), /^5FEB:[0-9A-F]{64}$/m);
  // A game made with a title in another script has that title's glyphs from the start.
  const titled = cardGame("夜市");
  assert.deepEqual(await checkGame(titled), []);
  assert.ok(font.readCodes(fs.readFileSync(path.join(titled, "art/font.hex"), "utf8")).has("夜".codePointAt(0)));
  // The engine's reader takes the file as it is: a wide glyph is 16 px, a Latin one 8, and a line wraps where it must.
  const { readFont, widthOf, wrap } = await import(path.join(root, "engine/text.js"));
  const f = readFont(fs.readFileSync(file, "utf8"));
  assert.equal(widthOf(f, "快刀 ab"), 16 + 16 + 8 + 8 + 8);
  assert.deepEqual(wrap(f, "Deal 6. Block 5.", 64), ["Deal 6.", "Block 5."]);
  assert.deepEqual(wrap(f, "快刀快刀快", 32), ["快刀", "快刀", "快"]);
});

test("a row of data as the game draws it: the faces of a file, in one picture", async () => {
  const root = cardGame("Faces");
  const out = tmp("out");
  const g = await sim.load(root);
  const cards = rowsOf(g.files["data/cards.json"]).map(([key]) => key);
  assert.ok(cards.length >= 12 && rowsOf("[1, 2]") === null && rowsOf("{") === null);
  const shot = await sim.shotFaces(root, "data/cards.json", { dir: out });
  assert.deepEqual(shot.faces.map((f) => f.key), cards);
  assert.deepEqual(pngSize(fs.readFileSync(shot.png)), [shot.w, shot.h]);
  assert.deepEqual(shot.size, [100, 132]);
  const one = await sim.shotFaces(root, "data/enemies.json", { dir: out, row: "inspector", scale: 3 });
  assert.deepEqual(one.faces.map((f) => f.key), ["inspector"]);
  await assert.rejects(() => sim.shotFaces(root, "data/cards.json", { dir: out, row: "nobody" }), /no row nobody/);
  // check draws every face: one that fails is said with its row's file.
  edit(path.join(root, "data/cards.json"), (s) => s.replace('"art": "knife"', '"art": "nothing-of-that-name"'));
  assert.deepEqual(await checkGame(root), []);
  edit(path.join(root, "src/draw.js"), (s) => s.replace("export function cardFace(frame, art, card, x, y, o = {}) {", "export function cardFace(frame, art, card, x, y, o = {}) {\n  if (card.cost === 3) throw new Error(\"no room for a 3\");"));
  const said = await checkGame(root);
  assert.ok(said.some((p) => /faces of data\/cards\.json/.test(p.file) && /no room for a 3/.test(p.problem)));
});

test("ground that is blown away, and a thing thrown over it", async () => {
  const engine = path.join(scripts, "../factory/engine");
  const { readMap } = await import(path.join(engine, "tilemap.js"));
  const terrain = await import(path.join(engine, "terrain.js"));
  const shot = await import(path.join(engine, "shot.js"));
  const level = ["legend", "# sand solid", "% rock rock", "map", "........", "........", "########", "####%%%%", "####%%%%"].join("\n");
  const map = readMap(level, "levels/t.txt", 4);
  // As written: a cell a pixel, soft where the level says sand, hard where it says rock.
  const land = terrain.makeLand(map, { solid: 1, rock: 2 }, 0);
  assert.deepEqual([land.w, land.h], [32, 20]);
  assert.deepEqual([terrain.groundAt(land, 3, 7), terrain.groundAt(land, 3, 8), terrain.groundAt(land, 20, 14), terrain.groundAt(land, -1, 8), terrain.groundAt(land, 3, 99)], [0, 1, 2, 0, 0]);
  assert.equal(terrain.groundBelow(land, 10, 0), 8);
  assert.deepEqual(terrain.amount(land), { soft: 32 * 4 + 16 * 8, hard: 16 * 8 });
  // Rounded: no cell appears far from the tiles, and the flat top stays where it was.
  const round = terrain.makeLand(map, { solid: 1, rock: 2 }, 3);
  assert.equal(terrain.groundBelow(round, 16, 0), 8);
  assert.equal(terrain.groundAt(round, 16, 4), 0);

  // A hole takes sand and leaves rock; the land itself never changes.
  const holes = [[8, 8, 5]];
  const now = terrain.landNow(land, holes);
  assert.equal(terrain.groundAt(now, 8, 9), 0);
  assert.equal(terrain.groundAt(land, 8, 9), 1);
  assert.equal(terrain.groundBelow(now, 8, 0), 14);
  const rocky = terrain.landNow(land, [[24, 12, 5]]);
  assert.equal(terrain.groundAt(rocky, 24, 12), 2);
  assert.equal(terrain.groundAt(rocky, 24, 9), 0);
  // The same list gives the same land; a list a hole longer starts from it; a shorter one is made again.
  assert.equal(terrain.landNow(land, [[8, 8, 5]]), now);
  const two = terrain.landNow(land, [[8, 8, 5], [26, 8, 2]]);
  assert.equal(terrain.groundAt(two, 26, 8), 0);
  assert.equal(terrain.groundAt(now, 26, 8), 1);
  assert.equal(terrain.landNow(land, []), land);
  // Walking: up a small step, not up a wall, down into a hole.
  assert.equal(terrain.standAt(now, 14, 8, 5), 8);
  assert.equal(terrain.standAt(now, 8, 8, 5), 14);
  assert.equal(terrain.standAt(now, 13, 14, 3), null);
  assert.deepEqual(terrain.normalAt(land, 16, 8), [0, -1]);

  // A throw: up and over, down onto the ground; the wind moves where it lands.
  const o = { solid: (x, y) => terrain.solidAt(land, x, y), gravity: 240, hz: 60, out: (x, y) => x < -50 || x > 80 || y > 30 };
  const calm = shot.fly([2, 6], shot.launch(60, 60), o);
  assert.equal(calm.why, "hit");
  assert.ok(calm.hit[0] > 10 && calm.hit[0] < 22 && Math.abs(calm.hit[1] - 8) < 1.5, JSON.stringify(calm.hit));
  assert.equal(calm.path.length, calm.ticks + 1);
  assert.ok(Math.min(...calm.path.map((p) => p[1])) < 2);
  const blown = shot.fly([2, 6], shot.launch(60, 60), { ...o, push: 40 });
  assert.ok(blown.hit[0] > calm.hit[0] + 1);
  assert.equal(shot.fly([2, 6], shot.launch(60, 60, -1), o).why, "out");
  assert.equal(shot.fly([2, 6], shot.launch(60, 60), { ...o, trace: false }).path.length, 2);
  // One that bounces goes off when its fuse says, wherever it is by then; a body sets off anything.
  const fused = shot.fly([2, 6], shot.launch(60, 60), { ...o, bounce: 0.5, fuse: 2, normal: (x, y) => terrain.normalAt(land, x, y) });
  assert.deepEqual([fused.why, fused.ticks], ["fuse", 120]);
  assert.ok(fused.hit[0] > calm.hit[0]);
  assert.equal(shot.fly([2, 6], shot.launch(60, 60), { ...o, bounce: 0.5, fuse: 2, touch: (x, y) => x > 8 }).why, "touch");
  // A blast: all of it against the body, less with distance, nothing past its radius.
  const blast = { radius: 10, centre: 40, edge: 10 };
  assert.deepEqual([shot.blastHurt(blast, [0, 0], [3, 0], 5), shot.blastHurt(blast, [0, 0], [10, 0], 5), shot.blastHurt(blast, [0, 0], [15, 0], 5), shot.blastHurt(blast, [0, 0], [16, 0], 5)], [40, 25, 10, 0]);
  assert.equal(Math.round(shot.flatReach(240, 45, 240).reach), 240);
});

test("a game of turns: a throw is settled on its tick, so the same keys throw the same match under other numbers", async () => {
  const root = crabGame();
  assert.deepEqual(await checkGame(root), []);
  const g = await sim.load(root);
  assert.deepEqual(g.game.moves, ["throw"]);
  const s = openScene(g, "sandbar");
  // Each side's first crab is its rearmost.
  const placed = Object.fromEntries(s.world.crabs.map((c) => [c.id, c.x]));
  assert.deepEqual(Object.keys(placed).sort(), ["blue#1", "blue#2", "red#1", "red#2"]);
  assert.ok(placed["red#1"] < placed["red#2"] && placed["blue#1"] > placed["blue#2"]);

  const run = new Run(g, s.scene, s.world, { seed: 5 });
  const hold = (keys, ticks) => {
    for (let i = 0; i < ticks; i++) run.step(keys);
  };
  const who = run.state.who;
  hold({ up: true }, 10);
  hold({ more: true }, 30);
  assert.equal(run.state.log.length, 0);
  run.step({ throw: true });
  // All of it at once: the throw in the log, the hole, the turn passed, and a flight for the picture.
  assert.equal(run.state.log.length, 1);
  assert.equal(run.state.log[0].by, who);
  assert.equal(run.state.log[0].aim, 55);
  assert.notEqual(run.state.who, who);
  assert.equal(run.state.turn, 2);
  assert.ok(run.state.air.n > 20 && run.state.air.age === 0);
  assert.equal(run.state.holes.length, run.state.log[0].hit ? 1 : 0);
  const thrown = g.rules.things(run.state, s.world).find((t) => t.kind === "throw");
  assert.ok(thrown.main && thrown.from === "data/weapons.json#coconut");
  // The next crab throws while the first throw is still in the air.
  hold({}, 5);
  hold({ down: true }, 12);
  run.step({ throw: true });
  hold({}, 200);
  assert.equal(run.state.log.length, 2);
  const before = run.state.log.map((l) => [l.by, l.aim, l.power, l.wind]);
  const hits = run.state.log.map((l) => l.hit);

  // Under a heavier pull and a larger blast: the same crabs, aims, powers and winds; other landings.
  run.again({ tuning: { ...g.tuning, gravity: 400, "blast.size": 1.5 } });
  assert.deepEqual(run.state.log.map((l) => [l.by, l.aim, l.power, l.wind]), before);
  assert.notDeepEqual(run.state.log.map((l) => l.hit), hits);

  // A weapon is picked by a click on it; one that ran out can not be.
  const fresh = new Run(g, s.scene, s.world, { seed: 5 });
  const slot = () => g.rules.things(fresh.state, s.world).find((t) => t.id === "weapon:urchin");
  assert.ok(slot().tap && slot().from === "data/weapons.json#urchin");
  fresh.step({ tap: "weapon:urchin" });
  assert.equal(fresh.state.crabs.find((c) => c.id === fresh.state.who).weapon, "urchin");
  assert.equal(slot().tap, false);

  // The bot plays both sides to the end; who threw first and what each weapon did are counted.
  const sum = await sim.simBot(root, { bot: "gunner", scene: "sandbar", seeds: 12, limit: 60000, loaded: g });
  assert.equal(sum.runs, 12);
  assert.equal(sum.won + (sum.ends["blue wins"] ?? 0) + (sum.ends["blue wins on health"] ?? 0) + (sum.ends["out of turns, even"] ?? 0) + (sum.ends["nobody is left"] ?? 0), 12);
  assert.ok(sum.score.turns.median >= 6 && sum.score["coconut.throws"].median >= 1 && typeof sum.score["coconut.hurt a throw"].median === "number");
  assert.ok(sum.with.some((w) => w.name === "threw first"));
  // A crab walled in on every side has no throw that hurts anyone; one in the open has.
  const open = g.rules.init(s.world, g.tuning, 1);
  const me = open.crabs.find((c) => c.id === open.who);
  assert.equal(g.rules.canHurt(open, s.world, g.tuning, me), true);
  const walled = openScene(await sim.load(root, { set: { "shot.speed": 0.5 } }), "sandbar");
  assert.equal(g.rules.canHurt(g.rules.init(walled.world, { ...g.tuning, "shot.speed": 0.5 }, 1), walled.world, { ...g.tuning, "shot.speed": 0.5 }, me), false);

  // The picture's own design aids: asked for by name, drawn over the game.
  const dir = tmp("shots");
  const plain = await sim.shotScene(root, { scene: "sandbar", ticks: [1], dir });
  const aided = await sim.shotScene(root, { scene: "sandbar", ticks: [1], dir, name: "aided", layers: ["fan", "blast"] });
  assert.ok(!fs.readFileSync(plain.shots[0].png).equals(fs.readFileSync(aided.shots[0].png)));
  await assert.rejects(sim.shotScene(root, { scene: "sandbar", ticks: [1], dir, layers: ["nope"] }), /fan, blast, reach/);
  const faces = await sim.shotFaces(root, "data/weapons.json", { dir });
  assert.deepEqual(faces.faces.map((f) => f.key), ["coconut", "balloon", "urchin"]);

  // game.json's moves: names of its keys, or "tap".
  assert.deepEqual(normalizeGame({ ...g.game, moves: ["throw", "tap"] }).problems, []);
  assert.match(normalizeGame({ ...g.game, moves: ["jump"] }).problems.join(" "), /moves: "jump" is not one of/);
  assert.deepEqual(normalizeGame({ ...g.game, moves: undefined }).game.moves, []);
});

test("only opened games; a board's revision follows the files it reads; a slider writes the tuning file only", async () => {
  const root = game("Served");
  const ctx = { port: 4830, play: 4831 };
  const d = new Games().add(root);
  assert.throws(() => new Games().add(path.join(root, "src")), /no game\.json/);
  assert.ok(json(await handle(ctx, req("GET", "/api/games"))).games.some((x) => x.id === d.id && x.title === "Served" && x.scenes === 2));
  const g = json(await handle(ctx, req("GET", `/api/game?id=${d.id}`)));
  assert.equal(g.play, 4831);
  assert.equal(g.boards.length, 11);
  assert.ok(g.boards.every((b) => b.rev && b.exists));
  assert.equal(g.tuning.gravity, 900);
  assert.equal((await handle(ctx, req("GET", "/api/game?id=0000000000000000"))).status, 404);
  const rev = (x, id) => x.boards.find((b) => b.id === id).rev;

  // A level rewritten: its board and the scenes are drawn again, the art and the notes are not.
  edit(path.join(root, "levels/1-1.txt"), (s) => s.replace("title Night wood", "title Night wood 2"));
  const a = json(await handle(ctx, req("GET", `/api/wait?id=${d.id}&rev=${g.rev}&ms=0`)));
  assert.notEqual(a.rev, g.rev);
  assert.notEqual(a.code, g.code);
  assert.equal(a.tune, g.tune);
  for (const id of ["level:1-1", "play:1-1", "play:jump-room"]) assert.notEqual(rev(a, id), rev(g, id), id);
  for (const id of ["level:jump-room", "art:art/hero.sprite", "palette", "tuning", "doc:GAME.md", "table:data/enemies.json"]) assert.equal(rev(a, id), rev(g, id), id);
  // The palette: the art with it, not the notes.
  edit(path.join(root, "art/palette.txt"), (s) => s + "\n");
  const b = json(await handle(ctx, req("GET", `/api/game?id=${d.id}`)));
  for (const id of ["palette", "art:art/hero.sprite", "level:1-1", "play:1-1"]) assert.notEqual(rev(b, id), rev(a, id), id);
  assert.equal(rev(b, "doc:GAME.md"), rev(a, "doc:GAME.md"));

  // A slider: the tuning file, and no board is drawn again.
  const t = json(await handle(ctx, req("POST", `/api/tuning?id=${d.id}`, { values: { gravity: 1000, "jump.speed": 310.5 } })));
  assert.equal(t.tuning.gravity, 1000);
  const c = json(await handle(ctx, req("GET", `/api/game?id=${d.id}`)));
  assert.equal(c.code, b.code);
  assert.notEqual(c.tune, b.tune);
  assert.equal(c.tune, t.tune);
  assert.deepEqual(c.boards.map((x) => x.rev), b.boards.map((x) => x.rev));
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, "data/tuning.json"), "utf8"))["jump.speed"], 310.5);
  // Only names and numbers, only the game's own tuning file.
  for (const values of [{ "a b": 1 }, { gravity: "9" }, { gravity: null }, [1], null]) assert.equal((await handle(ctx, req("POST", `/api/tuning?id=${d.id}`, { values }))).status, 400, JSON.stringify(values));
  const outside = path.join(tmp("out"), "t.json");
  fs.writeFileSync(outside, "{}");
  fs.rmSync(path.join(root, "data/tuning.json"));
  fs.symlinkSync(outside, path.join(root, "data/tuning.json"));
  assert.throws(() => writeTuning(root, { gravity: 1 }), /not a file of the game's folder/);
  assert.equal(fs.readFileSync(outside, "utf8"), "{}");
  edit(path.join(root, "game.json"), (s) => s.replace('"data/tuning.json"', '"../t.json"'));
  assert.throws(() => writeTuning(root, { gravity: 1 }));
});

test("a frame painted in its file: only its rows are written again, and a row painted back is its base's again", () => {
  const pal = parsePalette(". transparent\nk #000000 ink\nr #ff0000 red\n");
  const text = "size 4 3\n\nframe idle\n.kk.\nkrrk\n.kk.\n\nframe blink from idle\n@1\nkkkk\n\nanim wink 4 idle blink\nswap blue r>k\n";
  const rows = (t, name) => parseSprite(t, pal).frames[name].rows;

  // The base frame: its row is written, and the frame made from it follows where it wrote none of its own.
  const a = paintSprite(text, pal, "idle", [[0, 0, "r"]]);
  assert.deepEqual(a.changed, [[0, 0, ".", "r"]]);
  assert.equal(a.text, text.replace("frame idle\n.kk.", "frame idle\nrkk."));
  assert.deepEqual(rows(a.text, "blink"), ["rkk.", "kkkk", ".kk."]);
  // A frame made from another: a row it had not written becomes its own, beside the one it had.
  const b = paintSprite(text, pal, "blink", [[0, 0, "r"], [3, 2, "k"]]);
  assert.equal(b.text, text.replace("@1\nkkkk\n", "@0\nrkk.\nkkkk\n.kkk\n"));
  assert.deepEqual(rows(b.text, "idle"), rows(text, "idle"));
  const c = paintSprite(text, pal, "blink", [[3, 2, "k"]]);
  assert.equal(c.text, text.replace("@1\nkkkk\n", "@1\nkkkk\n.kkk\n"));
  const far = paintSprite(text.replace("@1\nkkkk\n", "@0\nrkk.\n"), pal, "blink", [[3, 2, "k"]]);
  assert.ok(far.text.includes("frame blink from idle\n@0\nrkk.\n@2\n.kkk\n\nanim"), far.text);
  // Painted back: the file as it was, and a frame with nothing of its own left is its `frame` line alone.
  assert.equal(paintSprite(b.text, pal, "blink", [[0, 0, "."], [3, 2, "."]]).text, text);
  const bare = paintSprite(text, pal, "blink", [[0, 1, "k"], [1, 1, "r"], [2, 1, "r"], [3, 1, "k"]]);
  assert.equal(bare.text, text.replace("@1\nkkkk\n", ""));
  assert.deepEqual(rows(bare.text, "blink"), rows(text, "idle"));
  assert.equal(bare.changed.length, 2);
  // The same pixel twice: the last one, and what it was at first. Nothing changed: the same text.
  assert.deepEqual(paintSprite(text, pal, "idle", [[1, 1, "k"], [1, 1, "."]]).changed, [[1, 1, "r", "."]]);
  assert.deepEqual(paintSprite(text, pal, "idle", [[1, 1, "k"], [1, 1, "r"]]), { text, changed: [] });
  // The line ends and a last line without one stay as they were.
  const crlf = paintSprite(text.replaceAll("\n", "\r\n"), pal, "blink", [[0, 0, "r"]]);
  assert.equal(crlf.text, b.text.replace(".kkk\n", "").replaceAll("\n", "\r\n"));
  const open = "size 2 1\nframe a\n..";
  assert.equal(paintSprite(open, pal, "a", [[1, 0, "k"]]).text, "size 2 1\nframe a\n.k");
  assert.equal(paintSprite("size 2 1\nframe a\n..\nframe b from a", pal, "b", [[0, 0, "r"]]).text, "size 2 1\nframe a\n..\nframe b from a\n@0\nr.");
  // What it does not write, and says why.
  for (const [frame, pixels, why] of [
    ["idle", [[4, 0, "k"]], /outside/],
    ["idle", [[0, -1, "k"]], /outside/],
    ["idle", [[0.5, 0, "k"]], /outside/],
    ["idle", [[0, 0, "x"]], /not a colour/],
    ["idle", [[0, 0, "kk"]], /not a colour/],
    ["idle", [[0, 0, 7]], /not a colour/],
    ["idle", [[0, 0]], /not a colour/],
    ["idle", "kk", /pixels/],
    ["nobody", [[0, 0, "k"]], /no frame/],
    ["constructor", [[0, 0, "k"]], /no frame/],
  ])
    assert.throws(() => paintSprite(text, pal, frame, pixels), why, JSON.stringify([frame, pixels]));
  assert.throws(() => paintSprite(text.replace(".kk.\nkrrk", ".kk\nkrrk"), pal, "idle", [[0, 0, "k"]]), /has problems \(line 4/);
  assert.throws(() => paintSprite(text, null, "idle", [[0, 0, "k"]]), /palette/);
});

test("a brush on a sheet's board writes that sheet's pixels, and nothing else of the game", async () => {
  const root = game("Painted");
  const ctx = { port: 4830, play: 4831 };
  const d = new Games().add(root);
  const g = json(await handle(ctx, req("GET", `/api/game?id=${d.id}`)));
  const file = "art/hero.sprite";
  const real = path.join(root, file);
  const pal = parsePalette(fs.readFileSync(path.join(root, "art/palette.txt"), "utf8"));
  const text = fs.readFileSync(real, "utf8");
  const sheet = parseSprite(text, pal);
  const name = sheet.order[0];
  const was = [...sheet.frames[name].rows[0]][0];
  const ink = pal.order.find((ch) => ch !== was && pal.colors[ch].hex);
  fs.chmodSync(real, 0o640);
  const others = () => JSON.stringify(fs.readdirSync(root, { recursive: true }).filter((f) => f !== file && fs.statSync(path.join(root, f)).isFile()).map((f) => [f, fs.readFileSync(path.join(root, f), "hex")]));
  const rest = others();

  const r = await handle(ctx, req("POST", `/api/paint?id=${d.id}`, { file, frame: name, pixels: [[0, 0, ink]] }));
  assert.equal(r.status, 200, r.body.toString());
  const done = json(r);
  assert.deepEqual(done.changed, [[0, 0, was, ink]]);
  assert.equal(fs.readFileSync(real, "utf8"), done.text);
  assert.equal([...parseSprite(done.text, pal).frames[name].rows[0]][0], ink);
  assert.equal(fs.statSync(real).mode & 0o777, 0o640);
  assert.equal(others(), rest);
  assert.deepEqual(fs.readdirSync(path.join(root, "art")).filter((f) => f.startsWith(".")), []);
  // The game as it is now comes back with it: the sheet's board and the scenes are drawn again, the numbers and the notes are not.
  const rev = (x, id) => x.boards.find((b) => b.id === id).rev;
  assert.equal(done.game.rev, json(await handle(ctx, req("GET", `/api/game?id=${d.id}`))).rev);
  for (const id of [`art:${file}`, "play:1-1", "level:1-1"]) assert.notEqual(rev(done.game, id), rev(g, id), id);
  for (const id of ["palette", "tuning", "doc:GAME.md"]) assert.equal(rev(done.game, id), rev(g, id), id);
  assert.equal(done.game.tune, g.tune);
  // Painted back: the file as it was.
  assert.equal(json(await handle(ctx, req("POST", `/api/paint?id=${d.id}`, { file, frame: name, pixels: [[0, 0, was]] }))).text, text);
  assert.equal(fs.readFileSync(real, "utf8"), text);

  // Only a sheet that game.json lists as art, only its pixels, only colours of the palette.
  for (const body of [
    { file: "art/palette.txt", frame: name, pixels: [[0, 0, ink]] },
    { file: "levels/1-1.txt", frame: name, pixels: [[0, 0, ink]] },
    { file: "src/rules.js", frame: name, pixels: [[0, 0, ink]] },
    { file: "art/other.sprite", frame: name, pixels: [[0, 0, ink]] },
    { file: "../hero.sprite", frame: name, pixels: [[0, 0, ink]] },
    { file, frame: "nobody", pixels: [[0, 0, ink]] },
    { file, frame: name, pixels: [[999, 0, ink]] },
    { file, frame: name, pixels: [[0, 0, "frame x"]] },
    { file, frame: name, pixels: "x" },
    { file, frame: name },
    { frame: name, pixels: [[0, 0, ink]] },
  ])
    assert.equal((await handle(ctx, req("POST", `/api/paint?id=${d.id}`, body))).status, 400, JSON.stringify(body));
  assert.equal((await handle(ctx, req("POST", "/api/paint?id=0000000000000000", { file, frame: name, pixels: [[0, 0, ink]] }))).status, 404);
  assert.equal((await handle(ctx, req("POST", `/api/paint?id=${d.id}`, { file, frame: name, pixels: [[0, 0, ink]] }, { origin: "http://127.0.0.1:4831" }))).status, 403);
  assert.equal(fs.readFileSync(real, "utf8"), text);
  assert.equal(others(), rest);
  // A sheet with a problem is mended in its file first.
  edit(real, (s) => s.replace(/\n(frame \S+)\n/, "\n$1\nnot a row\n"));
  const broken = fs.readFileSync(real, "utf8");
  const no = await handle(ctx, req("POST", `/api/paint?id=${d.id}`, { file, frame: name, pixels: [[0, 0, ink]] }));
  assert.equal(no.status, 400);
  assert.match(json(no).detail, /has problems/);
  assert.equal(fs.readFileSync(real, "utf8"), broken);
  // A sheet that is a link out of the folder is not the game's.
  const outside = path.join(tmp("out"), "hero.sprite");
  fs.writeFileSync(outside, text);
  fs.rmSync(real);
  fs.symlinkSync(outside, real);
  assert.throws(() => paintArt(root, file, name, [[0, 0, ink]]), /no file/);
  assert.equal(fs.readFileSync(outside, "utf8"), text);
});

test("an app embeds the page and finds a game's page by its folder (/__tome/use, /__tome/works)", async () => {
  assert.equal(shell.embed, true);
  const root = game("Embedded");
  const ctx = {};
  const d = new Games().add(root);
  const works = await shell.worksOf(ctx);
  assert.deepEqual(works.find((w) => w.root === root), { id: d.id, root, url: `/g/${d.id}`, title: "Embedded" });
  // The works are the opened games the page's own calls see.
  assert.ok(json(await handle(ctx, req("GET", "/api/games"))).games.some((g) => g.id === d.id && g.root === root));
  assert.equal((await handle(ctx, req("GET", `/g/${d.id}`))).type, "text/html; charset=utf-8");
});

test("embedded, the page talks to the app, and changes nothing without it", () => {
  const page = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  // Only `?embed=team` or the app's host object turns it on.
  assert.match(page, /const EMBED = new URLSearchParams\(location\.search\)\.get\("embed"\) === "team" \|\| Boolean\(host\?\.embed\);/);
  assert.match(page, /if \(!EMBED \|\| typeof host\?\.post !== "function"\) return;/);
  const driven = page.slice(page.indexOf("window.tomeEmbed = {"), page.indexOf("};", page.indexOf("window.tomeEmbed = {")));
  for (const name of ["setTheme", "closeBubble", "sendAll", "showPanel", "fit", "closeFocus", "focusBoard"]) assert.match(driven, new RegExp(`\\b${name}:`), name);
  for (const type of ["ready", "commentsSent", "escapeUnhandled", "bubble", "board", "counts", "serverLost", "serverBack"]) assert.ok(page.includes(`tellHost("${type}"`), type);
  // Out of sight, the long poll is aborted, and an abort is no error.
  assert.match(page, /if \(document\.hidden\) waiting\?\.abort\(\);/);
  assert.match(page, /if \(EMBED && e\?\.name === "AbortError"\) continue;/);
  // The page's own CSS for it is all under `.embed`; the boards hear it as `embed=1`.
  const css = fs.readFileSync(path.join(scripts, "page/page.css"), "utf8");
  const tail = css.slice(css.indexOf("html.embed {"));
  for (const rule of tail.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map((r) => r.trim()).filter((r) => r && !r.startsWith("@media") && r.includes("{"))) assert.match(rule, /^(html)?\.embed\b/, rule);
  assert.ok(page.includes("...(EMBED ? { embed: 1 } : {})"));
  const board = fs.readFileSync(path.join(scripts, "board/board.mjs"), "utf8");
  assert.match(board, /export const EMBED = P\.get\("embed"\) === "1";/);
});

test("the page's calls are the page's only; a game's code is served from a port that has none", async () => {
  const root = game();
  const ctx = { port: 4830, play: 4831 };
  const d = new Games().add(root);
  // The page.
  assert.equal((await handle(ctx, req("GET", "/api/games", undefined, { host: "evil.example:4830" }))).status, 403);
  assert.equal((await handle(ctx, req("GET", "/api/games", undefined, { origin: "http://evil.example" }))).status, 403);
  // A board, and so a game's code, lives at the second port: its origin is not the page's.
  assert.equal((await handle(ctx, req("GET", "/api/games", undefined, { origin: "http://127.0.0.1:4831" }))).status, 403);
  assert.equal((await handle(ctx, req("GET", "/api/games", undefined, { "sec-fetch-site": "same-site" }))).status, 403);
  assert.equal((await handle(ctx, req("POST", `/api/tuning?id=${d.id}`, { values: { gravity: 1 } }, { origin: "http://127.0.0.1:4831" }))).status, 403);
  assert.equal((await handle(ctx, req("POST", `/api/comments?id=${d.id}`, {}, { "x-tome-game": null }))).status, 403);
  assert.equal((await handle(ctx, req("GET", "/page.js"))).status, 200);
  assert.equal((await handle(ctx, req("GET", `/g/${d.id}`))).type, "text/html; charset=utf-8");
  assert.equal((await handle(ctx, req("GET", "/.hidden"))).status, 404);
  // The page does not serve a game's files: they would run with the page's rights.
  assert.equal((await handle(ctx, req("GET", `/f/${d.id}/src/rules.js`))).status, 404);

  // The second port: the boards, what they share with the commands, an opened game's files. Nothing else, and no calls.
  const play = (target, headers, method = "GET") => handlePlay(ctx, req(method, target, undefined, headers, 4831));
  assert.equal(play("/b/board.html").type, "text/html; charset=utf-8");
  assert.equal(play("/b/play.mjs").type, "text/javascript; charset=utf-8");
  assert.equal(play("/lib/run.mjs").status, 200);
  assert.equal(play(`/f/${d.id}/src/rules.js`).type, "text/javascript; charset=utf-8");
  assert.equal(play(`/f/${d.id}/art/hero.sprite`).type, "text/plain; charset=utf-8");
  fs.mkdirSync(path.join(root, ".git"));
  fs.writeFileSync(path.join(root, ".git/config"), "secret");
  fs.symlinkSync("/etc/hosts", path.join(root, "hosts.txt"));
  for (const bad of ["/api/games", `/api/game?id=${d.id}`, "/lib/sim.mjs", "/lib/library.mjs", "/b/.hidden", "/b/../game.mjs", "/page.js", `/f/${d.id}/.git/config`, `/f/${d.id}/../x`, `/f/${d.id}/hosts.txt`, `/f/${d.id}/nothing.png`, "/f/0000000000000000/game.json"]) assert.notEqual(play(bad).status, 200, bad);
  assert.equal(play("/b/board.html", { host: "evil.example:4831" }).status, 403);
  assert.equal(play("/b/board.html", { origin: "http://evil.example" }).status, 403);
  assert.equal(play(`/f/${d.id}/game.json`, {}, "POST").status, 405);
  // A game's own page is found beside its boards.
  assert.equal(play(`/f/${d.id}/index.html`).type, "text/html; charset=utf-8");
});

test("a comment keeps what was pointed at and the moment: taken by a waiting agent, answered", async () => {
  const root = game();
  const ctx = { port: 4830, play: 4831 };
  const d = new Games().add(root);
  const post = async (body) => json(await handle(ctx, req("POST", `/api/comments?id=${d.id}`, body)));
  const png = "data:image/png;base64," + encodePng({ w: 2, h: 2, data: new Uint8ClampedArray(16).fill(255) }, 1).toString("base64");
  const replay = { tome: "replay", version: 1, scene: "1-1", seed: 1, at: 40, ticks: 60, inputs: [[60, "right"]], tuning: { gravity: 900, "bad name": 1, text: "x" } };
  const anchor = {
    board: "play:1-1", kind: "play", scene: "1-1", tick: 40, at: [100.26, 120], key: "thing:beetle#1",
    thing: { id: "beetle#1", kind: "enemy", from: "data/enemies.json#beetle", placed: "levels/1-1.txt:19:22", box: [330, 135, 14, 9], state: { dir: -1 }, extra: "x" },
    place: { file: "../../etc/passwd", line: 1 }, tweaks: { "jump.speed": [300, 340], "bad name": [1, 2], gravity: "x" }, junk: { a: 1 },
  };
  const made = (await post({ op: "new", anchor, text: " the beetle is too close to the gap ", attach: { replay, shot: png } })).thread;
  assert.equal(made.messages[0].text, "the beetle is too close to the gap");
  assert.deepEqual(made.anchor.at, [100.3, 120]);
  assert.equal(made.anchor.thing.extra, undefined);
  assert.equal(made.anchor.place, null);
  assert.deepEqual(made.anchor.tweaks, { "jump.speed": [300, 340] });
  assert.equal(made.anchor.junk, undefined);
  assert.ok(made.anchor.replay && made.anchor.shot);
  // The page shows that moment again from what was kept.
  const kept = json(await handle(ctx, req("GET", `/api/replay?id=${d.id}&thread=${made.id}`)));
  assert.deepEqual(kept.inputs, [[60, "right"]]);
  assert.deepEqual(kept.tuning, { gravity: 900 });
  const pic = await handle(ctx, req("GET", `/api/shot?id=${d.id}&thread=${made.id}`));
  assert.equal(pic.type, "image/png");
  assert.equal((await handle(ctx, req("GET", `/api/replay?id=${d.id}&thread=../../x`))).status, 400);

  // Not sent yet: no agent gets it. Sent: the one waiting does, with the files to read.
  assert.equal(json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`))).thread, null);
  const wait = handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=3000`));
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(json(await handle(ctx, req("GET", `/api/comments?id=${d.id}`))).listening, true);
  await post({ op: "send", id: made.id });
  const got = json(await wait).thread;
  assert.equal(got.id, made.id);
  assert.equal(got.file, path.join(root, "levels/1-1.txt"));
  assert.equal(got.thing.placed, "levels/1-1.txt:19:22");
  assert.equal(got.tick, 40);
  assert.ok(fs.existsSync(got.replay) && pngSize(fs.readFileSync(got.shot)));
  assert.equal(got.state, "taken");

  const comments = new Comments();
  comments.say(made.id, "agent", "moved it three tiles on");
  assert.equal(json(await handle(ctx, req("GET", `/api/comments?id=${d.id}`))).threads[0].messages.length, 2);
  // A comment on nothing in particular, dropped before it is sent: gone, with what it kept.
  const second = (await post({ op: "new", anchor: { board: "tuning", kind: "tuning", tweak: "gravity", key: "tweak:gravity" }, text: "too floaty", attach: { replay } })).thread;
  assert.ok(fs.existsSync(comments.kept(root, second.id, "replay.json")));
  await post({ op: "drop", id: second.id });
  assert.ok(!fs.existsSync(comments.kept(root, second.id, "replay.json")));
  // A thing no level placed (a card in a hand, an enemy of a fight): the file to open is its row's.
  const third = (await post({ op: "new", send: true, anchor: { board: "play:1-1", kind: "play", scene: "1-1", tick: 3, key: "thing:beetle:9", thing: { id: "beetle:9", kind: "enemy", from: "data/enemies.json#beetle", box: [1, 2, 3, 4] } }, text: "too many legs" })).thread;
  const told = json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`))).thread;
  assert.equal(told.id, third.id);
  assert.equal(told.file, path.join(root, "data/enemies.json"));
  // Another game's comment is not this one's to change.
  const other = new Games().add(game());
  assert.equal((await handle(ctx, req("POST", `/api/comments?id=${other.id}`, { op: "resolve", id: made.id }))).status, 404);

  assert.equal(cleanAnchor(null), null);
  assert.throws(() => cleanAnchor({ kind: "play" }), /anchor/);
  assert.equal(cleanReplay({ inputs: [[1, 2]] }), null);
  assert.equal(cleanReplay({ inputs: "x" }), null);
  assert.equal(cleanShot("data:image/png;base64,AAAA"), null);
  assert.equal(cleanShot("data:text/html;base64,AAAA"), null);
});

test("an agent at work: what it does shows, and words the person adds meanwhile reach it", async () => {
  const root = game();
  const ctx = { port: 4830, play: 4831 };
  const d = new Games().add(root);
  const post = async (body) => json(await handle(ctx, req("POST", `/api/comments?id=${d.id}`, body)));
  const threads = async () => json(await handle(ctx, req("GET", `/api/comments?id=${d.id}`))).threads;
  const x = (await post({ op: "new", send: true, anchor: { board: "tuning", kind: "tuning", tweak: "gravity", key: "tweak:gravity" }, text: "too floaty" })).thread;
  const comments = new Comments();
  // Only a comment an agent took.
  assert.throws(() => comments.status(x.id, "looking"), /not one an agent took/);
  const got = json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`))).thread;
  assert.deepEqual(got.steps, []);
  assert.deepEqual(comments.status(x.id, "  playing the replay  ").added, []);
  // Words the person adds while it works stay with the work: still taken, not queued again.
  await post({ op: "say", id: x.id, text: "and the jump too", send: true });
  assert.equal((await threads())[0].taken !== null && (await threads())[0].messages.length, 2);
  assert.equal(json(await handle(ctx, req("POST", `/api/comments/take?id=${d.id}&ms=0`))).thread, null);
  const step = comments.status(x.id, "gravity 900 → 1100");
  assert.deepEqual(step.added.map((m) => m.text), ["and the jump too"]);
  assert.deepEqual(step.thread.steps.map((s) => s.text), ["playing the replay", "gravity 900 → 1100"]);
  // Added after the last step: the reply is refused once, saying them; then it goes.
  await post({ op: "say", id: x.id, text: "not too heavy", send: true });
  assert.throws(() => comments.say(x.id, "agent", "done"), /"not too heavy"/);
  comments.say(x.id, "agent", "gravity 1100, jump 340");
  let t = (await threads())[0];
  assert.equal(t.messages[t.messages.length - 1].from, "agent");
  assert.equal(t.steps.length, 2);
  // The person's next words start a new round: the steps go.
  await post({ op: "say", id: x.id, text: "a bit less", send: true });
  t = (await threads())[0];
  assert.deepEqual([Boolean(t.sent), t.taken, t.steps.length], [true, null, 0]);
});

test("the page loads a game the same way the commands do", async () => {
  const root = game();
  const g = await sim.load(root);
  const raw = JSON.parse(fs.readFileSync(path.join(root, "game.json"), "utf8"));
  const viaEnv = await loadGame(normalizeGame(raw).game, {
    read: async (p) => fs.readFileSync(path.join(root, p), "utf8"),
    load: (p) => import(path.join(root, p)),
  });
  assert.deepEqual(viaEnv.problems, []);
  assert.deepEqual(Object.keys(viaEnv.tweaks), Object.keys(g.tweaks));
  assert.deepEqual(viaEnv.tuning, g.tuning);
  // The picture: plain pixels, the same from the same state.
  const { scene, world } = openScene(viaEnv, "1-1");
  const art = viaEnv.picture.prepare(viaEnv.files, viaEnv.game);
  const state = viaEnv.rules.init(world, viaEnv.tuning, 1);
  const frame = () => ({ w: 320, h: 180, data: new Uint8ClampedArray(320 * 180 * 4) });
  const [a, b] = [frame(), frame()];
  viaEnv.picture.draw(a, state, world, art, [0, 0], {});
  viaEnv.picture.draw(b, state, world, art, [0, 0], {});
  assert.ok(a.data.some((v) => v !== 0));
  assert.deepEqual(a.data, b.data);
  assert.equal(scene.name, "1-1");
});

test("every word the page and the boards say has its 中文 and 日本語", () => {
  const words = (src) => new Set([...src.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]));
  const check = (table, said, where) => {
    assert.ok(said.size > 10);
    for (const name of ["zh", "ja"]) {
      const part = table.slice(table.indexOf(`const ${name} = {`), table.indexOf("};", table.indexOf(`const ${name} = {`)));
      const keys = new Set([...part.matchAll(/"((?:[^"\\]|\\.)*)":/g)].map((m) => m[1]));
      assert.deepEqual([...said].filter((s) => !keys.has(s)), [], `${where}: missing in ${name}`);
      assert.deepEqual([...keys].filter((s) => !said.has(s)), [], `${where}: unused in ${name}`);
    }
  };
  // The page also says the rows' names and the names of the boards every game has.
  const page = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  check(page, new Set([...words(page), ...ROWS, "Palette", "Tuning"]), "page");
  const dir = path.join(scripts, "board");
  const boards = fs.readdirSync(dir).filter((f) => f.endsWith(".mjs")).map((f) => fs.readFileSync(path.join(dir, f), "utf8"));
  check(fs.readFileSync(path.join(dir, "board.mjs"), "utf8"), words(boards.join("\n")), "boards");
});

test("nothing of the person who made it is in what is given out", () => {
  const skill = path.join(scripts, "..");
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  for (const f of walk(skill)) assert.doesNotMatch(fs.readFileSync(f, "utf8"), /\/Users\/|\/home\/[a-z]/, f);
});
