// A level as it is written: the whole of it drawn by the game's own picture, with the grid
// and the characters of its text over it, and its legend. Pointing at a tile gives the line
// and column of the level's file where it is written; dragging gives the rows and columns.
import { BOARD, MODE, clamp, el, esc, forwardKeys, host, pickables, pinEl, t } from "/b/board.mjs";
import { parseLevel, tileAt, tilePlace } from "/lib/formats.mjs";
import { artOf, openScene } from "/lib/run.mjs";

export async function level({ root, game, load, arg }) {
  const g = await load();
  const { scene, world } = openScene(g, arg);
  const lv = parseLevel(g.files[scene.level] ?? "");
  const art = artOf(g);
  const T = game.tile;
  const size = Array.isArray(world.size) ? world.size : [lv.w * T, lv.h * T];
  const frame = { w: size[0], h: size[1], data: new Uint8ClampedArray(size[0] * size[1] * 4) };
  const state = g.rules.init(world, g.tuning, 1);
  g.picture.draw(frame, state, world, art, [0, 0], { whole: true });
  const things = g.rules.things?.(state, world) ?? [];
  const count = {};
  for (const row of lv.rows) for (const ch of row) count[ch] = (count[ch] ?? 0) + 1;

  root.innerHTML = `
    <div class="sheet-board">
      <h2>${esc(scene.title)}</h2>
      <div class="sub">${esc(scene.level)} · ${lv.w} × ${lv.h} · ${T} px</div>
      <div class="level-tools"><button class="grid on">${esc(t("Grid"))}</button><button class="letters">${esc(t("Letters"))}</button><button class="out">−</button><span class="k mono"></span><button class="in">+</button></div>
      <div class="level-scroll"><div class="level-pic"><canvas class="px" width="${size[0]}" height="${size[1]}"></canvas><canvas class="over"></canvas><div class="pins"></div></div></div>
      <h3>${esc(t("Legend"))}</h3>
      <table class="legend"><tbody></tbody></table>
      <div class="status-line"></div>
    </div>`;
  const $ = (sel) => root.querySelector(sel);
  const pic = $(".level-pic");
  const px = $("canvas.px");
  const over = $("canvas.over");
  const status = $(".status-line");
  px.getContext("2d").putImageData(new ImageData(frame.data, size[0], size[1]), 0, 0);
  const ui = { k: 1, grid: true, letters: false, hot: null, spot: null, drag: null };

  const picks = pickables($(".legend"), { board: BOARD, kind: "level", scene: scene.name }, { loose: () => false });
  for (const leg of Object.values(lv.legend)) {
    const tr = el(`<tr><td>${esc(leg.ch)}</td><td>${esc(leg.sprite)}</td><td>${esc(leg.kind)}</td><td class="dim">${esc(leg.note)}</td><td class="n">× ${count[leg.ch] ?? 0}</td></tr>`);
    $(".legend tbody").append(tr);
    picks.mark(tr, { key: `legend:${leg.ch}`, place: { file: scene.level, line: leg.line, ch: leg.ch, what: `legend: ${leg.sprite} (${leg.kind})` } });
  }

  /**
   * On the canvas the whole level is in sight; alone, it is as large as leaves the legend in
   * sight (a long level scrolls sideways).
   */
  function fit() {
    const room = $(".level-scroll").clientWidth || root.clientWidth - 44;
    const high = Math.max(240, root.clientHeight * 0.5);
    ui.k = clamp(MODE === "focus" ? Math.min(Math.floor(high / size[1]), 4) : Math.min(Math.floor(room / size[0]), Math.floor(high / size[1])), 1, 6);
  }
  function draw() {
    const dpr = window.devicePixelRatio || 1;
    const [w, h] = [size[0] * ui.k, size[1] * ui.k];
    pic.style.width = `${w}px`;
    pic.style.height = `${h}px`;
    px.style.width = `${w}px`;
    px.style.height = `${h}px`;
    over.width = Math.round(w * dpr);
    over.height = Math.round(h * dpr);
    $(".k").textContent = `${ui.k}×`;
    $(".grid").classList.toggle("on", ui.grid);
    $(".letters").classList.toggle("on", ui.letters);
    const c = over.getContext("2d");
    const s = ui.k * dpr;
    c.setTransform(s, 0, 0, s, 0, 0);
    c.clearRect(0, 0, size[0], size[1]);
    if (ui.grid) {
      c.strokeStyle = "rgba(255,255,255,0.14)";
      c.lineWidth = 1 / s;
      c.beginPath();
      for (let x = 0; x <= lv.w; x++) {
        c.moveTo(x * T, 0);
        c.lineTo(x * T, lv.h * T);
      }
      for (let y = 0; y <= lv.h; y++) {
        c.moveTo(0, y * T);
        c.lineTo(lv.w * T, y * T);
      }
      c.stroke();
      c.fillStyle = "rgba(255,255,255,0.55)";
      c.font = `${Math.max(5, 9 / ui.k)}px ui-monospace, Menlo, monospace`;
      c.textBaseline = "top";
      for (let x = 0; x < lv.w; x += 5) c.fillText(String(x + 1), x * T + 1.5, 1);
    }
    if (ui.letters) {
      c.font = `700 ${T * 0.62}px ui-monospace, Menlo, monospace`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      for (let r = 0; r < lv.h; r++)
        for (let x = 0; x < lv.w; x++) {
          const ch = tileAt(lv, x, r);
          if (ch === ".") continue;
          c.fillStyle = "rgba(0,0,0,0.55)";
          c.fillRect(x * T + T * 0.2, r * T + T * 0.14, T * 0.6, T * 0.72);
          c.fillStyle = "#ffffff";
          c.fillText(ch, x * T + T / 2, r * T + T / 2);
        }
      c.textAlign = "left";
    }
    const mark = ui.drag?.rect ?? ui.spot ?? ui.hot;
    if (mark) {
      c.fillStyle = "rgba(224,137,43,0.22)";
      c.strokeStyle = "#e0892b";
      c.lineWidth = 2 / ui.k;
      c.fillRect(...mark);
      c.strokeRect(...mark);
    }
    const layer = $(".pins");
    layer.innerHTML = "";
    let loose = 0;
    for (const th of host.threads) {
      const r = th.anchor?.rect;
      if (!r && !String(th.anchor?.key ?? "").startsWith("legend:")) loose++;
      if (String(th.anchor?.key ?? "").startsWith("legend:")) continue;
      const pin = pinEl(th);
      pin.style.left = `${r ? (r[0] + r[2]) * ui.k : 4 + (loose - 1) * 26}px`;
      pin.style.top = `${r ? Math.max(22, r[1] * ui.k) : 24}px`;
      layer.append(pin);
    }
  }

  const tileOf = (e) => {
    const b = pic.getBoundingClientRect();
    return [clamp(Math.floor((e.clientX - b.left) / ui.k / T), 0, lv.w - 1), clamp(Math.floor((e.clientY - b.top) / ui.k / T), 0, lv.h - 1)];
  };
  const say = (c, r) => {
    const ch = tileAt(lv, c, r);
    const leg = lv.legend[ch];
    return `${tilePlace(lv, scene.level, c, r)} · ${ch} · ${leg ? `${leg.sprite} (${leg.kind})` : t("nothing here")} · ${t("column")} ${c + 1}, ${t("row")} ${r + 1}`;
  };
  pic.addEventListener("pointermove", (e) => {
    const [c, r] = tileOf(e);
    status.textContent = say(c, r);
    if (!host.picking) return;
    if (ui.drag) {
      const [c0, r0] = ui.drag.from;
      if (c !== c0 || r !== r0 || ui.drag.rect) ui.drag.rect = [Math.min(c, c0) * T, Math.min(r, r0) * T, (Math.abs(c - c0) + 1) * T, (Math.abs(r - r0) + 1) * T];
    } else ui.hot = [c * T, r * T, T, T];
    draw();
  });
  pic.addEventListener("pointerdown", (e) => {
    if (!host.picking || e.button !== 0) return;
    e.preventDefault();
    ui.drag = { from: tileOf(e), rect: null };
    pic.setPointerCapture(e.pointerId);
  });
  pic.addEventListener("pointerup", (e) => {
    if (!host.picking || !ui.drag) return;
    const d = ui.drag;
    ui.drag = null;
    ui.hot = null;
    const [c, r] = tileOf(e);
    let anchor;
    if (d.rect) {
      const [c0, c1] = [Math.min(c, d.from[0]), Math.max(c, d.from[0])];
      const [r0, r1] = [Math.min(r, d.from[1]), Math.max(r, d.from[1])];
      ui.spot = d.rect;
      anchor = { rect: d.rect, key: `area:${c0},${r0},${c1},${r1}`, area: { file: scene.level, lines: [lv.lines[r0], lv.lines[r1]], cols: [c0 + 1, c1 + 1], text: lv.rows.slice(r0, r1 + 1).map((row) => [...row].slice(c0, c1 + 1).join("")).join("\n"), what: `${c1 - c0 + 1} × ${r1 - r0 + 1} tiles` } };
    } else {
      const ch = tileAt(lv, c, r);
      const leg = lv.legend[ch];
      const where = tilePlace(lv, scene.level, c, r);
      const thing = things.find((x) => x.placed === where);
      ui.spot = [c * T, r * T, T, T];
      anchor = {
        rect: ui.spot,
        key: `tile:${c},${r}`,
        place: { file: scene.level, line: lv.lines[r], col: c + 1, ch, what: leg ? `${leg.sprite} (${leg.kind})${leg.note ? `: ${leg.note}` : ""}` : "nothing here", text: where },
        ...(thing ? { thing: { id: thing.id, kind: thing.kind ?? null, from: thing.from ?? null, placed: thing.placed, box: thing.box } } : {}),
      };
    }
    draw();
    host.send({ type: "pick", anchor: { board: BOARD, kind: "level", scene: scene.name, ...anchor } });
  });
  pic.addEventListener("pointerleave", () => {
    ui.hot = null;
    draw();
  });
  host.on("pick", () => {
    pic.classList.toggle("picking", host.picking);
    if (!host.picking) ui.hot = ui.drag = null;
    draw();
  });
  host.on("draft", (m) => {
    if (!m.on) ui.spot = null;
    draw();
  });
  host.on("threads", () => {
    draw();
    picks.pins();
  });
  $(".grid").addEventListener("click", () => {
    ui.grid = !ui.grid;
    draw();
  });
  $(".letters").addEventListener("click", () => {
    ui.letters = !ui.letters;
    draw();
  });
  $(".in").addEventListener("click", () => {
    ui.k = clamp(ui.k + 1, 1, 6);
    draw();
  });
  $(".out").addEventListener("click", () => {
    ui.k = clamp(ui.k - 1, 1, 6);
    draw();
  });
  forwardKeys();
  fit();
  if (MODE === "focus") ui.letters = ui.k >= 2;
  draw();
  picks.pins();
}
