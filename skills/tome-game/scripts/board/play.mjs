// A scene that runs: the game's own rules stepped by the keys and its own picture drawn,
// with what a design needs around it. The inputs are kept, so the run can stop, go back a
// tick or a minute, be watched again, and be done again under other numbers the moment a
// slider moves (the old path stays in white beside the new one). While the page takes a
// comment, a click on a thing or a tile sends what it is, where it was written, how it
// stood, the keys that led there and the picture of that moment.
import { BOARD, EMBED, MARK, MODE, SHELL, clamp, el, esc, forwardKeys, host, pickables, pinEl, round, t } from "/b/board.mjs";
import { parseLevel, tileAt, tilePlace } from "/lib/formats.mjs";
import { artOf, decodeInput, openScene, Run } from "/lib/run.mjs";

const fmt = (v) => String(round(v, 3));

/**
 * The sliders of a game's tweaks and what the numbers mean, in `box`. `changed(kind)` is
 * called when one moves ("input" while it is dragged, "change" when let go).
 * → {now, base, set(values), picks}: the values in use, as the board found them, and a way to take new ones.
 */
export function tuningPanel(box, g, world, changed) {
  const base = { ...g.tuning };
  const now = { ...g.tuning };
  const names = Object.keys(g.tweaks);
  box.innerHTML =
    `<h3>${esc(t("Tuning"))}<span class="grow"></span><button class="reset" hidden>${esc(t("Reset"))}</button></h3>` +
    (names.length ? `<div class="tweaks"></div>` : `<p class="dim">${esc(t("No tweaks: the rules export none."))}</p>`) +
    `<h3 class="derived-head">${esc(t("What the numbers mean"))}</h3><div class="derived"></div>`;
  // A comment on a slider is marked on it; the others of a scene's board are the picture's.
  const picks = pickables(box, { kind: "tuning", board: BOARD }, { loose: (th) => BOARD === "tuning" || String(th.anchor?.key ?? "").startsWith("tweak:") });
  const rows = {};
  for (const name of names) {
    const tw = g.tweaks[name];
    const row = el(
      `<div class="tweak"><div class="top"><span class="name">${esc(name)}</span><span class="was"></span><span class="value"></span><span class="unit">${esc(tw.unit)}</span></div>` +
        `<input type="range" min="${tw.min}" max="${tw.max}" step="${tw.step}" aria-label="${esc(name)}">` +
        (tw.note ? `<div class="note">${esc(tw.note)}</div>` : "") +
        `</div>`,
    );
    const input = row.querySelector("input");
    input.addEventListener("input", () => {
      now[name] = Number(input.value);
      paint();
      changed("input", name);
    });
    input.addEventListener("change", () => changed("change", name));
    box.querySelector(".tweaks").append(row);
    picks.mark(row, { tweak: name, key: `tweak:${name}` });
    rows[name] = { row, input };
  }
  const reset = box.querySelector(".reset");
  reset.addEventListener("click", () => {
    Object.assign(now, base);
    paint();
    changed("change", null);
  });
  function paint() {
    let any = false;
    for (const name of names) {
      const { row, input } = rows[name];
      const moved = now[name] !== base[name];
      any ||= moved;
      if (document.activeElement !== input || Number(input.value) !== now[name]) input.value = String(now[name]);
      row.classList.toggle("changed", moved);
      row.querySelector(".value").textContent = fmt(now[name]);
      row.querySelector(".was").textContent = moved ? `${fmt(base[name])} →` : "";
    }
    reset.hidden = !any;
    let list = [];
    try {
      list = g.rules.derive?.(now, world) ?? [];
    } catch {
      list = [];
    }
    box.querySelector(".derived-head").hidden = list.length === 0;
    box.querySelector(".derived").innerHTML = list.map((d) => `<span title="${esc(d.note ?? "")}">${esc(d.name)}</span><span class="v">${esc(typeof d.value === "number" ? fmt(d.value) : d.value)} <i>${esc(d.unit ?? "")}</i></span>`).join("");
  }
  paint();
  return {
    now,
    base,
    picks,
    /** What moved since the board found the tuning: {name: [before, now]}. */
    moved: () => Object.fromEntries(names.filter((n) => now[n] !== base[n]).map((n) => [n, [base[n], now[n]]])),
    /** Takes numbers from elsewhere. `settled`: they are the file's own now (not a move of the person's). */
    set(values, settled = false) {
      for (const [k, v] of Object.entries(values ?? {})) {
        if (!(k in now) || typeof v !== "number") continue;
        now[k] = v;
        if (settled) base[k] = v;
      }
      paint();
    },
  };
}

