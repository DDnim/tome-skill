// The changes an agent asks for, written into a spreadsheet file. An .xlsx is
// a zip of XML parts: only the parts a change touches are written again, and
// every other part is copied as it was (pictures, charts, pivot tables,
// macros, conditional formats, what this does not know). A .csv / .tsv keeps
// its encoding, delimiter, quoting and line ends, and the rows that did not
// change keep their bytes. No dependencies: Node 20+.
//
// A change (an "op"), as JSON:
//   {"set": "Sheet!B8", "value": 12}           a number, text, true/false, null (empty), "=FORMULA"
//   {"set": "Sheet!G2:G16", "value": "=E2*F2"}  one value or formula for every cell (a formula moves as when filled)
//   {"set": "Sheet!A8", "values": [[...], ...]} a block, rows of values, from that cell (or exactly that range)
//   {"set": "Sheet!A1", "text": "=not a formula"}   text as it is; {"date": "2026-11-07"}: a date
//   "format", "bold", "align", "wrap" on a set: the cells' number format and look (alone: only the look)
//   {"clear": "Sheet!H11:H12"}                  values and formulas go; the look stays
//   {"insert": "Sheet!10:11"} / {"insert": "Sheet!C:C"}, {"delete": …}   rows or columns
//   {"addSheet": "Name", "after": "Sheet"}, {"renameSheet": "Old", "to": "New"}, {"deleteSheet": "Name"}
//   {"width": "Sheet!C:E", "chars": 20}, {"freeze": "Sheet!B2"} (A1: none)

import path from "node:path";
import { a1, attrsOf, colIndex, colName, DATE_TEXT, decodeText, parseAddress, parseCsv, shiftFormula, sniffDelimiter, unescapeXml } from "./book.mjs";
import { BUILTIN, isDateFormat } from "./format.mjs";
import { openZip, writeZip, ZipError } from "./zip.mjs";

export class WriteError extends Error {}

const MAX_ROW = 1048576;
const MAX_COL = 16384;
/** The most cells one change may write. */
const MAX_CELLS = 2_000_000;

const NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const REL = (t) => `http://schemas.openxmlformats.org/officeDocument/2006/relationships/${t}`;
const CT = {
  worksheet: "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml",
  sst: "application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml",
  styles: "application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml",
  workbook: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml",
};

// ---- text ----

export const escXml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Text for a cell: XML escapes, and Excel's own for what XML cannot hold (and for text that looks like one). */
const escCellText = (s) =>
  escXml(String(s).replace(/_x[0-9A-Fa-f]{4}_/g, (m) => "_x005F" + m).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, (ch) => `_x${ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}_`));
const tText = (p, s) => `<${p}t${/^\s|\s$|\n/.test(s) ? ' xml:space="preserve"' : ""}>${escCellText(s)}</${p}t>`;

const attrRe = (name) => new RegExp(`\\s${name.replace(/[:.]/g, "\\$&")}\\s*=\\s*("[^"]*"|'[^']*')`);
/** An attribute of a tag's raw attribute text, unescaped; undefined when it has none. */
export function getAttr(raw, name) {
  const m = attrRe(name).exec(raw);
  return m ? unescapeXml(m[1].slice(1, -1)) : undefined;
}
/** The raw attribute text with that attribute set (null: taken away). */
export function setAttr(raw, name, value) {
  const re = attrRe(name);
  if (value === null || value === undefined) return raw.replace(re, "");
  const text = ` ${name}="${escXml(value)}"`;
  return re.test(raw) ? raw.replace(re, text) : raw + text;
}

/** A number as an xlsx writes it. */
function numText(v) {
  if (!Number.isFinite(v)) throw new WriteError(`not a number a cell can hold: ${v}`);
  return String(Object.is(v, -0) ? 0 : v);
}

const sameName = (a, b) => a !== null && b !== null && a.toLowerCase() === b.toLowerCase();

/** A sheet's name as a formula writes it before `!`. */
export function sheetPrefix(name) {
  const plain = /^[A-Za-z_\u00C0-\uFFFF][\w.\u00C0-\uFFFF]*$/.test(name) && !/^[A-Za-z]{1,3}\d+$/.test(name) && !/^[RrCc]\d*$/.test(name) && !/^(TRUE|FALSE)$/i.test(name);
  return (plain ? name : `'${name.replace(/'/g, "''")}'`) + "!";
}

// ---- references in formulas ----

const NAME_CH = "A-Za-z0-9_.\\u00C0-\\uFFFF";
const REF_RE = new RegExp(
  `("(?:[^"]|"")*")` + // 1 a string
    `|(\\[(?:[^\\[\\]]|\\[[^\\[\\]]*\\])*\\])` + // 2 brackets: a table's columns, an external book
    `|(?<![${NAME_CH}$\\]'!])(?:('(?:[^']|'')+'|[A-Za-z_\\u00C0-\\uFFFF][${NAME_CH}]*)!)?` + // 3 a sheet
    `(?:(\\$?)([A-Za-z]{1,3})(\\$?)(\\d{1,7})(?::(\\$?)([A-Za-z]{1,3})(\\$?)(\\d{1,7}))?` + // 4-11 a cell or cells
    `|(\\$?)([A-Za-z]{1,3}):(\\$?)([A-Za-z]{1,3})` + // 12-15 columns
    `|(\\$?)(\\d{1,7}):(\\$?)(\\d{1,7})` + // 16-19 rows
    `|(#REF!))` + // 20
    `(?![${NAME_CH}(!\\[])`,
  "g",
);

/**
 * A formula with each reference given to `fn`, which returns the text to put
 * in its place (undefined: keep it). A reference: {sheet (as written,
 * unquoted; null: none), kind ("cell", "range", "col", "row", "error"), r0,
 * c0, r1, c1 (0-based; Infinity for whole columns or rows), abs: [c0, r0,
 * c1, r1] ($ or not)}. Strings, table columns and other books are left.
 */
export function mapRefs(f, fn) {
  let out = "";
  let last = 0;
  let m;
  REF_RE.lastIndex = 0;
  while ((m = REF_RE.exec(f))) {
    if (m[1] !== undefined || m[2] !== undefined) continue;
    let sheet = null;
    if (m[3] !== undefined) sheet = m[3].startsWith("'") ? m[3].slice(1, -1).replace(/''/g, "'") : m[3];
    if (sheet !== null && sheet.startsWith("[")) continue;
    let ref;
    if (m[5] !== undefined) {
      const r0 = Number(m[7]) - 1;
      const c0 = colIndex(m[5]);
      if (m[9] !== undefined) ref = { kind: "range", r0, c0, r1: Number(m[11]) - 1, c1: colIndex(m[9]), abs: [!!m[4], !!m[6], !!m[8], !!m[10]] };
      else ref = { kind: "cell", r0, c0, r1: r0, c1: c0, abs: [!!m[4], !!m[6], !!m[4], !!m[6]] };
    } else if (m[13] !== undefined) ref = { kind: "col", r0: 0, r1: Infinity, c0: colIndex(m[13]), c1: colIndex(m[15]), abs: [!!m[12], false, !!m[14], false] };
    else if (m[17] !== undefined) ref = { kind: "row", c0: 0, c1: Infinity, r0: Number(m[17]) - 1, r1: Number(m[19]) - 1, abs: [false, !!m[16], false, !!m[18]] };
    else ref = { kind: "error" };
    ref.sheet = sheet;
    const next = fn(ref);
    if (next === undefined) continue;
    out += f.slice(last, m.index) + next;
    last = m.index + m[0].length;
  }
  return last === 0 ? f : out + f.slice(last);
}

/** A reference as A1 text, with its sheet when it had one. */
export function refText(ref) {
  const pre = ref.sheet !== null && ref.sheet !== undefined ? sheetPrefix(ref.sheet) : "";
  const d = (b) => (b ? "$" : "");
  const [ac0, ar0, ac1, ar1] = ref.abs ?? [false, false, false, false];
  if (ref.kind === "error") return pre + "#REF!";
  if (ref.kind === "col") return `${pre}${d(ac0)}${colName(ref.c0)}:${d(ac1)}${colName(ref.c1)}`;
  if (ref.kind === "row") return `${pre}${d(ar0)}${ref.r0 + 1}:${d(ar1)}${ref.r1 + 1}`;
  const one = `${d(ac0)}${colName(ref.c0)}${d(ar0)}${ref.r0 + 1}`;
  return ref.kind === "cell" ? pre + one : `${pre}${one}:${d(ac1)}${colName(ref.c1)}${d(ar1)}${ref.r1 + 1}`;
}

/**
 * Where a span of rows (or columns) lo..hi is after `count` of them are put
 * in at `at` (count > 0) or taken out from `at` (count < 0), as [lo, hi];
 * null when all of it was taken out. hi may be Infinity.
 */
export function moveSpan(lo, hi, at, count, max) {
  if (count > 0) {
    const l = lo >= at ? lo + count : lo;
    let h = hi === Infinity ? Infinity : hi >= at ? hi + count : hi;
    if (l > max) return null;
    if (h !== Infinity && h > max) h = max;
    return [l, h];
  }
  const k = -count;
  const end = at + k;
  if (lo >= at && hi < end) return null;
  const l = lo < at ? lo : lo >= end ? lo - k : at;
  const h = hi === Infinity ? Infinity : hi < at ? hi : hi >= end ? hi - k : at - 1;
  return h !== Infinity && h < l ? null : [l, h];
}
/** Where one row (or column) is: as moveSpan, but one taken out lands where the cut was. */
const movePoint = (n, at, count) => (count > 0 ? (n >= at ? n + count : n) : n < at ? n : n >= at - count ? n + count : at);

/** A box (0-based) moved by rows or columns put in or taken out; null when it went. */
function moveBox(box, axis, at, count) {
  if (axis === "row") {
    if (box.r1 === Infinity && box.r0 === 0) return box;
    const s = moveSpan(box.r0, box.r1, at, count, MAX_ROW - 1);
    return s ? { ...box, r0: s[0], r1: s[1] } : null;
  }
  if (box.c1 === Infinity && box.c0 === 0) return box;
  const s = moveSpan(box.c0, box.c1, at, count, MAX_COL - 1);
  return s ? { ...box, c0: s[0], c1: s[1] } : null;
}

/**
 * A formula of sheet `own` after rows or columns of `sheet` moved. `seen.reshaped` is set when a reference
 * now covers other cells (it grew, shrank or became #REF!), not when it only moved with them.
 */
function moveFormula(f, own, { sheet, axis, at, count }, seen = {}) {
  return mapRefs(f, (ref) => {
    if (ref.kind === "error" || !sameName(ref.sheet ?? own, sheet)) return undefined;
    const box = moveBox(ref, axis, at, count);
    if (!box) {
      seen.reshaped = true;
      return refText({ kind: "error", sheet: ref.sheet });
    }
    if (box.r0 === ref.r0 && box.r1 === ref.r1 && box.c0 === ref.c0 && box.c1 === ref.c1) return undefined;
    if (box.r1 - box.r0 !== ref.r1 - ref.r0 || box.c1 - box.c0 !== ref.c1 - ref.c0) seen.reshaped = true;
    return refText(box);
  });
}

/** A list of ranges ("A1:B2 D4", as sqref writes them) moved; "" when none is left. */
function moveSqref(text, axis, at, count) {
  const out = [];
  for (const part of String(text).trim().split(/\s+/)) {
    const ref = parseAddress(part)?.ranges[0];
    if (!ref) {
      out.push(part);
      continue;
    }
    const box = moveBox(ref, axis, at, count);
    if (box) out.push(boxText(box));
  }
  return out.join(" ");
}
const boxText = (b) => {
  if (b.r1 === Infinity) return `${colName(b.c0)}:${colName(b.c1)}`;
  if (b.c1 === Infinity) return `${b.r0 + 1}:${b.r1 + 1}`;
  return b.r0 === b.r1 && b.c0 === b.c1 ? a1(b.r0, b.c0) : `${a1(b.r0, b.c0)}:${a1(b.r1, b.c1)}`;
};

