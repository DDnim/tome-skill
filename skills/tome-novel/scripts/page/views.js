// The views a studio's grammar picks from: graph, timeline, board, table,
// doc. Each draws the things of a work as HTML (and SVG) whose elements say
// what they are (data-thing, data-edge, data-field), so the page can point
// at them; none of them writes anything.
import { split } from "/doc.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Colors for kinds and options, the same family as the other tome skills. */
export const PALETTE = ["#2f6fd6", "#c9463d", "#2f7d5b", "#9a6512", "#7a5bbf", "#1f8a9e", "#b04a86", "#5d6b2f"];
const WASH = ["#eaf1fc", "#fbecea", "#e7f3ed", "#f8f0e0", "#f1edf9", "#e5f4f6", "#f8ebf3", "#eef0e4"];

/** What the views read a work through: the grammar, the things by id, what a field shows. */
export function world(data) {
  const byId = new Map(data.things.map((t) => [t.id, t]));
  const kinds = Object.keys(data.studio.things);
  const linkDefs = data.studio.links ?? [];
  const typeOf = (kind, field) => {
    const ft = data.studio.things[kind]?.fields?.[field];
    if (ft) return ft;
    const l = linkDefs.find((x) => x.from === kind && x.field === field);
    return l ? { type: "link", to: l.to, many: true } : null;
  };
  const w = {
    data,
    byId,
    kinds,
    typeOf,
    kindIndex: (k) => Math.max(0, kinds.indexOf(k)),
    name: (t) => (t ? t.title || t.name : ""),
    /** The things a link field of `t` points at: [{thing, label}]. */
    linked(t, field) {
      return (t.links ?? []).filter((l) => l.field === field).map((l) => ({ thing: byId.get(l.to), label: l.label })).filter((x) => x.thing);
    },
    /** A field's value, read through links when the path has dots ("章节.序号"). */
    valueAt(t, path) {
      const parts = path.split(".");
      let cur = [t];
      for (const [i, p] of parts.entries()) {
        const next = [];
        for (const x of cur) {
          if (!x) continue;
          if (p === "kind") next.push(x.kind);
          else if (p === "name") next.push(x.name);
          else if (p === "title") next.push(w.name(x));
          else if (typeOf(x.kind, p)?.type === "link") for (const l of w.linked(x, p)) next.push(i === parts.length - 1 ? l.thing : l.thing);
          else next.push(x.values?.[p]);
        }
        cur = next;
      }
      return cur.length <= 1 ? cur[0] ?? null : cur;
    },
    /** A field's value as the page shows it (HTML): links as chips that select what they name. */
    show(t, field, { chips = true } = {}) {
      const ft = typeOf(t.kind, field);
      if (ft?.type === "link") {
        const got = w.linked(t, field);
        if (!got.length) {
          const raw = t.values?.[field];
          const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
          return list.length ? `<span class="broken">${esc(list.join("、"))}</span>` : `<span class="dim">—</span>`;
        }
        return got.map((x) => (chips ? `<button class="chip-link" data-go="${esc(x.thing.id)}">${esc(w.name(x.thing))}${x.label ? `<i>${esc(x.label)}</i>` : ""}</button>` : esc(w.name(x.thing)) + (x.label ? `（${esc(x.label)}）` : ""))).join(chips ? "" : "、");
      }
      const v = t.values?.[field];
      if (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)) return `<span class="dim">—</span>`;
      if (ft?.type === "option") return `<span class="opt" style="--c:${PALETTE[ft.options.indexOf(String(v)) % PALETTE.length] ?? "#888"}">${esc(v)}</span>`;
      if (ft?.type === "bool") return v ? "✓" : `<span class="dim">✗</span>`;
      if (typeof v === "number") return esc(Math.round(v * 100) / 100);
      if (Array.isArray(v)) return esc(v.join("、"));
      if (typeof v === "object") return `<code>${esc(JSON.stringify(v))}</code>`;
      return esc(v);
    },
    /** A thing's color: by the view's `color` field (its option, or what it links to), else by its kind. */
    color(t, by) {
      if (by && by !== "kind") {
        const ft = typeOf(t.kind, by);
        const v = w.valueAt(t, by);
        if (ft?.type === "option" && v !== null) {
          const i = ft.options.indexOf(String(v));
          if (i >= 0) return i % PALETTE.length;
        }
        if (v && typeof v === "object" && !Array.isArray(v)) return hash(v.id) % PALETTE.length;
        if (v !== null && v !== undefined && !Array.isArray(v)) return hash(String(v)) % PALETTE.length;
      }
      return w.kindIndex(t.kind) % PALETTE.length;
    },
  };
  return w;
}

