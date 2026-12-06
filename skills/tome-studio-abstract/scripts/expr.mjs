// The rules of a studio's checks: a small language of expressions, read
// and worked out here, never run as code. A rule is asked of one thing
// (`each`) or of the whole work, and says yes where something is wrong.
//
//   状态 = '确认' and count(incoming(证据.支持)) < 2
//   price < sku.成本
//   prev(price) != null and abs(price / prev(price) - 1) > 0.15
//   empty(收) and max(章节, 序号) - 埋.序号 >= 6
//
// Names: a field of the thing (a link field gives the thing, or things,
// it points at; `a.b` reads b on them), `name`, `title`, `kind`, `body`.
// Literals: numbers, 'text' or "text", true, false, null. Operators: = (==)
// != (<>) < <= > >= + - * / and or not (&& || !), parentheses. Functions:
// see FUNCTIONS. No dependencies: Node 20+, and the page reads it too.

export class ExprError extends Error {}

const OPS = ["<=", ">=", "!=", "<>", "==", "&&", "||", "=", "<", ">", "+", "-", "*", "/", "(", ")", ",", ".", "!"];
const WORDS = { and: "&&", or: "||", not: "!" };

/** The pieces of an expression: [{t: "num"|"str"|"id"|"op", v}]. */
function tokens(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === "'" || c === '"') {
      let j = i + 1;
      let s = "";
      for (; j < src.length && src[j] !== c; j++) s += src[j] === "\\" && j + 1 < src.length ? src[++j] : src[j];
      if (j >= src.length) throw new ExprError(`text not closed: ${src.slice(i)}`);
      out.push({ t: "str", v: s });
      i = j + 1;
      continue;
    }
    if (/[0-9]/.test(c)) {
      const m = /^[0-9]+(\.[0-9]+)?/.exec(src.slice(i));
      out.push({ t: "num", v: Number(m[0]) });
      i += m[0].length;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (op) {
      out.push({ t: "op", v: op === "==" ? "=" : op === "<>" ? "!=" : op });
      i += op.length;
      continue;
    }
    // A name: letters (Chinese, Japanese… too), digits and _, up to a space, an operator or a quote.
    let j = i;
    while (j < src.length && !/[\s'"]/.test(src[j]) && !OPS.some((o) => src.startsWith(o, j))) j++;
    const word = src.slice(i, j);
    const bad = /[^\p{L}\p{N}\p{M}_]/u.exec(word);
    if (bad) throw new ExprError(`"${bad[0]}" cannot be in a rule (at "${word}")`);
    if (Object.hasOwn(WORDS, word.toLowerCase())) out.push({ t: "op", v: WORDS[word.toLowerCase()] });
    else out.push({ t: "id", v: word });
    i = j;
  }
  return out;
}

const BINARY = { "||": 1, "&&": 2, "=": 3, "!=": 3, "<": 4, "<=": 4, ">": 4, ">=": 4, "+": 5, "-": 5, "*": 6, "/": 6 };

/**
 * An expression as a tree: {num}, {str}, {lit} (true/false/null), {path:
 * [names]}, {call, args}, {op, a, b}, {not}, {neg}.
 */
export function parse(src) {
  if (typeof src !== "string" || !src.trim()) throw new ExprError("the rule is empty");
  const ts = tokens(src);
  let i = 0;
  const peek = () => ts[i];
  const isOp = (v) => peek()?.t === "op" && peek().v === v;
  const expect = (v) => {
    if (!isOp(v)) throw new ExprError(`expected ${v} at ${at()}`);
    i++;
  };
  const at = () => (i < ts.length ? `"${ts.slice(i, i + 3).map((x) => x.v).join(" ")}"` : "the end");
  function primary() {
    const x = peek();
    if (!x) throw new ExprError("the rule ends too soon");
    if (x.t === "num") return i++, { num: x.v };
    if (x.t === "str") return i++, { str: x.v };
    if (x.t === "op" && x.v === "(") {
      i++;
      const e = expr(0);
      expect(")");
      return e;
    }
    if (x.t === "op" && x.v === "!") return i++, { not: unary() };
    if (x.t === "op" && x.v === "-") return i++, { neg: unary() };
    if (x.t !== "id") throw new ExprError(`unexpected ${x.v} at ${at()}`);
    i++;
    const low = x.v.toLowerCase();
    if (low === "true" || low === "false") return { lit: low === "true" };
    if (low === "null") return { lit: null };
    if (isOp("(")) {
      i++;
      const args = [];
      if (!isOp(")")) {
        for (;;) {
          args.push(expr(0));
          if (isOp(",")) i++;
          else break;
        }
      }
      expect(")");
      if (!Object.hasOwn(FUNCTIONS, low)) throw new ExprError(`no function ${x.v}() (there are: ${Object.keys(FUNCTIONS).join(", ")})`);
      return { call: low, args };
    }
    const path = [x.v];
    while (isOp(".")) {
      i++;
      const n = peek();
      if (n?.t !== "id") throw new ExprError(`a name after "." at ${at()}`);
      path.push(n.v);
      i++;
    }
    return { path };
  }
  function unary() {
    return primary();
  }
  function expr(min) {
    let a = unary();
    for (;;) {
      const x = peek();
      const p = x?.t === "op" && Object.hasOwn(BINARY, x.v) ? BINARY[x.v] : undefined;
      if (p === undefined || p <= min) break;
      i++;
      a = { op: x.v, a, b: expr(p) };
    }
    return a;
  }
  const tree = expr(0);
  if (i < ts.length) throw new ExprError(`unexpected ${at()}`);
  return tree;
}

/**
 * What a rule reads, to check it against the grammar: [{ctx, path}] (a
 * path read of a thing of kind `ctx`; null: of the work; "?": of things
 * whose kind is not known here), [{kind}] (a kind a function counts),
 * [{incoming: [kind, field]}]. `kinds`: the kinds of things there are.
 */
export function reads(tree, ctx = null, kinds = new Set(), out = []) {
  if (!tree || typeof tree !== "object") return out;
  if (tree.path) out.push({ ctx, path: tree.path });
  if (tree.call) {
    const f = FUNCTIONS[tree.call];
    const first = tree.args[0];
    const kind = f.kindArg === 0 && first?.path?.length === 1 && kinds.has(first.path[0]) ? first.path[0] : null;
    tree.args.forEach((a, k) => {
      if (f.kindArg === 0 && k === 0) {
        if (kind) out.push({ kind });
        else reads(a, ctx, kinds, out);
      } else if (f.kindArg === 0) reads(a, kind ?? "?", kinds, out);
      else if (tree.call === "incoming") out.push({ incoming: a.path ?? null, ctx });
      else if (tree.call === "prev") out.push({ ctx, path: a.path ?? [] });
      else reads(a, ctx, kinds, out);
    });
    return out;
  }
  for (const k of ["a", "b", "not", "neg"]) if (tree[k]) reads(tree[k], ctx, kinds, out);
  return out;
}

// ---- working it out ----

const isThing = (v) => v !== null && typeof v === "object" && !Array.isArray(v) && typeof v.id === "string" && v.kind !== undefined;
const flat = (v) => (Array.isArray(v) ? v.flatMap(flat) : [v]);
const num = (v) => {
  if (typeof v === "number") return v;
  if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) return Number(v);
  return null;
};
const empty = (v) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
const DAY = 86400000;
const timeOf = (v) => {
  if (typeof v !== "string") return null;
  const t = Date.parse(v.length === 10 ? v + "T00:00:00Z" : v.replace(" ", "T"));
  return Number.isNaN(t) ? null : t;
};

