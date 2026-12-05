// Excel formulas worked out again: enough to give the formulas that read
// changed cells their new stored results. It reads a formula as an xlsx
// stores it (no leading "="), says which cells and names it reads, and
// computes its value the way Excel does. Where it cannot be sure that it
// does what Excel does, it says so (Unsupported) rather than guess: a
// stored result that is wrong is worse than none, since Excel works out a
// formula that has none when the file opens.
//
// parseFormula reads everything Excel writes. What it reads but cannot
// work out becomes a node that evaluate refuses: array constants {1,2;3,4},
// tables Table1[Col], other workbooks [1]Sheet1!A1, 3D references
// Sheet1:Sheet3!A1, a name that belongs to one sheet (Sheet1!Name), the
// intersection (a space between references) and union ((A1,B1)) operators.
// FormulaError is only for text that is not a formula.
//
// A value: a number, a string, a boolean, null (an empty cell) or an error
// {error: "#DIV/0!"}. Dates are serial numbers.

import { colIndex } from "./book.mjs";
import { formatValue, general, isDateFormat } from "./format.mjs";

/** Something this calculator does not do exactly as Excel does. */
export class Unsupported extends Error {}

/** The text is not a formula it can read. */
export class FormulaError extends Error {}

const MAX_ROWS = 1048576;
const MAX_COLS = 16384;

/** The functions that make a formula's value change with no cell changing (or that read cells no reference names). */
const VOLATILE = new Set(["INDIRECT", "OFFSET", "TODAY", "NOW", "RAND", "RANDBETWEEN", "CELL", "INFO"]);

// ---- reading a formula ----

