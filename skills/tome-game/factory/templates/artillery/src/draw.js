// The picture: one frame of pixels from a state. It changes nothing in the state and reads
// no clock. A throw is already settled in the state when it leaves the claw; the picture
// plays its flight from `air` and shows the sand and the crabs as they were until it lands.
import { rect, disc, px, rgba, blit } from "../engine/pixels.js";
import { readPalette, readSheet, variant, drawSprite } from "../engine/sprite.js";
import { text, textWidth, readFont, write, widthOf } from "../engine/text.js";
import { panel, blitBig } from "../engine/ui.js";
import { landNow } from "../engine/terrain.js";
import { CRAB, BODY, AFTER, AGAIN, AIM, POWER, slotBox, airAt, flying, flight, blastOf, hurtAt, hasAmmo } from "./rules.js";

/** The art, read once. */
export function prepare(files, game) {
  const pal = readPalette(files[game.palette]);
  const sheet = (name) => readSheet(files[`art/${name}.sprite`], pal);
  const crab = sheet("crab");
  return { pal, font: readFont(files[game.font]), crabs: { red: crab, blue: variant(crab, pal, "blue") }, shots: sheet("shots"), land: sheet("land") };
}

const SKY = ["#3f9fe0", "#55aee6", "#6dbdeb", "#88ccf0", "#a5daf3", "#c3e7f5", "#dff2f4"].map(rgba);
const SUN = rgba("#fff4c2");
const GLOW = [255, 244, 194, 60];
const CLOUD = [255, 255, 255, 215];
const FAR = rgba("#7fb6c9");
const SEA = [rgba("#2f9ea6"), rgba("#26878f"), rgba("#1f747d")];
const WATER = [47, 158, 166, 150];
const FOAM = [240, 252, 250, 230];
const INK = rgba("#1b1420");
const WHITE = rgba("#fdf6e3");
const YELLOW = rgba("#ffd75e");
const ORANGE = rgba("#f08a2b");
const DIM = [27, 20, 32, 150];
const TEAM = { red: rgba("#e2574c"), blue: rgba("#4a8fe0") };
const teamColour = (team) => TEAM[team] ?? WHITE;

/** A crab's name as the screen says it: "red#1" → "RED 1". A game in another language changes this. */
export const nameOf = (id) => id.replace("#", " ").toUpperCase();

function sky(frame, s, world) {
  const horizon = world.sea;
  const band = Math.ceil(horizon / SKY.length);
  SKY.forEach((c, i) => rect(frame, 0, i * band, frame.w, band, c));
  disc(frame, frame.w - 46, 30, 17, GLOW);
  disc(frame, frame.w - 46, 30, 11, SUN);
  // Clouds go with the time, slowly: the same state, the same sky.
  for (const [x0, y, w, k] of [[30, 22, 34, 0.02], [150, 40, 46, 0.012], [250, 14, 28, 0.026]]) {
    const x = ((((x0 + s.t * k) % (frame.w + 60)) + frame.w + 60) % (frame.w + 60)) - 50;
    rect(frame, x + 4, y, w - 8, 3, CLOUD);
    rect(frame, x, y + 3, w, 4, CLOUD);
    rect(frame, x + 8, y - 3, w * 0.4, 3, CLOUD);
  }
  // Islands far off, and the sea up to them.
  for (let x = 0; x < frame.w; x++) {
    const h = Math.max(0, 7 * Math.sin(x / 31 + 1) + 5 * Math.sin(x / 13) - 4);
    if (h > 0) rect(frame, x, horizon - Math.round(h), 1, Math.round(h), FAR);
  }
  const deep = frame.h - horizon;
  SEA.forEach((c, i) => rect(frame, 0, horizon + Math.floor((i * deep) / SEA.length), frame.w, Math.ceil(deep / SEA.length), c));
}

// The land as an image: made once for each list of holes (the engine gives the same land
// object for the same list), drawn many times.
const painted = new WeakMap();
function landImage(land, art) {
  let img = painted.get(land);
  if (img) return img;
  const { w, h, cells } = land;
  img = { w, h, data: new Uint8ClampedArray(w * h * 4) };
  const tex = (name, x, y) => {
    const t = art.land.frames[name];
    const i = ((y % t.h) * t.w + (x % t.w)) * 4;
    return [t.data[i], t.data[i + 1], t.data[i + 2], 255];
  };
  for (let x = 0; x < w; x++) {
    let depth = 0;
    for (let y = 0; y < h; y++) {
      const kind = cells[y * w + x];
      if (!kind) {
        depth = 0;
        continue;
      }
      const under = y + 1 < h && cells[(y + 1) * w + x] === 0;
      let c;
      if (kind === 2) c = depth === 0 ? art.pal.g : under ? art.pal.h : tex("rock", x, y);
      else c = depth === 0 ? art.pal.s : under ? art.pal.D : depth < 3 ? art.pal.S : depth < 20 ? tex("sand", x, y) : tex("deep", x, y);
      img.data.set(c, (y * w + x) * 4);
      depth++;
    }
  }
  painted.set(land, img);
  return img;
}

