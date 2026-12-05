// engine/terrain.js · v1 · rules
// Ground that can be blown away. The land is a grid with a cell a pixel (0 nothing, 1 soft,
// 2 hard), made once from a level's tiles with its corners rounded: it is part of the world
// and never changes. What was blown out of it is a list of holes ([x, y, radius]) kept in
// the state, so the state stays small and plain. `landNow` gives the two together.

/**
 * A level's map (engine/tilemap.js) → the land: {w, h, cells}.
 * kinds: what a legend's kind is here (1 soft, 2 hard; a hole takes only soft ground).
 * round: px the corners of the tiles are rounded by (0: the tiles as written).
 */
export function makeLand(map, kinds = { solid: 1, rock: 2 }, round = 3) {
  const t = map.tile;
  const w = map.w * t;
  const h = map.h * t;
  const kindOf = (c, r) => (r < 0 || r >= map.h || c < 0 || c >= map.w ? 0 : (kinds[map.legend[map.rows[r][c]]?.kind] ?? 0));
  // What a tile outside the level is: the level's own edge, carried on.
  const edged = (c, r) => kindOf(Math.max(0, Math.min(map.w - 1, c)), Math.max(0, Math.min(map.h - 1, r)));
  const cells = new Uint8Array(w * h);
  if (round <= 0) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells[y * w + x] = kindOf(Math.floor(x / t), Math.floor(y / t));
    return { w, h, cells };
  }
  // A cell is ground when at least half of the square around it is: sums of a padded copy.
  const p = round;
  const W = w + 2 * p + 1;
  const sums = new Uint32Array(W * (h + 2 * p + 1));
  for (let y = 0; y < h + 2 * p; y++) {
    let row = 0;
    for (let x = 0; x < w + 2 * p; x++) {
      if (edged(Math.floor((x - p) / t), Math.floor((y - p) / t))) row++;
      sums[(y + 1) * W + x + 1] = sums[y * W + x + 1] + row;
    }
  }
  const half = ((2 * p + 1) * (2 * p + 1)) / 2;
  const near = [[0, 0], [0, 1], [0, -1], [-1, 0], [1, 0], [-1, 1], [1, 1], [-1, -1], [1, -1]];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const n = sums[(y + 2 * p + 1) * W + x + 2 * p + 1] - sums[y * W + x + 2 * p + 1] - sums[(y + 2 * p + 1) * W + x] + sums[y * W + x];
      if (n < half) continue;
      // Its kind is its own tile's, or (on a rounded edge outside any tile) a neighbour's.
      const c = Math.floor(x / t);
      const r = Math.floor(y / t);
      let kind = 0;
      for (const [dc, dr] of near) if ((kind = edged(c + dc, r + dr))) break;
      cells[y * w + x] = kind || 1;
    }
  return { w, h, cells };
}

const kept = new WeakMap();
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** A hole taken out of cells: soft ground inside the circle is gone, hard ground stays. */
function bite(land, [cx, cy, r]) {
  const { w, h, cells } = land;
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++)
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++) if (cells[y * w + x] === 1 && (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) cells[y * w + x] = 0;
}

/**
 * The land with these holes out of it: {w, h, cells}. The same list gives the same object,
 * and a list one hole longer is made from the one before, so asking every tick costs nothing.
 */
export function landNow(land, holes = []) {
  if (!holes.length) return land;
  let list = kept.get(land);
  if (!list) kept.set(land, (list = []));
  let best = null;
  for (const e of list) if (e.holes.length <= holes.length && (!best || e.holes.length > best.holes.length) && e.holes.every((hole, i) => same(hole, holes[i]))) best = e;
  if (best && best.holes.length === holes.length) return best.land;
  const made = { holes: holes.map((hole) => hole.slice(0, 3)), land: { w: land.w, h: land.h, cells: new Uint8Array(best ? best.land.cells : land.cells) } };
  for (let i = best ? best.holes.length : 0; i < holes.length; i++) bite(made.land, holes[i]);
  list.push(made);
  if (list.length > 4) list.shift();
  return made.land;
}

/** What is at a point: 0 nothing (also outside the land), 1 soft, 2 hard. */
export function groundAt(land, x, y) {
  x = Math.round(x);
  y = Math.round(y);
  return x < 0 || y < 0 || x >= land.w || y >= land.h ? 0 : land.cells[y * land.w + x];
}
export const solidAt = (land, x, y) => groundAt(land, x, y) !== 0;

/** The first ground at or below a point, in its column: the y to stand on, or null. */
export function groundBelow(land, x, y) {
  x = Math.round(x);
  if (x < 0 || x >= land.w) return null;
  for (let at = Math.max(0, Math.round(y)); at < land.h; at++) if (land.cells[at * land.w + x] !== 0) return at;
  return null;
}

/**
 * Where a walker that stood at height y stands in the column x: it steps up at most `up` px
 * and comes down as far as the ground is. null: a wall higher than that, or no ground at all.
 */
export function standAt(land, x, y, up) {
  if (solidAt(land, x, y - up - 1)) return null;
  return groundBelow(land, x, y - up);
}

/** Which way the ground faces at a point: a unit vector [x, y] out of it ([0, -1] on flat ground). */
export function normalAt(land, x, y, reach = 3) {
  let nx = 0;
  let ny = 0;
  for (let dy = -reach; dy <= reach; dy++)
    for (let dx = -reach; dx <= reach; dx++)
      if (solidAt(land, x + dx, y + dy)) {
        nx -= dx;
        ny -= dy;
      }
  const len = Math.hypot(nx, ny);
  return len < 0.001 ? [0, -1] : [nx / len, ny / len];
}

/** How much soft and hard ground there is: {soft, hard} in cells (a level's size, what a match left). */
export function amount(land) {
  let soft = 0;
  let hard = 0;
  for (const v of land.cells) {
    if (v === 1) soft++;
    else if (v === 2) hard++;
  }
  return { soft, hard };
}
