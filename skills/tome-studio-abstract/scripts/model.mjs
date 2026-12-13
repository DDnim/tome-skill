// A studio's grammar (studio.json) and a work read with it: the things in
// the work's files, the links between them, the checks worked out. Plain
// files only: one Markdown file per thing (its YAML front matter is its
// fields), the rows of a CSV table, or files with a note of the same name
// beside them. No dependencies: Node 20+.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ExprError, evaluate, fill, parse, reads, truthy } from "./expr.mjs";

export const VIEW_TYPES = ["graph", "timeline", "board", "table", "doc"];
const SOURCES = ["folder", "table", "files"];
const SCALARS = ["text", "number", "date", "time", "bool", "list"];
const MAX_FILE = 8 * 1024 * 1024;
const MAX_ROWS = 20000;

// ---- the grammar ----

/** A field's type as written: {type, options?, to?, many?}, or null when it cannot be read. */
export function fieldType(v) {
  if (Array.isArray(v)) return v.length && v.every((x) => typeof x === "string" && x) ? { type: "option", options: v } : null;
  if (typeof v !== "string") return null;
  const m = /^→\s*(.+?)(\[\])?$/.exec(v.trim());
  if (m) return { type: "link", to: m[1].trim(), many: Boolean(m[2]) };
  return SCALARS.includes(v) ? { type: v } : null;
}

const plainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * What is wrong with a grammar: ["things.假设.fields.解释: …"], empty when
 * none. `dir`: the studio's folder (a move's script and the SKILL.md
 * sections its moves need are looked for there).
 */
