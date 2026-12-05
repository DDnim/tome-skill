// The picture: one frame of pixels from a state. It changes nothing in the state and reads
// no clock, so a script draws the same frame the page shows.
import { rect, disc, rgba } from "../engine/pixels.js";
import { readPalette, readSheet, drawSprite, animFrame } from "../engine/sprite.js";
import { text } from "../engine/text.js";
import { follow } from "../engine/camera.js";
import { tileAt } from "../engine/tilemap.js";

/** The art, read once. */
export function prepare(files, game) {
  const pal = readPalette(files[game.palette]);
  const sheet = (name) => readSheet(files[`art/${name}.sprite`], pal);
  return { pal, hero: sheet("hero"), tiles: sheet("tiles"), beetle: sheet("beetle") };
}

/** Where the picture looks: a little ahead of the hero, the level's floor at the bottom. */
export function view(s, world, size) {
  return follow([s.hero.x, s.hero.y], size, world.size, [0.42, 0.6]);
}

const SKY = ["#0e1520", "#111c2a", "#142634", "#17313d", "#1b3c44", "#1f474a"].map(rgba);
const STAR = rgba("#c9d6e6");
const HALO = rgba("#24424d");
const MOON = rgba("#f6f1e4");
const CRATER = rgba("#d3c7ab");
const HILLS = [rgba("#15303a"), rgba("#122830")];
const TRUNK = rgba("#0f2129");
const INK = rgba("#f6f1e4");

function hill(frame, cx, par, base, amp, color, seed) {
  for (let x = 0; x < frame.w; x++) {
    const wx = x + cx * par + seed * 97;
    const y = Math.round(base - amp * (0.55 * Math.sin(wx / 37) + 0.3 * Math.sin(wx / 13 + seed) + 0.15 * Math.sin(wx / 5.3)));
    rect(frame, x, y, 1, frame.h - y, color);
  }
}

/** The night wood behind everything, drawn by code; far things move less than near ones. */
function background(frame, cx) {
  const { w: W, h: H } = frame;
  const band = Math.ceil(H / SKY.length);
  SKY.forEach((c, i) => rect(frame, 0, i * band, W, band, c));
  for (let i = 0; i < Math.round(W / 7); i++) {
    const sx = (i * 73 + 11 - Math.floor(cx * 0.05)) % (W + 40);
    rect(frame, ((sx % W) + W) % W, (i * 37) % 70, 1, 1, STAR);
  }
  const mx = 250 - Math.floor(cx * 0.04);
  disc(frame, mx, 34, 17, HALO);
  disc(frame, mx, 34, 11, MOON);
  rect(frame, mx - 4, 30, 3, 2, CRATER);
  rect(frame, mx + 2, 36, 4, 3, CRATER);
  hill(frame, cx, 0.15, H - 62, 16, HILLS[0], 1);
  hill(frame, cx, 0.3, H - 44, 14, HILLS[1], 2);
  for (let i = -1; i * 58 < W + 58; i++) {
    const tx = Math.round(i * 58 - ((cx * 0.5) % 58));
    rect(frame, tx, H - 120, 5, 120, TRUNK);
    rect(frame, tx - 9, H - 128, 23, 12, TRUNK);
    rect(frame, tx - 5, H - 136, 15, 10, TRUNK);
  }
}

/** The frame a tile is drawn with: earth under moss, the legend's sprite for the rest. */
function tileFrame(map, c, r) {
  const ch = tileAt(map, c, r);
  if (ch === "#") return tileAt(map, c, r - 1) === "#" ? "dirt" : "moss";
  return map.legend[ch]?.sprite ?? null;
}

const MOVES = new Set(["start", "enemy", "pick"]);

/** One frame. view: the corner of the picture in the level. opts.whole: the whole level at once (no counter). */
export function draw(frame, s, world, art, view, opts = {}) {
  const [cx, cy] = view;
  const { map } = world;
  const t = s.tick * world.dt;
  background(frame, cx);
  for (let r = 0; r < map.h; r++)
    for (let c = Math.max(0, Math.floor(cx / map.tile)); c <= Math.min(map.w - 1, Math.floor((cx + frame.w) / map.tile)); c++) {
      const leg = map.legend[tileAt(map, c, r)];
      if (leg && !MOVES.has(leg.kind)) drawSprite(frame, art.tiles, tileFrame(map, c, r), c * map.tile - cx, r * map.tile - cy);
    }
  for (const f of s.flies) if (!f.got) drawSprite(frame, art.tiles, animFrame(art.tiles, "firefly", t + f.c * 0.13), f.c * map.tile - cx, f.r * map.tile - cy + Math.round(Math.sin(t * 3 + f.c)));
  for (const b of s.beetles) if (b.alive) drawSprite(frame, art.beetle, animFrame(art.beetle, "walk", t), b.x - 1 - cx, b.y - 7 - cy, b.dir > 0);
  const h = s.hero;
  const pose = !h.ground ? (h.vy < 0 ? "jump" : "fall") : animFrame(art.hero, Math.abs(h.vx) > 12 ? "run" : "idle", t);
  if (!(s.dead > 0 && Math.floor(s.dead / 4) % 2)) drawSprite(frame, art.hero, pose, h.x - 2 - cx, h.y - 6 - cy, h.face < 0);
  if (opts.whole) return;
  drawSprite(frame, art.tiles, "firefly-1", 2, -1);
  text(frame, `${s.got}/${s.flies.length}`, 17, 5, INK);
  if (s.won) text(frame, "THE LAMP IS LIT", frame.w / 2 - 30, 40, INK);
}