/** Tells the page a slider moved, not more often than every 150 ms. */
function tuningSender(panel) {
  let timer = 0;
  let pending = {};
  return (name) => {
    if (name === null) pending = { ...panel.now };
    else pending[name] = panel.now[name];
    clearTimeout(timer);
    timer = setTimeout(() => {
      host.send({ type: "tuning", values: pending, all: { ...panel.now }, before: { ...panel.base } });
      pending = {};
    }, 150);
  };
}

/** In a shell: the numbers' ranges, what they mean now, and the keys, which the app shows beside the board. */
function tellNumbers(g, world, now, keys) {
  if (!SHELL) return;
  let derived = [];
  try {
    derived = (g.rules.derive?.(now, world) ?? []).map(({ name, value, unit }) => ({ name: String(name), value: typeof value === "number" ? value : String(value), unit: unit ? String(unit) : "" }));
  } catch {
    derived = [];
  }
  host.send({ type: "numbers", tweaks: g.tweaks, derived, ...(keys ? { keys } : {}) });
}

/** The board of the numbers alone. */
export async function tuningBoard({ root, load }) {
  const g = await load();
  const { world } = openScene(g, null);
  root.innerHTML = `<div class="sheet-board"><div class="panel-box"></div></div>`;
  let send = () => {};
  const panel = tuningPanel(root.querySelector(".panel-box"), g, world, (kind, name) => send(name));
  send = tuningSender(panel);
  host.on("tuning", (m) => {
    panel.set(m.values, m.from === "file");
    tellNumbers(g, world, panel.now);
  });
  host.on("hello", () => tellNumbers(g, world, panel.now));
  forwardKeys();
}

