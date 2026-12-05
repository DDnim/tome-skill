// A file of data as a table (one row a thing, one column a field), and a note as text.
// Pointing at a row, a cell or a line gives the file and the line where it is written.
// When the game's picture says how a row is drawn (`faces`: a card as the hand shows it),
// the rows are shown as those pictures first, each with what the kept runs said of it.
import { BOARD, MODE, el, esc, forwardKeys, host, pickables, readText, t } from "/b/board.mjs";
import { artOf } from "/lib/run.mjs";

/** The kept results of runs the page named (`!` before one counted before the game's last change). */
const RUNS = (new URLSearchParams(location.search).get("runs") ?? "").split(",").filter(Boolean);

/**
 * What the runs said of each name: Map<name, [{by, old, delta, share} or {by, old, what, value}]>.
 * A name the runs tell apart (a card taken: `with`) gets its points of win rate; a score
 * named `<name>.<what>` (`coconut.hurt a throw`) is that row's own number, its median.
 */
async function saidOf(titles = new Map()) {
  const out = new Map();
  const add = (name, line) => out.set(name, [...(out.get(name) ?? []), line]);
  for (const entry of RUNS) {
    const old = entry.startsWith("!");
    try {
      const r = JSON.parse(await readText(old ? entry.slice(1) : entry));
      const by = `${titles.get(r.scene) ?? r.scene} · ${r.bot}`;
      for (const w of Array.isArray(r.with) ? r.with : []) if (typeof w.delta === "number") add(w.name, { by, delta: w.delta, share: w.share, old });
      for (const [name, five] of Object.entries(r.score && typeof r.score === "object" ? r.score : {})) {
        const dot = name.indexOf(".");
        if (dot > 0 && typeof five?.median === "number") add(name.slice(0, dot), { by, what: name.slice(dot + 1), value: five.median, old });
      }
    } catch {
      // A result that can not be read says nothing.
    }
  }
  return out;
}

const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);
const show = (v) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

