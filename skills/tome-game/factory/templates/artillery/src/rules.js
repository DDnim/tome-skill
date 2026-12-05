// The rules: two sides of crabs on a sandbar take turns to throw things at each other. A
// crab walks a little, aims, sets its power and throws; where the throw lands a blast hurts
// who is near and takes a round bite out of the sand, and whoever stood on that sand comes
// down, into the sea when nothing is left under it.
//
// A throw is settled on the tick it is thrown: the hole, the hurt and the falls are in the
// state at once, and `air` holds its flight for the picture to play. So the same keys give
// the same throws whatever the numbers make of their flights: a match is thrown again shot
// by shot when a slider moves.
import { readMap } from "../engine/tilemap.js";
import { makeLand, landNow, solidAt, groundBelow, standAt, normalAt } from "../engine/terrain.js";
import { fly, launch, blastHurt, flatReach } from "../engine/shot.js";
import { whole } from "../engine/rng.js";

export const tweaks = {
  gravity: { value: 240, min: 80, max: 600, step: 10, unit: "px/s²", note: "how fast a throw comes down" },
  "shot.speed": { value: 1, min: 0.5, max: 1.6, step: 0.05, unit: "×", note: "every weapon's speed at full power, times this" },
  "wind.max": { value: 3, min: 0, max: 5, step: 1, unit: "levels", note: "a turn's wind is a whole number between minus and plus this" },
  "wind.push": { value: 5, min: 0, max: 20, step: 0.5, unit: "px/s² a level", note: "how hard one level of wind pushes a throw sideways" },
  "blast.size": { value: 1, min: 0.4, max: 2, step: 0.05, unit: "×", note: "every blast's radius and hole, times this" },
  "blast.hurt": { value: 1, min: 0.2, max: 3, step: 0.05, unit: "×", note: "every blast's hurt, times this" },
  "crab.hp": { value: 100, min: 20, max: 300, step: 10, note: "the health a crab starts with" },
  "second.hp": { value: 0, min: 0, max: 40, step: 1, note: "more health for each crab of the side that throws second: what throwing first is worth" },
  "walk.reach": { value: 36, min: 0, max: 160, step: 4, unit: "px a turn", note: "how far a crab walks before it throws" },
  "walk.climb": { value: 5, min: 1, max: 16, step: 1, unit: "px", note: "the highest step a crab walks up: what a pit has to be to hold it" },
  "walk.speed": { value: 30, min: 10, max: 90, step: 2, unit: "px/s" },
  "fall.safe": { value: 12, min: 0, max: 60, step: 1, unit: "px", note: "a drop this deep does not hurt" },
  "fall.hurt": { value: 1, min: 0, max: 4, step: 0.1, unit: "a px", note: "the hurt of each px a drop is deeper than that" },
  "aim.turn": { value: 60, min: 20, max: 180, step: 5, unit: "°/s", note: "how fast the aim turns while its key is held" },
  "aim.charge": { value: 0.5, min: 0.1, max: 2, step: 0.05, unit: "a second", note: "how fast the power moves while its key is held (1 is all of it)" },
  "turns.max": { value: 40, min: 6, max: 120, step: 2, unit: "turns", note: "after this many, the side with more health left wins" },
};

// A crab's place is the middle of its feet. A blast measures to the point BODY above them.
export const CRAB = [16, 12];
export const BODY = 5;
const MUZZLE = 9;
export const AIM = [-20, 88];
export const POWER = [0.1, 1];
/** Ticks the picture shows a blast for after a throw has landed. */
export const AFTER = 30;
/** The first weapon's box at the top left of the screen; the others follow to the right. */
export const SLOT = [4, 4, 20, 20];
export const AGAIN = [116, 104, 88, 24];
export const slotBox = (i) => [SLOT[0] + i * (SLOT[2] + 2), SLOT[1], SLOT[2], SLOT[3]];