/** Whether XML text may name a sheet in a formula (Sheet! or 'Sheet'!, any case). */
function namesSheet(text, sheet) {
  const t = text.toLowerCase();
  const plain = sheet.toLowerCase();
  return t.includes(plain + "!") || t.includes(`'${escXml(plain.replace(/'/g, "''"))}'!`) || t.includes(`${escXml(plain)}!`);
}

// ---- the package: the zip's parts, read and changed ----

class Package {
  constructor(buf) {
    try {
      this.zip = openZip(buf);
    } catch (e) {
      throw new WriteError(`not an .xlsx file (${e.message})`);
    }
    this.names = new Map(this.zip.names.map((n) => [n.toLowerCase(), n]));
    this.changed = new Map();
    this.added = [];
    this.removed = new Set();
  }

  key = (name) => String(name).replace(/^\/+/, "").toLowerCase();
  has(name) {
    const k = this.key(name);
    return !this.removed.has(k) && (this.changed.has(k) || this.names.has(k));
  }
  text(name) {
    const k = this.key(name);
    if (this.removed.has(k)) throw new WriteError(`no ${name} in the file`);
    if (this.changed.has(k)) return this.changed.get(k).text;
    if (!this.names.has(k)) throw new WriteError(`no ${name} in the file`);
    return this.zip.text(this.names.get(k));
  }
  put(name, text) {
    const k = this.key(name);
    this.removed.delete(k);
    if (!this.names.has(k) && !this.changed.has(k)) this.added.push(name.replace(/^\/+/, ""));
    this.changed.set(k, { name: this.names.get(k) ?? name.replace(/^\/+/, ""), text });
  }
  remove(name) {
    const k = this.key(name);
    this.changed.delete(k);
    this.added = this.added.filter((n) => n.toLowerCase() !== k);
    if (this.names.has(k)) this.removed.add(k);
  }
  /** A name for a new part like `dir/base<N>.ext` that no part has. */
  freeName(dir, base, ext) {
    for (let n = 1; ; n++) {
      const name = `${dir}/${base}${n}${ext}`;
      if (!this.has(name)) return name;
    }
  }
  bytes() {
    const entries = [];
    for (const name of this.zip.names) {
      const k = name.toLowerCase();
      if (this.removed.has(k)) continue;
      if (this.changed.has(k)) entries.push({ name, data: this.changed.get(k).text });
      else entries.push({ name, raw: this.zip.raw(name) });
    }
    for (const name of this.added) entries.push({ name, data: this.changed.get(name.toLowerCase()).text });
    try {
      return writeZip(entries);
    } catch (e) {
      throw new WriteError(e instanceof ZipError ? e.message : String(e));
    }
  }

  // relationships

  relsPart(part) {
    const dir = part.includes("/") ? part.slice(0, part.lastIndexOf("/") + 1) : "";
    return `${dir}_rels/${part.slice(part.lastIndexOf("/") + 1)}.rels`;
  }
  /** A part's relationships: [{id, type, target (resolved), rawTarget, external}]. */
  rels(part) {
    const relPart = this.relsPart(part);
    if (!this.has(relPart)) return [];
    const dir = part.includes("/") ? part.slice(0, part.lastIndexOf("/")) : "";
    const out = [];
    for (const m of this.text(relPart).matchAll(/<(?:\w+:)?Relationship\b([^>]*?)\/?>/g)) {
      const a = attrsOf(m[1]);
      const external = a.TargetMode === "External";
      const raw = a.Target ?? "";
      const target = external ? raw : raw.startsWith("/") ? raw.slice(1) : path.posix.normalize((dir ? dir + "/" : "") + raw);
      out.push({ id: a.Id, type: a.Type ?? "", target, rawTarget: raw, external });
    }
    return out;
  }
  addRel(part, type, target) {
    const relPart = this.relsPart(part);
    let xml = this.has(relPart) ? this.text(relPart) : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
    let n = 1;
    for (const m of xml.matchAll(/\bId="rId(\d+)"/g)) n = Math.max(n, Number(m[1]) + 1);
    const id = `rId${n}`;
    xml = xml.replace(/<\/((?:\w+:)?)Relationships>\s*$/, (all, p) => `<${p}Relationship Id="${id}" Type="${type}" Target="${escXml(target)}"/></${p}Relationships>`);
    if (!xml.includes(`Id="${id}"`)) xml = xml.replace(/<((?:\w+:)?)Relationships\b([^>]*?)\/>/, (all, p, at) => `<${p}Relationships${at}><${p}Relationship Id="${id}" Type="${type}" Target="${escXml(target)}"/></${p}Relationships>`);
    this.put(relPart, xml);
    return id;
  }
  removeRel(part, id) {
    const relPart = this.relsPart(part);
    if (!this.has(relPart)) return;
    this.put(relPart, this.text(relPart).replace(new RegExp(`<(?:\\w+:)?Relationship\\b[^>]*\\bId="${id}"[^>]*?/>`), ""));
  }

  // content types

  addOverride(part, type) {
    const name = "[Content_Types].xml";
    let xml = this.text(name);
    const partName = "/" + part.replace(/^\/+/, "");
    if (new RegExp(`PartName="${partName.replace(/[.[\]]/g, "\\$&")}"`, "i").test(xml)) return;
    xml = xml.replace(/<\/((?:\w+:)?)Types>\s*$/, (all, p) => `<${p}Override PartName="${escXml(partName)}" ContentType="${type}"/></${p}Types>`);
    this.put(name, xml);
  }
  removeOverride(part) {
    const name = "[Content_Types].xml";
    const partName = "/" + part.replace(/^\/+/, "");
    const re = new RegExp(`<(?:\\w+:)?Override\\b[^>]*PartName="${partName.replace(/[.[\]]/g, "\\$&")}"[^>]*?/>`, "i");
    const xml = this.text(name);
    if (re.test(xml)) this.put(name, xml.replace(re, ""));
  }
}

// ---- the workbook: its sheets and names ----

class Workbook {
  constructor(pkg) {
    this.pkg = pkg;
    const office = pkg.rels("").find((r) => /\/officeDocument$/.test(r.type));
    this.part = office?.target ?? "xl/workbook.xml";
    if (!pkg.has(this.part)) throw new WriteError("not an .xlsx file (no workbook in it)");
    this.dir = this.part.includes("/") ? this.part.slice(0, this.part.lastIndexOf("/")) : "";
    this.docs = new Map();
    this.date1904 = /<(?:\w+:)?workbookPr\b[^>]*\bdate1904="(1|true)"/i.test(this.xml);
  }

  get xml() {
    return this.pkg.text(this.part);
  }
  set xml(text) {
    this.pkg.put(this.part, text);
  }

  /** The sheets in their order: [{name, sheetId, rid, raw, target, kind ("worksheet" or another), state}]. */
  sheets() {
    const rels = this.pkg.rels(this.part);
    const block = /<(?:\w+:)?sheets\b[^>]*>([\s\S]*?)<\/(?:\w+:)?sheets>/.exec(this.xml)?.[1] ?? "";
    return [...block.matchAll(/<(?:\w+:)?sheet\b([^>]*?)\/?>/g)].map((m) => {
      const a = attrsOf(m[1]);
      const rid = a["r:id"] ?? a.id;
      const rel = rels.find((r) => r.id === rid);
      return { name: a.name ?? "", sheetId: Number(a.sheetId), rid, raw: m[0], target: rel?.target ?? null, kind: rel ? rel.type.slice(rel.type.lastIndexOf("/") + 1) : null, state: a.state ?? "visible" };
    });
  }
  sheet(name) {
    const s = this.sheets().find((x) => sameName(x.name, name));
    if (!s) throw new WriteError(`no sheet named ${JSON.stringify(name)} (the sheets: ${this.sheets().map((x) => x.name).join(", ")})`);
    if (s.kind !== "worksheet" || !s.target || !this.pkg.has(s.target)) throw new WriteError(`${s.name} is not a sheet of cells (a chart sheet?)`);
    return s;
  }
  /** A sheet's cells and XML to change; read once. */
  doc(name) {
    const s = this.sheet(name);
    if (!this.docs.has(s.target)) this.docs.set(s.target, new SheetDoc(this.pkg.text(s.target), s.target));
    return this.docs.get(s.target);
  }
  /** Writes back the sheets that changed. */
  flush() {
    for (const [target, doc] of this.docs) if (doc.dirty) this.pkg.put(target, doc.serialize());
  }
}

// ---- a sheet's XML: its rows and cells, the rest kept as text ----

class SheetDoc {
  constructor(xml, part) {
    this.part = part;
    const open = /<((?:\w+:)?)sheetData\b([^>]*?)(\/?)>/.exec(xml);
    if (!open) throw new WriteError(`${part} has no sheetData`);
    this.p = open[1];
    this.before = xml.slice(0, open.index);
    this.openTag = `<${this.p}sheetData${open[2]}>`;
    let end;
    if (open[3] === "/") end = open.index + open[0].length;
    else {
      const close = xml.indexOf(`</${this.p}sheetData>`, open.index);
      if (close === -1) throw new WriteError(`${part}: sheetData is not closed`);
      this.data = xml.slice(open.index + open[0].length, close);
      end = close + `</${this.p}sheetData>`.length;
    }
    this.after = xml.slice(end);
    this.rows = new Map();
    this.dirty = false;
    this.parseRows(this.data ?? "");
    delete this.data;
  }

  parseRows(data) {
    const rowRe = /<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g;
    const cellRe = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
    let next = 0;
    let m;
    while ((m = rowRe.exec(data))) {
      const rAttr = getAttr(m[1], "r");
      const r = rAttr ? Number(rAttr) - 1 : next;
      next = r + 1;
      const row = { attrs: setAttr(setAttr(m[1], "r", null), "spans", null), cells: new Map() };
      let colNext = 0;
      let c;
      cellRe.lastIndex = 0;
      while ((c = cellRe.exec(m[2] ?? ""))) {
        const at = getAttr(c[1], "r");
        const col = at && /^[A-Za-z]{1,3}\d+$/.test(at) ? colIndex(at.replace(/\d+$/, "")) : colNext;
        colNext = col + 1;
        row.cells.set(col, { attrs: setAttr(c[1], "r", null), inner: c[2] ?? null });
      }
      this.rows.set(r, row);
    }
  }

  cell(r, c) {
    return this.rows.get(r)?.cells.get(c) ?? null;
  }
  ensure(r, c) {
    let row = this.rows.get(r);
    if (!row) this.rows.set(r, (row = { attrs: "", cells: new Map() }));
    let cell = row.cells.get(c);
    if (!cell) row.cells.set(c, (cell = { attrs: "", inner: null }));
    this.dirty = true;
    return cell;
  }
  drop(r, c) {
    const row = this.rows.get(r);
    if (!row) return;
    row.cells.delete(c);
    if (row.cells.size === 0 && !row.attrs.trim()) this.rows.delete(r);
    this.dirty = true;
  }

