// The art as it is written: a sheet's frames large enough to count the pixels, its
// animations moving, its colour swaps, and the palette. Pointing at a pixel gives the line
// and column of the sheet's file where that character is.
import { BOARD, MODE, el, esc, fileUrl, forwardKeys, host, pickables, pinEl, readText, t } from "/b/board.mjs";
import { parsePalette, parseSprite, swapped } from "/lib/formats.mjs";

/** A frame's pixels on a canvas, each `z` screen pixels, on a checked ground that shows what is clear. */
function paint(canvas, rgba, w, h, z) {
  canvas.width = w * z;
  canvas.height = h * z;
  const c = canvas.getContext("2d");
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      c.fillStyle = (x + y) % 2 ? "#3a3d48" : "#30333d";
      c.fillRect(x * z, y * z, z, z);
      if (rgba[i + 3]) {
        c.fillStyle = `rgba(${rgba[i]},${rgba[i + 1]},${rgba[i + 2]},${rgba[i + 3] / 255})`;
        c.fillRect(x * z, y * z, z, z);
      }
    }
}

export async function art({ root, game, kind, arg }) {
  forwardKeys();
  const palette = game.palette ? parsePalette(await readText(game.palette)) : null;
  if (kind === "palette") return showPalette(root, game, palette);
  if (!arg.endsWith(".sprite")) {
    root.innerHTML = `<div class="sheet-board"><h2>${esc(arg.split("/").pop())}</h2><div class="sub">${esc(arg)}</div><img class="art-image" alt="" src="${esc(fileUrl(arg))}"></div>`;
    const picks = pickables(root.firstElementChild, { board: BOARD, kind: "art" });
    picks.mark(root.querySelector("img"), { key: "image", place: { file: arg, what: "the picture" } });
    picks.pins();
    return;
  }
  const sheet = parseSprite(await readText(arg), palette);
  const z = Math.max(1, Math.floor(128 / Math.max(sheet.w, sheet.h)));
  root.innerHTML = `
    <div class="sheet-board">
      <h2>${esc(arg.split("/").pop().replace(/\.sprite$/, ""))}</h2>
      <div class="sub">${esc(arg)} · ${sheet.w} × ${sheet.h} · ${sheet.order.length} ${esc(t("Frames").toLowerCase())}${sheet.problems.length ? ` · ⚠ ${sheet.problems.length}` : ""}</div>
      <h3>${esc(t("Frames"))}</h3><div class="frames main"></div>
      ${Object.keys(sheet.anims).length ? `<h3>${esc(t("Animations"))}</h3><div class="frames anims"></div>` : ""}
      ${Object.keys(sheet.swaps).length ? `<h3>${esc(t("Colours"))}</h3><div class="frames swaps"></div>` : ""}
      <div class="status-line"></div>
    </div>`;
  const board = root.firstElementChild;
  const status = root.querySelector(".status-line");
  // The pins of comments on pixels are put on their frame (below), not by `pickables`.
  const picks = pickables(board, { board: BOARD, kind: "art" }, { loose: (th) => !String(th.anchor?.key ?? "").startsWith("px:") });
  const cells = {};
  let spot = null;
  const colour = (ch) => {
    const c = palette?.colors[ch];
    return c ? `${c.hex ?? "transparent"}${c.name ? ` ${c.name}` : ""}` : "?";
  };
  for (const name of sheet.order) {
    const f = sheet.frames[name];
    const cell = el(`<div class="cell"><canvas></canvas><div><span class="label">${esc(name)}${f.from ? ` <i>← ${esc(f.from)}</i>` : ""}</span></div></div>`);
    const canvas = cell.querySelector("canvas");
    const redraw = (mark) => {
      paint(canvas, f.rgba, sheet.w, sheet.h, z);
      if (!mark) return;
      const c = canvas.getContext("2d");
      c.strokeStyle = "#e0892b";
      c.lineWidth = 2;
      c.strokeRect(mark[0] * z + 1, mark[1] * z + 1, mark[2] * z - 2, mark[3] * z - 2);
    };
    redraw(null);
    cells[name] = { cell, redraw };
    const at = (e) => {
      const b = canvas.getBoundingClientRect();
      return [Math.min(sheet.w - 1, Math.max(0, Math.floor((e.clientX - b.left) / z))), Math.min(sheet.h - 1, Math.max(0, Math.floor((e.clientY - b.top) / z)))];
    };
    let from = null;
    canvas.addEventListener("pointermove", (e) => {
      const [x, y] = at(e);
      const ch = [...f.rows[y]][x];
      status.textContent = `${arg}:${f.lines[y]}:${x + 1} · ${ch} · ${colour(ch)} · ${t("frame")} ${name} (${x}, ${y})`;
      if (!host.picking) return;
      redraw(from ? [Math.min(x, from[0]), Math.min(y, from[1]), Math.abs(x - from[0]) + 1, Math.abs(y - from[1]) + 1] : [x, y, 1, 1]);
    });
    canvas.addEventListener("pointerleave", () => !from && redraw(spot?.name === name ? spot.rect : null));
    canvas.addEventListener("pointerdown", (e) => {
      if (!host.picking || e.button !== 0) return;
      e.preventDefault();
      from = at(e);
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointerup", (e) => {
      if (!host.picking || !from) return;
      const [x, y] = at(e);
      const [x0, x1, y0, y1] = [Math.min(x, from[0]), Math.max(x, from[0]), Math.min(y, from[1]), Math.max(y, from[1])];
      from = null;
      const rect = [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
      spot = { name, rect };
      redraw(rect);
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
    picks.mark(cell.querySelector(".label"), { key: `frame:${name}`, place: { file: arg, line: f.line, what: `frame ${name}${f.from ? ` (from ${f.from})` : ""}` } });
    root.querySelector(".frames.main").append(cell);
  }
  const timers = [];
  for (const a of Object.values(sheet.anims)) {
    const cell = el(`<div class="cell"><canvas></canvas><div><span class="label">${esc(a.name)} <i>${a.fps} fps · ${a.frames.length}</i></span></div></div>`);
    const canvas = cell.querySelector("canvas");
    const frames = a.frames.map((n) => sheet.frames[n]).filter(Boolean);
    let i = 0;
    const show = () => frames.length && paint(canvas, frames[i++ % frames.length].rgba, sheet.w, sheet.h, Math.max(1, Math.floor(z / 2)));
    show();
    if (MODE === "focus" && frames.length > 1) timers.push(setInterval(show, 1000 / a.fps));
    picks.mark(cell, { key: `anim:${a.name}`, place: { file: arg, line: a.line, what: `anim ${a.name} (${a.fps} fps: ${a.frames.join(" ")})` } });
    root.querySelector(".frames.anims").append(cell);
  }
  for (const s of Object.values(sheet.swaps)) {
    const cell = el(`<div class="cell"><canvas></canvas><div><span class="label">${esc(s.name)} <i>${esc(Object.entries(s.map).map(([a, b]) => `${a}>${b}`).join(" "))}</i></span></div></div>`);
    paint(cell.querySelector("canvas"), swapped(sheet, palette, s.name)[sheet.order[0]], sheet.w, sheet.h, Math.max(1, Math.floor(z / 2)));
    picks.mark(cell, { key: `swap:${s.name}`, place: { file: arg, line: s.line, what: `swap ${s.name}` } });
    root.querySelector(".frames.swaps").append(cell);
  }
  /** The pins of comments on pixels go on their frame; the others where `pickables` puts them. */
  function pixelPins() {
    for (const p of board.querySelectorAll(".pin.px")) p.remove();
    for (const th of host.threads) {
      const m = String(th.anchor?.key ?? "").match(/^px:(.+):(\d+),(\d+),(\d+),(\d+)$/);
      if (!m || !cells[m[1]]) continue;
      const pin = pinEl(th);
      pin.classList.add("px");
      pin.style.cssText = `position:absolute;left:${(Number(m[4]) + 1) * z}px;top:${Math.max(0, Number(m[3]) * z - 22)}px`;
      cells[m[1]].cell.append(pin);
    }
  }
  host.on("threads", pixelPins);
  host.on("draft", (m) => {
    if (m.on || !spot) return;
    cells[spot.name]?.redraw(null);
    spot = null;
  });
  picks.pins();
  pixelPins();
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
