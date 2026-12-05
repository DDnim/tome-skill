// A game run without a screen, in this process: its rules stepped by a replay or by a bot,
// many times over, and a frame of it drawn into a PNG. This is what an agent looks and
// measures with before it answers.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { inside, playSignature, readGame, readJson, RUNS } from "./folder.mjs";
import { parsePalette, parseSprite } from "./formats.mjs";
import { encodePng } from "./png.mjs";
import { artOf, loadGame, openScene, rowsOf, Run } from "./run.mjs";
import { holds, measure, playRun, tally } from "./tally.mjs";

/** A game's folder loaded: {game, rules, picture, files, tweaks, tuning}. set: tweaks to use instead of the file's ({name: number}). */
export async function load(root, { set = {} } = {}) {
  const { game, problems } = readGame(root);
  if (problems.length) throw new Error(`game.json: ${problems[0].problem} (\`check\` lists everything)`);
  const real = (p) => inside(root, p) ?? fail(`${p}: no such file in the game's folder`);
  const g = await loadGame(game, {
    read: async (p) => fs.readFileSync(real(p), "utf8"),
    load: async (p) => import(`${pathToFileURL(real(p)).href}?t=${Math.floor(fs.statSync(real(p)).mtimeMs)}`),
  });
  for (const name of ["load", "init", "step"]) if (typeof g.rules[name] !== "function") fail(`${game.rules} does not export ${name}()`);
  for (const [k, v] of Object.entries(set)) {
    if (!(k in g.tweaks)) fail(`--set ${k}: no such tweak (there are: ${Object.keys(g.tweaks).join(", ") || "none"})`);
    g.tuning[k] = v;
  }
  return g;
}
function fail(message) {
  throw new Error(message);
}

const round = (v, n = 2) => (typeof v === "number" ? Math.round(v * 10 ** n) / 10 ** n : v);

function thingsOf(g, run) {
  return (g.rules.things?.(run.state, run.world) ?? []).map((t) => ({ id: t.id, kind: t.kind, box: t.box.map((v) => round(v, 1)), ...(t.placed ? { placed: t.placed } : {}), ...(t.from ? { from: t.from } : {}), ...(t.state ? { state: t.state } : {}) }));
}

/** A replay played from its start: what happened, tick by tick, and how it stands at the end. */
export async function simReplay(root, file, { until = null, scene = null, set = {} } = {}) {
  const g = await load(root, { set });
  let replay;
  try {
    replay = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    fail(`${file}: not a replay (${e.message})`);
  }
  const s = openScene(g, scene ?? replay.scene ?? null);
  const run = new Run(g, s.scene, s.world).take(replay);
  run.seek(until ?? run.inputs.length);
  const events = run.events.slice(0, 500);
  return {
    scene: s.scene.name,
    seed: run.seed,
    ticks: run.tick,
    seconds: round(run.tick / g.game.tick),
    ...(Number.isInteger(replay.at) ? { at: replay.at } : {}),
    status: run.status(),
    events,
    ...(run.events.length > events.length ? { more_events: run.events.length - events.length } : {}),
    end: thingsOf(g, run),
    ...(Object.keys(set).length ? { set } : {}),
  };
}

/** A bot's module: `start(world, tuning, seed, opts)` gives the function that plays a run. */
async function botOf(root, name) {
  if (!/^[\w-]{1,60}$/.test(name)) fail(`--bot ${name}: a bot's name is its file's, bots/<name>.js`);
  const real = inside(root, `bots/${name}.js`) ?? fail(`no bots/${name}.js in the game's folder`);
  const mod = await import(`${pathToFileURL(real).href}?t=${Math.floor(fs.statSync(real).mtimeMs)}`);
  if (typeof mod.start !== "function") fail(`bots/${name}.js does not export start(world, tuning, seed, opts)`);
  return mod;
}

