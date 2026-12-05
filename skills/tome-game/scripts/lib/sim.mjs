// A game run without a screen, in this process: its rules stepped by a replay or by a bot,
// many times over, and a frame of it drawn into a PNG. This is what an agent looks and
// measures with before it answers.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { inside, readGame } from "./folder.mjs";
import { parsePalette, parseSprite } from "./formats.mjs";
import { encodePng } from "./png.mjs";
import { artOf, loadGame, openScene, Run } from "./run.mjs";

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
const median = (list) => (list.length ? [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] : null);
const spread = (list, n = 2) => (list.length ? { median: round(median(list), n), min: round(Math.min(...list), n), max: round(Math.max(...list), n) } : null);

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

/**
 * A bot playing a scene once for each seed (1 to seeds), each run until the game says it is
 * over or `limit` ticks: how many it won, how long they took, how the others ended.
 * out: a folder for the replay of one run won and one lost.
 */
export async function simBot(root, { bot, scene = null, seeds = 100, opts = {}, limit = null, set = {}, out = null, loaded = null }) {
  const g = loaded ?? (await load(root, { set }));
  const mod = await botOf(root, bot);
  const s = openScene(g, scene);
  const cap = limit ?? g.game.tick * 60;
  if (typeof g.rules.status !== "function") fail(`${g.game.rules} does not export status(): a bot's runs can not be counted without it`);
  const runs = [];
  const kept = {};
  for (let seed = 1; seed <= seeds; seed++) {
    const run = new Run(g, s.scene, s.world, { seed });
    const play = mod.start(s.world, run.tuning, seed, opts);
    let st = run.status();
    while (run.tick < cap && !st?.over) {
      run.step(play(run.state, s.world, run.tuning));
      st = run.status();
    }
    const won = Boolean(st?.won);
    runs.push({ seed, won, why: st?.over ? (st.why ?? (won ? "won" : "lost")) : "ran out of time", ticks: run.tick, score: st?.score ?? {} });
    const key = won ? "won" : "lost";
    if (out && !kept[key]) {
      kept[key] = path.join(out, `${bot}-${s.scene.name}-${key}.json`);
      fs.mkdirSync(out, { recursive: true });
      fs.writeFileSync(kept[key], JSON.stringify({ ...run.toReplay(), bot, opts }));
    }
  }
  const won = runs.filter((r) => r.won);
  const ends = {};
  for (const r of runs) ends[r.why] = (ends[r.why] ?? 0) + 1;
  const score = {};
  for (const name of new Set(runs.flatMap((r) => Object.keys(r.score)))) score[name] = spread(runs.map((r) => r.score[name]).filter((v) => typeof v === "number"));
  return {
    scene: s.scene.name,
    bot,
    opts,
    seeds,
    limit: cap,
    won: won.length,
    share: round(won.length / seeds, 3),
    seconds: spread((won.length ? won : runs).map((r) => r.ticks / g.game.tick)),
    seconds_of: won.length ? "the runs won" : "every run (none was won)",
    ends: Object.fromEntries(Object.entries(ends).sort((a, b) => b[1] - a[1])),
    score,
    ...(out ? { replays: kept } : {}),
    ...(Object.keys(set).length ? { set } : {}),
  };
}

/** game.json's targets measured: [{name, of, value, min, max, ok}], and `ok`: all of them hold. */
export async function simTargets(root, { set = {}, out = null } = {}) {
  const g = await load(root, { set });
  const done = new Map();
  const targets = [];
  for (const [i, t] of g.game.targets.entries()) {
    const name = typeof t.name === "string" ? t.name : `targets[${i}]`;
    if (typeof t.bot !== "string" || typeof t.of !== "string") {
      targets.push({ name, ok: false, problem: "a target needs `bot` (bots/<name>.js) and `of` (won, seconds, or score.<name>)" });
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
    const value = t.of === "won" ? r.share : t.of === "seconds" ? (r.seconds?.median ?? null) : t.of.startsWith("score.") ? (r.score[t.of.slice(6)]?.median ?? null) : undefined;
    if (value === undefined) {
      targets.push({ name, ok: false, problem: `of: ${t.of} is not won, seconds or score.<name>` });
      continue;
    }
    const ok = value !== null && (typeof t.min !== "number" || value >= t.min) && (typeof t.max !== "number" || value <= t.max);
    targets.push({ name, scene: r.scene, bot: t.bot, seeds: args.seeds, of: t.of, value, ...(typeof t.min === "number" ? { min: t.min } : {}), ...(typeof t.max === "number" ? { max: t.max } : {}), ok });
  }
  return { ok: targets.every((t) => t.ok), targets, ...(Object.keys(set).length ? { set } : {}) };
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
export async function shotScene(root, { scene = null, replay = null, ticks = null, whole = false, boxes = false, scale = null, dir, name = "shot", set = {} }) {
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
    g.picture.draw(frame, run.state, s.world, art, view, { whole });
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