function sea(frame, s, world) {
  rect(frame, 0, world.sea + 1, frame.w, frame.h - world.sea - 1, WATER);
  for (let x = 0; x < frame.w; x++) {
    const y = world.sea + Math.round(0.8 * Math.sin((x + s.t * 0.25) / 7));
    px(frame, x, y, FOAM);
    if ((x + Math.floor(s.t / 20)) % 23 < 6) px(frame, x, world.sea + 9 + ((x >> 3) % 3) * 5, [240, 252, 250, 70]);
  }
}

/** The crabs as the picture shows them now: while a throw is in the air, as they were before it. */
function shown(s) {
  const before = flying(s) ? new Map(s.air.hurt.map((h) => [h.id, h])) : new Map();
  return s.crabs.map((c) => {
    const h = before.get(c.id);
    return h ? { ...c, hp: c.hp + h.by, y: h.y ?? c.y } : c;
  });
}

function label(frame, words, cx, y, colour) {
  const x = Math.round(cx - textWidth(words) / 2);
  text(frame, words, x + 1, y + 1, INK);
  text(frame, words, x, y, colour);
}

function drawCrab(frame, art, s, c, active) {
  const sheet = art.crabs[c.team] ?? art.crabs.red;
  const ouch = s.air && !flying(s) && s.air.age < s.air.n + AFTER && s.air.hurt.some((h) => h.id === c.id);
  drawSprite(frame, sheet, ouch ? "ouch" : active ? "aim" : "idle", c.x - CRAB[0] / 2, c.y - CRAB[1], c.face < 0);
  label(frame, String(c.hp), c.x, c.y - CRAB[1] - 7, teamColour(c.team));
}

/** The aim of the crab whose turn it is: dots along it, as many lit as its power. */
function drawAim(frame, s, c) {
  const a = (c.aim * Math.PI) / 180;
  const [dx, dy] = [Math.cos(a) * c.face, -Math.sin(a)];
  const lit = Math.round(((c.power - POWER[0]) / (POWER[1] - POWER[0])) * 8);
  for (let i = 0; i < 9; i++) {
    const d = 11 + i * 4;
    const on = i <= lit;
    if (on) rect(frame, Math.round(c.x + dx * d) - 1, Math.round(c.y - BODY + dy * d) - 1, 2, 2, INK);
    px(frame, c.x + dx * d, c.y - BODY + dy * d, on ? YELLOW : [253, 246, 227, 120]);
  }
  // A mark over it, and how much further it may walk.
  const bob = (s.t >> 4) & 1;
  for (let i = 0; i < 3; i++) rect(frame, Math.round(c.x) - 2 + i, c.y - CRAB[1] - 13 + i - bob, 5 - i * 2, 1, YELLOW);
  const reach = s.tune["walk.reach"];
  if (reach > 0) {
    rect(frame, Math.round(c.x) - 8, c.y + 2, 16, 1, DIM);
    rect(frame, Math.round(c.x) - 8, c.y + 2, Math.round(16 * Math.max(0, 1 - s.walked / reach)), 1, WHITE);
  }
}

/** The last throw: in the air, then its blast and what it cost. */
function drawAir(frame, art, s, world) {
  const air = s.air;
  if (!air || air.age >= air.n + AFTER) return;
  if (air.age < air.n) {
    for (let k = 3; k >= 1; k--) {
      const [tx, ty] = airAt(air, air.age - k * 2);
      px(frame, tx, ty, [253, 246, 227, 200 - k * 50]);
    }
    const [x, y] = airAt(air);
    drawSprite(frame, art.shots, world.weapons[air.weapon]?.art ?? air.weapon, x - 4, y - 4);
    return;
  }
  const k = (air.age - air.n) / AFTER;
  if (air.hit) {
    const r = air.r * Math.min(1, 0.35 + k * 2.2);
    const fade = Math.round(230 * (1 - k));
    disc(frame, air.hit[0], air.hit[1], r, [240, 138, 43, fade]);
    disc(frame, air.hit[0], air.hit[1], r * 0.7, [255, 215, 94, fade]);
    if (k < 0.4) disc(frame, air.hit[0], air.hit[1], r * 0.4, [255, 255, 255, 230]);
  } else {
    // Lost in the sea: a splash where it went in.
    const [x, y] = airAt(air, air.n);
    if (y >= world.sea - 6) for (let i = -3; i <= 3; i++) px(frame, x + i * 2 * (0.4 + k), world.sea - 2 - Math.round((9 - i * i) * Math.sin(k * Math.PI)), FOAM);
  }
  for (const h of air.hurt) {
    const c = s.crabs.find((x) => x.id === h.id);
    label(frame, `-${h.by}`, c.x, (h.y ?? c.y) - CRAB[1] - 16 - Math.round(k * 8), YELLOW);
  }
}

