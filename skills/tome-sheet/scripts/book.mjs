// A spreadsheet file read into memory: a .csv / .tsv (its encoding and
// delimiter found), or an .xlsx (a zip of XML, read here without a
// library): its sheets, each cell's value, formula, number format and what
// it shows, the columns' widths and rows' heights, merged cells, frozen
// panes, and the pictures placed on a sheet. Nothing is ever written.
//
// A book: {kind, encoding?, delimiter?, sheets, has, styles, zip?}. A sheet:
// {name, hidden, rows, cols, colWidths, defaultColWidth, defaultRowHeight,
// rowHeights, hiddenRows, hiddenCols, freeze, merges, images, charts} and
// its cells: `data` (a csv: rows of strings) or `cells` (an xlsx: rows of
// {v, t, w, f?, s?}). cellAt() reads either as {v, t, w, f?, s?}; `t`:
// "n" a number, "d" a date or time, "s" text, "b" true/false, "e" an error.

import path from "node:path";
import { BUILTIN, formatValue, isDateFormat } from "./format.mjs";
import { openZip } from "./zip.mjs";

export class BookError extends Error {}

// ---- addresses ----

export function colName(c) {
  let s = "";
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
export function colIndex(s) {
  let n = 0;
  for (const ch of s.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
export const a1 = (r, c) => colName(c) + (r + 1);

/**
 * A range written the A1 way ("E5", "A1:H40", "B:B", "3:5", with `$` or
 * not) as {r0, c0, r1, c1, kind}: 0-based, inclusive; a whole column or
 * row reaches Infinity. null when it is not one.
 */
export function parseRange(text) {
  const s = String(text).replace(/\$/g, "").trim().toUpperCase();
  let m = /^([A-Z]{1,3})(\d{1,7})(?::([A-Z]{1,3})(\d{1,7}))?$/.exec(s);
  if (m) {
    const r0 = Number(m[2]) - 1;
    const c0 = colIndex(m[1]);
    const r1 = m[3] ? Number(m[4]) - 1 : r0;
    const c1 = m[3] ? colIndex(m[3]) : c0;
    if (r0 < 0 || r1 < 0) return null;
    const box = { r0: Math.min(r0, r1), c0: Math.min(c0, c1), r1: Math.max(r0, r1), c1: Math.max(c0, c1) };
    return { ...box, kind: box.r0 === box.r1 && box.c0 === box.c1 ? "cell" : "range" };
  }
  m = /^([A-Z]{1,3}):([A-Z]{1,3})$/.exec(s);
  if (m) return { r0: 0, r1: Infinity, c0: Math.min(colIndex(m[1]), colIndex(m[2])), c1: Math.max(colIndex(m[1]), colIndex(m[2])), kind: "col" };
  m = /^(\d{1,7}):(\d{1,7})$/.exec(s);
  if (m && Number(m[1]) > 0 && Number(m[2]) > 0) return { r0: Math.min(m[1], m[2]) - 1, r1: Math.max(m[1], m[2]) - 1, c0: 0, c1: Infinity, kind: "row" };
  return null;
}

/** A range as A1 text. */
export function rangeText({ r0, c0, r1, c1 }) {
  if (r1 === Infinity) return `${colName(c0)}:${colName(c1)}`;
  if (c1 === Infinity) return `${r0 + 1}:${r1 + 1}`;
  return r0 === r1 && c0 === c1 ? a1(r0, c0) : `${a1(r0, c0)}:${a1(r1, c1)}`;
}

/** Several ranges ("G8,G17" or "Orders!E5"): {sheet (null: not said), ranges}; null when one is not a range. */
export function parseAddress(text) {
  let s = String(text).trim();
  let sheet = null;
  const m = /^(?:'((?:[^']|'')+)'|([^!'\s][^!]*))!(.*)$/.exec(s);
  if (m) {
    sheet = m[1] !== undefined ? m[1].replace(/''/g, "'") : m[2];
    s = m[3];
  }
  const ranges = s.split(",").map((x) => parseRange(x));
  return ranges.length && ranges.every(Boolean) ? { sheet, ranges } : null;
}