const round = (v, n = 0) => Math.round(v * 10 ** n) / 10 ** n;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The world: the land as the level wrote it, the sea, the weapons, and where the crabs start. */
export function load(files, scene, game) {
  const map = readMap(files[scene.level], scene.level, game.tile);
  const land = makeLand(map, { solid: 1, rock: 2 }, 3);
  const weapons = JSON.parse(files["data/weapons.json"]);
  // A side's crabs are numbered from the level's edge inwards, so each side's first is its
  // rearmost: on a level that is its own mirror the two sides are each other's mirror too.
  const count = {};
  const mid = (map.w * map.tile) / 2;
  const crabs = map.placed
    .filter((p) => p.sprite === "crab")
    .sort((a, b) => Math.abs(b.x + map.tile / 2 - mid) - Math.abs(a.x + map.tile / 2 - mid) || a.x - b.x)
    .map((p) => {
      const x = p.x + map.tile / 2;
      count[p.kind] = (count[p.kind] ?? 0) + 1;
      return { id: `${p.kind}#${count[p.kind]}`, team: p.kind, x, y: groundBelow(land, x, p.y) ?? p.y + map.tile, where: p.where };
    });
  const found = [...new Set(crabs.map((c) => c.team))];
  const teams = ["red", "blue"].filter((t) => found.includes(t)).concat(found.filter((t) => t !== "red" && t !== "blue"));
  return {
    size: [land.w, land.h],
    hz: game.tick,
    map,
    land,
    sea: Number(map.head.sea ?? land.h - 28),
    weapons,
    crabs,
    teams,
    // A scene may say `solo` (only that side throws: a firing range), `first` (the side that
    // throws first; not said: the seed decides) and `wind` (the same every turn).
    solo: typeof scene.solo === "string" ? scene.solo : null,
    first: typeof scene.first === "string" ? scene.first : null,
    wind: Number.isFinite(scene.wind) ? scene.wind : null,
  };
}

export function init(world, T, seed) {
  const first = Object.keys(world.weapons)[0];
  const s = {
    seed,
    t: 0,
    // The numbers the picture needs (a path it draws ahead of a throw): it gets no tuning of its own.
    tune: { ...T },
    mode: "aim",
    turn: 0,
    who: null,
    wind: 0,
    walked: 0,
    holes: [],
    crabs: world.crabs.map((c) => ({ id: c.id, team: c.team, x: c.x, y: c.y, hp: T["crab.hp"], face: c.x < world.size[0] / 2 ? 1 : -1, aim: 45, power: 0.6, weapon: first, where: c.where })),
    ammo: Object.fromEntries(world.teams.map((t) => [t, Object.fromEntries(Object.entries(world.weapons).filter(([, w]) => Number.isFinite(w.ammo)).map(([k, w]) => [k, w.ammo]))])),
    next: Object.fromEntries(world.teams.map((t) => [t, 0])),
    down: {},
    air: null,
    log: [],
    stats: { shots: 0, hits: 0, stuck: 0, by: {} },
    winner: null,
    why: null,
    first: null,
  };
  s.first = world.solo ?? world.first ?? world.teams[whole(s, 0, world.teams.length - 1)];
  if (!world.solo) for (const c of s.crabs) if (c.team !== s.first) c.hp += T["second.hp"];
  const at = Math.max(0, world.teams.indexOf(s.first));
  endTurn(s, world, T, [], world.teams[(at + world.teams.length - 1) % world.teams.length]);
  return s;
}

const crab = (s, id) => s.crabs.find((c) => c.id === id);
export const alive = (s, team) => s.crabs.filter((c) => c.hp > 0 && (team === undefined || c.team === team));
export const hasAmmo = (s, world, team, weapon) => weapon in world.weapons && (!Number.isFinite(world.weapons[weapon].ammo) || (s.ammo[team]?.[weapon] ?? 0) > 0);
/** A weapon's blast under these numbers: {radius, centre, edge, dig}. */
export const blastOf = (wp, T) => ({
  radius: wp.blast.radius * T["blast.size"],
  centre: wp.blast.centre * T["blast.hurt"],
  edge: wp.blast.edge * T["blast.hurt"],
  dig: (wp.dig ?? wp.blast.radius) * T["blast.size"],
});

