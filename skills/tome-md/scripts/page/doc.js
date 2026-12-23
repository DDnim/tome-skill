// A Markdown file as the page shows it: its top-level blocks, each with
// the lines of the file it came from, so a comment can say where it is.
// No DOM here: the page and the tests both use it.
import { marked } from "./vendor/marked.esm.js";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

marked.use({
  gfm: true,
  renderer: {
    // HTML written in the file is shown as text, not run.
    html(token) {
      return esc(token.raw ?? token.text ?? "");
    },
    // The page sets where a picture comes from (the server hands out the file's own pictures only).
    image({ href, title, text }) {
      return `<img data-src="${esc(href ?? "")}" alt="${esc(text ?? "")}"${title ? ` title="${esc(title)}"` : ""}>`;
    },
    link({ href, title, tokens }) {
      const inner = this.parser.parseInline(tokens);
      const safe = /^(https?:|mailto:|#)/i.test(href ?? "") ? href : null;
      return safe ? `<a href="${esc(safe)}" target="_blank" rel="noopener noreferrer"${title ? ` title="${esc(title)}"` : ""}>${inner}</a>` : `<span class="dead-link">${inner}</span>`;
    },
  },
});

const newlines = (s) => (s.match(/\n/g) || []).length;

/**
 * {front, blocks}: `front` is the YAML at the top (null: none); a block is
 * {raw, html, line, end, heading}: its text in the file, how it shows, its
 * first and last line (from 1) and the heading it is under.
 */
export function split(text) {
  let body = text.replace(/\r\n/g, "\n");
  let front = null;
  let line = 1;
  const m = body.match(/^---\n([\s\S]*?)\n---[ \t]*(\n|$)/);
  if (m) {
    front = m[1];
    line += newlines(m[0]);
    body = body.slice(m[0].length);
  }
  const tokens = marked.lexer(body);
  const blocks = [];
  let heading = null;
  for (const token of tokens) {
    const raw = token.raw ?? "";
    if (token.type !== "space") {
      if (token.type === "heading") heading = token.text;
      const one = [token];
      one.links = tokens.links;
      blocks.push({ raw, html: marked.parser(one), line, end: line + newlines(raw.replace(/\n+$/, "")), heading });
    }
    line += newlines(raw);
  }
  return { front, blocks };
}

/** The indexes of the blocks of `after` that `before` did not have (new or rewritten). */
export function changedBlocks(before, after) {
  const had = new Map();
  for (const b of before) had.set(b.raw.trim(), (had.get(b.raw.trim()) ?? 0) + 1);
  const out = [];
  after.forEach((b, i) => {
    const n = had.get(b.raw.trim()) ?? 0;
    if (n > 0) had.set(b.raw.trim(), n - 1);
    else out.push(i);
  });
  return out;
}

/**
 * What is different between two readings of the file, in the order of `after`: [{at, before, after, show}].
 * `at`: the block of `after` it is (a part taken out: the block that follows it); `before`, `after`: its Markdown
 * then and now (null: there was none, there is none). `show`: the two, cut down to where they differ.
 */
export function changesOf(before, after) {
  const a = before.map((b) => b.raw.trim());
  const b = after.map((x) => x.raw.trim());
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  // The longest run of blocks both have, between what is the same at both ends.
  // (Thousands of blocks between them: too many to compare, all of it is different then.)
  const n = a.length - head - tail;
  const m = b.length - head - tail;
  const many = n * m > 4e6;
  const same = Array.from({ length: n + 1 }, () => new Uint32Array(many ? 0 : m + 1));
  for (let i = many ? -1 : n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) same[i][j] = a[head + i] === b[head + j] ? same[i + 1][j + 1] + 1 : Math.max(same[i + 1][j], same[i][j + 1]);
  const out = [];
  let gone = [];
  let come = [];
  // Between two blocks both have: the first gone is what the first new one was, and so on.
  const flush = (next) => {
    for (let k = 0; k < Math.max(gone.length, come.length); k++) out.push({ at: come[k] ?? next, before: gone[k] ?? null, after: come[k] === undefined ? null : b[come[k]] });
    gone = [];
    come = [];
  };
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (!many && i < n && j < m && a[head + i] === b[head + j]) {
      flush(head + j);
      i++;
      j++;
    } else if (j >= m || (i < n && (many || same[i + 1][j] >= same[i][j + 1]))) gone.push(a[head + i++]);
    else come.push(head + j++);
  }
  flush(head + m);
  return out.map((c) => ({ ...c, show: differ(c.before, c.after) }));
}

/** Two texts cut down to where they differ, with a few words around it; one alone stays as it is. */
function differ(before, after) {
  if (before === null || after === null) return [before ?? "", after ?? ""];
  const x = [...before];
  const y = [...after];
  let head = 0;
  while (head < x.length && head < y.length && x[head] === y[head]) head++;
  let tail = 0;
  while (tail < x.length - head && tail < y.length - head && x[x.length - 1 - tail] === y[y.length - 1 - tail]) tail++;
  const from = head > 30 ? head - 20 : 0;
  const cut = tail > 30 ? tail - 20 : 0;
  return [x, y].map((z) => (from ? "…" : "") + z.slice(from, z.length - cut).join("") + (cut ? "…" : ""));
}

const squash = (s) => s.replace(/\s+/g, " ").trim();

/**
 * The block a comment's anchor is at now (the file may have changed since):
 * the one that still holds the start of what was quoted, the nearest to its
 * old line; else the one at that line. -1: nowhere. `textOf(i)`: block i's shown text.
 */
export function locate(blocks, anchor, textOf) {
  if (!anchor || blocks.length === 0) return -1;
  const head = squash(anchor.quote).slice(0, 24);
  const line = anchor.lines?.[0] ?? 1;
  let best = -1;
  if (head) {
    blocks.forEach((b, i) => {
      if (!squash(textOf(i)).includes(head)) return;
      if (best === -1 || Math.abs(b.line - line) < Math.abs(blocks[best].line - line)) best = i;
    });
  }
  if (best !== -1) return best;
  const at = blocks.findIndex((b) => b.line <= line && line <= b.end);
  if (at !== -1) return at;
  const after = blocks.findIndex((b) => b.line > line);
  return after === -1 ? blocks.length - 1 : after;
}

/**
 * Where a rewritten part (an edit: {before, after}, at `lines`) is in the file now: {at, written}.
 * `at`: the block that still reads as `before`, the nearest to its old line (-1: none does).
 * `written`: no block reads as `before` any more and the file holds `after`: it was written in.
 */
export function placeEdit(blocks, text, edit, lines) {
  const before = edit.before.trim();
  const line = lines?.[0] ?? 1;
  let at = -1;
  blocks.forEach((b, i) => {
    if (b.raw.trim() !== before) return;
    if (at === -1 || Math.abs(b.line - line) < Math.abs(blocks[at].line - line)) at = i;
  });
  const after = edit.after.replace(/\r\n/g, "\n").trim();
  return { at, written: at === -1 && (after === "" || text.replace(/\r\n/g, "\n").includes(after)) };
}