export function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The class a thing's element carries: proposed (dashed), changed (green), checked (a check found it). */
export function marks(t, ctx) {
  return [t.proposed ? "proposed" : "", ctx.changed.has(t.path) ? "changed" : "", ctx.flagged.has(t.id) ? "flagged" : ""].filter(Boolean).join(" ");
}

/** A view's things: those of its kinds (and, for a table opened from a doc's links, only the ones it names). */
const inView = (data, view) => data.things.filter((t) => (view.things ?? []).includes(t.kind) && (!view.ids || view.ids.includes(t.id)));

function legendOf(w, view, things) {
  if (view.color && view.color !== "kind") {
    const ft = things.map((t) => w.typeOf(t.kind, view.color)).find(Boolean);
    if (ft?.type === "option") return ft.options.map((o, i) => `<span class="lg"><i style="background:${PALETTE[i % PALETTE.length]}"></i>${esc(o)}</span>`).join("");
  }
  const kinds = [...new Set(things.map((t) => t.kind))];
  return kinds.length > 1 ? kinds.map((k) => `<span class="lg"><i style="background:${PALETTE[w.kindIndex(k) % PALETTE.length]}"></i>${esc(k)}</span>`).join("") : "";
}

// ---- graph ----

const nodeSize = (label) => ({ w: Math.max(84, Math.min(220, 26 + [...label].reduce((s, c) => s + (c.charCodeAt(0) > 255 ? 13 : 7.2), 0))), h: 42 });


/** Where the nodes go: kept positions, else a force layout from a seed of each id (the same every time). */
export function layoutGraph(nodes, edges, kept = {}) {
  const n = Math.max(1, nodes.length);
  // About 230 × 120 of room for each thing.
  const W = Math.max(760, Math.sqrt(n) * 250);
  const H = Math.max(440, Math.sqrt(n) * 130);
  const pos = new Map();
  nodes.forEach((node, i) => {
    const k = kept[node.id];
    if (k) pos.set(node.id, { x: k[0], y: k[1], fixed: true });
    else {
      const h = hash(node.id);
      const a = (i / n) * Math.PI * 2 + (h % 100) / 100;
      const r = 0.35 + (h % 30) / 100;
      pos.set(node.id, { x: W / 2 + Math.cos(a) * r * W, y: H / 2 + Math.sin(a) * r * H, fixed: false });
    }
  });
  const free = nodes.filter((x) => !pos.get(x.id).fixed);
  if (free.length) {
    const k = Math.sqrt((W * H) / n) * 0.75;
    let temp = W / 8;
    for (let it = 0; it < 400; it++) {
      const disp = new Map(nodes.map((x) => [x.id, { x: 0, y: 0 }]));
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = pos.get(nodes[i].id);
          const b = pos.get(nodes[j].id);
          // Things are wider than tall: distance counts y twice.
          const dx = a.x - b.x;
          const dy = (a.y - b.y) * 2;
          const d = Math.hypot(dx, dy) || 0.01;
          if (d > k * 3) continue;
          const f = (k * k) / d;
          const fx = (dx / d) * f;
          const fy = (dy / d) * f;
          disp.get(nodes[i].id).x += fx;
          disp.get(nodes[i].id).y += fy;
          disp.get(nodes[j].id).x -= fx;
          disp.get(nodes[j].id).y -= fy;
        }
      }
      for (const e of edges) {
        const a = pos.get(e.from);
        const b = pos.get(e.to);
        if (!a || !b || e.from === e.to) continue;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const f = (d * d) / k;
        disp.get(e.from).x -= (dx / d) * f;
        disp.get(e.from).y -= (dy / d) * f;
        disp.get(e.to).x += (dx / d) * f;
        disp.get(e.to).y += (dy / d) * f;
      }
      for (const x of nodes) {
        const p = pos.get(x.id);
        if (p.fixed) continue;
        const d = disp.get(x.id);
        // A pull to the middle keeps the parts that are not linked near.
        d.x += (W / 2 - p.x) * 0.08 * (k / 40);
        d.y += (H / 2 - p.y) * 0.16 * (k / 40);
        const len = Math.hypot(d.x, d.y) || 0.01;
        p.x += (d.x / len) * Math.min(len, temp);
        p.y += (d.y / len) * Math.min(len, temp);
      }
      temp = Math.max(1, temp * 0.985);
    }
  }
  // Then no two boxes lie on each other: push the free ones apart, mostly up and down.
  const size = new Map(nodes.map((x) => [x.id, nodeSize(x.title || x.name || "")]));
  for (let it = 0; it < 60; it++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = pos.get(nodes[i].id);
        const b = pos.get(nodes[j].id);
        if (a.fixed && b.fixed) continue;
        const sa = size.get(nodes[i].id);
        const sb = size.get(nodes[j].id);
        const ox = (sa.w + sb.w) / 2 + 12 - Math.abs(a.x - b.x);
        const oy = (sa.h + sb.h) / 2 + 10 - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        const [mx, my] = oy < ox ? [0, (a.y <= b.y ? -1 : 1) * oy] : [(a.x <= b.x ? -1 : 1) * ox, 0];
        const share = a.fixed || b.fixed ? 1 : 0.5;
        if (!a.fixed) {
          a.x += mx * share;
          a.y += my * share;
        }
        if (!b.fixed) {
          b.x -= mx * share;
          b.y -= my * share;
        }
      }
    }
    if (!moved) break;
  }
  return Object.fromEntries([...pos].map(([id, p]) => [id, [Math.round(p.x), Math.round(p.y)]]));
}