/** Writes a counted result into the game's `runs/` folder; what was there before stays inside it as `before`. */
function keep(root, g, name, result) {
  const file = path.join(root, RUNS, `${name}.json`);
  const old = readJson(file);
  if (old && typeof old === "object") delete old.before;
  const value = { ...result, at: new Date().toISOString(), counted_under: playSignature(root, g.game), ...(old && old.tome === result.tome ? { before: old } : {}) };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 1)}\n`);
  return path.join(RUNS, `${name}.json`).split(path.sep).join("/");
}

/**
 * A bot playing a scene once for each seed (1 to seeds), each run until the game says it is
 * over or `limit` ticks: how many it won, how long they took, how the others ended, and when
 * the game's `status()` says them, the stages it got through and what the runs had.
 * out: a folder for the replay of one run won and one lost. keep: also written into the
 * game's `runs/<scene>-<bot>.json`, where the page shows it.
 */
export async function simBot(root, { bot, scene = null, seeds = 100, opts = {}, limit = null, set = {}, out = null, loaded = null, keep: kept = false }) {
  const g = loaded ?? (await load(root, { set }));
  const mod = await botOf(root, bot);
  const s = openScene(g, scene);
  const cap = limit ?? g.game.tick * 60;
  if (typeof g.rules.status !== "function") fail(`${g.game.rules} does not export status(): a bot's runs can not be counted without it`);
  const records = [];
  const replays = {};
  for (let seed = 1; seed <= seeds; seed++) {
    const { run, record } = playRun(g, s, mod, seed, opts, cap);
    records.push(record);
    const key = record.won ? "won" : "lost";
    if (out && !replays[key]) {
      replays[key] = path.join(out, `${bot}-${s.scene.name}-${key}.json`);
      fs.mkdirSync(out, { recursive: true });
      fs.writeFileSync(replays[key], JSON.stringify({ ...run.toReplay(), bot, opts }));
    }
  }
  const sum = tally(records, g.game.tick);
  const result = {
    tome: "sim",
    version: 1,
    scene: s.scene.name,
    bot,
    opts,
    seeds,
    limit: cap,
    ...sum,
    ...(sum.stages.length ? {} : { stages: undefined }),
    ...(sum.with.length ? {} : { with: undefined }),
    ...(Object.keys(set).length ? { set } : {}),
  };
  const file = kept ? keep(root, g, `${s.scene.name}-${bot}`, JSON.parse(JSON.stringify(result))) : null;
  return { ...result, ...(out ? { replays } : {}), ...(file ? { kept: file } : {}) };
}

/** game.json's targets measured: [{name, of, value, min, max, ok}], and `ok`: all of them hold. keep: also written into `runs/targets.json`. */
export async function simTargets(root, { set = {}, out = null, keep: kept = false } = {}) {
  const g = await load(root, { set });
  const done = new Map();
  const targets = [];
  for (const [i, t] of g.game.targets.entries()) {
    const name = typeof t.name === "string" ? t.name : `targets[${i}]`;
    if (typeof t.bot !== "string" || typeof t.of !== "string") {
      targets.push({ name, ok: false, problem: "a target needs `bot` (bots/<name>.js) and `of` (won, seconds, score.<name>, stage.<name>, stage.<name>.<value>, with.<name> or had.<name>)" });
      continue;
    }
    const args = { bot: t.bot, scene: t.scene ?? null, seeds: Number.isInteger(t.seeds) && t.seeds > 0 ? t.seeds : 100, opts: t.opts && typeof t.opts === "object" ? t.opts : {}, limit: Number.isInteger(t.limit) ? t.limit : null };
    const key = JSON.stringify(args);
    let r;
    try {
      if (!done.has(key)) done.set(key, await simBot(root, { ...args, out, loaded: g }));
      r = done.get(key);
    } catch (e) {
      targets.push({ name, ok: false, problem: e.message });
      continue;
    }
    const value = measure({ ...r, stages: r.stages ?? [], with: r.with ?? [] }, t.of);
    if (value === undefined) {
      targets.push({ name, ok: false, problem: `of: ${t.of} is not won, seconds, score.<name>, stage.<name>, stage.<name>.<value>, with.<name> or had.<name>` });
      continue;
    }
    targets.push({ name, scene: r.scene, bot: t.bot, seeds: args.seeds, of: t.of, value, ...(typeof t.min === "number" ? { min: t.min } : {}), ...(typeof t.max === "number" ? { max: t.max } : {}), ok: holds(t, value) });
  }
  const result = { tome: "targets", version: 1, ok: targets.every((t) => t.ok), targets, ...(Object.keys(set).length ? { set } : {}) };
  const file = kept ? keep(root, g, "targets", JSON.parse(JSON.stringify(result))) : null;
  const { tome, version, ...shown } = result;
  void tome, version;
  return { ...shown, ...(file ? { kept: file } : {}) };
}