  /** The formula of a cell: {attrs, text} (text unescaped), or null. */
  static formula(cell) {
    const m = cell?.inner && /<(?:\w+:)?f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?f>)/.exec(cell.inner);
    return m ? { attrs: m[1], text: m[2] !== undefined ? unescapeXml(m[2]) : "", raw: m[0] } : null;
  }

  /** Writes out the formulas many cells share (one written, the rest pointing at it) one per cell. */
  expandShared() {
    if (this.expanded) return;
    this.expanded = true;
    const masters = new Map();
    const sharers = [];
    for (const [r, row] of this.rows) {
      for (const [c, cell] of row.cells) {
        const f = SheetDoc.formula(cell);
        if (!f || getAttr(f.attrs, "t") !== "shared") continue;
        const si = getAttr(f.attrs, "si");
        if (f.text) masters.set(si, { text: f.text, r, c });
        sharers.push({ r, c, cell, f, si });
      }
    }
    for (const { r, c, cell, f, si } of sharers) {
      const base = masters.get(si);
      const text = f.text || (base ? shiftFormula(base.text, r - base.r, c - base.c) : "");
      cell.inner = cell.inner.replace(f.raw, text ? `<${this.p}f>${escXml(text)}</${this.p}f>` : "");
      this.dirty = true;
    }
  }

  /** Whether a formula of this sheet's cells may name that sheet. */
  mentions(sheet) {
    for (const row of this.rows.values()) for (const cell of row.cells.values()) if (cell.inner && cell.inner.includes("<") && /<(?:\w+:)?f\b/.test(cell.inner) && namesSheet(cell.inner, sheet)) return true;
    return false;
  }

  /** The ranges of array formulas: [{r0, c0, r1, c1}]. */
  arrays() {
    const out = [];
    for (const [r, row] of this.rows) {
      for (const [c, cell] of row.cells) {
        const f = SheetDoc.formula(cell);
        if (f && getAttr(f.attrs, "t") === "array") {
          const box = parseAddress(getAttr(f.attrs, "ref") ?? a1(r, c))?.ranges[0];
          if (box) out.push({ ...box, r, c });
        }
      }
    }
    return out;
  }

  merges() {
    return [...this.after.matchAll(/<(?:\w+:)?mergeCell\b([^>]*?)\/?>/g)].map((m) => parseAddress(getAttr(m[1], "ref") ?? "")?.ranges[0]).filter(Boolean);
  }

  /** The used range, as `dimension` writes it. */
  used() {
    let r0 = Infinity;
    let r1 = -1;
    let c0 = Infinity;
    let c1 = -1;
    for (const [r, row] of this.rows) {
      for (const c of row.cells.keys()) {
        if (r < r0) r0 = r;
        if (r > r1) r1 = r;
        if (c < c0) c0 = c;
        if (c > c1) c1 = c;
      }
    }
    if (r1 < 0) return "A1";
    return r0 === r1 && c0 === c1 ? a1(r0, c0) : `${a1(r0, c0)}:${a1(r1, c1)}`;
  }

  serialize() {
    const p = this.p;
    const before = this.before.replace(/<((?:\w+:)?)dimension\b([^>]*?)\/>/, (all, q, at) => `<${q}dimension${setAttr(at, "ref", this.used())}/>`);
    let out = before + this.openTag;
    for (const r of [...this.rows.keys()].sort((x, y) => x - y)) {
      const row = this.rows.get(r);
      const cells = [...row.cells.keys()].sort((x, y) => x - y);
      out += `<${p}row r="${r + 1}"${row.attrs}`;
      if (!cells.length) {
        out += "/>";
        continue;
      }
      out += ">";
      for (const c of cells) {
        const cell = row.cells.get(c);
        out += `<${p}c r="${a1(r, c)}"${cell.attrs}` + (cell.inner === null || cell.inner === "" ? "/>" : `>${cell.inner}</${p}c>`);
      }
      out += `</${p}row>`;
    }
    return out + `</${p}sheetData>` + this.after;
  }
}

// ---- shared strings ----

