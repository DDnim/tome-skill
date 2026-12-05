// engine/tilemap.js · v1 · rules
// A level written as text (one character is one tile) and what moves in it: which tile is
// where, what is solid, a box pushed through the level until it meets a wall.
//
// The text: `<word> <value>` lines, then `legend` with `<char> <sprite> <kind> <note>` lines,
// then `map` and the rows. `.` is nothing. Kinds mean what the game says; `solid` is a wall here.

/** The level's text → a map: {file, tile, head, legend, rows, lines, w, h, placed}. */
export function readMap(text, file, tile = 16) {
  const map = { file, tile, head: {}, legend: {}, rows: [], lines: [], w: 0, h: 0, placed: [] };
  let mode = "head";
  String(text).split("\n").forEach((raw, i) => {
    const line = raw.replace(/\s+$/, "");
    if (mode === "map") {
      if (!line) return;
      map.rows.push([...line]);
      map.lines.push(i + 1);
    } else if (!line.trim()) return;
    else if (line === "legend") mode = "legend";
    else if (line === "map") mode = "map";
    else if (mode === "legend") {
      const m = line.trim().match(/^(\S)\s+(\S+)\s+(\S+)(?:\s+(.*))?$/);
      if (m) map.legend[m[1]] = { ch: m[1], sprite: m[2], kind: m[3], note: m[4] ?? "" };
    } else {
      const m = line.match(/^(\S+)\s+(.*)$/);
      if (m) map.head[m[1]] = m[2];
    }
  });
  map.h = map.rows.length;
  map.w = map.rows.reduce((w, r) => Math.max(w, r.length), 0);
  // Everything the legend names, where it was written: the game makes its things from these.
  map.rows.forEach((row, r) =>
    row.forEach((ch, c) => {
      const leg = map.legend[ch];
      if (leg) map.placed.push({ ch, sprite: leg.sprite, kind: leg.kind, c, r, x: c * tile, y: r * tile, where: where(map, c, r) });
    }),
  );
  return map;
}

/** The character at a tile (`.` outside the level). */
export const tileAt = (map, c, r) => (r < 0 || r >= map.h || c < 0 ? "." : (map.rows[r][c] ?? "."));
/** The legend's kind of a tile, or null. */
export const kindAt = (map, c, r) => map.legend[tileAt(map, c, r)]?.kind ?? null;
export const solidAt = (map, c, r) => kindAt(map, c, r) === "solid";
/** Where a tile is written: "levels/1-1.txt:20:19" (the file's line and column, from 1). */
export const where = (map, c, r) => `${map.file}:${map.lines[r] ?? 0}:${c + 1}`;
/** The tile a point is in: [column, row]. */
export const tileOf = (map, x, y) => [Math.floor(x / map.tile), Math.floor(y / map.tile)];

/** The tiles a box touches: [{c, r, ch, kind}]. */
export function tilesIn(map, x, y, w, h) {
  const out = [];
  const t = map.tile;
  for (let r = Math.floor(y / t); r <= Math.floor((y + h - 0.001) / t); r++)
    for (let c = Math.floor(x / t); c <= Math.floor((x + w - 0.001) / t); c++) {
      const ch = tileAt(map, c, r);
      if (ch !== ".") out.push({ c, r, ch, kind: map.legend[ch]?.kind ?? null });
    }
  return out;
}

/** Whether a box is inside a wall. */
export function hits(map, x, y, w, h) {
  const t = map.tile;
  for (let r = Math.floor(y / t); r <= Math.floor((y + h - 0.001) / t); r++)
    for (let c = Math.floor(x / t); c <= Math.floor((x + w - 0.001) / t); c++) if (solidAt(map, c, r)) return true;
  return false;
}

/** Moves a box ({x, y, w, h}) sideways until a wall: whether it met one. */
export function moveX(map, e, dx) {
  e.x += dx;
  if (!hits(map, e.x, e.y, e.w, e.h)) return false;
  const t = map.tile;
  e.x = dx > 0 ? Math.floor((e.x + e.w) / t) * t - e.w : Math.floor(e.x / t) * t + t;
  return true;
}

/** Moves a box up or down until a wall: "floor", "ceiling" or null. */
export function moveY(map, e, dy) {
  e.y += dy;
  if (!hits(map, e.x, e.y, e.w, e.h)) return null;
  const t = map.tile;
  if (dy > 0) {
    e.y = Math.floor((e.y + e.h) / t) * t - e.h;
    return "floor";
  }
  e.y = Math.floor(e.y / t) * t + t;
  return "ceiling";
}

/** Whether two boxes overlap. */
export const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
