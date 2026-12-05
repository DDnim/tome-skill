// What is read off a book besides its cells: where a sheet's table is (its
// header row, its data rows, a total row under them, a column whose values
// name each row), each column's profile, the data's problems (check), what
// changed between two copies of a file (diff), and where a comment made on
// some cells is now that the file changed (locate).

import { a1, cellAt, colIndex, colName, DATE_TEXT, ERROR_TEXT, numberInText, parseAddress, rangeText, shown } from "./book.mjs";
import { mapRefs } from "./write.mjs";

const TOTAL = /^(grand\s+)?(total|totals|sum|subtotal|average|avg|mean)s?:?$|^(合計|合计|总计|總計|小計|小计|総計|总和|平均|平均值|平均値)$/i;
const KEY_NAME = /(^|[\s_\-.])(id|no|no\.|code|key|number|num|sku)$|^(id|code|key|sku)[\s_\-]|番号|コード|编号|編號|编码|代码|ＩＤ/i;
const LIMIT_CELLS = 500;

// ---- the table on a sheet ----

function lastUsed(sheet) {
  let lastRow = -1;
  let lastCol = -1;
  for (let r = sheet.rows - 1; r >= 0; r--) {
    for (let c = sheet.cols - 1; c >= 0; c--) {
      if (cellAt(sheet, r, c)) {
        if (lastRow === -1) lastRow = r;
        if (c > lastCol) lastCol = c;
        break;
      }
    }
    if (lastRow !== -1 && lastCol === sheet.cols - 1) break;
  }
  if (lastRow !== -1 && lastCol < sheet.cols - 1) {
    for (let r = 0; r < Math.min(sheet.rows, 5000); r++) for (let c = sheet.cols - 1; c > lastCol; c--) if (cellAt(sheet, r, c)) lastCol = c;
  }
  return { lastRow, lastCol };
}

/**
 * Where a sheet's table is: {header (its row, or null), first and last (its
 * data rows), total (a row of totals under them, or null), names (each
 * column's header), key (a column whose values are filled and unique, or
 * null), lastCol}. Rows and columns are 0-based.
 */
export function tableOf(sheet) {
  if (sheet._table) return sheet._table;
  const { lastRow, lastCol } = lastUsed(sheet);
  const width = lastCol + 1;
  let header = null;
  let firstFilled = -1;
  for (let r = 0; r <= Math.min(lastRow, 19); r++) {
    const filled = [];
    for (let c = 0; c <= lastCol; c++) {
      const cell = cellAt(sheet, r, c);
      if (cell) filled.push(cell);
    }
    if (!filled.length) continue;
    if (firstFilled === -1) firstFilled = r;
    if (r < lastRow && filled.length >= Math.max(width >= 2 ? 2 : 1, Math.ceil(width * 0.5)) && filled.every((x) => x.t === "s" && x.f === undefined)) {
      header = r;
      break;
    }
    if (filled.some((x) => x.t === "n" || x.t === "d") && filled.length >= Math.ceil(width * 0.5)) break;
  }
  const first = header !== null ? header + 1 : Math.max(0, firstFilled);
  let last = lastRow;
  let total = null;
  if (last > first) {
    const row = [];
    for (let c = 0; c <= lastCol; c++) row.push(cellAt(sheet, last, c));
    const label = row.find((x) => x && x.t === "s");
    // A sum (or an average, a count, the least or most) of the rows right above it: its range ends at the row before.
    const sums = row.some((x) => {
      if (!x?.f) return false;
      for (const m of x.f.matchAll(/\b(?:SUM|SUBTOTAL|AGGREGATE|AVERAGE|COUNTA?|MIN|MAX|MEDIAN)\s*\([^)]*?\$?[A-Za-z]{1,3}\$?(\d+):\$?[A-Za-z]{1,3}\$?(\d+)/gi)) if (Number(m[2]) === last && Number(m[1]) <= first + 1) return true;
      return false;
    });
    if ((label && TOTAL.test(label.w.trim())) || (sums && !row.some((x) => x && x.t === "s" && x !== label))) {
      total = last;
      last--;
      while (last >= first && ![...Array(width).keys()].some((c) => cellAt(sheet, last, c))) last--;
    }
  }
  const names = [];
  for (let c = 0; c <= lastCol; c++) names.push(header !== null ? shown(sheet, header, c).trim() : "");
  let key = null;
  if (header !== null && last - first >= 1) {
    const unique = (c) => {
      const seen = new Set();
      for (let r = first; r <= last; r++) {
        const v = shown(sheet, r, c).trim();
        if (!v || seen.has(v)) return false;
        seen.add(v);
      }
      return true;
    };
    const named = names.map((n, c) => (KEY_NAME.test(n) ? c : -1)).filter((c) => c >= 0);
    const firstCol = names.findIndex((n) => n);
    for (const c of [...named, firstCol]) {
      if (c >= 0 && unique(c)) {
        key = c;
        break;
      }
    }
  }
  sheet._table = { header, first, last, total, names, key, lastCol };
  return sheet._table;
}