class Strings {
  constructor(pkg, wb) {
    this.pkg = pkg;
    this.wb = wb;
    const rel = pkg.rels(wb.part).find((r) => /\/sharedStrings$/.test(r.type));
    this.part = rel?.target ?? null;
    this.index = null;
    this.extra = [];
  }
  load() {
    if (this.index) return;
    this.index = new Map();
    this.count = 0;
    if (!this.part || !this.pkg.has(this.part)) return;
    const xml = this.pkg.text(this.part);
    this.p = /<((?:\w+:)?)sst\b/.exec(xml)?.[1] ?? "";
    let n = 0;
    for (const m of xml.matchAll(/<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g)) {
      const plain = /^<(?:\w+:)?t\b[^>]*?(?:\/>|>([^<]*)<\/(?:\w+:)?t>)$/.exec((m[1] ?? "").trim());
      if (plain) {
        const text = unescapeXml(plain[1] ?? "").replace(/_x([0-9A-Fa-f]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
        if (!this.index.has(text)) this.index.set(text, n);
      }
      n++;
    }
    this.count = n;
  }
  /** The number of this text in the table, added when it is not there. */
  add(text) {
    this.load();
    const had = this.index.get(text);
    if (had !== undefined) return had;
    const n = this.count + this.extra.length;
    this.extra.push(text);
    this.index.set(text, n);
    return n;
  }
  flush() {
    if (!this.extra.length) return;
    const p = this.p ?? "";
    const items = this.extra.map((t) => `<${p}si>${tText(p, t)}</${p}si>`).join("");
    const total = this.count + this.extra.length;
    if (!this.part || !this.pkg.has(this.part)) {
      this.part = (this.wb.dir ? this.wb.dir + "/" : "") + "sharedStrings.xml";
      this.pkg.put(this.part, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<sst xmlns="${NS_MAIN}" count="${total}" uniqueCount="${total}">${items}</sst>`);
      this.pkg.addRel(this.wb.part, REL("sharedStrings"), "sharedStrings.xml");
      this.pkg.addOverride(this.part, CT.sst);
    } else {
      let xml = this.pkg.text(this.part);
      xml = xml.replace(/<((?:\w+:)?)sst\b([^>]*?)(\/?)>/, (all, q, at, slash) => {
        const plainCount = Number(getAttr(at, "count") ?? this.count);
        let attrs = setAttr(at, "uniqueCount", total);
        attrs = setAttr(attrs, "count", plainCount + this.extra.length);
        return `<${q}sst${attrs}>` + (slash ? `</${q}sst>` : "");
      });
      xml = xml.replace(/<\/((?:\w+:)?)sst>\s*$/, (all) => items + all);
      this.pkg.put(this.part, xml);
    }
    this.count = total;
    this.extra = [];
  }
}

// ---- styles: number formats, bold, alignment ----

const OWN_FORMATS = { General: 0, "0": 1, "0.00": 2, "#,##0": 3, "#,##0.00": 4, "0%": 9, "0.00%": 10, "0.00E+00": 11, "@": 49 };

class Styles {
  constructor(pkg, wb) {
    this.pkg = pkg;
    const rel = pkg.rels(wb.part).find((r) => /\/styles$/.test(r.type));
    this.part = rel?.target ?? null;
    this.loaded = false;
    this.made = new Map();
  }
  load() {
    if (this.loaded) return;
    this.loaded = true;
    if (!this.part || !this.pkg.has(this.part)) throw new WriteError("the file has no styles part: number formats and bold cannot be set");
    const xml = this.pkg.text(this.part);
    this.p = /<((?:\w+:)?)styleSheet\b/.exec(xml)?.[1] ?? "";
    const block = (name) => new RegExp(`<((?:\\w+:)?)${name}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${name}>)`).exec(xml);
    const items = (inner, name) => (inner ? [...inner.matchAll(new RegExp(`<(?:\\w+:)?${name}\\b[^>]*?(?:/>|>[\\s\\S]*?</(?:\\w+:)?${name}>)`, "g"))].map((m) => m[0]) : []);
    this.formats = new Map();
    for (const m of (block("numFmts")?.[3] ?? "").matchAll(/<(?:\w+:)?numFmt\b([^>]*?)\/?>/g)) {
      const a = attrsOf(m[1]);
      this.formats.set(Number(a.numFmtId), a.formatCode ?? "");
    }
    this.fonts = items(block("fonts")?.[3], "font");
    this.xfs = items(block("cellXfs")?.[3], "xf");
    this.had = { fonts: this.fonts.length, xfs: this.xfs.length };
    if (!this.xfs.length) throw new WriteError("the file's styles have no cell formats");
    this.newFormats = [];
  }
  /** The format code a style has. */
  codeOf(s) {
    this.load();
    const id = Number(getAttr(this.xfs[s] ?? this.xfs[0], "numFmtId") ?? 0);
    return this.formats.get(id) ?? BUILTIN[id] ?? "General";
  }
  isDate(s) {
    return isDateFormat(this.codeOf(s));
  }
  formatId(code) {
    if (Object.hasOwn(OWN_FORMATS, code)) return OWN_FORMATS[code];
    for (const [id, c] of this.formats) if (c === code) return id;
    let id = 164;
    for (const k of this.formats.keys()) if (k >= id) id = k + 1;
    this.formats.set(id, code);
    this.newFormats.push(id);
    return id;
  }
  /** The style that is `s` with these changes: {format, bold, align, wrap}. */
  derive(s, change) {
    this.load();
    const key = `${s}|${JSON.stringify(change)}`;
    if (this.made.has(key)) return this.made.get(key);
    let xf = this.xfs[s] ?? this.xfs[0];
    const tag = /^<((?:\w+:)?)xf\b([^>]*?)(\/?)>/.exec(xf);
    let attrs = tag[2];
    let body = tag[3] ? "" : xf.slice(tag[0].length, xf.lastIndexOf("<"));
    if (change.format !== undefined) {
      attrs = setAttr(attrs, "numFmtId", this.formatId(change.format));
      attrs = setAttr(attrs, "applyNumberFormat", "1");
    }
    if (change.bold !== undefined) {
      const fontId = Number(getAttr(attrs, "fontId") ?? 0);
      let font = this.fonts[fontId] ?? this.fonts[0] ?? `<${this.p}font/>`;
      const ft = /^<((?:\w+:)?)font\b([^>]*?)(\/?)>/.exec(font);
      let inner = ft[3] ? "" : font.slice(ft[0].length, font.lastIndexOf("<"));
      inner = inner.replace(/<(?:\w+:)?b\b[^>]*?\/>/g, "");
      if (change.bold) inner = `<${ft[1]}b/>` + inner;
      font = `<${ft[1]}font${ft[2]}>${inner}</${ft[1]}font>`;
      let id = this.fonts.indexOf(font);
      if (id === -1) id = this.fonts.push(font) - 1;
      attrs = setAttr(setAttr(attrs, "fontId", id), "applyFont", "1");
    }
    if (change.align !== undefined || change.wrap !== undefined) {
      const al = /<(?:\w+:)?alignment\b([^>]*?)\/?>/.exec(body);
      let a = al ? al[1] : "";
      if (change.align !== undefined) a = setAttr(a, "horizontal", change.align === "general" ? null : change.align);
      if (change.wrap !== undefined) a = setAttr(a, "wrapText", change.wrap ? "1" : null);
      const el = a.trim() ? `<${tag[1]}alignment${a}/>` : "";
      body = al ? body.replace(al[0], el) : el + body;
      attrs = setAttr(attrs, "applyAlignment", "1");
    }
    xf = body ? `<${tag[1]}xf${attrs}>${body}</${tag[1]}xf>` : `<${tag[1]}xf${attrs}/>`;
    let n = this.xfs.indexOf(xf);
    if (n === -1) n = this.xfs.push(xf) - 1;
    this.made.set(key, n);
    return n;
  }
  flush() {
    if (!this.loaded) return;
    let xml = this.pkg.text(this.part);
    const p = this.p;
    const put = (name, list, after) => {
      const re = new RegExp(`<((?:\\w+:)?)${name}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${name}>)`);
      const m = re.exec(xml);
      if (m) xml = xml.replace(re, `<${m[1]}${name}${setAttr(m[2], "count", list.length)}>${list.join("")}</${m[1]}${name}>`);
      else xml = xml.replace(after, (all) => all + `<${p}${name} count="${list.length}">${list.join("")}</${p}${name}>`);
    };
    if (this.newFormats.length) {
      const list = [...this.formats].map(([id, code]) => `<${p}numFmt numFmtId="${id}" formatCode="${escXml(code)}"/>`);
      put("numFmts", list, /<(?:\w+:)?styleSheet\b[^>]*>/);
    }
    if (this.fonts.length !== this.had.fonts) put("fonts", this.fonts, /<\/(?:\w+:)?numFmts>|<(?:\w+:)?styleSheet\b[^>]*>/);
    if (this.xfs.length !== this.had.xfs) put("cellXfs", this.xfs, /<\/(?:\w+:)?cellStyleXfs>/);
    if (this.newFormats.length || this.fonts.length !== this.had.fonts || this.xfs.length !== this.had.xfs) this.pkg.put(this.part, xml);
  }
}

// ---- dates ----

/** A date written as text ("2026-11-07", "2026/11/07 13:30") as Excel's day number; null when it is not one. */
export function dateSerial(text, date1904 = false) {
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?)?$/.exec(String(text).trim()) ?? /^(\d{4})年(\d{1,2})月(\d{1,2})日$/.exec(String(text).trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  let serial = date1904 ? (t - Date.UTC(1904, 0, 1)) / 86400000 : (t - Date.UTC(1899, 11, 30)) / 86400000;
  if (!date1904 && serial < 61) serial -= 1; // before 1900-03-01: Excel counts a 29 February 1900 that was not
  if (serial < 0) return null;
  const time = m[4] !== undefined ? (Number(m[4]) * 3600 + Number(m[5]) * 60 + Number(m[6] ?? 0)) / 86400 : 0;
  return serial + time;
}

// ---- the changes ----

/** A value as it is to be written: {kind: "n"|"s"|"b"|"f"|"date"|"clear", v}. */
function valueOf(v, where) {
  if (v === null) return { kind: "clear" };
  if (typeof v === "number") return { kind: "n", v };
  if (typeof v === "boolean") return { kind: "b", v };
  if (typeof v === "string") return v.startsWith("=") && v.length > 1 ? { kind: "f", v: v.slice(1) } : { kind: "s", v };
  if (v && typeof v === "object" && !Array.isArray(v)) {
    if (typeof v.text === "string") return { kind: "s", v: v.text };
    if (typeof v.formula === "string") return { kind: "f", v: v.formula.replace(/^=/, "") };
    if (typeof v.date === "string") return { kind: "date", v: v.date };
  }
  throw new WriteError(`${where}: a value is a number, text, true/false, null, "=FORMULA", {"text"}, {"date"} or {"formula"}: ${JSON.stringify(v)}`);
}

const STYLE_KEYS = ["format", "bold", "align", "wrap"];
const ALIGNS = ["left", "center", "right", "general"];

/** The changes as a list, each checked for its shape. `input`: one change or a list. */
export function opsOf(input) {
  const list = Array.isArray(input) ? input : [input];
  if (!list.length) throw new WriteError("no changes");
  return list.map((op, i) => {
    const where = `change ${i + 1}`;
    if (!op || typeof op !== "object" || Array.isArray(op)) throw new WriteError(`${where}: not an object`);
    const style = {};
    for (const k of STYLE_KEYS) if (op[k] !== undefined) style[k] = op[k];
    if (style.format !== undefined && typeof style.format !== "string") throw new WriteError(`${where}: format is a number format such as "#,##0" or "yyyy-mm-dd"`);
    if (style.bold !== undefined && typeof style.bold !== "boolean") throw new WriteError(`${where}: bold is true or false`);
    if (style.wrap !== undefined && typeof style.wrap !== "boolean") throw new WriteError(`${where}: wrap is true or false`);
    if (style.align !== undefined && !ALIGNS.includes(style.align)) throw new WriteError(`${where}: align is ${ALIGNS.join(", ")}`);
    const kinds = ["set", "clear", "insert", "delete", "addSheet", "renameSheet", "deleteSheet", "width", "freeze"].filter((k) => op[k] !== undefined);
    if (kinds.length !== 1) throw new WriteError(`${where}: one of set, clear, insert, delete, addSheet, renameSheet, deleteSheet, width, freeze`);
    const kind = kinds[0];
    const need = (ok, what) => {
      if (!ok) throw new WriteError(`${where}: ${what}`);
    };
    if (kind === "set") {
      need(typeof op.set === "string", `set names cells: "Sheet!B8" or "Sheet!B8:D8"`);
      const has = ["value", "values", "text", "date"].filter((k) => op[k] !== undefined);
      need(has.length <= 1, "one of value, values, text, date");
      need(has.length === 1 || Object.keys(style).length > 0, "set what: value, values, text, date, or format / bold / align / wrap");
      let value = null;
      let values = null;
      if (has[0] === "value") value = valueOf(op.value, where);
      else if (has[0] === "text") (need(typeof op.text === "string", "text is a string"), (value = { kind: "s", v: op.text }));
      else if (has[0] === "date") (need(typeof op.date === "string", `date is text such as "2026-11-07"`), (value = { kind: "date", v: op.date }));
      else if (has[0] === "values") {
        need(Array.isArray(op.values) && op.values.length > 0 && op.values.every((r) => Array.isArray(r)), "values is a list of rows, each a list");
        values = op.values.map((r) => r.map((v) => valueOf(v, where)));
      }
      return { kind, where, at: op.set, value, values, style };
    }
    if (kind === "clear") return (need(typeof op.clear === "string", "clear names cells"), { kind, where, at: op.clear });
    if (kind === "insert" || kind === "delete") return (need(typeof op[kind] === "string", `${kind} names rows ("Sheet!10:11") or columns ("Sheet!C:D")`), { kind, where, at: op[kind] });
    if (kind === "addSheet") return (need(typeof op.addSheet === "string", "addSheet is the new sheet's name"), { kind, where, name: op.addSheet, after: op.after ?? null });
    if (kind === "renameSheet") return (need(typeof op.renameSheet === "string" && typeof op.to === "string", `renameSheet is the name, to the new one`), { kind, where, name: op.renameSheet, to: op.to });
    if (kind === "deleteSheet") return (need(typeof op.deleteSheet === "string", "deleteSheet is the name"), { kind, where, name: op.deleteSheet });
    if (kind === "width") return (need(typeof op.width === "string" && typeof op.chars === "number" && op.chars >= 0 && op.chars <= 255, `width names columns ("Sheet!C:E"), chars is how many characters wide (0-255)`), { kind, where, at: op.width, chars: op.chars });
    return (need(typeof op.freeze === "string", `freeze names the first cell that scrolls ("Sheet!B2"; "Sheet!A1": none)`), { kind, where, at: op.freeze });
  });
}

/** Where a change goes: {sheet, ranges}. A book of one sheet needs no sheet name. */
function placeOf(text, sheets, where) {
  const got = parseAddress(text);
  if (!got) throw new WriteError(`${where}: not cells: ${JSON.stringify(text)} (as "Sheet!B8", "Sheet!B8:D8", "Sheet!C:C", "Sheet!10:12")`);
  let sheet = got.sheet;
  if (sheet === null) {
    if (sheets.length !== 1) throw new WriteError(`${where}: say which sheet: "${sheets[0]}!${text}" (the sheets: ${sheets.join(", ")})`);
    sheet = sheets[0];
  }
  return { sheet, ranges: got.ranges };
}

function sizeOf(box, where) {
  if (box.r1 === Infinity || box.c1 === Infinity) throw new WriteError(`${where}: a whole column or row cannot be written; name its cells ("C2:C200")`);
  const n = (box.r1 - box.r0 + 1) * (box.c1 - box.c0 + 1);
  if (n > MAX_CELLS) throw new WriteError(`${where}: too many cells at once (${n})`);
  return n;
}

/** The cells a block of values covers: [{r, c, val}]. */
function cellsOf(op, ranges) {
  const out = [];
  if (op.values) {
    if (ranges.length !== 1) throw new WriteError(`${op.where}: values go into one range`);
    const box = ranges[0];
    const rows = op.values.length;
    const cols = Math.max(...op.values.map((r) => r.length));
    if (box.kind === "cell") {
      if (box.r0 + rows > MAX_ROW || box.c0 + cols > MAX_COL) throw new WriteError(`${op.where}: the values go past the sheet's last row or column`);
    } else if (box.r1 - box.r0 + 1 !== rows || box.c1 - box.c0 + 1 !== cols || op.values.some((r) => r.length !== cols)) {
      throw new WriteError(`${op.where}: values are ${rows} rows of ${cols}, the range ${boxText(box)} is ${box.r1 - box.r0 + 1} of ${box.c1 - box.c0 + 1}`);
    }
    op.values.forEach((row, i) => row.forEach((val, j) => out.push({ r: box.r0 + i, c: box.c0 + j, val })));
    return out;
  }
  for (const box of ranges) {
    sizeOf(box, op.where);
    for (let r = box.r0; r <= box.r1; r++) {
      for (let c = box.c0; c <= box.c1; c++) {
        let val = op.value;
        if (val?.kind === "f" && (r !== box.r0 || c !== box.c0)) val = { kind: "f", v: shiftFormula(val.v, r - box.r0, c - box.c0) };
        out.push({ r, c, val });
      }
    }
  }
  return out;
}

// ---- .xlsx ----

/**
 * The changes written into an .xlsx's bytes: {bytes, touched: [{sheet, r, c}]
 * (the cells written, and formulas a change of rows or columns rewrote),
 * moved: [{sheet, axis}] (sheets whose rows or columns moved), names (sheets
 * renamed or gone: {from, to}), formulas (whether any formula was written)}.
 * Throws WriteError, and then nothing is written. `checkFormula(text)`:
 * throws when a formula cannot be read.
 */
export function applyXlsx(buf, ops, { checkFormula } = {}) {
  const pkg = new Package(buf);
  const wb = new Workbook(pkg);
  const strings = new Strings(pkg, wb);
  const styles = new Styles(pkg, wb);
  const touched = [];
  const moved = [];
  let formulas = false;
  const names = () => wb.sheets().map((s) => s.name);

  for (const op of ops) {
    if (op.kind === "set" || op.kind === "clear") {
      const { sheet, ranges } = placeOf(op.at, names(), op.where);
      const name = wb.sheet(sheet).name;
      const doc = wb.doc(name);
      doc.expandShared();
      const arrays = doc.arrays();
      const merges = doc.merges();
      const styled = Object.keys(op.style ?? {}).length > 0;
      let targets;
      if (op.kind === "clear") targets = existingIn(doc, ranges).map(({ r, c }) => ({ r, c, val: { kind: "clear" } }));
      else if (op.value || op.values) targets = cellsOf(op, ranges);
      else targets = styleTargets(doc, ranges, op.where);
      for (const { r, c, val } of targets) {
        const arr = arrays.find((x) => r >= x.r0 && r <= x.r1 && c >= x.c0 && c <= x.c1);
        if (arr && val) throw new WriteError(`${op.where}: ${a1(r, c)} is part of an array formula over ${boxText(arr)}: change it in Excel`);
        const merge = merges.find((x) => r >= x.r0 && r <= x.r1 && c >= x.c0 && c <= x.c1 && (r !== x.r0 || c !== x.c0));
        if (merge && val && val.kind !== "clear") throw new WriteError(`${op.where}: ${a1(r, c)} is inside the merged cells ${boxText(merge)}; write to ${a1(merge.r0, merge.c0)}`);
        let cell = doc.cell(r, c);
        const had = cell ? Number(getAttr(cell.attrs, "s") ?? 0) : rowStyle(doc, r, c);
        let s = had;
        if (val) {
          if (val.kind === "f") {
            if (checkFormula) {
              try {
                checkFormula(val.v);
              } catch (e) {
                throw new WriteError(`${op.where}: the formula =${val.v} cannot be read (${e.message})`);
              }
            }
            formulas = true;
          }
          if (SheetDoc.formula(cell)) formulas = true;
          let v = val;
          if (val.kind === "date") {
            const serial = dateSerial(val.v, wb.date1904);
            if (serial === null) throw new WriteError(`${op.where}: not a date: ${JSON.stringify(val.v)} (as "2026-11-07" or "2026-11-07 13:30")`);
            if (!styles.isDate(s) && op.style?.format === undefined) s = styles.derive(s, { format: serial % 1 ? "yyyy-mm-dd hh:mm" : "yyyy-mm-dd" });
            v = { kind: "n", v: serial };
          }
          if (v.kind === "clear" && !cell) continue;
          cell = writeCell(doc, r, c, v, strings);
          touched.push({ sheet: name, r, c });
        }
        if (styled) s = styles.derive(s, op.style);
        const want = s ? String(s) : null;
        if (!cell && want === null) continue;
        if (!cell) cell = doc.ensure(r, c);
        if ((getAttr(cell.attrs, "s") ?? null) !== want) {
          cell.attrs = setAttr(cell.attrs, "s", want);
          doc.dirty = true;
        }
      }
    } else if (op.kind === "insert" || op.kind === "delete") {
      const { sheet, ranges } = placeOf(op.at, names(), op.where);
      if (ranges.length !== 1) throw new WriteError(`${op.where}: one block of rows or columns at a time`);
      const box = ranges[0];
      const axis = box.kind === "row" ? "row" : box.kind === "col" ? "col" : null;
      if (!axis) throw new WriteError(`${op.where}: ${op.kind} takes whole rows ("${sheet}!10:11") or columns ("${sheet}!C:D")`);
      const at = axis === "row" ? box.r0 : box.c0;
      const n = axis === "row" ? box.r1 - box.r0 + 1 : box.c1 - box.c0 + 1;
      const name = wb.sheet(sheet).name;
      const change = { sheet: name, axis, at, count: op.kind === "insert" ? n : -n };
      touched.push(...moveCells(pkg, wb, change, op.where));
      moved.push({ sheet: name, axis });
      formulas = true;
    } else if (op.kind === "addSheet") {
      addSheet(pkg, wb, op.name, op.after, op.where);
    } else if (op.kind === "renameSheet") {
      renameSheet(pkg, wb, op.name, op.to, op.where);
    } else if (op.kind === "deleteSheet") {
      touched.push(...deleteSheet(pkg, wb, op.name, op.where));
      formulas = true;
    } else if (op.kind === "width") {
      const { sheet, ranges } = placeOf(op.at, names(), op.where);
      const box = ranges[0];
      if (ranges.length !== 1 || box.kind !== "col") throw new WriteError(`${op.where}: width takes columns ("${sheet}!C:E")`);
      setWidth(wb.doc(wb.sheet(sheet).name), box.c0, box.c1, op.chars);
    } else if (op.kind === "freeze") {
      const { sheet, ranges } = placeOf(op.at, names(), op.where);
      if (ranges.length !== 1 || ranges[0].kind !== "cell") throw new WriteError(`${op.where}: freeze takes one cell, the first that scrolls ("${sheet}!B2")`);
      setFreeze(wb.doc(wb.sheet(sheet).name), ranges[0].r0, ranges[0].c0);
    }
  }
  wb.flush();
  strings.flush();
  styles.flush();
  dropCalcChain(pkg, wb);
  return { bytes: pkg.bytes(), touched, moved, formulas };
}

/** The cells of these ranges that have something (a value, a formula or a look). */
function existingIn(doc, ranges) {
  const out = [];
  for (const [r, row] of doc.rows) for (const c of row.cells.keys()) if (ranges.some((b) => r >= b.r0 && r <= b.r1 && c >= b.c0 && c <= b.c1)) out.push({ r, c });
  return out;
}

/** The cells a change of look alone goes to: every cell of the range, or of a whole column or row the cells it has. */
function styleTargets(doc, ranges, where) {
  const out = [];
  for (const box of ranges) {
    if (box.r1 === Infinity || box.c1 === Infinity) {
      for (const [r, row] of doc.rows) for (const c of row.cells.keys()) if (r >= box.r0 && r <= box.r1 && c >= box.c0 && c <= box.c1) out.push({ r, c, val: null });
      continue;
    }
    sizeOf(box, where);
    for (let r = box.r0; r <= box.r1; r++) for (let c = box.c0; c <= box.c1; c++) out.push({ r, c, val: null });
  }
  return out;
}

/** The style a new cell takes from its row or column (0: none). */
function rowStyle(doc, r, c) {
  const row = doc.rows.get(r);
  if (row && /\scustomFormat="(1|true)"/.test(row.attrs)) return Number(getAttr(row.attrs, "s") ?? 0);
  const cols = /<(?:\w+:)?cols\b[^>]*>([\s\S]*?)<\/(?:\w+:)?cols>/.exec(doc.before)?.[1] ?? "";
  for (const m of cols.matchAll(/<(?:\w+:)?col\b([^>]*?)\/?>/g)) {
    const a = attrsOf(m[1]);
    if (c + 1 >= Number(a.min) && c + 1 <= Number(a.max)) return Number(a.style ?? 0);
  }
  return 0;
}

/** Writes a value into a cell, keeping its look; returns the cell (null when it went). */
function writeCell(doc, r, c, val, strings) {
  const p = doc.p;
  if (val.kind === "clear") {
    const cell = doc.cell(r, c);
    const s = getAttr(cell.attrs, "s");
    if (!s || s === "0") {
      doc.drop(r, c);
      return null;
    }
    cell.attrs = ` s="${s}"`;
    cell.inner = null;
    doc.dirty = true;
    return cell;
  }
  const cell = doc.ensure(r, c);
  let attrs = setAttr(setAttr(setAttr(cell.attrs, "t", null), "vm", null), "cm", null);
  if (val.kind === "n") cell.inner = `<${p}v>${numText(val.v)}</${p}v>`;
  else if (val.kind === "b") (attrs = setAttr(attrs, "t", "b")), (cell.inner = `<${p}v>${val.v ? 1 : 0}</${p}v>`);
  else if (val.kind === "s") (attrs = setAttr(attrs, "t", "s")), (cell.inner = `<${p}v>${strings.add(val.v)}</${p}v>`);
  else if (val.kind === "f") cell.inner = `<${p}f>${escXml(val.v)}</${p}f>`;
  cell.attrs = attrs;
  return cell;
}

/** The cached results of formulas, written: results: [{sheet, r, c, value}] where value is a number, text, boolean, {error}, or undefined (none: Excel works it out). */
export function writeResults(buf, results, { fullCalc = true } = {}) {
  const pkg = new Package(buf);
  const wb = new Workbook(pkg);
  for (const { sheet, r, c, value } of results) {
    const doc = wb.doc(sheet);
    const cell = doc.cell(r, c);
    const f = SheetDoc.formula(cell);
    if (!f) continue;
    const p = doc.p;
    let attrs = setAttr(cell.attrs, "t", null);
    let v = "";
    if (typeof value === "number") v = `<${p}v>${numText(value)}</${p}v>`;
    else if (typeof value === "string") (attrs = setAttr(attrs, "t", "str")), (v = `<${p}v>${escCellText(value)}</${p}v>`);
    else if (typeof value === "boolean") (attrs = setAttr(attrs, "t", "b")), (v = `<${p}v>${value ? 1 : 0}</${p}v>`);
    else if (value && typeof value === "object" && value.error) (attrs = setAttr(attrs, "t", "e")), (v = `<${p}v>${escXml(value.error)}</${p}v>`);
    cell.attrs = attrs;
    cell.inner = f.raw + v;
    doc.dirty = true;
  }
  wb.flush();
  if (fullCalc) {
    let xml = wb.xml;
    const calc = /<((?:\w+:)?)calcPr\b([^>]*?)(\/?)>/.exec(xml);
    if (calc) xml = xml.replace(calc[0], `<${calc[1]}calcPr${setAttr(calc[2], "fullCalcOnLoad", "1")}${calc[3]}>`);
    else {
      const p = /<((?:\w+:)?)workbook\b/.exec(xml)?.[1] ?? "";
      const anchor = /<\/(?:\w+:)?definedNames>|<\/(?:\w+:)?externalReferences>|<\/(?:\w+:)?functionGroups>|<\/(?:\w+:)?sheets>/.exec(xml);
      if (anchor) xml = xml.slice(0, anchor.index + anchor[0].length) + `<${p}calcPr fullCalcOnLoad="1"/>` + xml.slice(anchor.index + anchor[0].length);
    }
    wb.xml = xml;
  }
  return pkg.bytes();
}

/** Excel's list of the order it worked formulas out in: it makes it again, and a stale one makes it say the file is broken. */
function dropCalcChain(pkg, wb) {
  const rel = pkg.rels(wb.part).find((r) => /\/calcChain$/.test(r.type));
  if (!rel) return;
  pkg.removeRel(wb.part, rel.id);
  pkg.remove(rel.target);
  pkg.removeOverride(rel.target);
}

// ---- rows and columns put in or taken out ----

/** The parts of a sheet by what they are: [{type (the end of the relationship's type), target}]. */
const partsOf = (pkg, part) => pkg.rels(part).filter((r) => !r.external).map((r) => ({ type: r.type.slice(r.type.lastIndexOf("/") + 1), target: r.target, id: r.id }));

function moveCells(pkg, wb, change, where) {
  const { sheet, axis, at, count } = change;
  const s = wb.sheet(sheet);
  const doc = wb.doc(sheet);
  const parts = partsOf(pkg, s.target);
  const what = axis === "row" ? "rows" : "columns";
  const max = axis === "row" ? MAX_ROW : MAX_COL;

  // What cannot follow: say so before anything changes.
  if (parts.some((x) => x.type === "pivotTable")) throw new WriteError(`${where}: ${sheet} has a pivot table: put in or take out ${what} in Excel`);
  for (const t of parts.filter((x) => x.type === "table")) {
    const xml = pkg.text(t.target);
    const ref = parseAddress(/<(?:\w+:)?table\b[^>]*?\sref="([^"]+)"/.exec(xml)?.[1] ?? "")?.ranges[0];
    const tname = /<(?:\w+:)?table\b[^>]*?\sdisplayName="([^"]+)"/.exec(xml)?.[1] ?? "a table";
    if (!ref) continue;
    if (axis === "col" && ((count > 0 && at > ref.c0 && at <= ref.c1) || (count < 0 && at <= ref.c1 && at - count - 1 >= ref.c0))) throw new WriteError(`${where}: ${sheet} has the table ${tname} over ${boxText(ref)}: put in or take out its columns in Excel`);
    if (axis === "row" && count < 0) {
      const box = moveBox(ref, axis, at, count);
      if (at <= ref.r0 && at - count - 1 >= ref.r0) throw new WriteError(`${where}: that would take out the header of the table ${tname} (${boxText(ref)})`);
      if (box && box.r1 - box.r0 < 1) throw new WriteError(`${where}: that would leave the table ${tname} with no rows`);
    }
  }
  doc.expandShared();
  for (const arr of doc.arrays()) {
    const lo = axis === "row" ? arr.r0 : arr.c0;
    const hi = axis === "row" ? arr.r1 : arr.c1;
    const cut = count > 0 ? at > lo && at <= hi : at <= hi && at - count - 1 >= lo && !(at <= lo && at - count - 1 >= hi);
    if (cut) throw new WriteError(`${where}: that cuts through the array formula over ${boxText(arr)}: change it in Excel`);
  }
  if (count > 0) {
    // Nothing may be pushed off the sheet.
    for (const [r, row] of doc.rows) {
      for (const c of row.cells.keys()) if ((axis === "row" ? r : c) + count >= max) throw new WriteError(`${where}: that would push ${a1(r, c)} off the sheet`);
    }
  }

  // The cells.
  const rows = new Map();
  for (const [r, row] of doc.rows) {
    if (axis === "row") {
      const span = moveSpan(r, r, at, count, MAX_ROW - 1);
      if (span) rows.set(span[0], row);
    } else {
      const cells = new Map();
      for (const [c, cell] of row.cells) {
        const span = moveSpan(c, c, at, count, MAX_COL - 1);
        if (span) cells.set(span[0], cell);
      }
      row.cells = cells;
      rows.set(r, row);
    }
  }
  doc.rows = rows;
  doc.dirty = true;

  // Every formula that points at the sheet, and the sheet's own references.
  const touched = [];
  for (const other of wb.sheets()) {
    if (other.kind !== "worksheet" || !other.target || !pkg.has(other.target)) continue;
    const same = sameName(other.name, sheet);
    if (!same && !wb.docs.has(other.target) && !namesSheet(pkg.text(other.target), sheet)) continue;
    const d = wb.doc(other.name);
    if (!same && !namesSheet(d.before + d.after, sheet) && !d.mentions(sheet)) continue;
    d.expandShared();
    for (const [r, row] of d.rows) {
      for (const [c, cell] of row.cells) {
        const f = SheetDoc.formula(cell);
        if (!f || !f.text) continue;
        const seen = {};
        const next = moveFormula(f.text, other.name, change, seen);
        let fAttrs = f.attrs;
        if (same && getAttr(fAttrs, "ref")) {
          const ref = moveSqref(getAttr(fAttrs, "ref"), axis, at, count);
          fAttrs = setAttr(fAttrs, "ref", ref || null);
        }
        if (next === f.text && fAttrs === f.attrs) continue;
        cell.inner = cell.inner.replace(f.raw, `<${d.p}f${fAttrs}>${escXml(next)}</${d.p}f>`);
        d.dirty = true;
        // One that reads other cells now is worked out again; one that moved with what it reads keeps its result.
        if (seen.reshaped) touched.push({ sheet: other.name, r, c });
      }
    }
    let before = moveFormulasIn(d.before, other.name, change);
    let after = moveFormulasIn(d.after, other.name, change);
    if (same) {
      before = moveSheetRefs(before, change);
      after = moveSheetRefs(after, change);
    }
    if (before !== d.before || after !== d.after) (d.before = before), (d.after = after), (d.dirty = true);
  }

  // Names, charts, pictures, notes, tables, the source of pivot tables.
  wb.xml = wb.xml.replace(/<((?:\w+:)?)definedName\b([^>]*)>([\s\S]*?)<\/\1definedName>/g, (all, p, at2, body) => {
    const own = localSheet(wb, at2);
    return `<${p}definedName${at2}>${escXml(moveFormula(unescapeXml(body), own, change))}</${p}definedName>`;
  });
  forEachChart(pkg, (name, xml) => pkg.put(name, xml.replace(/<((?:\w+:)?f)>([\s\S]*?)<\/\1>/g, (all, tag, body) => `<${tag}>${escXml(moveFormula(unescapeXml(body), null, change))}</${tag}>`)));
  for (const x of parts) {
    if (x.type === "drawing" && pkg.has(x.target)) pkg.put(x.target, moveAnchors(pkg.text(x.target), axis, at, count));
    else if (x.type === "comments" && pkg.has(x.target)) pkg.put(x.target, dropOrMove(pkg.text(x.target), "comment", "ref", axis, at, count));
    else if (x.type === "threadedComment" && pkg.has(x.target)) pkg.put(x.target, dropOrMove(pkg.text(x.target), "threadedComment", "ref", axis, at, count));
    else if (x.type === "vmlDrawing" && pkg.has(x.target)) pkg.put(x.target, moveNotesVml(pkg.text(x.target), axis, at, count));
    else if (x.type === "table" && pkg.has(x.target)) {
      pkg.put(x.target, pkg.text(x.target).replace(/(<(?:\w+:)?(?:table|autoFilter|sortState|sortCondition)\b[^>]*?\sref=")([^"]+)(")/g, (all, a, ref, b) => a + (moveSqref(ref, axis, at, count) || ref) + b));
    }
  }
  for (const name of pkg.zip.names) {
    if (!/^xl\/pivotCache\/pivotCacheDefinition[^/]*\.xml$/i.test(name) || !pkg.has(name)) continue;
    const xml = pkg.text(name);
    const next = xml.replace(/<((?:\w+:)?)worksheetSource\b([^>]*?)\/>/g, (all, p, attrs) => (sameName(getAttr(attrs, "sheet") ?? null, sheet) && getAttr(attrs, "ref") ? `<${p}worksheetSource${setAttr(attrs, "ref", moveSqref(getAttr(attrs, "ref"), axis, at, count) || getAttr(attrs, "ref"))}/>` : all));
    if (next !== xml) pkg.put(name, next);
  }
  return touched;
}

/** The sheet a defined name belongs to (its localSheetId), or null for the whole book. */
function localSheet(wb, attrs) {
  const id = getAttr(attrs, "localSheetId");
  return id === undefined ? null : (wb.sheets()[Number(id)]?.name ?? null);
}

function forEachChart(pkg, fn) {
  const names = [...pkg.zip.names, ...pkg.added];
  for (const name of names) if (/^xl\/charts\/chart[^/]*\.xml$/i.test(name) && pkg.has(name)) fn(name, pkg.text(name));
}

/** The formulas outside the cells (conditional formats, data validation, sparklines, links to places) of sheet `own`, moved. */
function moveFormulasIn(xml, own, change) {
  const fx = (body) => escXml(moveFormula(unescapeXml(body), own, change));
  return xml
    .replace(/<((?:\w+:)?(?:formula|formula1|formula2|f))>([\s\S]*?)<\/\1>/g, (all, tag, body) => `<${tag}>${fx(body)}</${tag}>`)
    .replace(/(<(?:\w+:)?hyperlink\b[^>]*?\slocation=")([^"]*)(")/g, (all, a, loc, b) => a + fx(loc) + b);
}

/** A sheet's own references outside its cells, after its rows or columns moved: merged cells, conditional formats, data validation, links, filter, selection, frozen panes, column widths. */
function moveSheetRefs(xml, { axis, at, count }) {
  const sq = (t) => moveSqref(t, axis, at, count);
  let out = xml;
  // Elements that go when none of their cells is left.
  out = out.replace(/<((?:\w+:)?)mergeCell\b([^>]*?)\/>/g, (all, p, attrs) => {
    const ref = sq(getAttr(attrs, "ref") ?? "");
    const box = parseAddress(ref)?.ranges[0];
    return ref && box && (box.r0 !== box.r1 || box.c0 !== box.c1) ? `<${p}mergeCell${setAttr(attrs, "ref", ref)}/>` : "";
  });
  out = out.replace(/<((?:\w+:)?)mergeCells\b([^>]*?)>([\s\S]*?)<\/\1mergeCells>/g, (all, p, attrs, body) => {
    const n = (body.match(/<(?:\w+:)?mergeCell\b/g) ?? []).length;
    return n ? `<${p}mergeCells${setAttr(attrs, "count", n)}>${body}</${p}mergeCells>` : "";
  });
  for (const tag of ["hyperlink", "ignoredError", "protectedRange", "selection", "pane"]) {
    const attr = { hyperlink: "ref", ignoredError: "sqref", protectedRange: "sqref", selection: "sqref", pane: "topLeftCell" }[tag];
    out = out.replace(new RegExp(`<((?:\\w+:)?)${tag}\\b([^>]*?)/>`, "g"), (all, p, attrs) => {
      const was = getAttr(attrs, attr);
      if (was === undefined) return all;
      let ref = sq(was);
      let a = attrs;
      if (tag === "selection") {
        if (!ref) ref = "A1";
        const active = getAttr(a, "activeCell");
        if (active) a = setAttr(a, "activeCell", sq(active) || ref.split(/[\s:]/)[0]);
      } else if (tag === "pane" && !ref) ref = was;
      if (!ref) return "";
      return `<${p}${tag}${setAttr(a, attr, ref)}/>`;
    });
  }
  for (const tag of ["conditionalFormatting", "dataValidation", "autoFilter"]) {
    const attr = tag === "autoFilter" ? "ref" : "sqref";
    out = out.replace(new RegExp(`<((?:\\w+:)?)${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</\\1${tag}>)`, "g"), (all, p, attrs, body) => {
      const was = getAttr(attrs, attr);
      if (was === undefined) return all;
      const ref = sq(was);
      if (!ref) return "";
      const head = `<${p}${tag}${setAttr(attrs, attr, ref)}`;
      return body === undefined ? head + "/>" : `${head}>${tag === "autoFilter" ? body.replace(/(\sref=")([^"]+)(")/g, (x, a, r, b) => a + (sq(r) || r) + b) : body}</${p}${tag}>`;
    });
  }
  out = out.replace(/<((?:\w+:)?)dataValidations\b([^>]*?)>([\s\S]*?)<\/\1dataValidations>/g, (all, p, attrs, body) => {
    const n = (body.match(/<(?:\w+:)?dataValidation\b/g) ?? []).length;
    return n ? `<${p}dataValidations${setAttr(attrs, "count", n)}>${body}</${p}dataValidations>` : "";
  });
  // Excel 2010's own: conditional formats, data validation and sparklines kept under extLst.
  out = out.replace(/<((?:\w+:)?)(conditionalFormatting|dataValidation|sparkline)\b([^>]*?)>([\s\S]*?)<\/\1\2>/g, (all, p, tag, attrs, body) => {
    const m = /<((?:\w+:)?)sqref>([\s\S]*?)<\/\1sqref>/.exec(body);
    if (!m) return all;
    const ref = sq(m[2]);
    return ref ? `<${p}${tag}${attrs}>${body.replace(m[0], `<${m[1]}sqref>${ref}</${m[1]}sqref>`)}</${p}${tag}>` : "";
  });
  if (axis === "col") out = moveCols(out, at, count);
  return out;
}

/** Column widths and looks (`<col min max>`, 1-based) after columns moved. */
function moveCols(xml, at, count) {
  return xml.replace(/<((?:\w+:)?)cols\b([^>]*?)>([\s\S]*?)<\/\1cols>/, (all, p, attrs, body) => {
    const list = [];
    for (const m of body.matchAll(/<(?:\w+:)?col\b([^>]*?)\/?>/g)) {
      const span = moveSpan(Number(getAttr(m[1], "min")) - 1, Number(getAttr(m[1], "max")) - 1, at, count, MAX_COL - 1);
      if (span) list.push(`<${p}col${setAttr(setAttr(m[1], "min", span[0] + 1), "max", span[1] + 1)}/>`);
    }
    return list.length ? `<${p}cols${attrs}>${list.join("")}</${p}cols>` : "";
  });
}

/** Pictures and charts placed by cell (`from` and `to`), after rows or columns moved. */
function moveAnchors(xml, axis, at, count) {
  const tag = axis === "row" ? "row" : "col";
  return xml.replace(/<((?:\w+:)?)(from|to)>([\s\S]*?)<\/\1\2>/g, (all, p, which, body) =>
    `<${p}${which}>${body.replace(new RegExp(`<((?:\\w+:)?)${tag}>(\\d+)</\\1${tag}>`), (x, q, n) => `<${q}${tag}>${movePoint(Number(n), at, count)}</${q}${tag}>`)}</${p}${which}>`,
  );
}

/** Elements placed at one cell (notes, threaded comments): moved, or gone with their cell. */
function dropOrMove(xml, tag, attr, axis, at, count) {
  return xml.replace(new RegExp(`<((?:\\w+:)?)${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</\\1${tag}>)`, "g"), (all, p, attrs, body) => {
    const was = getAttr(attrs, attr);
    if (was === undefined) return all;
    const ref = moveSqref(was, axis, at, count);
    if (!ref) return "";
    const head = `<${p}${tag}${setAttr(attrs, attr, ref)}`;
    return body === undefined ? head + "/>" : `${head}>${body}</${p}${tag}>`;
  });
}

/** The boxes of old-style notes (VML), after rows or columns moved; a note whose cell went goes too. */
function moveNotesVml(xml, axis, at, count) {
  return xml.replace(/<v:shape\b[\s\S]*?<\/v:shape>/g, (shape) => {
    if (!/ObjectType="Note"/.test(shape)) return shape;
    const tag = axis === "row" ? "Row" : "Column";
    const m = new RegExp(`<x:${tag}>(\\d+)</x:${tag}>`).exec(shape);
    if (!m) return shape;
    const n = Number(m[1]);
    if (count < 0 && n >= at && n < at - count) return "";
    let out = shape.replace(m[0], `<x:${tag}>${movePoint(n, at, count)}</x:${tag}>`);
    out = out.replace(/<x:Anchor>([^<]*)<\/x:Anchor>/, (all, list) => {
      const v = list.split(",").map((x) => x.trim());
      const idx = axis === "row" ? [2, 6] : [0, 4];
      for (const i of idx) if (/^\d+$/.test(v[i] ?? "")) v[i] = String(movePoint(Number(v[i]), at, count));
      return `<x:Anchor>${v.join(", ")}</x:Anchor>`;
    });
    return out;
  });
}

// ---- sheets ----

function checkSheetName(wb, name, where, except = null) {
  if (typeof name !== "string" || !name.length || name.length > 31) throw new WriteError(`${where}: a sheet's name is 1 to 31 characters`);
  if (/[:\\/?*[\]]/.test(name) || /^'|'$/.test(name)) throw new WriteError(`${where}: a sheet's name cannot have : \\ / ? * [ ] or start or end with '`);
  if (/^history$/i.test(name)) throw new WriteError(`${where}: Excel keeps the name History for itself`);
  if (wb.sheets().some((s) => sameName(s.name, name) && !sameName(s.name, except))) throw new WriteError(`${where}: there is a sheet named ${name} already`);
}

function emptySheet() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_REL}"><dimension ref="A1"/><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><sheetData/><pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>`;
}

