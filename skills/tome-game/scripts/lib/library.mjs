// The person's own library: the engine (modules a game copies into its own engine/ folder)
// and the templates (games to start a new one from). It is a folder of theirs, outside the
// skill, that grows with every game: what a game changed or grew goes back with `promote`,
// a finished game is kept as a template with `template save`. What the skill brings (the
// factory) is put there once and is theirs from then on.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HEADER, importsOf, impure } from "./check.mjs";
import { atomicWrite, isDir, isFile, readGame, readJson, shortHash } from "./folder.mjs";
import { writeFont } from "./font.mjs";

const here = path.dirname(fs.realpathSync(fileURLToPath(import.meta.url)));
export const FACTORY = path.resolve(here, "../../factory");
const NAME = /^[A-Za-z][\w-]{0,39}$/;

export function homeDir() {
  return process.env.TOME_GAME_HOME || path.join(os.homedir(), ".tome-game");
}
const configFile = () => path.join(homeDir(), "config.json");

/** Where the library is: $TOME_GAME_LIBRARY, what `library <folder>` set, or ~/tome-game-library. */
export function libraryPath() {
  return path.resolve(process.env.TOME_GAME_LIBRARY || readJson(configFile())?.library || path.join(os.homedir(), "tome-game-library"));
}
export function setLibrary(dir) {
  const root = path.resolve(dir);
  atomicWrite(configFile(), Buffer.from(JSON.stringify({ ...(readJson(configFile()) ?? {}), library: root }, null, 2) + "\n"));
  return root;
}

function copyDir(from, to, skip = () => false) {
  fs.mkdirSync(to, { recursive: true });
  for (const d of fs.readdirSync(from, { withFileTypes: true })) {
    if (d.name.startsWith(".") || d.name === "node_modules" || skip(d.name)) continue;
    const [a, b] = [path.join(from, d.name), path.join(to, d.name)];
    if (d.isDirectory()) copyDir(a, b);
    else if (d.isFile()) fs.copyFileSync(a, b);
  }
}

// ---- modules ----

/** A module's file as its text says: {name, version, side, about, needs, exports, tweaks, hash, text}, or {name, problem}. */
export function moduleInfo(file) {
  const name = path.basename(file, ".js");
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return { name, problem: "no such file" };
  }
  const lines = text.split("\n");
  const m = lines[0].match(HEADER);
  const about = [];
  for (const l of lines.slice(1)) {
    if (!l.startsWith("//")) break;
    about.push(l.replace(/^\/\/ ?/, ""));
  }
  return {
    name,
    version: m ? Number(m[2]) : null,
    side: m ? m[3] : null,
    about: about.join(" ").replace(/\s+/g, " ").trim().split(/(?<=\.)\s/)[0] ?? "",
    needs: importsOf(text).map((s) => s.match(/^\.\/([A-Za-z][\w-]*)\.js$/)?.[1]).filter(Boolean),
    imports: importsOf(text),
    exports: [...text.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/gm)].map((x) => x[1]),
    hash: shortHash(text),
    text,
    ...(m && m[1] === name ? {} : { problem: `its first line is \`// engine/${name}.js · v1 · rules\` (or draw, or web)` }),
  };
}