function hud(frame, art, s, world, opts) {
  const me = s.who ? s.crabs.find((c) => c.id === s.who) : null;
  Object.entries(world.weapons).forEach(([name, wp], i) => {
    const [x, y, w, h] = slotBox(i);
    const can = Boolean(me) && hasAmmo(s, world, me.team, name);
    const held = me?.weapon === name;
    panel(frame, x, y, w, h, [27, 20, 32, 190], held ? YELLOW : opts.hover === `weapon:${name}` ? WHITE : [253, 246, 227, 110]);
    blitBig(frame, art.shots.frames[wp.art ?? name], x + 2, y + 2, 2);
    if (!can) rect(frame, x + 1, y + 1, w - 2, h - 2, [27, 20, 32, 170]);
    if (me && Number.isFinite(wp.ammo)) label(frame, String(s.ammo[me.team][name]), x + w - 4, y + h - 7, can ? WHITE : [253, 246, 227, 140]);
  });
  // The wind: a sock on a pole, blown the way the wind goes, a stripe longer for each level;
  // it hangs when there is none. The number under it is the level.
  const cx = Math.round(frame.w / 2);
  rect(frame, cx, 4, 1, 20, INK);
  const n = Math.abs(s.wind);
  const dir = Math.sign(s.wind);
  if (n === 0) for (let i = 0; i < 2; i++) rect(frame, cx + 1, 5 + i * 4, 3, 4, i % 2 ? WHITE : ORANGE);
  for (let i = 0; i < n; i++) {
    const h = Math.max(2, 7 - i);
    const x = dir > 0 ? cx + 1 + i * 6 : cx - (i + 1) * 6;
    rect(frame, x, 4 + Math.floor(i / 2), 6, h + 2, INK);
    rect(frame, x, 5 + Math.floor(i / 2), 6, h, i % 2 ? WHITE : ORANGE);
  }
  label(frame, n === 0 ? "0" : `${dir < 0 ? "<" : ""}${n}${dir > 0 ? ">" : ""}`, cx + 1, 26, WHITE);
  if (me) {
    const words = nameOf(me.id);
    const turn = `TURN ${s.turn}`;
    const w = Math.max(widthOf(art.font, words), textWidth(turn));
    panel(frame, frame.w - w - 10, 2, w + 8, 28, [27, 20, 32, 170]);
    write(frame, art.font, words, frame.w - widthOf(art.font, words) - 6, 3, teamColour(me.team));
    text(frame, turn, frame.w - textWidth(turn) - 6, 22, WHITE);
  }
}

function over(frame, art, s, opts) {
  rect(frame, 0, 0, frame.w, frame.h, [27, 20, 32, 110]);
  const words = (s.why ?? "").toUpperCase();
  const w = widthOf(art.font, words);
  write(frame, art.font, words, Math.round((frame.w - w) / 2) + 1, 75, INK);
  write(frame, art.font, words, Math.round((frame.w - w) / 2), 74, s.winner ? teamColour(s.winner) : WHITE);
  const [x, y, bw, bh] = AGAIN;
  panel(frame, x, y, bw, bh, opts.hover === "again" ? YELLOW : WHITE, INK);
  write(frame, art.font, "AGAIN", x, y + 4, INK, { width: bw, align: "center" });
}

/**
 * Design aids, drawn over the game when the page or `shot` asks for them (`opts.layers`); a
 * game alone never does. Each is the rules' own flight, so what it shows is what would happen.
 */
export const layers = {
  fan: "The paths of this aim at a quarter, half, three quarters and full power",
  blast: "Where this throw lands: its blast, and what it would cost whom",
  reach: "Every place this crab can land a throw this turn, with this weapon",
};

