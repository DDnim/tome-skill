// Excel's number formats: how a cell's value shows (numbers, dates and
// times, percents, text), as far as a sheet to read needs. Colors,
// conditions and fills are dropped; the locale's own words (month names)
// are English, its eras Japanese.

/** The formats a file names by number only (Japanese Excel's for the dates of 27–36 and 50–58). */
export const BUILTIN = {
  0: "General",
  1: "0",
  2: "0.00",
  3: "#,##0",
  4: "#,##0.00",
  5: "#,##0;-#,##0",
  6: "#,##0;[Red]-#,##0",
  7: "#,##0.00;-#,##0.00",
  8: "#,##0.00;[Red]-#,##0.00",
  9: "0%",
  10: "0.00%",
  11: "0.00E+00",
  12: "# ?/?",
  13: "# ??/??",
  14: "yyyy/m/d",
  15: "d-mmm-yy",
  16: "d-mmm",
  17: "mmm-yy",
  18: "h:mm AM/PM",
  19: "h:mm:ss AM/PM",
  20: "h:mm",
  21: "h:mm:ss",
  22: "yyyy/m/d h:mm",
  27: '[$-411]ge.m.d',
  28: '[$-411]ggge"年"m"月"d"日"',
  29: '[$-411]ggge"年"m"月"d"日"',
  30: "m/d/yy",
  31: 'yyyy"年"m"月"d"日"',
  32: 'h"時"mm"分"',
  33: 'h"時"mm"分"ss"秒"',
  34: 'yyyy"年"m"月"',
  35: 'm"月"d"日"',
  36: '[$-411]ge.m.d',
  37: "#,##0 ;(#,##0)",
  38: "#,##0 ;[Red](#,##0)",
  39: "#,##0.00;(#,##0.00)",
  40: "#,##0.00;[Red](#,##0.00)",
  45: "mm:ss",
  46: "[h]:mm:ss",
  47: "mmss.0",
  48: "##0.0E+0",
  49: "@",
  50: '[$-411]ge.m.d',
  51: '[$-411]ggge"年"m"月"d"日"',
  52: 'yyyy"年"m"月"',
  53: 'm"月"d"日"',
  54: '[$-411]ggge"年"m"月"d"日"',
  55: 'yyyy"年"m"月"',
  56: 'm"月"d"日"',
  57: '[$-411]ge.m.d',
  58: '[$-411]ggge"年"m"月"d"日"',
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAYS_JA = ["日", "月", "火", "水", "木", "金", "土"];

/** A format's sections (positive; negative; zero; text), split at the `;` outside quotes and brackets. */
function sections(code) {
  const out = [];
  let cur = "";
  let quoted = false;
  let bracket = false;
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (quoted) {
      cur += ch;
      if (ch === '"') quoted = false;
    } else if (ch === "\\") {
      cur += ch + (code[i + 1] ?? "");
      i++;
    } else if (ch === '"') {
      quoted = true;
      cur += ch;
    } else if (ch === ";" && !bracket) {
      out.push(cur);
      cur = "";
    } else {
      if (ch === "[") bracket = true;
      if (ch === "]") bracket = false;
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

const DATE_LETTERS = /[ymdhsgea]/i;

/** A section as tokens: literal text, digit places, and the parts of a date. */
function tokens(sec) {
  const out = [];
  let i = 0;
  let cond = null;
  while (i < sec.length) {
    const ch = sec[i];
    const rest = sec.slice(i);
    if (ch === '"') {
      const j = sec.indexOf('"', i + 1);
      out.push({ k: "lit", s: sec.slice(i + 1, j < 0 ? undefined : j) });
      i = j < 0 ? sec.length : j + 1;
    } else if (ch === "\\") {
      out.push({ k: "lit", s: sec[i + 1] ?? "" });
      i += 2;
    } else if (ch === "_") {
      out.push({ k: "lit", s: " " });
      i += 2;
    } else if (ch === "*") {
      i += 2;
    } else if (ch === "[") {
      const j = sec.indexOf("]", i);
      const inner = sec.slice(i + 1, j < 0 ? undefined : j);
      i = j < 0 ? sec.length : j + 1;
      if (/^(h+|m+|s+)$/i.test(inner)) out.push({ k: "elapsed", s: inner.toLowerCase() });
      else if (inner.startsWith("$")) {
        const sym = inner.slice(1).split("-")[0];
        if (sym) out.push({ k: "lit", s: sym });
      } else if (/^[<>=]/.test(inner)) cond = inner;
      // a color, [DBNum1] and the like: dropped
    } else if (/^General/i.test(rest)) {
      out.push({ k: "general" });
      i += 7;
    } else if (/^(AM\/PM|A\/P|上午\/下午)/i.test(rest)) {
      const m = rest.match(/^(AM\/PM|A\/P|上午\/下午)/i)[0];
      out.push({ k: "ampm", s: m });
      i += m.length;
    } else if ((ch === "E" || ch === "e") && (sec[i + 1] === "+" || sec[i + 1] === "-")) {
      out.push({ k: "exp", s: sec[i + 1] });
      i += 2;
    } else if (DATE_LETTERS.test(ch)) {
      let j = i;
      while (j < sec.length && sec[j].toLowerCase() === ch.toLowerCase()) j++;
      const run = sec.slice(i, j).toLowerCase();
      // `a` alone, `b`: not a date part
      if (run[0] === "a" && run.length < 3) out.push({ k: "lit", s: sec.slice(i, j) });
      else out.push({ k: "date", s: run });
      i = j;
    } else if (ch === "0" || ch === "#" || ch === "?") {
      out.push({ k: "ph", s: ch });
      i++;
    } else if (ch === ".") {
      out.push({ k: "dot" });
      i++;
    } else if (ch === ",") {
      out.push({ k: "comma" });
      i++;
    } else if (ch === "%") {
      out.push({ k: "pct" });
      i++;
    } else if (ch === "@") {
      out.push({ k: "at" });
      i++;
    } else if (ch === "/" && out.some((t) => t.k === "ph") && /[0-9#?]/.test(sec[i + 1] ?? "")) {
      out.push({ k: "frac" });
      i++;
    } else {
      out.push({ k: "lit", s: ch });
      i++;
    }
  }
  // `m` is minutes after an hour or before a second, else the month.
  const parts = out.filter((t) => t.k === "date" || t.k === "elapsed");
  for (let n = 0; n < parts.length; n++) {
    const t = parts[n];
    if (t.k !== "date" || t.s[0] !== "m" || t.s.length > 2) continue;
    const prev = parts[n - 1];
    const next = parts[n + 1];
    if ((prev && /^h/.test(prev.s)) || (next && /^s/.test(next.s))) t.s = t.s === "m" ? "M" : "MM";
  }
  return { toks: out, cond };
}

const compiled = new Map();
function compile(code) {
  let c = compiled.get(code);
  if (c) return c;
  const secs = sections(code).map((s) => {
    const { toks, cond } = tokens(s);
    const date = toks.some((t) => t.k === "date" || t.k === "elapsed" || t.k === "ampm");
    return { toks, cond, date, text: toks.some((t) => t.k === "at") };
  });
  c = { secs, date: secs[0]?.date === true, text: secs.length === 1 && secs[0].text && !secs[0].toks.some((t) => t.k === "ph") };
  if (compiled.size > 2000) compiled.clear();
  compiled.set(code, c);
  return c;
}

/** Whether numbers in this format show as dates or times. */
export function isDateFormat(code) {
  return typeof code === "string" && code !== "" && compile(code).date;
}

/** A number as Excel's General shows it: up to ten or so digits. */
export function general(v) {
  if (!Number.isFinite(v)) return String(v);
  if (v === 0) return "0";
  const a = Math.abs(v);
  if (Number.isInteger(v) && a < 1e11) return String(v);
  const exp = () => {
    const [m, e] = v.toExponential(5).split("e");
    const n = Number(e);
    return `${m.replace(/\.?0+$/, "")}E${n < 0 ? "-" : "+"}${String(Math.abs(n)).padStart(2, "0")}`;
  };
  if (a >= 1e11 || a < 1e-9) return exp();
  const digits = Math.max(1, 10 - Math.max(0, Math.floor(Math.log10(a)) + 1));
  const s = String(Number(v.toFixed(Math.min(digits, 15))));
  return s.includes("e") ? exp() : s;
}

/** Rounds half away from zero at `dec` places, as the decimal digits say (not the binary ones). */
function roundTo(v, dec) {
  const a = Math.abs(v);
  const r = Number(Math.round(Number(`${a.toPrecision(15)}e${dec}`)) + `e-${dec}`);
  return Number.isFinite(r) ? r : a;
}

const group = (s) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

function formatNumber(v, toks, negativeSign) {
  let x = v;
  const pcts = toks.filter((t) => t.k === "pct").length;
  x *= 100 ** pcts;
  const expAt = toks.findIndex((t) => t.k === "exp");
  const body = expAt === -1 ? toks : toks.slice(0, expAt);
  const dotAt = body.findIndex((t) => t.k === "dot");
  const intEnd = dotAt === -1 ? body.length : dotAt;
  const intPh = [];
  const decPh = [];
  body.forEach((t, i) => t.k === "ph" && (i < intEnd ? intPh : decPh).push(i));
  // Commas: between digit places they group; right after the last one each divides by 1000.
  let grouping = false;
  let scale = 0;
  if (intPh.length) {
    const lastInt = intPh[intPh.length - 1];
    for (let i = intPh[0]; i < lastInt; i++) if (body[i].k === "comma") grouping = true;
    for (let i = lastInt + 1; i < intEnd && body[i].k === "comma"; i++) scale++;
  }
  x /= 1000 ** scale;
  if (toks.some((t) => t.k === "frac")) return (negativeSign && v < 0 ? "-" : "") + general(Math.abs(x));
  const dec = decPh.length;
  const minDec = decPh.filter((i) => body[i].s === "0").length;
  let expStr = "";
  let a = Math.abs(x);
  if (expAt !== -1) {
    const expPh = toks.slice(expAt + 1).filter((t) => t.k === "ph");
    let e = a === 0 ? 0 : Math.floor(Math.log10(a));
    const step = intPh.length > 1 && intPh.some((i) => body[i].s === "#") ? intPh.length : 1;
    if (step > 1) e = Math.floor(e / step) * step;
    a = a === 0 ? 0 : a / 10 ** e;
    if (roundTo(a, dec) >= 10 ** Math.max(1, step)) {
      a /= 10 ** step;
      e += step;
    }
    expStr = "E" + (e < 0 ? "-" : toks[expAt].s === "+" ? "+" : "") + String(Math.abs(e)).padStart(expPh.length, "0");
  }
  const rounded = roundTo(a, dec);
  let [ip, dp = ""] = rounded.toFixed(dec).split(".");
  // Decimals: '#' drops trailing zeros down to the '0' places, '?' shows them as spaces.
  if (dec > minDec) {
    let keep = dp.length;
    while (keep > minDec && dp[keep - 1] === "0") keep--;
    const tail = decPh.slice(keep).map((i) => (body[i].s === "?" ? " " : "")).join("");
    dp = dp.slice(0, keep) + tail;
  }
  const minInt = intPh.filter((i) => body[i].s === "0").length;
  if (ip === "0" && minInt === 0) ip = "";
  ip = ip.padStart(minInt, "0");
  // Literal text between the digit places of the integer ("000-0000"): filled from the right.
  const between = intPh.length > 1 && body.slice(intPh[0], intPh[intPh.length - 1]).some((t) => t.k === "lit");
  const out = [];
  let digits = ip;
  if (between && !grouping) {
    const fill = new Map();
    let rest = digits;
    for (let n = intPh.length - 1; n >= 0; n--) {
      const ph = body[intPh[n]].s;
      const d = rest.slice(-1);
      rest = rest.slice(0, -1);
      fill.set(intPh[n], d || (ph === "0" ? "0" : ph === "?" ? " " : ""));
    }
    fill.set(intPh[0], rest + fill.get(intPh[0]));
    digits = null;
    body.forEach((t, i) => {
      if (t.k === "ph" && i < intEnd) out.push(fill.get(i));
      else if (t.k === "lit") out.push(t.s);
      else if (t.k === "dot") out.push(dp === "" && dec === 0 ? "" : ".");
      else if (t.k === "ph" && i === decPh[0]) out.push(dp);
      else if (t.k === "pct") out.push("%");
    });
  } else {
    if (grouping) digits = group(digits);
    let placed = false;
    let decPlaced = false;
    body.forEach((t, i) => {
      if (t.k === "ph" && i < intEnd) {
        if (!placed) out.push(digits);
        placed = true;
      } else if (t.k === "lit") out.push(t.s);
      else if (t.k === "general") out.push(general(a));
      else if (t.k === "dot") {
        if (!placed) out.push(digits), (placed = true);
        out.push(".");
      } else if (t.k === "ph") {
        if (!decPlaced) out.push(dp);
        decPlaced = true;
      } else if (t.k === "pct") out.push("%");
    });
    if (!placed && !body.some((t) => t.k === "general") && intPh.length + decPh.length > 0) out.unshift(digits);
  }
  if (expAt !== -1) {
    out.push(expStr);
    for (const t of toks.slice(expAt + 1)) if (t.k === "lit") out.push(t.s);
  }
  let s = out.join("");
  const zero = rounded === 0 && !/[1-9]/.test(s);
  if (negativeSign && v < 0 && !zero) s = "-" + s;
  return s;
}

/** The parts of a serial date, rounded to the second, or to `digits` places of a second. */
function dateParts(serial, date1904, digits) {
  let n = serial;
  if (!date1904 && n < 60) n += 1;
  const base = date1904 ? 24107 : 25569;
  const step = 10 ** (3 - Math.min(3, digits));
  const ms = Math.round(Math.round((n - base) * 86400000) / step) * step;
  const d = new Date(ms);
  const p = { d, y: d.getUTCFullYear(), mo: d.getUTCMonth(), day: d.getUTCDate(), wd: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), ms: d.getUTCMilliseconds() };
  // Excel's 1900-02-29, a day that never was (kept for Lotus 1-2-3): serial 60.
  if (!date1904 && Math.floor(serial) === 60) Object.assign(p, { mo: 1, day: 29, wd: 3 });
  return p;
}

let eraFmt = null;
function era(d) {
  try {
    eraFmt ??= new Intl.DateTimeFormat("ja-JP-u-ca-japanese", { era: "long", year: "numeric", timeZone: "UTC" });
    const parts = eraFmt.formatToParts(d);
    return { name: parts.find((p) => p.type === "era")?.value ?? "", year: Number(parts.find((p) => p.type === "year")?.value) || d.getUTCFullYear() };
  } catch {
    return { name: "", year: d.getUTCFullYear() };
  }
}
const ERA_INITIAL = { 明治: "M", 大正: "T", 昭和: "S", 平成: "H", 令和: "R" };

function formatDate(v, toks, date1904) {
  if (v < 0 || v > 2958465) return general(v);
  const frac = toks.find((t, i) => t.k === "dot" && toks[i + 1]?.k === "ph" && toks.slice(0, i).some((x) => x.k === "date" && /^s/.test(x.s)));
  const fracDigits = frac ? toks.slice(toks.indexOf(frac) + 1).findIndex((t) => t.k !== "ph") : 0;
  const digits = frac ? (fracDigits === -1 ? toks.length - toks.indexOf(frac) - 1 : fracDigits) : 0;
  const p = dateParts(v, date1904, digits);
  const ampm = toks.some((t) => t.k === "ampm");
  const pad = (n, w) => String(n).padStart(w, "0");
  const out = [];
  let skip = 0;
  toks.forEach((t, i) => {
    if (skip > 0) return void skip--;
    if (t.k === "lit") return void out.push(t.s);
    if (t.k === "elapsed") {
      const total = v * 86400;
      const n = t.s[0] === "h" ? Math.floor(total / 3600) : t.s[0] === "m" ? Math.floor(total / 60) : Math.round(total);
      return void out.push(pad(n, t.s.length));
    }
    if (t.k === "ampm") {
      const pm = p.h >= 12;
      if (/^上午/.test(t.s)) out.push(pm ? "下午" : "上午");
      else if (/^a\/p$/i.test(t.s)) out.push(pm ? (t.s[0] === "a" ? "p" : "P") : t.s[0]);
      else out.push(pm ? "PM" : "AM");
      return;
    }
    if (t === frac) {
      out.push("." + pad(Math.floor(p.ms / 10 ** (3 - Math.min(3, digits))), Math.min(3, digits)).padEnd(digits, "0"));
      skip = digits;
      return;
    }
    if (t.k === "dot") return void out.push(".");
    if (t.k === "comma") return void out.push(",");
    if (t.k === "ph") return void out.push(t.s === "0" ? "0" : "");
    if (t.k !== "date") return;
    const s = t.s;
    const h12 = p.h % 12 === 0 ? 12 : p.h % 12;
    if (s[0] === "y") out.push(s.length <= 2 ? pad(p.y % 100, 2) : String(p.y));
    else if (s === "m" || s === "mm") out.push(s === "m" ? String(p.mo + 1) : pad(p.mo + 1, 2));
    else if (s === "mmm") out.push(MONTHS[p.mo].slice(0, 3));
    else if (s === "mmmmm") out.push(MONTHS[p.mo][0]);
    else if (s[0] === "m") out.push(MONTHS[p.mo]);
    else if (s === "M" || s === "MM") out.push(s === "M" ? String(p.mi) : pad(p.mi, 2));
    else if (s === "d" || s === "dd") out.push(s === "d" ? String(p.day) : pad(p.day, 2));
    else if (s === "ddd") out.push(DAYS[p.wd].slice(0, 3));
    else if (s[0] === "d") out.push(DAYS[p.wd]);
    else if (s[0] === "h") out.push(s.length === 1 ? String(ampm ? h12 : p.h) : pad(ampm ? h12 : p.h, 2));
    else if (s[0] === "s") out.push(s.length === 1 ? String(p.s) : pad(p.s, 2));
    else if (s[0] === "a") out.push(s.length === 3 ? DAYS_JA[p.wd] : DAYS_JA[p.wd] + "曜日");
    else if (s[0] === "g") {
      const e = era(p.d);
      out.push(s.length === 1 ? (ERA_INITIAL[e.name] ?? e.name.slice(0, 1)) : s.length === 2 ? e.name.slice(0, 1) : e.name);
    } else if (s[0] === "e") {
      const y = era(p.d).year;
      out.push(s.length >= 2 ? pad(y, 2) : String(y));
    }
  });
  return out.join("");
}

/** How a value shows in a cell of that format. `v`: a number, a string, a boolean. */
export function formatValue(v, code, date1904 = false) {
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  const c = compile(typeof code === "string" && code ? code : "General");
  if (typeof v === "string") {
    const sec = c.secs.length >= 4 ? c.secs[3] : c.secs.length === 1 && c.secs[0].text ? c.secs[0] : null;
    if (!sec) return v;
    return sec.toks.map((t) => (t.k === "at" ? v : t.k === "lit" ? t.s : "")).join("");
  }
  if (!Number.isFinite(v)) return String(v);
  const secs = c.secs;
  // Which section: conditions when written, else positive; negative; zero.
  let sec = secs[0];
  let sign = true;
  if (secs.some((s) => s.cond)) {
    const ok = (s) => {
      const m = /^([<>=]=?|<>)(-?[\d.]+)$/.exec(s.cond ?? "");
      if (!m) return false;
      const n = Number(m[2]);
      return { "<": v < n, "<=": v <= n, ">": v > n, ">=": v >= n, "=": v === n, "<>": v !== n }[m[1]] ?? false;
    };
    sec = secs.find(ok) ?? secs.find((s, i) => !s.cond && i < 3) ?? secs[0];
  } else if (v < 0 && secs.length >= 2 && secs[1].toks.length) {
    sec = secs[1];
    sign = false;
  } else if (v === 0 && secs.length >= 3 && secs[2].toks.length) sec = secs[2];
  const x = sign ? v : Math.abs(v);
  if (sec.date) return formatDate(x, sec.toks, date1904);
  if (sec.toks.length === 0 || (sec.toks.length === 1 && sec.toks[0].k === "general")) return general(x);
  if (sec.toks.every((t) => t.k === "lit" || t.k === "at")) return sec.toks.map((t) => (t.k === "lit" ? t.s : general(x))).join("");
  return formatNumber(sign ? x : -Math.abs(x), sec.toks, sign);
}