/** The modules in an engine folder: [info], by name. */
export function listEngine(dir) {
  if (!isDir(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith(".js") && NAME.test(f.slice(0, -3))).sort().map((f) => moduleInfo(path.join(dir, f)));
}

const manifestFile = (game) => path.join(game, "engine", "engine.json");
const readManifest = (game) => readJson(manifestFile(game))?.modules ?? {};
function writeManifest(game, modules) {
  const sorted = Object.fromEntries(Object.keys(modules).sort().map((k) => [k, modules[k]]));
  fs.mkdirSync(path.join(game, "engine"), { recursive: true });
  fs.writeFileSync(manifestFile(game), JSON.stringify({ note: "The engine modules this game copied from the library, as they were when copied. `engine status` compares.", modules: sorted }, null, 2) + "\n");
}

/**
 * A game's engine/ beside the library's: [{name, state, version, library, side}]. state:
 * "same"; "behind" (the library's is newer, the game's is as copied); "changed" (the game
 * changed its copy); "diverged" (both changed); "new" (not in the library); "missing".
 */
export function engineStatus(game, lib) {
  const mine = new Map(listEngine(path.join(game, "engine")).map((m) => [m.name, m]));
  const theirs = new Map(listEngine(path.join(lib, "engine")).map((m) => [m.name, m]));
  const manifest = readManifest(game);
  const out = [];
  for (const name of [...new Set([...mine.keys(), ...Object.keys(manifest)])].sort()) {
    const g = mine.get(name);
    const l = theirs.get(name);
    const rec = manifest[name];
    let state;
    if (!g) state = "missing";
    else if (!l) state = "new";
    else if (g.text === l.text) state = "same";
    else if (rec?.hash === g.hash) state = "behind";
    else if (rec?.hash === l.hash) state = "changed";
    else state = "diverged";
    out.push({ name, state, version: g?.version ?? null, library: l?.version ?? null, side: g?.side ?? l?.side ?? null, ...(g?.problem ? { problem: g.problem } : {}) });
  }
  return out;
}

/** The names with everything they need, as the library says. */
function withNeeds(lib, names) {
  const theirs = new Map(listEngine(path.join(lib, "engine")).map((m) => [m.name, m]));
  const out = [];
  const go = (n) => {
    if (out.includes(n)) return;
    if (!theirs.has(n)) throw new Error(`the library has no module ${n} (it has: ${[...theirs.keys()].join(", ") || "none"})`);
    out.push(n);
    theirs.get(n).needs.forEach(go);
  };
  names.forEach(go);
  return out;
}

/**
 * Copies modules from the library into the game. No names: every module that is behind.
 * Named: those and what they need, new to the game or behind. A copy the game changed stays
 * unless `force`. → {pulled: [{name, version}], kept: [{name, why}]}.
 */
export function enginePull(game, lib, names = [], { force = false } = {}) {
  const status = new Map(engineStatus(game, lib).map((s) => [s.name, s]));
  const want = names.length ? withNeeds(lib, names) : [...status.values()].filter((s) => s.state === "behind").map((s) => s.name);
  const manifest = readManifest(game);
  const pulled = [];
  const kept = [];
  for (const name of want) {
    const st = status.get(name)?.state ?? "absent";
    if (st === "same") {
      const m = moduleInfo(path.join(lib, "engine", `${name}.js`));
      manifest[name] = { version: m.version, hash: m.hash };
      continue;
    }
    if ((st === "changed" || st === "diverged") && !force) {
      kept.push({ name, why: `the game changed its copy (${st}): promote it, or pull with --force to lose the change` });
      continue;
    }
    const m = moduleInfo(path.join(lib, "engine", `${name}.js`));
    fs.mkdirSync(path.join(game, "engine"), { recursive: true });
    fs.writeFileSync(path.join(game, "engine", `${name}.js`), m.text);
    manifest[name] = { version: m.version, hash: m.hash };
    pulled.push({ name, version: m.version });
  }
  writeManifest(game, manifest);
  return { pulled, kept };
}

/**
 * Puts modules of the game's engine/ into the library: one the game changed becomes the
 * library's next version, one the game grew becomes a new module. side: for a new module
 * whose first line does not say it. → {promoted: [{name, version, was}]}.
 */
export function enginePromote(game, lib, names, { side = null, force = false } = {}) {
  if (names.length === 0) throw new Error("promote needs the modules' names (`engine status` shows which are changed or new)");
  const status = new Map(engineStatus(game, lib).map((s) => [s.name, s]));
  const manifest = readManifest(game);
  const plan = [];
  for (const name of names) {
    if (!NAME.test(name)) throw new Error(`${name}: a module's name is letters, digits, - and _`);
    const file = path.join(game, "engine", `${name}.js`);
    if (!isFile(file)) throw new Error(`no engine/${name}.js in the game: a module to promote is a file of the game's engine/ folder (move it there from src/ first, and import it from there)`);
    const st = status.get(name)?.state;
    if (st === "same") continue;
    if (st === "behind") throw new Error(`${name}: the library's is newer and the game's copy is unchanged: there is nothing to promote (\`engine pull\` takes the new one)`);
    if (st === "diverged" && !force) throw new Error(`${name}: the library's changed too since the game copied it. Read both (the library's is ${path.join(lib, "engine", `${name}.js`)}), bring what the library gained into the game's copy, then promote with --force`);
    let text = fs.readFileSync(file, "utf8");
    let head = text.split("\n", 1)[0].match(HEADER);
    if (!head) {
      if (!["rules", "draw", "web"].includes(side)) throw new Error(`${name}: its first line does not say its side. Pass --side rules (it is pure: state in, state out), --side draw (it paints a frame from a state) or --side web (it touches the browser)`);
      text = `// engine/${name}.js · v1 · ${side}\n${text}`;
      head = text.split("\n", 1)[0].match(HEADER);
    }
    if (head[1] !== name) throw new Error(`${name}: its first line names engine/${head[1]}.js`);
    if (head[3] !== "web") {
      const names2 = impure(text);
      if (names2.length) throw new Error(`${name}: a ${head[3]} module may not use ${names2.join(", ")}`);
    }
    for (const spec of importsOf(text)) {
      const need = spec.match(/^\.\/([A-Za-z][\w-]*)\.js$/)?.[1];
      if (!need) throw new Error(`${name}: it imports ${spec}. A module of the engine imports only other modules of it, as ./<name>.js`);
      if (!isFile(path.join(lib, "engine", `${need}.js`)) && !names.includes(need)) throw new Error(`${name}: it needs ${need}, which the library does not have: promote ${need} with it`);
    }
    const was = status.get(name)?.library ?? null;
    const version = was === null ? Number(head[2]) : Math.max(was + 1, Number(head[2]));
    plan.push({ name, file, text: text.replace(/^.*$/m, `// engine/${name}.js · v${version} · ${head[3]}`), version, was });
  }
  fs.mkdirSync(path.join(lib, "engine"), { recursive: true });
  for (const p of plan) {
    fs.writeFileSync(p.file, p.text);
    fs.writeFileSync(path.join(lib, "engine", `${p.name}.js`), p.text);
    manifest[p.name] = { version: p.version, hash: shortHash(p.text) };
  }
  writeManifest(game, manifest);
  return { promoted: plan.map(({ name, version, was }) => ({ name, version, was })), library: path.join(lib, "engine") };
}

/** The engine modules a folder's own code (everything outside engine/) imports. */
function engineUsed(root) {
  const out = new Set();
  const go = (dir, depth) => {
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      if (d.name.startsWith(".") || d.name === "node_modules" || (depth === 0 && d.name === "engine")) continue;
      const p = path.join(dir, d.name);
      if (d.isDirectory()) depth < 3 && go(p, depth + 1);
      else if (/\.m?js$/.test(d.name)) for (const spec of importsOf(fs.readFileSync(p, "utf8"))) spec.match(/(?:^|\/)engine\/([A-Za-z][\w-]*)\.js$/) && out.add(RegExp.$1);
    }
  };
  go(root, 0);
  return [...out].sort();
}