const makeFrame = (w, h) => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });
function outline(frame, [x, y, w, h], [r, g, b]) {
  const put = (px, py) => {
    px = Math.round(px);
    py = Math.round(py);
    if (px < 0 || py < 0 || px >= frame.w || py >= frame.h) return;
    frame.data.set([r, g, b, 255], (py * frame.w + px) * 4);
  };
  for (let i = 0; i < Math.round(w); i++) {
    put(x + i, y);
    put(x + i, y + Math.round(h) - 1);
  }
  for (let i = 0; i < Math.round(h); i++) {
    put(x, y + i);
    put(x + Math.round(w) - 1, y + i);
  }
}

/**
 * A scene drawn into PNG files, one for each tick asked for: the view the player has, or the
 * whole level (`whole`). replay: a replay's file, played to those ticks (none: the start).
 * boxes: every thing's box drawn on it. → {scene, shots: [{png, tick, w, h, scale, view, things}]}.
 */
export async function shotScene(root, { scene = null, replay = null, ticks = null, whole = false, boxes = false, layers = [], scale = null, dir, name = "shot", set = {} }) {
  const g = await load(root, { set });
  if (typeof g.picture.draw !== "function") fail(`${g.game.draw} does not export draw()`);
  let rep = null;
  if (replay) {
    try {
      rep = JSON.parse(fs.readFileSync(replay, "utf8"));
    } catch (e) {
      fail(`${replay}: not a replay (${e.message})`);
    }
  }
  const s = openScene(g, scene ?? rep?.scene ?? null);
  const run = new Run(g, s.scene, s.world);
  if (rep) run.take(rep);
  const art = artOf(g);
  const known = Object.keys(g.picture.layers && typeof g.picture.layers === "object" ? g.picture.layers : {});
  for (const name of layers) if (!known.includes(name)) fail(`--layer ${name}: the picture has ${known.length ? `these layers: ${known.join(", ")}` : "no layers (`layers` of the draw module)"}`);
  const list = ticks ?? [rep ? (Number.isInteger(rep.at) ? rep.at : run.inputs.length) : 0];
  const size = whole && Array.isArray(s.world.size) ? s.world.size : g.game.size;
  const k = scale ?? (whole ? Math.max(1, Math.min(g.game.scale, Math.floor(2400 / size[0]))) : g.game.scale);
  fs.mkdirSync(dir, { recursive: true });
  const shots = [];
  for (const tick of list) {
    // Past the replay's end (or with none): nothing is held.
    while (run.inputs.length < tick) run.inputs.push("");
    run.seek(tick);
    const frame = makeFrame(size[0], size[1]);
    const view = whole ? [0, 0] : (g.picture.view?.(run.state, s.world, g.game.size) ?? [0, 0]);
    g.picture.draw(frame, run.state, s.world, art, view, { whole, ...(layers.length ? { layers: Object.fromEntries(layers.map((n) => [n, true])) } : {}) });
    const things = thingsOf(g, run);
    if (boxes) for (const t of things) outline(frame, [t.box[0] - view[0], t.box[1] - view[1], t.box[2], t.box[3]], t.kind === "hero" || t.id === "hero" ? [255, 215, 94] : [255, 107, 107]);
    const png = path.join(dir, `${name}-${s.scene.name}-${run.tick}${whole ? "-whole" : ""}.png`);
    fs.writeFileSync(png, encodePng(frame, k));
    shots.push({ png, tick: run.tick, w: frame.w * k, h: frame.h * k, scale: k, view, things });
  }
  return { scene: s.scene.name, shots };
}

/**
 * A sprite sheet as one PNG: every frame side by side, in the order written, on a checked
 * ground that shows what is clear. → {png, w, h, scale, size, frames, anims, problems}.
 */
/**
 * The faces of a data file's rows (the picture's `faces[rel]`: a card as the hand shows it),
 * side by side in one PNG. → {png, scale, size, faces: [{key, box}]}; `only`: one row.
 */