const SPACE = /[ \t\r\n]+/y;
const NUMBER = /(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
const STRING = /"((?:[^"]|"")*)"/y;
const ERROR = /#(?:NULL!|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|N\/A|GETTING_DATA)/iy;
const QUOTED_SHEET = /'((?:[^']|'')+)'!/y;
const SHEET = /([A-Za-z_¡-￿][\w.¡-￿]*)!/y;
const SHEETS = /[A-Za-z_¡-￿][\w.¡-￿]*:[A-Za-z_¡-￿][\w.¡-￿]*!/y;
const SHEET_TAIL = /[\w.¡-￿]*(?::[\w.¡-￿]+)?!/y;
const CELLS = /\$?([A-Za-z]{1,3})\$?(\d{1,7})(?::\$?([A-Za-z]{1,3})\$?(\d{1,7}))?(?![\w.(!\[$¡-￿])/y;
const COLS = /\$?([A-Za-z]{1,3}):\$?([A-Za-z]{1,3})(?![\w.(!\[$¡-￿])/y;
const ROWS = /\$?(\d{1,7}):\$?(\d{1,7})(?![\w.(!\[$¡-￿])/y;
const IDENT = /[A-Za-z_\\¡-￿][\w.\\?¡-￿]*/y;
const OPERATOR = /<>|<=|>=|[-+*/^&=<>%:(),]/y;

const okRow = (r) => r >= 0 && r < MAX_ROWS;
const okCol = (c) => c >= 0 && c < MAX_COLS;

function match(re, text, i) {
  re.lastIndex = i;
  return re.exec(text);
}

/** A reference at `i` (A1, $A$1:B2, A:C, 3:5) as {r0, c0, r1, c1, len}; a whole column or row reaches Infinity. null when there is none. */
function refAt(text, i) {
  let m = match(CELLS, text, i);
  if (m) {
    const c0 = colIndex(m[1]);
    const r0 = Number(m[2]) - 1;
    const c1 = m[3] ? colIndex(m[3]) : c0;
    const r1 = m[3] ? Number(m[4]) - 1 : r0;
    if (okCol(c0) && okCol(c1) && okRow(r0) && okRow(r1)) {
      return { r0: Math.min(r0, r1), c0: Math.min(c0, c1), r1: Math.max(r0, r1), c1: Math.max(c0, c1), len: m[0].length };
    }
  }
  if ((m = match(COLS, text, i))) {
    const a = colIndex(m[1]);
    const b = colIndex(m[2]);
    if (okCol(a) && okCol(b)) return { r0: 0, c0: Math.min(a, b), r1: Infinity, c1: Math.max(a, b), len: m[0].length };
  }
  if ((m = match(ROWS, text, i))) {
    const a = Number(m[1]) - 1;
    const b = Number(m[2]) - 1;
    if (okRow(a) && okRow(b)) return { r0: Math.min(a, b), c0: 0, r1: Math.max(a, b), c1: Infinity, len: m[0].length };
  }
  return null;
}

/** Where a [ … ] group ends (nested, as tables write them; ' escapes the next character). */
function skipBrackets(text, i) {
  let depth = 0;
  for (let j = i; j < text.length; j++) {
    const ch = text[j];
    if (ch === "'") j++;
    else if (ch === "[") depth++;
    else if (ch === "]" && --depth === 0) return j + 1;
  }
  throw new FormulaError("a [ with no ]");
}

/** Where an array constant { … } ends. */
function skipBraces(text, i) {
  for (let j = i + 1; j < text.length; j++) {
    if (text[j] === '"') {
      const m = match(STRING, text, j);
      if (!m) throw new FormulaError("a string with no closing quote");
      j += m[0].length - 1;
    } else if (text[j] === "}") return j + 1;
  }
  throw new FormulaError("a { with no }");
}

/** Where what follows a sheet's "!" ends: a reference, #REF! or a name. */
function skipAfterBang(text, i) {
  const ref = refAt(text, i);
  if (ref) return i + ref.len;
  const m = match(ERROR, text, i) ?? match(IDENT, text, i);
  if (m) return i + m[0].length;
  throw new FormulaError(`nothing after "!" at ${i}`);
}

/** The formula as tokens; `sp`: a space came before it. */
function tokenize(text) {
  const toks = [];
  let i = 0;
  let sp = false;
  const push = (tok, len) => {
    tok.sp = sp;
    toks.push(tok);
    i += len;
    sp = false;
  };
  const unsupported = (what, end) => push({ k: "unsup", v: what }, end - i);
  while (i < text.length) {
    let m = match(SPACE, text, i);
    if (m) {
      i += m[0].length;
      sp = true;
      continue;
    }
    const ch = text[i];
    if (ch === '"') {
      if (!(m = match(STRING, text, i))) throw new FormulaError("a string with no closing quote");
      push({ k: "str", v: m[1].replace(/""/g, '"') }, m[0].length);
      continue;
    }
    if (ch === "{") {
      unsupported("an array constant ({…})", skipBraces(text, i));
      continue;
    }
    if (ch === "[") {
      // another workbook ([1]Sheet1!A1, [1]!Name), or a table's own column
      const end = skipBrackets(text, i);
      const tail = match(SHEET_TAIL, text, end);
      if (tail) unsupported("a reference to another workbook", skipAfterBang(text, end + tail[0].length));
      else unsupported("a table reference ([…])", end);
      continue;
    }
    // a sheet's name before "!"
    let sheet = null;
    let len = 0;
    if (ch === "'") {
      if (!(m = match(QUOTED_SHEET, text, i))) throw new FormulaError("a quoted sheet name with no closing quote or no !");
      const name = m[1].replace(/''/g, "'");
      if (/[[\]]/.test(name)) {
        unsupported("a reference to another workbook", skipAfterBang(text, i + m[0].length));
        continue;
      }
      if (name.includes(":")) {
        unsupported("a 3D reference (Sheet1:Sheet3!A1)", skipAfterBang(text, i + m[0].length));
        continue;
      }
      sheet = name;
      len = m[0].length;
    } else if ((m = match(SHEETS, text, i))) {
      unsupported("a 3D reference (Sheet1:Sheet3!A1)", skipAfterBang(text, i + m[0].length));
      continue;
    } else if ((m = match(SHEET, text, i))) {
      sheet = m[1];
      len = m[0].length;
    }
    if (sheet !== null) {
      const ref = refAt(text, i + len);
      if (ref) {
        push({ k: "ref", sheet, r0: ref.r0, c0: ref.c0, r1: ref.r1, c1: ref.c1 }, len + ref.len);
        continue;
      }
      if ((m = match(ERROR, text, i + len)) && m[0].toUpperCase() === "#REF!") {
        push({ k: "err", v: "#REF!" }, len + m[0].length);
        continue;
      }
      unsupported("a name that belongs to one sheet (Sheet1!Name)", skipAfterBang(text, i + len));
      continue;
    }
    if (ch === "#") {
      if (!(m = match(ERROR, text, i))) throw new FormulaError(`not an error Excel writes: ${text.slice(i, i + 12)}`);
      push({ k: "err", v: m[0].toUpperCase() }, m[0].length);
      continue;
    }
    const ref = refAt(text, i);
    if (ref) {
      push({ k: "ref", sheet: null, r0: ref.r0, c0: ref.c0, r1: ref.r1, c1: ref.c1 }, ref.len);
      continue;
    }
    if ((m = match(NUMBER, text, i))) {
      push({ k: "num", v: Number(m[0]) }, m[0].length);
      continue;
    }
    if ((m = match(IDENT, text, i))) {
      const id = m[0];
      const next = text[i + id.length];
      if (next === "(") push({ k: "fn", v: id.replace(/^(?:_xlfn\.|_xlws\.)+/i, "").toUpperCase() }, id.length + 1);
      else if (next === "[") unsupported("a table reference (Table1[Column])", skipBrackets(text, i + id.length));
      else if (/^(TRUE|FALSE)$/i.test(id)) push({ k: "bool", v: id.toUpperCase() === "TRUE" }, id.length);
      else push({ k: "name", v: id }, id.length);
      continue;
    }
    if ((m = match(OPERATOR, text, i))) {
      push({ k: "op", v: m[0] }, m[0].length);
      continue;
    }
    throw new FormulaError(`cannot read ${JSON.stringify(text.slice(i, i + 12))}`);
  }
  toks.push({ k: "end", sp });
  return toks;
}

const COMPARE = ["=", "<>", "<", ">", "<=", ">="];
const STARTS = new Set(["ref", "name", "fn", "unsup"]);

/** Reads tokens into a tree, with Excel's precedence (lowest first): comparisons, &, + -, * /, ^, %, unary - +, then : and the space. */
class Parser {
  constructor(toks) {
    this.toks = toks;
    this.i = 0;
  }
  peek() {
    return this.toks[this.i];
  }
  isOp(...ops) {
    const t = this.toks[this.i];
    return t.k === "op" && ops.includes(t.v);
  }
  left(ops, next) {
    let a = next();
    while (this.isOp(...ops)) {
      const op = this.toks[this.i++].v;
      a = { t: "bin", op, a, b: next() };
    }
    return a;
  }
  expr() {
    return this.left(COMPARE, () => this.left(["&"], () => this.left(["+", "-"], () => this.left(["*", "/"], () => this.left(["^"], () => this.percent())))));
  }
  percent() {
    let x = this.unary();
    while (this.isOp("%")) {
      this.i++;
      x = { t: "pct", x };
    }
    return x;
  }
  unary() {
    if (this.isOp("-", "+")) {
      const op = this.toks[this.i++].v;
      return { t: "un", op, x: this.unary() };
    }
    return this.range();
  }
  range() {
    let a = this.primary();
    for (;;) {
      const t = this.peek();
      if (this.isOp(":")) {
        this.i++;
        a = { t: "range", a, b: this.primary() };
      } else if (t.sp && (STARTS.has(t.k) || (t.k === "op" && t.v === "("))) {
        a = { t: "isect", a, b: this.primary() };
      } else return a;
    }
  }
  primary() {
    const t = this.peek();
    switch (t.k) {
      case "num":
      case "str":
      case "bool":
        this.i++;
        return { t: t.k, v: t.v };
      case "err":
        this.i++;
        return { t: "err", v: t.v };
      case "ref":
        this.i++;
        return { t: "ref", sheet: t.sheet, r0: t.r0, c0: t.c0, r1: t.r1, c1: t.c1 };
      case "name":
        this.i++;
        return { t: "name", name: t.v };
      case "unsup":
        this.i++;
        return { t: "unsupported", what: t.v };
      case "fn":
        this.i++;
        return { t: "fn", name: t.v, args: this.args() };
      case "op":
        if (t.v === "(") {
          this.i++;
          const x = this.expr();
          if (this.isOp(",")) {
            const items = [x];
            while (this.isOp(",")) {
              this.i++;
              items.push(this.expr());
            }
            this.expect(")");
            return { t: "union", items, paren: true };
          }
          this.expect(")");
          return { ...x, paren: true };
        }
    }
    return this.unexpected();
  }
  args() {
    const out = [];
    if (this.isOp(")")) {
      this.i++;
      return out;
    }
    for (;;) {
      out.push(this.isOp(",", ")") ? null : this.expr());
      if (this.isOp(",")) this.i++;
      else if (this.isOp(")")) {
        this.i++;
        return out;
      } else this.unexpected();
    }
  }
  expect(op) {
    if (!this.isOp(op)) this.unexpected();
    this.i++;
  }
  unexpected() {
    const t = this.peek();
    if (t.k === "end") throw new FormulaError("the formula stops before it is complete");
    throw new FormulaError(`unexpected ${t.k === "op" ? `"${t.v}"` : t.k} at token ${this.i + 1}`);
  }
}

/**
 * A formula's text (without the leading "=", as an xlsx stores it) as a
 * tree. Throws FormulaError for text that is not a formula; what Excel can
 * write but this does not work out is read too, and refused by evaluate.
 */
export function parseFormula(text) {
  if (typeof text !== "string") throw new FormulaError("a formula is text");
  const p = new Parser(tokenize(text));
  if (p.peek().k === "end") throw new FormulaError("an empty formula");
  const ast = p.expr();
  if (p.peek().k !== "end") p.unexpected();
  return ast;
}

/**
 * What a formula reads: {refs: [{sheet, r0, c0, r1, c1}], names, volatile}.
 * Rows and columns 0-based; a whole column or row reaches Infinity; sheet
 * null is the formula's own. volatile: it uses a function whose value
 * changes with no cell changing (INDIRECT, OFFSET, TODAY, NOW, RAND,
 * RANDBETWEEN, CELL, INFO), or it reads cells no reference here names (a
 * table, another workbook, a 3D reference, a range that ends at a name).
 */
export function refsOf(ast) {
  const refs = [];
  const names = new Set();
  let volatile = false;
  let nameNodes = 0;
  const walk = (n) => {
    if (!n) return;
    switch (n.t) {
      case "ref":
        refs.push({ sheet: n.sheet, r0: n.r0, c0: n.c0, r1: n.r1, c1: n.c1 });
        break;
      case "name":
        names.add(n.name);
        nameNodes++;
        break;
      case "unsupported":
        volatile = true;
        break;
      case "un":
      case "pct":
        walk(n.x);
        break;
      case "bin":
      case "isect":
        walk(n.a);
        walk(n.b);
        break;
      case "union":
        n.items.forEach(walk);
        break;
      case "fn":
        if (VOLATILE.has(n.name)) volatile = true;
        n.args.forEach(walk);
        break;
      case "range": {
        // A1:INDEX(…) reads the box between its ends.
        const from = refs.length;
        const before = nameNodes;
        walk(n.a);
        walk(n.b);
        if (nameNodes > before) volatile = true;
        const ends = refs.slice(from);
        if (ends.length > 1 && ends.every((x) => x.sheet === ends[0].sheet)) {
          refs.push({
            sheet: ends[0].sheet,
            r0: Math.min(...ends.map((x) => x.r0)),
            c0: Math.min(...ends.map((x) => x.c0)),
            r1: Math.max(...ends.map((x) => x.r1)),
            c1: Math.max(...ends.map((x) => x.c1)),
          });
        }
        break;
      }
    }
  };
  walk(ast);
  return { refs, names: [...names], volatile };
}

// ---- values ----

/** An Excel error, thrown inside a function and given back as its value. */
class XlError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

const err = (code) => ({ error: code });
const isErr = (v) => v !== null && typeof v === "object" && typeof v.error === "string";
const fail = (code) => {
  throw new XlError(code);
};

/** A box of cells on a sheet; ends are inclusive and 0-based, a whole column ends at Excel's last row. */
class Ref {
  constructor(sheet, r0, c0, r1, c1) {
    Object.assign(this, { sheet, r0, c0, r1, c1 });
  }
  get h() {
    return this.r1 - this.r0 + 1;
  }
  get w() {
    return this.c1 - this.c0 + 1;
  }
  get one() {
    return this.r0 === this.r1 && this.c0 === this.c1;
  }
}

/** Values row by row, as an operator in SUMPRODUCT makes them. */
class Arr {
  constructor(rows) {
    this.rows = rows;
  }
}

const PLAIN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const GROUPED = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d*)?$/;
// Text Excel may read as a date, a time, a currency or a fraction, as the locale says.
const LOCALE_NUMBER = /[/\-:.,()$¥€£￥年月日時分秒０-９]|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|am|pm)/i;

/**
 * A text's number as arithmetic reads it (" 12", "1,000", "50%", "1E3"):
 * the number, or null when it is none (#VALUE!). Throws Unsupported for
 * text that Excel may read as a date, a time or a currency.
 */
function textNumber(s) {
  let t = s.replace(/^ +| +$/g, "");
  let scale = 1;
  if (t.endsWith("%")) {
    t = t.slice(0, -1);
    scale = 100;
  }
  if (PLAIN.test(t)) return Number(t) / scale;
  if (GROUPED.test(t)) return Number(t.replace(/,/g, "")) / scale;
  if (/[0-9０-９]/.test(s) && LOCALE_NUMBER.test(s)) throw new Unsupported(`how Excel reads ${JSON.stringify(s)} as a number (a date, a time, a currency?)`);
  return null;
}

/** A value as a number for arithmetic: empty 0, TRUE 1, text that is a number; an error or other text throws. */
function toNum(v) {
  if (typeof v === "number") return v;
  if (v === null) return 0;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (isErr(v)) fail(v.error);
  const n = textNumber(v);
  if (n === null) fail("#VALUE!");
  return n;
}

/** A number as Excel writes it into text (=A1&""): up to 15 significant digits. */
function numberText(v) {
  if (v === 0) return "0";
  const a = Math.abs(v);
  if (a >= 1e15 || a < 1e-4) throw new Unsupported(`how Excel writes ${v} as text`);
  return String(Number(v.toPrecision(15)));
}

/** A value as text: numbers as Excel writes them, TRUE/FALSE, empty "". */
function toText(v) {
  if (typeof v === "string") return v;
  if (typeof v === "number") return numberText(v);
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (v === null) return "";
  return fail(v.error);
}

/** A value as TRUE or FALSE: a number is TRUE when not 0, empty is FALSE. */
function toBool(v) {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (v === null) return false;
  if (isErr(v)) fail(v.error);
  if (/^(TRUE|FALSE)$/i.test(v)) throw new Unsupported(`whether Excel reads the text ${JSON.stringify(v)} as TRUE or FALSE`);
  return fail("#VALUE!");
}

const sameTo15 = (a, b) => Number(a.toPrecision(15)) === Number(b.toPrecision(15));

/** -1, 0 or 1 for two texts, as Excel orders them; Unsupported where its order (a collation) may differ from a plain one. */
function orderText(a, b) {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (x === y) return 0;
  if (!/^[a-z0-9 ]*$/.test(x) || !/^[a-z0-9 ]*$/.test(y)) throw new Unsupported(`how Excel orders ${JSON.stringify(a)} and ${JSON.stringify(b)}`);
  return x < y ? -1 : 1;
}

const typeRank = (v) => (typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2);
const blankAs = (other) => (typeof other === "string" ? "" : typeof other === "boolean" ? false : 0);

/** -1, 0 or 1 for two values (not errors), as a comparison operator orders them: numbers, then text, then TRUE/FALSE; numbers to 15 digits, text in any case. */
function order(a, b, onlyEqual = false) {
  if (a === null && b === null) return 0;
  if (a === null) a = blankAs(b);
  if (b === null) b = blankAs(a);
  const ra = typeRank(a);
  const rb = typeRank(b);
  if (ra !== rb) return ra < rb ? -1 : 1;
  if (ra === 0) return sameTo15(a, b) ? 0 : a < b ? -1 : 1;
  if (ra === 1) return onlyEqual ? (a.toLowerCase() === b.toLowerCase() ? 0 : 1) : orderText(a, b);
  return a === b ? 0 : a ? 1 : -1;
}

/** A comparison operator on two values. */
function compareOp(op, a, b) {
  if (isErr(a)) return a;
  if (isErr(b)) return b;
  const o = order(a, b, op === "=" || op === "<>");
  return { "=": o === 0, "<>": o !== 0, "<": o < 0, ">": o > 0, "<=": o <= 0, ">=": o >= 0 }[op];
}

/** A number, or #NUM! for one that is not finite. */
const finite = (x) => (Number.isFinite(x) ? (x === 0 ? 0 : x) : err("#NUM!"));

function power(x, y) {
  if (x === 0 && y === 0) return err("#NUM!");
  if (x === 0 && y < 0) return err("#DIV/0!");
  if (x < 0 && !Number.isInteger(y)) return err("#NUM!");
  return finite(x ** y);
}

const ARITH = {
  "+": (x, y) => finite(x + y),
  "-": (x, y) => finite(x - y),
  "*": (x, y) => finite(x * y),
  "/": (x, y) => (y === 0 ? err("#DIV/0!") : finite(x / y)),
  "^": power,
};

/** Runs f, giving an Excel error it throws back as a value. */
function caught(f) {
  try {
    return f();
  } catch (e) {
    if (e instanceof XlError) return err(e.code);
    throw e;
  }
}

/** An arithmetic operator on two values (errors first, leftmost wins). */
function arith(op, a, b) {
  if (isErr(a)) return a;
  if (isErr(b)) return b;
  return caught(() => ARITH[op](toNum(a), toNum(b)));
}

function concat(a, b) {
  if (isErr(a)) return a;
  if (isErr(b)) return b;
  return caught(() => longText(toText(a) + toText(b)));
}

/** A text result, or #VALUE! past Excel's 32,767 characters. */
const longText = (s) => (s.length > 32767 ? fail("#VALUE!") : s);

/** An operator on one value, or on each of an array's. */
const map1 = (x, f) => (x instanceof Arr ? new Arr(x.rows.map((row) => row.map(f))) : f(x));

/** An operator on two values, or on arrays side by side (a row or column of one stretched; #N/A where one runs out). */
function map2(a, b, f) {
  if (!(a instanceof Arr) && !(b instanceof Arr)) return f(a, b);
  const A = a instanceof Arr ? a.rows : [[a]];
  const B = b instanceof Arr ? b.rows : [[b]];
  const h = Math.max(A.length, B.length);
  const w = Math.max(A[0].length, B[0].length);
  const pick = (M, r, c) => {
    const rr = M.length === 1 ? 0 : r;
    const cc = M[0].length === 1 ? 0 : c;
    return rr < M.length && cc < M[0].length ? M[rr][cc] : err("#N/A");
  };
  const rows = [];
  for (let r = 0; r < h; r++) {
    const row = [];
    for (let c = 0; c < w; c++) row.push(f(pick(A, r, c), pick(B, r, c)));
    rows.push(row);
  }
  return new Arr(rows);
}

// ---- dates ----

const DAY_MS = 86400000;
const EPOCH_1900 = Date.UTC(1899, 11, 30);
const EPOCH_1904 = Date.UTC(1904, 0, 1);
const LAST_DAY = { false: 2958465, true: 2957003 };

/** The serial number of (y, m, d), months and days past their ends carried over; the 1900 system keeps its 1900-02-29 (serial 60). */
function serialOf(y, m, d, date1904) {
  const months = y * 12 + (m - 1);
  const year = Math.floor(months / 12);
  const first = new Date(0);
  first.setUTCFullYear(year, months - year * 12, 1);
  let day = (first.getTime() - (date1904 ? EPOCH_1904 : EPOCH_1900)) / DAY_MS;
  if (!date1904 && day < 61) day -= 1;
  const serial = day + d - 1;
  if (serial < 0 || serial > LAST_DAY[date1904]) fail("#NUM!");
  return serial;
}

/** A serial number's day as {y, m, d} (1900-01-00 for 0, 1900-02-29 for 60 in the 1900 system). */
function partsOf(serial, date1904) {
  if (serial < 0 || serial > LAST_DAY[date1904] + 1) fail("#NUM!");
  const n = Math.floor(serial);
  if (n !== serial && (n + 1 - serial) * DAY_MS < 0.5) throw new Unsupported(`which day Excel takes for ${serial} (a hair before midnight)`);
  if (!date1904 && n === 0) return { y: 1900, m: 1, d: 0 };
  if (!date1904 && n === 60) return { y: 1900, m: 2, d: 29 };
  const ms = date1904 ? EPOCH_1904 + n * DAY_MS : EPOCH_1900 + (n < 60 ? n + 1 : n) * DAY_MS;
  const dt = new Date(ms);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

/** The number of days in month m (1–12) of year y. */
function daysIn(y, m) {
  const d = new Date(0);
  d.setUTCFullYear(y, m, 0);
  return d.getUTCDate();
}

/** A serial number in the 1900 system before 1900-03-01, where Excel's own calendar (with 1900-02-29) differs from the real one. */
const beforeMarch1900 = (serial, date1904) => !date1904 && serial < 61;

// ---- matching (criteria, lookups, SEARCH) ----

/** A pattern with * and ? (and ~ before either to mean itself) as a regular expression's source. */
function wildcardSource(p) {
  let out = "";
  for (let i = 0; i < p.length; i++) {
    const ch = p[i];
    if (ch === "~" && /[*?~]/.test(p[i + 1] ?? "")) out += "\\" + p[++i];
    else if (ch === "*") out += "[\\s\\S]*";
    else if (ch === "?") out += "[\\s\\S]";
    else out += ch.replace(/[\\^$.|+()[\]{}]/g, "\\$&");
  }
  return out;
}

const hasWildcard = (p) => /[*?]/.test(p.replace(/~[*?~]/g, ""));

/** Whether a cell's text equals a pattern, in any case, with wildcards. */
function textMatcher(p, wildcards) {
  if (wildcards && hasWildcard(p)) {
    const re = new RegExp(`^${wildcardSource(p)}$`, "i");
    return (s) => re.test(s);
  }
  const lower = (wildcards ? p.replace(/~([*?~])/g, "$1") : p).toLowerCase();
  return (s) => s.toLowerCase() === lower;
}

/** Two numbers equal for a lookup or a criterion: exactly; Unsupported when they differ only past 15 digits (Excel's own rule there is not known). */
function sameNumber(a, b) {
  if (a === b) return true;
  if (sameTo15(a, b)) throw new Unsupported(`whether Excel takes ${a} and ${b} for the same number`);
  return false;
}

/** -1, 0 or 1 for two numbers in a criterion. */
const orderNumber = (a, b) => (sameNumber(a, b) ? 0 : a < b ? -1 : 1);

/**
 * A text cell's number for a numeric criterion: the number for plain
 * digits ("5", "05", "1.5"), null for text that holds none, Unsupported
 * for text Excel might read as a number in its own way.
 */
function criterionNumber(s) {
  if (PLAIN.test(s)) return Number(s);
  if (/[0-9０-９]/.test(s) && (textNumber(s) !== null || /%/.test(s))) throw new Unsupported(`whether a criterion takes the text ${JSON.stringify(s)} for a number`);
  return null;
}

const TESTS = {
  "=": (o) => o === 0,
  "<>": (o) => o !== 0,
  "<": (o) => o < 0,
  ">": (o) => o > 0,
  "<=": (o) => o <= 0,
  ">=": (o) => o >= 0,
};

/**
 * The test a criterion of SUMIF, COUNTIF and the like puts to each cell.
 * A number (5, "5", ">5") matches numbers, and for = and <> also text that
 * is the number written plainly ("5", "05"): COUNTIF counts the number 5
 * and the text "5" alike. Text ("a*", "<>x") matches text in any case,
 * with * ? ~. "" matches empty cells and "", "=" only empty cells, "<>"
 * every cell that is not empty. "<>…" matches everything "=…" does not,
 * empty cells and errors included.
 */
function criterion(c) {
  if (c === null) throw new Unsupported("an empty cell as a criterion");
  if (isErr(c)) return (v) => isErr(v) && v.error === c.error;
  if (typeof c === "number") return numberCriterion("=", c);
  if (typeof c === "boolean") return boolCriterion("=", c);
  const m = /^(<=|>=|<>|=|<|>)?([\s\S]*)$/.exec(c);
  const op = m[1] ?? "=";
  const rest = m[2];
  if (rest === "") {
    if (!m[1]) return (v) => v === null || v === "";
    if (op === "=") return (v) => v === null;
    if (op === "<>") return (v) => v !== null;
    throw new Unsupported(`the criterion ${JSON.stringify(c)}`);
  }
  if (/^#/.test(rest) && /^#(NULL!|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|N\/A)$/i.test(rest)) {
    if (op !== "=" && op !== "<>") throw new Unsupported(`the criterion ${JSON.stringify(c)}`);
    const code = rest.toUpperCase();
    return op === "=" ? (v) => isErr(v) && v.error === code : (v) => !(isErr(v) && v.error === code);
  }
  if (PLAIN.test(rest)) return numberCriterion(op, Number(rest));
  if (textNumber(rest) !== null) throw new Unsupported(`whether Excel reads the criterion ${JSON.stringify(c)} as a number`);
  if (/^(TRUE|FALSE)$/i.test(rest)) return boolCriterion(op, rest.toUpperCase() === "TRUE");
  return textCriterion(op, rest);
}

function numberCriterion(op, n) {
  const test = TESTS[op];
  const equality = op === "=" || op === "<>";
  return (v) => {
    if (typeof v === "number") return test(orderNumber(v, n));
    if (typeof v === "string") {
      const x = criterionNumber(v);
      if (x === null) return op === "<>";
      if (!equality) throw new Unsupported(`whether ${op}${n} takes the text ${JSON.stringify(v)} for a number`);
      return test(orderNumber(x, n));
    }
    return op === "<>";
  };
}

function boolCriterion(op, b) {
  if (op !== "=" && op !== "<>") throw new Unsupported(`the criterion ${op}${b ? "TRUE" : "FALSE"}`);
  return (v) => {
    if (typeof v === "string" && /^(TRUE|FALSE)$/i.test(v)) throw new Unsupported(`whether a criterion takes the text ${JSON.stringify(v)} for ${b}`);
    return (v === b) === (op === "=");
  };
}

function textCriterion(op, p) {
  if (op === "=" || op === "<>") {
    const same = textMatcher(p, true);
    return (v) => (typeof v === "string" && same(v)) === (op === "=");
  }
  const test = TESTS[op];
  return (v) => typeof v === "string" && test(orderText(v, p));
}

// ---- working a formula out ----

/**
 * x + y or x - y. Where numbers cancel (0.5-0.4-0.1 leaves -2.8E-17 in
 * binary), Excel gives 0 when it is the formula's last operation and keeps
 * the rest elsewhere, as far as is known: the last operation gets 0, any
 * other such result is Unsupported.
 */
function addSub(op, x, y, last) {
  const r = op === "+" ? x + y : x - y;
  if (r === 0 || !Number.isFinite(r)) return finite(r);
  const ratio = Math.abs(r) / Math.max(Math.abs(x), Math.abs(y));
  if (ratio >= 1e-14) return r;
  if (last && ratio <= 2 ** -50) return 0;
  throw new Unsupported(`whether Excel gives 0 for ${x} ${op} ${y}`);
}

/** A sum of numbers, Unsupported where they cancel down to binary rounding (as addSub). */
function sumOf(nums) {
  let s = 0;
  let big = 0;
  for (const x of nums) {
    s += x;
    big = Math.max(big, Math.abs(x));
  }
  if (s !== 0 && Math.abs(s) / big < 1e-14) throw new Unsupported(`whether Excel gives 0 for a sum that cancels (${s})`);
  return s;
}

/** One formula's evaluation: the ctx, the names being worked out, and whether operators work on whole arrays (in SUMPRODUCT). */
class Run {
  constructor(ctx, root) {
    this.ctx = ctx;
    this.root = root;
    this.names = new Set();
    this.array = false;
  }

  /** A node's value: a value, a Ref or an Arr. */
  value(n) {
    switch (n.t) {
      case "num":
      case "str":
      case "bool":
        return n.v;
      case "err":
        return err(n.v);
      case "ref":
        return this.refOf(n);
      case "name":
        return this.nameValue(n.name);
      case "un":
        // unary + changes nothing, not even a reference
        if (n.op === "+") return this.value(n.x);
        return map1(this.operand(this.value(n.x)), (v) => (isErr(v) ? v : caught(() => finite(-toNum(v)))));
      case "pct":
        return map1(this.operand(this.value(n.x)), (v) => (isErr(v) ? v : caught(() => finite(toNum(v) / 100))));
      case "bin":
        return this.binary(n);
      case "range":
        return this.span(n);
      case "fn":
        return this.call(n);
      case "unsupported":
        throw new Unsupported(n.what);
      case "isect":
        throw new Unsupported("the intersection operator (a space between references)");
      case "union":
        throw new Unsupported("the union operator ((A1,B1))");
    }
    throw new Unsupported(`a node ${n.t}`);
  }

  binary(n) {
    const a = this.operand(this.value(n.a));
    const b = this.operand(this.value(n.b));
    const { op } = n;
    if (op === "&") return map2(a, b, concat);
    if (COMPARE.includes(op)) return map2(a, b, (x, y) => compareOp(op, x, y));
    if (op === "+" || op === "-") {
      const last = n === this.root && !n.paren;
      return map2(a, b, (x, y) => {
        if (isErr(x)) return x;
        if (isErr(y)) return y;
        return caught(() => addSub(op, toNum(x), toNum(y), last));
      });
    }
    return map2(a, b, (x, y) => arith(op, x, y));
  }

  /** The box between two references (A1:INDEX(…)). */
  span(n) {
    const a = this.value(n.a);
    const b = this.value(n.b);
    if (isErr(a)) return a;
    if (isErr(b)) return b;
    if (!(a instanceof Ref) || !(b instanceof Ref)) throw new Unsupported("a range (:) whose ends are not references");
    if (a.sheet !== b.sheet) throw new Unsupported("a range (:) across sheets");
    return new Ref(a.sheet, Math.min(a.r0, b.r0), Math.min(a.c0, b.c0), Math.max(a.r1, b.r1), Math.max(a.c1, b.c1));
  }

  refOf(n) {
    const sheet = n.sheet ?? this.ctx.sheet;
    if (n.sheet !== null && this.ctx.bounds && this.ctx.bounds(sheet) === null) return err("#REF!");
    return new Ref(sheet, n.r0, n.c0, Math.min(n.r1, MAX_ROWS - 1), Math.min(n.c1, MAX_COLS - 1));
  }

  nameValue(name) {
    const text = this.ctx.name ? this.ctx.name(name) : null;
    if (text === null || text === undefined) return err("#NAME?");
    const key = name.toLowerCase();
    if (this.names.has(key)) throw new Unsupported(`the name ${name}, which reads itself`);
    let ast;
    try {
      ast = parseFormula(String(text).replace(/^=/, ""));
    } catch (e) {
      throw new Unsupported(`the name ${name}: ${e.message}`);
    }
    this.names.add(key);
    try {
      return this.value(ast);
    } finally {
      this.names.delete(key);
    }
  }

  cell(sheet, r, c) {
    const v = this.ctx.cell(sheet, r, c);
    return v === undefined ? null : v;
  }

  /** One value from a node's value: a range of one cell gives that cell's; a bigger one is Unsupported (Excel would take the cell in the formula's row or column, or spill). */
  one(v) {
    if (v instanceof Ref) {
      if (v.one) return this.cell(v.sheet, v.r0, v.c0);
      throw new Unsupported("a range where Excel wants one value (it takes the one in the formula's row or column, or spills)");
    }
    if (v instanceof Arr) {
      if (v.rows.length === 1 && v.rows[0].length === 1) return v.rows[0][0];
      throw new Unsupported("an array where Excel wants one value");
    }
    return v;
  }

  /** What an operator works on: one value, or in SUMPRODUCT a range's values as an array. */
  operand(v) {
    if (this.array && v instanceof Ref && !v.one) {
      if (v.r1 === MAX_ROWS - 1 || v.c1 === MAX_COLS - 1) throw new Unsupported("a whole column or row in an array operation");
      return new Arr(this.grid(v, v.h, v.w));
    }
    if (this.array && v instanceof Arr) return v;
    return this.one(v);
  }

  /** How much of a range can hold anything: {h, w}, the range cut at the sheet's used size. */
  used(ref) {
    const b = this.ctx.bounds ? this.ctx.bounds(ref.sheet) : undefined;
    if (b === null) fail("#REF!");
    if (!b) {
      if (ref.h * ref.w > 1e6) throw new Unsupported("a range this large without the sheet's size (ctx.bounds)");
      return { h: ref.h, w: ref.w };
    }
    return { h: Math.max(0, Math.min(ref.h, b.rows - ref.r0)), w: Math.max(0, Math.min(ref.w, b.cols - ref.c0)) };
  }

  /** A range's values row by row: h rows and w columns from its corner (by default the part that can hold anything). */
  grid(ref, h, w) {
    if (h === undefined) ({ h, w } = this.used(ref));
    const b = this.ctx.bounds ? this.ctx.bounds(ref.sheet) : undefined;
    if (b === null) fail("#REF!");
    const rows = [];
    for (let r = 0; r < h; r++) {
      const row = [];
      for (let c = 0; c < w; c++) {
        const R = ref.r0 + r;
        const C = ref.c0 + c;
        row.push(b && (R >= b.rows || C >= b.cols) ? null : this.cell(ref.sheet, R, C));
      }
      rows.push(row);
    }
    return rows;
  }

  /** A range's values (the part that can hold anything) in one list, row by row. */
  flat(ref) {
    return this.grid(ref).flat();
  }

  call(n) {
    const def = FNS[n.name];
    if (!def) throw new Unsupported(`the function ${n.name}`);
    const [min, max, f] = def;
    if (n.args.length < min || n.args.length > max) throw new Unsupported(`${n.name} with ${n.args.length} arguments`);
    const outer = this.array;
    this.array = n.name === "SUMPRODUCT";
    try {
      const v = f.call(this, n.args, outer, n.name);
      return typeof v === "number" ? finite(v) : v;
    } catch (e) {
      if (e instanceof XlError) return err(e.code);
      throw e;
    } finally {
      this.array = outer;
    }
  }

  // What a function's arguments are read as. An empty argument (IF(A1,,1)) is empty: 0, "" or FALSE.

  arg(n) {
    return n === null || n === undefined ? null : this.one(this.value(n));
  }
  num(n) {
    return toNum(this.arg(n));
  }
  int(n) {
    return Math.trunc(this.num(n));
  }
  str(n) {
    return toText(this.arg(n));
  }
  bool(n) {
    return toBool(this.arg(n));
  }
  /** An argument that must be a reference (the ranges of SUMIF, VLOOKUP's table…). */
  ref(n) {
    const v = n === null ? null : this.value(n);
    if (isErr(v)) fail(v.error);
    if (!(v instanceof Ref)) throw new Unsupported("a value where a reference is wanted");
    return v;
  }

  /** The numbers an aggregate (SUM, AVERAGE…) takes: from a range only its numbers (an error in it is the result), a value written out read as a number. */
  numbers(args) {
    const out = [];
    for (const n of args) {
      if (n === null) throw new Unsupported("an empty argument in an aggregate");
      const v = this.value(n);
      if (v instanceof Ref || v instanceof Arr) {
        for (const row of v instanceof Ref ? this.grid(v) : v.rows) {
          for (const x of row) {
            if (typeof x === "number") out.push(x);
            else if (isErr(x)) fail(x.error);
          }
        }
      } else out.push(toNum(v));
    }
    return out;
  }
}

/**
 * A formula's value: a number, a string, a boolean or an error
 * {error: "#N/A"} (an empty cell it reads gives 0). `ctx`: {sheet, r, c
 * (the formula's cell, 0-based), cell(sheet, r, c) → a value, bounds(sheet)
 * → {rows, cols} or null (no such sheet), name(name) → its formula text or
 * null, formulaAt?(sheet, r, c) → a cell's formula or null (SUBTOTAL needs
 * it), hiddenRow?(sheet, r) → true for a hidden row (SUBTOTAL 101–111),
 * date1904, today (a serial number, for TODAY)}. Throws Unsupported where
 * it cannot be sure of Excel's result; what ctx.cell throws goes through.
 */
export function evaluate(ast, ctx) {
  const run = new Run(ctx, ast);
  let v;
  try {
    v = run.value(ast);
    if ((v instanceof Ref && !v.one) || (v instanceof Arr && (v.rows.length > 1 || v.rows[0].length > 1))) {
      throw new Unsupported("a result of more than one cell (it spills, or Excel takes the one in the formula's row)");
    }
    v = run.one(v);
  } catch (e) {
    if (e instanceof XlError) return err(e.code);
    throw e;
  }
  if (v === null) return 0;
  if (typeof v === "number") return finite(v);
  if (typeof v === "string" && v.length > 32767) return err("#VALUE!");
  return v;
}

// ---- functions ----

/** name → [fewest arguments, most arguments, f(args, inArray, name)], run with `this` the Run; args are nodes (null for an empty one). */
const FNS = {};
const def = (names, min, max, f) => {
  for (const name of names.split(" ")) FNS[name] = [min, max, f];
};
const MANY = 255;

// -- math and aggregates --

/** x times 10^k on its decimal digits, as Excel rounds (2.675 is 2.675, not 2.67499999…). */
function shift(x, k) {
  const [m, e = "0"] = x.toPrecision(15).split("e");
  return Number(`${m}e${Number(e) + k}`);
}
function unshift(n, k) {
  const [m, e = "0"] = String(n).split("e");
  return Number(`${m}e${Number(e) - k}`);
}

/**
 * x rounded at d decimal places: half away from zero ("round"), away from
 * zero ("up"), toward zero ("down"). Up and down are Unsupported where the
 * decimal digits and the binary number disagree (1.15*100 is 114.99999…).
 */
function roundBy(x, d, mode) {
  if (x === 0) return 0;
  const k = Math.trunc(d);
  const a = Math.abs(x);
  const f = mode === "round" ? Math.round : mode === "up" ? Math.ceil : Math.floor;
  const s = f(shift(a, k));
  if (mode !== "round" && f(k >= 0 ? a * 10 ** k : a / 10 ** -k) !== s) throw new Unsupported(`how Excel rounds ${x} ${mode} at ${k} places`);
  return Math.sign(x) * unshift(s, k);
}

/** Math.floor, Unsupported where the 15 digits Excel keeps would floor to another integer. */
function floorSure(x) {
  const f = Math.floor(x);
  if (f !== Math.floor(Number(x.toPrecision(15)))) throw new Unsupported(`which integer Excel takes for ${x}`);
  return f;
}

function variance(xs, sample) {
  const n = xs.length;
  if (n < (sample ? 2 : 1)) fail("#DIV/0!");
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  return xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (sample ? n - 1 : n);
}

/** The aggregates over a list of numbers, shared with SUBTOTAL. */
const AGG = {
  SUM: (xs) => sumOf(xs),
  AVERAGE: (xs) => (xs.length ? sumOf(xs) / xs.length : fail("#DIV/0!")),
  MIN: (xs) => (xs.length ? Math.min(...xs) : 0),
  MAX: (xs) => (xs.length ? Math.max(...xs) : 0),
  PRODUCT: (xs) => (xs.length ? xs.reduce((a, b) => a * b, 1) : 0),
  MEDIAN: (xs) => {
    if (!xs.length) fail("#NUM!");
    const s = [...xs].sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  },
  STDEV: (xs) => Math.sqrt(variance(xs, true)),
  STDEVP: (xs) => Math.sqrt(variance(xs, false)),
  VAR: (xs) => variance(xs, true),
  VARP: (xs) => variance(xs, false),
};
for (const [name, f] of Object.entries(AGG)) {
  def(name, 1, MANY, function (args) {
    return f(this.numbers(args));
  });
}
def("STDEV.S", 1, MANY, FNS.STDEV[2]);
def("STDEV.P", 1, MANY, FNS.STDEVP[2]);
def("VAR.S", 1, MANY, FNS.VAR[2]);
def("VAR.P", 1, MANY, FNS.VARP[2]);

def("COUNT", 1, MANY, function (args) {
  let k = 0;
  for (const n of args) {
    if (n === null) throw new Unsupported("an empty argument in COUNT");
    const v = this.value(n);
    if (v instanceof Ref || v instanceof Arr) {
      for (const x of v instanceof Ref ? this.flat(v) : v.rows.flat()) if (typeof x === "number") k++;
    } else if (typeof v === "number" || typeof v === "boolean") k++;
    else if (typeof v === "string" && textNumber(v) !== null) k++;
  }
  return k;
});

def("COUNTA", 1, MANY, function (args) {
  let k = 0;
  for (const n of args) {
    if (n === null) throw new Unsupported("an empty argument in COUNTA");
    const v = this.value(n);
    if (v instanceof Ref || v instanceof Arr) {
      for (const x of v instanceof Ref ? this.flat(v) : v.rows.flat()) if (x !== null) k++;
    } else if (v === null) throw new Unsupported("COUNTA of an empty value that is not a cell");
    else k++;
  }
  return k;
});

def("COUNTBLANK", 1, 1, function ([n]) {
  const ref = this.ref(n);
  const used = this.used(ref);
  let k = ref.h * ref.w - used.h * used.w;
  for (const x of this.flat(ref)) if (x === null || x === "") k++;
  return k;
});

def("LARGE SMALL", 2, 2, function (args, _, name) {
  const xs = this.numbers([args[0]]);
  const k = this.num(args[1]);
  if (!Number.isInteger(k)) throw new Unsupported(`${name} with k = ${k}`);
  if (k < 1 || k > xs.length) fail("#NUM!");
  xs.sort((a, b) => a - b);
  return name === "LARGE" ? xs[xs.length - k] : xs[k - 1];
});

def("RANK RANK.EQ", 2, 3, function (args) {
  const x = this.num(args[0]);
  const xs = this.numbers([args[1]]);
  const up = args.length > 2 && this.num(args[2]) !== 0;
  if (!xs.some((v) => sameNumber(v, x))) fail("#N/A");
  return 1 + xs.filter((v) => orderNumber(v, x) === (up ? -1 : 1)).length;
});

def("ROUND", 2, 2, function (args) {
  return roundBy(this.num(args[0]), this.num(args[1]), "round");
});
def("ROUNDUP", 2, 2, function (args) {
  return roundBy(this.num(args[0]), this.num(args[1]), "up");
});
def("ROUNDDOWN", 2, 2, function (args) {
  return roundBy(this.num(args[0]), this.num(args[1]), "down");
});
def("TRUNC", 1, 2, function (args) {
  return roundBy(this.num(args[0]), args.length > 1 ? this.num(args[1]) : 0, "down");
});
def("INT", 1, 1, function ([n]) {
  return floorSure(this.num(n));
});
def("ABS", 1, 1, function ([n]) {
  return Math.abs(this.num(n));
});
def("SIGN", 1, 1, function ([n]) {
  return Math.sign(this.num(n));
});
def("PI", 0, 0, () => Math.PI);
def("SQRT", 1, 1, function ([n]) {
  const x = this.num(n);
  return x < 0 ? fail("#NUM!") : Math.sqrt(x);
});
def("POWER", 2, 2, function (args) {
  return power(this.num(args[0]), this.num(args[1]));
});
def("MOD", 2, 2, function (args) {
  const n = this.num(args[0]);
  const d = this.num(args[1]);
  if (d === 0) fail("#DIV/0!");
  const q = n / d;
  if (Math.abs(q) >= 2 ** 27) throw new Unsupported(`MOD(${n}, ${d}) with so large a quotient`);
  return n - d * floorSure(q);
});

def("SUMPRODUCT", 1, MANY, function (args) {
  const vals = args.map((n) => {
    if (n === null) throw new Unsupported("an empty argument in SUMPRODUCT");
    const v = this.value(n);
    if (isErr(v)) fail(v.error);
    return v;
  });
  const shape = (v) => (v instanceof Ref ? [v.h, v.w] : v instanceof Arr ? [v.rows.length, v.rows[0].length] : [1, 1]);
  const [h, w] = shape(vals[0]);
  if (vals.some((v) => shape(v)[0] !== h || shape(v)[1] !== w)) fail("#VALUE!");
  // Ranges alone: past every sheet's used part each product is 0, so stop there.
  let uh = h;
  let uw = w;
  if (vals.every((v) => v instanceof Ref)) {
    const used = vals.map((v) => this.used(v));
    uh = Math.max(...used.map((u) => u.h));
    uw = Math.max(...used.map((u) => u.w));
  }
  const grids = vals.map((v) => (v instanceof Ref ? this.grid(v, uh, uw) : v instanceof Arr ? v.rows : [[v]]));
  const terms = [];
  for (let r = 0; r < uh; r++) {
    for (let c = 0; c < uw; c++) {
      let p = 1;
      for (const g of grids) {
        const x = g[r][c];
        if (isErr(x)) fail(x.error);
        p *= typeof x === "number" ? x : 0;
      }
      terms.push(p);
    }
  }
  return terms.length ? sumOf(terms) : 0;
});

const SUBTOTALS = { 1: "AVERAGE", 2: "COUNT", 3: "COUNTA", 4: "MAX", 5: "MIN", 6: "PRODUCT", 7: "STDEV", 8: "STDEVP", 9: "SUM", 10: "VAR", 11: "VARP" };

/**
 * SUBTOTAL: skips the cells that are SUBTOTALs themselves (ctx.formulaAt
 * tells; without it, Unsupported). 101–111 skip hidden rows when
 * ctx.hiddenRow tells which they are, else count them as 1–11 do; 1–11
 * over a hidden row are Unsupported, since Excel skips the rows a filter
 * hides and nothing here tells those apart.
 */
def("SUBTOTAL", 2, MANY, function (args) {
  const k = this.int(args[0]);
  const kind = SUBTOTALS[k > 100 ? k - 100 : k];
  if (!kind) fail("#VALUE!");
  if (!this.ctx.formulaAt) throw new Unsupported("SUBTOTAL without ctx.formulaAt (it skips the SUBTOTALs inside its range)");
  const vals = [];
  for (const n of args.slice(1)) {
    const ref = this.ref(n);
    this.grid(ref).forEach((row, i) => {
      const r = ref.r0 + i;
      if (this.ctx.hiddenRow && this.ctx.hiddenRow(ref.sheet, r)) {
        if (k > 100) return;
        throw new Unsupported("SUBTOTAL 1–11 over a hidden row (Excel skips it when a filter hid it)");
      }
      row.forEach((x, j) => {
        const f = this.ctx.formulaAt(ref.sheet, r, ref.c0 + j);
        if (f) {
          const t = String(f).replace(/^=/, "").trim();
          if (/^(?:_xlfn\.)?SUBTOTAL\s*\(/i.test(t)) return;
          if (/(?:SUBTOTAL|AGGREGATE)\s*\(/i.test(t)) throw new Unsupported("SUBTOTAL over a cell whose formula holds a SUBTOTAL or AGGREGATE inside");
        }
        vals.push(x);
      });
    });
  }
  if (kind === "COUNTA") return vals.filter((x) => x !== null).length;
  if (kind === "COUNT") return vals.filter((x) => typeof x === "number").length;
  const xs = [];
  for (const x of vals) {
    if (isErr(x)) fail(x.error);
    if (typeof x === "number") xs.push(x);
  }
  return AGG[kind](xs);
});

// -- logic and information --

// IF, IFERROR, IFNA, IFS and CHOOSE work out only the argument they give back (as Excel does);
// AND and OR work out all of theirs, so an error in any is the result.

/** An argument given back as it is (a reference stays one); an empty argument is 0. */
function back(run, n) {
  return n === null ? 0 : run.value(n);
}

def("IF", 2, 3, function (args) {
  if (this.bool(args[0])) return back(this, args[1]);
  return args.length < 3 ? false : back(this, args[2]);
});
def("IFERROR", 2, 2, function (args) {
  const v = this.arg(args[0]);
  return isErr(v) ? back(this, args[1]) : v;
});
def("IFNA", 2, 2, function (args) {
  const v = this.arg(args[0]);
  return isErr(v) && v.error === "#N/A" ? back(this, args[1]) : v;
});
def("IFS", 2, MANY, function (args) {
  if (args.length % 2) throw new Unsupported("IFS with an odd number of arguments");
  for (let i = 0; i < args.length; i += 2) if (this.bool(args[i])) return back(this, args[i + 1]);
  return fail("#N/A");
});
def("CHOOSE", 2, MANY, function (args) {
  const i = this.int(args[0]);
  if (i < 1 || i >= args.length) fail("#VALUE!");
  return back(this, args[i]);
});

/** The TRUE/FALSE values AND, OR and XOR take: from a range its booleans and numbers, a value written out read as one. */
function logicals(run, args) {
  const out = [];
  for (const n of args) {
    if (n === null) throw new Unsupported("an empty argument in AND, OR or XOR");
    const v = run.value(n);
    if (v instanceof Ref || v instanceof Arr) {
      for (const x of v instanceof Ref ? run.flat(v) : v.rows.flat()) {
        if (isErr(x)) fail(x.error);
        if (typeof x === "boolean") out.push(x);
        else if (typeof x === "number") out.push(x !== 0);
      }
    } else out.push(toBool(v));
  }
  if (!out.length) fail("#VALUE!");
  return out;
}
def("AND", 1, MANY, function (args) {
  return logicals(this, args).every(Boolean);
});
def("OR", 1, MANY, function (args) {
  return logicals(this, args).some(Boolean);
});
def("XOR", 1, MANY, function (args) {
  return logicals(this, args).filter(Boolean).length % 2 === 1;
});
def("NOT", 1, 1, function ([n]) {
  return !this.bool(n);
});
def("TRUE", 0, 0, () => true);
def("FALSE", 0, 0, () => false);
def("NA", 0, 0, () => fail("#N/A"));

def("ISBLANK", 1, 1, function ([n]) {
  const v = n === null ? null : this.value(n);
  if (v instanceof Ref) return this.one(v) === null;
  if (this.one(v) === null) throw new Unsupported("ISBLANK of an empty value that is not a cell");
  return false;
});
const IS = {
  ISNUMBER: (v) => typeof v === "number",
  ISTEXT: (v) => typeof v === "string",
  ISNONTEXT: (v) => typeof v !== "string",
  ISLOGICAL: (v) => typeof v === "boolean",
  ISERROR: (v) => isErr(v),
  ISERR: (v) => isErr(v) && v.error !== "#N/A",
  ISNA: (v) => isErr(v) && v.error === "#N/A",
};
for (const [name, test] of Object.entries(IS)) {
  def(name, 1, 1, function ([n]) {
    return test(this.arg(n));
  });
}
def("N", 1, 1, function ([n]) {
  const v = this.arg(n);
  if (isErr(v)) fail(v.error);
  return typeof v === "number" ? v : v === true ? 1 : 0;
});
def("T", 1, 1, function ([n]) {
  const v = this.arg(n);
  if (isErr(v)) fail(v.error);
  return typeof v === "string" ? v : "";
});

// -- text --

/** The texts of arguments that may be ranges (CONCAT, TEXTJOIN), row by row; `all`: a range's empty cells past the sheet's used part too. */
function texts(run, args, all) {
  const out = [];
  for (const n of args) {
    const v = n === null ? null : run.value(n);
    if (v instanceof Ref) {
      if (all && v.h * v.w > 32768) fail("#VALUE!");
      for (const x of all ? run.grid(v, v.h, v.w).flat() : run.flat(v)) out.push(toText(x));
    } else if (v instanceof Arr) for (const x of v.rows.flat()) out.push(toText(x));
    else out.push(toText(v));
  }
  return out;
}

def("CONCATENATE", 1, MANY, function (args) {
  return longText(args.map((n) => this.str(n)).join(""));
});
def("CONCAT", 1, MANY, function (args) {
  return longText(texts(this, args, false).join(""));
});
def("TEXTJOIN", 3, MANY, function (args) {
  const sep = this.str(args[0]);
  const skip = this.bool(args[1]);
  const parts = texts(this, args.slice(2), !skip && sep !== "");
  return longText((skip ? parts.filter((s) => s !== "") : parts).join(sep));
});
def("LEFT", 1, 2, function (args) {
  const s = this.str(args[0]);
  const k = args.length > 1 ? this.int(args[1]) : 1;
  return k < 0 ? fail("#VALUE!") : s.slice(0, k);
});
def("RIGHT", 1, 2, function (args) {
  const s = this.str(args[0]);
  const k = args.length > 1 ? this.int(args[1]) : 1;
  if (k < 0) fail("#VALUE!");
  return k === 0 ? "" : s.slice(Math.max(0, s.length - k));
});
def("MID", 3, 3, function (args) {
  const s = this.str(args[0]);
  const start = this.int(args[1]);
  const k = this.int(args[2]);
  if (start < 1 || k < 0) fail("#VALUE!");
  return s.slice(start - 1, start - 1 + k);
});
def("LEN", 1, 1, function ([n]) {
  return this.str(n).length;
});

/** A case change, Unsupported where it changes a text's length (ß → SS), which Excel does not do. */
function recase(s, upper) {
  const t = upper ? s.toUpperCase() : s.toLowerCase();
  if (t.length !== s.length) throw new Unsupported(`how Excel changes the case of ${JSON.stringify(s)}`);
  return t;
}
def("UPPER", 1, 1, function ([n]) {
  return recase(this.str(n), true);
});
def("LOWER", 1, 1, function ([n]) {
  return recase(this.str(n), false);
});
def("PROPER", 1, 1, function ([n]) {
  let out = "";
  let after = false;
  for (const ch of this.str(n)) {
    const letter = /\p{L}/u.test(ch);
    out += letter ? recase(ch, !after) : ch;
    after = letter;
  }
  return out;
});
def("TRIM", 1, 1, function ([n]) {
  // only the space (32), and runs of it inside become one
  return this.str(n).replace(/ +/g, " ").replace(/^ | $/g, "");
});
def("SUBSTITUTE", 3, 4, function (args) {
  const s = this.str(args[0]);
  const old = this.str(args[1]);
  const nu = this.str(args[2]);
  if (old === "") return s;
  if (args.length < 4) return longText(s.split(old).join(nu));
  const k = this.int(args[3]);
  if (k < 1) fail("#VALUE!");
  let at = -old.length;
  for (let i = 0; i < k; i++) {
    at = s.indexOf(old, at + old.length);
    if (at < 0) return s;
  }
  return longText(s.slice(0, at) + nu + s.slice(at + old.length));
});

/** FIND (case as written, no wildcards) and SEARCH (any case, * ? ~): the 1-based place, or #VALUE!. */
function findText(run, args, search) {
  const f = run.str(args[0]);
  const s = run.str(args[1]);
  const start = args.length > 2 ? run.int(args[2]) : 1;
  if (start < 1 || start > s.length) {
    if (s === "" && f === "" && start === 1) throw new Unsupported("FIND or SEARCH of \"\" in \"\"");
    fail("#VALUE!");
  }
  if (f === "") return start;
  if (!search) {
    const i = s.indexOf(f, start - 1);
    return i < 0 ? fail("#VALUE!") : i + 1;
  }
  const m = new RegExp(wildcardSource(f), "i").exec(s.slice(start - 1));
  return m ? start + m.index : fail("#VALUE!");
}
def("FIND", 2, 3, function (args) {
  return findText(this, args, false);
});
def("SEARCH", 2, 3, function (args) {
  return findText(this, args, true);
});
def("VALUE", 1, 1, function ([n]) {
  const v = this.arg(n);
  if (isErr(v)) fail(v.error);
  if (typeof v === "number") return v;
  if (v === null) return 0;
  if (typeof v === "boolean") fail("#VALUE!");
  const x = textNumber(v);
  return x === null ? fail("#VALUE!") : x;
});

/**
 * TEXT through format.mjs's formatValue. Unsupported for fractions (# ?/?)
 * and for General on a number whose 15 digits do not fit General's 10.
 */
def("TEXT", 2, 2, function (args) {
  let v = this.arg(args[0]);
  const code = this.str(args[1]);
  if (isErr(v)) fail(v.error);
  if (v === null) v = 0;
  if (typeof v === "string") {
    const x = textNumber(v);
    if (x !== null) v = x;
  }
  if (code === "") return "";
  if (typeof v !== "number") return formatValue(v, code, this.ctx.date1904 === true);
  const bare = code.replace(/"[^"]*"/g, "").replace(/\\./g, "");
  if (/[#0?]\s*\/\s*[#0?1-9]/.test(bare)) throw new Unsupported(`TEXT with a fraction format (${code})`);
  if (/general/i.test(bare) && general(Math.abs(v)) !== numberText(Math.abs(v))) throw new Unsupported(`TEXT(${v}, "${code}"): how many digits General keeps`);
  if (isDateFormat(code) && (v < 0 || v > LAST_DAY[this.ctx.date1904 === true])) throw new Unsupported(`TEXT of ${v} as a date`);
  return formatValue(v, code, this.ctx.date1904 === true);
});
def("REPT", 2, 2, function (args) {
  const s = this.str(args[0]);
  const k = this.int(args[1]);
  if (k < 0 || s.length * k > 32767) fail("#VALUE!");
  return s.repeat(k);
});
def("EXACT", 2, 2, function (args) {
  return this.str(args[0]) === this.str(args[1]);
});

// -- lookup and reference --

/**
 * Where x is in a list (0-based), or -1. mode 0: the first equal one (of
 * its own type; text in any case, with * ? ~ when `wildcards`). mode 1:
 * the last ≤ x in a list sorted up; -1: the last ≥ x in a list sorted
 * down. Excel answers those two by a binary search, so a list that is not
 * sorted, holds other types (or empty cells before its end), or has the
 * found value twice is Unsupported.
 */
function findIn(list, x, mode, wildcards) {
  if (x === null) throw new Unsupported("looking up an empty cell");
  if (mode === 0) {
    const same = typeof x === "string" ? textMatcher(x, wildcards) : null;
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (typeof v !== typeof x || v === null) continue;
      if (typeof x === "string" ? same(v) : typeof x === "number" ? sameNumber(v, x) : v === x) return i;
    }
    return -1;
  }
  let n = list.length;
  while (n > 0 && list[n - 1] === null) n--;
  for (let i = 0; i < n; i++) {
    if (typeof list[i] !== typeof x || list[i] === null) throw new Unsupported("an approximate lookup over values of more than one type, or with empty cells");
  }
  const cmp = typeof x === "number" ? (a, b) => (a === b ? 0 : a < b ? -1 : 1) : typeof x === "string" ? orderText : (a, b) => (a === b ? 0 : a ? 1 : -1);
  for (let i = 1; i < n; i++) if (cmp(list[i - 1], list[i]) * mode > 0) throw new Unsupported("an approximate lookup over values that are not sorted");
  const toX = typeof x === "number" ? orderNumber : cmp;
  let found = -1;
  for (let i = 0; i < n; i++) if (toX(list[i], x) * mode <= 0) found = i;
  if (found > 0 && cmp(list[found - 1], list[found]) === 0) throw new Unsupported("an approximate lookup that lands on a value written more than once");
  return found;
}

/** VLOOKUP (down the first column) and HLOOKUP (along the first row). */
function lookupTable(run, args, across) {
  const x = run.arg(args[0]);
  if (isErr(x)) fail(x.error);
  const t = run.ref(args[1]);
  const k = run.int(args[2]);
  const approx = args.length < 4 ? true : run.bool(args[3]);
  if (k < 1) fail("#VALUE!");
  if (k > (across ? t.h : t.w)) fail("#REF!");
  const keys = run.flat(across ? new Ref(t.sheet, t.r0, t.c0, t.r0, t.c1) : new Ref(t.sheet, t.r0, t.c0, t.r1, t.c0));
  const i = findIn(keys, x, approx ? 1 : 0, true);
  if (i < 0) fail("#N/A");
  return across ? run.cell(t.sheet, t.r0 + k - 1, t.c0 + i) : run.cell(t.sheet, t.r0 + i, t.c0 + k - 1);
}
def("VLOOKUP", 3, 4, function (args) {
  return lookupTable(this, args, false);
});
def("HLOOKUP", 3, 4, function (args) {
  return lookupTable(this, args, true);
});

/** XLOOKUP: exact match, first to last; other modes are Unsupported. Gives back the matching row (or column) of the return range. */
def("XLOOKUP", 3, 6, function (args) {
  const x = this.arg(args[0]);
  if (isErr(x)) fail(x.error);
  const look = this.ref(args[1]);
  const ret = this.ref(args[2]);
  const mode = args.length > 4 && args[4] !== null ? this.int(args[4]) : 0;
  const order = args.length > 5 && args[5] !== null ? this.int(args[5]) : 1;
  if (mode !== 0 || order !== 1) throw new Unsupported("XLOOKUP with a match or search mode other than exact, first to last");
  if (look.h !== 1 && look.w !== 1) fail("#VALUE!");
  const down = look.w === 1;
  if (down ? ret.h !== look.h : ret.w !== look.w) fail("#VALUE!");
  const i = findIn(this.flat(look), x, 0, false);
  if (i < 0) {
    if (args.length < 4) fail("#N/A");
    if (args[3] === null) throw new Unsupported("XLOOKUP with an empty if_not_found");
    return this.value(args[3]);
  }
  return down ? new Ref(ret.sheet, ret.r0 + i, ret.c0, ret.r0 + i, ret.c1) : new Ref(ret.sheet, ret.r0, ret.c0 + i, ret.r1, ret.c0 + i);
});

/** INDEX(range, row, [column]): the cell, or with 0 the whole column or row (a reference). */
def("INDEX", 2, 4, function (args) {
  if (args.length > 3) throw new Unsupported("INDEX with an area number");
  const v = this.value(args[0]);
  if (isErr(v)) fail(v.error);
  let r = args[1] === null ? 0 : this.int(args[1]);
  let c = args.length > 2 ? (args[2] === null ? 0 : this.int(args[2])) : null;
  if (r < 0 || (c !== null && c < 0)) fail("#VALUE!");
  const h = v instanceof Ref ? v.h : v instanceof Arr ? v.rows.length : 1;
  const w = v instanceof Ref ? v.w : v instanceof Arr ? v.rows[0].length : 1;
  if (c === null) {
    if (h === 1 && w > 1) [r, c] = [1, r];
    else if (w === 1) c = 1;
    else throw new Unsupported("INDEX of a block with one number");
  }
  if (r > h || c > w) fail("#REF!");
  if (v instanceof Ref) {
    const r0 = r === 0 ? v.r0 : v.r0 + r - 1;
    const c0 = c === 0 ? v.c0 : v.c0 + c - 1;
    return new Ref(v.sheet, r0, c0, r === 0 ? v.r1 : r0, c === 0 ? v.c1 : c0);
  }
  if (v instanceof Arr) {
    if (r === 0 || c === 0) throw new Unsupported("INDEX of a whole row or column of an array");
    return v.rows[r - 1][c - 1];
  }
  return v;
});

def("MATCH", 2, 3, function (args) {
  const x = this.arg(args[0]);
  if (isErr(x)) fail(x.error);
  const v = this.value(args[1]);
  if (isErr(v)) fail(v.error);
  let list;
  if (v instanceof Ref) {
    if (v.h !== 1 && v.w !== 1) fail("#N/A");
    list = this.flat(v);
  } else if (v instanceof Arr) {
    if (v.rows.length !== 1 && v.rows[0].length !== 1) fail("#N/A");
    list = v.rows.flat();
  } else list = [v];
  const i = findIn(list, x, args.length > 2 ? Math.sign(this.num(args[2])) : 1, true);
  return i < 0 ? fail("#N/A") : i + 1;
});

/** ROW and COLUMN: of the formula's own cell, or of a reference; a range of more than one gives an array in SUMPRODUCT only. */
function place(run, args, inArray, col) {
  if (!args.length || args[0] === null) {
    const at = col ? run.ctx.c : run.ctx.r;
    if (typeof at !== "number") throw new Unsupported("ROW or COLUMN without the formula's cell (ctx.r, ctx.c)");
    return at + 1;
  }
  const ref = run.ref(args[0]);
  const n = col ? ref.w : ref.h;
  const first = (col ? ref.c0 : ref.r0) + 1;
  if (n === 1) return first;
  if (!inArray || n > 100000) throw new Unsupported(`${col ? "COLUMN" : "ROW"} of more than one ${col ? "column" : "row"} outside SUMPRODUCT`);
  const list = Array.from({ length: n }, (_, i) => first + i);
  return new Arr(col ? [list] : list.map((x) => [x]));
}
def("ROW", 0, 1, function (args, inArray) {
  return place(this, args, inArray, false);
});
def("COLUMN", 0, 1, function (args, inArray) {
  return place(this, args, inArray, true);
});
def("ROWS COLUMNS", 1, 1, function ([n], _, name) {
  const v = this.value(n);
  if (isErr(v)) fail(v.error);
  if (v instanceof Ref) return name === "ROWS" ? v.h : v.w;
  if (v instanceof Arr) return name === "ROWS" ? v.rows.length : v.rows[0].length;
  return 1;
});

// -- dates --

const date1904Of = (run) => run.ctx.date1904 === true;

def("DATE", 3, 3, function (args) {
  let y = this.int(args[0]);
  const m = this.int(args[1]);
  const d = this.int(args[2]);
  if (y < 0 || y > 9999) fail("#NUM!");
  if (y < 1900) y += 1900;
  return serialOf(y, m, d, date1904Of(this));
});
for (const [name, key] of [
  ["YEAR", "y"],
  ["MONTH", "m"],
  ["DAY", "d"],
]) {
  def(name, 1, 1, function ([n]) {
    return partsOf(this.num(n), date1904Of(this))[key];
  });
}

/** WEEKDAY's return types: [the first day of the week (0 Sunday), the number it gets]. */
const WEEK = { 1: [0, 1], 2: [1, 1], 3: [1, 0], 11: [1, 1], 12: [2, 1], 13: [3, 1], 14: [4, 1], 15: [5, 1], 16: [6, 1], 17: [0, 1] };
def("WEEKDAY", 1, 2, function (args) {
  const x = this.num(args[0]);
  const type = args.length > 1 ? this.int(args[1]) : 1;
  const date1904 = date1904Of(this);
  if (x < 0 || x > LAST_DAY[date1904] + 1) fail("#NUM!");
  if (!WEEK[type]) fail("#NUM!");
  // Excel takes 1900-01-01 (serial 1) for a Sunday; from 1900-03-01 on that is the real weekday.
  const dow = (Math.floor(x) + (date1904 ? 1462 : 0) + 6) % 7;
  const [first, base] = WEEK[type];
  return ((dow - first + 7) % 7) + base;
});

/** EDATE and EOMONTH: months later (or earlier), on the same day (cut to the month's end) or on the month's last day. */
function monthsLater(run, args, end) {
  const date1904 = date1904Of(run);
  const start = run.num(args[0]);
  const months = Math.trunc(run.num(args[1]));
  if (beforeMarch1900(start, date1904)) throw new Unsupported("EDATE or EOMONTH from a day before 1900-03-01");
  const p = partsOf(start, date1904);
  const total = p.y * 12 + (p.m - 1) + months;
  const y = Math.floor(total / 12);
  const m = total - y * 12 + 1;
  if (y < 1900 || y > 9999) fail("#NUM!");
  const last = daysIn(y, m);
  const serial = serialOf(y, m, end ? last : Math.min(p.d, last), date1904);
  if (beforeMarch1900(serial, date1904)) throw new Unsupported("EDATE or EOMONTH to a day before 1900-03-01");
  return serial;
}
def("EDATE", 2, 2, function (args) {
  return monthsLater(this, args, false);
});
def("EOMONTH", 2, 2, function (args) {
  return monthsLater(this, args, true);
});

/** TODAY is ctx.today; NOW is Unsupported (the time of day Excel would store is not known). */
def("TODAY", 0, 0, function () {
  if (typeof this.ctx.today !== "number") throw new Unsupported("TODAY without ctx.today");
  return this.ctx.today;
});
def("DAYS", 2, 2, function (args) {
  return Math.trunc(this.num(args[0])) - Math.trunc(this.num(args[1]));
});

/** DATEDIF with "Y", "M", "D" and "YM"; "MD" and "YD" (whose results Excel itself gets odd) are Unsupported. */
def("DATEDIF", 3, 3, function (args) {
  const date1904 = date1904Of(this);
  const a = Math.floor(this.num(args[0]));
  const b = Math.floor(this.num(args[1]));
  const unit = this.str(args[2]).toUpperCase();
  if (a > b) fail("#NUM!");
  if (unit === "D") return b - a;
  if (unit === "MD" || unit === "YD") throw new Unsupported(`DATEDIF with "${unit}"`);
  if (unit !== "Y" && unit !== "M" && unit !== "YM") fail("#NUM!");
  if (beforeMarch1900(a, date1904)) throw new Unsupported("DATEDIF from a day before 1900-03-01");
  const p = partsOf(a, date1904);
  const q = partsOf(b, date1904);
  const months = (q.y - p.y) * 12 + (q.m - p.m) - (q.d < p.d ? 1 : 0);
  return unit === "M" ? months : unit === "Y" ? Math.floor(months / 12) : months % 12;
});

// -- conditional aggregates --

/**
 * The cells of same-shaped ranges where every criterion holds: {hits
 * ([row, column] offsets in the used part), past (how many cells beyond
 * every sheet's used part match, all empty), h, w (the used part)}.
 * `also`: other ranges that must have the same shape (the sum range).
 */
function matching(run, pairs, also = []) {
  const refs = [...pairs.map((p) => p[0]), ...also];
  const { h, w } = refs[0];
  if (refs.some((x) => x.h !== h || x.w !== w)) fail("#VALUE!");
  const used = refs.map((x) => run.used(x));
  const uh = Math.max(...used.map((u) => u.h));
  const uw = Math.max(...used.map((u) => u.w));
  const grids = pairs.map(([ref]) => run.grid(ref, uh, uw));
  const hits = [];
  for (let r = 0; r < uh; r++) {
    for (let c = 0; c < uw; c++) if (pairs.every(([, test], k) => test(grids[k][r][c]))) hits.push([r, c]);
  }
  const rest = h * w - uh * uw;
  const past = rest > 0 && pairs.every(([, test]) => test(null)) ? rest : 0;
  return { hits, past, h: uh, w: uw };
}

/** The numbers of a range at the matching cells (text, TRUE/FALSE and empty cells left out; an error is the result). */
function numbersAt(run, ref, m) {
  const g = run.grid(ref, m.h, m.w);
  const out = [];
  for (const [r, c] of m.hits) {
    const x = g[r][c];
    if (isErr(x)) fail(x.error);
    if (typeof x === "number") out.push(x);
  }
  return out;
}

/** The (range, criterion) pairs of SUMIFS and the like, from args[from] on. */
function pairsOf(run, args, from) {
  if ((args.length - from) % 2) throw new Unsupported("a range without its criterion");
  const pairs = [];
  for (let i = from; i < args.length; i += 2) pairs.push([run.ref(args[i]), criterion(run.arg(args[i + 1]))]);
  return pairs;
}

/** SUMIF's and AVERAGEIF's own range: as big as the criteria range, from its own top-left cell. */
function sameSize(run, n, like) {
  if (n === undefined || n === null) return like;
  const s = run.ref(n);
  return new Ref(s.sheet, s.r0, s.c0, Math.min(s.r0 + like.h - 1, MAX_ROWS - 1), Math.min(s.c0 + like.w - 1, MAX_COLS - 1));
}

const average = (xs) => (xs.length ? sumOf(xs) / xs.length : fail("#DIV/0!"));

def("SUMIF", 2, 3, function (args) {
  const range = this.ref(args[0]);
  const pairs = [[range, criterion(this.arg(args[1]))]];
  const target = sameSize(this, args[2], range);
  const xs = numbersAt(this, target, matching(this, pairs, [target]));
  return xs.length ? sumOf(xs) : 0;
});
def("AVERAGEIF", 2, 3, function (args) {
  const range = this.ref(args[0]);
  const pairs = [[range, criterion(this.arg(args[1]))]];
  const target = sameSize(this, args[2], range);
  return average(numbersAt(this, target, matching(this, pairs, [target])));
});
def("COUNTIF", 2, 2, function (args) {
  const m = matching(this, [[this.ref(args[0]), criterion(this.arg(args[1]))]]);
  return m.hits.length + m.past;
});
def("COUNTIFS", 2, MANY, function (args) {
  const m = matching(this, pairsOf(this, args, 0));
  return m.hits.length + m.past;
});
const IFS_OF = {
  SUMIFS: (xs) => (xs.length ? sumOf(xs) : 0),
  AVERAGEIFS: average,
  MAXIFS: (xs) => (xs.length ? Math.max(...xs) : 0),
  MINIFS: (xs) => (xs.length ? Math.min(...xs) : 0),
};
for (const [name, f] of Object.entries(IFS_OF)) {
  def(name, 3, MANY, function (args) {
    const target = this.ref(args[0]);
    const pairs = pairsOf(this, args, 1);
    return f(numbersAt(this, target, matching(this, pairs, [target])));
  });
}

/** The functions this works out (upper case, as a formula names them without _xlfn.). */
export const FUNCTIONS = new Set(Object.keys(FNS));