// ---- the library itself ----

const README = `# My tome-game library

The engine and the templates the tome-game skill builds games from. This folder is yours:
the skill put its starting set here once and does not overwrite it.

- \`engine/\`: one file a module. A game copies the ones it uses into its own \`engine/\`
  folder; \`engine promote\` brings back what a game changed or grew.
- \`templates/\`: one folder a template, each a game that runs, with \`template.json\` (its
  name and what it is for) and \`RECIPE.md\` (how a game of this kind is designed).
  \`template save\` keeps a finished game as one.

Keep it in git: every promote and every saved template is then a commit you can go back from.
`;

/**
 * The library, made when it is not there, with what the factory has that it was never
 * offered: {root, added: ["engine/rng", "templates/platformer", …]}. What is there is never overwritten.
 */
export function ensureLibrary() {
  const root = libraryPath();
  fs.mkdirSync(path.join(root, "engine"), { recursive: true });
  fs.mkdirSync(path.join(root, "templates"), { recursive: true });
  const note = path.join(root, "library.json");
  const seen = new Set(readJson(note)?.factory ?? []);
  const added = [];
  const updated = [];
  // The earlier versions of the starter modules, by the hash of their text: a library that
  // still holds one of them unchanged takes the newer one. What the person changed stays.
  const past = readJson(path.join(FACTORY, "engine", "past.json")) ?? {};
  for (const m of listEngine(path.join(FACTORY, "engine"))) {
    const key = `engine/${m.name}`;
    const to = path.join(root, "engine", `${m.name}.js`);
    if (isFile(to) && Array.isArray(past[m.name]) && past[m.name].includes(shortHash(fs.readFileSync(to, "utf8")))) {
      fs.writeFileSync(to, m.text);
      updated.push(`${key} v${m.version}`);
    }
    if (seen.has(key)) continue;
    seen.add(key);
    if (isFile(to)) continue;
    fs.writeFileSync(to, m.text);
    added.push(key);
  }
  const from = path.join(FACTORY, "templates");
  for (const name of isDir(from) ? fs.readdirSync(from).filter((n) => isFile(path.join(from, n, "template.json"))).sort() : []) {
    const key = `templates/${name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const to = path.join(root, "templates", name);
    if (fs.existsSync(to)) continue;
    copyDir(path.join(from, name), to);
    // A template is a game that runs: its engine/ is filled from the library.
    enginePull(to, root, engineUsed(to));
    added.push(key);
  }
  if (added.length || !isFile(note)) fs.writeFileSync(note, JSON.stringify({ note: "What the tome-game skill has put here once (it does not put it again, or overwrite it).", factory: [...seen].sort() }, null, 2) + "\n");
  if (!isFile(path.join(root, "README.md"))) fs.writeFileSync(path.join(root, "README.md"), README);
  return { root, added, updated };
}

/** What the factory has that differs from the library's: ["engine/body", …] (the library's may be the person's change). */
export function factoryDiffers(root) {
  const out = [];
  for (const m of listEngine(path.join(FACTORY, "engine"))) {
    const mine = path.join(root, "engine", `${m.name}.js`);
    if (isFile(mine) && fs.readFileSync(mine, "utf8") !== m.text) out.push(`engine/${m.name}`);
  }
  return out;
}

// ---- templates ----

/** The templates: [{name, title, about, root, engine}]. */
export function listTemplates(lib) {
  const dir = path.join(lib, "templates");
  if (!isDir(dir)) return [];
  const out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const root = path.join(dir, name);
    const t = readJson(path.join(root, "template.json"));
    if (!t || !isFile(path.join(root, "game.json"))) continue;
    out.push({ name, title: typeof t.title === "string" ? t.title : name, about: typeof t.about === "string" ? t.about : "", root, recipe: isFile(path.join(root, "RECIPE.md")) ? path.join(root, "RECIPE.md") : null, engine: listEngine(path.join(root, "engine")).map((m) => m.name) });
  }
  return out;
}

/** Sets a game.json's title without writing the rest again. */
function retitle(file, title) {
  const text = fs.readFileSync(file, "utf8");
  const next = text.replace(/("title"\s*:\s*)"(?:[^"\\]|\\.)*"/, (_, k) => k + JSON.stringify(title));
  fs.writeFileSync(file, next);
}

/** A new game's folder from a template: {root, template, engine}. The folder must not be there, or be empty. */
export function newGame(lib, template, dest, { title = null } = {}) {
  const t = listTemplates(lib).find((x) => x.name === template);
  if (!t) throw new Error(`no template ${template} (there are: ${listTemplates(lib).map((x) => x.name).join(", ") || "none"})`);
  const root = path.resolve(dest);
  if (fs.existsSync(root) && (!isDir(root) || fs.readdirSync(root).some((n) => !n.startsWith(".")))) throw new Error(`${root} is already there and not empty`);
  copyDir(t.root, root, (name) => name === "template.json");
  const name = title ?? path.basename(root);
  retitle(path.join(root, "game.json"), name);
  const page = path.join(root, "index.html");
  if (isFile(page)) fs.writeFileSync(page, fs.readFileSync(page, "utf8").replace(/<title>[^<]*<\/title>/, `<title>${name.replace(/[<&]/g, "")}</title>`));
  // A title in another script than the template's: the game's font file takes its characters.
  const made = readGame(root).game;
  if (made.font && isFile(path.join(root, ...made.font.split("/")))) writeFont(root, made);
  return { root: fs.realpathSync(root), template: t.name, recipe: isFile(path.join(root, "RECIPE.md")) ? path.join(fs.realpathSync(root), "RECIPE.md") : null, engine: engineStatus(root, lib) };
}

/** Keeps a game as a template of the library: {name, root}. */
export function saveTemplate(lib, game, name, { title = null, about = null, replace = false } = {}) {
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(name ?? "")) throw new Error("--as <name>: a template's name is small letters, digits and -, like platformer or night-wood-style");
  if (!isFile(path.join(game, "RECIPE.md"))) throw new Error("the game has no RECIPE.md. Write it first: what a game made from this template is, what to settle first and in what order, the numbers to watch, the mistakes to avoid. It is what the next game starts from");
  const to = path.join(lib, "templates", name);
  const before = readJson(path.join(to, "template.json"));
  if (fs.existsSync(to)) {
    if (!replace) throw new Error(`the library already has a template ${name}: --replace writes it again`);
    fs.rmSync(to, { recursive: true });
  }
  // What was counted in this game (runs/) is this game's: a game made from the template counts its own.
  copyDir(game, to, (name) => name === "runs");
  const g = readGame(game).game;
  fs.writeFileSync(path.join(to, "template.json"), JSON.stringify({ name, title: title ?? before?.title ?? g.title, about: about ?? before?.about ?? "" }, null, 2) + "\n");
  return { name, root: to, engine: listEngine(path.join(to, "engine")).map((m) => m.name) };
}