export function graphView(w, view, ctx) {
  const things = inView(w.data, view);
  const ids = new Set(things.map((t) => t.id));
  const edges = w.data.edges.filter((e) => ids.has(e.from) && ids.has(e.to) && (!view.links || view.links.includes(e.link)));
  const pos = ctx.positions ?? layoutGraph(things, edges, ctx.kept ?? {});
  const sizes = new Map(things.map((t) => [t.id, nodeSize(w.name(t))]));
  const xs = things.map((t) => pos[t.id]?.[0] ?? 0);
  const ys = things.map((t) => pos[t.id]?.[1] ?? 0);
  const pad = 70;
  let box = things.length ? [Math.min(...xs) - pad - 110, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + pad * 2 + 220, Math.max(...ys) - Math.min(...ys) + pad * 2] : [0, 0, 1000, 600];
  // A few things are not blown up to fill the stage: the box is at least about a screen of things at their own size.
  const [minW, minH] = [1000, 600];
  if (box[2] < minW) box = [box[0] - (minW - box[2]) / 2, box[1], minW, box[3]];
  if (box[3] < minH) box = [box[0], box[1] - (minH - box[3]) / 2, box[2], minH];
  box = box.map(Math.round);
  // Two lines between the same two things bend apart.
  const pairs = new Map();
  const edgeSvg = edges
    .map((e, i) => {
      const a = pos[e.from];
      const b = pos[e.to];
      if (!a || !b) return "";
      const key = [e.from, e.to].sort().join("\u0000");
      const n = pairs.get(key) ?? 0;
      pairs.set(key, n + 1);
      const bend = n === 0 ? 0 : (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 26;
      const mx = (a[0] + b[0]) / 2;
      const my = (a[1] + b[1]) / 2;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      const cx = mx - (dy / len) * bend;
      const cy = my + (dx / len) * bend;
      // The arrow stops at the box of the thing it points at.
      const sb = sizes.get(e.to) ?? { w: 80, h: 40 };
      const ex = b[0] - cx;
      const ey = b[1] - cy;
      const t = Math.min(sb.w / 2 / Math.abs(ex || 1e-6), sb.h / 2 / Math.abs(ey || 1e-6), 1);
      const end = [b[0] - ex * t, b[1] - ey * t];
      const cls = `edge ${e.style}${e.proposed ? " proposed" : ""}`;
      const label = e.label ? `<text class="elabel" x="${(a[0] + 2 * cx + end[0]) / 4}" y="${(a[1] + 2 * cy + end[1]) / 4 - 4}">${esc(e.label)}</text>` : "";
      return `<g class="${cls}" data-edge="${i}" role="button" tabindex="-1" aria-label="${esc(`${w.name(w.byId.get(e.from))} ${e.label} ${w.name(w.byId.get(e.to))}`)}"><path class="hit" d="M${a[0]},${a[1]} Q${cx},${cy} ${end[0]},${end[1]}"/><path class="line" d="M${a[0]},${a[1]} Q${cx},${cy} ${end[0]},${end[1]}"${e.directed ? ' marker-end="url(#arrow)"' : ""}/>${label}</g>`;
    })
    .join("");
  const nodeSvg = things
    .map((t) => {
      const [x, y] = pos[t.id] ?? [0, 0];
      const s = sizes.get(t.id);
      const c = w.color(t, view.color);
      const sub = view.color && view.color !== "kind" ? w.valueAt(t, view.color) : t.kind;
      const subText = sub && typeof sub === "object" && !Array.isArray(sub) ? w.name(sub) : Array.isArray(sub) ? "" : sub ?? "";
      return `<g class="node ${marks(t, ctx)}" data-thing="${esc(t.id)}" role="button" tabindex="0" aria-label="${esc(`${t.kind} ${w.name(t)}`)}" transform="translate(${x},${y})"><rect x="${-s.w / 2}" y="${-s.h / 2}" width="${s.w}" height="${s.h}" rx="8" style="fill:${WASH[c]};stroke:${PALETTE[c]}"/><text class="t" y="-3">${esc(w.name(t))}</text><text class="s" y="13">${esc(subText)}</text></g>`;
    })
    .join("");
  return {
    html: `<div class="graph-wrap"><div class="legend">${legendOf(w, view, things)}<span class="dim">${things.length} · ${edges.length}</span></div><svg class="graph" viewBox="${box.join(" ")}" data-box="${box.join(" ")}"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs><g class="edges">${edgeSvg}</g><g class="nodes">${nodeSvg}</g></svg></div>`,
    edges,
    positions: pos,
  };
}

// ---- timeline ----

const isDateLike = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);
const timeNum = (v) => {
  if (typeof v === "number") return v;
  if (isDateLike(v)) {
    const t = Date.parse(v.length === 10 ? v + "T00:00:00" : v.replace(" ", "T"));
    return Number.isNaN(t) ? null : t;
  }
  if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) return Number(v);
  return null;
};