function harm(c, by, why) {
  c.hp = Math.max(0, c.hp - by);
  if (c.hp === 0) c.out = why;
}

/** A crab with less under it than before comes down: hurt by a deep drop, lost in the sea. `lost`: id → what the throw cost it. */
function settle(s, world, T, lost) {
  const land = landNow(world.land, s.holes);
  for (const c of s.crabs) {
    if (c.hp <= 0) continue;
    const g = groundBelow(land, c.x, c.y - 3);
    if (g === c.y) continue;
    const e = lost.get(c.id) ?? { id: c.id, by: 0 };
    e.y = c.y;
    if (g === null || g >= world.sea) {
      e.by += c.hp;
      e.out = "sea";
      c.y = world.sea + 4;
      harm(c, c.hp, "sea");
    } else {
      const by = Math.round(Math.max(0, g - c.y - T["fall.safe"]) * T["fall.hurt"]);
      c.y = g;
      if (by > 0) {
        e.by += by;
        harm(c, by, "fall");
        if (c.hp === 0) e.out = "fall";
      }
    }
    lost.set(c.id, e);
  }
}

/**
 * One throw flown, nothing changed: {path, hit, ticks, why}. The land is as it is now; the
 * other crabs are bodies it goes off against. `o`: another aim, power, face or wind than the
 * crab's own; trace false: no path (for trying many).
 */
export function flight(s, world, T, me, wp, o = {}) {
  const land = landNow(world.land, s.holes);
  const aim = o.aim ?? me.aim;
  const face = o.face ?? me.face;
  const a = (aim * Math.PI) / 180;
  const others = s.crabs.filter((c) => c.hp > 0 && c.id !== me.id);
  const sea = world.sea + 2;
  return fly([me.x + Math.cos(a) * MUZZLE * face, me.y - BODY - Math.sin(a) * MUZZLE], launch(aim, (o.power ?? me.power) * wp.speed * T["shot.speed"], face), {
    solid: (x, y) => y <= sea && solidAt(land, x, y),
    normal: (x, y) => normalAt(land, x, y),
    touch: (x, y) => {
      for (const c of others) if ((x - c.x) * (x - c.x) + (y - c.y + BODY) * (y - c.y + BODY) <= BODY * BODY) return true;
      return false;
    },
    out: (x, y) => y > sea || x < -60 || x > world.size[0] + 60,
    gravity: T.gravity * (wp.weight ?? 1),
    push: (o.wind ?? s.wind) * T["wind.push"] * (wp.wind ?? 1),
    hz: world.hz,
    bounce: wp.bounce ?? 0,
    fuse: wp.fuse ?? 0,
    trace: o.trace,
  });
}

/** What a blast at `hit` would cost each crab: [{id, team, by}] (falls not counted). */
export function hurtAt(s, wp, T, hit) {
  const blast = blastOf(wp, T);
  const out = [];
  for (const c of s.crabs) {
    if (c.hp <= 0) continue;
    const by = blastHurt(blast, hit, [c.x, c.y - BODY], BODY);
    if (by > 0) out.push({ id: c.id, team: c.team, by });
  }
  return out;
}

/** A flight kept small for the state: every second point of it, to a tenth of a px. */
const thin = (path) => {
  const out = [];
  for (let i = 0; i < path.length; i += 2) out.push(round(path[i][0], 1), round(path[i][1], 1));
  const last = path[path.length - 1];
  if (path.length % 2 === 0) out.push(round(last[0], 1), round(last[1], 1));
  return out;
};
/** Where a throw in the air is at its age: [x, y]. */
export function airAt(air, age = air.age) {
  const n = air.path.length / 2;
  const at = clamp(age / 2, 0, n - 1);
  const i = Math.floor(at);
  const j = Math.min(n - 1, i + 1);
  const k = at - i;
  return [air.path[i * 2] + (air.path[j * 2] - air.path[i * 2]) * k, air.path[i * 2 + 1] + (air.path[j * 2 + 1] - air.path[i * 2 + 1]) * k];
}
/** Whether the last throw is still in the air in the picture. */
export const flying = (s) => Boolean(s.air && s.air.age < s.air.n);