const dots = new WeakMap();
function drawLayers(frame, s, world, on) {
  const me = s.who ? s.crabs.find((c) => c.id === s.who) : null;
  if (!me) return;
  const wp = world.weapons[me.weapon];
  const T = s.tune;
  if (on.reach) {
    // Many flights: kept for as long as nothing they depend on changes.
    const key = [s.turn, me.id, me.weapon, me.face, round1(me.x), me.y, s.holes.length, s.wind].join("|");
    let kept = dots.get(world);
    if (!kept || kept.key !== key) {
      kept = { key, at: [] };
      for (let aim = AIM[0]; aim <= AIM[1]; aim += 4)
        for (let power = POWER[0]; power <= POWER[1] + 0.001; power += 0.06) {
          const f = flight(s, world, T, me, wp, { aim, power, trace: false });
          if (f.hit) kept.at.push(f.hit);
        }
      dots.set(world, kept);
    }
    for (const [x, y] of kept.at) px(frame, x, y - 1, [240, 138, 43, 235]);
  }
  if (on.fan)
    for (const power of [0.25, 0.5, 0.75, 1]) {
      const f = flight(s, world, T, me, wp, { power });
      f.path.forEach(([x, y], i) => i % 4 === 0 && px(frame, x, y, [253, 246, 227, 150]));
    }
  if (on.blast || on.fan) {
    const f = flight(s, world, T, me, wp);
    f.path.forEach(([x, y], i) => i % 2 === 0 && px(frame, x, y, YELLOW));
    if (on.blast && f.hit) {
      const b = blastOf(wp, T);
      disc(frame, f.hit[0], f.hit[1], b.radius, [255, 215, 94, 60]);
      for (let a = 0; a < 48; a++) px(frame, f.hit[0] + Math.cos((a / 24) * Math.PI) * b.radius, f.hit[1] + Math.sin((a / 24) * Math.PI) * b.radius, YELLOW);
      for (const h of hurtAt(s, wp, T, f.hit)) {
        const c = s.crabs.find((x) => x.id === h.id);
        label(frame, `-${h.by}`, c.x, c.y - CRAB[1] - 15, YELLOW);
      }
    }
  }
}
const round1 = (v) => Math.round(v * 10) / 10;

/** The whole screen. opts.whole: the level as it starts, nothing over it (the level's board). */
export function draw(frame, s, world, art, view, opts = {}) {
  sky(frame, s, world);
  const now = flying(s) ? s.holes.slice(0, s.air.holes) : s.holes;
  blit(frame, landImage(landNow(world.land, now), art), 0, 0);
  const crabs = shown(s);
  for (const c of crabs) if (c.hp > 0 && c.id !== s.who) drawCrab(frame, art, s, c, false);
  const me = crabs.find((c) => c.id === s.who && c.hp > 0);
  if (me) drawCrab(frame, art, s, me, !opts.whole);
  sea(frame, s, world);
  if (opts.whole) return;
  if (me && s.mode === "aim") drawAim(frame, s, me);
  if (opts.layers && s.mode === "aim") drawLayers(frame, s, world, opts.layers);
  drawAir(frame, art, s, world);
  hud(frame, art, s, world, opts);
  if (s.mode === "over" && !flying(s)) over(frame, art, s, opts);
}

/** How a row of the weapons looks on its board: the thing, its name, and its blast and hole beside a crab, to scale. */
export const faces = {
  "data/weapons.json": {
    size: [132, 84],
    draw(frame, wp, art, key) {
      panel(frame, 0, 0, frame.w, frame.h, rgba("#88ccf0"), INK);
      const floor = 58;
      rect(frame, 1, floor, frame.w - 2, frame.h - floor - 1, art.pal.S);
      rect(frame, 1, floor, frame.w - 2, 1, art.pal.s);
      const at = [100, floor];
      const dig = wp.dig ?? wp.blast.radius;
      disc(frame, at[0], at[1], dig, rgba("#88ccf0"));
      disc(frame, at[0], at[1], wp.blast.radius, [255, 215, 94, 70]);
      for (let a = 0; a < 64; a++) px(frame, at[0] + Math.cos((a / 32) * Math.PI) * wp.blast.radius, at[1] + Math.sin((a / 32) * Math.PI) * wp.blast.radius, ORANGE);
      drawSprite(frame, art.crabs.red, "idle", at[0] - wp.blast.radius - CRAB[0] - 2, floor - CRAB[1]);
      rect(frame, 1, 1, frame.w - 2, 20, [27, 20, 32, 215]);
      blitBig(frame, art.shots.frames[wp.art ?? key], 4, 3, 2);
      write(frame, art.font, wp.name ?? key, 24, 3, WHITE, { width: frame.w - 28, lines: 1 });
      const lines = [`HURT ${wp.blast.centre}-${wp.blast.edge}`, `BLAST ${wp.blast.radius}`, `HOLE ${dig}`, `WIND X${wp.wind ?? 1}`, ...(wp.bounce ? [`FUSE ${wp.fuse}S`] : []), Number.isFinite(wp.ammo) ? `${wp.ammo} A SIDE` : "NO END"];
      lines.forEach((l, i) => text(frame, l, 5, 24 + i * 7, INK));
    },
  },
};
