// What is wrong with a game's folder, found by reading its files and by running it a little:
// game.json and the files it names, the art and levels as text, what the code imports and
// may not touch, what the rules and the picture export, and whether the same keys give the
// same game twice.
import fs from "node:fs";
import path from "node:path";
import { inside, isFile, readGame, readJson, relParts } from "./folder.mjs";
import { parseLevel, parsePalette, parseSprite } from "./formats.mjs";
import { artOf, encodeInput, filesOf, openScene, readTweaks, rowsOf, Run } from "./run.mjs";
import { fontProblems } from "./font.mjs";
import { load } from "./sim.mjs";

/** An engine module's first line: `// engine/<name>.js · v<n> · <rules | draw | web>`. */
export const HEADER = /^\/\/ engine\/([A-Za-z][\w-]*)\.js · v(\d+) · (rules|draw|web)\s*$/;

const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
const NOT_PURE = /(?<![.\w$])(Math\.random|Date|performance|document|window|navigator|localStorage|sessionStorage|fetch|XMLHttpRequest|requestAnimationFrame|setTimeout|setInterval|process|require)\b/g;

/** What a module's text imports: the paths as written. */
export function importsOf(text) {
  const out = [];
  const body = stripComments(text);
  for (const m of body.matchAll(/(?:^|[\s;])(?:import|export)\s[^'"`;]*?\bfrom\s*["']([^"']+)["']|(?:^|[\s;])import\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g)) out.push(m[1] ?? m[2] ?? m[3]);
  return [...new Set(out)];
}

/** What the rules and the picture may not touch, found in a module's text: the names. */
export function impure(text) {
  return [...new Set([...stripComments(text).matchAll(NOT_PURE)].map((m) => m[1]))];
}

/** Every file a module reaches by its imports (itself first): {files: [rel], problems}. */
export function closure(root, entry) {
  const files = [];
  const problems = [];
  const go = (rel, from) => {
    if (files.includes(rel)) return;
    const real = inside(root, rel);
    if (!real) return void problems.push({ file: from ?? rel, problem: from ? `it imports ${rel}, and there is no such file in the folder` : "there is no such file" });
    files.push(rel);
    for (const spec of importsOf(fs.readFileSync(real, "utf8"))) {
      if (!spec.startsWith("./") && !spec.startsWith("../")) {
        problems.push({ file: rel, problem: `it imports ${JSON.stringify(spec)}: a game's code imports only its own files, by a path that starts ./ or ../` });
        continue;
      }
      const to = path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec));
      if (to.startsWith("..") || !relParts(to)) problems.push({ file: rel, problem: `it imports ${spec}, which is outside the game's folder` });
      else go(to, rel);
    }
  };
  go(entry, null);
  return { files, problems };
}

function sideOf(root, rel) {
  const m = rel.match(/^engine\/[^/]+\.js$/) ? fs.readFileSync(path.join(root, rel), "utf8").split("\n", 1)[0].match(HEADER) : null;
  return m ? m[3] : null;
}

/** Everything `check` reports: [{file, problem}]. */
export async function checkGame(root) {
  const { game, problems: found, bytes } = readGame(root);
  const problems = [...found];
  const bad = (file, problem) => problems.push({ file, problem });
  if (bytes === null) return problems;

  // The files game.json names.
  const pkg = readJson(path.join(root, "package.json"));
  if (pkg?.type !== "module") bad("package.json", 'it has to say {"type": "module"}: the game\'s .js files are modules, and Node reads them as such only then');
  for (const p of [game.rules, game.draw, game.palette, game.font, ...game.art, ...game.data, ...game.docs, ...game.scenes.map((s) => s.level)]) if (p && !inside(root, p)) bad(p, p === game.font ? "game.json names it as the font, and there is no such file: the `font` command writes it" : "game.json names it, and there is no such file");

  // The art and the levels, as text.
  const palReal = game.palette ? inside(root, game.palette) : null;
  const palette = palReal ? parsePalette(fs.readFileSync(palReal, "utf8")) : null;
  for (const p of palette?.problems ?? []) bad(`${game.palette}:${p.line}`, p.problem);
  const frames = new Set();
  for (const rel of game.art.filter((p) => p.endsWith(".sprite"))) {
    const real = inside(root, rel);
    if (!real) continue;
    if (!palette) bad(rel, "a .sprite file needs a palette: name it in game.json (`palette`)");
    const sheet = parseSprite(fs.readFileSync(real, "utf8"), palette);
    for (const p of sheet.problems.slice(0, 20)) bad(`${rel}:${p.line}`, p.problem);
    frames.add(path.basename(rel, ".sprite"));
    for (const name of sheet.order) frames.add(name);
    for (const name of Object.keys(sheet.anims)) frames.add(name);
  }
  for (const s of game.scenes) {
    const real = s.level ? inside(root, s.level) : null;
    if (!real) continue;
    const lv = parseLevel(fs.readFileSync(real, "utf8"));
    for (const p of lv.problems.slice(0, 20)) bad(`${s.level}:${p.line}`, p.problem);
    for (const leg of Object.values(lv.legend)) if (frames.size && !frames.has(leg.sprite)) bad(`${s.level}:${leg.line}`, `the legend draws \`${leg.ch}\` with ${leg.sprite}: no sheet, frame or animation of that name in the art`);
  }
  const tuneReal = inside(root, game.tuning);
  const tuning = tuneReal ? readJson(tuneReal) : null;
  if (tuneReal && (!tuning || typeof tuning !== "object" || Array.isArray(tuning))) bad(game.tuning, "it is not a JSON object of numbers");
  else for (const [k, v] of Object.entries(tuning ?? {})) if (typeof v !== "number" || !Number.isFinite(v)) bad(game.tuning, `\`${k}\` is not a number`);

  // What the code imports, and what the rules and the picture may not touch.
  for (const [key, allowed] of [["rules", ["rules"]], ["draw", ["rules", "draw"]]]) {
    if (!game[key] || !inside(root, game[key])) continue;
    const c = closure(root, game[key]);
    problems.push(...c.problems);
    for (const rel of c.files) {
      const text = fs.readFileSync(path.join(root, rel), "utf8");
      const names = impure(text);
      if (names.length) bad(rel, `${key === "rules" ? "the rules reach" : "the picture reaches"} it, and it uses ${names.join(", ")}: ${key === "rules" ? "rules take everything from the state, the input and the tuning (random numbers from a seed in the state)" : "a picture is drawn from the state alone, into the frame it is given"}`);
      const side = sideOf(root, rel);
      if (side && !allowed.includes(side)) bad(rel, `it is a ${side} module, and ${game[key]} reaches it: ${key === "rules" ? "rules import only rules modules" : "the picture imports rules and draw modules, never web ones"}`);
    }
  }
  for (const f of fs.existsSync(path.join(root, "engine")) ? fs.readdirSync(path.join(root, "engine")).filter((n) => n.endsWith(".js")).sort() : []) {
    const first = fs.readFileSync(path.join(root, "engine", f), "utf8").split("\n", 1)[0];
    const m = first.match(HEADER);
    if (!m) bad(`engine/${f}`, `its first line is \`// engine/${f} · v1 · rules\` (or draw, or web): the module's name, version and side`);
    else if (`${m[1]}.js` !== f) bad(`engine/${f}`, `its first line names engine/${m[1]}.js`);
  }
  if (problems.length) return problems;

  // What the code exports, and a short run of every scene, twice.
  let g;
  try {
    g = await load(root);
  } catch (e) {
    bad(game.rules, `it could not be loaded: ${e.message}`);
    return problems;
  }
  for (const name of ["things"]) if (typeof g.rules[name] !== "function") bad(game.rules, `it does not export ${name}(state, world): what the person can point at`);
  for (const name of ["prepare", "draw"]) if (typeof g.picture[name] !== "function") bad(game.draw, `it does not export ${name}()`);
  for (const p of readTweaks(g.rules.tweaks).problems) bad(game.rules, p);
  for (const k of Object.keys(tuning ?? {})) if (!(k in g.tweaks)) bad(game.tuning, `\`${k}\` is not one of the rules' tweaks (${Object.keys(g.tweaks).join(", ") || "there are none"})`);
  for (const p of filesOf(game)) if (!(p in g.files)) bad(p, "it could not be read");
  problems.push(...fontProblems(root, game));
  if (problems.length) return problems;

  // A player with no plan: keys held at random, and now and then a click on one of the
  // things that can be clicked. What it did is kept, to be done again exactly.
  const names = Object.keys(game.keys);
  let seed = 12345;
  const roll = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff);
  function playAtRandom(run, world) {
    const script = [];
    let held = {};
    for (let i = 0; i < 240; i++) {
      if (i % 7 === 0) {
        held = {};
        for (const n of names) if (roll() % 3 === 0) held[n] = true;
      }
      const input = { ...held };
      if (i % 5 === 2) {
        const can = (g.rules.things(run.state, world) ?? []).filter((t) => t?.tap && typeof t.id === "string");
        if (can.length) input.tap = can[roll() % can.length].id;
      }
      script.push(encodeInput(input));
      run.step(script[i]);
    }
    return script;
  }
  let art = null;
  try {
    art = artOf(g);
  } catch (e) {
    bad(game.draw, `prepare() failed: ${e.message}`);
  }
  for (const sc of game.scenes) {
    const where = `${game.rules} (scene ${sc.name})`;
    try {
      const s = openScene(g, sc.name);
      const a = new Run(g, s.scene, s.world, { seed: 7 });
      const script = playAtRandom(a, s.world);
      const b = new Run(g, s.scene, s.world, { seed: 7 });
      for (const [i, k] of script.entries()) {
        if (i === 120) b.state = JSON.parse(JSON.stringify(b.state));
        b.step(k);
      }
      if (JSON.stringify(a.state) !== JSON.stringify(b.state)) bad(where, "the same keys gave another game the second time: the state has to be plain data (numbers, text, lists, objects) that holds everything a step needs, and a step may use nothing else that changes");
      const things = g.rules.things(a.state, s.world);
      if (!Array.isArray(things)) bad(where, "things() does not give a list");
      else {
        const ids = new Set();
        for (const t of things) {
          if (typeof t?.id !== "string" || !Array.isArray(t.box) || t.box.length !== 4 || !t.box.every((v) => typeof v === "number" && Number.isFinite(v))) bad(where, `things(): ${JSON.stringify(t)?.slice(0, 120)} needs an id and a box [x, y, w, h]`);
          else if (ids.has(t.id)) bad(where, `things(): the id ${t.id} is used twice`);
          else ids.add(t.id);
        }
      }
      if (art !== null && typeof g.picture.draw === "function") {
        const frame = { w: game.size[0], h: game.size[1], data: new Uint8ClampedArray(game.size[0] * game.size[1] * 4) };
        const before = JSON.stringify(a.state);
        g.picture.draw(frame, a.state, s.world, art, g.picture.view?.(a.state, s.world, game.size) ?? [0, 0], {});
        if (JSON.stringify(a.state) !== before) bad(`${game.draw} (scene ${sc.name})`, "draw() changed the state: the picture only reads it");
        if (!frame.data.some((v, i) => i % 4 === 3 && v > 0)) bad(`${game.draw} (scene ${sc.name})`, "draw() left the frame empty");
      }
    } catch (e) {
      bad(where, `a run of 240 ticks failed: ${e.message}`);
    }
  }
  // The faces: a row of a data file drawn as a picture (a card as the hand shows it).
  for (const [rel, face] of Object.entries(art !== null && g.picture.faces && typeof g.picture.faces === "object" ? g.picture.faces : {})) {
    const where = `${game.draw} (faces of ${rel})`;
    if (!game.data.includes(rel)) bad(where, "game.json's `data` does not name that file");
    else if (!Array.isArray(face?.size) || typeof face.draw !== "function") bad(where, "a face is {size: [w, h], draw(frame, row, art, key)}");
    else
      try {
        for (const [key, row] of (rowsOf(g.files[rel]) ?? []).slice(0, 400)) {
          const frame = { w: face.size[0], h: face.size[1], data: new Uint8ClampedArray(face.size[0] * face.size[1] * 4) };
          face.draw(frame, row, art, key);
          if (!frame.data.some((v, i) => i % 4 === 3 && v > 0)) bad(where, `the face of ${key} is empty`);
        }
      } catch (e) {
        bad(where, `drawing a face failed: ${e.message}`);
      }
  }
  for (const t of game.targets) if (typeof t.bot === "string" && !isFile(path.join(root, "bots", `${t.bot}.js`))) bad("game.json", `a target names the bot ${t.bot}, and there is no bots/${t.bot}.js`);
  return problems;
}