export function timelineView(w, view, ctx) {
  const things = inView(w.data, view);
  const at = (t) => {
    let v = w.valueAt(t, view.at);
    if (Array.isArray(v)) v = v[0];
    return { raw: v, n: timeNum(v) };
  };
  const items = things.map((t) => ({ t, ...at(t) }));
  const placed = items.filter((x) => x.n !== null).sort((a, b) => a.n - b.n);
  const loose = items.filter((x) => x.n === null);
  // Spans: a kind drawn as a bar from one time to another (a foreshadowing
  // from the chapter it is laid in to the one it is paid off in); with no
  // end it runs to the last time, open.
  const spanDefs = (Array.isArray(view.spans) ? view.spans : []).filter((d) => d && typeof d.things === "string");
  const spans = spanDefs.map((d) => {
    const list = w.data.things.filter((t) => t.kind === d.things && (!view.ids || view.ids.includes(t.id)));
    const one = (t, f) => {
      let v = w.valueAt(t, f);
      if (Array.isArray(v)) v = v[0];
      return { raw: v, n: timeNum(v) };
    };
    const all = list.map((t) => {
      const a = one(t, d.from);
      const b = d.to ? one(t, d.to) : { raw: null, n: null };
      return { t, a, b };
    });
    return { d, bars: all.filter((x) => x.a.n !== null), loose: all.filter((x) => x.a.n === null) };
  });
  for (const sp of spans) loose.push(...sp.loose.map((x) => ({ t: x.t })));
  const dated = placed.some((x) => isDateLike(x.raw));
  // Lanes: the kind, or the value of a field (an option, or the thing a link names).
  const laneOf = (t) => {
    if (!view.lanes || view.lanes === "kind") return t.kind;
    const v = w.valueAt(t, view.lanes);
    if (v && typeof v === "object" && !Array.isArray(v)) return w.name(v);
    if (Array.isArray(v)) return v.map((x) => (typeof x === "object" ? w.name(x) : x)).join("、") || "—";
    return v === null || v === undefined || v === "" ? "—" : String(v);
  };
  const laneNames = [];
  if (!view.lanes || view.lanes === "kind") for (const k of view.things) laneNames.push(k);
  for (const x of placed) if (!laneNames.includes(laneOf(x.t))) laneNames.push(laneOf(x.t));
  // x: the times in order, a long gap kept short (a break is drawn there).
  const uniq = [...new Set([...placed.map((x) => x.n), ...spans.flatMap((sp) => sp.bars.flatMap((x) => [x.a.n, x.b.n].filter((n) => n !== null)))])].sort((a, b) => a - b);
  const gaps = uniq.slice(1).map((v, i) => v - uniq[i]).filter((g) => g > 0).sort((a, b) => a - b);
  const median = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 1;
  const xOf = new Map();
  const breaks = [];
  let x = 40;
  uniq.forEach((v, i) => {
    if (i > 0) {
      const g = v - uniq[i - 1];
      const r = g / median;
      const step = Math.max(0.5, Math.min(1.6, r)) * 128;
      if (r > 8) breaks.push(x + step / 2);
      x += step;
    }
    xOf.set(v, x);
  });
  const ITEM_W = 168;
  const ROW_H = 54;
  const lanes = laneNames.map((name) => ({ name, rows: [] }));
  const boxes = [];
  for (const it of placed) {
    const lane = lanes.find((l) => l.name === laneOf(it.t));
    const left = xOf.get(it.n);
    let r = lane.rows.findIndex((end) => end < left);
    if (r === -1) {
      r = lane.rows.length;
      lane.rows.push(0);
    }
    lane.rows[r] = left + ITEM_W + 8;
    boxes.push({ it, lane, row: r, left });
  }
  let top = 34;
  for (const l of lanes) {
    l.top = top;
    l.h = Math.max(1, l.rows.length) * ROW_H + 16;
    top += l.h;
  }
  const width = Math.max(600, x + ITEM_W + 60);
  // Each kind of span gets a lane of its own below; bars that overlap take another row.
  const SPAN_H = 40;
  const spanEnd = x + ITEM_W;
  const spanBoxes = [];
  for (const sp of spans) {
    if (!sp.bars.length) continue;
    const rows = [];
    const bars = [...sp.bars].sort((p, q) => p.a.n - q.a.n || (p.b.n ?? Infinity) - (q.b.n ?? Infinity));
    const boxesHere = bars.map((it) => {
      const left = xOf.get(it.a.n);
      const open = it.b.n === null;
      const right = open ? spanEnd : Math.max(left + 120, xOf.get(it.b.n) + 48);
      let r = rows.findIndex((end) => end < left);
      if (r === -1) {
        r = rows.length;
        rows.push(0);
      }
      rows[r] = right + 8;
      return { it, left, right, open, row: r };
    });
    const lane = { name: sp.d.lane ?? sp.d.things, top, h: Math.max(1, rows.length) * SPAN_H + 16, span: true };
    lanes.push(lane);
    top += lane.h;
    for (const b of boxesHere) spanBoxes.push({ ...b, sp, lane });
  }
  const fmt = (v) => {
    if (!dated) return String(Math.round(v * 100) / 100);
    const d = new Date(v);
    const p = (n) => String(n).padStart(2, "0");
    const hasTime = placed.some((q) => typeof q.raw === "string" && q.raw.length > 10);
    return hasTime ? `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}` : `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };
  // Ticks: every value, but not closer than 90px.
  let last = -1e9;
  const ticks = uniq
    .filter((v) => {
      const px = xOf.get(v);
      if (px - last < 90) return false;
      last = px;
      return true;
    })
    .map((v) => `<span style="left:${xOf.get(v)}px">${esc(fmt(v))}</span>`)
    .join("");
  const pos = new Map();
  const itemHtml = boxes
    .map(({ it, lane, row, left }) => {
      const y = lane.top + 8 + row * ROW_H;
      pos.set(it.t.id, { x: left, y, w: ITEM_W, h: 44 });
      const sub = it.t.kind !== lane.name ? it.t.kind : view.lanes && view.lanes !== "kind" ? "" : "";
      const opt = Object.entries(w.data.studio.things[it.t.kind]?.fields ?? {}).find(([, ft]) => ft?.type === "option");
      const tag = opt ? w.show(it.t, opt[0]) : "";
      const c = w.color(it.t, view.color ?? "kind");
      return `<div class="tl-item ${marks(it.t, ctx)}" data-thing="${esc(it.t.id)}" style="left:${left}px;top:${y}px;width:${ITEM_W}px;border-left-color:${PALETTE[c]}"><b>${esc(w.name(it.t))}</b><small>${esc(fmt(it.n))}${sub ? ` · ${esc(sub)}` : ""} ${tag}</small></div>`;
    })
    .join("");
  const fieldName = (f) => String(f).split(".")[0];
  const spanHtml = spanBoxes
    .map(({ it, left, right, open, row, sp, lane }) => {
      const y = lane.top + 8 + row * SPAN_H;
      pos.set(it.t.id, { x: left, y, w: right - left, h: 30 });
      const c = w.color(it.t, view.color ?? "kind");
      const from = `${fieldName(sp.d.from)} ${fmt(it.a.n)}`;
      const to = open ? (sp.d.open ?? "未结束") : `${fieldName(sp.d.to)} ${fmt(it.b.n)}`;
      return `<div class="tl-span ${open ? "open" : ""} ${marks(it.t, ctx)}" data-thing="${esc(it.t.id)}" style="left:${left}px;top:${y}px;width:${right - left}px;--c:${PALETTE[c]};--wash:${WASH[c]}"><b>${esc(w.name(it.t))}</b><small>${esc(from)} → ${open ? `<em>${esc(to)}</em>` : esc(to)}</small></div>`;
    })
    .join("");
  const ids = new Set(placed.map((p) => p.t.id));
  const edges = w.data.edges.filter((e) => ids.has(e.from) && ids.has(e.to) && view.links?.includes(e.link));
  const lines = edges
    .map((e) => {
      const a = pos.get(e.from);
      const b = pos.get(e.to);
      const ax = a.x + a.w / 2;
      const bx = b.x + b.w / 2;
      const ay = a.y + (b.y > a.y ? a.h : 0);
      const by = b.y + (b.y > a.y ? 0 : b.h);
      const my = (ay + by) / 2;
      return `<path class="tl-link ${e.style}" d="M${ax},${ay} C${ax},${my} ${bx},${my} ${bx},${by}"/>`;
    })
    .join("");
  const laneHtml = lanes.map((l) => `<div class="lane${l.span ? " span" : ""}" style="top:${l.top}px;height:${l.h}px"><b>${esc(l.name)}</b></div>`).join("");
  const breakHtml = breaks.map((bx) => `<div class="tl-break" style="left:${bx}px" title="时间跳过了一段"></div>`).join("");
  const looseHtml = loose.length ? `<div class="tl-loose"><span class="dim">没有「${esc(view.at)}」的：</span>${loose.map((x) => `<button class="chip-link ${marks(x.t, ctx)}" data-thing="${esc(x.t.id)}">${esc(w.name(x.t))}</button>`).join("")}</div>` : "";
  return {
    html: `<div class="tl-wrap"><div class="legend">${legendOf(w, { ...view, color: view.color ?? "kind" }, [...things, ...spans.flatMap((sp) => sp.bars.map((x) => x.t))])}<span class="dim">${placed.length + spanBoxes.length} · ${esc(view.at)}</span></div>${looseHtml}<div class="tl" style="width:${width + 110}px;height:${top + 20}px"><div class="tl-axis">${ticks}</div>${laneHtml}<div class="tl-body" style="left:110px">${breakHtml}<svg class="tl-svg" width="${width}" height="${top + 20}">${lines}</svg>${itemHtml}${spanHtml}</div></div></div>`,
  };
}

// ---- board ----

export function boardView(w, view, ctx) {
  const things = inView(w.data, view);
  const ft = things.map((t) => w.typeOf(t.kind, view.by)).find((x) => x?.type === "option") ?? { options: [] };
  const cols = [...ft.options];
  const none = things.filter((t) => !ft.options.includes(String(t.values?.[view.by] ?? "")));
  const card = (t) =>
    `<div class="card ${marks(t, ctx)}" data-thing="${esc(t.id)}"><b>${esc(w.name(t))}</b>` +
    (view.show ?? [])
      .filter((f) => f !== view.by)
      .map((f) => `<div class="kv"><span>${esc(f)}</span><span>${w.show(t, f, { chips: false })}</span></div>`)
      .join("") +
    `</div>`;
  const col = (name, list, i) => `<section class="col" data-option="${esc(name)}"><h4><i style="background:${i === null ? "#bbb" : PALETTE[i % PALETTE.length]}"></i>${esc(name)}<span class="n">${list.length}</span></h4>${list.map(card).join("")}</section>`;
  return {
    html: `<div class="board">${cols.map((c, i) => col(c, things.filter((t) => String(t.values?.[view.by] ?? "") === c), i)).join("")}${none.length ? col("（没有）", none, null) : ""}</div>`,
  };
}

// ---- table ----

export function tableView(w, view, ctx) {
  const kind = view.things[0];
  const def = w.data.studio.things[kind];
  const cols = view.columns ?? Object.keys(def?.fields ?? {});
  let rows = inView(w.data, view);
  const q = (ctx.filter ?? "").trim().toLowerCase();
  if (q) rows = rows.filter((t) => (w.name(t) + " " + JSON.stringify(t.values)).toLowerCase().includes(q));
  const sort = ctx.sort?.[view.id];
  if (sort) {
    const val = (t) => {
      if (sort.col === "") return w.name(t);
      const v = w.valueAt(t, sort.col);
      return v && typeof v === "object" ? w.name(Array.isArray(v) ? v[0] : v) : v;
    };
    rows = [...rows].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      const r = typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? ""), undefined, { numeric: true });
      return sort.desc ? -r : r;
    });
  } else if (def?.sort) rows = [...rows].sort((a, b) => (Number(a.values[def.sort]) || 0) - (Number(b.values[def.sort]) || 0));
  const shown = rows.slice(0, 2000);
  const head = ["", ...cols].map((c) => `<th data-sort="${esc(c)}">${c === "" ? esc(def?.source === "table" ? "行" : kind) : esc(c)}${sort?.col === c ? (sort.desc ? " ↓" : " ↑") : ""}</th>`).join("");
  const body = shown
    .map((t) => `<tr class="${marks(t, ctx)}" data-thing="${esc(t.id)}"><td class="name">${esc(w.name(t))}</td>${cols.map((c) => `<td data-field="${esc(c)}">${w.show(t, c, { chips: false })}</td>`).join("")}</tr>`)
    .join("");
  return {
    html: `<div class="table-wrap"><div class="legend"><span class="dim">${rows.length} ${esc(kind)}${rows.length > shown.length ? `（只画了前 ${shown.length} 行）` : ""}</span></div><table class="grid"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`,
  };
}