export async function play({ root, game, load, arg }) {
  const g = await load();
  const { scene, world } = openScene(g, arg);
  const art = artOf(g);
  const run = new Run(g, scene, world, { seed: 1 });
  const lv = scene.level && typeof g.files[scene.level] === "string" ? parseLevel(g.files[scene.level]) : null;
  const [W, H] = game.size;
  const focus = MODE === "focus";
  const keyNames = Object.entries(game.keys);
  const gameCodes = new Set(keyNames.flatMap(([, codes]) => codes));

  root.innerHTML = `
    <div class="play ${focus ? "focus" : "canvas"}">
      <div class="stagebox">
        <div class="screen" tabindex="0"><canvas class="px" width="${W}" height="${H}"></canvas><canvas class="over"></canvas><div class="pins"></div></div>
        ${focus ? `<div class="focus-hint">${esc(EMBED && !SHELL ? t("Play with the keys or ▶. Stopped, click the picture to comment.") : t("Click the picture, then play with the keys."))}</div>` : `<div class="poster-hint">${esc(t("Double-click to play"))}</div>`}
      </div>
      ${
        focus
          ? `<div class="transport">
        <div class="row">
          <button class="toggle" title="Enter"></button>
          <button class="again" title="R">↺ ${esc(t("Again"))}</button>
          <button class="back-act" title="${esc(t("Back to before the last thing you did"))} (&lt;)">«</button>
          <button class="back" title="${esc(t("Back a tick"))} (,)">‹</button>
          <button class="fwd" title="${esc(t("On a tick"))} (.)">›</button>
          <button class="fwd-act" title="${esc(t("On past the next thing you did"))} (&gt;)">»</button>
          <input class="time" type="range" min="0" max="0" step="1" value="0" aria-label="${esc(t("tick"))}">
          <span class="where"></span>
        </div>
        <div class="row">
          <span class="chip mode"></span>
          <button class="speed" title="${esc(t("Speed"))} ([ ])">1×</button>
          <button class="trail on" title="T">${esc(t("Trail"))}</button>
          <button class="boxes" title="B">${esc(t("Boxes"))}</button>
          <span class="layers"></span>
          <span class="events"></span>
          <span class="where score"></span>
        </div>
      </div>
      <aside class="dock"><div class="panel-box"></div><h3>${esc(t("Keys"))}</h3><div class="keys"></div></aside>`
          : ""
      }
    </div>`;
  const stage = root.querySelector(".stagebox");
  const screen = root.querySelector(".screen");
  const px = root.querySelector("canvas.px");
  const over = root.querySelector("canvas.over");
  const pinLayer = root.querySelector(".pins");
  const pctx = px.getContext("2d");
  const octx = over.getContext("2d");
  const frame = { w: W, h: H, data: new Uint8ClampedArray(W * H * 4) };
  const image = new ImageData(frame.data, W, H);
  const $ = (sel) => root.querySelector(sel);

  /** What the board holds besides the run. */
  const ui = { k: game.scale, playing: false, taking: false, speed: 1, trail: focus, boxes: false, layers: {}, before: [], view: [0, 0], hot: null, spot: null, drag: null, dirty: true, started: false, failed: null, tap: null, hover: null };
  const SPEEDS = [1, 0.5, 0.25];
  const down = new Set();

  // -- the numbers --
  let panel = null;
  if (focus) {
    const send = { fn: null };
    let dragging = false;
    panel = tuningPanel($(".panel-box"), g, world, (kind, name) => {
      // The same keys under the new numbers; the path before this drag stays, in white.
      if (!dragging || name === null) ui.before = run.trail.slice();
      dragging = kind === "input";
      guard(() => run.again({ tuning: panel.now }));
      ui.dirty = true;
      send.fn(name);
    });
    send.fn = tuningSender(panel);
    $(".keys").innerHTML = keyNames.map(([name, codes]) => `<span>${esc(name)}</span><b>${esc(codes.map((c) => c.replace(/^Key|^Arrow/, "")).join("  "))}</b>`).join("");
  }
  // Numbers from elsewhere (another board's slider, or the file itself): the same keys under them.
  host.on("tuning", (m) => {
    const cur = panel ? panel.now : run.tuning;
    const next = Object.fromEntries(Object.entries(m.values ?? {}).filter(([k, v]) => k in cur && typeof v === "number" && cur[k] !== v));
    if (Object.keys(next).length === 0) return;
    if (panel) panel.set(next, m.from === "file");
    // The path from before the slider was taken in hand stays, however far it is dragged.
    if (!ui.held) ui.before = run.trail.slice();
    ui.held = Boolean(m.held);
    guard(() => run.again({ tuning: { ...cur, ...next } }));
    ui.dirty = true;
    if (focus || BOARD === `play:${game.scenes[0]?.name}`) tellNumbers(g, world, { ...cur, ...next });
  });
  const keysSaid = keyNames.map(([name, codes]) => ({ name, keys: codes.map((c) => c.replace(/^Key|^Arrow/, "")).join("  ") }));
  host.on("hello", () => (focus || BOARD === `play:${game.scenes[0]?.name}`) && tellNumbers(g, world, panel ? panel.now : run.tuning, keysSaid));

  /** Runs a piece of the game's code; when it throws, the board stops and says so. */
  function guard(fn) {
    try {
      return fn();
    } catch (e) {
      console.error(e);
      ui.failed = String(e?.message ?? e);
      ui.playing = false;
      return undefined;
    }
  }

  // -- the size --
  function layout() {
    const dpr = window.devicePixelRatio || 1;
    ui.k = focus ? clamp(Math.floor(Math.min(stage.clientWidth / W, stage.clientHeight / H)), 1, 12) : game.scale;
    screen.style.width = `${W * ui.k}px`;
    screen.style.height = `${H * ui.k}px`;
    px.style.width = `${W * ui.k}px`;
    px.style.height = `${H * ui.k}px`;
    over.width = Math.round(W * ui.k * dpr);
    over.height = Math.round(H * ui.k * dpr);
    ui.dirty = true;
  }
  new ResizeObserver(layout).observe(stage);

  // -- the picture --
  const thingsNow = () => guard(() => g.rules.things?.(run.state, world)) ?? [];
  const inBox = (b, x, y, pad = 0) => x >= b[0] - pad && x <= b[0] + b[2] + pad && y >= b[1] - pad && y <= b[1] + b[3] + pad;

  function path(points, color, width) {
    octx.strokeStyle = color;
    octx.lineWidth = width;
    octx.lineJoin = "round";
    octx.beginPath();
    let pen = false;
    let last = null;
    for (const p of points) {
      if (!p || (last && Math.hypot(p[0] - last[0], p[1] - last[1]) > 24)) pen = false;
      if (p) {
        if (pen) octx.lineTo(p[0], p[1]);
        else octx.moveTo(p[0], p[1]);
        pen = true;
      }
      last = p;
    }
    octx.stroke();
  }

  function render() {
    ui.dirty = false;
    if (ui.failed) {
      stage.querySelector(".crash")?.remove();
      stage.append(el(`<div class="focus-hint crash" style="top:auto;bottom:10px;color:#ffb4a8">${esc(ui.failed)}</div>`));
      return;
    }
    const list = thingsNow();
    ui.view = guard(() => g.picture.view?.(run.state, world, game.size)) ?? [0, 0];
    const lit = Object.keys(ui.layers).filter((k) => ui.layers[k]);
    guard(() => g.picture.draw(frame, run.state, world, art, ui.view, { ...(ui.hover ? { hover: ui.hover } : {}), ...(lit.length ? { layers: Object.fromEntries(lit.map((k) => [k, true])) } : {}) }));
    pctx.putImageData(image, 0, 0);
    const scale = over.width / W;
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, over.width, over.height);
    octx.setTransform(scale, 0, 0, scale, -ui.view[0] * scale, -ui.view[1] * scale);
    const thin = 1.5 / ui.k;
    if (ui.trail) {
      if (ui.before.length) path(ui.before, "rgba(255,255,255,0.6)", thin);
      path(run.trail, "#ffd75e", thin * 1.2);
      const here = run.trail[run.tick - 1];
      if (here) {
        octx.fillStyle = "#ffd75e";
        octx.beginPath();
        octx.arc(here[0], here[1], 2.4 / Math.sqrt(ui.k), 0, 7);
        octx.fill();
      }
    }
    if (ui.boxes || host.picking) {
      octx.lineWidth = thin;
      for (const th of list) {
        octx.strokeStyle = th.main ? "#ffd75e" : "#ff8a7a";
        octx.strokeRect(th.box[0] + thin / 2, th.box[1] + thin / 2, th.box[2] - thin, th.box[3] - thin);
      }
    }
    const mark = ui.drag?.rect ?? ui.spot ?? ui.hot;
    if (mark) {
      octx.strokeStyle = MARK.line;
      octx.fillStyle = MARK.wash;
      octx.lineWidth = 2 / ui.k;
      octx.fillRect(mark[0], mark[1], mark[2], mark[3]);
      octx.strokeRect(mark[0], mark[1], mark[2], mark[3]);
    }
    placePins(list);
    if (focus) hud();
  }

  // -- the comments' pins: on the thing each is about, where it is now --
  let pins = [];
  function makePins() {
    pinLayer.innerHTML = "";
    pins = host.threads.map((th) => {
      const node = pinEl(th);
      pinLayer.append(node);
      return { th, node };
    });
    ui.dirty = true;
  }
  function placePins(list) {
    let loose = 0;
    for (const { th, node } of pins) {
      const a = th.anchor ?? {};
      const thing = a.thing ? list.find((x) => x.id === a.thing.id) : null;
      const at = thing ? [thing.box[0] + thing.box[2], thing.box[1]] : a.rect ? [a.rect[0] + a.rect[2], a.rect[1]] : a.at;
      let x = 4 + loose * 26;
      let y = 26;
      if (at) {
        x = (at[0] - ui.view[0]) * ui.k;
        y = (at[1] - ui.view[1]) * ui.k;
      } else loose++;
      const seen = x >= -4 && y >= 0 && x <= W * ui.k && y <= H * ui.k + 8;
      node.style.left = `${clamp(x, 0, W * ui.k - 22)}px`;
      node.style.top = `${clamp(y, 24, H * ui.k)}px`;
      node.style.opacity = seen ? "1" : "0.45";
    }
  }
  host.on("threads", makePins);

  // -- what the bar under the picture says --
  function hud() {
    const time = $(".time");
    time.max = String(run.inputs.length);
    if (document.activeElement !== time || Number(time.value) !== run.tick) time.value = String(run.tick);
    $(".transport .where").textContent = `${t("tick")} ${run.tick} / ${run.inputs.length} · ${(run.tick / game.tick).toFixed(2)} s`;
    $(".toggle").textContent = ui.playing ? `⏸ ${t("Pause")}` : `▶ ${t("Play")}`;
    const replaying = ui.playing && run.tick < run.inputs.length && !ui.taking;
    const chip = $(".chip.mode");
    chip.className = `chip mode ${!ui.playing ? "" : replaying ? "replay" : "live"}`;
    chip.textContent = !ui.playing ? t("paused") : replaying ? t("replaying · a key takes over") : t("live");
    $(".speed").textContent = ui.speed === 1 ? "1×" : ui.speed === 0.5 ? "½×" : "¼×";
    $(".trail").classList.toggle("on", ui.trail);
    $(".boxes").classList.toggle("on", ui.boxes);
    $(".events").textContent = run.events
      .filter((e) => e.tick <= run.tick)
      .slice(-4)
      .map((e) => `#${e.tick} ${e.what}${e.by ? `: ${e.by}` : e.id ? ` ${e.id}` : ""}`)
      .join("   ");
    const st = guard(() => run.status());
    $(".score").textContent = st ? [st.won ? "won" : null, ...Object.entries(st.score ?? {}).map(([k, v]) => `${k} ${v}`)].filter(Boolean).join(" · ") : "";
  }

  // -- the clock --
  const held = () => {
    const out = {};
    for (const [name, codes] of keyNames) if (codes.some((c) => down.has(c))) out[name] = true;
    return out;
  };
  /** What is held, and for this one tick the thing that was clicked (`tap`: its id). */
  const inputNow = () => {
    const input = held();
    if (ui.tap) input.tap = ui.tap;
    ui.tap = null;
    return input;
  };
  function stepOnce() {
    if (run.tick < run.inputs.length && !ui.taking) run.next();
    else run.step(inputNow());
  }
  // The ticks where what the player did changed (a key pressed, a thing clicked): going back
  // and on by these is going by what was done, whatever time passed between. A game that
  // names its moves (`moves` in game.json: the key that throws) goes by those alone.
  const moves = game.moves?.length ? game.moves : null;
  const moved = (i) => {
    const now = decodeInput(run.inputs[i]);
    const was = i > 0 ? decodeInput(run.inputs[i - 1]) : {};
    return moves.some((k) => (k === "tap" ? Boolean(now.tap) : Boolean(now[k]) && !was[k]));
  };
  const acted = (i) => i < run.inputs.length && run.inputs[i] !== "" && (moves ? moved(i) : i === 0 || run.inputs[i] !== run.inputs[i - 1]);
  function seekAct(dir) {
    if (dir < 0) {
      for (let i = Math.min(run.tick, run.inputs.length) - 1; i >= 0; i--) if (acted(i)) return seek(i);
      return seek(0);
    }
    for (let i = run.tick; i < run.inputs.length; i++) if (acted(i)) return seek(i + 1);
    return seek(run.inputs.length);
  }
  function setPlaying(on) {
    if (ui.playing === on) return;
    ui.playing = on && !ui.failed;
    ui.taking = false;
    owed = 0;
    ui.dirty = true;
    root.querySelector(".focus-hint:not(.crash)")?.style.setProperty("opacity", "0");
    if (!on) tellSession();
    holdWhilePlaying();
  }
  // Embedded, the scene shown alone takes its keys and clicks while it runs; stopped, a click on it is a comment.
  const holdWhilePlaying = () => EMBED && focus && host.hold(ui.playing && !ui.failed);
  function seek(tick) {
    setPlaying(false);
    guard(() => run.seek(tick));
    ui.dirty = true;
    tellSession();
  }
  function again() {
    ui.before = run.trail.slice();
    run.inputs = [];
    guard(() => run.reset());
    ui.playing = false;
    ui.taking = false;
    ui.dirty = true;
    tellSession();
  }
  const tellSession = () => host.send({ type: "session", session: run.toReplay() });
  let owed = 0;
  let last = performance.now();
  let told = 0;
  function tick(now) {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (ui.playing) {
      owed += dt * ui.speed * game.tick;
      let n = 0;
      while (owed >= 1 && n < 8 && !ui.failed) {
        guard(stepOnce);
        owed -= 1;
        n++;
      }
      if (n === 8) owed = 0;
      ui.dirty = true;
      if (now - told > 2000) {
        told = now;
        tellSession();
      }
    }
    if (ui.dirty) render();
    holdWhilePlaying();
    requestAnimationFrame(tick);
  }

  // -- the keys --
  if (focus) {
    addEventListener("keydown", (e) => {
      if (e.target.closest?.("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (gameCodes.has(e.code)) {
        e.preventDefault();
        // Embedded, comments are taken while the scene is stopped: a key of the game plays it again.
        if (host.picking && !EMBED) return;
        if (!e.repeat) {
          down.add(e.code);
          if (!ui.playing) setPlaying(true);
          ui.taking = true;
        }
        return;
      }
      const act = { Enter: () => setPlaying(!ui.playing), KeyP: () => setPlaying(!ui.playing), Comma: () => (e.shiftKey ? seekAct(-1) : seek(run.tick - 1)), Period: () => (e.shiftKey ? seekAct(1) : stepKey()), KeyR: again, KeyT: () => (ui.trail = !ui.trail), KeyB: () => (ui.boxes = !ui.boxes), BracketLeft: () => speed(1), BracketRight: () => speed(-1) }[e.code];
      if (!act) return;
      e.preventDefault();
      act();
      ui.dirty = true;
    });
    addEventListener("keyup", (e) => down.delete(e.code));
    addEventListener("blur", () => {
      down.clear();
      if (ui.playing) setPlaying(false);
    });
    const stepKey = () => {
      setPlaying(false);
      guard(() => (run.tick < run.inputs.length ? run.next() : run.step(inputNow())));
      tellSession();
    };
    const speed = (by) => (ui.speed = SPEEDS[clamp(SPEEDS.indexOf(ui.speed) + by, 0, SPEEDS.length - 1)]);
    $(".toggle").addEventListener("click", () => setPlaying(!ui.playing));
    $(".again").addEventListener("click", again);
    $(".back").addEventListener("click", () => seek(run.tick - 1));
    $(".fwd").addEventListener("click", stepKey);
    $(".back-act").addEventListener("click", () => seekAct(-1));
    $(".fwd-act").addEventListener("click", () => seekAct(1));
    $(".time").addEventListener("input", (e) => seek(Number(e.target.value)));
    $(".speed").addEventListener("click", () => {
      ui.speed = SPEEDS[(SPEEDS.indexOf(ui.speed) + 1) % SPEEDS.length];
      ui.dirty = true;
    });
    $(".trail").addEventListener("click", () => {
      ui.trail = !ui.trail;
      ui.dirty = true;
    });
    // The picture's own design aids (`layers` of the draw module): a switch each, in the game's words.
    for (const [name, note] of Object.entries(g.picture.layers && typeof g.picture.layers === "object" ? g.picture.layers : {}).slice(0, 8)) {
      const b = el(`<button class="layer" title="${esc(typeof note === "string" ? note : "")}">${esc(name)}</button>`);
      b.addEventListener("click", () => {
        ui.layers[name] = !ui.layers[name];
        b.classList.toggle("on", ui.layers[name]);
        ui.dirty = true;
      });
      $(".layers").append(b);
    }
    $(".boxes").addEventListener("click", () => {
      ui.boxes = !ui.boxes;
      ui.dirty = true;
    });
    for (const b of root.querySelectorAll(".transport button")) b.addEventListener("click", () => screen.focus());
    screen.addEventListener("pointerdown", () => {
      window.focus();
      screen.focus();
    });
    // A click on a thing the rules say can be clicked (`tap: true`) is an input for one tick:
    // {tap: its id}. Of things one over another, the one drawn last (the last in the list) takes it.
    const tappable = (e) => {
      const [x, y] = worldAt(e);
      return thingsNow().filter((th) => th.tap && inBox(th.box, x, y)).pop() ?? null;
    };
    screen.addEventListener("pointermove", (e) => {
      if (host.picking) return;
      const id = tappable(e)?.id ?? null;
      if (id === ui.hover) return;
      ui.hover = id;
      screen.style.cursor = id ? "pointer" : "";
      ui.dirty = true;
    });
    screen.addEventListener("pointerleave", () => {
      if (!ui.hover) return;
      ui.hover = null;
      ui.dirty = true;
    });
    screen.addEventListener("pointerdown", (e) => {
      if (host.picking || e.button !== 0 || ui.failed) return;
      const th = tappable(e);
      if (!th) return;
      e.preventDefault();
      ui.tap = th.id;
      if (!ui.playing) setPlaying(true);
      ui.taking = true;
    });
  }
  // A key the game or the bar under it uses is not the page's.
  forwardKeys((e) => focus && (gameCodes.has(e.code) || ["Enter", "KeyP", "Comma", "Period", "KeyR", "KeyT", "KeyB", "BracketLeft", "BracketRight"].includes(e.code)));

  // -- pointing at a thing, a tile or an area, while the page takes a comment --
  const worldAt = (e) => {
    const r = screen.getBoundingClientRect();
    return [(e.clientX - r.left) / ui.k + ui.view[0], (e.clientY - r.top) / ui.k + ui.view[1]];
  };
  const tileUnder = (x, y) => {
    if (!lv) return null;
    const [c, r] = [Math.floor(x / game.tile), Math.floor(y / game.tile)];
    const ch = tileAt(lv, c, r);
    return ch === "." || r >= lv.h ? null : { c, r, ch, leg: lv.legend[ch] };
  };
  function under(x, y) {
    const thing = thingsNow().filter((th) => inBox(th.box, x, y, 2)).sort((a, b) => a.box[2] * a.box[3] - b.box[2] * b.box[3])[0] ?? null;
    return { thing, tile: thing ? null : tileUnder(x, y) };
  }
  const tileRect = (tl) => [tl.c * game.tile, tl.r * game.tile, game.tile, game.tile];
  const tellThing = (th) => ({ id: th.id, kind: th.kind ?? null, from: th.from ?? null, placed: th.placed ?? null, state: th.state ?? null, box: th.box });
  /** The picture of this moment, twice as large, with the place pointed at outlined. */
  function shot(rect) {
    const c = document.createElement("canvas");
    c.width = W * 2;
    c.height = H * 2;
    const x = c.getContext("2d");
    x.imageSmoothingEnabled = false;
    x.drawImage(px, 0, 0, W * 2, H * 2);
    if (rect) {
      x.strokeStyle = "#e0892b";
      x.lineWidth = 2;
      x.strokeRect((rect[0] - ui.view[0]) * 2 - 2, (rect[1] - ui.view[1]) * 2 - 2, rect[2] * 2 + 4, rect[3] * 2 + 4);
    }
    return c.toDataURL("image/png");
  }
  function send(anchor, rect) {
    ui.spot = rect;
    ui.hot = null;
    ui.dirty = true;
    render();
    host.send({
      type: "pick",
      anchor: { board: BOARD, kind: "play", scene: scene.name, tick: run.tick, ...anchor },
      attach: { replay: { ...run.toReplay(), tuning: { ...run.tuning } }, shot: shot(rect) },
    });
  }
  screen.addEventListener("pointermove", (e) => {
    if (!host.picking) return;
    const [x, y] = worldAt(e);
    if (ui.drag) {
      const [x0, y0] = ui.drag.from;
      if (Math.hypot(x - x0, y - y0) * ui.k > 6) ui.drag.rect = [Math.min(x, x0), Math.min(y, y0), Math.abs(x - x0), Math.abs(y - y0)];
    } else {
      const u = under(x, y);
      ui.hot = u.thing ? u.thing.box : u.tile ? tileRect(u.tile) : null;
    }
    ui.dirty = true;
  });
  screen.addEventListener("pointerdown", (e) => {
    if (!host.picking || e.button !== 0) return;
    e.preventDefault();
    ui.drag = { from: worldAt(e), rect: null };
    screen.setPointerCapture(e.pointerId);
  });
  screen.addEventListener("pointerup", (e) => {
    if (!host.picking || !ui.drag) return;
    const d = ui.drag;
    ui.drag = null;
    const [x, y] = worldAt(e);
    if (d.rect) {
      const r = d.rect;
      const inside = thingsNow().filter((th) => th.box[0] < r[0] + r[2] && th.box[0] + th.box[2] > r[0] && th.box[1] < r[1] + r[3] && th.box[1] + th.box[3] > r[1]);
      const anchor = { rect: r, at: [r[0] + r[2] / 2, r[1] + r[3] / 2], things: inside.map(tellThing) };
      if (lv) {
        const c0 = clamp(Math.floor(r[0] / game.tile), 0, lv.w - 1);
        const c1 = clamp(Math.floor((r[0] + r[2]) / game.tile), 0, lv.w - 1);
        const r0 = clamp(Math.floor(r[1] / game.tile), 0, lv.h - 1);
        const r1 = clamp(Math.floor((r[1] + r[3]) / game.tile), 0, lv.h - 1);
        anchor.area = { file: scene.level, lines: [lv.lines[r0], lv.lines[r1]], cols: [c0 + 1, c1 + 1], text: lv.rows.slice(r0, r1 + 1).map((row) => [...row].slice(c0, c1 + 1).join("")).join("\n"), what: `${c1 - c0 + 1} × ${r1 - r0 + 1} tiles` };
      }
      return send(anchor, r);
    }
    const u = under(x, y);
    if (u.thing) return send({ at: [x, y], thing: tellThing(u.thing), key: `thing:${u.thing.id}` }, u.thing.box);
    if (u.tile) {
      const tl = u.tile;
      return send({ at: [x, y], rect: tileRect(tl), place: { file: scene.level, line: lv.lines[tl.r], col: tl.c + 1, ch: tl.ch, what: tl.leg ? `${tl.leg.sprite} (${tl.leg.kind})${tl.leg.note ? `: ${tl.leg.note}` : ""}` : null, text: tilePlace(lv, scene.level, tl.c, tl.r) } }, tileRect(tl));
    }
    send({ at: [x, y] }, [x - 4, y - 4, 8, 8]);
  });
  screen.addEventListener("pointerleave", () => {
    if (ui.hot && !ui.drag) {
      ui.hot = null;
      ui.dirty = true;
    }
  });
  host.on("pick", () => {
    screen.classList.toggle("picking", host.picking);
    if (host.picking) {
      setPlaying(false);
      ui.hover = null;
      screen.style.cursor = "";
    } else ui.hot = ui.drag = null;
    ui.dirty = true;
  });
  // The place of the comment being written stays marked until it is sent or dropped.
  host.on("draft", (m) => {
    if (!m.on) ui.spot = null;
    ui.dirty = true;
  });

  // -- a run kept by the page: this board's own from before it was drawn again, or a comment's --
  function restore(session) {
    if (!session) return;
    ui.before = [];
    guard(() => run.take(session));
    while (guard(() => run.next()));
    guard(() => run.seek(Number.isInteger(session.at) ? session.at : 0));
    ui.playing = false;
    ui.dirty = true;
  }
  host.on("hello", (m) => restore(m.session));
  host.on("restore", (m) => restore(m.session));

  layout();
  makePins();
  render();
  requestAnimationFrame(tick);
}
