// The art as it is written: a sheet's frames large enough to count the pixels, its
// animations moving, its colour swaps, and the palette. Pointing at a pixel gives the line
// and column of the sheet's file where that character is. A sheet shown alone is painted
// too: one frame large, the palette's colours, a pencil, an eraser, a fill. A stroke is
// shown at once and goes to the page, which has it written into the sheet's file.
import { BOARD, EMBED, MODE, clamp, el, esc, fileUrl, forwardKeys, host, pickables, pinEl, readText, t } from "/b/board.mjs";
import { paintSprite, parsePalette, parseSprite, swapped } from "/lib/formats.mjs";

const grounds = new Map();
/** The checked ground that shows what is clear, a pixel a square. */
function ground(w, h) {
  const key = `${w}x${h}`;
  if (!grounds.has(key)) {
    const g = document.createElement("canvas");
    g.width = w;
    g.height = h;
    const c = g.getContext("2d");
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        c.fillStyle = (x + y) % 2 ? "#3a3d48" : "#30333d";
        c.fillRect(x, y, 1, 1);
      }
    grounds.set(key, g);
  }
  return grounds.get(key);
}
const small = document.createElement("canvas");

/** A frame's pixels on a canvas, each `z` screen pixels, on the checked ground. */
function paint(canvas, rgba, w, h, z) {
  if (canvas.width !== w * z) canvas.width = w * z;
  if (canvas.height !== h * z) canvas.height = h * z;
  small.width = w;
  small.height = h;
  small.getContext("2d").putImageData(new ImageData(rgba, w, h), 0, 0);
  const c = canvas.getContext("2d");
  c.imageSmoothingEnabled = false;
  c.drawImage(ground(w, h), 0, 0, w * z, h * z);
  c.drawImage(small, 0, 0, w * z, h * z);
}

/** The pixels of the straight line between two of them. */
function line(x0, y0, x1, y1) {
  const out = [];
  const [dx, dy, sx, sy] = [Math.abs(x1 - x0), -Math.abs(y1 - y0), x0 < x1 ? 1 : -1, y0 < y1 ? 1 : -1];
  let err = dx + dy;
  for (;;) {
    out.push([x0, y0]);
    if (x0 === x1 && y0 === y1) return out;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

/** The pixels of one colour that touch each other, from one of them. */
function region(rows, w, h, x, y) {
  const grid = rows.map((r) => [...r]);
  const ch = grid[y][x];
  const out = [];
  const seen = new Set([y * w + x]);
  const todo = [[x, y]];
  while (todo.length) {
    const [cx, cy] = todo.pop();
    out.push([cx, cy]);
    for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen.has(ny * w + nx) || grid[ny][nx] !== ch) continue;
      seen.add(ny * w + nx);
      todo.push([nx, ny]);
    }
  }
  return out;
}

export async function art({ root, game, kind, arg }) {
  const palette = game.palette ? parsePalette(await readText(game.palette)) : null;
  if (kind === "palette") {
    forwardKeys();
    return showPalette(root, game, palette);
  }
  if (!arg.endsWith(".sprite")) {
    forwardKeys();
    root.innerHTML = `<div class="sheet-board"><h2>${esc(arg.split("/").pop())}</h2><div class="sub">${esc(arg)}</div><img class="art-image" alt="" src="${esc(fileUrl(arg))}"></div>`;
    const picks = pickables(root.firstElementChild, { board: BOARD, kind: "art" });
    picks.mark(root.querySelector("img"), { key: "image", place: { file: arg, what: "the picture" } });
    picks.pins();
    return;
  }
  return showSheet(root, arg, palette, await readText(arg));
}

/** The brush's tools: what each is called, and its key. */
const TOOLS = [["pencil", t("Pencil"), "B"], ["eraser", t("Eraser"), "E"], ["fill", t("Fill"), "G"], ["pick", t("Take a colour"), "I"]];
/**
 * Embedded in an app the page always takes comments, so a sheet being painted holds them off,
 * and one tool more takes a comment on the pixels pointed at instead of painting them.
 */