// ---- doc ----

/** A thing's body (or a file's text) as blocks a selection can point into: {html, blocks}. `first`: the line the text starts at in its file. */
export function bodyHtml(text, first = 1, changed = new Set()) {
  const { blocks } = split(text ?? "");
  const html = blocks
    .map((b, i) => `<section class="blk${changed.has(i) ? " changed" : ""}" data-lines="${b.line + first - 1}-${b.end + first - 1}">${wikiLinks(b.html)}</section>`)
    .join("");
  return { html, blocks };
}

/** [[name]] in a body becomes a link to that thing (the page selects it). */
export function wikiLinks(html) {
  return html.replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (all, name, label) => `<button class="wikilink" data-name="${name.trim().split("/").pop()}">${label || name}</button>`);
}

export function docView(w, view, ctx) {
  if (view.file) return { html: `<div class="manuscript" data-file="${esc(view.file)}"></div>`, file: view.file };
  const kind = view.things[0];
  const def = w.data.studio.things[kind];
  let list = inView(w.data, view);
  if (def?.sort) list = [...list].sort((a, b) => (Number(a.values[def.sort]) || 0) - (Number(b.values[def.sort]) || 0));
  else list = [...list].sort((a, b) => w.name(a).localeCompare(w.name(b)));
  const parts = list
    .map((t) => {
      const opt = Object.entries(def?.fields ?? {}).find(([, ft]) => ft?.type === "option");
      return `<article class="ms-part ${marks(t, ctx)}" data-thing="${esc(t.id)}"><h2 data-thing="${esc(t.id)}">${esc(w.name(t))} ${opt ? w.show(t, opt[0]) : ""}</h2><div class="ms-body" data-thing="${esc(t.id)}">${bodyHtml(t.body, t.bodyLine).html || '<p class="dim">（还是空的）</p>'}</div></article>`;
    })
    .join("");
  return { html: `<div class="manuscript">${parts}</div>` };
}

export const VIEWS = { graph: graphView, timeline: timelineView, board: boardView, table: tableView, doc: docView };