/**
 * Whether a crab has any throw at all that would hurt someone on the other side, from where
 * it stands, with the weapon it never runs out of. Stops at the first one found.
 */
export function canHurt(s, world, T, me) {
  const weapon = Object.keys(world.weapons).find((name) => !Number.isFinite(world.weapons[name].ammo)) ?? Object.keys(world.weapons)[0];
  const wp = world.weapons[weapon];
  const sides = new Set(s.crabs.filter((c) => c.hp > 0 && c.team !== me.team).map((c) => (c.x < me.x ? -1 : 1)));
  for (const face of sides)
    for (let aim = 40; aim <= 85; aim += 5)
      for (const up of aim === 40 ? [aim] : [aim, 80 - aim])
        for (let power = 1; power >= 0.199; power -= 0.1) {
          const f = flight(s, world, T, me, wp, { aim: up, power, face, trace: false });
          if (f.hit && hurtAt(s, wp, T, f.hit).some((h) => h.team !== me.team)) return true;
        }
  return false;
}

function shoot(s, world, T, me, events) {
  const wp = world.weapons[me.weapon];
  const f = flight(s, world, T, me, wp);
  const blast = blastOf(wp, T);
  const lost = new Map();
  const before = s.holes.length;
  // A throw that hurt nobody on the other side: could any have? If not, the crab was stuck:
  // in a pit, behind a hill. Counted, because a turn with nothing to do is the level's fault.
  const stuck = !world.solo && !(f.hit && hurtAt(s, wp, T, f.hit).some((h) => h.team !== me.team)) && !canHurt(s, world, T, me);
  if (f.hit) {
    for (const h of hurtAt(s, wp, T, f.hit)) {
      harm(crab(s, h.id), h.by, "blast");
      lost.set(h.id, { id: h.id, by: h.by });
    }
    if (blast.dig > 0) s.holes.push([Math.round(f.hit[0]), Math.round(f.hit[1]), round(blast.dig, 1)]);
    settle(s, world, T, lost);
  }
  const hurt = [...lost.values()];
  const rec = { turn: s.turn, by: me.id, weapon: me.weapon, aim: round(me.aim, 1), face: me.face, power: round(me.power, 3), wind: s.wind, hit: f.hit ? [round(f.hit[0], 1), round(f.hit[1], 1)] : null, hurt };
  s.log.push(rec);
  s.air = { by: me.id, weapon: me.weapon, path: thin(f.path), n: f.ticks, age: 0, hit: rec.hit, r: round(blast.radius, 1), holes: before, hurt };
  if (Number.isFinite(wp.ammo)) s.ammo[me.team][me.weapon]--;
  // What it did to the other side is what counts for a weapon.
  const dealt = hurt.reduce((n, h) => n + (crab(s, h.id).team !== me.team ? h.by : 0), 0);
  const w = (s.stats.by[me.weapon] ??= { shots: 0, dealt: 0 });
  w.shots++;
  w.dealt += dealt;
  s.stats.shots++;
  if (dealt > 0) s.stats.hits++;
  events.push({ what: "throw", id: me.id, weapon: me.weapon, aim: rec.aim, power: rec.power, wind: s.wind });
  if (stuck) {
    s.stats.stuck++;
    events.push({ what: "stuck", id: me.id });
  }
  for (const h of hurt) events.push({ what: h.out ? `lost (${h.out})` : "hurt", id: h.id, by: h.by });
  endTurn(s, world, T, events, me.team);
}