function addSheet(pkg, wb, name, after, where) {
  checkSheetName(wb, name, where);
  const sheets = wb.sheets();
  let index = sheets.length;
  if (after !== null) {
    const i = sheets.findIndex((s) => sameName(s.name, after));
    if (i === -1) throw new WriteError(`${where}: no sheet named ${after}`);
    index = i + 1;
  }
  const part = pkg.freeName((wb.dir ? wb.dir + "/" : "") + "worksheets", "sheet", ".xml");
  pkg.put(part, emptySheet());
  pkg.addOverride(part, CT.worksheet);
  const rid = pkg.addRel(wb.part, REL("worksheet"), path.posix.relative(wb.dir, part));
  const sheetId = Math.max(0, ...sheets.map((s) => s.sheetId || 0)) + 1;
  let xml = wb.xml;
  const p = /<((?:\w+:)?)sheets\b/.exec(xml)?.[1] ?? "";
  const ridName = /\s([\w]+:id)="/.exec(sheets[0]?.raw ?? "")?.[1] ?? "r:id";
  const el = `<${p}sheet name="${escXml(name)}" sheetId="${sheetId}" ${ridName}="${rid}"/>`;
  if (index < sheets.length) {
    xml = xml.replace(sheets[index].raw, el + sheets[index].raw);
    xml = xml.replace(/(<(?:\w+:)?definedName\b[^>]*?\slocalSheetId=")(\d+)(")/g, (all, a, n, b) => a + (Number(n) >= index ? Number(n) + 1 : n) + b);
    xml = xml.replace(/(<(?:\w+:)?workbookView\b[^>]*?\sactiveTab=")(\d+)(")/, (all, a, n, b) => a + (Number(n) >= index ? Number(n) + 1 : n) + b);
  } else xml = xml.replace(/<\/((?:\w+:)?)sheets>/, (all) => el + all);
  wb.xml = xml;
}