export async function shotFaces(root, rel, { scale = 2, dir, row: only = null }) {
  const g = await load(root);
  const face = g.picture.faces?.[rel];
  if (!face || !Array.isArray(face.size) || typeof face.draw !== "function") fail(`${g.game.draw} draws no faces for ${rel}: it exports \`faces = {"${rel}": {size: [w, h], draw(frame, row, art, key)}}\` for a file whose rows have a picture${g.picture.faces ? ` (it has: ${Object.keys(g.picture.faces).join(", ")})` : ""}`);
  const all = rowsOf(g.files[rel] ?? "") ?? fail(`${rel}: not a list or an object of rows`);
  const rows = only ? all.filter(([k]) => k === only) : all;
  if (rows.length === 0) fail(`no row ${only} in ${rel} (there are: ${all.map(([k]) => k).join(", ")})`);
  const art = artOf(g);
  const [w, h] = face.size;
  const gap = 4;
  const per = Math.min(rows.length, Math.max(1, Math.floor(960 / ((w + gap) * scale))));
  const out = makeFrame(per * (w + gap) + gap, Math.ceil(rows.length / per) * (h + gap) + gap);
  for (let i = 0; i < out.w * out.h; i++) out.data.set([34, 36, 44, 255], i * 4);
  const boxes = rows.map(([key, row], n) => {
    const f = makeFrame(w, h);
    face.draw(f, row, art, key);
    const x0 = gap + (n % per) * (w + gap);
    const y0 = gap + Math.floor(n / per) * (h + gap);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const from = (y * w + x) * 4;
        if (f.data[from + 3]) out.data.set(f.data.subarray(from, from + 4), ((y0 + y) * out.w + x0 + x) * 4);
      }
    return { key, box: [x0 * scale, y0 * scale, w * scale, h * scale] };
  });
  fs.mkdirSync(dir, { recursive: true });
  const png = path.join(dir, `${path.basename(rel).replace(/\.[^.]+$/, "")}${only ? `-${only}` : ""}-faces.png`);
  fs.writeFileSync(png, encodePng(out, scale));
  return { png, w: out.w * scale, h: out.h * scale, scale, size: [w, h], faces: boxes };
}

export function shotSheet(root, rel, { scale = 8, dir, frame: only = null }) {
  const { game } = readGame(root);
  const real = inside(root, rel) ?? fail(`${rel}: no such file in the game's folder`);
  const palFile = game.palette ? inside(root, game.palette) : null;
  if (!palFile) fail("game.json names no palette: a .sprite file's characters are colours of it");
  const palette = parsePalette(fs.readFileSync(palFile, "utf8"));
  const sheet = parseSprite(fs.readFileSync(real, "utf8"), palette);
  const names = only ? sheet.order.filter((n) => n === only) : sheet.order;
  if (names.length === 0) fail(only ? `no frame ${only} in ${rel} (there are: ${sheet.order.join(", ")})` : `${rel}: no frames`);
  const gap = 2;
  const out = makeFrame(names.length * (sheet.w + gap) + gap, sheet.h + gap * 2);
  for (let i = 0; i < out.w * out.h; i++) out.data.set([34, 36, 44, 255], i * 4);
  names.forEach((name, n) => {
    const x0 = gap + n * (sheet.w + gap);
    const f = sheet.frames[name];
    for (let y = 0; y < sheet.h; y++)
      for (let x = 0; x < sheet.w; x++) {
        const a = f.rgba[(y * sheet.w + x) * 4 + 3];
        const to = ((y + gap) * out.w + x0 + x) * 4;
        if (a) out.data.set(f.rgba.subarray((y * sheet.w + x) * 4, (y * sheet.w + x) * 4 + 4), to);
        else out.data.set((x + y) % 2 ? [58, 61, 72, 255] : [48, 51, 61, 255], to);
      }
  });
  fs.mkdirSync(dir, { recursive: true });
  const png = path.join(dir, `${path.basename(rel).replace(/\.[^.]+$/, "")}${only ? `-${only}` : ""}.png`);
  fs.writeFileSync(png, encodePng(out, scale));
  return { png, w: out.w * scale, h: out.h * scale, scale, size: [sheet.w, sheet.h], frames: names, anims: Object.fromEntries(Object.entries(sheet.anims).map(([k, a]) => [k, { fps: a.fps, frames: a.frames }])), problems: sheet.problems };
}