/** A sheet's name as a formula writes it before `!`. */
export const sheetRef = (name) => (/^[A-Za-z_][\w.]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`);

// ---- csv ----

const isKana = (ch) => /[ぁ-ゖァ-ヺ]/.test(ch);

/** The text of a file of text, and the encoding it was in: UTF-8 (with a BOM or not), UTF-16, Shift_JIS or GBK. */
export function decodeText(buf) {
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return { text: new TextDecoder("utf-8").decode(buf.subarray(3)), encoding: "utf-8-bom" };
  if (buf[0] === 0xff && buf[1] === 0xfe) return { text: new TextDecoder("utf-16le").decode(buf.subarray(2)), encoding: "utf-16le" };
  if (buf[0] === 0xfe && buf[1] === 0xff) return { text: new TextDecoder("utf-16be").decode(buf.subarray(2)), encoding: "utf-16be" };
  const strict = (enc) => {
    try {
      return new TextDecoder(enc, { fatal: true, ignoreBOM: true }).decode(buf);
    } catch {
      return null;
    }
  };
  const utf8 = strict("utf-8");
  if (utf8 !== null) return { text: utf8, encoding: "utf-8" };
  const sjis = strict("shift_jis");
  const gbk = strict("gb18030");
  if (sjis !== null && gbk !== null) {
    // Japanese has kana; Chinese read as Shift_JIS turns into half-width katakana.
    let kana = 0;
    let half = 0;
    for (const ch of sjis) {
      if (isKana(ch)) kana++;
      else if (ch >= "｡" && ch <= "ﾟ") half++;
    }
    return kana > half ? { text: sjis, encoding: "shift_jis" } : { text: gbk, encoding: "gbk" };
  }
  if (sjis !== null) return { text: sjis, encoding: "shift_jis" };
  if (gbk !== null) return { text: gbk, encoding: "gbk" };
  return { text: new TextDecoder("utf-8").decode(buf), encoding: "utf-8 (with bytes that are not UTF-8)" };
}

/** The delimiter of a csv's text: the one that splits its first lines into the same number of fields most often. */
export function sniffDelimiter(text, ext = "") {
  if (/^\.(tsv|tab)$/i.test(ext)) return "\t";
  const sample = text.slice(0, 65536).replace(/"(?:[^"]|"")*"/g, "x");
  const lines = sample.split(/\r\n|\n|\r/).filter((l) => l.trim()).slice(0, 40);
  let best = ",";
  let bestScore = 0;
  for (const d of [",", "\t", ";", "|"]) {
    const counts = lines.map((l) => l.split(d).length - 1);
    const freq = new Map();
    for (const n of counts) if (n > 0) freq.set(n, (freq.get(n) ?? 0) + 1);
    let mode = 0;
    let hits = 0;
    for (const [n, k] of freq) if (k > hits || (k === hits && n > mode)) (mode = n), (hits = k);
    const score = lines.length ? hits / lines.length + Math.min(mode, 50) / 1000 : 0;
    if (score > bestScore + 1e-9) (best = d), (bestScore = score);
  }
  return best;
}

/** A csv's rows (arrays of fields), the line each starts on (1-based), and where each is in the text ([start, end], before its line break). Quotes as RFC 4180; a stray quote is kept. */
export function parseCsv(text, delim = ",") {
  const rows = [];
  const lines = [];
  const spans = [];
  const n = text.length;
  if (n === 0) return { rows, lines, spans };
  const D = delim.charCodeAt(0);
  let i = 0;
  let line = 1;
  let start = 1;
  let from = 0;
  let row = [];
  const breaks = (s) => {
    let k = 0;
    for (let j = 0; j < s.length; j++) {
      const c = s.charCodeAt(j);
      if (c === 10 || (c === 13 && s.charCodeAt(j + 1) !== 10)) k++;
    }
    return k;
  };
  for (;;) {
    let value;
    if (text.charCodeAt(i) === 34) {
      let s = "";
      let j = i + 1;
      for (;;) {
        const q = text.indexOf('"', j);
        if (q === -1) {
          s += text.slice(j);
          i = n;
          break;
        }
        s += text.slice(j, q);
        if (text.charCodeAt(q + 1) === 34) {
          s += '"';
          j = q + 2;
          continue;
        }
        i = q + 1;
        break;
      }
      line += breaks(s);
      let k = i;
      while (k < n) {
        const c = text.charCodeAt(k);
        if (c === D || c === 10 || c === 13) break;
        k++;
      }
      value = s + text.slice(i, k);
      i = k;
    } else {
      let k = i;
      while (k < n) {
        const c = text.charCodeAt(k);
        if (c === D || c === 10 || c === 13) break;
        k++;
      }
      value = text.slice(i, k);
      i = k;
    }
    row.push(value);
    if (i >= n) {
      rows.push(row);
      lines.push(start);
      spans.push([from, n]);
      break;
    }
    const c = text.charCodeAt(i);
    if (c === D) {
      i++;
      continue;
    }
    spans.push([from, i]);
    i += c === 13 && text.charCodeAt(i + 1) === 10 ? 2 : 1;
    rows.push(row);
    lines.push(start);
    line++;
    start = line;
    from = i;
    row = [];
    if (i >= n) break;
  }
  return { rows, lines, spans };
}

export const NUM = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
export const GROUPED = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/;
export const PERCENT = /^[+-]?\d+(\.\d+)?%$/;
export const DATE_TEXT = /^(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}(?:[ T]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?|\d{1,2}\/\d{1,2}\/\d{4}|\d{4}年\d{1,2}月\d{1,2}日)$/;
export const ERROR_TEXT = /^#(REF!|DIV\/0!|VALUE!|N\/A|NAME\?|NUM!|NULL!|SPILL!|CALC!|FIELD!|BLOCKED!|CONNECT!|UNKNOWN!|GETTING_DATA)$/;

/** What a field of a csv holds, as its text says. */
export function textType(s) {
  if (NUM.test(s) || GROUPED.test(s) || PERCENT.test(s)) return "n";
  if (DATE_TEXT.test(s)) return "d";
  if (ERROR_TEXT.test(s)) return "e";
  if (/^(true|false)$/i.test(s)) return "b";
  return "s";
}

/** Text that would be a number but for spaces, full-width digits, a leading ' or the like: the number, or null. */
export function numberInText(s) {
  if (typeof s !== "string") return null;
  const t = s
    .replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0))
    .replace(/[，]/g, ",")
    .replace(/[．]/g, ".")
    .replace(/^'/, "")
    .trim();
  if (!t || t === s) return null;
  if (NUM.test(t)) return Number(t);
  if (GROUPED.test(t)) return Number(t.replace(/,/g, ""));
  return null;
}

function csvWidths(rows) {
  const widths = [];
  const take = Math.min(rows.length, 2000);
  for (let r = 0; r < take; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      let w = 0;
      for (const ch of row[c]) w += ch.charCodeAt(0) > 0x2e7f ? 2 : 1;
      if (w > (widths[c] ?? 0)) widths[c] = w;
    }
  }
  return widths.map((w) => Math.max(56, Math.min(360, Math.round(w * 7.8 + 18))));
}

function readCsv(buf, name) {
  const { text, encoding } = decodeText(buf);
  const ext = path.extname(name);
  const delimiter = sniffDelimiter(text, ext);
  const { rows, lines } = parseCsv(text, delimiter);
  let cols = 0;
  for (const r of rows) if (r.length > cols) cols = r.length;
  const sheet = {
    name: path.basename(name, ext) || name,
    hidden: false,
    csv: true,
    data: rows,
    lines,
    rows: rows.length,
    cols,
    colWidths: csvWidths(rows),
    defaultColWidth: 72,
    defaultRowHeight: 24,
    rowHeights: {},
    hiddenRows: [],
    hiddenCols: [],
    freeze: { rows: 0, cols: 0 },
    merges: [],
    images: [],
    charts: [],
  };
  return { kind: "csv", encoding, delimiter, sheets: [sheet], styles: [], has: {} };
}

// ---- xml ----

const ENTITY = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export function unescapeXml(s) {
  if (!s.includes("&")) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (all, e) => {
    if (e[0] !== "#") return ENTITY[e];
    const n = e[1] === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    try {
      return String.fromCodePoint(n);
    } catch {
      return all;
    }
  });
}
/** Excel's escapes in text (_x000D_ and the like). */
const unescapeOoxml = (s) => (s.includes("_x") ? s.replace(/_x([0-9A-Fa-f]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16))) : s);

/** The attributes of a tag: each by its whole name and, when that is not taken, by its name without the prefix. */
export function attrsOf(s) {
  const out = {};
  if (!s) return out;
  const re = /([^\s=/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(s))) {
    const v = unescapeXml(m[2] ?? m[3]);
    out[m[1]] = v;
    const local = m[1].includes(":") ? m[1].slice(m[1].indexOf(":") + 1) : null;
    if (local && !(local in out)) out[local] = v;
  }
  return out;
}

const local = (name) => (name.includes(":") ? name.slice(name.indexOf(":") + 1) : name);

/** A small XML file as a tree: {name (without prefix), full, attrs, kids, text}. */
export function parseXml(text) {
  const root = { name: "#root", full: "#root", attrs: {}, kids: [], text: "" };
  const stack = [root];
  const re = /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([^\s/>]+)([^>]*?)(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(text))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.text += m[1];
    else if (m[6] !== undefined) top.text += unescapeXml(m[6]);
    else if (m[3] !== undefined) {
      if (m[2] === "/") {
        if (stack.length > 1) stack.pop();
      } else {
        const node = { name: local(m[3]), full: m[3], attrs: attrsOf(m[4]), kids: [], text: "" };
        top.kids.push(node);
        if (m[5] !== "/") stack.push(node);
      }
    }
  }
  return root;
}
export const kid = (node, name) => node?.kids.find((k) => k.name === name) ?? null;
export const kidsOf = (node, name) => node?.kids.filter((k) => k.name === name) ?? [];
export function findAll(node, name, out = []) {
  for (const k of node?.kids ?? []) {
    if (k.name === name) out.push(k);
    findAll(k, name, out);
  }
  return out;
}
export const find = (node, name) => findAll(node, name)[0] ?? null;

// ---- xlsx ----

/** A part's relationships: id → {target (the part it names, resolved), type, external}. */
function relsOf(zip, part) {
  const dir = part.includes("/") ? part.slice(0, part.lastIndexOf("/")) : "";
  const relPath = (dir ? dir + "/" : "") + "_rels/" + part.slice(part.lastIndexOf("/") + 1) + ".rels";
  const out = new Map();
  if (!zip.has(relPath)) return out;
  for (const r of findAll(parseXml(zip.text(relPath)), "Relationship")) {
    const external = r.attrs.TargetMode === "External";
    let target = r.attrs.Target ?? "";
    if (!external) target = target.startsWith("/") ? target.slice(1) : path.posix.normalize((dir ? dir + "/" : "") + target);
    out.set(r.attrs.Id, { target, type: r.attrs.Type ?? "", external });
  }
  return out;
}

function sharedStrings(xml) {
  const out = [];
  const re = /<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g;
  let m;
  while ((m = re.exec(xml))) out.push(richText(m[1] ?? ""));
  return out;
}

/** The text of a string item: its runs, without the phonetic reading Japanese files keep beside it. */
function richText(inner) {
  const body = inner.includes("rPh") ? inner.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, "") : inner;
  let s = "";
  const re = /<(?:\w+:)?t\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?t>)/g;
  let m;
  while ((m = re.exec(body))) s += m[1] ?? "";
  return unescapeOoxml(unescapeXml(s));
}

function readStyles(xml) {
  const tree = parseXml(xml);
  const formats = { ...BUILTIN };
  for (const f of findAll(kid(find(tree, "styleSheet"), "numFmts"), "numFmt")) formats[Number(f.attrs.numFmtId)] = f.attrs.formatCode ?? "General";
  const fonts = kidsOf(find(tree, "fonts"), "font").map((f) => {
    const b = kid(f, "b");
    return { bold: b !== null && !/^(0|false)$/i.test(b.attrs.val ?? "1") };
  });
  const xfs = kidsOf(find(tree, "cellXfs"), "xf").map((x) => {
    const al = kid(x, "alignment");
    const fmt = formats[Number(x.attrs.numFmtId ?? 0)] ?? "General";
    return {
      fmt,
      date: isDateFormat(fmt),
      bold: fonts[Number(x.attrs.fontId ?? 0)]?.bold === true,
      align: ["center", "right", "left", "centerContinuous"].includes(al?.attrs.horizontal) ? al.attrs.horizontal.replace("centerContinuous", "center") : null,
      wrap: /^(1|true)$/i.test(al?.attrs.wrapText ?? ""),
    };
  });
  return xfs;
}

/** Moves a formula's relative references by rows and columns (a shared formula, written once for many cells). */
export function shiftFormula(f, dr, dc) {
  if (!dr && !dc) return f;
  let out = "";
  const re = /("(?:[^"]|"")*")|('(?:[^']|'')*'!)|(?<![A-Za-z0-9_.$\]])(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?![A-Za-z0-9_(.!])|(?<![A-Za-z0-9_.$\]])(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})(?![A-Za-z0-9_(])/g;
  let last = 0;
  let m;
  while ((m = re.exec(f))) {
    out += f.slice(last, m.index);
    last = re.lastIndex;
    if (m[1] || m[2]) {
      out += m[0];
      continue;
    }
    if (m[4] !== undefined) {
      const c = m[3] ? colIndex(m[4]) : colIndex(m[4]) + dc;
      const r = m[5] ? Number(m[6]) : Number(m[6]) + dr;
      out += c < 0 || r < 1 ? "#REF!" : `${m[3]}${colName(c)}${m[5]}${r}`;
    } else {
      const c0 = m[7] ? colIndex(m[8]) : colIndex(m[8]) + dc;
      const c1 = m[9] ? colIndex(m[10]) : colIndex(m[10]) + dc;
      out += c0 < 0 || c1 < 0 ? "#REF!" : `${m[7]}${colName(c0)}:${m[9]}${colName(c1)}`;
    }
  }
  return out + f.slice(last);
}

const EMU = 9525;
const colPx = (w) => Math.max(0, Math.trunc(((256 * w + 18) / 256) * 7));
const IMAGE_TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", svg: "image/svg+xml", bmp: "image/bmp", webp: "image/webp" };

function anchorOf(a) {
  const at = (n) => (n ? { c: Number(kid(n, "col")?.text ?? 0), dx: Number(kid(n, "colOff")?.text ?? 0) / EMU, r: Number(kid(n, "row")?.text ?? 0), dy: Number(kid(n, "rowOff")?.text ?? 0) / EMU } : null);
  const ext = kid(a, "ext");
  const pos = kid(a, "pos");
  return {
    from: at(kid(a, "from")),
    to: at(kid(a, "to")),
    ext: ext ? { w: Number(ext.attrs.cx ?? 0) / EMU, h: Number(ext.attrs.cy ?? 0) / EMU } : null,
    abs: pos ? { x: Number(pos.attrs.x ?? 0) / EMU, y: Number(pos.attrs.y ?? 0) / EMU } : null,
  };
}

/** The pictures and charts placed on a sheet by its drawing; shapes only counted. */
function readDrawing(zip, part) {
  const rels = relsOf(zip, part);
  const tree = parseXml(zip.text(part));
  const images = [];
  const charts = [];
  let shapes = 0;
  const top = find(tree, "wsDr") ?? tree;
  for (const a of top.kids.filter((k) => /Anchor$/.test(k.name))) {
    const where = anchorOf(a);
    const visit = (node) => {
      for (const k of node.kids) {
        if (k.name === "AlternateContent") {
          const pick = kid(k, "Choice")?.kids.length ? kid(k, "Choice") : kid(k, "Fallback");
          if (pick) visit(pick);
        } else if (k.name === "pic") {
          const nv = find(k, "cNvPr");
          const blip = find(k, "blip");
          const svg = find(k, "svgBlip");
          const rel = rels.get(svg?.attrs.embed ?? blip?.attrs.embed ?? blip?.attrs.link ?? "");
          const target = rel && !rel.external ? rel.target : null;
          const ext = target ? path.posix.extname(target).slice(1).toLowerCase() : "";
          images.push({ name: nv?.attrs.name ?? `Picture ${images.length + 1}`, descr: nv?.attrs.descr ?? "", part: target, type: IMAGE_TYPES[ext] ?? null, format: ext, ...where });
        } else if (k.name === "graphicFrame") {
          if (find(k, "chart")) charts.push({ name: find(k, "cNvPr")?.attrs.name ?? "Chart", ...where });
          else shapes++;
        } else if (k.name === "grpSp") visit(k);
        else if (k.name === "sp" || k.name === "cxnSp") shapes++;
      }
    };
    visit(a);
  }
  return { images, charts, shapes };
}

function readSheet(xml, { sst, xfs, date1904 }) {
  const cells = [];
  let rows = 0;
  let cols = 0;
  const rowHeights = {};
  const hiddenRows = [];
  const hiddenCols = [];
  const colWidths = [];
  const shared = new Map();
  let inCellImages = 0;

  const fmtPr = attrsOf(/<(?:\w+:)?sheetFormatPr\b([^>]*)>/.exec(xml)?.[1] ?? "");
  const defaultRowHeight = Math.round((Number(fmtPr.defaultRowHeight) || 15) * (4 / 3));
  const defaultColWidth = fmtPr.defaultColWidth ? colPx(Number(fmtPr.defaultColWidth)) : fmtPr.baseColWidth ? colPx(Number(fmtPr.baseColWidth) + 0.71) : 64;
  const colsXml = /<(?:\w+:)?cols\b[^>]*>([\s\S]*?)<\/(?:\w+:)?cols>/.exec(xml)?.[1] ?? "";
  for (const m of colsXml.matchAll(/<(?:\w+:)?col\b([^>]*?)\/?>/g)) {
    const a = attrsOf(m[1]);
    const lo = Number(a.min) - 1;
    const hi = Math.min(Number(a.max) - 1, lo + 16384);
    for (let c = lo; c <= hi && c < 16384; c++) {
      if (a.width !== undefined) colWidths[c] = colPx(Number(a.width));
      if (/^(1|true)$/i.test(a.hidden ?? "")) hiddenCols.push(c);
    }
  }
  const pane = attrsOf(/<(?:\w+:)?pane\b([^>]*?)\/?>/.exec(xml)?.[1] ?? "");
  const freeze = /^frozen/.test(pane.state ?? "") ? { rows: Math.round(Number(pane.ySplit) || 0), cols: Math.round(Number(pane.xSplit) || 0) } : { rows: 0, cols: 0 };
  const merges = [];
  for (const m of xml.matchAll(/<(?:\w+:)?mergeCell\b([^>]*?)\/?>/g)) {
    const r = parseRange(attrsOf(m[1]).ref ?? "");
    if (r && r.kind === "range") merges.push([r.r0, r.c0, r.r1, r.c1]);
  }
  const drawing = attrsOf(/<(?:\w+:)?drawing\b([^>]*?)\/?>/.exec(xml)?.[1] ?? "").id ?? null;

  const dataStart = xml.search(/<(?:\w+:)?sheetData\b/);
  const dataEnd = xml.search(/<\/(?:\w+:)?sheetData>/);
  const data = dataStart === -1 ? "" : xml.slice(dataStart, dataEnd === -1 ? undefined : dataEnd);
  const rowRe = /<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g;
  const cellRe = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
  let rowNext = 0;
  let m;
  while ((m = rowRe.exec(data))) {
    const ra = attrsOf(m[1]);
    const r = ra.r ? Number(ra.r) - 1 : rowNext;
    rowNext = r + 1;
    if (ra.ht !== undefined && /^(1|true)$/i.test(ra.customHeight ?? "1")) rowHeights[r] = Math.round(Number(ra.ht) * (4 / 3));
    if (/^(1|true)$/i.test(ra.hidden ?? "")) hiddenRows.push(r);
    if (!m[2]) continue;
    let colNext = 0;
    let c;
    cellRe.lastIndex = 0;
    while ((c = cellRe.exec(m[2]))) {
      const ca = attrsOf(c[1]);
      const at = ca.r ? /^([A-Z]{1,3})(\d+)$/i.exec(ca.r) : null;
      const col = at ? colIndex(at[1]) : colNext;
      colNext = col + 1;
      const inner = c[2] ?? "";
      const s = ca.s !== undefined ? Number(ca.s) : 0;
      let f;
      const fm = /<(?:\w+:)?f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?f>)/.exec(inner);
      if (fm) {
        const fa = attrsOf(fm[1]);
        const text = fm[2] !== undefined ? unescapeXml(fm[2]) : "";
        if (fa.t === "shared" && fa.si !== undefined) {
          if (text) shared.set(fa.si, { f: text, r, c: col });
          else {
            const base = shared.get(fa.si);
            if (base) f = shiftFormula(base.f, r - base.r, col - base.c);
          }
        }
        if (f === undefined && text) f = text;
      }
      const vm = /<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(inner);
      const raw = vm ? unescapeXml(vm[1]) : undefined;
      let v = null;
      let t;
      const xf = xfs[s];
      if (ca.t === "s") (v = raw === undefined ? null : sst[Number(raw)] ?? ""), (t = "s");
      else if (ca.t === "inlineStr") {
        const is = /<(?:\w+:)?is>([\s\S]*?)<\/(?:\w+:)?is>/.exec(inner);
        v = is ? richText(is[1]) : "";
        t = "s";
      } else if (ca.t === "str") (v = raw === undefined ? null : unescapeOoxml(raw)), (t = "s");
      else if (ca.t === "b") (v = raw === undefined ? null : raw === "1" || raw === "true"), (t = "b");
      else if (ca.t === "e") (v = raw ?? null), (t = "e");
      else if (ca.t === "d") (v = raw ?? null), (t = "d");
      else {
        v = raw === undefined || raw === "" ? null : Number(raw);
        t = xf?.date ? "d" : "n";
      }
      if (ca.vm !== undefined) {
        // A picture in the cell (kept as #VALUE! beside it): not shown; the page says the file has them.
        inCellImages++;
        if (t === "e") (v = null), (t = "s");
      }
      if (v === null && f === undefined) continue;
      const cell = { v, t, w: "" };
      if (f !== undefined) cell.f = f;
      if (s) cell.s = s;
      if (v === null) cell.w = "";
      else if (t === "n" || (t === "d" && typeof v === "number")) cell.w = formatValue(v, xf?.fmt ?? "General", date1904);
      else if (t === "b") cell.w = v ? "TRUE" : "FALSE";
      else if (t === "s" && xf?.fmt && xf.fmt.includes("@") && xf.fmt !== "@") cell.w = formatValue(v, xf.fmt, date1904);
      else cell.w = String(v);
      (cells[r] ??= [])[col] = cell;
      if (r + 1 > rows) rows = r + 1;
      if (col + 1 > cols) cols = col + 1;
    }
  }
  for (const [, , r1, c1] of merges) {
    if (r1 + 1 > rows) rows = r1 + 1;
    if (c1 + 1 > cols) cols = c1 + 1;
  }
  return { cells, rows, cols, colWidths, defaultColWidth, defaultRowHeight, rowHeights, hiddenRows, hiddenCols, freeze, merges, drawing, inCellImages };
}

function readXlsx(buf) {
  let zip;
  try {
    zip = openZip(buf);
  } catch (e) {
    throw new BookError(`not an .xlsx file (${e.message})`);
  }
  const root = relsOf(zip, "");
  const office = [...root.values()].find((r) => /\/officeDocument$/.test(r.type));
  const wbPart = office?.target ?? "xl/workbook.xml";
  if (!zip.has(wbPart)) throw new BookError("not an .xlsx file (no workbook in it)");
  const wb = parseXml(zip.text(wbPart));
  const pr = find(wb, "workbookPr");
  const date1904 = /^(1|true)$/i.test(pr?.attrs.date1904 ?? "");
  const rels = relsOf(zip, wbPart);
  const relOf = (suffix) => [...rels.values()].find((r) => r.type.endsWith(suffix));
  const sstPart = relOf("/sharedStrings")?.target;
  const sst = sstPart && zip.has(sstPart) ? sharedStrings(zip.text(sstPart)) : [];
  const stylesPart = relOf("/styles")?.target;
  const xfs = stylesPart && zip.has(stylesPart) ? readStyles(zip.text(stylesPart)) : [];
  const sheets = [];
  let chartSheets = 0;
  let shapes = 0;
  let inCellImages = 0;
  for (const s of findAll(find(wb, "sheets"), "sheet")) {
    const rel = rels.get(s.attrs.id ?? s.attrs["r:id"]);
    if (!rel || !/\/worksheet$/.test(rel.type)) {
      chartSheets++;
      continue;
    }
    if (!zip.has(rel.target)) continue;
    const sheet = readSheet(zip.text(rel.target), { sst, xfs, date1904 });
    inCellImages += sheet.inCellImages;
    let images = [];
    let charts = [];
    if (sheet.drawing) {
      const d = relsOf(zip, rel.target).get(sheet.drawing);
      if (d && !d.external && zip.has(d.target)) {
        const got = readDrawing(zip, d.target);
        images = got.images;
        charts = got.charts;
        shapes += got.shapes;
      }
    }
    delete sheet.drawing;
    delete sheet.inCellImages;
    sheets.push({ name: s.attrs.name ?? `Sheet${sheets.length + 1}`, hidden: s.attrs.state === "hidden" || s.attrs.state === "veryHidden", csv: false, ...sheet, images, charts });
  }
  const names = zip.names;
  const charts = names.filter((n) => /^xl\/charts\/chart[^/]*\.xml$/i.test(n)).length;
  const has = {
    charts: Math.max(charts, chartSheets),
    pivots: names.filter((n) => /^xl\/pivotTables\/[^/]+\.xml$/i.test(n)).length,
    macros: names.some((n) => /vbaProject\.bin$/i.test(n)),
    inCellImages: inCellImages > 0 || names.some((n) => /^xl\/richData\//i.test(n)),
    shapes,
  };
  return { kind: "xlsx", date1904, sheets, styles: xfs.map((x) => ({ bold: x.bold, align: x.align, wrap: x.wrap })), has, zip };
}

/** The kinds of file this reads, by extension. */
export const KINDS = { ".csv": "csv", ".tsv": "csv", ".tab": "csv", ".xlsx": "xlsx", ".xlsm": "xlsx" };
export const isSheetFile = (p) => Object.hasOwn(KINDS, path.extname(p).toLowerCase());

/** A file's bytes read as a book. `name`: its name (the extension says what it is). */
export function readBook(buf, name) {
  const ext = path.extname(name).toLowerCase();
  if (ext === ".xls") throw new BookError("an old .xls file: save it as .xlsx to open it here");
  const kind = KINDS[ext];
  if (!kind) throw new BookError(`not a spreadsheet this reads (.csv, .tsv, .xlsx): ${name}`);
  if (kind === "xlsx" || (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04)) return readXlsx(buf);
  return readCsv(buf, name);
}

/** A cell as {v, t, w, f?, s?}, or null when it is empty. */
export function cellAt(sheet, r, c) {
  if (sheet.csv) {
    const s = sheet.data[r]?.[c];
    return s === undefined || s === "" ? null : { v: s, t: textType(s), w: s };
  }
  return sheet.cells[r]?.[c] ?? null;
}

/** What a cell shows ("" when empty). */
export const shown = (sheet, r, c) => cellAt(sheet, r, c)?.w ?? "";

/** What the formula bar shows for a cell: its formula, or its value as one would type it. */
export function editText(cell, date1904 = false) {
  if (!cell) return "";
  if (cell.f !== undefined) return "=" + cell.f;
  if (cell.t === "d" && typeof cell.v === "number") {
    const day = Math.floor(cell.v);
    const time = cell.v - day;
    const d = formatValue(cell.v, time ? "yyyy-mm-dd h:mm:ss" : "yyyy-mm-dd", date1904);
    return day === 0 && time ? formatValue(cell.v, "h:mm:ss", date1904) : d;
  }
  if (typeof cell.v === "number") return String(Number(cell.v.toPrecision(15)));
  return cell.t === "s" ? String(cell.v) : cell.w;
}