/** The turn goes to the next side that has a crab, and to that side's next crab; or the match is over. */
function endTurn(s, world, T, events, from) {
  const left = world.teams.filter((t) => alive(s, t).length);
  const over = (winner, why) => {
    Object.assign(s, { mode: "over", winner, why, who: null });
    events.push({ what: "over", why });
  };
  if (left.length <= 1 && s.turn > 0) return over(left[0] ?? null, left.length ? `${left[0]} wins` : "nobody is left");
  if (world.solo && !alive(s, world.solo).length) return over(null, `${world.solo} is out`);
  if (s.turn >= T["turns.max"]) {
    const hp = (t) => alive(s, t).reduce((n, c) => n + c.hp, 0);
    const best = [...left].sort((a, b) => hp(b) - hp(a));
    return hp(best[0]) === hp(best[1]) ? over(null, "out of turns, even") : over(best[0], `${best[0]} wins on health`);
  }
  const at = world.teams.indexOf(from);
  let team = from;
  for (let k = 1; k <= world.teams.length; k++) {
    const t = world.teams[(at + k) % world.teams.length];
    if ((!world.solo || t === world.solo) && alive(s, t).length) {
      team = t;
      break;
    }
  }
  const list = s.crabs.filter((c) => c.team === team);
  for (let k = 0; k < list.length; k++) {
    const c = list[(s.next[team] + k) % list.length];
    if (c.hp <= 0) continue;
    s.who = c.id;
    s.next[team] = (s.next[team] + k + 1) % list.length;
    if (!hasAmmo(s, world, team, c.weapon)) c.weapon = Object.keys(world.weapons)[0];
    break;
  }
  s.turn++;
  s.walked = 0;
  s.wind = world.wind ?? whole(s, -T["wind.max"], T["wind.max"]);
  events.push({ what: "turn", id: s.who, wind: s.wind });
}

/** One tick: the crab whose turn it is walks, aims, picks a weapon, throws. → what happened. */
export function step(s, input, world, T) {
  const events = [];
  const hz = world.hz;
  s.t++;
  if (s.air && s.air.age < s.air.n + AFTER) s.air.age++;
  const pressed = (k) => Boolean(input[k]) && !s.down[k];
  const tap = typeof input.tap === "string" ? input.tap : "";
  if (s.mode === "over") {
    if (tap === "again" || pressed("throw")) {
      Object.assign(s, init(world, T, s.seed));
      events.push({ what: "again" });
    }
  } else {
    const me = crab(s, s.who);
    if (Boolean(input.left) !== Boolean(input.right)) {
      const dir = input.left ? -1 : 1;
      me.face = dir;
      const dx = Math.min(T["walk.speed"] / hz, T["walk.reach"] - s.walked);
      const nx = me.x + dir * dx;
      const y = dx > 0 && nx > 3 && nx < world.size[0] - 3 ? standAt(landNow(world.land, s.holes), nx, me.y, T["walk.climb"]) : null;
      // It does not walk into the sea, up a wall, or off the screen.
      if (y !== null && y < world.sea) {
        me.x = round(nx, 3);
        s.walked = round(s.walked + dx, 3);
        if (y !== me.y) {
          const by = Math.round(Math.max(0, y - me.y - T["fall.safe"]) * T["fall.hurt"]);
          me.y = y;
          if (by > 0) {
            harm(me, by, "fall");
            events.push({ what: me.hp ? "hurt" : "lost (fall)", id: me.id, by });
          }
        }
      }
    }
    if (me.hp <= 0) endTurn(s, world, T, events, me.team);
    else {
      if (Boolean(input.up) !== Boolean(input.down)) me.aim = round(clamp(me.aim + ((input.up ? 1 : -1) * T["aim.turn"]) / hz, AIM[0], AIM[1]), 3);
      if (Boolean(input.more) !== Boolean(input.less)) me.power = round(clamp(me.power + ((input.more ? 1 : -1) * T["aim.charge"]) / hz, POWER[0], POWER[1]), 4);
      const names = Object.keys(world.weapons);
      if (pressed("swap"))
        for (let k = 1; k <= names.length; k++) {
          const name = names[(names.indexOf(me.weapon) + k) % names.length];
          if (hasAmmo(s, world, me.team, name)) {
            me.weapon = name;
            break;
          }
        }
      if (tap.startsWith("weapon:") && hasAmmo(s, world, me.team, tap.slice(7))) me.weapon = tap.slice(7);
      if (pressed("throw")) shoot(s, world, T, me, events);
    }
  }
  s.down = { throw: Boolean(input.throw), swap: Boolean(input.swap) };
  return events;
}