/** A column's name for people: its header, else its letter. */
export const columnLabel = (table, c) => table.names[c] || colName(c);

// ---- profile ----

const dateKey = (s) => s.replace(/\d+/g, "9");

/**
 * Each column of the table: {c, col, name, type, n (data rows), filled,
 * blank, unique, min, max (what the smallest and largest show), formulas,
 * errors, textNumbers, dateKinds}.
 */
export function profile(sheet) {
  if (sheet._profile) return sheet._profile;
  const t = tableOf(sheet);
  const out = [];
  for (let c = 0; c <= t.lastCol; c++) {
    const counts = { n: 0, d: 0, s: 0, b: 0, e: 0 };
    const seen = new Set();
    let filled = 0;
    let formulas = 0;
    let textNumbers = 0;
    let min = null;
    let max = null;
    const kinds = new Set();
    for (let r = t.first; r <= t.last; r++) {
      const cell = cellAt(sheet, r, c);
      if (!cell) continue;
      filled++;
      counts[cell.t] = (counts[cell.t] ?? 0) + 1;
      if (cell.f !== undefined) formulas++;
      if (seen.size <= 100000) seen.add(cell.w);
      if (cell.t === "s" && (numberInText(cell.v) !== null || (!sheet.csv && /^[+-]?\d+(\.\d+)?$/.test(String(cell.v))))) textNumbers++;
      if (cell.t === "d" && typeof cell.v === "string") kinds.add(dateKey(cell.v));
      else if (cell.t === "d") kinds.add("date");
      else if (cell.t === "s" && DATE_TEXT.test(String(cell.v).trim())) kinds.add("text:" + dateKey(String(cell.v).trim()));
      const num = typeof cell.v === "number" ? cell.v : cell.t === "n" ? Number(String(cell.v).replace(/[,%]/g, "")) : NaN;
      if ((cell.t === "n" || cell.t === "d") && Number.isFinite(num)) {
        if (!min || num < min.v) min = { v: num, w: cell.w };
        if (!max || num > max.v) max = { v: num, w: cell.w };
      } else if (cell.t === "d") {
        if (!min || cell.w < min.w) min = { v: cell.w, w: cell.w };
        if (!max || cell.w > max.w) max = { v: cell.w, w: cell.w };
      }
    }
    const n = Math.max(0, t.last - t.first + 1);
    const top = Object.entries(counts).sort((x, y) => y[1] - x[1])[0];
    const type = filled === 0 ? "empty" : formulas * 2 > filled ? "formula" : { n: "number", d: "date", s: "text", b: "boolean", e: "error" }[top[0]] ?? "text";
    out.push({
      c,
      col: colName(c),
      name: t.names[c] ?? "",
      type,
      n,
      filled,
      blank: n - filled,
      unique: seen.size,
      min: min?.w ?? null,
      max: max?.w ?? null,
      formulas,
      errors: counts.e,
      textNumbers: type === "number" || (type === "formula" && counts.n > counts.s) ? textNumbers : 0,
      dateKinds: type === "date" ? kinds.size : 0,
    });
  }
  sheet._profile = out;
  return out;
}

// ---- check ----

/** Cells as A1 ranges: a run down one column is one range. */
export function compress(cells) {
  const byCol = new Map();
  for (const { r, c } of cells) (byCol.get(c) ?? byCol.set(c, []).get(c)).push(r);
  const out = [];
  for (const [c, rows] of byCol) {
    rows.sort((x, y) => x - y);
    for (let i = 0; i < rows.length; ) {
      let j = i;
      while (j + 1 < rows.length && rows[j + 1] === rows[j] + 1) j++;
      out.push({ r: rows[i], c, text: rows[i] === rows[j] ? a1(rows[i], c) : `${a1(rows[i], c)}:${a1(rows[j], c)}` });
      i = j + 1;
    }
  }
  return out.sort((x, y) => x.r - y.r || x.c - y.c).map((x) => x.text);
}

/** A formula with its references made relative to its cell (R[1]C[-2]), to compare it with its neighbors'. */
export function shapeOf(f, r, c) {
  return f.replace(/("(?:[^"]|"")*")|(?<![A-Za-z0-9_.$\]])(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?![A-Za-z0-9_(.!])/g, (all, str, dc, col, dr, row) => {
    if (str) return str;
    const cc = dc ? `C${colIndex(col) + 1}` : `C[${colIndex(col) - c}]`;
    const rr = dr ? `R${row}` : `R[${Number(row) - 1 - r}]`;
    return rr + cc;
  });
}