function same(a, b) {
  if (Array.isArray(a)) return a.some((x) => same(x, b));
  if (isThing(a)) a = a.name;
  if (isThing(b)) b = b.name;
  if (a === null || a === undefined || b === null || b === undefined) return (a ?? null) === (b ?? null);
  const x = num(a);
  const y = num(b);
  if (x !== null && y !== null) return x === y;
  return String(a) === String(b);
}

function order(a, b) {
  const x = num(a);
  const y = num(b);
  if (x !== null && y !== null) return x - y;
  if (a === null || a === undefined || b === null || b === undefined) return null;
  const s = String(isThing(a) ? a.name : a);
  const t = String(isThing(b) ? b.name : b);
  return s < t ? -1 : s > t ? 1 : 0;
}

/**
 * What the functions do. kindArg: the argument that names a kind of thing
 * (count(假设, …)); the arguments after it are asked of each of its things.
 */
export const FUNCTIONS = {
  empty: { run: (env, [x]) => empty(env.value(x)) },
  count: {
    kindArg: 0,
    run: (env, [k, cond]) => env.over(k, cond).length,
  },
  sum: { kindArg: 0, run: (env, [k, e, cond]) => env.over(k, cond).reduce((s, t) => s + (num(env.valueOf(t, e)) ?? 0), 0) },
  max: { kindArg: 0, run: (env, [k, e, cond]) => pick(env, k, e, cond, (a, b) => a > b) },
  min: { kindArg: 0, run: (env, [k, e, cond]) => pick(env, k, e, cond, (a, b) => a < b) },
  incoming: { run: (env, [ref]) => env.incoming(ref) },
  prev: { run: (env, [x]) => env.prev(x) },
  abs: { run: (env, [x]) => (num(env.value(x)) === null ? null : Math.abs(num(env.value(x)))) },
  len: {
    run: (env, [x]) => {
      const v = env.value(x);
      return Array.isArray(v) ? v.length : v === null || v === undefined ? 0 : String(isThing(v) ? v.name : v).length;
    },
  },
  days: {
    run: (env, [a, b]) => {
      const x = timeOf(env.value(a));
      const y = b === undefined ? Date.now() : timeOf(env.value(b));
      return x === null || y === null ? null : (y - x) / DAY;
    },
  },
  contains: {
    run: (env, [a, b]) => {
      const v = env.value(a);
      const w = env.value(b);
      if (Array.isArray(v)) return v.some((x) => same(x, w));
      return v === null || v === undefined || w === null || w === undefined ? false : String(v).includes(String(w));
    },
  },
};