/** Every formula and reference to a sheet, given to fn (a reference → its new text, or undefined). */
function mapAllRefs(pkg, wb, sheetName, fn) {
  const touched = [];
  for (const s of wb.sheets()) {
    if (s.kind !== "worksheet" || !s.target || !pkg.has(s.target)) continue;
    if (!wb.docs.has(s.target) && !namesSheet(pkg.text(s.target), sheetName)) continue;
    const d = wb.doc(s.name);
    if (d.mentions(sheetName)) d.expandShared();
    for (const [r, row] of d.rows) {
      for (const [c, cell] of row.cells) {
        const f = SheetDoc.formula(cell);
        if (!f || !f.text) continue;
        const next = mapRefs(f.text, (ref) => fn(ref, s.name));
        if (next === f.text) continue;
        cell.inner = cell.inner.replace(f.raw, `<${d.p}f${f.attrs}>${escXml(next)}</${d.p}f>`);
        d.dirty = true;
        touched.push({ sheet: s.name, r, c });
      }
    }
    const fx = (body) => escXml(mapRefs(unescapeXml(body), (ref) => fn(ref, s.name)));
    const outer = (xml) => xml.replace(/<((?:\w+:)?(?:formula|formula1|formula2|f))>([\s\S]*?)<\/\1>/g, (all, tag, body) => `<${tag}>${fx(body)}</${tag}>`).replace(/(<(?:\w+:)?hyperlink\b[^>]*?\slocation=")([^"]*)(")/g, (all, a, loc, b) => a + fx(loc) + b);
    const before = outer(d.before);
    const after = outer(d.after);
    if (before !== d.before || after !== d.after) (d.before = before), (d.after = after), (d.dirty = true);
  }
  wb.xml = wb.xml.replace(/<((?:\w+:)?)definedName\b([^>]*)>([\s\S]*?)<\/\1definedName>/g, (all, p, attrs, body) => `<${p}definedName${attrs}>${escXml(mapRefs(unescapeXml(body), (ref) => fn(ref, localSheet(wb, attrs))))}</${p}definedName>`);
  forEachChart(pkg, (name, xml) => {
    const next = xml.replace(/<((?:\w+:)?f)>([\s\S]*?)<\/\1>/g, (all, tag, body) => `<${tag}>${escXml(mapRefs(unescapeXml(body), (ref) => fn(ref, null)))}</${tag}>`);
    if (next !== xml) pkg.put(name, next);
  });
  return touched;
}

function renameSheet(pkg, wb, from, to, where) {
  const s = wb.sheets().find((x) => sameName(x.name, from));
  if (!s) throw new WriteError(`${where}: no sheet named ${from}`);
  checkSheetName(wb, to, where, s.name);
  mapAllRefs(pkg, wb, s.name, (ref, own) => (ref.sheet !== null && sameName(ref.sheet, s.name) ? refText({ ...ref, sheet: to }) : undefined));
  wb.xml = wb.xml.replace(s.raw, s.raw.replace(/(\sname=")[^"]*(")/, (all, a, b) => a + escXml(to) + b));
  for (const name of pkg.zip.names) {
    if (!/^xl\/pivotCache\/pivotCacheDefinition[^/]*\.xml$/i.test(name) || !pkg.has(name)) continue;
    const xml = pkg.text(name);
    const next = xml.replace(/(<(?:\w+:)?worksheetSource\b[^>]*?\ssheet=")([^"]*)(")/g, (all, a, n, b) => (sameName(unescapeXml(n), s.name) ? a + escXml(to) + b : all));
    if (next !== xml) pkg.put(name, next);
  }
}

function deleteSheet(pkg, wb, name, where) {
  const sheets = wb.sheets();
  const index = sheets.findIndex((x) => sameName(x.name, name));
  if (index === -1) throw new WriteError(`${where}: no sheet named ${name}`);
  const s = sheets[index];
  if (!sheets.some((x, i) => i !== index && x.state === "visible")) throw new WriteError(`${where}: ${s.name} is the only sheet shown: a book keeps at least one`);
  const touched = mapAllRefs(pkg, wb, s.name, (ref, own) => (sameName(ref.sheet ?? own, s.name) ? "#REF!" : undefined)).filter((t) => !sameName(t.sheet, s.name));
  let xml = wb.xml.replace(s.raw, "");
  xml = xml.replace(/<((?:\w+:)?)definedName\b([^>]*)>([\s\S]*?)<\/\1definedName>/g, (all, p, attrs) => {
    const id = getAttr(attrs, "localSheetId");
    if (id === undefined) return all;
    if (Number(id) === index) return "";
    return Number(id) > index ? all.replace(/(\slocalSheetId=")(\d+)(")/, (x, a, n, b) => a + (Number(n) - 1) + b) : all;
  });
  xml = xml.replace(/<((?:\w+:)?)definedNames\b([^>]*)>\s*<\/\1definedNames>/, "");
  xml = xml.replace(/(<(?:\w+:)?workbookView\b[^>]*?\s(?:activeTab|firstSheet)=")(\d+)(")/g, (all, a, n, b) => a + (Number(n) >= index && Number(n) > 0 ? Number(n) - 1 : n) + b);
  wb.xml = xml;
  if (s.target) {
    wb.docs.delete(s.target);
    pkg.removeRel(wb.part, s.rid);
    pkg.remove(s.target);
    pkg.remove(pkg.relsPart(s.target));
    pkg.removeOverride(s.target);
  }
  return touched;
}

// ---- widths and frozen panes ----

function setWidth(doc, c0, c1, chars) {
  const p = doc.p;
  const re = /<((?:\w+:)?)cols\b([^>]*?)>([\s\S]*?)<\/\1cols>/;
  const m = re.exec(doc.before);
  const cols = new Map();
  if (m) {
    for (const x of m[3].matchAll(/<(?:\w+:)?col\b([^>]*?)\/?>/g)) {
      const lo = Number(getAttr(x[1], "min"));
      const hi = Math.min(Number(getAttr(x[1], "max")), MAX_COL);
      for (let c = lo; c <= hi; c++) cols.set(c, setAttr(setAttr(x[1], "min", null), "max", null));
    }
  }
  const width = Math.round((chars + 0.71) * 100) / 100;
  for (let c = c0 + 1; c <= Math.min(c1 + 1, MAX_COL); c++) cols.set(c, setAttr(setAttr(cols.get(c) ?? "", "width", width), "customWidth", "1"));
  const keys = [...cols.keys()].sort((a, b) => a - b);
  const list = [];
  for (let i = 0; i < keys.length; ) {
    let j = i;
    while (j + 1 < keys.length && keys[j + 1] === keys[j] + 1 && cols.get(keys[j + 1]) === cols.get(keys[i])) j++;
    list.push(`<${p}col min="${keys[i]}" max="${keys[j]}"${cols.get(keys[i])}/>`);
    i = j + 1;
  }
  const el = `<${p}cols>${list.join("")}</${p}cols>`;
  doc.before = m ? doc.before.replace(re, el) : doc.before + el;
  doc.dirty = true;
}

function setFreeze(doc, r, c) {
  const p = doc.p;
  let before = doc.before;
  if (!/<(?:\w+:)?sheetView\b/.test(before)) {
    const views = `<${p}sheetViews><${p}sheetView workbookViewId="0"/></${p}sheetViews>`;
    const anchor = /<(?:\w+:)?dimension\b[^>]*?\/>|<\/(?:\w+:)?sheetPr>|<(?:\w+:)?sheetPr\b[^>]*?\/>|<(?:\w+:)?worksheet\b[^>]*>/.exec(before);
    before = before.slice(0, anchor.index + anchor[0].length) + views + before.slice(anchor.index + anchor[0].length);
  }
  before = before.replace(/<((?:\w+:)?)sheetView\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1sheetView>)/, (all, q, attrs, body = "") => {
    let rest = body.replace(/<(?:\w+:)?pane\b[^>]*?\/>/g, "").replace(/<(?:\w+:)?selection\b[^>]*?\/>/g, "");
    let head = "";
    if (r > 0 || c > 0) {
      const active = r > 0 && c > 0 ? "bottomRight" : r > 0 ? "bottomLeft" : "topRight";
      head = `<${q}pane${c > 0 ? ` xSplit="${c}"` : ""}${r > 0 ? ` ySplit="${r}"` : ""} topLeftCell="${a1(r, c)}" activePane="${active}" state="frozen"/><${q}selection pane="${active}" activeCell="${a1(r, c)}" sqref="${a1(r, c)}"/>`;
    }
    const inner = head + rest;
    return inner ? `<${q}sheetView${attrs}>${inner}</${q}sheetView>` : `<${q}sheetView${attrs}/>`;
  });
  doc.before = before;
  doc.dirty = true;
}

// ---- a new .xlsx ----

/** The bytes of a new, empty .xlsx with these sheets. */
export function newXlsx(names = ["Sheet1"]) {
  const sheets = names.map((n, i) => ({ name: n, part: `xl/worksheets/sheet${i + 1}.xml`, rid: `rId${i + 1}` }));
  const files = [
    {
      name: "[Content_Types].xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT.workbook}"/>${sheets.map((s) => `<Override PartName="/${s.part}" ContentType="${CT.worksheet}"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="${CT.styles}"/></Types>`,
    },
    { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL("officeDocument")}" Target="xl/workbook.xml"/></Relationships>` },
    {
      name: "xl/workbook.xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_REL}"><bookViews><workbookView/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${escXml(s.name)}" sheetId="${i + 1}" r:id="${s.rid}"/>`).join("")}</sheets><calcPr fullCalcOnLoad="1"/></workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s) => `<Relationship Id="${s.rid}" Type="${REL("worksheet")}" Target="worksheets/${path.posix.basename(s.part)}"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${REL("styles")}" Target="styles.xml"/></Relationships>`,
    },
    ...sheets.map((s) => ({ name: s.part, data: emptySheet() })),
    {
      name: "xl/styles.xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="${NS_MAIN}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    },
  ];
  return writeZip(files);
}

// ---- .csv ----

const SJIS_LEAD = (b) => (b >= 0x81 && b <= 0x9f) || (b >= 0xe0 && b <= 0xfc);
let SJIS = null;
let GBK = null;

/** The bytes of each character for Shift_JIS or GBK, made once from the decoder Node has (as the WHATWG encoders choose them). */
function encoderTable(enc) {
  if (enc === "shift_jis" && SJIS) return SJIS;
  if (enc === "gbk" && GBK) return GBK;
  const map = new Map();
  const dec = new TextDecoder(enc === "gbk" ? "gbk" : "shift_jis", { fatal: true });
  const tryPut = (bytes) => {
    try {
      const ch = dec.decode(Uint8Array.from(bytes));
      if (ch.length === 1 && !map.has(ch)) map.set(ch, bytes);
    } catch {
      // not a character
    }
  };
  if (enc === "shift_jis") {
    for (let b = 0xa1; b <= 0xdf; b++) tryPut([b]);
    // The NEC-selected IBM extensions (lead ED, EE) only for what nothing else writes.
    for (const pass of [0, 1]) {
      for (let lead = 0x81; lead <= 0xfc; lead++) {
        if (!SJIS_LEAD(lead) || (pass === 0) === (lead === 0xed || lead === 0xee)) continue;
        for (let t = 0x40; t <= 0xfc; t++) if (t !== 0x7f) tryPut([lead, t]);
      }
    }
    SJIS = map;
  } else {
    for (let lead = 0x81; lead <= 0xfe; lead++) for (let t = 0x40; t <= 0xfe; t++) if (t !== 0x7f) tryPut([lead, t]);
    GBK = map;
  }
  return map;
}

/** Text as bytes in a csv's own encoding. */
export function encodeText(text, encoding) {
  if (encoding === "utf-8" || encoding === "utf-8-bom") return Buffer.from(text, "utf8");
  if (encoding === "utf-16le") return Buffer.from(text, "utf16le");
  if (encoding === "utf-16be") return Buffer.from(text, "utf16le").swap16();
  if (encoding !== "shift_jis" && encoding !== "gbk") throw new WriteError(`this cannot write text in ${encoding}`);
  const table = encoderTable(encoding);
  const out = [];
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code < 0x80) out.push(code);
    else {
      const bytes = table.get(ch);
      if (!bytes) throw new WriteError(`${JSON.stringify(ch)} cannot be written in ${encoding === "gbk" ? "GBK" : "Shift_JIS"}, the file's encoding`);
      out.push(...bytes);
    }
  }
  return Buffer.from(out);
}

/** Where each character of a decoded text starts in its bytes: a function from a character's offset to a byte's, for offsets asked in order. */
function byteWalker(buf, encoding) {
  let unit = 0;
  let pos = encoding === "utf-8-bom" ? 3 : encoding.startsWith("utf-16") ? 2 : 0;
  const step = () => {
    const b = buf[pos];
    if (encoding === "utf-16le" || encoding === "utf-16be") return [2, 1];
    if (encoding === "utf-8" || encoding === "utf-8-bom") return b < 0x80 ? [1, 1] : b < 0xe0 ? [2, 1] : b < 0xf0 ? [3, 1] : [4, 2];
    if (encoding === "shift_jis") return SJIS_LEAD(b) ? [2, 1] : [1, 1];
    // gb18030 as GBK reads it: one byte, two, or four (the second a digit).
    if (b < 0x80) return [1, 1];
    const b2 = buf[pos + 1];
    if (b2 >= 0x30 && b2 <= 0x39) return [4, new TextDecoder("gb18030").decode(buf.subarray(pos, pos + 4)).length];
    return [2, 1];
  };
  return (target) => {
    while (unit < target) {
      const [bytes, units] = step();
      pos += bytes;
      unit += units;
    }
    return pos;
  };
}

/**
 * The changes written into a csv's bytes: {bytes, touched}. Formulas,
 * looks and sheets are refused: a csv holds text.
 */
export function applyCsv(buf, name, ops) {
  const { text, encoding } = decodeText(buf);
  if (/not UTF-8/.test(encoding)) throw new WriteError("the file has bytes that are not text in any encoding this knows: it is not written, to keep them");
  const ext = path.extname(name);
  const delim = sniffDelimiter(text, ext);
  const { rows, spans } = parseCsv(text, delim);
  const eol = /\r\n/.test(text.slice(0, 65536)) ? "\r\n" : /\r(?!\n)/.test(text.slice(0, 65536)) ? "\r" : "\n";
  const sample = rows.slice(0, 50).flat().filter((f) => f !== "");
  const quotedAll = sample.length > 0 && spans.slice(0, 50).every(([a, b]) => text.slice(a, b).split(delim).every((f) => f === "" || f.startsWith('"')));
  // Each row: its fields, and the record it was (null: written again).
  let list = rows.map((fields, i) => ({ fields, from: i }));
  const sheetName = path.basename(name, ext) || name;
  const touched = [];
  let width = Math.max(0, ...rows.map((r) => r.length));
  const put = (r, c, s) => {
    while (list.length <= r) list.push({ fields: Array(width).fill(""), from: null });
    const row = list[r];
    const fields = row.fields.slice();
    while (fields.length <= c) fields.push("");
    fields[c] = s;
    list[r] = { fields, from: null };
    if (c + 1 > width) width = c + 1;
    touched.push({ sheet: sheetName, r, c });
  };
  for (const op of ops) {
    if (!["set", "clear", "insert", "delete"].includes(op.kind)) throw new WriteError(`${op.where}: a csv has one sheet of text: ${op.kind} is for .xlsx`);
    const { sheet, ranges } = placeOf(op.at, [sheetName], op.where);
    if (!sameName(sheet, sheetName)) throw new WriteError(`${op.where}: a csv has one sheet, ${sheetName}`);
    if (op.kind === "set" || op.kind === "clear") {
      if (op.kind === "set" && Object.keys(op.style).length) throw new WriteError(`${op.where}: a csv has no number formats or looks: write the text as it should show`);
      const list2 = op.kind === "clear" ? ranges.flatMap((b) => (sizeOf(b, op.where), cellsOf({ value: { kind: "clear" }, where: op.where }, [b]))) : cellsOf(op, ranges);
      for (const { r, c, val } of list2) {
        if (val.kind === "f") throw new WriteError(`${op.where}: a csv holds no formulas: write the value (or {"text": "=..."} for text that starts with =)`);
        const s = val.kind === "clear" ? "" : val.kind === "n" ? String(val.v) : val.kind === "b" ? (val.v ? "TRUE" : "FALSE") : String(val.v);
        if (val.kind === "clear" && (r >= list.length || (list[r].fields[c] ?? "") === "")) continue;
        put(r, c, s);
      }
    } else {
      if (ranges.length !== 1 || (ranges[0].kind !== "row" && ranges[0].kind !== "col")) throw new WriteError(`${op.where}: ${op.kind} takes whole rows ("10:11") or columns ("C:D")`);
      const box = ranges[0];
      if (box.kind === "row") {
        const n = box.r1 - box.r0 + 1;
        if (op.kind === "insert") {
          while (list.length < box.r0) list.push({ fields: [], from: null });
          list.splice(box.r0, 0, ...Array.from({ length: n }, () => ({ fields: Array(width).fill(""), from: null })));
        } else list.splice(box.r0, n);
      } else {
        const n = box.c1 - box.c0 + 1;
        list = list.map((row) => {
          const fields = row.fields.slice();
          if (op.kind === "insert") {
            if (fields.length >= box.c0) fields.splice(box.c0, 0, ...Array(n).fill(""));
          } else fields.splice(box.c0, n);
          return { fields, from: null };
        });
        width = op.kind === "insert" ? width + n : Math.max(0, width - n);
      }
      touched.push({ sheet: sheetName, r: box.r0, c: box.c0 });
    }
  }
  // The text: records not changed as they were, the rest written again.
  const quote = (f) => (quotedAll || f.includes(delim) || f.includes('"') || /[\r\n]/.test(f) ? `"${f.replace(/"/g, '""')}"` : f);
  const walk = byteWalker(buf, encoding);
  const lastEnds = text.length > 0 && /[\r\n]$/.test(text);
  const chunks = [];
  if (encoding === "utf-8-bom") chunks.push(Buffer.from([0xef, 0xbb, 0xbf]));
  if (encoding === "utf-16le") chunks.push(Buffer.from([0xff, 0xfe]));
  if (encoding === "utf-16be") chunks.push(Buffer.from([0xfe, 0xff]));
  // Byte offsets are asked in order: the records kept, read from the start.
  const kept = new Map();
  for (const { from } of list) if (from !== null) kept.set(from, null);
  [...kept.keys()].sort((x, y) => x - y).forEach((i) => kept.set(i, [walk(spans[i][0]), walk(spans[i][1])]));
  list.forEach((row, i) => {
    if (row.from !== null) chunks.push(buf.subarray(...kept.get(row.from)));
    else chunks.push(encodeText(row.fields.map(quote).join(delim), encoding));
    if (i < list.length - 1 || lastEnds) chunks.push(encodeText(eol, encoding));
  });
  return { bytes: Buffer.concat(chunks), touched, encoding, delimiter: delim };
}

/** The bytes of a csv of these rows (arrays of text), in this encoding. */
export function csvBytes(rows, { delimiter = ",", encoding = "utf-8", eol = "\r\n" } = {}) {
  const quote = (f) => (f.includes(delimiter) || f.includes('"') || /[\r\n]/.test(f) ? `"${f.replace(/"/g, '""')}"` : f);
  const text = rows.map((r) => r.map((f) => quote(String(f ?? ""))).join(delimiter)).join(eol) + (rows.length ? eol : "");
  const body = encodeText(text, encoding);
  return encoding === "utf-8-bom" ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), body]) : body;
}

export { DATE_TEXT };
