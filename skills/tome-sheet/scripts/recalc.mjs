// After cells of an .xlsx changed: the formulas that read them, and the
// formulas that read those, worked out again (calc.mjs) and their results
// stored, so the page, `read` and programs that read stored results show
// them. Only those formulas: the others keep the results Excel stored. What
// calc.mjs cannot work out exactly as Excel would keeps no result, and the
// file asks Excel to work every formula out again when it opens it.

import { cellAt, readBook } from "./book.mjs";
import { evaluate, parseFormula, refsOf } from "./calc.mjs";
import { dateSerial, writeResults } from "./write.mjs";

/** Columns a reference may span before it is kept in the list that every cell is checked against. */
const WIDE = 64;
/** How long working formulas out may take; what is left then keeps no result. */
const BUDGET_MS = 20000;

class NotKnown extends Error {}

const keyOf = (sheet, r, c) => `${sheet.toLowerCase()}\u0001${r}\u0001${c}`;

/** A cell's value as calc.mjs reads it; throws NotKnown for a formula with no stored result. */
function valueOfCell(cell, date1904) {
  if (!cell) return null;
  if (cell.v === null || cell.v === undefined) {
    if (cell.f !== undefined) throw new NotKnown("a formula with no stored result");
    return null;
  }
  if (cell.t === "e") return { error: String(cell.v) };
  if (cell.t === "b") return cell.v === true;
  if (cell.t === "s") return String(cell.v);
  if (typeof cell.v === "number") return cell.v;
  if (cell.t === "d") return dateSerial(String(cell.v).slice(0, 19).replace("T", " "), date1904) ?? String(cell.v);
  return cell.v;
}

/** The workbook's defined names: name (lower case) → [{sheet (null: the whole book), text}]. */
function namesOf(book) {
  const out = new Map();
  const zip = book.zip;
  if (!zip) return out;
  const root = zip.has("_rels/.rels") ? zip.text("_rels/.rels") : "";
  const part = (/Target="\/?([^"]*workbook[^"]*\.xml)"/.exec(root)?.[1] ?? "xl/workbook.xml").replace(/^\/+/, "");
  if (!zip.has(part)) return out;
  const xml = zip.text(part);
  const sheets = [...xml.matchAll(/<(?:\w+:)?sheet\b[^>]*?\sname="([^"]*)"/g)].map((m) => m[1]);
  for (const m of xml.matchAll(/<(?:\w+:)?definedName\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?definedName>/g)) {
    const name = /\sname="([^"]*)"/.exec(m[1])?.[1];
    if (!name) continue;
    const local = /\slocalSheetId="(\d+)"/.exec(m[1])?.[1];
    const text = m[2].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
    const key = name.toLowerCase();
    if (!out.has(key)) out.set(key, []);
    out.get(key).push({ sheet: local !== undefined ? (sheets[Number(local)] ?? null) : null, text });
  }
  return out;
}

/** Today as Excel's day number (local time). */
function todaySerial(date1904) {
  const d = new Date();
  return dateSerial(`${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`, date1904);
}

/**
 * The formulas a change reaches, worked out again and stored. `changed`:
 * {touched: [{sheet, r, c}], moved: [{sheet, axis}]} as applyXlsx gave it.
 * Returns {bytes, computed: n, notComputed: [{sheet, at, formula, why}]}.
 */
