// Running a game from its files, the same in the page and in Node: what game.json says, the
// files a game is given, a run that keeps its inputs (so it can go back and be done again
// under other numbers), and the boards a game is shown as. Nothing here touches a screen or
// a disk: whoever calls says how to read a file and load a module.

const str = (v, max = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
/** A path inside the folder as game.json may write it. */
export function pathOk(rel) {
  if (typeof rel !== "string" || !rel || rel.length > 400 || rel.includes("\0") || rel.includes("\\") || rel.startsWith("/")) return false;
  return !rel.split("/").some((s) => s === "" || s === "." || s === ".." || s.startsWith("."));
}

/**
 * game.json made safe to use, and what is wrong with it: {game, problems: [text]}.
 * `game` keeps every field the file has (a game may add its own); the ones named here are checked.
 */
export function normalizeGame(raw) {
  const problems = [];
  const v = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  if (v !== raw) problems.push("it is not a JSON object");
  const game = { ...v };
  game.title = str(v.title);
  if (!game.title) problems.push("`title` is missing: the game's name");
  const size = Array.isArray(v.size) && v.size.length === 2 && int(v.size[0], 16, 1024) && int(v.size[1], 16, 1024) ? v.size : null;
  if (!size) problems.push("`size` is [width, height] of the game's picture in its own pixels (16 to 1024), like [320, 180]");
  game.size = size ?? [320, 180];
  game.scale = int(v.scale, 1, 8) ?? 3;
  if (v.scale !== undefined && game.scale !== v.scale) problems.push("`scale` is a whole number from 1 to 8: screen pixels a pixel on the canvas");
  game.tick = int(v.tick, 1, 240) ?? 60;
  if (v.tick !== undefined && game.tick !== v.tick) problems.push("`tick` is how many steps a second, a whole number from 1 to 240");
  game.tile = int(v.tile, 1, 256) ?? 16;
  for (const key of ["rules", "draw"]) {
    game[key] = pathOk(v[key]) && /\.m?js$/.test(v[key]) ? v[key] : null;
    if (!game[key]) problems.push(`\`${key}\` is the path of a .js file in the folder (${key === "rules" ? "src/rules.js" : "src/draw.js"})`);
  }
  game.tuning = v.tuning === undefined ? "data/tuning.json" : pathOk(v.tuning) && v.tuning.endsWith(".json") ? v.tuning : null;
  if (!game.tuning) {
    problems.push("`tuning` is the path of a .json file in the folder");
    game.tuning = "data/tuning.json";
  }
  game.keys = {};
  if (v.keys !== undefined && (typeof v.keys !== "object" || !v.keys || Array.isArray(v.keys))) problems.push("`keys` is {name: [key codes]}, like {\"jump\": [\"Space\", \"KeyW\"]}");
  else
    for (const [name, codes] of Object.entries(v.keys ?? {})) {
      if (!/^[A-Za-z][\w-]{0,29}$/.test(name) || !Array.isArray(codes) || !codes.every((c) => typeof c === "string" && /^[A-Za-z0-9]{1,30}$/.test(c))) problems.push(`keys.${name}: a name (letters, digits, - and _) and a list of key codes (KeyboardEvent.code)`);
      else game.keys[name] = codes;
    }
  // The keys that are a move of the game (a throw, the end of a turn): going back and on in a
  // play goes by these. "tap" names a click. Not said: every change of what is held is one.
  game.moves = [];
  if (v.moves !== undefined && !Array.isArray(v.moves)) problems.push("`moves` is a list of names of `keys` (and \"tap\" for a click): the inputs that are a move of the game");
  for (const name of Array.isArray(v.moves) ? v.moves : []) {
    if (name !== "tap" && !(name in game.keys)) problems.push(`moves: ${JSON.stringify(name)} is not one of \`keys\` (${Object.keys(game.keys).join(", ") || "there are none"}) or "tap"`);
    else if (!game.moves.includes(name)) game.moves.push(name);
  }
  game.scenes = [];
  const seen = new Set();
  if (!Array.isArray(v.scenes) || v.scenes.length === 0) problems.push("`scenes` is a list with at least one {name, title?, level?}");
  for (const [i, s] of (Array.isArray(v.scenes) ? v.scenes : []).slice(0, 200).entries()) {
    const name = s && typeof s === "object" ? str(s.name, 60) : null;
    if (!name || /[\s:/\\?#&]/.test(name)) problems.push(`scenes[${i}].name: a short name without spaces, : / ? # or &`);
    else if (seen.has(name)) problems.push(`scenes[${i}]: the name ${name} is used twice`);
    else if (s.level !== undefined && !pathOk(s.level)) problems.push(`scenes[${i}].level is a path in the folder`);
    else {
      seen.add(name);
      game.scenes.push({ ...s, name, title: str(s.title) ?? name, level: s.level ?? null });
    }
  }
  game.palette = v.palette === undefined ? null : pathOk(v.palette) ? v.palette : null;
  if (v.palette !== undefined && !game.palette) problems.push("`palette` is a path in the folder (art/palette.txt)");
  game.font = v.font === undefined ? null : pathOk(v.font) ? v.font : null;
  if (v.font !== undefined && !game.font) problems.push("`font` is a path in the folder (art/font.hex: the `font` command writes it)");
  for (const key of ["art", "data", "docs"]) {
    const list = v[key] === undefined ? [] : Array.isArray(v[key]) ? v[key] : null;
    if (!list) problems.push(`\`${key}\` is a list of paths in the folder`);
    game[key] = [];
    for (const p of (list ?? []).slice(0, 200)) {
      if (!pathOk(p)) problems.push(`${key}: ${JSON.stringify(p)} is not a path in the folder`);
      else if (!game[key].includes(p)) game[key].push(p);
    }
  }
  game.targets = Array.isArray(v.targets) ? v.targets.filter((t) => t && typeof t === "object").slice(0, 100) : [];
  if (v.targets !== undefined && !Array.isArray(v.targets)) problems.push("`targets` is a list");
  return { game, problems };
}

/** The files a game's rules and picture are given as text: the palette, the font, the art, the data and every scene's level. */
export function filesOf(game) {
  const out = [];
  const add = (p) => typeof p === "string" && p && !out.includes(p) && out.push(p);
  add(game.palette);
  add(game.font);
  game.art.filter((p) => !/\.(png|jpe?g|gif|webp)$/i.test(p)).forEach(add);
  game.data.forEach(add);
  for (const s of game.scenes) add(s.level);
  return out;
}

/** A game's tweaks made safe: {name: {value, min, max, step, unit, note}}, and what is wrong: [text]. */
export function readTweaks(tweaks) {
  const out = {};
  const problems = [];
  if (tweaks === undefined) return { tweaks: out, problems };
  if (!tweaks || typeof tweaks !== "object" || Array.isArray(tweaks)) return { tweaks: out, problems: ["`tweaks` is {name: {value, min, max, step}}"] };
  for (const [name, t] of Object.entries(tweaks)) {
    const n = (k) => (typeof t?.[k] === "number" && Number.isFinite(t[k]) ? t[k] : null);
    if (!/^[\w.-]{1,60}$/.test(name)) problems.push(`tweak ${JSON.stringify(name)}: a name is letters, digits, . - and _`);
    else if (n("value") === null || n("min") === null || n("max") === null || !(t.min < t.max)) problems.push(`tweak ${name}: needs numbers value, min and max (min below max)`);
    else out[name] = { value: t.value, min: t.min, max: t.max, step: n("step") > 0 ? t.step : (t.max - t.min) / 100, unit: str(t.unit, 20) ?? "", note: str(t.note, 200) ?? "" };
  }
  return { tweaks: out, problems };
}

/** The tuning in use: each tweak's own value, then what the tuning file says (its numbers). */
export function tuningOf(tweaks, file) {
  const out = {};
  for (const [name, t] of Object.entries(tweaks)) out[name] = t.value;
  for (const [name, v] of Object.entries(file && typeof file === "object" ? file : {})) if (typeof v === "number" && Number.isFinite(v)) out[name] = v;
  return out;
}

/**
 * A game read once. env: {read(path) → its text, load(path) → its module}, both promises.
 * → {game, rules, picture, files, tweaks, fileTuning, tuning, problems}.
 */
export async function loadGame(game, env) {
  const [rules, picture] = await Promise.all([env.load(game.rules), env.load(game.draw)]);
  const files = {};
  await Promise.all(filesOf(game).map(async (p) => (files[p] = await env.read(p))));
  let fileTuning = {};
  try {
    fileTuning = JSON.parse(await env.read(game.tuning));
  } catch {
    // No tuning file yet: every tweak at its own value.
  }
  const { tweaks, problems } = readTweaks(rules.tweaks);
  return { game, rules, picture, files, tweaks, fileTuning, tuning: tuningOf(tweaks, fileTuning), problems };
}

/** A scene of a loaded game, ready to run: {scene, world}. The first scene when no name is given. */
export function openScene(g, name) {
  const scene = name == null ? g.game.scenes[0] : g.game.scenes.find((s) => s.name === name);
  if (!scene) throw new Error(`no scene ${name}: the scenes are ${g.game.scenes.map((s) => s.name).join(", ")}`);
  return { scene, world: g.rules.load(g.files, scene, g.game) };
}

/** A data file's rows: [[key, row]…] when it is a list or an object of objects (a row a thing), or null. */
export function rowsOf(text) {
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);
  const rows = Array.isArray(data) ? data.map((v, i) => [String(v?.id ?? v?.name ?? i), v]) : isObject(data) ? Object.entries(data) : null;
  return rows && rows.length && rows.every(([, v]) => isObject(v)) ? rows : null;
}

/** The art a game's picture is drawn with, read once. */
export const artOf = (g) => (g.picture.prepare ? g.picture.prepare(g.files, g.game) : null);

// A tick's input is kept as one short text: the names held, in order, joined by "+"
// ("jump+right", "" for nothing); an input that is more than names held is its JSON.
export function encodeInput(input) {
  if (!input || typeof input !== "object") return "";
  const keys = Object.keys(input).filter((k) => input[k] !== false && input[k] != null).sort();
  if (keys.every((k) => input[k] === true && !k.includes("+") && k[0] !== "{")) return keys.join("+");
  return JSON.stringify(Object.fromEntries(keys.map((k) => [k, input[k]])));
}
export function decodeInput(key) {
  if (!key) return {};
  if (key[0] === "{") return JSON.parse(key);
  return Object.fromEntries(key.split("+").map((k) => [k, true]));
}
/** ["a", "a", "b"] → [[2, "a"], [1, "b"]], and back. */
export function pack(list) {
  const out = [];
  for (const k of list) {
    if (out.length && out[out.length - 1][1] === k) out[out.length - 1][0]++;
    else out.push([1, k]);
  }
  return out;
}
export function unpack(runs) {
  const out = [];
  for (const [n, k] of Array.isArray(runs) ? runs : []) {
    if (!Number.isInteger(n) || n < 0 || typeof k !== "string" || out.length + n > 2_000_000) throw new Error("not a replay's inputs");
    for (let i = 0; i < n; i++) out.push(k);
  }
  return out;
}

const SNAP_EVERY = 60;
const copy = (v) => JSON.parse(JSON.stringify(v));

/**
 * A run of a scene: the state, stepped by inputs that are kept. `tick` is how many steps the
 * state has had; `inputs` may be longer (the rest is what comes next when replayed).
 */
export class Run {
  /** light: a run that is only counted (no path kept, no way back but from the start). */
  constructor(g, scene, world, { seed = 1, tuning = g.tuning, light = false } = {}) {
    Object.assign(this, { g, scene, world, seed, tuning: { ...tuning }, inputs: [], light });
    this.reset();
  }

  /** Back to the start; the inputs stay. */
  reset() {
    this.state = this.g.rules.init(this.world, this.tuning, this.seed);
    this.tick = 0;
    this.events = [];
    this.trail = [];
    this.snaps = new Map([[0, JSON.stringify(this.state)]]);
    return this;
  }

  /** The thing the run follows (the one marked `main`): its box, or null. */
  main() {
    const t = this.g.rules.things?.(this.state, this.world)?.find((x) => x.main);
    return t ? t.box : null;
  }

  apply(key) {
    const events = this.g.rules.step(this.state, decodeInput(key), this.world, this.tuning);
    this.tick++;
    if (this.light) return;
    for (const e of Array.isArray(events) ? events : []) this.events.push(typeof e === "string" ? { tick: this.tick, what: e } : { tick: this.tick, ...e });
    const box = this.main();
    this.trail[this.tick - 1] = box ? [box[0] + box[2] / 2, box[1] + box[3] / 2] : null;
    if (this.tick % SNAP_EVERY === 0) this.snaps.set(this.tick, JSON.stringify(this.state));
  }

  /** One step with a new input: what was kept after this tick is dropped when it differs. */
  step(input) {
    const key = typeof input === "string" ? input : encodeInput(input);
    if (this.tick < this.inputs.length && this.inputs[this.tick] !== key) this.cut();
    if (this.tick === this.inputs.length) this.inputs.push(key);
    this.apply(key);
  }

  /** One step with the input kept for this tick: false when there is none left. */
  next() {
    if (this.tick >= this.inputs.length) return false;
    this.apply(this.inputs[this.tick]);
    return true;
  }

  /** Forgets everything after the tick the state is at. */
  cut() {
    this.inputs.length = this.tick;
    this.trail.length = this.tick;
    for (const t of [...this.snaps.keys()]) if (t > this.tick) this.snaps.delete(t);
  }

  /** The state as it was after `tick` steps of the kept inputs. */
  seek(tick) {
    const to = Math.max(0, Math.min(Math.floor(tick), this.inputs.length));
    if (to < this.tick) {
      let from = 0;
      for (const t of this.snaps.keys()) if (t <= to && t > from) from = t;
      this.state = JSON.parse(this.snaps.get(from));
      this.tick = from;
      this.events = this.events.filter((e) => e.tick <= from);
    }
    while (this.tick < to) this.apply(this.inputs[this.tick]);
    return this;
  }

  /** The same inputs from the start again (after the tuning, the level or the rules changed), up to where it was. */
  again({ tuning, world } = {}) {
    const at = this.tick;
    if (tuning) this.tuning = { ...tuning };
    if (world) this.world = world;
    const before = this.trail.slice();
    this.reset();
    while (this.next());
    this.seek(at);
    return before;
  }

  /** What `status` says, or nothing. */
  status() {
    return this.g.rules.status?.(this.state, this.world) ?? null;
  }

  /** The run as a file: enough to do it again. */
  toReplay() {
    return { tome: "replay", version: 1, scene: this.scene.name, seed: this.seed, at: this.tick, ticks: this.inputs.length, inputs: pack(this.inputs) };
  }

  /** Takes a replay's seed and inputs (not played yet: `seek` plays it). */
  take(replay) {
    this.seed = Number.isFinite(replay?.seed) ? replay.seed : 1;
    this.inputs = unpack(replay?.inputs);
    return this.reset();
  }
}

/** Whether two states are the same data. */
export const sameState = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const copyState = copy;

// ---- the boards a game is shown as ----
//
// A row for each kind of thing: what is played, the levels as written, the art, the numbers,
// tables and notes, and what was counted (the kept results of bots' runs, `runs/*.json`).
// A board's id says what it shows ("play:1-1", "art:art/hero.sprite", "sim:runs/act-1-greedy.json").

const GAP = 80;
const ROW_GAP = 240;
export const ROWS = ["Play", "Levels", "Art", "Numbers, tables and notes", "Simulations"];

/** {boards: [{id, kind, title, file, scene, x, y, w, h, row}], notes: [{id, x, y, text, kind}]}. runs: the kept results' files. */
export function boardsOf(game, { runs = [] } = {}) {
  const rows = [[], [], [], [], []];
  const [w, h] = [game.size[0] * game.scale, game.size[1] * game.scale];
  for (const s of game.scenes) rows[0].push({ id: `play:${s.name}`, kind: "play", scene: s.name, title: s.title, file: s.level, w, h });
  for (const s of game.scenes) if (s.level) rows[1].push({ id: `level:${s.name}`, kind: "level", scene: s.name, title: s.title, file: s.level, w: 1280, h: 460 });
  if (game.palette) rows[2].push({ id: "palette", kind: "palette", title: "Palette", file: game.palette, w: 420, h: 460 });
  for (const p of game.art) rows[2].push({ id: `art:${p}`, kind: "art", title: p.split("/").pop().replace(/\.[^.]+$/, ""), file: p, w: 760, h: 460 });
  rows[3].push({ id: "tuning", kind: "tuning", title: "Tuning", file: game.tuning, w: 460, h: 560 });
  for (const p of game.data) rows[3].push({ id: `table:${p}`, kind: "table", title: p.split("/").pop().replace(/\.[^.]+$/, ""), file: p, w: 760, h: 560 });
  for (const p of game.docs) rows[3].push({ id: `doc:${p}`, kind: "doc", title: p.split("/").pop(), file: p, w: 760, h: 560 });
  for (const p of runs) rows[4].push({ id: `sim:${p}`, kind: "sim", title: p.split("/").pop().replace(/\.[^.]+$/, ""), file: p, w: 860, h: 640 });
  const boards = [];
  const notes = [];
  let y = 0;
  rows.forEach((row, i) => {
    if (row.length === 0) return;
    notes.push({ id: `row-${i}`, x: 0, y: y - 170, text: ROWS[i], kind: "title" });
    let x = 0;
    for (const b of row) {
      boards.push({ ...b, x, y, row: i });
      x += b.w + GAP;
    }
    y += Math.max(...row.map((b) => b.h)) + ROW_GAP;
  });
  return { boards, notes };
}