export async function table({ root, kind, arg, load }) {
  forwardKeys();
  const text = await readText(arg);
  const lines = text.split("\n");
  root.innerHTML = `<div class="sheet-board"><h2>${esc(arg.split("/").pop())}</h2><div class="sub">${esc(arg)}</div><div class="body"></div></div>`;
  const body = root.querySelector(".body");
  const picks = pickables(root.firstElementChild, { board: BOARD, kind });
  if (kind === "doc") {
    const doc = el(`<div class="doc"></div>`);
    lines.forEach((line, i) => {
      const h = line.match(/^(#{1,3})\s+(.*)$/);
      const li = line.match(/^\s*[-*]\s+(.*)$/);
      const words = esc(h ? h[2] : li ? li[1] : line).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
      const node = el(`<div class="l${h ? ` h${h[1].length}` : li ? " li" : ""}">${words || "&nbsp;"}</div>`);
      if (line.trim()) picks.mark(node, { key: `line:${i + 1}`, place: { file: arg, line: i + 1, text: line.trim() } });
      doc.append(node);
    });
    body.append(doc);
    return picks.pins();
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    body.append(el(`<pre class="json">${esc(e.message)}\n\n${esc(text)}</pre>`));
    return;
  }
  const rows = Array.isArray(data) ? data.map((v, i) => [String(v?.id ?? v?.name ?? i), v]) : isObject(data) ? Object.entries(data) : null;
  if (!rows || rows.length === 0 || !rows.every(([, v]) => isObject(v))) {
    const pre = el(`<pre class="json"></pre>`);
    lines.forEach((line, i) => {
      const span = el(`<div>${esc(line) || "&nbsp;"}</div>`);
      if (line.trim()) picks.mark(span, { key: `line:${i + 1}`, place: { file: arg, line: i + 1, text: line.trim() } });
      pre.append(span);
    });
    body.append(pre);
    return picks.pins();
  }
  const cols = [...new Set(rows.flatMap(([, v]) => Object.keys(v)))];
  const lineOf = (key) => {
    const at = lines.findIndex((l) => l.includes(JSON.stringify(key)));
    return at === -1 ? null : at + 1;
  };
  let face = null;
  let art = null;
  const titles = new Map();
  try {
    const g = await load();
    for (const s of g.game?.scenes ?? []) titles.set(s.name, s.title ?? s.name);
    face = g.picture.faces?.[arg] ?? null;
    if (face) art = artOf(g);
  } catch {
    face = null;
  }
  if (face && Array.isArray(face.size) && typeof face.draw === "function") {
    const said = await saidOf(titles);
    // What is said of the rows shown here, and by how many kept results: more than one, and
    // a row's own numbers say whose they are.
    const told = rows.flatMap(([key]) => said.get(key) ?? []);
    const several = new Set(told.filter((s) => s.what !== undefined).map((s) => s.by)).size > 1;
    const [w, h] = face.size;
    const k = MODE === "focus" ? 2 : 1;
    const grid = el(`<div class="faces"></div>`);
    for (const [key, v] of rows) {
      const cell = el(`<figure class="face"><canvas width="${w}" height="${h}" style="width:${w * k}px;height:${h * k}px"></canvas><figcaption><b>${esc(key)}</b></figcaption></figure>`);
      try {
        const frame = { w, h, data: new Uint8ClampedArray(w * h * 4) };
        face.draw(frame, v, art, key);
        cell.firstElementChild.getContext("2d").putImageData(new ImageData(frame.data, w, h), 0, 0);
      } catch (e) {
        cell.append(el(`<div class="bad">${esc(e.message)}</div>`));
      }
      let whose = null;
      for (const s of said.get(key) ?? []) {
        if (several && s.what !== undefined && s.by !== whose) cell.lastElementChild.append(el(`<div class="said whose">${esc(s.by)}</div>`));
        whose = s.what !== undefined ? s.by : whose;
        cell.lastElementChild.append(
          s.what !== undefined
            ? el(`<div class="said${s.old ? " old" : ""}" title="${esc(s.old ? t("Counted before the game's last change: count it again.") : `${t("The median of the runs")} · ${s.by}`)}"><span>${esc(s.value)}</span> ${esc(s.what)}</div>`)
            : el(`<div class="said${s.old ? " old" : ""}" title="${esc(s.old ? t("Counted before the game's last change: count it again.") : t("Points of win rate: the runs that had it, less the runs that did not"))}"><span class="${s.delta > 0 ? "up" : s.delta < 0 ? "down" : ""}">${s.delta > 0 ? "+" : ""}${esc(s.delta)}</span> ${esc(s.by)} · ${Math.round((s.share ?? 0) * 100)}%</div>`),
        );
      }
      picks.mark(cell, { key: `row:${key}`, row: key, place: { file: arg, line: lineOf(key), what: `#${key}` } });
      grid.append(cell);
    }
    body.append(grid);
    if (told.length) body.append(el(`<div class="faces-note">${esc(told.some((x) => x.what === undefined) ? t("Under a picture: points of win rate with it less without, who played, and the share of runs that had it.") : t("Under a picture: what the kept runs counted for it."))}${told.some((x) => x.old) ? ` <span class="old">${esc(t("Counted before the game's last change: count it again."))}</span>` : ""}</div>`));
  }
  const tableEl = el(`<table class="data"><thead><tr><th></th>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody></tbody></table>`);
  for (const [key, v] of rows) {
    const tr = el(`<tr><td class="key">${esc(key)}</td></tr>`);
    picks.mark(tr.firstElementChild, { key: face ? `key:${key}` : `row:${key}`, row: key, place: { file: arg, line: lineOf(key), what: `#${key}` } });
    for (const c of cols) {
      const td = el(`<td class="${typeof v[c] === "number" ? "num" : ""}">${esc(show(v[c]))}</td>`);
      picks.mark(td, { key: `cell:${key}:${c}`, row: key, place: { file: arg, line: lineOf(key), what: `#${key}.${c} = ${show(v[c]).slice(0, 120)}` } });
      tr.append(td);
    }
    tableEl.querySelector("tbody").append(tr);
  }
  body.append(tableEl);
  picks.pins();
  void host;
}
