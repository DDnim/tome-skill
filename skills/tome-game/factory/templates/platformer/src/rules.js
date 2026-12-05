// The rules: what there is, and what one tick does to it. Nothing here draws, reads the
// clock or rolls dice of its own, so the same code runs in the page and in a script, and
// the same keys give the same game every time.
import { readMap, solidAt, tilesIn, overlap } from "../engine/tilemap.js";
import { tweaks as body, makeBody, stepBody, jumpNumbers } from "../engine/body.js";

/** What the sliders change. data/tuning.json holds the values in use. */
export const tweaks = {
  ...body,
  "beetle.speed": { value: 18, min: 0, max: 60, step: 1, unit: "px/s", note: "how fast a beetle walks" },
};

/** What does not change while playing: the level and the kinds of enemy. */
export function load(files, scene, game) {
  const map = readMap(files[scene.level], scene.level, game.tile);
  return { map, enemies: JSON.parse(files["data/enemies.json"]), size: [map.w * map.tile, map.h * map.tile], dt: 1 / game.tick };
}

/** The start of a run: plain data, made from what the level places. */
export function init(world, T, seed) {
  const s = { tick: 0, seed, hero: null, beetles: [], flies: [], got: 0, dead: 0, deaths: 0, by: null, won: false };
  const count = {};
  const next = (name) => `${name}#${(count[name] = (count[name] ?? 0) + 1)}`;
  for (const p of world.map.placed) {
    if (p.kind === "start") s.hero ??= { ...makeBody(p.x + 2, p.y + 7, 11, 9), sx: p.x + 2, sy: p.y + 7, where: p.where };
    else if (p.kind === "enemy") {
      const kind = world.enemies[p.sprite] ?? { w: 14, h: 9 };
      s.beetles.push({ id: next(p.sprite), type: p.sprite, x: p.x + (world.map.tile - kind.w) / 2, y: p.y + world.map.tile - kind.h, w: kind.w, h: kind.h, dir: -1, alive: true, where: p.where });
    } else if (p.kind === "pick") s.flies.push({ id: next(p.sprite), x: p.x + 4, y: p.y + 4, w: 8, h: 8, c: p.c, r: p.r, got: false, where: p.where });
  }
  s.hero ??= { ...makeBody(0, 0, 11, 9), sx: 0, sy: 0, where: null };
  return s;
}

/** One tick. input: {left, right, jump}, what is held. Returns what happened. */
export function step(s, input, world, T) {
  const { map, dt } = world;
  const h = s.hero;
  const events = [];
  s.tick++;
  if (s.won) return events;
  if (s.dead > 0) {
    if (--s.dead === 0) Object.assign(h, { x: h.sx, y: h.sy, vx: 0, vy: 0, ground: false });
    return events;
  }
  const die = (by) => {
    s.dead = 45;
    s.deaths++;
    s.by ??= by;
    events.push({ what: "dead", by, x: Math.round(h.x), y: Math.round(h.y) });
    return events;
  };
  for (const what of stepBody(h, input, map, T, dt)) events.push({ what, x: Math.round(h.x), y: Math.round(h.y) });
  h.x = Math.max(0, Math.min(world.size[0] - h.w, h.x));
  if (h.y > world.size[1] + 24) return die("pit");
  for (const t of tilesIn(map, h.x, h.y, h.w, h.h)) {
    if (t.kind === "hurt" && h.y + h.h > t.r * map.tile + 7) return die(map.legend[t.ch].sprite);
    if (t.kind === "goal") {
      s.won = true;
      events.push({ what: "goal" });
    }
  }
  for (const f of s.flies) {
    if (f.got || !overlap(h, f)) continue;
    f.got = true;
    s.got++;
    events.push({ what: "pick", id: f.id });
  }
  for (const b of s.beetles) {
    if (!b.alive) continue;
    const dx = b.dir * T["beetle.speed"] * dt;
    const ahead = Math.floor((b.x + (dx > 0 ? b.w + 1 : -1)) / map.tile);
    const feet = Math.floor((b.y + b.h + 1) / map.tile);
    if (solidAt(map, ahead, Math.floor(b.y / map.tile)) || !solidAt(map, ahead, feet)) b.dir = -b.dir;
    else b.x += dx;
    if (!overlap(h, b)) continue;
    if (world.enemies[b.type]?.stomp && h.vy > 60 && h.y + h.h < b.y + 6) {
      b.alive = false;
      h.vy = -220;
      events.push({ what: "stomp", id: b.id });
    } else return die(b.id);
  }
  return events;
}

/** What can be pointed at: each with its box in the level, the file it comes from and where it was placed. */
export function things(s, world) {
  const h = s.hero;
  const out = [{ id: "hero", kind: "hero", main: true, box: [h.x, h.y, h.w, h.h], placed: h.where, state: { vx: Math.round(h.vx), vy: Math.round(h.vy), ground: h.ground } }];
  for (const b of s.beetles) if (b.alive) out.push({ id: b.id, kind: "enemy", box: [b.x, b.y, b.w, b.h], from: `data/enemies.json#${b.type}`, placed: b.where, state: { dir: b.dir } });
  for (const f of s.flies) if (!f.got) out.push({ id: f.id, kind: "pick", box: [f.x, f.y, f.w, f.h], placed: f.where });
  return out;
}

/** How a run stands, for counting many of them: over at the lamp or at the first death. */
export function status(s) {
  return { over: s.won || s.deaths > 0, won: s.won, why: s.won ? "goal" : s.by ? `dead: ${s.by}` : null, score: { fireflies: s.got, deaths: s.deaths } };
}

/** What the tuning means, in tiles and seconds. */
export function derive(T, world) {
  const j = jumpNumbers(T, world.map.tile);
  return [
    { name: "jump height", value: j.height, unit: "tiles" },
    { name: "jump reach", value: j.reach, unit: "tiles", note: "the widest gap a running jump clears is a little less" },
    { name: "air time", value: j.air, unit: "s" },
  ];
}