export function checkGrammar(g, dir = null) {
  const out = [];
  const bad = (where, what) => out.push(`${where}: ${what}`);
  if (!plainObject(g)) return ["studio.json: not a JSON object"];
  if (typeof g.name !== "string" || !/^tome-[a-z0-9][a-z0-9-]*$/.test(g.name)) bad("name", 'a name like "tome-novel" (lowercase, starts with tome-)');
  if (g.title !== undefined && typeof g.title !== "string") bad("title", "text");
  if (g.port !== undefined && !(Number.isInteger(g.port) && g.port > 1024 && g.port < 65536)) bad("port", "a port number");
  const known = new Set(["name", "title", "description", "port", "things", "links", "views", "checks", "moves", "outputs"]);
  for (const k of Object.keys(g)) if (!known.has(k)) bad(k, `not part of the grammar (it has: ${[...known].join(", ")})`);
  const kinds = plainObject(g.things) ? g.things : {};
  if (!plainObject(g.things) || Object.keys(kinds).length === 0) bad("things", "at least one kind of thing: {\"<kind>\": {\"folder\": …, \"fields\": {…}}}");
  const fieldsOf = (k) => (plainObject(kinds[k]?.fields) ? kinds[k].fields : {});
  const hasField = (k, f) => f in fieldsOf(k) || ["name", "title", "kind", "body"].includes(f) || (links.some((l) => l.from === k && l.field === f));
  const links = Array.isArray(g.links) ? g.links.filter(plainObject) : [];
  for (const [k, t] of Object.entries(kinds)) {
    const w = `things.${k}`;
    if (!plainObject(t)) {
      bad(w, "an object");
      continue;
    }
    const src = SOURCES.filter((s) => t[s] !== undefined);
    if (src.length !== 1) bad(w, `exactly one source: "folder" (one Markdown file per thing), "table" (the rows of a CSV file) or "files" (files with a note beside them); it has ${src.length ? src.join(" and ") : "none"}`);
    for (const s of src) if (typeof t[s] !== "string" || !safeRel(t[s].replace(/\*/g, "x"))) bad(`${w}.${s}`, "a path inside the work (no .., not absolute)");
    if (t.key !== undefined && !(t.table !== undefined && Array.isArray(t.key) && t.key.length && t.key.every((x) => typeof x === "string"))) bad(`${w}.key`, 'only a table has one: the columns that name a row, ["sku", "date"]');
    if (t.match !== undefined && !(t.files !== undefined && typeof t.match === "string")) bad(`${w}.match`, 'only files has one: "*.png"');
    if (t.fields !== undefined && !plainObject(t.fields)) bad(`${w}.fields`, 'an object: {"状态": ["待查", "确认"], "解释": "→现象"}');
    for (const [f, v] of Object.entries(fieldsOf(k))) {
      const ft = fieldType(v);
      if (!ft) bad(`${w}.fields.${f}`, `${JSON.stringify(v)} is not a type: text, number, date, time, bool, list, ["a", "b"] (one of), "→<kind>" or "→<kind>[]" (a link)`);
      else if (ft.type === "link" && !kinds[ft.to]) bad(`${w}.fields.${f}`, `"→${ft.to}" names no kind of thing (there are: ${Object.keys(kinds).join(", ")})`);
    }
    if (t.title !== undefined && !(typeof t.title === "string" && t.title in fieldsOf(k))) bad(`${w}.title`, "a field of its own that names it");
    if (t.sort !== undefined && !(typeof t.sort === "string" && hasField(k, t.sort))) bad(`${w}.sort`, "a field of its own to order them by");
  }
  if (g.links !== undefined && !Array.isArray(g.links)) bad("links", "a list");
  const linkIds = new Set();
  (Array.isArray(g.links) ? g.links : []).forEach((l, i) => {
    const w = `links[${i}]${l?.id ? ` (${l.id})` : ""}`;
    if (!plainObject(l)) return bad(w, "an object");
    if (typeof l.id !== "string" || !l.id) bad(w, "an id");
    else if (linkIds.has(l.id)) bad(w, "an id used twice");
    else linkIds.add(l.id);
    if (!kinds[l.from]) bad(`${w}.from`, `names no kind of thing`);
    if (!kinds[l.to]) bad(`${w}.to`, `names no kind of thing`);
    if (typeof l.field !== "string" || !l.field) bad(`${w}.field`, "the field of `from` that holds the links");
    else {
      const ft = fieldType(fieldsOf(l.from)[l.field]);
      if (ft && (ft.type !== "link" || ft.to !== l.to)) bad(`${w}.field`, `${l.from}.${l.field} is not a link to ${l.to}`);
    }
    if (l.style !== undefined && !["good", "bad", "dashed", "plain"].includes(l.style)) bad(`${w}.style`, "good, bad, dashed or plain");
  });
  const kindList = (w, v, { one = false } = {}) => {
    if (!Array.isArray(v) || v.length === 0 || !v.every((k) => typeof k === "string")) return bad(w, "a list of kinds of things");
    for (const k of v) if (!kinds[k]) bad(w, `"${k}" names no kind of thing`);
    if (one && v.length !== 1) bad(w, "one kind");
  };
  const viewIds = new Set();
  if (!Array.isArray(g.views) || g.views.length === 0) bad("views", `at least one view: {"id": …, "type": ${VIEW_TYPES.join(" | ")}, "things": […]}`);
  (Array.isArray(g.views) ? g.views : []).forEach((v, i) => {
    const w = `views[${i}]${v?.id ? ` (${v.id})` : ""}`;
    if (!plainObject(v)) return bad(w, "an object");
    if (typeof v.id !== "string" || !v.id) bad(w, "an id");
    else if (viewIds.has(v.id)) bad(w, "an id used twice");
    else viewIds.add(v.id);
    if (!VIEW_TYPES.includes(v.type)) return bad(`${w}.type`, `one of ${VIEW_TYPES.join(", ")}`);
    if (v.type === "doc" && v.file !== undefined) {
      if (typeof v.file !== "string" || !safeRel(v.file)) bad(`${w}.file`, "a path inside the work");
    } else kindList(`${w}.things`, v.things, { one: v.type === "table" });
    const own = Array.isArray(v.things) ? v.things.filter((k) => kinds[k]) : [];
    const anyField = (f) => own.some((k) => hasField(k, f) || (typeof f === "string" && f.includes(".") && hasField(k, f.split(".")[0])));
    if (v.type === "graph" && v.links !== undefined) {
      if (!Array.isArray(v.links)) bad(`${w}.links`, "a list of link ids");
      else for (const l of v.links) if (!linkIds.has(l)) bad(`${w}.links`, `"${l}" is not a link's id`);
    }
    if (v.type === "timeline") {
      if (typeof v.at !== "string" || !anyField(v.at)) bad(`${w}.at`, 'the field that says when (a date, a time or a number; "章节.序号" reads it through a link)');
      if (v.lanes !== undefined && v.lanes !== "kind" && !(typeof v.lanes === "string" && anyField(v.lanes))) bad(`${w}.lanes`, '"kind" or a field');
      if (v.links !== undefined && !(Array.isArray(v.links) && v.links.every((l) => linkIds.has(l)))) bad(`${w}.links`, "a list of link ids");
      if (v.spans !== undefined && !Array.isArray(v.spans)) bad(`${w}.spans`, "a list of spans");
      (Array.isArray(v.spans) ? v.spans : []).forEach((sp, j) => {
        const ws = `${w}.spans[${j}]`;
        if (!plainObject(sp)) return bad(ws, "an object");
        if (typeof sp.things !== "string" || !kinds[sp.things]) return bad(`${ws}.things`, "one kind of thing, drawn as bars");
        const has = (f) => typeof f === "string" && (hasField(sp.things, f) || (f.includes(".") && hasField(sp.things, f.split(".")[0])));
        if (!has(sp.from)) bad(`${ws}.from`, `the field of ${sp.things} where a bar starts (like "埋.序号")`);
        if (sp.to !== undefined && !has(sp.to)) bad(`${ws}.to`, `the field of ${sp.things} where a bar ends; left empty the bar stays open`);
        for (const key of ["lane", "open"]) if (sp[key] !== undefined && typeof sp[key] !== "string") bad(`${ws}.${key}`, "a text");
      });
    }
    if (v.type === "board") {
      const ft = own.map((k) => fieldType(fieldsOf(k)[v.by])).find(Boolean);
      if (typeof v.by !== "string" || !ft || ft.type !== "option") bad(`${w}.by`, "a field that is one of some options: its columns");
    }
    for (const key of ["color", "show", "columns"]) {
      if (v[key] === undefined) continue;
      const list = Array.isArray(v[key]) ? v[key] : [v[key]];
      for (const f of list) if (typeof f !== "string" || !anyField(f)) bad(`${w}.${key}`, `"${f}" is not a field of ${own.join(", ")}`);
    }
  });
  const checkIds = new Set();
  if (g.checks !== undefined && !Array.isArray(g.checks)) bad("checks", "a list");
  (Array.isArray(g.checks) ? g.checks : []).forEach((c, i) => {
    const w = `checks[${i}]${c?.id ? ` (${c.id})` : ""}`;
    if (!plainObject(c)) return bad(w, "an object");
    if (typeof c.id !== "string" || !c.id) bad(w, "an id");
    else if (checkIds.has(c.id)) bad(w, "an id used twice");
    else checkIds.add(c.id);
    if ((c.rule === undefined) === (c.ask === undefined)) return bad(w, '"rule" (worked out here) or "ask" (handed to the agent), one of them');
    if (c.each !== undefined && !kinds[c.each]) bad(`${w}.each`, "names no kind of thing");
    if (c.level !== undefined && !["warn", "bad"].includes(c.level)) bad(`${w}.level`, "warn or bad");
    if (c.ask !== undefined) {
      if (typeof c.ask !== "string" || !c.ask.trim()) bad(`${w}.ask`, "the question for the agent");
      return;
    }
    if (typeof c.say !== "string" || !c.say) bad(`${w}.say`, 'what the page says when the rule finds something: "{name} 没连到任何假设"');
    let tree;
    try {
      tree = parse(c.rule);
    } catch (e) {
      return bad(`${w}.rule`, e instanceof ExprError ? e.message : String(e));
    }
    for (const r of reads(tree, c.each ?? null, new Set(Object.keys(kinds)))) {
      if ("kind" in r) {
        continue;
      } else if ("incoming" in r) {
        const [k, f] = r.incoming ?? [];
        if (!kinds[k] || !hasField(k, f)) bad(`${w}.rule`, 'incoming(<kind>.<field>): the things of that kind whose field points here');
      } else if (r.ctx === "?") continue;
      else if (r.ctx === null) bad(`${w}.rule`, `"${r.path.join(".")}" reads a thing, but the rule has no "each"`);
      else if (!hasField(r.ctx, r.path[0])) bad(`${w}.rule`, `"${r.path[0]}" is not a field of ${r.ctx}`);
    }
  });
  const skill = dir ? readText(path.join(dir, "SKILL.md")) : null;
  if (dir && skill === null) bad("SKILL.md", "a studio has one beside studio.json: when to use it, and a section for each move the agent does");
  const moveIds = new Set();
  if (g.moves !== undefined && !Array.isArray(g.moves)) bad("moves", "a list");
  (Array.isArray(g.moves) ? g.moves : []).forEach((m, i) => {
    const w = `moves[${i}]${m?.id ? ` (${m.id})` : ""}`;
    if (!plainObject(m)) return bad(w, "an object");
    if (typeof m.id !== "string" || !m.id) bad(w, "an id");
    else if (moveIds.has(m.id)) bad(w, "an id used twice");
    else moveIds.add(m.id);
    if (m.on !== undefined && !kinds[m.on]) bad(`${w}.on`, "names no kind of thing (the thing the move is done on)");
    if (m.run !== undefined) {
      if (typeof m.run !== "string" || !safeRel(m.run)) bad(`${w}.run`, "a script of the studio, by its path in the studio's folder");
      else if (dir && !fs.existsSync(path.join(dir, m.run))) bad(`${w}.run`, `${m.run} is not in the studio's folder`);
      if (m.args !== undefined && !(Array.isArray(m.args) && m.args.every((a) => typeof a === "string"))) bad(`${w}.args`, "a list of text");
      if (m.timeout !== undefined && !(Number.isFinite(m.timeout) && m.timeout > 0 && m.timeout <= 3600)) bad(`${w}.timeout`, "seconds, at most 3600");
    } else if (skill !== null && typeof m.id === "string" && !new RegExp(`^#{2,3} .*${m.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "m").test(skill)) {
      bad(w, `SKILL.md has no section on it ("## 动作：${m.id}"): the agent does the move as that section says`);
    }
  });
  if (g.outputs !== undefined && !Array.isArray(g.outputs)) bad("outputs", "a list");
  (Array.isArray(g.outputs) ? g.outputs : []).forEach((o, i) => {
    const w = `outputs[${i}]`;
    if (!plainObject(o) || typeof o.id !== "string" || typeof o.file !== "string" || !safeRel(o.file)) bad(w, '{"id": "报告", "file": "报告.md"} (a path inside the work)');
  });
  return out;
}

/** A path that stays inside the folder it is read from. */
export function safeRel(p) {
  if (typeof p !== "string" || !p || p.includes("\0") || path.isAbsolute(p) || p.includes("\\")) return false;
  return p.split("/").every((s) => s && s !== ".." && s !== ".");
}

function readText(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

/** The grammar of the studio in `dir` (its studio.json), with what is wrong with it: {grammar, problems}. */
export function loadGrammar(dir) {
  const text = readText(path.join(dir, "studio.json"));
  if (text === null) return { grammar: null, problems: [`no studio.json in ${dir}`] };
  let g;
  try {
    g = JSON.parse(text);
  } catch (e) {
    return { grammar: null, problems: [`studio.json: ${e.message}`] };
  }
  return { grammar: g, problems: checkGrammar(g, dir) };
}

// ---- YAML front matter (the part of YAML that notes use) ----

function scalar(raw) {
  const s = raw.trim();
  if (s === "" || s === "~" || s === "null") return null;
  if (s === "true" || s === "false") return s === "true";
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    try {
      return JSON.parse(s);
    } catch {
      return s.slice(1, -1);
    }
  }
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) return s.slice(1, -1).replace(/''/g, "'");
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  // A link written bare ([[林雪]]) is a link, not a list in a list.
  if (/^\[\[[^\]]*\]\]$/.test(s)) return s;
  if (s.startsWith("[") && s.endsWith("]")) return splitFlow(s.slice(1, -1)).map(scalar);
  return s.replace(/\s+#.*$/, "");
}

/** The items of a flow list `a, "b, c", [[d]]`. */
function splitFlow(s) {
  const out = [];
  let cur = "";
  let q = null;
  let depth = 0;
  for (const c of s) {
    if (q) {
      cur += c;
      if (c === q) q = null;
    } else if (c === '"' || c === "'") {
      q = c;
      cur += c;
    } else if (c === "[") {
      depth++;
      cur += c;
    } else if (c === "]") {
      depth--;
      cur += c;
    } else if (c === "," && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

/** The fields in YAML front matter (keys, scalars, lists, a block of text, one level of map). */
export function parseYaml(text) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out = {};
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || /^\s*#/.test(line) || /^\s/.test(line)) continue;
    const m = /^("[^"]*"|'[^']*'|[^:]+?):(?:\s+(.*)|\s*)$/.exec(line);
    if (!m) continue;
    const key = m[1].replace(/^["']|["']$/g, "").trim();
    const rest = m[2] ?? "";
    if (/^[|>][+-]?\s*$/.test(rest)) {
      const block = [];
      while (i + 1 < lines.length && (/^\s/.test(lines[i + 1]) || !lines[i + 1].trim())) block.push(lines[++i].replace(/^\s{2}/, ""));
      out[key] = rest.startsWith("|") ? block.join("\n").replace(/\n+$/, "") : block.map((l) => l.trim()).join(" ").trim();
      continue;
    }
    if (rest.trim() !== "") {
      out[key] = scalar(rest);
      continue;
    }
    // The lines under it: a list (- x) or a map (k: v).
    const under = [];
    while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || /^-\s/.test(lines[i + 1]) || !lines[i + 1].trim())) {
      if (!lines[i + 1].trim()) {
        i++;
        continue;
      }
      under.push(lines[++i]);
    }
    if (under.length === 0) out[key] = null;
    else if (under.every((l) => /^\s*-(\s|$)/.test(l))) out[key] = under.map((l) => scalar(l.replace(/^\s*-\s?/, "")));
    else {
      const map = {};
      for (const l of under) {
        const mm = /^\s*([^:]+?):\s*(.*)$/.exec(l);
        if (mm) map[mm[1].replace(/^["']|["']$/g, "").trim()] = scalar(mm[2]);
      }
      out[key] = map;
    }
  }
  return out;
}

/** A note's front matter and body: {fields, body, bodyLine (the line the body starts at, from 1)}. */
export function splitNote(text) {
  const t = text.replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---[ \t]*(\n|$)/.exec(t);
  if (!m) return { fields: {}, body: t, bodyLine: 1 };
  let fields = {};
  try {
    fields = parseYaml(m[1]);
  } catch {
    fields = {};
  }
  return { fields, body: t.slice(m[0].length), bodyLine: 1 + (m[0].match(/\n/g) || []).length };
}

// ---- CSV ----

/** The rows of a CSV text: [[cell]]. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let q = false;
  const t = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.length > 1 || r[0] !== "");
}

// ---- a work ----

/** A link as written in a field ("[[沈砚]] 师父", "[[人物/沈砚|师父]]", "沈砚"): {name, label}. */
export function readLink(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s) return null;
  const m = /^\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]\s*(.*)$/.exec(s);
  if (m) {
    const name = m[1].trim().split("/").pop().replace(/\.md$/i, "");
    return { name, label: (m[3] || "").trim() || null };
  }
  return { name: s, label: null };
}

function typed(ft, raw) {
  if (raw === undefined || raw === null || raw === "") return ft?.type === "link" && ft.many ? [] : ft?.type === "list" ? [] : null;
  if (!ft) return raw;
  if (ft.type === "number") {
    const n = typeof raw === "number" ? raw : Number(String(raw).trim());
    return Number.isFinite(n) ? n : String(raw);
  }
  if (ft.type === "bool") return raw === true || raw === "true" || raw === "yes" || raw === "是";
  if (ft.type === "list") return Array.isArray(raw) ? raw.map(String) : String(raw).split(/[,，、]\s*/).filter(Boolean);
  if (ft.type === "link") {
    const split = (s) => (s.includes("[[") ? s.match(/\[\[[^\]]+\]\][^,，[]*/g) ?? [] : s.split(/[,，、]/)).map((x) => x.trim());
    const list = (Array.isArray(raw) ? raw : ft.many ? split(String(raw)) : [raw]).filter((x) => x !== null && x !== "");
    return ft.many ? list.map(String) : String(list[0] ?? "") || null;
  }
  if (ft.type === "date" || ft.type === "time") return raw instanceof Date ? raw.toISOString() : String(raw);
  return Array.isArray(raw) ? raw.map(String).join(", ") : String(raw);
}

/** Files under a folder of the work, as paths relative to the work (no hidden ones). */
function walk(root, rel, { depth = 6, max = 5000 } = {}) {
  const out = [];
  const go = (r, d) => {
    if (d > depth || out.length >= max) return;
    let ents = [];
    try {
      ents = fs.readdirSync(path.join(root, r), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of ents.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      if (e.name.startsWith(".") || e.name === "node_modules") continue;
      const p = r ? `${r}/${e.name}` : e.name;
      if (e.isDirectory()) go(p, d + 1);
      else if (e.isFile()) out.push(p);
    }
  };
  go(rel, 0);
  return out;
}

/** The files a table names: one path, or a `*` in its last part. */
function tableFiles(work, pattern) {
  if (!pattern.includes("*")) return fs.existsSync(path.join(work, pattern)) ? [pattern] : [];
  const dir = path.posix.dirname(pattern);
  const re = new RegExp("^" + path.posix.basename(pattern).split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*") + "$");
  return walk(work, dir === "." ? "" : dir, { depth: 0 }).filter((f) => re.test(path.posix.basename(f)));
}

const globRe = (g) => new RegExp("^" + g.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$", "i");

export const hashOf = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex").slice(0, 16);

/**
 * The things of a work. `extra`: more files laid over it (the proposals
 * waiting to be taken: [{rel, abs, turn}]), read as things that are not
 * written yet. Returns {things, problems}.
 */
export function readThings(grammar, work, extra = []) {
  const things = [];
  const problems = [];
  const over = new Map(extra.map((x) => [x.rel, x]));
  const read = (rel) => {
    const abs = over.get(rel)?.abs ?? path.join(work, rel);
    const st = fs.statSync(abs, { throwIfNoEntry: false });
    if (!st?.isFile()) return null;
    if (st.size > MAX_FILE) {
      problems.push({ path: rel, problem: "too large to read" });
      return null;
    }
    return fs.readFileSync(abs, "utf8");
  };
  const listed = (folder, test) => {
    const here = walk(work, folder).filter(test);
    const more = extra.map((x) => x.rel).filter((r) => (folder ? r.startsWith(folder + "/") : true) && test(r) && !here.includes(r));
    return [...here, ...more];
  };
  for (const [kind, t] of Object.entries(grammar.things ?? {})) {
    const fields = t.fields ?? {};
    const types = Object.fromEntries(Object.entries(fields).map(([f, v]) => [f, fieldType(v)]));
    const make = (base) => {
      const values = {};
      for (const [f, ft] of Object.entries(types)) values[f] = typed(ft, base.raw[f]);
      // Fields written but not in the grammar are kept as they are.
      for (const [f, v] of Object.entries(base.raw)) if (!(f in values)) values[f] = v;
      const title = t.title && values[t.title] ? String(values[t.title]) : base.name;
      const proposed = over.get(base.path)?.turn ?? null;
      things.push({ ...base, kind, title, values, proposed, raw: undefined });
    };
    if (t.folder !== undefined) {
      for (const rel of listed(t.folder, (r) => /\.md$/i.test(r))) {
        const text = read(rel);
        if (text === null) continue;
        const note = splitNote(text);
        make({ id: rel, path: rel, name: path.posix.basename(rel).replace(/\.md$/i, ""), raw: note.fields, body: note.body, bodyLine: note.bodyLine, rev: hashOf(text) });
      }
    } else if (t.table !== undefined) {
      const files = [...new Set([...tableFiles(work, t.table), ...extra.map((x) => x.rel).filter((r) => tableFiles(work, t.table).includes(r) || globRe(t.table).test(r))])];
      for (const rel of files) {
        const text = read(rel);
        if (text === null) continue;
        const rows = parseCsv(text);
        const head = (rows.shift() ?? []).map((h) => h.trim());
        if (rows.length > MAX_ROWS) problems.push({ path: rel, problem: `only the first ${MAX_ROWS} rows are read` });
        const seen = new Set();
        rows.slice(0, MAX_ROWS).forEach((r, i) => {
          const raw = Object.fromEntries(head.map((h, k) => [h, r[k] ?? ""]));
          const key = t.key ? t.key.map((k) => raw[k] ?? "").join(" · ") : String(i + 1);
          let id = `${rel}#${key}`;
          if (seen.has(id)) {
            problems.push({ path: rel, line: i + 2, problem: `the row's key (${key}) is used twice` });
            id = `${rel}#${key}~${i + 1}`;
          }
          seen.add(id);
          make({ id, path: rel, row: i + 2, name: key, raw, body: "", bodyLine: 0 });
        });
      }
    } else if (t.files !== undefined) {
      const test = t.match ? globRe(t.match) : (r) => !/\.md$/i.test(r);
      const match = (r) => (t.match ? test.test(path.posix.basename(r)) : test(r));
      for (const rel of listed(t.files, match)) {
        const stem = rel.replace(/\.[^./]+$/, "");
        const side = `${stem}.md`;
        const text = read(side);
        const note = text === null ? { fields: {}, body: "", bodyLine: 0 } : splitNote(text);
        const st = fs.statSync(over.get(rel)?.abs ?? path.join(work, rel), { throwIfNoEntry: false });
        make({ id: rel, path: rel, note: text === null ? null : side, name: path.posix.basename(rel), raw: note.fields, body: note.body, bodyLine: note.bodyLine, size: st?.size ?? 0 });
      }
    }
  }
  return { things, problems };
}

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * A work read with its grammar: {things, edges, problems, checks}. Links
 * become edges; a link that names nothing, or a value not among a field's
 * options, is a problem; each rule is worked out.
 */