const why = (s) => (/^\s/.test(s) ? "has a leading space" : /\s$/.test(s) ? "has a trailing space" : /[０-９]/.test(s) ? "is in full-width digits" : /^'/.test(s) ? "starts with '" : "is text");

function issue(sheet, kind, level, cells, title, detail, params = {}) {
  const list = compress(cells);
  return { kind, level, sheet: sheet.name, cells: list.slice(0, LIMIT_CELLS), count: cells.length, more: Math.max(0, list.length - LIMIT_CELLS), title, detail, params };
}

/** The data's problems on one sheet. */
function checkSheet(sheet) {
  const t = tableOf(sheet);
  const out = [];
  if (t.lastCol < 0) return out;
  const prof = profile(sheet);
  const label = (c) => columnLabel(t, c);
  const inMerge = new Set();
  for (const [r0, c0, r1, c1] of sheet.merges) for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (r !== r0 || c !== c0) inMerge.add(r * 16384 + c);

  // Errors in cells, by error.
  const errors = new Map();
  const noResult = [];
  for (let r = 0; r < sheet.rows; r++) {
    for (let c = 0; c <= t.lastCol; c++) {
      const cell = cellAt(sheet, r, c);
      if (!cell) continue;
      if (cell.t === "e" || (cell.t === "s" && sheet.csv && ERROR_TEXT.test(cell.w))) {
        const code = String(cell.v);
        (errors.get(code) ?? errors.set(code, []).get(code)).push({ r, c, cell });
      } else if (cell.f !== undefined && cell.v === null) noResult.push({ r, c, cell });
    }
  }
  for (const [code, cells] of errors) {
    const lead = cells.find((x) => x.cell.f?.includes("#REF!")) ?? cells.find((x) => x.cell.f !== undefined) ?? cells[0];
    const at = a1(lead.r, lead.c);
    const f = lead.cell.f;
    const detail = f === undefined ? `${at} holds ${code}` : f.includes("#REF!") ? `${at}: =${f} points at a deleted cell` : `${at}: =${f}`;
    out.push(issue(sheet, "formula-error", "error", cells, `Formula error ${code}`, detail, { code, at, formula: f ?? null, ref: Boolean(f?.includes("#REF!")) }));
  }
  if (noResult.length) {
    const at = a1(noResult[0].r, noResult[0].c);
    out.push(issue(sheet, "no-result", "warn", noResult, "Formula without a stored result", `${at}: =${noResult[0].cell.f} shows nothing until the file is calculated (opened and saved in Excel)`, { at, formula: noResult[0].cell.f }));
  }

  // Duplicate rows.
  if (t.last > t.first) {
    const groups = new Map();
    for (let r = t.first; r <= t.last; r++) {
      let sig = "";
      let any = false;
      for (let c = 0; c <= t.lastCol; c++) {
        const w = shown(sheet, r, c);
        if (w) any = true;
        sig += w + "\u001f";
      }
      if (any) (groups.get(sig) ?? groups.set(sig, []).get(sig)).push(r);
    }
    const dup = [...groups.values()].filter((g) => g.length > 1);
    for (const rows of dup.slice(0, 20)) {
      const firstValue = [...Array(t.lastCol + 1).keys()].map((c) => shown(sheet, rows[0], c)).find(Boolean);
      const cells = rows.map((r) => ({ r, c: 0 }));
      const it = issue(sheet, "duplicate-row", "error", cells, "Duplicate row", `${firstValue} appears ${rows.length} times, all cells equal (rows ${rows.map((r) => r + 1).join(", ")})`, { value: firstValue, times: rows.length, rows: rows.map((r) => r + 1) });
      it.cells = rows.map((r) => `${r + 1}:${r + 1}`);
      out.push(it);
    }
    if (dup.length > 20) {
      const rows = dup.slice(20).flat();
      const it = issue(sheet, "duplicate-row", "error", rows.map((r) => ({ r, c: 0 })), "Duplicate row", `${dup.length - 20} more groups of equal rows`, { groups: dup.length - 20 });
      it.cells = rows.slice(0, LIMIT_CELLS).map((r) => `${r + 1}:${r + 1}`);
      out.push(it);
    }
  }

  for (const p of prof) {
    const c = p.c;
    if (p.filled === 0) continue;
    // Numbers stored as text, in a column of numbers.
    if (p.textNumbers > 0) {
      const cells = [];
      for (let r = t.first; r <= t.last; r++) {
        const cell = cellAt(sheet, r, c);
        if (cell?.t === "s" && (numberInText(cell.v) !== null || (!sheet.csv && /^[+-]?\d+(\.\d+)?$/.test(String(cell.v))))) cells.push({ r, c, w: String(cell.v) });
      }
      if (cells.length) {
        const s = cells[0].w;
        const detail = cells.length === 1 ? `"${s}" ${why(s)}; SUM skips it` : `${cells.length} cells in ${label(c)}, as "${s}" (${why(s)}); SUM skips them`;
        out.push(issue(sheet, "text-number", "warn", cells, "Number stored as text", detail, { value: s, why: why(s), n: cells.length, column: label(c) }));
      }
    }
    // Dates written more than one way, in a column of dates.
    if (p.type === "date" && p.dateKinds > 1) {
      const kinds = new Map();
      for (let r = t.first; r <= t.last; r++) {
        const cell = cellAt(sheet, r, c);
        if (!cell) continue;
        const k = cell.t === "d" && typeof cell.v === "number" ? "date" : cell.t === "d" ? dateKey(String(cell.v)) : cell.t === "s" && DATE_TEXT.test(String(cell.v).trim()) ? "text:" + dateKey(String(cell.v).trim()) : null;
        if (k) (kinds.get(k) ?? kinds.set(k, []).get(k)).push({ r, c, w: cell.w });
      }
      const sorted = [...kinds.entries()].sort((x, y) => y[1].length - x[1].length);
      const [major, ...rest] = sorted;
      const cells = rest.flatMap(([, list]) => list);
      if (cells.length) {
        const s = cells[0].w;
        const others = (n) => `${n} other${n === 1 ? " is" : "s are"}`;
        const detail = major[0] === "date" ? `${s} is text; ${others(major[1].length)} dates` : `${s} is written another way; ${others(major[1].length)} like ${major[1][0].w}`;
        out.push(issue(sheet, "mixed-dates", "warn", cells, "Mixed date formats", detail, { value: s, others: major[1].length, like: major[0] === "date" ? null : major[1][0].w }));
      }
    }
    // Empty in a column that is filled almost everywhere.
    if (p.n >= 5 && p.blank > 0 && p.filled / p.n >= 0.9) {
      const cells = [];
      for (let r = t.first; r <= t.last; r++) if (!cellAt(sheet, r, c) && !inMerge.has(r * 16384 + c)) cells.push({ r, c });
      if (cells.length) out.push(issue(sheet, "blank", "warn", cells, "Blank in a filled column", `${label(c)} is empty in ${cells.length} of ${p.n} rows`, { column: label(c), n: cells.length, of: p.n }));
    }
    // A cell that is not the formula the rest of its column is.
    if (!sheet.csv && p.formulas >= 3 && p.formulas * 2 > p.filled) {
      const shapes = new Map();
      for (let r = t.first; r <= t.last; r++) {
        const cell = cellAt(sheet, r, c);
        if (cell?.f !== undefined) {
          const s = shapeOf(cell.f, r, c);
          (shapes.get(s) ?? shapes.set(s, []).get(s)).push(r);
        }
      }
      const [shape, rows] = [...shapes.entries()].sort((x, y) => y[1].length - x[1].length)[0];
      if (rows.length * 2 > p.formulas) {
        const example = cellAt(sheet, rows[0], c).f;
        const cells = [];
        for (let r = t.first; r <= t.last; r++) {
          const cell = cellAt(sheet, r, c);
          if (cell && (cell.f === undefined || shapeOf(cell.f, r, c) !== shape) && cell.t !== "e") cells.push({ r, c, cell });
        }
        if (cells.length) {
          const x = cells[0].cell;
          const detail = x.f === undefined ? `a typed value (${x.w}) where the others are =${example}` : `=${x.f} where the others are like =${example}`;
          out.push(issue(sheet, "formula-differs", "warn", cells, "Formula differs from its column", detail, { typed: x.f === undefined, value: x.w, formula: x.f ?? null, example }));
        }
      }
    }
  }

  // The header: a column with values and no name; a name twice.
  if (t.header !== null) {
    const empty = prof.filter((p) => !t.names[p.c] && p.filled > 0).map((p) => ({ r: t.header, c: p.c }));
    if (empty.length) out.push(issue(sheet, "empty-header", "warn", empty, "Empty header", `${empty.map((x) => colName(x.c)).join(", ")}: values with no column name`, { columns: empty.map((x) => colName(x.c)) }));
    const byName = new Map();
    t.names.forEach((n, c) => n && (byName.get(n) ?? byName.set(n, []).get(n)).push(c));
    for (const [name, cs] of byName) {
      if (cs.length > 1) out.push(issue(sheet, "duplicate-header", "warn", cs.map((c) => ({ r: t.header, c })), "Duplicate header", `"${name}" names ${cs.length} columns (${cs.map(colName).join(", ")})`, { name, columns: cs.map(colName) }));
    }
  }

  // A csv row with more or fewer fields than its header.
  if (sheet.csv) {
    const want = sheet.data[t.header ?? t.first]?.length ?? 0;
    const rows = [];
    for (let r = 0; r < sheet.data.length; r++) {
      const row = sheet.data[r];
      if (row.length !== want && !(row.length === 1 && row[0] === "")) rows.push(r);
    }
    if (rows.length) {
      const r = rows[0];
      const it = issue(sheet, "ragged", "warn", rows.map((x) => ({ r: x, c: 0 })), "Row with a different number of fields", rows.length === 1 ? `row ${r + 1} has ${sheet.data[r].length} fields; the header has ${want}` : `${rows.length} rows, as row ${r + 1} (${sheet.data[r].length} fields; the header has ${want})`, { row: r + 1, fields: sheet.data[r].length, want, n: rows.length, line: sheet.lines[r] });
      it.cells = rows.slice(0, LIMIT_CELLS).map((x) => `${x + 1}:${x + 1}`);
      out.push(it);
    }
  }
  return out;
}

/** The problems of the data in a book, errors first: [{kind, level, sheet, cells, count, title, detail, params}]. */
export function check(book) {
  const out = [];
  for (const sheet of book.sheets) out.push(...checkSheet(sheet));
  const order = (x) => (x.level === "error" ? 0 : 1);
  const sheetAt = new Map(book.sheets.map((s, i) => [s.name, i]));
  return out.map((x, i) => ({ ...x, i })).sort((x, y) => order(x) - order(y) || sheetAt.get(x.sheet) - sheetAt.get(y.sheet) || x.i - y.i).map(({ i, ...x }, n) => ({ id: `${x.kind}:${n}`, ...x }));
}

// ---- diff ----

/** The pairs of equal items two lists share, in order (Myers, after their common start and end); null past `cap` differences. */
function common(a, b, cap = 2000) {
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  let s = 0;
  while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  const mid = myers(a.slice(p, a.length - s), b.slice(p, b.length - s), cap);
  if (!mid) return null;
  const out = [];
  for (let i = 0; i < p; i++) out.push([i, i]);
  for (const [x, y] of mid) out.push([x + p, y + p]);
  for (let i = 0; i < s; i++) out.push([a.length - s + i, b.length - s + i]);
  return out;
}

function myers(a, b, cap) {
  const n = a.length;
  const m = b.length;
  const max = n + m;
  if (max === 0) return [];
  const off = max + 1;
  const v = new Int32Array(2 * max + 3);
  // trace[d]: v as round d found it, for k in [-d-1, d+1].
  const trace = [];
  const at = (d, k) => trace[d][k + d + 1];
  for (let d = 0; d <= max; d++) {
    if (d > cap) return null;
    trace.push(v.slice(off - d - 1, off + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) x++, y++;
      v[off + k] = x;
      if (x < n || y < m) continue;
      const pairs = [];
      let cx = n;
      let cy = m;
      for (let dd = d; dd >= 0; dd--) {
        const kk = cx - cy;
        const prevK = kk === -dd || (kk !== dd && at(dd, kk - 1) < at(dd, kk + 1)) ? kk + 1 : kk - 1;
        const px = at(dd, prevK);
        const py = px - prevK;
        while (cx > px && cy > py) pairs.push([--cx, --cy]);
        cx = px;
        cy = py;
      }
      return pairs.reverse();
    }
  }
  return null;
}

/**
 * A formula as it reads from its own cell (r, c): references without $ as
 * offsets from it, so a formula that moved with its row (=E14*F14 in row 14,
 * =E13*F13 in row 13) is the same formula.
 */
function relative(f, r, c) {
  return mapRefs(f, (ref) => {
    if (ref.kind === "error") return undefined;
    const [ac0, ar0, ac1, ar1] = ref.abs;
    const row = (n, abs) => (abs ? `R${n}` : `R[${n - r}]`);
    const col = (n, abs) => (abs ? `C${n}` : `C[${n - c}]`);
    const pre = ref.sheet === null ? "" : ref.sheet + "!";
    if (ref.kind === "col") return `${pre}${col(ref.c0, ac0)}:${col(ref.c1, ac1)}`;
    if (ref.kind === "row") return `${pre}${row(ref.r0, ar0)}:${row(ref.r1, ar1)}`;
    return `${pre}${row(ref.r0, ar0)}${col(ref.c0, ac0)}:${row(ref.r1, ar1)}${col(ref.c1, ac1)}`;
  });
}

/** A cell (at r, c) as diff compares it: its formula from where it is, whether it is text, what it shows (a number typed as text shows the same). */
const cellSig = (cell, r, c) => (cell ? (cell.f !== undefined ? "=" + relative(cell.f, r, c) + "\u0001" : "") + (cell.t === "s" ? "\u0002" : "") + cell.w : "");
const look = (cell) => ({ w: cell?.w ?? "", f: cell?.f ?? null });

/** What kind of change a cell had: a at (ra, ca) before, b at (rb, cb) now. */
function changeKind(a, b, ra, ca, rb, cb) {
  if (!a) return "added";
  if (!b) return "cleared";
  const fa = a.f === undefined ? undefined : relative(a.f, ra, ca);
  const fb = b.f === undefined ? undefined : relative(b.f, rb, cb);
  if (fa !== fb) return fa !== undefined && fb !== undefined ? "formula" : fb !== undefined ? "value-to-formula" : "formula-to-value";
  if (fa !== undefined) return "recalculated";
  if (a.t === "s" && b.t === "n") return "text-to-number";
  if (a.t === "s" && b.t === "d") return "text-to-date";
  return "value";
}

/** How far down the added rows a changed row is looked for (by its other cells). */
const SIMILAR_WINDOW = 50;

function diffSheet(a, b, cap = 2000) {
  const ta = tableOf(a);
  const tb = tableOf(b);
  // Columns: by their header when both have one, else where they are.
  const pairs = [];
  const colsAdded = [];
  const colsRemoved = [];
  if (ta.header !== null && tb.header !== null) {
    const used = new Set();
    const leftA = [];
    for (let ca = 0; ca <= ta.lastCol; ca++) {
      const name = ta.names[ca];
      const cb = name ? tb.names.findIndex((n, i) => n === name && !used.has(i)) : -1;
      if (cb >= 0) pairs.push([ca, cb]), used.add(cb);
      else leftA.push(ca);
    }
    const leftB = [...Array(tb.lastCol + 1).keys()].filter((cb) => !used.has(cb));
    for (const ca of leftA) {
      const i = leftB.indexOf(ca);
      if (i >= 0) pairs.push([ca, ca]), leftB.splice(i, 1);
      else colsRemoved.push({ col: colName(ca), name: ta.names[ca] });
    }
    for (const cb of leftB) colsAdded.push({ col: colName(cb), name: tb.names[cb] });
  } else {
    for (let c = 0; c <= Math.max(ta.lastCol, tb.lastCol); c++) pairs.push([c, c]);
  }
  const rowSig = (s, r, side) => pairs.map((p) => cellSig(cellAt(s, r, p[side]), r, p[side])).join("\u001f");
  const rowsA = Math.max(0, ta.lastCol >= 0 ? Math.max(ta.last, ta.total ?? -1) + 1 : 0);
  const rowsB = Math.max(0, tb.lastCol >= 0 ? Math.max(tb.last, tb.total ?? -1) + 1 : 0);
  const sa = [];
  const sb = [];
  for (let r = 0; r < rowsA; r++) sa.push(rowSig(a, r, 0));
  for (let r = 0; r < rowsB; r++) sb.push(rowSig(b, r, 1));
  let same = rowsA + rowsB <= 400000 ? common(sa, sb) : null;
  if (!same) same = [...Array(Math.min(rowsA, rowsB)).keys()].filter((r) => sa[r] === sb[r]).map((r) => [r, r]);
  // Between the rows that stayed: rows that changed, added, removed.
  const cells = [];
  const rowsAdded = [];
  const rowsRemoved = [];
  let more = 0;
  const preview = (s, r) => {
    const out = [];
    for (let c = 0; c <= Math.min(s === a ? ta.lastCol : tb.lastCol, 40) && out.length < 6; c++) {
      const w = shown(s, r, c);
      if (w) out.push(w);
    }
    return out.join(" · ");
  };
  const similar = (ra, rb) => {
    let eq = 0;
    let any = 0;
    for (const [ca, cb] of pairs) {
      const x = cellSig(cellAt(a, ra, ca), ra, ca);
      const y = cellSig(cellAt(b, rb, cb), rb, cb);
      if (x || y) any++;
      if (x === y && x) eq++;
    }
    return any === 0 ? 1 : eq / any;
  };
  const compare = (ra, rb) => {
    for (const [ca, cb] of pairs) {
      const x = cellAt(a, ra, ca);
      const y = cellAt(b, rb, cb);
      if (cellSig(x, ra, ca) === cellSig(y, rb, cb)) continue;
      if (cells.length >= cap) {
        more++;
        continue;
      }
      cells.push({ kind: changeKind(x, y, ra, ca, rb, cb), at: a1(rb, cb), r: rb, c: cb, was: a1(ra, ca), before: look(x), after: look(y) });
    }
  };
  // A hunk of rows that are not as they were: pairs of the same row (by its key when the table has one, else in
  // order, or by its other cells), the rest added or removed.
  const keyed = ta.key !== null && tb.key !== null && ta.names[ta.key] === tb.names[tb.key];
  const hunk = (dels, ins, eb) => {
    const pairOf = new Map();
    if (keyed) {
      const byKey = new Map();
      for (const rb of ins) {
        const k = shown(b, rb, tb.key).trim();
        if (k && !byKey.has(k)) byKey.set(k, rb);
      }
      for (const ra of dels) {
        const k = shown(a, ra, ta.key).trim();
        if (k && byKey.has(k)) pairOf.set(ra, byKey.get(k)), byKey.delete(k);
      }
    }
    const taken = new Set(pairOf.values());
    const leftA = dels.filter((r) => !pairOf.has(r));
    const leftB = ins.filter((r) => !taken.has(r));
    if (!keyed && leftA.length === leftB.length) leftA.forEach((ra, i) => pairOf.set(ra, leftB[i]));
    else {
      let j = 0;
      for (const ra of leftA) {
        let k = j;
        while (k < leftB.length && k < j + SIMILAR_WINDOW && similar(ra, leftB[k]) < 0.5) k++;
        if (k < leftB.length && k < j + SIMILAR_WINDOW) pairOf.set(ra, leftB[k]), (j = k + 1);
      }
    }
    // A removed row is drawn where the next row that stayed is now.
    const at = new Map();
    let next = eb;
    for (let i = dels.length - 1; i >= 0; i--) {
      if (pairOf.has(dels[i])) next = pairOf.get(dels[i]);
      else at.set(dels[i], next);
    }
    for (const ra of dels) {
      if (pairOf.has(ra)) compare(ra, pairOf.get(ra));
      else rowsRemoved.push({ row: ra + 1, at: at.get(ra) + 1, values: preview(a, ra) });
    }
    const paired = new Set(pairOf.values());
    for (const rb of ins) if (!paired.has(rb)) rowsAdded.push({ row: rb + 1, values: preview(b, rb) });
  };
  let pa = 0;
  let pb = 0;
  for (const [ea, eb] of [...same, [rowsA, rowsB]]) {
    if (ea > pa || eb > pb) hunk([...Array(ea - pa).keys()].map((i) => pa + i), [...Array(eb - pb).keys()].map((i) => pb + i), eb);
    pa = ea + 1;
    pb = eb + 1;
  }
  return { name: b.name, cells, more, rowsAdded, rowsRemoved, colsAdded, colsRemoved, count: cells.length + more + rowsAdded.length + rowsRemoved.length + colsAdded.length + colsRemoved.length };
}

/** What changed from book `a` to book `b`: per sheet, the cells, rows and columns; sheets added and removed. */
export function diff(a, b) {
  const names = new Set(b.sheets.map((s) => s.name));
  const sheets = [];
  for (const sb of b.sheets) {
    const sa = a.sheets.find((s) => s.name === sb.name) ?? (a.kind === "csv" && b.kind === "csv" ? a.sheets[0] : null);
    if (sa) sheets.push(diffSheet(sa, sb));
  }
  const sheetsAdded = b.sheets.filter((s) => !a.sheets.some((x) => x.name === s.name) && !(a.kind === "csv" && b.kind === "csv")).map((s) => s.name);
  const sheetsRemoved = a.sheets.filter((s) => !names.has(s.name) && !(a.kind === "csv" && b.kind === "csv")).map((s) => s.name);
  return { sheets: sheets.filter((s) => s.count > 0), sheetsAdded, sheetsRemoved, count: sheets.reduce((n, s) => n + s.count, 0) + sheetsAdded.length + sheetsRemoved.length };
}

// ---- a comment's place ----

const SNAP = 10;
const ROW_SNAP = 60;

/** The first range of an anchor, clipped to what the sheet has. */
function boxOf(sheet, range) {
  const r = parseAddress(range)?.ranges[0];
  if (!r) return null;
  return { ...r, r1: Math.min(r.r1, Math.max(r.r0, sheet.rows - 1)), c1: Math.min(r.c1, Math.max(r.c0, sheet.cols - 1)) };
}

/**
 * What an anchor holds when it is made, so it can be found again: the
 * header names of its columns, the key of its row, what its cells show, and
 * what its whole first row shows. `a`: {sheet, range, kind, image?}.
 */
export function snapshot(book, a) {
  const sheet = book.sheets.find((s) => s.name === a.sheet);
  if (!sheet) return a;
  const t = tableOf(sheet);
  const out = { ...a };
  if (a.kind === "image") {
    const img = sheet.images[a.image];
    return img ? { ...out, imageName: img.name } : out;
  }
  const all = parseAddress(a.range)?.ranges ?? [];
  const box = boxOf(sheet, a.range);
  if (!box) return out;
  if (a.kind !== "row") out.head = [...Array(Math.min(box.c1 - box.c0 + 1, SNAP)).keys()].map((i) => t.names[box.c0 + i] ?? "");
  if (a.kind === "col") return out;
  if (t.key !== null && box.r0 >= t.first && box.r0 <= t.last) out.key = { name: t.names[t.key], value: shown(sheet, box.r0, t.key).trim() };
  out.values = valuesAt(sheet, all);
  out.row = [...Array(Math.min(Math.max(t.lastCol + 1, 1), ROW_SNAP)).keys()].map((c) => shown(sheet, box.r0, c));
  return out;
}

/**
 * What the cells of `ranges` show: at most SNAP rows and SNAP columns of
 * each, and none past the sheet's last row or column (a whole row is as wide
 * as the sheet; cells below the data are no rows). Made and found again the
 * same way, so a place nothing was written to stays "same".
 */
function valuesAt(sheet, ranges) {
  const values = [];
  for (const r of ranges) {
    for (let y = r.r0; y <= Math.min(r.r1, r.r0 + SNAP - 1, sheet.rows - 1); y++) {
      const line = [];
      for (let x = r.c0; x <= Math.min(r.c1, r.c0 + SNAP - 1, Math.max(r.c0, sheet.cols - 1)); x++) line.push(shown(sheet, y, x));
      values.push(line);
    }
  }
  return values.slice(0, 50);
}

/**
 * Where an anchor is now: {sheet, range, status}. status: "same" (there,
 * as it was), "changed" (there, its cells changed), "moved" (its row or
 * column is elsewhere now: range is the new place), "lost" (it cannot be
 * found: range is where it was). null for a comment on the whole file.
 */
export function locate(book, a) {
  if (!a) return null;
  const sheet = book.sheets.find((s) => s.name === a.sheet);
  const lost = { sheet: a.sheet, range: a.range ?? null, status: "lost" };
  if (!sheet) return lost;
  if (a.kind === "image") {
    const n = sheet.images.findIndex((img) => img.name === a.imageName);
    if (n === -1) return sheet.images[a.image] && !a.imageName ? { sheet: a.sheet, range: a.range, image: a.image, status: "same" } : lost;
    return { sheet: a.sheet, range: a.range, image: n, status: n === a.image ? "same" : "moved" };
  }
  const parsed = parseAddress(a.range);
  if (!parsed) return lost;
  const ranges = parsed.ranges;
  const t = tableOf(sheet);
  // Columns: found by their header when it had one.
  let dc = 0;
  if (a.head?.[0] && t.header !== null) {
    const now = t.names.indexOf(a.head[0]);
    if (now === -1) return lost;
    dc = now - ranges[0].c0;
  }
  const moved = (dr) => ranges.map((r) => ({ r0: r.r0 + dr, r1: r.r1 === Infinity ? Infinity : r.r1 + dr, c0: r.c0 + dc, c1: r.c1 === Infinity ? Infinity : r.c1 + dc }));
  const place = (dr, status) => ({ sheet: a.sheet, range: moved(dr).map(rangeText).join(","), status: status === "same" && (dr || dc) ? "moved" : status });
  if (a.kind === "col") return place(0, "same");
  const same = (dr) => JSON.stringify(valuesAt(sheet, moved(dr))) === JSON.stringify(a.values ?? []);
  if (ranges.length > 1) return place(0, same(0) ? "same" : "changed");
  // A row with a key: found by it.
  if (a.key?.value && t.key !== null && t.names[t.key] === a.key.name) {
    for (let r = t.first; r <= t.last; r++) {
      if (shown(sheet, r, t.key).trim() === a.key.value) {
        const dr = r - ranges[0].r0;
        return place(dr, same(dr) ? "same" : dr ? "moved" : "changed");
      }
    }
    return lost;
  }
  if (same(0)) return place(0, "same");
  // Without one: the row whose other cells are as they were (a row that was
  // empty has nothing to be found by: it stays where it was).
  const row = a.row ?? [];
  if (!row.some(Boolean)) return place(0, "changed");
  const r0 = ranges[0].r0;
  const anchored = (c) => c >= ranges[0].c0 && c <= ranges[0].c1;
  const score = (r) => {
    let eq = 0;
    let any = 0;
    for (let c = 0; c < row.length; c++) {
      if (anchored(c)) continue;
      const was = row[c];
      const now = shown(sheet, r, c + dc);
      if (was || now) any++;
      if (was && was === now) eq++;
    }
    return any === 0 ? null : eq / any;
  };
  const here = score(r0);
  if (here === null || here >= 0.8) return place(0, "changed");
  let best = -1;
  let bestScore = 0.8;
  for (let r = Math.max(0, t.first); r <= Math.max(t.last, t.total ?? -1); r++) {
    if (r === r0) continue;
    const s = score(r);
    if (s !== null && s >= bestScore && (s > bestScore || best === -1)) (best = r), (bestScore = s);
  }
  if (best === -1) return lost;
  return place(best - r0, "moved");
}
