// A file of data as a table (one row a thing, one column a field), and a note as text.
// Pointing at a row, a cell or a line gives the file and the line where it is written.
import { BOARD, el, esc, forwardKeys, host, pickables, readText } from "/b/board.mjs";

const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);
const show = (v) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

export async function table({ root, kind, arg }) {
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
  const tableEl = el(`<table class="data"><thead><tr><th></th>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody></tbody></table>`);
  for (const [key, v] of rows) {
    const tr = el(`<tr><td class="key">${esc(key)}</td></tr>`);
    picks.mark(tr.firstElementChild, { key: `row:${key}`, row: key, place: { file: arg, line: lineOf(key), what: `#${key}` } });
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