/** What can be pointed at: the holes, the crabs, the throw in the air, the weapons at the top. */
export function things(s, world) {
  const out = [];
  s.holes.forEach(([x, y, r], i) => {
    const made = s.log.filter((l) => l.hit)[i];
    out.push({ id: `hole:${i + 1}`, kind: "hole", box: [x - r, y - r, r * 2, r * 2], from: made ? `data/weapons.json#${made.weapon}` : undefined, state: made ? { turn: made.turn, by: made.by, weapon: made.weapon, aim: made.aim, power: made.power, wind: made.wind } : {} });
  });
  const air = flying(s) ? s.air : null;
  for (const c of s.crabs)
    if (c.hp > 0)
      out.push({ id: c.id, kind: "crab", main: !air && c.id === s.who, box: [c.x - CRAB[0] / 2, c.y - CRAB[1], CRAB[0], CRAB[1]], placed: c.where, state: { team: c.team, hp: c.hp, turn: c.id === s.who, aim: c.aim, power: c.power, weapon: c.weapon } });
  if (air) {
    const [x, y] = airAt(air);
    out.push({ id: "throw", kind: "throw", main: true, box: [x - 4, y - 4, 8, 8], from: `data/weapons.json#${air.weapon}`, state: s.log[s.log.length - 1] });
  }
  const me = s.who ? crab(s, s.who) : null;
  Object.keys(world.weapons).forEach((name, i) => {
    const can = Boolean(me) && hasAmmo(s, world, me.team, name);
    out.push({ id: `weapon:${name}`, kind: "weapon", tap: can && me.weapon !== name, box: slotBox(i), from: `data/weapons.json#${name}`, state: { left: me && Number.isFinite(world.weapons[name].ammo) ? s.ammo[me.team][name] : "any", held: me?.weapon === name } });
  });
  if (s.mode === "over") out.push({ id: "again", kind: "button", tap: true, box: AGAIN });
  return out;
}

/** For bots and targets: `won` is the first side's (red's), so a fair level is one it wins half the time. */
export function status(s, world) {
  const hp = (t) => alive(s, t).reduce((n, c) => n + c.hp, 0);
  const score = { turns: s.mode === "over" ? s.turn : s.turn - 1, hit: s.stats.shots ? round(s.stats.hits / s.stats.shots, 3) : 0 };
  for (const t of world.teams) score[`${t} health`] = hp(t);
  // A weapon's row of data gets what it did: its name first, so its board shows these.
  for (const name of Object.keys(world.weapons)) {
    const w = s.stats.by[name];
    score[`${name}.throws`] = w?.shots ?? 0;
    if (w) score[`${name}.hurt a throw`] = round(w.dealt / w.shots, 1);
  }
  // Over once the last throw has landed in the picture too, so a kept run ends on its end.
  // `with`: what this match had that another may not: the first side threw first; a crab had
  // a turn with nobody it could hurt.
  const had = [...(s.first === world.teams[0] ? ["threw first"] : []), ...(s.stats.stuck ? ["a stuck crab"] : [])];
  return { over: s.mode === "over" && !(s.air && s.air.age < s.air.n + AFTER), won: s.winner === world.teams[0], why: s.why ?? "", score, with: had };
}

/**
 * What a throw would be worth to the crab throwing it: the hurt it does the other side, less
 * its own side's (weighed more), with something for sinking a crab; a miss is worth less the
 * further it lands from anyone to hit.
 */
export function tryShot(s, world, T, me, weapon, aim, power, face, wind = s.wind) {
  const wp = world.weapons[weapon];
  const f = flight(s, world, T, me, wp, { aim, power, face, wind, trace: false });
  const end = f.hit ?? f.path[f.path.length - 1];
  let gain = 0;
  const hurt = f.hit ? hurtAt(s, wp, T, f.hit) : [];
  for (const h of hurt) {
    const sinks = h.by >= crab(s, h.id).hp;
    gain += h.team === me.team ? -1.5 * h.by - (sinks ? 40 : 0) : h.by + (sinks ? 25 : 0);
  }
  if (!hurt.length) {
    let near = Infinity;
    for (const c of s.crabs) if (c.hp > 0 && c.team !== me.team) near = Math.min(near, Math.hypot(c.x - end[0], c.y - BODY - end[1]));
    gain = -(Number.isFinite(near) ? near : 400) / 100 - (f.hit ? 0 : 1);
  }
  return { weapon, aim, power, face, gain, hit: f.hit, hurt };
}