export function recalc(bytes, changed, { today, budgetMs = BUDGET_MS } = {}) {
  const book = readBook(bytes, "book.xlsx");
  const stop = Date.now() + budgetMs;
  const date1904 = book.date1904 === true;
  const sheetOf = new Map(book.sheets.map((s) => [s.name.toLowerCase(), s]));
  const names = namesOf(book);

  // Every formula, read once: what it reads.
  const formulas = [];
  const at = new Map();
  for (const sheet of book.sheets) {
    if (sheet.csv) continue;
    sheet.cells.forEach((row, r) => {
      if (!row) return;
      row.forEach((cell, c) => {
        if (!cell || cell.f === undefined) return;
        const fi = { sheet: sheet.name, r, c, f: cell.f, ast: null, refs: [], volatile: false, bad: null };
        try {
          fi.ast = parseFormula(cell.f);
          const got = refsOf(fi.ast);
          const add = (refs, own) => {
            for (const ref of refs) fi.refs.push({ sheet: (ref.sheet ?? own).toLowerCase(), r0: ref.r0, c0: ref.c0, r1: ref.r1, c1: ref.c1 });
          };
          add(got.refs, sheet.name);
          fi.volatile = got.volatile;
          for (const name of got.names) {
            for (const def of names.get(name.toLowerCase()) ?? []) {
              try {
                const of = refsOf(parseFormula(def.text));
                add(of.refs, def.sheet ?? sheet.name);
                if (of.volatile) fi.volatile = true;
              } catch {
                fi.volatile = true; // a name that cannot be read: what it reads is not known
              }
            }
          }
        } catch (e) {
          fi.bad = e.message;
        }
        at.set(keyOf(sheet.name, r, c), formulas.length);
        formulas.push(fi);
      });
    });
  }

  // Who reads a cell: by sheet, by column; wide references in a list of their own.
  const byCol = new Map();
  const wide = new Map();
  formulas.forEach((fi, i) => {
    for (const ref of fi.refs) {
      if (ref.c1 === Infinity || ref.c1 - ref.c0 > WIDE) {
        if (!wide.has(ref.sheet)) wide.set(ref.sheet, []);
        wide.get(ref.sheet).push({ i, ref });
        continue;
      }
      if (!byCol.has(ref.sheet)) byCol.set(ref.sheet, new Map());
      const cols = byCol.get(ref.sheet);
      for (let c = ref.c0; c <= ref.c1; c++) {
        if (!cols.has(c)) cols.set(c, []);
        cols.get(c).push({ i, ref });
      }
    }
  });
  const readers = (sheet, r, c) => {
    const s = sheet.toLowerCase();
    const out = [];
    for (const x of byCol.get(s)?.get(c) ?? []) if (r >= x.ref.r0 && r <= x.ref.r1) out.push(x.i);
    for (const x of wide.get(s) ?? []) if (r >= x.ref.r0 && r <= x.ref.r1 && c >= x.ref.c0 && c <= x.ref.c1) out.push(x.i);
    return out;
  };

  // What the change reaches.
  const dirty = new Set();
  const queue = [];
  const mark = (i) => {
    if (dirty.has(i)) return;
    dirty.add(i);
    queue.push([formulas[i].sheet, formulas[i].r, formulas[i].c]);
  };
  for (const t of changed.touched ?? []) {
    const i = at.get(keyOf(t.sheet, t.r, t.c));
    if (i !== undefined) mark(i);
    queue.push([t.sheet, t.r, t.c]);
  }
  // What reads cells no reference names (a table, INDIRECT, OFFSET) or changes by itself (TODAY): Excel works
  // it out again after any change, and so does this.
  if ((changed.touched ?? []).length || (changed.moved ?? []).length) formulas.forEach((fi, i) => fi.volatile && mark(i));
  for (const m of changed.moved ?? []) {
    const s = m.sheet.toLowerCase();
    formulas.forEach((fi, i) => {
      if (fi.refs.some((ref) => ref.sheet === s && (m.axis === "row" ? ref.r1 === Infinity : ref.c1 === Infinity))) mark(i);
    });
  }
  while (queue.length) {
    const [s, r, c] = queue.pop();
    for (const i of readers(s, r, c)) mark(i);
  }
  if (!dirty.size) return { bytes, computed: 0, notComputed: [] };

  // Worked out, each once, from the cells they read.
  const done = new Map();
  const doing = new Set();
  const why = new Map();
  const serialToday = today ?? todaySerial(date1904);
  const work = (i) => {
    if (done.has(i)) {
      const v = done.get(i);
      if (v === NOT) throw new NotKnown(why.get(i));
      return v;
    }
    const fi = formulas[i];
    if (doing.has(i)) throw new NotKnown("it reads itself (a circular reference)");
    if (Date.now() > stop) {
      done.set(i, NOT);
      why.set(i, "there were too many to work out here");
      throw new NotKnown(why.get(i));
    }
    doing.add(i);
    try {
      if (fi.bad) throw new NotKnown(fi.bad);
      const v = evaluate(fi.ast, ctxOf(fi));
      done.set(i, v);
      return v;
    } catch (e) {
      done.set(i, NOT);
      why.set(i, e instanceof NotKnown ? e.message : e.message || String(e));
      throw new NotKnown(why.get(i));
    } finally {
      doing.delete(i);
    }
  };
  const valueAt = (sheetName, r, c) => {
    const sheet = sheetOf.get(String(sheetName).toLowerCase());
    if (!sheet) return { error: "#REF!" };
    const i = at.get(keyOf(sheet.name, r, c));
    if (i !== undefined && dirty.has(i)) return work(i);
    return valueOfCell(cellAt(sheet, r, c), date1904);
  };
  const ctxOf = (fi) => ({
    sheet: fi.sheet,
    r: fi.r,
    c: fi.c,
    date1904,
    today: serialToday,
    cell: valueAt,
    bounds: (name) => {
      const s = sheetOf.get(String(name).toLowerCase());
      return s ? { rows: s.rows, cols: s.cols } : null;
    },
    name: (name) => {
      const defs = names.get(String(name).toLowerCase()) ?? [];
      const def = defs.find((d) => d.sheet && d.sheet.toLowerCase() === fi.sheet.toLowerCase()) ?? defs.find((d) => d.sheet === null);
      return def ? def.text : null;
    },
    formulaAt: (name, r, c) => {
      const s = sheetOf.get(String(name).toLowerCase());
      const f = s ? cellAt(s, r, c)?.f : undefined;
      return f === undefined ? null : f;
    },
  });

  const results = [];
  const notComputed = [];
  for (const i of dirty) {
    const fi = formulas[i];
    let value;
    try {
      value = work(i);
    } catch {
      value = undefined;
      notComputed.push({ sheet: fi.sheet, at: a1Of(fi.r, fi.c), formula: "=" + fi.f, why: why.get(i) ?? "" });
    }
    results.push({ sheet: fi.sheet, r: fi.r, c: fi.c, value });
  }
  return { bytes: writeResults(bytes, results), computed: results.length - notComputed.length, notComputed };
}

const NOT = Symbol("not known");

function a1Of(r, c) {
  let s = "";
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s + (r + 1);
}
