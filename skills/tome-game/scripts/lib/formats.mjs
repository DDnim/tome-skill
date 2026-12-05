// The text formats of a game folder, read the same way in the page and in
// Node: a palette (one character is one colour), a sprite sheet (frames of
// rows of those characters) and a level (one character is one tile). Each
// reader also says what is wrong, with the line of the file (from 1).

/** `art/palette.txt`: `<char> <#rrggbb | transparent> <note…>` a line. → {colors: {ch: {ch, hex, name, rgba, line}}, order, problems}. */
export function parsePalette(text) {
  const colors = {};
  const order = [];
  const problems = [];
  String(text).split("\n").forEach((raw, i) => {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) return;
    const m = line.match(/^(\S)\s+(transparent|#[0-9a-fA-F]{6})(?:\s+(.*))?$/);
    if (!m) return void problems.push({ line: i + 1, problem: "a palette line is `<one character> <#rrggbb or transparent> <note>`" });
    if (m[1] === "@") problems.push({ line: i + 1, problem: "`@` can not be a colour: a sprite's `@<row>` line means something else" });
    if (colors[m[1]]) return void problems.push({ line: i + 1, problem: `\`${m[1]}\` is already a colour (line ${colors[m[1]].line})` });
    const hex = m[2] === "transparent" ? null : m[2].toLowerCase();
    colors[m[1]] = { ch: m[1], hex, name: m[3] ?? "", line: i + 1, rgba: hex ? [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), 255] : [0, 0, 0, 0] };
    order.push(m[1]);
  });
  if (order.length === 0) problems.push({ line: 1, problem: "no colours" });
  return { colors, order, problems };
}

/**
 * `art/<name>.sprite`:
 *
 *   size 16 16
 *   frame idle                 a frame: `size` rows of `size` characters follow
 *   frame run-1 from idle      starts as a copy of idle; only the rows that differ follow
 *   @13                        the next row written is row 13 (from 0)
 *   anim run 10 run-1 run-2    an animation: its name, frames a second, its frames
 *   swap blue r>b R>B          the same sheet with colours swapped, under a name
 *
 * → {w, h, frames: {name: {name, from, rows, own, lines, rgba}}, order, anims, swaps, problems}.
 * `lines[y]`: the file's line that row y was written on (the base frame's, when it was not written again).
 */
export function parseSprite(text, palette) {
  const colors = palette?.colors ?? {};
  const sheet = { w: 16, h: 16, frames: {}, order: [], anims: {}, swaps: {}, problems: [] };
  const bad = (line, problem) => sheet.problems.push({ line, problem });
  let cur = null;
  let at = 0;
  let sized = false;
  String(text).split("\n").forEach((raw, i) => {
    const n = i + 1;
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) return;
    let m;
    if ((m = line.match(/^size\s+(\d+)\s+(\d+)$/))) {
      if (sheet.order.length) return void bad(n, "`size` comes before the first frame");
      sheet.w = Number(m[1]);
      sheet.h = Number(m[2]);
      sized = true;
      if (sheet.w < 1 || sheet.h < 1 || sheet.w > 256 || sheet.h > 256) bad(n, "a frame is 1 to 256 px a side");
      return;
    }
    if ((m = line.match(/^frame\s+(\S+)(?:\s+from\s+(\S+))?$/))) {
      const base = m[2] ? sheet.frames[m[2]] : null;
      if (m[2] && !base) bad(n, `frame ${m[1]}: there is no frame ${m[2]} above it to start from`);
      if (sheet.frames[m[1]]) bad(n, `frame ${m[1]} is written twice`);
      cur = {
        name: m[1],
        from: base ? m[2] : null,
        line: n,
        rows: base ? base.rows.slice() : Array(sheet.h).fill(".".repeat(sheet.w)),
        lines: base ? base.lines.slice() : Array(sheet.h).fill(n),
        own: [],
      };
      if (!sheet.frames[m[1]]) sheet.order.push(m[1]);
      sheet.frames[m[1]] = cur;
      at = 0;
      return;
    }
    if ((m = line.match(/^@(\d+)$/))) {
      at = Number(m[1]);
      return;
    }
    if ((m = line.match(/^anim\s+(\S+)\s+(\d+(?:\.\d+)?)\s+(.+)$/))) {
      sheet.anims[m[1]] = { name: m[1], fps: Number(m[2]), frames: m[3].trim().split(/\s+/), line: n };
      return;
    }
    if ((m = line.match(/^swap\s+(\S+)\s+(.+)$/))) {
      const map = {};
      for (const pair of m[2].trim().split(/\s+/)) {
        const p = [...pair];
        if (p.length !== 3 || p[1] !== ">") bad(n, `swap ${m[1]}: \`${pair}\` is not \`<from>><to>\``);
        else map[p[0]] = p[2];
      }
      sheet.swaps[m[1]] = { name: m[1], map, line: n };
      return;
    }
    if (/\s/.test(line.trim())) return void bad(n, "not a row of pixels and not `size`, `frame`, `@<row>`, `anim` or `swap`");
    if (!cur) return void bad(n, "a row of pixels before any `frame`");
    const chars = [...line];
    if (chars.length !== sheet.w) bad(n, `frame ${cur.name}, row ${at}: ${chars.length} characters, the sheet is ${sheet.w} wide`);
    if (at >= sheet.h) bad(n, `frame ${cur.name}: more than ${sheet.h} rows`);
    else {
      cur.rows[at] = chars.slice(0, sheet.w).join("").padEnd(sheet.w, ".");
      cur.lines[at] = n;
      cur.own.push(at);
    }
    for (const [x, ch] of chars.entries()) if (!colors[ch] && palette) bad(n, `frame ${cur.name}, row ${at}, column ${x}: \`${ch}\` is not in the palette`);
    at++;
  });
  if (!sized) bad(1, "no `size <w> <h>` line");
  if (sheet.order.length === 0) bad(1, "no frames");
  for (const f of Object.values(sheet.frames)) {
    if (!f.from && f.own.length !== sheet.h && f.own.length > 0) bad(f.line, `frame ${f.name}: ${f.own.length} rows written, the sheet is ${sheet.h} high`);
    f.rgba = paint(f.rows, sheet.w, sheet.h, colors);
  }
  for (const a of Object.values(sheet.anims)) {
    for (const name of a.frames) if (!sheet.frames[name]) bad(a.line, `anim ${a.name}: there is no frame ${name}`);
    if (!(a.fps > 0)) bad(a.line, `anim ${a.name}: frames a second is a number above 0`);
  }
  for (const s of Object.values(sheet.swaps)) {
    for (const [from, to] of Object.entries(s.map)) for (const ch of [from, to]) if (palette && !colors[ch]) bad(s.line, `swap ${s.name}: \`${ch}\` is not in the palette`);
  }
  return sheet;
}