export function readWork(grammar, work, extra = []) {
  const { things, problems } = readThings(grammar, work, extra);
  const byId = new Map(things.map((t) => [t.id, t]));
  const byName = new Map();
  for (const t of things) {
    for (const n of new Set([t.name, t.title])) {
      const k = `${t.kind}\u0000${n}`;
      if (!byName.has(k) || (byName.get(k).proposed && !t.proposed)) byName.set(k, t);
    }
  }
  const kinds = grammar.things ?? {};
  const linkDefs = Array.isArray(grammar.links) ? grammar.links : [];
  const edges = [];
  for (const t of things) {
    const types = Object.fromEntries(Object.entries(kinds[t.kind]?.fields ?? {}).map(([f, v]) => [f, fieldType(v)]));
    // A link given only in "links" is a link field too.
    for (const l of linkDefs) if (l.from === t.kind && !types[l.field]) types[l.field] = { type: "link", to: l.to, many: true };
    t.links = [];
    for (const [f, ft] of Object.entries(types)) {
      if (ft?.type === "option") {
        const v = t.values[f];
        if (v !== null && v !== undefined && v !== "" && !ft.options.includes(String(v))) problems.push({ thing: t.id, field: f, problem: `"${v}" is not one of ${ft.options.join(" / ")}` });
      }
      if (ft?.type !== "link") continue;
      if (!(f in t.values) || !Array.isArray(t.values[f]) && ft.many) t.values[f] = typed(ft, t.values[f]);
      const list = ft.many ? t.values[f] ?? [] : t.values[f] ? [t.values[f]] : [];
      for (const v of list) {
        const ref = readLink(v);
        if (!ref) continue;
        const to = byName.get(`${ft.to}\u0000${ref.name}`);
        if (!to) {
          problems.push({ thing: t.id, field: f, problem: `"${ref.name}" is no ${ft.to}` });
          continue;
        }
        const def = linkDefs.find((l) => l.from === t.kind && l.field === f);
        t.links.push({ field: f, to: to.id, label: ref.label });
        edges.push({ from: t.id, to: to.id, field: f, link: def?.id ?? `${t.kind}.${f}`, label: ref.label ?? def?.label ?? f, directed: def?.directed !== false, style: def?.style ?? "plain", proposed: Boolean(t.proposed || to.proposed) });
      }
    }
  }
  const world = worldOf(grammar, things, byId);
  const checks = [];
  for (const c of Array.isArray(grammar.checks) ? grammar.checks : []) {
    if (c.ask !== undefined) {
      checks.push({ id: c.id, ask: c.ask, level: c.level ?? "warn", on: c.each ?? null });
      continue;
    }
    let tree;
    try {
      tree = parse(c.rule);
    } catch (e) {
      checks.push({ id: c.id, rule: c.rule, level: c.level ?? "warn", error: e.message, hits: [] });
      continue;
    }
    const hits = [];
    try {
      if (c.each) {
        // Proposed things are checked too (before the person takes them), and their hits say so.
        for (const t of things) if (t.kind === c.each && truthy(evaluate(tree, t, world))) hits.push({ thing: t.id, say: fill(c.say, t, world), ...(t.proposed ? { proposed: t.proposed } : {}) });
      } else if (truthy(evaluate(tree, null, world))) hits.push({ thing: null, say: fill(c.say, null, world) });
      checks.push({ id: c.id, rule: c.rule, level: c.level ?? "warn", hits });
    } catch (e) {
      checks.push({ id: c.id, rule: c.rule, level: c.level ?? "warn", error: e.message, hits });
    }
  }
  return { things, edges, problems, checks };
}