const KIT = EMBED ? [...TOOLS, ["comment", t("Comment"), "C"]] : TOOLS;

function showSheet(root, arg, palette, first) {
  let text = first;
  let sheet = parseSprite(text, palette);
  root.innerHTML = `<div class="sheet-board"></div>`;
  const board = root.firstElementChild;
  // The pins of comments on pixels are put on their frame (below), not by `pickables`.
  const picks = pickables(board, { board: BOARD, kind: "art" }, { loose: (th) => !String(th.anchor?.key ?? "").startsWith("px:") });
  const colour = (ch) => {
    const c = palette?.colors[ch];
    return c ? `${c.hex ?? "transparent"}${c.name ? ` ${c.name}` : ""}` : "?";
  };
  /** The colour that is nothing: what the eraser paints. */
  const clear = palette?.order.find((ch) => !palette.colors[ch].hex) ?? null;
  /**
   * The brush. `frame`: the one painted; `ink`: the colour; `tool`; `undo` and `redo`: what
   * was painted ({frame, px: [[x, y, before, after]]}); `seq`: the strokes sent; `stroke`: the
   * one being drawn; `note`: what went wrong with the last one.
   */
  const ed = { frame: null, ink: palette?.order.find((ch) => palette.colors[ch].hex) ?? clear, tool: "pencil", undo: [], redo: [], seq: 0, stroke: null, note: "" };
  const mac = /Mac|iPhone|iPad/.test(navigator.platform ?? "");
  const z = () => Math.max(1, Math.floor(128 / Math.max(sheet.w, sheet.h)));
  /** The large frame fills what the board has across, up to a size a hand can aim at. */
  const bigZ = () => clamp(Math.floor(Math.min(Math.min(560, Math.max(120, board.clientWidth - 64)) / sheet.w, 380 / sheet.h)), 3, 40);
  /** A sheet is painted where it is shown alone, when its file reads without a problem. */
  const paintable = () => MODE === "focus" && Boolean(palette) && ed.ink !== null && sheet.problems.length === 0 && sheet.order.length > 0;
  /** What the board's parts are made from: when it is another, they are made again. */
  const shape = () => JSON.stringify([sheet.w, sheet.h, sheet.order.map((n) => [n, sheet.frames[n].from]), Object.values(sheet.anims).map((a) => [a.name, a.fps, a.frames]), Object.values(sheet.swaps).map((s) => [s.name, s.map]), sheet.problems, paintable()]);
  let built = "";
  let cells = {};
  let swaps = [];
  let timers = [];
  let spot = null;
  /** On the large frame: the pixel under the pointer, and while a comment is taken the pixels it would be on. */
  let hover = null;
  let aimed = null;
  let big = null;
  const say = (s) => board.querySelector(".status-line") && (board.querySelector(".status-line").textContent = s);
  /** Where a pixel of a frame is written, and what it is: the board's last line. */
  const where = (f, x, y) => {
    const ch = [...f.rows[y]][x];
    say(`${arg}:${f.lines[y]}:${x + 1} · ${ch} · ${colour(ch)} · ${t("frame")} ${f.name} (${x}, ${y})`);
  };

  function drawBig() {
    const f = sheet.frames[ed.frame];
    if (!big || !f) return;
    const Z = bigZ();
    paint(big, f.rgba, sheet.w, sheet.h, Z);
    const c = big.getContext("2d");
    if (Z >= 8) {
      c.fillStyle = "rgba(255, 255, 255, 0.07)";
      for (let x = 1; x < sheet.w; x++) c.fillRect(x * Z, 0, 1, sheet.h * Z);
      for (let y = 1; y < sheet.h; y++) c.fillRect(0, y * Z, sheet.w * Z, 1);
    }
    const kept = spot?.name === ed.frame ? spot.rect : null;
    const mark = host.picking ? (aimed ?? kept) : kept;
    if (mark) {
      c.strokeStyle = "#e0892b";
      c.lineWidth = 2;
      c.strokeRect(mark[0] * Z + 1, mark[1] * Z + 1, mark[2] * Z - 2, mark[3] * Z - 2);
    } else if (hover && !host.picking) {
      // The pixel the brush is over: a line that shows on any colour.
      c.lineWidth = 1;
      c.strokeStyle = "rgba(0, 0, 0, 0.7)";
      c.strokeRect(hover[0] * Z + 0.5, hover[1] * Z + 0.5, Z - 1, Z - 1);
      c.strokeStyle = "#ffffff";
      c.strokeRect(hover[0] * Z + 1.5, hover[1] * Z + 1.5, Z - 3, Z - 3);
    }
  }

  /** A canvas of a frame takes a comment on a pixel, or on the pixels dragged over. `of()`: the frame's name; `zoom()`: screen pixels a pixel; `mark(rect)`: draws it with those outlined. */
  function pickOn(canvas, of, zoom, mark) {
    const at = (e) => {
      const b = canvas.getBoundingClientRect();
      return [clamp(Math.floor((e.clientX - b.left) / zoom()), 0, sheet.w - 1), clamp(Math.floor((e.clientY - b.top) / zoom()), 0, sheet.h - 1)];
    };
    let from = null;
    canvas.addEventListener("pointermove", (e) => {
      const f = sheet.frames[of()];
      if (!f) return;
      const [x, y] = at(e);
      where(f, x, y);
      if (!host.picking) return;
      mark(from ? [Math.min(x, from[0]), Math.min(y, from[1]), Math.abs(x - from[0]) + 1, Math.abs(y - from[1]) + 1] : [x, y, 1, 1]);
    });
    canvas.addEventListener("pointerleave", () => host.picking && !from && mark(spot?.name === of() ? spot.rect : null));
    canvas.addEventListener("pointerdown", (e) => {
      if (!host.picking || e.button !== 0) return;
      e.preventDefault();
      from = at(e);
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointerup", (e) => {
      const f = sheet.frames[of()];
      if (!host.picking || !from || !f) return;
      const name = f.name;
      const [x, y] = at(e);
      const [x0, x1, y0, y1] = [Math.min(x, from[0]), Math.max(x, from[0]), Math.min(y, from[1]), Math.max(y, from[1])];
      from = null;
      const rect = [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
      spot = { name, rect };
      aimed = null;
      cells[name]?.redraw(rect);
      drawBig();
      const one = x0 === x1 && y0 === y1;
      const ch = [...f.rows[y0]][x0];
      host.send({
        type: "pick",
        anchor: {
          board: BOARD,
          kind: "art",
          key: `px:${name}:${x0},${y0},${x1},${y1}`,
          ...(one
            ? { place: { file: arg, line: f.lines[y0], col: x0 + 1, ch, what: `frame ${name}, pixel (${x0}, ${y0}): ${colour(ch)}`, text: f.rows[y0] } }
            : { area: { file: arg, lines: [f.lines[y0], f.lines[y1]], cols: [x0 + 1, x1 + 1], text: f.rows.slice(y0, y1 + 1).map((r) => [...r].slice(x0, x1 + 1).join("")).join("\n"), what: `frame ${name}, ${x1 - x0 + 1} × ${y1 - y0 + 1} px from (${x0}, ${y0})` } }),
        },
      });
    });
    return at;
  }

  // ---- the brush ----

  const keep = () => host.send({ type: "session", session: { art: 1, frame: ed.frame, ink: ed.ink, tool: ed.tool, undo: ed.undo.slice(-60), redo: ed.redo.slice(-60) } });

  /** Paints pixels of a frame in what is shown here ([[x, y, character]]): what changed, [[x, y, before, after]]. */
  function put(frame, pixels) {
    let out;
    try {
      out = paintSprite(text, palette, frame, pixels);
    } catch (e) {
      ed.note = String(e?.message ?? e);
      refresh();
      return [];
    }
    if (out.changed.length === 0) return [];
    text = out.text;
    sheet = parseSprite(text, palette);
    refresh();
    return out.changed;
  }
  /** Has the page write them into the file. */
  const send = (frame, pixels) => host.send({ type: "paint", seq: ++ed.seq, frame, pixels });
  /** A stroke that is done: sent, and kept to be taken back. */
  function done(frame, px) {
    if (px.length === 0) return;
    ed.undo.push({ frame, px });
    if (ed.undo.length > 200) ed.undo.shift();
    ed.redo = [];
    ed.note = "";
    send(frame, px.map(([x, y, , after]) => [x, y, after]));
    keep();
    refresh();
  }
  /** Takes the last stroke back (`back`), or paints again the last one taken back. */
  function again(back) {
    const op = (back ? ed.undo : ed.redo).pop();
    if (!op || ed.stroke) return void (op && (back ? ed.undo : ed.redo).push(op));
    (back ? ed.redo : ed.undo).push(op);
    if (!sheet.frames[op.frame]) return void refresh();
    const pixels = op.px.map(([x, y, before, after]) => [x, y, back ? before : after]);
    ed.frame = op.frame;
    ed.note = "";
    if (put(op.frame, pixels).length) send(op.frame, pixels);
    keep();
    refresh();
  }
  function setTool(tool) {
    ed.tool = tool;
    keep();
    refresh();
  }

  function wireBig() {
    const at = pickOn(big, () => ed.frame, bigZ, (rect) => {
      aimed = rect;
      drawBig();
    });
    const dab = (points) => {
      const s = ed.stroke;
      for (const [x, y, before, after] of put(s.frame, points.map(([x, y]) => [x, y, s.ink]))) {
        const key = y * sheet.w + x;
        if (!s.first.has(key)) s.first.set(key, before);
        s.now.set(key, after);
      }
      where(sheet.frames[s.frame], ...points.at(-1));
    };
    big.addEventListener("pointerdown", (e) => {
      if (host.picking || (e.button !== 0 && e.button !== 2) || ed.stroke) return;
      e.preventDefault();
      const f = sheet.frames[ed.frame];
      const [x, y] = at(e);
      if (e.button === 2 || e.altKey || ed.tool === "pick") {
        ed.ink = [...f.rows[y]][x];
        if (ed.tool !== "fill") ed.tool = "pencil";
        keep();
        return void refresh();
      }
      const ink = ed.tool === "eraser" ? clear : ed.ink;
      if (ink === null) return;
      if (ed.tool === "fill") {
        done(ed.frame, put(ed.frame, region(f.rows, sheet.w, sheet.h, x, y).map(([px, py]) => [px, py, ink])));
        return void where(sheet.frames[ed.frame], x, y);
      }
      big.setPointerCapture(e.pointerId);
      ed.stroke = { frame: ed.frame, ink, last: [x, y], first: new Map(), now: new Map() };
      dab([[x, y]]);
    });
    big.addEventListener("pointermove", (e) => {
      const [x, y] = at(e);
      const s = ed.stroke;
      if (s && (x !== s.last[0] || y !== s.last[1])) {
        dab(line(s.last[0], s.last[1], x, y));
        s.last = [x, y];
      }
      if (hover?.[0] === x && hover?.[1] === y) return;
      hover = [x, y];
      if (!host.picking) drawBig();
    });
    const end = () => {
      const s = ed.stroke;
      if (!s) return;
      ed.stroke = null;
      done(s.frame, [...s.first].map(([key, before]) => [key % sheet.w, Math.floor(key / sheet.w), before, s.now.get(key)]).filter((p) => p[2] !== p[3]));
    };
    big.addEventListener("pointerup", end);
    big.addEventListener("pointercancel", end);
    big.addEventListener("pointerleave", () => {
      hover = null;
      if (!host.picking) drawBig();
    });
    big.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  // ---- the board's parts ----

  function build() {
    for (const timer of timers) clearInterval(timer);
    timers = [];
    picks.clear();
    cells = {};
    swaps = [];
    big = null;
    hover = null;
    if (!sheet.frames[ed.frame]) ed.frame = sheet.order[0] ?? null;
    if (!palette?.colors[ed.ink]) ed.ink = palette?.order.find((ch) => palette.colors[ch].hex) ?? clear;
    built = shape();
    const can = paintable();
    const mod = mac ? "⌘" : "Ctrl ";
    board.innerHTML = `
      <h2>${esc(arg.split("/").pop().replace(/\.sprite$/, ""))}</h2>
      <div class="sub"></div>
      ${MODE === "focus" && sheet.problems.length ? `<div class="mend"><b>${esc(t("This sheet's file has problems. Mend them in the file, then paint."))}</b>${sheet.problems.slice(0, 4).map((p) => `<div>${esc(arg)}:${p.line} · ${esc(p.problem)}</div>`).join("")}</div>` : ""}
      ${can
        ? `<div class="easel">
            <div class="pad"><canvas class="big"></canvas></div>
            <div class="kit">
              <div class="tools">
                ${KIT.map(([tool, name, key]) => `<button data-tool="${tool}"${tool === "eraser" && clear === null ? " disabled" : ""}>${esc(name)}<kbd>${key}</kbd></button>`).join("")}
                <button data-do="undo">${esc(t("Undo"))}<kbd>${mod}Z</kbd></button>
                <button data-do="redo">${esc(t("Redo"))}<kbd>⇧${mod}Z</kbd></button>
              </div>
              <div class="inks">${palette.order.map((ch) => `<button class="ink" data-ch="${esc(ch)}" title="${esc(`${ch} · ${colour(ch)}`)}"><span class="chip${palette.colors[ch].hex ? "" : " clear"}"${palette.colors[ch].hex ? ` style="background:${esc(palette.colors[ch].hex)}"` : ""}></span><span class="ch">${esc(ch)}</span></button>`).join("")}</div>
              <div class="now"></div>
              <div class="how">${esc(t("Click a frame below to paint it. Right-click a pixel to take its colour. What you paint is written into the sheet's file."))}</div>
            </div>
          </div>`
        : ""}
      <h3>${esc(t("Frames"))}</h3><div class="frames main"></div>
      ${Object.keys(sheet.anims).length ? `<h3>${esc(t("Animations"))}</h3><div class="frames anims"></div>` : ""}
      ${Object.keys(sheet.swaps).length ? `<h3>${esc(t("Colours"))}</h3><div class="frames swaps"></div>` : ""}
      <div class="status-line"></div>`;
    for (const name of sheet.order) {
      const cell = el(`<div class="cell"><canvas></canvas><div><span class="label"></span></div></div>`);
      const canvas = cell.querySelector("canvas");
      const redraw = (mark) => {
        const f = sheet.frames[name];
        paint(canvas, f.rgba, sheet.w, sheet.h, z());
        if (!mark) return;
        const c = canvas.getContext("2d");
        c.strokeStyle = "#e0892b";
        c.lineWidth = 2;
        c.strokeRect(mark[0] * z() + 1, mark[1] * z() + 1, mark[2] * z() - 2, mark[3] * z() - 2);
      };
      cells[name] = { cell, redraw, label: cell.querySelector(".label") };
      pickOn(canvas, () => name, z, redraw);
      if (can)
        cell.addEventListener("click", () => {
          if (host.picking || ed.frame === name) return;
          ed.frame = name;
          keep();
          refresh();
        });
      board.querySelector(".frames.main").append(cell);
    }
    for (const a of Object.values(sheet.anims)) {
      const cell = el(`<div class="cell"><canvas></canvas><div><span class="label">${esc(a.name)} <i>${a.fps} fps · ${a.frames.length}</i></span></div></div>`);
      const canvas = cell.querySelector("canvas");
      let i = 0;
      // The frames as they are now: an animation shows a stroke on its next frame.
      const show = () => {
        const frames = sheet.anims[a.name]?.frames.map((n) => sheet.frames[n]).filter(Boolean) ?? [];
        if (frames.length) paint(canvas, frames[i++ % frames.length].rgba, sheet.w, sheet.h, Math.max(1, Math.floor(z() / 2)));
      };
      show();
      if (MODE === "focus" && a.frames.length > 1) timers.push(setInterval(show, 1000 / a.fps));
      cells[`anim:${a.name}`] = { cell, redraw: () => {} };
      board.querySelector(".frames.anims").append(cell);
    }
    for (const s of Object.values(sheet.swaps)) {
      const cell = el(`<div class="cell"><canvas></canvas><div><span class="label">${esc(s.name)} <i>${esc(Object.entries(s.map).map(([a, b]) => `${a}>${b}`).join(" "))}</i></span></div></div>`);
      swaps.push({ name: s.name, cell, canvas: cell.querySelector("canvas") });
      board.querySelector(".frames.swaps").append(cell);
    }
    if (can) {
      big = board.querySelector("canvas.big");
      wireBig();
      for (const b of board.querySelectorAll("[data-tool]")) b.addEventListener("click", () => setTool(b.dataset.tool));
      board.querySelector('[data-do="undo"]').addEventListener("click", () => again(true));
      board.querySelector('[data-do="redo"]').addEventListener("click", () => again(false));
      for (const b of board.querySelectorAll(".ink"))
        b.addEventListener("click", () => {
          ed.ink = b.dataset.ch;
          if (ed.tool === "eraser" || ed.tool === "pick" || ed.tool === "comment") ed.tool = "pencil";
          keep();
          refresh();
        });
    }
    refresh();
    picks.pins();
    pixelPins();
  }

  /** Draws the pixels again, and says where each part is written now. */
  function refresh() {
    board.querySelector(".sub").textContent = `${arg} · ${sheet.w} × ${sheet.h} · ${sheet.order.length} ${t("Frames").toLowerCase()}${sheet.problems.length ? ` · ⚠ ${sheet.problems.length}` : ""}`;
    for (const name of sheet.order) {
      const f = sheet.frames[name];
      const c = cells[name];
      if (!c) continue;
      c.redraw(spot?.name === name ? spot.rect : null);
      c.cell.classList.toggle("on", Boolean(big) && name === ed.frame);
      c.label.innerHTML = `${esc(name)}${f.from ? ` <i>← ${esc(f.from)}</i>` : ""}`;
      picks.mark(c.label, { key: `frame:${name}`, place: { file: arg, line: f.line, what: `frame ${name}${f.from ? ` (from ${f.from})` : ""}` } });
    }
    for (const a of Object.values(sheet.anims)) if (cells[`anim:${a.name}`]) picks.mark(cells[`anim:${a.name}`].cell, { key: `anim:${a.name}`, place: { file: arg, line: a.line, what: `anim ${a.name} (${a.fps} fps: ${a.frames.join(" ")})` } });
    for (const s of swaps) {
      if (!sheet.swaps[s.name]) continue;
      paint(s.canvas, swapped(sheet, palette, s.name)[sheet.order[0]], sheet.w, sheet.h, Math.max(1, Math.floor(z() / 2)));
      picks.mark(s.cell, { key: `swap:${s.name}`, place: { file: arg, line: sheet.swaps[s.name].line, what: `swap ${s.name}` } });
    }
    if (EMBED) host.hold(Boolean(big) && ed.tool !== "comment");
    if (!big) return;
    drawBig();
    const f = sheet.frames[ed.frame];
    for (const b of board.querySelectorAll("[data-tool]")) b.classList.toggle("on", b.dataset.tool === ed.tool);
    for (const b of board.querySelectorAll(".ink")) b.classList.toggle("on", b.dataset.ch === (ed.tool === "eraser" ? clear : ed.ink));
    board.querySelector('[data-do="undo"]').disabled = ed.undo.length === 0;
    board.querySelector('[data-do="redo"]').disabled = ed.redo.length === 0;
    const now = board.querySelector(".now");
    now.classList.toggle("bad", Boolean(ed.note));
    now.textContent = ed.note ? `${t("Not written into the file")}: ${ed.note}` : `${t("frame")} ${ed.frame}${f?.from ? ` ← ${f.from}` : ""} · ${ed.tool === "eraser" ? `${clear} · ${colour(clear)}` : `${ed.ink} · ${colour(ed.ink)}`}`;
  }

  /** The file as it is now: what is shown follows it. */
  function follow(next) {
    text = next;
    sheet = parseSprite(text, palette);
    if (shape() !== built) build();
    else refresh();
  }

  /** The pins of comments on pixels go on their frame; the others where `pickables` puts them. */
  function pixelPins() {
    for (const p of board.querySelectorAll(".pin.px")) p.remove();
    for (const th of host.threads) {
      const m = String(th.anchor?.key ?? "").match(/^px:(.+):(\d+),(\d+),(\d+),(\d+)$/);
      if (!m || !cells[m[1]]) continue;
      const pin = pinEl(th);
      pin.classList.add("px");
      pin.style.cssText = `position:absolute;left:${(Number(m[4]) + 1) * z()}px;top:${Math.max(0, Number(m[3]) * z() - 22)}px`;
      cells[m[1]].cell.append(pin);
    }
  }
  host.on("threads", pixelPins);
  host.on("draft", (m) => {
    if (m.on || !spot) return;
    const name = spot.name;
    spot = null;
    cells[name]?.redraw(null);
    drawBig();
  });
  // The page says it again whenever it draws: only a change is one.
  let picking = false;
  host.on("pick", () => {
    if (host.picking === picking) return;
    picking = host.picking;
    hover = null;
    aimed = null;
    drawBig();
  });
  // The page had a stroke written: the file's text after it, or why it was not.
  host.on("painted", async (m) => {
    if (m.failed) {
      // What the file holds is what is shown: the stroke that was not written goes, and with it what could be taken back.
      ed.undo = [];
      ed.redo = [];
      try {
        follow(await readText(arg));
      } catch {
        // The file is away: what is shown stays.
      }
      ed.note = String(m.failed);
      keep();
      return void refresh();
    }
    if (m.seq === ed.seq && !ed.stroke && typeof m.text === "string" && m.text !== text) follow(m.text);
  });
  // The board shown again (another board in between, or the file rewritten): the brush as it was left.
  host.on("hello", (m) => {
    const s = m.session;
    if (!s || s.art !== 1) return;
    const ops = (list) => (Array.isArray(list) ? list.filter((op) => op && typeof op.frame === "string" && Array.isArray(op.px)) : []);
    if (typeof s.frame === "string" && sheet.frames[s.frame]) ed.frame = s.frame;
    if (typeof s.ink === "string" && palette?.colors[s.ink]) ed.ink = s.ink;
    if (TOOLS.some(([tool]) => tool === s.tool) && (s.tool !== "eraser" || clear !== null)) ed.tool = s.tool;
    ed.undo = ops(s.undo);
    ed.redo = ops(s.redo);
    refresh();
  });
  forwardKeys((e) => {
    if (!big || (host.picking && !EMBED)) return false;
    const tool = KIT.find(([, , key]) => key === e.key.toUpperCase());
    if (!tool || (tool[0] === "eraser" && clear === null)) return false;
    setTool(tool[0]);
    return true;
  });
  addEventListener("keydown", (e) => {
    if (!big || !(e.metaKey || e.ctrlKey) || e.altKey || e.target.closest?.("input, textarea, select")) return;
    const key = e.key.toLowerCase();
    if (key !== "z" && key !== "y") return;
    e.preventDefault();
    again(key === "z" && !e.shiftKey);
  });
  build();
}

function showPalette(root, game, palette) {
  root.innerHTML = `<div class="sheet-board"><h2>${esc(t("Palette"))}</h2><div class="sub">${esc(game.palette ?? "")} · ${palette ? palette.order.length : 0}</div><div class="swatches"></div></div>`;
  const picks = pickables(root.firstElementChild, { board: BOARD, kind: "palette" });
  for (const ch of palette?.order ?? []) {
    const c = palette.colors[ch];
    const node = el(`<div class="swatch"><span class="chip${c.hex ? "" : " clear"}"${c.hex ? ` style="background:${esc(c.hex)}"` : ""}></span><span class="ch">${esc(ch)}</span><span><div>${esc(c.name || "")}</div><div class="hex">${esc(c.hex ?? "transparent")}</div></span></div>`);
    picks.mark(node, { key: `colour:${ch}`, place: { file: game.palette, line: c.line, ch, what: `colour ${ch}: ${c.hex ?? "transparent"} ${c.name}` } });
    root.querySelector(".swatches").append(node);
  }
  picks.pins();
}