function paint(rows, w, h, colors) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  rows.forEach((row, y) => [...row].forEach((ch, x) => x < w && y < h && rgba.set(colors[ch]?.rgba ?? [255, 0, 255, 255], (y * w + x) * 4)));
  return rgba;
}

/** A sheet's frames with a swap's colours: {name: rgba}. */
export function swapped(sheet, palette, swap) {
  const map = sheet.swaps[swap]?.map ?? {};
  const out = {};
  for (const [name, f] of Object.entries(sheet.frames)) out[name] = paint(f.rows.map((r) => [...r].map((ch) => map[ch] ?? ch).join("")), sheet.w, sheet.h, palette.colors);
  return out;
}

/**
 * `levels/<name>.txt`:
 *
 *   title 1-1 Night wood        any `<word> <value>` lines first (the game reads what it wants)
 *   legend
 *     # moss   solid   mossy ground        `<char> <sprite> <kind> <note…>`
 *     b beetle enemy   walks to and fro
 *   map
 *   ....P......b....            one row of the level a line, one character a tile; `.` is nothing
 *
 * → {head, title, legend: {ch: {ch, sprite, kind, note, line}}, rows, lines, w, h, mapLine, problems}.
 * `lines[r]`: the file's line of row r. Column c of row r is that line's character c + 1.
 */
export function parseLevel(text) {
  const lv = { head: {}, title: "", legend: {}, rows: [], lines: [], w: 0, h: 0, mapLine: 0, problems: [] };
  const bad = (line, problem) => lv.problems.push({ line, problem });
  let mode = "head";
  String(text).split("\n").forEach((raw, i) => {
    const n = i + 1;
    const line = raw.replace(/\s+$/, "");
    if (mode === "map") {
      if (!line) return;
      lv.rows.push(line);
      lv.lines.push(n);
      return;
    }
    if (!line.trim()) return;
    if (line === "legend") return void (mode = "legend");
    if (line === "map") {
      mode = "map";
      lv.mapLine = n + 1;
      return;
    }
    if (mode === "legend") {
      const m = line.trim().match(/^(\S)\s+(\S+)\s+(\S+)(?:\s+(.*))?$/);
      if (!m) return void bad(n, "a legend line is `<one character> <sprite> <kind> <note>`");
      if (m[1] === ".") bad(n, "`.` is nothing: it can not be in the legend");
      if (lv.legend[m[1]]) bad(n, `\`${m[1]}\` is already in the legend (line ${lv.legend[m[1]].line})`);
      lv.legend[m[1]] = { ch: m[1], sprite: m[2], kind: m[3], note: m[4] ?? "", line: n };
      return;
    }
    const m = line.match(/^(\S+)\s+(.*)$/);
    if (!m) return void bad(n, "before `legend`, a line is `<word> <value>`");
    lv.head[m[1]] = m[2];
  });
  lv.title = lv.head.title ?? "";
  lv.h = lv.rows.length;
  lv.w = lv.rows.reduce((w, r) => Math.max(w, [...r].length), 0);
  if (mode !== "map") bad(1, "no `map` line: the level's rows come after it");
  else if (lv.h === 0) bad(lv.mapLine, "no rows after `map`");
  lv.rows.forEach((row, r) => {
    const chars = [...row];
    if (chars.length !== lv.w) bad(lv.lines[r], `row ${r}: ${chars.length} characters, the widest row has ${lv.w}`);
    chars.forEach((ch, c) => ch !== "." && !lv.legend[ch] && bad(lv.lines[r], `row ${r}, column ${c}: \`${ch}\` is not in the legend`));
  });
  return lv;
}

/** The character at a tile (`.` outside the level). */
export function tileAt(lv, c, r) {
  return r < 0 || r >= lv.h || c < 0 ? "." : ([...lv.rows[r]][c] ?? ".");
}

/** Where a tile is written: "levels/1-1.txt:20:19" (line and column, both from 1). */
export function tilePlace(lv, file, c, r) {
  return `${file}:${lv.lines[r] ?? lv.mapLine + r}:${c + 1}`;
}