function pick(env, k, e, cond, better) {
  let best = null;
  for (const t of env.over(k, cond)) {
    const v = num(env.valueOf(t, e));
    if (v !== null && (best === null || better(v, best))) best = v;
  }
  return best;
}

/**
 * Works a rule out for one thing (null: for the whole work). `world`:
 * {things: [thing], kinds: Set of the kinds' names, byId: Map, field(thing, name): its value (a link:
 * things), incoming(thing, kind, field): the things of that kind whose
 * field points at it, prev(thing, field): that field on the row before}.
 */
export function evaluate(tree, thing, world) {
  /** The things count/sum/max/min go over: of a kind (count(假设)), or a list a value gives (count(incoming(证据.支持))). */
  const overOf = (t) => (k, cond) => {
    const kind = k?.path?.length === 1 && world.kinds?.has(k.path[0]) ? k.path[0] : null;
    const list = kind ? world.things.filter((u) => u.kind === kind && !u.proposed) : flat(run(k, t)).filter((x) => x !== null && x !== undefined);
    return cond === undefined ? list : list.filter((u) => truthy(run(cond, u)));
  };
  /** What a function gets, asked of the thing `t`. */
  const envOf = (t) => ({
    value: (x) => run(x, t),
    valueOf: (u, x) => run(x, u),
    over: overOf(t),
    incoming: (ref) => (t && ref?.path?.length === 2 ? world.incoming(t, ref.path[0], ref.path[1]) : []),
    prev: (x) => (t && x?.path ? world.prev(t, x.path[0]) : null),
  });
  function read(t, name) {
    if (!t) return null;
    if (Array.isArray(t)) return t.map((x) => read(x, name)).flat();
    if (!isThing(t)) return null;
    return world.field(t, name);
  }
  function run(e, t) {
    if ("num" in e) return e.num;
    if ("str" in e) return e.str;
    if ("lit" in e) return e.lit;
    if (e.path) {
      let v = read(t, e.path[0]);
      for (const n of e.path.slice(1)) v = read(v, n);
      return v ?? null;
    }
    if (e.call) return FUNCTIONS[e.call].run(envOf(t), e.args);
    if (e.not) return !truthy(run(e.not, t));
    if (e.neg) {
      const v = num(run(e.neg, t));
      return v === null ? null : -v;
    }
    const a = run(e.a, t);
    if (e.op === "&&") return truthy(a) && truthy(run(e.b, t));
    if (e.op === "||") return truthy(a) || truthy(run(e.b, t));
    const b = run(e.b, t);
    if (e.op === "=") return same(a, b);
    if (e.op === "!=") return !same(a, b);
    if (["<", "<=", ">", ">="].includes(e.op)) {
      const o = order(a, b);
      if (o === null) return false;
      return { "<": o < 0, "<=": o <= 0, ">": o > 0, ">=": o >= 0 }[e.op];
    }
    const x = num(a);
    const y = num(b);
    if (x === null || y === null) return null;
    if (e.op === "+") return x + y;
    if (e.op === "-") return x - y;
    if (e.op === "*") return x * y;
    if (e.op === "/") return y === 0 ? null : x / y;
    throw new ExprError(`no operator ${e.op}`);
  }
  return run(tree, thing);
}

export function truthy(v) {
  if (Array.isArray(v)) return v.length > 0;
  return v !== null && v !== undefined && v !== false && v !== 0 && v !== "";
}

/** A message with `{name}` / `{字段}` / `{a.b}` read from the thing. */
export function fill(template, thing, world) {
  return String(template ?? "").replace(/\{([^{}]+)\}/g, (all, src) => {
    try {
      const v = evaluate(parse(src), thing, world);
      const show = (x) => (isThing(x) ? x.title || x.name : typeof x === "number" ? String(Math.round(x * 100) / 100) : String(x ?? ""));
      return Array.isArray(v) ? flat(v).map(show).join("、") : show(v);
    } catch {
      return all;
    }
  });
}