/**
 * The best throw a crab has from where it stands, looked for the way a patient player would:
 * every weapon it holds, both ways, a grid of aims and powers, then closer around the best.
 * → {weapon, aim, power, face, gain, hit, hurt}. `o.weapons`: only these; `o.wind`: under this wind.
 */
export function bestShot(s, world, T, me, o = {}) {
  const wind = o.wind ?? s.wind;
  const foes = s.crabs.filter((c) => c.hp > 0 && c.team !== me.team);
  const faces = [...new Set(foes.map((c) => (c.x < me.x ? -1 : 1)))];
  if (!faces.length) faces.push(me.face);
  let best = null;
  const take = (shot) => {
    if (!best || shot.gain > best.gain) best = shot;
  };
  for (const weapon of o.weapons ?? Object.keys(world.weapons)) {
    if (!hasAmmo(s, world, me.team, weapon)) continue;
    let top = null;
    for (const face of faces)
      for (let aim = -10; aim <= 85; aim += 5)
        for (let power = 0.2; power <= 1.001; power += 0.1) {
          const shot = tryShot(s, world, T, me, weapon, aim, round(power, 2), face, wind);
          if (!top || shot.gain > top.gain) top = shot;
        }
    take(top);
    for (let aim = top.aim - 4; aim <= top.aim + 4; aim += 2)
      for (let power = top.power - 0.08; power <= top.power + 0.081; power += 0.04) {
        if (aim < AIM[0] || aim > AIM[1] || power < POWER[0] || power > POWER[1]) continue;
        take(tryShot(s, world, T, me, weapon, aim, round(power, 2), top.face, wind));
      }
  }
  return best;
}

/** What the numbers mean on this level: how far a throw goes, what the wind does to it, what a blast is against a crab, who can reach whom. */
export function derive(T, world) {
  const [name, wp] = Object.entries(world.weapons)[0];
  const full = flatReach(wp.speed * T["shot.speed"], 45, T.gravity * (wp.weight ?? 1));
  const blast = blastOf(wp, T);
  const drift = 0.5 * T["wind.max"] * T["wind.push"] * (wp.wind ?? 1) * full.seconds ** 2;
  const out = [
    { name: `${name}: full power at 45°`, value: round(full.reach), unit: `px, ${round(full.reach / world.size[0], 2)} of the level`, note: "on flat ground, no wind" },
    { name: "…in the air for", value: round(full.seconds, 2), unit: "s" },
    { name: "…moved by the strongest wind", value: round(drift), unit: `px, ${round(drift / CRAB[0], 1)} crabs` },
    { name: `${name}: throws to sink a crab`, value: `${Math.ceil(T["crab.hp"] / Math.max(1, blast.centre))} to ${Math.ceil(T["crab.hp"] / Math.max(1, blast.edge))}`, unit: "on it, to at the rim" },
    { name: `${name}: hole`, value: round(blast.dig * 2), unit: `px wide, ${round((blast.dig * 2) / CRAB[0], 1)} crabs`, note: `a crab walks out of a step of ${T["walk.climb"]} px` },
  ];
  // Who can reach whom from where the level put them, with that weapon and no wind.
  const s = init(world, T, 1);
  for (const me of s.crabs) {
    if (world.solo && me.team !== world.solo) continue;
    const can = new Set();
    for (const face of [-1, 1])
      for (let aim = -10; aim <= 85; aim += 5)
        for (let power = 0.2; power <= 1.001; power += 0.1) for (const h of tryShot(s, world, T, me, name, aim, round(power, 2), face, 0).hurt) if (h.team !== me.team) can.add(h.id);
    out.push({ name: `${me.id} reaches`, value: can.size ? [...can].sort().join(", ") : "nobody", note: "from where the level put it, any aim and power, no wind" });
  }
  return out;
}