/** What a rule reads a work through (see expr.mjs). */
function worldOf(grammar, things, byId) {
  const kinds = grammar.things ?? {};
  const incomingCache = new Map();
  const rowsCache = new Map();
  return {
    things,
    kinds: new Set(Object.keys(kinds)),
    byId,
    field(t, name) {
      if (name === "name") return t.name;
      if (name === "title") return t.title;
      if (name === "kind") return t.kind;
      if (name === "body") return t.body ?? "";
      const own = t.links?.filter((l) => l.field === name);
      const ft = fieldType(kinds[t.kind]?.fields?.[name]);
      const linkDef = (grammar.links ?? []).find((l) => l.from === t.kind && l.field === name);
      if (ft?.type === "link" || linkDef) {
        const got = (own ?? []).map((l) => byId.get(l.to)).filter(Boolean);
        return ft?.many === false ? got[0] ?? null : got;
      }
      return t.values && Object.hasOwn(t.values, name) ? t.values[name] ?? null : null;
    },
    incoming(t, kind, field) {
      const key = `${kind}\u0000${field}`;
      if (!incomingCache.has(key)) {
        const m = new Map();
        for (const u of things) if (u.kind === kind && !u.proposed) for (const l of u.links ?? []) if (l.field === field) m.set(l.to, [...(m.get(l.to) ?? []), u]);
        incomingCache.set(key, m);
      }
      return incomingCache.get(key).get(t.id) ?? [];
    },
    prev(t, field) {
      // The row before, of the same first key (sku), by the rest of the key (date).
      const def = kinds[t.kind];
      if (t.row === undefined || !def?.key?.length) return null;
      const group = String(t.values[def.key[0]] ?? "");
      const ck = `${t.kind}\u0000${t.path}\u0000${group}`;
      if (!rowsCache.has(ck)) {
        const rows = things.filter((u) => u.kind === t.kind && u.path === t.path && String(u.values[def.key[0]] ?? "") === group);
        rows.sort((a, b) => cmp(def.key.slice(1).map((k) => String(a.values[k] ?? "")).join("|"), def.key.slice(1).map((k) => String(b.values[k] ?? "")).join("|")));
        rowsCache.set(ck, rows);
      }
      const rows = rowsCache.get(ck);
      const i = rows.indexOf(t);
      return i > 0 ? rows[i - 1].values[field] ?? null : null;
    },
  };
}
