// The page: `/` lists the opened files, `/d/<id>` shows one. A file is
// shown as it reads, follows the file when something writes it (an agent's
// edit: what changed is marked), and takes comments: on selected text, or
// on the whole file. An agent that waits for them answers in the thread.
// A part can be rewritten here too (its Markdown): that is a draft laid
// over the file, saved by handing it to the agent, which writes the file.
import { changedBlocks, changesOf, locate, placeEdit, split } from "/doc.js";

// ---- words ----

const zh = {
  "Markdown files": "Markdown 文件",
  "No file is open. An agent opens one with the tome-md skill.": "还没有打开的文件。让 agent 用 tome-md skill 打开一个。",
  "{n} open comments": "{n} 条未解决的评论",
  "All files": "全部文件",
  "This file was removed.": "这个文件被删掉了。",
  "The file could not be opened.": "文件打不开。",
  "{n} changed": "改了 {n} 处",
  "Comment": "评论",
  "Comments": "评论",
  "An agent is listening. What you send goes to it now.": "Agent 在等。发出的评论马上交给它。",
  "No agent is listening. What you send waits in line, and it takes them in order next time.": "Agent 没在等。发出的评论先排队，它下次来取时按顺序一起拿走。",
  "Agent Online": "Agent 在线",
  "Agent Offline": "Agent 离线",
  "{n} queued": "排队 {n}",
  "Ask about this file, or say what to change.": "对这篇文档提问，或者说要怎么改。",
  "What about this part? Ask, or say what to change.": "这一段怎么了？提问，或者说要怎么改。",
  "Send": "发送",
  "Add to pending": "加入待发",
  "Send all": "全部发送",
  "Send this one": "单独发送",
  "Edit": "编辑",
  "Delete": "删除",
  "Cancel": "取消",
  "Save": "保存",
  "Withdraw": "撤回",
  "Withdraw all": "全部撤回",
  "Pending": "待发",
  "Queued": "排队中",
  "Agent got it": "Agent 已收到",
  "Agent replied": "Agent 已回",
  "Editing": "编辑中",
  "Sent": "已发",
  "Sent together: {n} · {time}": "一起发的 {n} 条 · {time}",
  "only you can see these; {key} sends them together": "只有你看得到，{key} 一起发",
  "the agent takes them in order next time it checks": "Agent 下次来取时按顺序一起拿走",
  "Reply": "回复",
  "Resolve": "解决",
  "Agent": "Agent",
  "You": "你",
  "Whole file": "整篇",
  "Drop the selection": "不针对这段",
  "No comments yet. Select some text to comment on it.": "还没有评论。选中一段文字就能评论。",
  "Properties": "属性",
  "Copy path": "复制路径",
  "Copied": "已复制",
  "Edit this part": "改这一段",
  "Done": "完成",
  "Draft": "草稿",
  "Edits": "改动",
  "not saved; {key} hands them to the agent": "还没保存，{key} 交给 Agent",
  "Discard": "放弃",
  "Markdown · lines {a}–{b}": "Markdown · 第 {a}–{b} 行",
  "line {a}": "第 {a} 行",
  "lines {a}–{b}": "第 {a}–{b} 行",
  "Deleted": "删除这一段",
  "Written": "已写入",
  "Save {n} edits": "保存 {n} 处改动",
  "The agent writes them into the file.": "由 Agent 写进文件。",
  "No agent is listening: they wait in line and the file stays as it is until one comes.": "Agent 没在等：改动先排队，等它来之前文件不变。",
  "Optional: anything else the agent should do with this save.": "可选：这次保存还要 Agent 顺手做什么。",
  "Keep editing": "继续改",
  "Save via agent": "交给 Agent 保存",
  "Save to queue": "保存到队列",
  "Saved edits wait for the agent. The file has not changed yet.": "已保存的改动在等 Agent，文件还没变。",
  "Select text to comment on it, or double-click a part to rewrite it.": "选中文字就能评论，双击一段可以直接改。",
  "Close": "关闭",
  "Ask, or say what to change…": "提问，或者说要怎么改…",
  "Outline": "目录",
  "Section": "小节",
  "Lines": "行",
  "Text": "文字",
  "Beginning": "开头",
  "Rewritten": "改写",
  "Look at it": "看这处",
  "Mark all as seen": "都看过了",
};
const ja = {
  "Markdown files": "Markdown ファイル",
  "No file is open. An agent opens one with the tome-md skill.": "開いているファイルはありません。agent が tome-md skill で開きます。",
  "{n} open comments": "未解決のコメント {n} 件",
  "All files": "すべてのファイル",
  "This file was removed.": "このファイルは削除されました。",
  "The file could not be opened.": "ファイルを開けません。",
  "{n} changed": "{n} か所変更",
  "Comment": "コメント",
  "Comments": "コメント",
  "An agent is listening. What you send goes to it now.": "Agent が待っています。送ったコメントはすぐに届きます。",
  "No agent is listening. What you send waits in line, and it takes them in order next time.": "待っている Agent はいません。送ったコメントは送信待ちになり、次に来たとき順番にまとめて届きます。",
  "Agent Online": "Agent オンライン",
  "Agent Offline": "Agent オフライン",
  "{n} queued": "送信待ち {n}",
  "Ask about this file, or say what to change.": "この文書について質問するか、どう変えるかを書く。",
  "What about this part? Ask, or say what to change.": "この部分について質問するか、どう変えるかを書く。",
  "Send": "送信",
  "Add to pending": "保留に追加",
  "Send all": "まとめて送信",
  "Send this one": "これだけ送信",
  "Edit": "編集",
  "Delete": "削除",
  "Cancel": "キャンセル",
  "Save": "保存",
  "Withdraw": "保留に戻す",
  "Withdraw all": "すべて保留に戻す",
  "Pending": "保留中",
  "Queued": "送信待ち",
  "Agent got it": "Agent 受信済み",
  "Agent replied": "Agent 返信済み",
  "Editing": "編集中",
  "Sent": "送信済み",
  "Sent together: {n} · {time}": "まとめて送信 {n} 件 · {time}",
  "only you can see these; {key} sends them together": "あなたにだけ見えます。{key} でまとめて送信",
  "the agent takes them in order next time it checks": "次に Agent が見に来たとき、順番にまとめて受け取ります",
  "Reply": "返信",
  "Resolve": "解決",
  "Agent": "Agent",
  "You": "あなた",
  "Whole file": "全体",
  "Drop the selection": "この部分を外す",
  "No comments yet. Select some text to comment on it.": "コメントはまだありません。文章を選択するとコメントできます。",
  "Properties": "プロパティ",
  "Copy path": "パスをコピー",
  "Copied": "コピーしました",
  "Edit this part": "この部分を編集",
  "Done": "完了",
  "Draft": "下書き",
  "Edits": "変更",
  "not saved; {key} hands them to the agent": "未保存。{key} で Agent に渡す",
  "Discard": "破棄",
  "Markdown · lines {a}–{b}": "Markdown · {a}–{b} 行目",
  "line {a}": "{a} 行目",
  "lines {a}–{b}": "{a}–{b} 行目",
  "Deleted": "この部分を削除",
  "Written": "書き込み済み",
  "Save {n} edits": "{n} か所の変更を保存",
  "The agent writes them into the file.": "Agent がファイルに書き込みます。",
  "No agent is listening: they wait in line and the file stays as it is until one comes.": "待っている Agent はいません。変更は送信待ちになり、Agent が来るまでファイルは変わりません。",
  "Optional: anything else the agent should do with this save.": "任意：この保存で Agent にほかに頼むこと。",
  "Keep editing": "編集を続ける",
  "Save via agent": "Agent 経由で保存",
  "Save to queue": "送信待ちに保存",
  "Saved edits wait for the agent. The file has not changed yet.": "保存した変更は Agent を待っています。ファイルはまだ変わっていません。",
  "Select text to comment on it, or double-click a part to rewrite it.": "文章を選択するとコメント、ダブルクリックでその部分を書き換えられます。",
  "Close": "閉じる",
  "Ask, or say what to change…": "質問か、どう変えるかを書く…",
  "Outline": "目次",
  "Section": "節",
  "Lines": "行",
  "Text": "文",
  "Beginning": "冒頭",
  "Rewritten": "書き換え",
  "Look at it": "これを見る",
  "Mark all as seen": "すべて確認済みにする",
};
export const tables = { zh, ja };
// ---- embedded in an app ----
// `?embed=team`, or a host object an app put in before the page's scripts
// (`window.tomeHost`: `{embed, lang, theme, post(message)}`, docs/EMBED.md).
// Then the page is only the file: no bar, the comments list only when the
// host asks, a small box to comment on selected text, the host's colours and
// language; it tells the host what happens (`post`) and the host drives it
// (`window.tomeEmbed`). Without either, nothing below changes the page.
const host = window.tomeHost ?? null;
const EMBED = new URLSearchParams(location.search).get("embed") === "team" || Boolean(host?.embed);
/** Tells the host (embedded, through the `post` it put in): `ready`, `commentsSent`, `escapeUnhandled`, `bubble`, `counts`, `serverLost`, `serverBack`. */
function tell(type, more = {}) {
  if (!EMBED || typeof host?.post !== "function") return;
  try {
    host.post({ type, ...more });
  } catch {
    // The host is gone: nobody to tell.
  }
}
/** The host's colours and fonts: CSS variables on the page (`--bg`, `--text`…) and its scheme. */
function applyTheme(theme) {
  if (!EMBED || !theme) return;
  const style = document.documentElement.style;
  for (const [k, v] of Object.entries(theme.vars ?? {})) if (k.startsWith("--")) style.setProperty(k, String(v));
  if (theme.scheme === "dark" || theme.scheme === "light") style.setProperty("color-scheme", theme.scheme);
}
if (EMBED) {
  document.documentElement.classList.add("embed");
  applyTheme(host?.theme);
}
/** The app draws the bar, the comments and the outline itself (docs/EMBED.md, sections 9–12): it is told them. */
// Asked for only in a shell: a server that still runs from before this file has no such file.
const shell = EMBED && host?.shell ? (await import("/__tome/embed.js")).shellOf(host, tell) : { on: false, tell() {} };
const language = (EMBED && host?.lang) || navigator.language || "en";
const lang = language.startsWith("zh") ? "zh" : language.startsWith("ja") ? "ja" : "en";
function t(text, values = {}) {
  let out = tables[lang]?.[text] ?? text;
  for (const [k, v] of Object.entries(values)) out = out.replace(`{${k}}`, String(v));
  return out;
}

// ---- the server ----

const WRITE = { "content-type": "application/json", "x-tome-md": "1" };
/** Embedded: the page's server stopped answering (told once), then answered again. */
let lost = false;
async function call(url, init) {
  let res;
  try {
    res = await fetch(url, init);
  } catch (e) {
    if (EMBED && e?.name !== "AbortError" && !lost) {
      lost = true;
      tell("serverLost");
    }
    throw e;
  }
  if (lost) {
    lost = false;
    tell("serverBack");
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const e = new Error(body?.detail || `HTTP ${res.status}`);
    e.code = body?.code || String(res.status);
    throw e;
  }
  return body;
}
const q = (params) => new URLSearchParams(params).toString();
const api = {
  docs: () => call("/api/docs"),
  doc: (id) => call("/api/doc?" + q({ id })),
  wait: (id, rev, signal) => call("/api/wait?" + q({ id, rev }), { signal }),
  comments: (id) => call("/api/comments?" + q({ id })),
  comment: (id, body) => call("/api/comments?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
  asset: (id, src) => "/api/asset?" + q({ id, src }),
};

// ---- small things ----

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const root = document.getElementById("root");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const el = (html) => {
  const d = document.createElement("template");
  d.innerHTML = html.trim();
  return d.content.firstElementChild;
};

// Embedded: the host hears `ready` once the file is drawn (or after a few seconds), with what to do here.
let toldReady = false;
function sayReady() {
  if (!EMBED || toldReady) return;
  toldReady = true;
  // After the next paint; a page drawn off screen paints no frame, so a timer too.
  let said = false;
  const go = () => {
    if (said) return;
    said = true;
    tell("ready", { hint: t("Select text to comment on it, or double-click a part to rewrite it.") });
  };
  requestAnimationFrame(() => requestAnimationFrame(go));
  setTimeout(go, 120);
}
if (EMBED) setTimeout(sayReady, 4000);
/** Embedded: words in one line, at most n characters. */
const clip = (s, n) => {
  const one = String(s ?? "").replace(/\s+/g, " ").trim();
  return one.length > n ? one.slice(0, n - 1) + "…" : one;
};

// ---- what a comment waits for (the same rules as the server's, the same in every tome skill) ----

/** "pending" (kept, not sent), "queued" (sent, no agent took it yet), "taken" (an agent got it), "answered" (the agent spoke last). */
const lastOf = (x) => x.messages[x.messages.length - 1];
const stateOf = (x) => (lastOf(x)?.from !== "user" ? "answered" : !x.sent ? "pending" : !x.taken ? "queued" : "taken");
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The order comments go to an agent: as they were sent; those sent together, as they were written. */
const byQueue = (a, b) => cmp(a.sent ?? "", b.sent ?? "") || cmp(lastOf(a)?.at ?? "", lastOf(b)?.at ?? "") || a.n - b.n;
const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
/** The keys: send one, keep it pending, send everything pending. */
const KEY = MAC ? { send: "⌘↵", pend: "⌥↵", all: "⇧⌘↵", save: "⌘S" } : { send: "Ctrl+↵", pend: "Alt+↵", all: "Ctrl+Shift+↵", save: "Ctrl+S" };
const PENCIL_ICON = '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M11.5 2.5l2 2L5 13l-2.6.6L3 11z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
/** What a key press in a box asks for: "all", "send", "pend", or null. */
function keyAction(e) {
  if (e.key !== "Enter" || e.isComposing) return null;
  if ((e.metaKey || e.ctrlKey) && e.shiftKey) return "all";
  if (e.metaKey || e.ctrlKey) return "send";
  if (e.altKey) return "pend";
  return null;
}
const CLOCK_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6 3.4V6l1.8 1.1" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
const CHECK_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.4 6.3l2.3 2.3 4.9-5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const X_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const UP_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M3.8 7.6L8 3.4l4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---- the list ----

async function showList() {
  document.title = t("Markdown files");
  const load = async () => {
    let docs = [];
    try {
      docs = (await api.docs()).docs;
    } catch (e) {
      root.innerHTML = `<div class="center">${esc(e.message)}</div>`;
      return;
    }
    root.innerHTML =
      `<div class="list"><h1>${esc(t("Markdown files"))}</h1>` +
      (docs.length === 0 ? `<p class="dim">${esc(t("No file is open. An agent opens one with the tome-md skill."))}</p>` : "") +
      docs
        .map(
          (d) =>
            `<a class="list-row" href="/d/${esc(d.id)}${shell.on ? '?shell=1" target="_top' : ""}"><b>${esc(d.name)}</b><span class="dim mono">${esc(d.file)}</span>` +
            (d.open ? `<span class="count">${esc(t("{n} open comments", { n: d.open }))}</span>` : "") +
            `</a>`,
        )
        .join("") +
      `</div>`;
    sayReady();
  };
  if (EMBED) {
    window.tomeEmbed = { setTheme: (theme) => applyTheme(theme), closeBubble: () => {} };
    document.addEventListener("keydown", (e) => e.key === "Escape" && !e.isComposing && tell("escapeUnhandled"));
  }
  await load();
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && load());
}

// ---- one file ----

async function showDoc(id) {
  let file;
  try {
    file = await api.doc(id);
  } catch (e) {
    root.innerHTML = `<div class="center"><div>${esc(t("The file could not be opened."))} ${esc(e.message)}</div><a href="/" target="_top">${esc(t("All files"))}</a></div>`;
    sayReady();
    return;
  }
  document.title = file.name;
  root.innerHTML = `
    <div class="doc-page">
      <header class="bar">
        <a href="/" title="${esc(t("All files"))}">←</a>
        <b>${esc(file.name)}</b>
        <button class="path mono" title="${esc(t("Copy path"))}">${esc(file.file)}</button>
        <span class="grow"></span>
        <button class="changed" hidden></button>
        <span class="agent-pill"></span>
        <button class="primary save-edits" hidden></button>
        <button class="primary sendall" disabled></button>
        <button class="toggle"></button>
      </header>
      <main><article class="doc"></article></main>
      <aside class="panel"></aside>
      <button class="float" hidden>${esc(t("Comment"))}</button>
      ${EMBED ? `<div class="bubble" hidden></div>` : ""}
    </div>`;
  const page = root.firstElementChild;
  const article = page.querySelector(".doc");
  const panel = page.querySelector(".panel");
  const float = page.querySelector(".float");
  const changedButton = page.querySelector(".changed");
  const toggle = page.querySelector(".toggle");
  const pill = page.querySelector(".agent-pill");
  const sendAllButton = page.querySelector(".sendall");
  const saveButton = page.querySelector(".save-edits");
  const bubble = page.querySelector(".bubble"); // embedded only

  /** What the page holds. `draft`: the anchor of the comment being written (null: the whole file); `editing`: the pending comment being rewritten. */
  // `editor`: the part being rewritten, {before, lines, heading, quote, thread (its pending edit; null: none yet), value};
  // `over`: block index → the open edit laid over it; `saving`: the list of what Save hands over is open; `skip`: the edits left out of it.
  const state = { text: file.text, rev: file.rev, blocks: [], changed: [], threads: [], listening: false, active: null, draft: null, editing: null, texts: {}, seen: "", editor: null, over: new Map(), written: new Set(), saving: false, skip: new Set(), edits: "" };
  // In a shell: the blocks as the person last saw them, what is different since ({at, before, after}), and when each came.
  const news = { base: [], items: [], at: new Map(), next: 0 };

  // -- embedded: what the host hears of a comment sent --

  /** The file and its part (`a.md · Heading`). */
  const boardOf = (anchor) => clip(anchor?.heading ? `${file.name} · ${anchor.heading}` : file.name, 120);
  /** The place in words: the quoted text, or the whole file. */
  const whereOf = (anchor, n = 120) => {
    if (!anchor) return t("Whole file");
    const quote = clip(anchor.quote, n - 2);
    return lang === "en" ? `“${quote}”` : `「${quote}」`;
  };
  /** A thread as the host shows it; an edit: its lines and what they become. */
  const itemOf = (x, text = x.edit ? x.edit.after.trim() || t("Deleted") : lastOf(x).text) => ({ board: boardOf(x.anchor), where: x.edit ? clip(linesText(x), 120) : whereOf(x.anchor), text: String(text).slice(0, 2000) });
  /** Tells the host what went to the agent's queue. */
  const told = (items) => EMBED && items.length && tell("commentsSent", { items: items.slice(0, 20) });
  let counted = "";

  // -- the document --

  function renderDoc() {
    const { front, blocks } = split(state.text);
    state.blocks = blocks;
    // The open edits, each over the part it rewrites; one the file already holds is written.
    state.over = new Map();
    state.written = new Set();
    for (const x of state.threads) {
      if (!x.edit || x.resolved) continue;
      const where = placeEdit(blocks, state.text, x.edit, x.anchor?.lines);
      if (where.written) state.written.add(x.id);
      else if (where.at !== -1 && !state.over.has(where.at)) state.over.set(where.at, x);
    }
    const held = article.querySelector(".editor textarea");
    const caret = held && document.activeElement === held ? [held.selectionStart, held.selectionEnd] : null;
    const editAt = state.editor ? placeEdit(blocks, state.text, { before: state.editor.before, after: "" }, state.editor.lines).at : -1;
    if (state.editor && editAt === -1) state.editor = null;
    const section = (b, i) => {
      if (i === editAt) {
        return (
          `<section class="blk" data-i="${i}"><div class="editor"><textarea spellcheck="false">${esc(state.editor.value)}</textarea>` +
          `<div class="foot"><span class="dim">${esc(t("Markdown · lines {a}–{b}", { a: b.line, b: b.end }))}</span><span class="grow"></span>` +
          `<button class="link discard">${esc(t("Discard"))}</button><button class="small done">${esc(t("Done"))} <kbd>esc</kbd></button></div></div></section>`
        );
      }
      const x = state.over.get(i);
      const pencil = `<button class="pencil" title="${esc(t("Edit this part"))}" aria-label="${esc(t("Edit this part"))}">${PENCIL_ICON}</button>`;
      if (!x) return `<section class="blk" data-i="${i}">${b.html}${pencil}</section>`;
      const st = isDraft(x) ? "draft" : "saved";
      const html = x.edit.after.trim() ? split(x.edit.after).blocks.map((n) => n.html).join("") : `<div class="gone" title="${esc(t("Deleted"))}">${b.html}</div>`;
      return `<section class="blk edited ${st}" data-i="${i}" data-edit="${esc(x.id)}">${html}${st === "draft" ? pencil : ""}</section>`;
    };
    article.innerHTML =
      (front !== null ? `<details class="front"><summary>${esc(t("Properties"))}</summary><pre>${esc(front)}</pre></details>` : "") +
      blocks.map(section).join("");
    const box = article.querySelector(".editor textarea");
    if (box) {
      fit(box);
      if (caret) {
        box.focus();
        box.setSelectionRange(caret[0], caret[1]);
      }
    }
    for (const img of article.querySelectorAll("img[data-src]")) {
      const src = img.dataset.src;
      if (/^data:image\//i.test(src)) img.src = src;
      else if (!/^[a-z][a-z0-9+.-]*:/i.test(src)) {
        let rel = src;
        try {
          rel = decodeURIComponent(src);
        } catch {
          // as written
        }
        img.src = api.asset(id, rel);
      }
      // Anything else (a picture on the web) is not loaded: its alt text shows.
    }
    for (const box of article.querySelectorAll('input[type="checkbox"]')) box.disabled = true;
    mark();
  }

  /** A box as tall as what is in it. */
  function fit(box) {
    box.style.height = "auto";
    box.style.height = box.scrollHeight + 2 + "px";
  }
  /** An edit the person has not saved yet (it can still be rewritten). */
  const isDraft = (x) => Boolean(x.edit) && x.messages.length === 1 && stateOf(x) === "pending";
  const pendingEdits = () => openThreads().filter(isDraft).sort(byQueue);
  const linesText = (x) => (x.anchor.lines[0] === x.anchor.lines[1] ? t("line {a}", { a: x.anchor.lines[0] }) : t("lines {a}–{b}", { a: x.anchor.lines[0], b: x.anchor.lines[1] }));

  /** Opens a part to rewrite it: its Markdown, or what its draft already says. */
  function openEditor(i) {
    if (state.editor) closeEditor(true);
    const b = state.blocks[i];
    const x = state.over.get(i);
    if (!b || (x && !isDraft(x))) return;
    const before = b.raw.replace(/\n+$/, "");
    state.editor = { before, lines: [b.line, b.end], heading: b.heading, quote: (blockText(i).trim() || before).slice(0, 4000), thread: x?.id ?? null, value: x ? x.edit.after : before };
    if (shell.on) closeBubble();
    state.draft = null;
    renderDoc();
    const box = article.querySelector(".editor textarea");
    box?.focus();
    box?.setSelectionRange(box.value.length, box.value.length);
  }

  /** Closes the box. `keep`: what it says becomes this part's draft (the same as the file: no draft); else the draft is dropped. */
  async function closeEditor(keep) {
    const ed = state.editor;
    if (!ed) return;
    state.editor = null;
    const same = ed.value.trim() === ed.before.trim();
    renderDoc();
    try {
      if (ed.thread && (!keep || same)) await act({ op: "drop", id: ed.thread });
      else if (keep && !same && ed.thread) await act({ op: "edit", id: ed.thread, after: ed.value });
      else if (keep && !same) await act({ op: "new", anchor: { quote: ed.quote, lines: ed.lines, heading: ed.heading }, text: "", edit: { before: ed.before, after: ed.value } });
    } catch (e) {
      // Not saved: the box comes back with what was written.
      console.error(e);
      state.editor = ed;
      renderDoc();
    }
  }

  /** Save: first the list of what goes to the agent, then (again) hands it over. */
  async function save() {
    if (state.editor) await closeEditor(true);
    const edits = pendingEdits();
    if (edits.length === 0) return void (state.saving = false);
    // In a shell every draft is in its list, to send alone or drop: Save hands over all there are.
    if (shell.on) state.skip = new Set();
    else if (!state.saving) {
      state.saving = true;
      state.skip = new Set();
      page.classList.add("panel-open");
      renderPanel();
      panel.scrollTop = 0;
      return void panel.querySelector('.composer[data-key="save"] textarea')?.focus();
    }
    const ids = edits.filter((x) => !state.skip.has(x.id)).map((x) => x.id);
    if (ids.length === 0) return;
    const note = (state.texts.save ?? "").trim();
    // Embedded: what goes, as the host shows it.
    const items = EMBED ? [...edits.filter((x) => ids.includes(x.id)).map((x) => itemOf(x)), ...(note ? [{ board: boardOf(null), where: t("Whole file"), text: note.slice(0, 2000) }] : [])] : [];
    state.saving = false;
    state.texts.save = "";
    try {
      await act({ op: "send-all", ids, note });
      told(items);
    } catch (e) {
      console.error(e);
      state.texts.save = note;
      state.saving = true;
      renderPanel();
    }
  }

  const blockText = (i) => article.querySelector(`.blk[data-i="${i}"]`)?.textContent ?? "";
  const openThreads = () => state.threads.filter((x) => !x.resolved);
  const inState = (st) => openThreads().filter((x) => stateOf(x) === st);

  /** Puts the marks on the blocks: what changed, where each open thread is, the one in hand. */
  function mark() {
    for (const s of article.querySelectorAll(".blk")) {
      s.classList.remove("changed", "active", "drafted");
      if (s.dataset.edit && s.dataset.edit === state.active) s.classList.add("active");
      s.querySelector(".pins")?.remove();
    }
    const at = (i) => article.querySelector(`.blk[data-i="${i}"]`);
    for (const i of state.changed) at(i)?.classList.add("changed");
    for (const x of openThreads()) {
      if (x.edit) continue; // an edit shows on its part, not as a pin
      const i = locate(state.blocks, x.anchor, blockText);
      const s = at(i);
      if (!s) continue;
      let pins = s.querySelector(".pins");
      if (!pins) s.prepend((pins = el(`<span class="pins"></span>`)));
      const look = (shell.on ? { pending: " pending", working: " working", taken: " taken", answered: " replied" }[shellState(x)] : { pending: " pending", answered: " replied" }[stateOf(x)]) ?? "";
      pins.append(el(`<button class="pin${look}${x.id === state.active ? " on" : ""}" data-thread="${esc(x.id)}">${x.n}</button>`));
      if (x.id === state.active) s.classList.add("active");
    }
    if (state.draft) {
      const first = state.blocks.findIndex((b) => b.line === state.draft.lines[0]);
      const last = state.blocks.findIndex((b) => b.end === state.draft.lines[1]);
      for (let i = first; i !== -1 && i <= last; i++) at(i)?.classList.add("drafted");
    }
    changedButton.hidden = state.changed.length === 0;
    changedButton.textContent = t("{n} changed", { n: state.changed.length }) + " ×";
    const n = openThreads().length;
    toggle.textContent = `${t("Comments")} ${n}`;
    const queued = inState("queued").length;
    pill.className = "agent-pill" + (state.listening ? " on" : queued ? " queued" : "");
    pill.innerHTML = `<span class="dot" aria-hidden="true"></span>` + (state.listening ? esc(t("Agent Online")) : queued ? `<b>${esc(t("{n} queued", { n: queued }))}</b> · ${esc(t("Agent Offline"))}` : esc(t("Agent Offline")));
    const pending = pendingComments().length;
    sendAllButton.disabled = pending === 0;
    sendAllButton.innerHTML = `${esc(t("Send all"))} <span class="n">${pending}</span>` + (pending ? `<kbd>${esc(KEY.all)}</kbd>` : "");
    const edits = pendingEdits().length;
    saveButton.hidden = edits === 0;
    saveButton.innerHTML = `${esc(t("Save"))} <span class="n">${edits}</span><kbd>${esc(KEY.save)}</kbd>`;
    if (EMBED && counted !== `${pending}/${n}`) {
      counted = `${pending}/${n}`;
      tell("counts", { pending, open: n });
    }
    markPlace();
    tellShell();
  }

  // -- the panel --

  /** A box to write in; what was typed outlives the panel being drawn again. */
  const composer = (key, placeholder) => `
    <div class="composer" data-key="${esc(key)}">
      <textarea rows="3" placeholder="${esc(placeholder)}">${esc(state.texts[key] ?? "")}</textarea>
      <div class="actions"><button class="pend">${esc(t("Add to pending"))} <kbd>${esc(KEY.pend)}</kbd></button><button class="primary submit">${esc(t("Send"))} <kbd>${esc(KEY.send)}</kbd></button></div>
    </div>`;

  /** One comment in the panel, as its state shows it. */
  function card(x) {
    const st = stateOf(x);
    const on = x.id === state.active;
    const editing = st === "pending" && state.editing === x.id;
    const chip = {
      pending: `<span class="chip pending">${esc(isDraft(x) ? t("Draft") : t("Pending"))}</span>`,
      queued: `<span class="chip queued">${CLOCK_ICON}${esc(t("Queued"))}</span>`,
      taken: `<span class="chip got">${CHECK_ICON}${esc(t("Agent got it"))}</span><span class="meta">${esc(clock(x.taken))}</span>`,
      answered: `<span class="chip replied">${esc(t("Agent replied"))}</span>`,
    }[st];
    const diff = x.edit
      ? `<div class="diff">` + (state.written.has(x.id) ? "" : `<div class="del">${esc(x.edit.before.trim().slice(0, 600))}</div>`) + (x.edit.after.trim() ? `<div class="add">${esc(x.edit.after.trim().slice(0, 600))}</div>` : "") + `</div>`
      : "";
    const right = st === "queued" ? `<button class="link unsend">${esc(t("Withdraw"))}</button>` : st === "pending" ? "" : `<button class="link resolve">${esc(t("Resolve"))}</button>`;
    const messages = editing ? x.messages.slice(0, -1) : x.messages;
    return (
      `<div class="thread ${st}${on ? " on" : ""}" data-thread="${esc(x.id)}">` +
      `<div class="thread-head"><span class="pin static${{ pending: " pending", answered: " replied" }[st] ?? ""}">${x.n}</span>${chip}` +
      (x.edit ? (state.written.has(x.id) ? `<span class="chip replied">${CHECK_ICON}${esc(t("Written"))}</span>` : "") + `<span class="dim">${esc(linesText(x))}</span>` : "") +
      (x.anchor ? "" : `<span class="dim">${esc(t("Whole file"))}</span>`) +
      (editing ? `<span class="dim">${esc(t("Editing"))}</span>` : "") +
      `<span class="right">${right}</span></div>` +
      (x.edit ? diff : x.anchor ? `<blockquote>${esc(x.anchor.quote.slice(0, 200))}</blockquote>` : "") +
      messages.filter((m) => m.text).map((m) => `<div class="message ${esc(m.from)}"><i>${esc(m.from === "agent" ? t("Agent") : t("You"))}</i><div>${esc(m.text)}</div></div>`).join("") +
      (editing
        ? `<div class="composer" data-key="edit:${esc(x.id)}"><textarea rows="3">${esc(state.texts["edit:" + x.id] ?? lastOf(x).text)}</textarea>` +
          `<div class="actions"><button class="cancel">${esc(t("Cancel"))} <kbd>esc</kbd></button><button class="primary save">${esc(t("Save"))} <kbd>${esc(KEY.send)}</kbd></button></div></div>`
        : st === "pending"
          ? `<div class="acts"><button class="link ${isDraft(x) ? "edit-part" : "edit"}">${esc(t("Edit"))}</button><button class="link drop-it">${esc(isDraft(x) ? t("Discard") : t("Delete"))}</button><span class="grow"></span>${isDraft(x) ? "" : `<button class="small send">${esc(t("Send this one"))}</button>`}</div>`
          : on
            ? composer("reply:" + x.id, t("Reply"))
            : "") +
      `</div>`
    );
  }

  function renderPanel() {
    const focused = document.activeElement?.closest?.(".composer")?.dataset.key;
    const caret = focused ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    const pending = pendingComments().sort(byQueue);
    const drafts = pendingEdits();
    const queued = inState("queued").sort(byQueue);
    const sent = openThreads()
      .filter((x) => ["taken", "answered"].includes(stateOf(x)))
      .sort((a, b) => cmp(lastOf(b)?.at ?? "", lastOf(a)?.at ?? "") || b.n - a.n);
    // The queue in the order it goes out; those sent together in one box.
    let queue = "";
    for (let i = 0; i < queued.length; ) {
      const batch = queued[i].batch;
      let j = i + 1;
      while (batch && j < queued.length && queued[j].batch === batch) j++;
      const group = queued.slice(i, j);
      queue += batch && group.length > 1
        ? `<div class="batch" data-batch="${esc(batch)}"><div class="batch-head"><span>${esc(t("Sent together: {n} · {time}", { n: group.length, time: clock(group[0].sent) }))}</span><span class="grow"></span><button class="link unsend-all">${esc(t("Withdraw all"))}</button></div>${group.map(card).join("")}</div>`
        : group.map(card).join("");
      i = j;
    }
    const edits = pendingEdits();
    if (edits.length === 0) state.saving = false;
    const going = edits.filter((x) => !state.skip.has(x.id)).length;
    const saveBox = state.saving
      ? `<div class="savebox"><h3>${esc(t("Save {n} edits", { n: going }))}</h3>` +
        `<div class="sub">${esc(state.listening ? t("The agent writes them into the file.") : t("No agent is listening: they wait in line and the file stays as it is until one comes."))}</div>` +
        edits
          .map(
            (x) =>
              `<label class="item"><input type="checkbox" data-edit="${esc(x.id)}"${state.skip.has(x.id) ? "" : " checked"}><div class="body"><span class="dim">${esc(linesText(x))}</span>` +
              `<div class="diff"><div class="del">${esc(x.edit.before.trim().slice(0, 600))}</div>${x.edit.after.trim() ? `<div class="add">${esc(x.edit.after.trim().slice(0, 600))}</div>` : ""}</div></div></label>`,
          )
          .join("") +
        `<div class="composer" data-key="save"><textarea rows="2" placeholder="${esc(t("Optional: anything else the agent should do with this save."))}">${esc(state.texts.save ?? "")}</textarea>` +
        `<div class="actions"><button class="keep">${esc(t("Keep editing"))} <kbd>esc</kbd></button><button class="primary save-go"${going ? "" : " disabled"}>${esc(state.listening ? t("Save via agent") : t("Save to queue"))} <kbd>${esc(KEY.save)}</kbd></button></div></div></div>`
      : "";
    const waiting = openThreads().some((x) => x.edit && !state.written.has(x.id) && ["queued", "taken"].includes(stateOf(x)));
    panel.innerHTML =
      saveBox +
      (waiting ? `<div class="edits-wait">${CLOCK_ICON}<span>${esc(t("Saved edits wait for the agent. The file has not changed yet."))}</span></div>` : "") +
      `<div class="agent-line${state.listening ? " on" : ""}"><span class="dot" aria-hidden="true"></span><span>${esc(state.listening ? t("An agent is listening. What you send goes to it now.") : t("No agent is listening. What you send waits in line, and it takes them in order next time."))}</span></div>` +
      `<div class="new">` +
      (state.draft
        ? `<blockquote>${esc(state.draft.quote.slice(0, 300))}<button class="drop" title="${esc(t("Drop the selection"))}">×</button></blockquote>` + composer("new", t("What about this part? Ask, or say what to change."))
        : composer("new", t("Ask about this file, or say what to change."))) +
      `</div>` +
      (openThreads().length === 0 ? `<p class="dim empty">${esc(t("No comments yet. Select some text to comment on it."))}</p>` : "") +
      (drafts.length && !state.saving ? `<div class="sec"><b>${esc(t("Edits"))}</b><span class="n">${drafts.length}</span><span>· ${esc(t("not saved; {key} hands them to the agent", { key: KEY.save }))}</span></div>` + drafts.map(card).join("") : "") +
      (pending.length ? `<div class="sec"><b>${esc(t("Pending"))}</b><span class="n">${pending.length}</span><span>· ${esc(t("only you can see these; {key} sends them together", { key: KEY.all }))}</span></div>` + pending.map(card).join("") : "") +
      (queued.length ? `<div class="sec"><b>${esc(t("Queued"))}</b><span class="n">${queued.length}</span><span>· ${esc(t("the agent takes them in order next time it checks"))}</span></div>` + queue : "") +
      (sent.length ? `<div class="sec"><b>${esc(t("Sent"))}</b><span class="n">${sent.length}</span></div>` + sent.map(card).join("") : "");
    if (focused) {
      const again = panel.querySelector(`.composer[data-key="${CSS.escape(focused)}"] textarea`);
      if (again) {
        again.focus();
        again.setSelectionRange(caret[0], caret[1]);
      }
    }
  }

  async function act(body) {
    await api.comment(id, body);
    await loadComments();
  }

  /** Saves what was written in a box. `how`: "send" (alone, now), "pend" (kept pending), "all" (kept, then everything pending sent together). */
  async function submit(key, how) {
    const text = (state.texts[key] ?? "").trim();
    if (!text) return void (how === "all" && sendAll());
    state.texts[key] = "";
    const send = how === "send";
    try {
      if (key === "new") {
        const anchor = state.draft;
        state.draft = null;
        await act({ op: "new", anchor, text, send });
        if (send) told([{ board: boardOf(anchor), where: whereOf(anchor), text: text.slice(0, 2000) }]);
      } else {
        const x = state.threads.find((y) => y.id === key.slice("reply:".length));
        await act({ op: "say", id: key.slice("reply:".length), text, send });
        if (send && x) told([itemOf(x, text)]);
      }
      if (how === "all") await sendAll();
    } catch (e) {
      state.texts[key] = text;
      console.error(e);
      renderPanel();
    }
  }

  /** The pending comments; the parts rewritten and not saved are not among them (Save sends those). */
  const pendingComments = () => inState("pending").filter((x) => !isDraft(x));
  async function sendAll() {
    // In a shell the parts rewritten are among them, and the words still in the box on the file.
    if (shell.on) await keepWords(state.bubble);
    const pending = shell.on ? inState("pending") : pendingComments();
    if (!pending.length) return;
    const items = EMBED ? pending.map((x) => itemOf(x)) : [];
    await act({ op: "send-all", ids: pending.map((x) => x.id) });
    told(items);
  }
  /** Sends one pending comment alone. */
  async function sendOne(threadId) {
    const x = state.threads.find((y) => y.id === threadId);
    await act({ op: "send", id: threadId });
    if (x) told([itemOf(x)]);
  }

  /** Saves a pending comment's new words. */
  async function saveEdit(threadId) {
    const key = "edit:" + threadId;
    const text = (state.texts[key] ?? "").trim();
    try {
      if (text) await act({ op: "edit", id: threadId, text });
      delete state.texts[key];
      state.editing = null;
      renderPanel();
    } catch (e) {
      console.error(e);
    }
  }

  /** Shows a thread, and brings what it is about into view. */
  function show(threadId) {
    if (shell.on) closeBubble();
    state.active = threadId;
    if (!shell.on) page.classList.add("panel-open");
    mark();
    renderPanel();
    article.querySelector(".blk.active")?.scrollIntoView({ block: "center", behavior: "smooth" });
    panel.querySelector(".thread.on")?.scrollIntoView({ block: "nearest" });
  }

  panel.addEventListener("input", (e) => {
    const key = e.target.closest(".composer")?.dataset.key;
    if (key) state.texts[key] = e.target.value;
  });
  panel.addEventListener("keydown", (e) => {
    const key = e.target.closest(".composer")?.dataset.key;
    if (!key) return;
    if (key === "save") {
      if (e.key === "Escape") {
        e.preventDefault();
        state.saving = false;
        return void renderPanel();
      }
      if (keyAction(e) === "send") {
        e.preventDefault();
        save();
      }
      return;
    }
    if (key.startsWith("edit:")) {
      if (e.key === "Escape") {
        e.preventDefault();
        state.editing = null;
        delete state.texts[key];
        return void renderPanel();
      }
      if (keyAction(e) === "send") {
        e.preventDefault();
        saveEdit(key.slice("edit:".length));
      }
      return;
    }
    const how = keyAction(e);
    if (!how) return;
    e.preventDefault();
    e.stopPropagation();
    submit(key, how);
  });
  panel.addEventListener("click", (e) => {
    const thread = e.target.closest(".thread")?.dataset.thread;
    if (e.target.closest(".submit")) return void submit(e.target.closest(".composer").dataset.key, "send");
    if (e.target.closest(".pend")) return void submit(e.target.closest(".composer").dataset.key, "pend");
    if (e.target.closest(".drop")) {
      state.draft = null;
      mark();
      return void renderPanel();
    }
    if (e.target.closest(".resolve")) return void act({ op: "resolve", id: thread });
    if (e.target.closest(".send")) return void sendOne(thread);
    if (e.target.closest(".unsend")) return void act({ op: "unsend", id: thread });
    if (e.target.closest(".unsend-all")) {
      const batch = e.target.closest(".batch").dataset.batch;
      return void (async () => {
        for (const x of inState("queued").filter((y) => y.batch === batch)) await api.comment(id, { op: "unsend", id: x.id }).catch(() => {});
        await loadComments();
      })();
    }
    if (e.target.closest(".drop-it")) return void act({ op: "drop", id: thread });
    if (e.target.closest(".keep")) {
      state.saving = false;
      return void renderPanel();
    }
    if (e.target.closest(".save-go")) return void save();
    if (e.target.closest(".savebox")) return;
    if (e.target.closest(".edit-part")) {
      for (const [i, x] of state.over) if (x.id === thread) return void openEditor(i);
      return;
    }
    if (e.target.closest(".edit")) {
      state.editing = thread;
      state.texts["edit:" + thread] = lastOf(state.threads.find((x) => x.id === thread)).text;
      renderPanel();
      return void panel.querySelector(`.composer[data-key="edit:${CSS.escape(thread)}"] textarea`)?.focus();
    }
    if (e.target.closest(".cancel")) {
      state.editing = null;
      delete state.texts["edit:" + thread];
      return void renderPanel();
    }
    if (e.target.closest(".save")) return void saveEdit(thread);
    if (thread && thread !== state.active) show(thread);
  });
  panel.addEventListener("change", (e) => {
    const edit = e.target.closest?.('.savebox input[type="checkbox"]')?.dataset.edit;
    if (!edit) return;
    if (e.target.checked) state.skip.delete(edit);
    else state.skip.add(edit);
    renderPanel();
  });
  sendAllButton.addEventListener("click", () => sendAll());
  saveButton.addEventListener("click", () => save());
  // Save, from anywhere on the page: it never writes the file, it hands the edits to the agent.
  document.addEventListener("keydown", (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "s") return;
    e.preventDefault();
    save();
  });
  article.addEventListener("input", (e) => {
    if (!state.editor || !e.target.closest(".editor")) return;
    state.editor.value = e.target.value;
    fit(e.target);
  });
  article.addEventListener("keydown", (e) => {
    if (!e.target.closest(".editor") || e.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeEditor(true);
    }
  });
  article.addEventListener("dblclick", (e) => {
    const s = e.target.closest(".blk");
    if (!s || e.target.closest(".editor, .pin, a")) return;
    getSelection()?.removeAllRanges();
    float.hidden = true;
    openEditor(Number(s.dataset.i));
  });
  // Send all, from anywhere on the page.
  document.addEventListener("keydown", (e) => {
    if (keyAction(e) !== "all" || e.target.closest?.(".composer")) return;
    e.preventDefault();
    sendAll();
  });
  article.addEventListener("click", (e) => {
    const pin = e.target.closest(".pin");
    if (pin) return void show(pin.dataset.thread);
    if (e.target.closest(".pencil")) return void openEditor(Number(e.target.closest(".blk").dataset.i));
    if (e.target.closest(".editor .done")) return void closeEditor(true);
    if (e.target.closest(".editor .discard")) return void closeEditor(false);
    const edited = e.target.closest(".blk.edited");
    if (edited && getSelection()?.isCollapsed !== false) return void show(edited.dataset.edit);
    if (shell.on) pointAt(e);
  });
  // In a shell a click beside the text lets go of the place.
  if (shell.on) page.querySelector("main").addEventListener("click", (e) => !e.target.closest(".blk, .front") && closeBubble());
  changedButton.addEventListener("click", () => {
    state.changed = [];
    mark();
  });
  toggle.addEventListener("click", () => page.classList.toggle("panel-open"));
  page.querySelector(".path").addEventListener("click", async (e) => {
    try {
      await navigator.clipboard.writeText(file.file);
      const b = e.currentTarget ?? e.target;
      b.textContent = t("Copied");
      setTimeout(() => (b.textContent = file.file), 1200);
    } catch {
      // No clipboard: the path is on the page to read.
    }
  });

  // -- commenting on selected text --

  /** What the selection is: {quote, lines, heading}; null: nothing of the document is selected. */
  function selectionAnchor() {
    const sel = getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    const blockOf = (node) => (node.nodeType === 1 ? node : node.parentElement)?.closest(".blk");
    const a = blockOf(range.startContainer);
    const b = blockOf(range.endContainer);
    const quote = sel.toString().trim();
    if (!a || !b || !article.contains(a) || !quote || a.querySelector(".editor") || b.querySelector(".editor")) return null;
    const first = state.blocks[Number(a.dataset.i)];
    // A selection that ends at the very start of a block (a triple click does) does not hold that block.
    let end = Number(b.dataset.i);
    const tail = document.createRange();
    tail.setStart(b, 0);
    tail.setEnd(range.endContainer, range.endOffset);
    if (end > Number(a.dataset.i) && !tail.toString().trim()) end -= 1;
    const last = state.blocks[end];
    return { quote, lines: [first.line, Math.max(first.end, last.end)], heading: first.heading };
  }

  /** Puts the Comment button at the end of the selection; nothing of the document selected: hides it. */
  function placeFloat() {
    const anchor = selectionAnchor();
    if (!anchor) return void (float.hidden = true);
    const rects = getSelection().getRangeAt(0).getClientRects();
    const r = rects[rects.length - 1];
    if (!r) return;
    float.hidden = false;
    float.style.left = Math.min(r.right + 6, innerWidth - 90) + "px";
    float.style.top = Math.max(8, r.top - 4) + "px";
  }
  // Not while the mouse is still selecting: a button that comes up under
  // the pointer would pull the selection to the end of the page.
  let selecting = false;
  document.addEventListener("pointerdown", (e) => {
    if (e.target === float) return;
    selecting = true;
    float.hidden = true;
  });
  const settled = (e) => {
    selecting = false;
    // In a shell the box is there at once. By touch the selection still changes by its handles: the button, then.
    if (shell.on && e.type === "pointerup" && e.pointerType === "mouse") return void setTimeout(() => selectionAnchor() && pointAtSelection(), 0);
    // After the browser has settled the selection (a click clears it a moment later).
    setTimeout(placeFloat, 0);
  };
  document.addEventListener("pointerup", settled);
  document.addEventListener("pointercancel", settled);
  document.addEventListener("selectionchange", () => !selecting && placeFloat());
  // The click must not take the selection away before it is read.
  float.addEventListener("mousedown", (e) => e.preventDefault());
  float.addEventListener("click", () => {
    const anchor = selectionAnchor();
    if (!anchor) return;
    if (EMBED) return void pointAtSelection();
    state.draft = anchor;
    state.active = null;
    getSelection().removeAllRanges();
    page.classList.add("panel-open");
    mark();
    renderPanel();
    panel.querySelector('.composer[data-key="new"] textarea')?.focus();
  });

  // -- embedded: a small box to comment on the selected text --

  /** Embedded: a small box under the selection, not the list. */
  function pointAtSelection() {
    const anchor = selectionAnchor();
    if (!anchor) return;
    const range = getSelection().getRangeAt(0).cloneRange();
    const rects = range.getClientRects();
    const r = rects[rects.length - 1];
    getSelection().removeAllRanges();
    float.hidden = true;
    openBubble(anchor, { left: (r?.left ?? 0) + scrollX, top: (r?.bottom ?? 0) + scrollY + 8 }, range);
  }
  /** In a shell a click points: at the item of a list, the row of a table, else the whole block. */
  function pointAt(e) {
    const s = e.target.closest(".blk");
    if (!s || e.target.closest("a, .editor") || getSelection()?.isCollapsed === false) return;
    const b = state.blocks[Number(s.dataset.i)];
    const one = e.target.closest("li, tr");
    const range = document.createRange();
    if (one) range.selectNodeContents(one);
    else {
      range.setStart(s, s.querySelector(":scope > .pins") ? 1 : 0);
      range.setEndBefore(s.querySelector(":scope > .pencil") ?? s.lastChild);
    }
    const quote = (range.toString().trim() || b.raw.trim()).slice(0, 4000);
    const r = (one ?? s).getBoundingClientRect();
    // Under it; under the pointer when its end is out of sight.
    openBubble({ quote, lines: [b.line, b.end], heading: b.heading }, { left: r.left + scrollX, top: (r.bottom > innerHeight - 60 ? e.clientY + 12 : r.bottom + 4) + scrollY }, range);
  }
  /** In a shell: the very words pointed at are marked, for as long as the text they are in stands. */
  function markPlace() {
    if (!shell.on || !globalThis.CSS?.highlights) return;
    const range = state.bubble?.range;
    if (range?.startContainer.isConnected) CSS.highlights.set("place", new Highlight(range));
    else CSS.highlights.delete("place");
  }

  /** The place's key: another place starts with an empty box, the same one keeps its words. */
  const placeKey = (a) => `${a.lines.join("-")}|${a.quote}`;
  const grow = (box) => {
    if (!box) return;
    box.style.height = "auto";
    box.style.height = Math.min(box.scrollHeight, 120) + "px";
  };
  /** Opens the box for a place; `at`: where on the page (under the selection). */
  function openBubble(anchor, at, range = null) {
    // In a shell, what was written for the place before is kept, not dropped.
    if (state.bubble && state.bubble.key !== placeKey(anchor)) keepWords(state.bubble);
    state.bubble = { anchor, key: placeKey(anchor), at, range };
    state.draft = anchor;
    state.active = null;
    mark();
    renderPanel();
    renderBubble();
    const box = bubble.querySelector("textarea");
    // On a phone there is one box, the shell's.
    if (shell.on && !box) tell("compose");
    box?.focus();
    box?.setSelectionRange(box.value.length, box.value.length);
  }
  /** In a shell: the words left in a place's box become a pending comment. */
  async function keepWords(b) {
    const key = "bubble:" + b?.key;
    const text = (state.texts[key] ?? "").trim();
    if (!shell.on || !b || !text) return;
    delete state.texts[key];
    if (state.bubble === b) closeBubble();
    try {
      await act({ op: "new", anchor: b.anchor, text, send: false });
    } catch (e) {
      // Not saved: they stay with the place.
      state.texts[key] = text;
      console.error(e);
    }
  }
  let bubbleTold = false;
  function renderBubble() {
    if (!bubble) return;
    const b = shell.on && matchMedia("(max-width: 699px)").matches ? null : state.bubble;
    if (Boolean(b) !== bubbleTold) {
      bubbleTold = Boolean(b);
      tell("bubble", { open: bubbleTold });
    }
    if (!b) {
      bubble.hidden = true;
      bubble.innerHTML = "";
      delete bubble.dataset.key;
      return;
    }
    if (bubble.dataset.key !== b.key) {
      const name = whereOf(b.anchor, 40);
      bubble.dataset.key = b.key;
      bubble.innerHTML =
        `<form class="pin-form"><label title="${esc(clip(b.anchor.quote, 300))}">${esc(name)}</label>` +
        `<textarea rows="1" placeholder="${esc(t("Ask, or say what to change…"))}" aria-label="${esc(name)}">${esc(state.texts["bubble:" + b.key] ?? "")}</textarea>` +
        `<button type="button" class="x" title="${esc(t("Close"))} (esc)" aria-label="${esc(t("Close"))}">${X_ICON}</button>` +
        (shell.on ? `<button type="button" class="keep">${esc(t("Add to pending"))} <kbd>${esc(KEY.pend)}</kbd></button>` : "") +
        `<button type="button" class="up" title="${esc(t("Send"))} (↵)" aria-label="${esc(t("Send"))}">${UP_ICON}</button></form>`;
    }
    bubble.hidden = false;
    grow(bubble.querySelector("textarea"));
    placeBubble();
  }
  /** Under the selection, inside the page (left of the list when it is open beside the file). */
  function placeBubble() {
    const b = state.bubble;
    if (!bubble || !b) return;
    const right = scrollX + innerWidth - (page.classList.contains("panel-open") && innerWidth >= 900 ? 340 : 0) - 8;
    bubble.style.left = Math.max(scrollX + 8, Math.min(b.at.left, right - bubble.offsetWidth)) + "px";
    bubble.style.top = b.at.top + "px";
  }
  /** Closes the box; what was typed stays with its place (in a shell: as a pending comment). */
  function closeBubble() {
    if (!state.bubble) return;
    const b = state.bubble;
    state.bubble = null;
    keepWords(b);
    state.draft = null;
    mark();
    renderPanel();
    renderBubble();
  }
  /** The box's words go to the agent's queue (`send`), or are kept pending (`pend`). */
  async function sendBubble(how) {
    const b = state.bubble;
    if (!b) return;
    const key = "bubble:" + b.key;
    const text = (state.texts[key] ?? "").trim();
    if (!text) return void bubble.querySelector("textarea")?.focus();
    const send = how === "send";
    delete state.texts[key];
    closeBubble();
    try {
      await act({ op: "new", anchor: b.anchor, text, send });
      if (send) told([{ board: boardOf(b.anchor), where: whereOf(b.anchor), text: text.slice(0, 2000) }]);
    } catch (e) {
      // Not saved: the box comes back with what was written.
      state.texts[key] = text;
      openBubble(b.anchor, b.at, b.range);
      console.error(e);
    }
  }
  if (bubble) {
    bubble.addEventListener("input", (e) => {
      if (!state.bubble || e.target.tagName !== "TEXTAREA") return;
      state.texts["bubble:" + state.bubble.key] = e.target.value;
      grow(e.target);
    });
    bubble.addEventListener("keydown", (e) => {
      if (e.target.tagName !== "TEXTAREA" || e.isComposing || e.keyCode === 229) return;
      // Enter sends, Shift+Enter is a new line, Alt+Enter keeps it pending.
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        return void sendBubble(e.altKey ? "pend" : "send");
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeBubble();
      }
    });
    // In a shell the box takes the selection at once: copying with nothing chosen in it gives the words pointed at.
    if (shell.on) {
      bubble.addEventListener("copy", (e) => {
        if (!state.bubble || e.target.selectionStart !== e.target.selectionEnd) return;
        e.preventDefault();
        e.clipboardData.setData("text/plain", state.bubble.anchor.quote);
      });
    }
    bubble.addEventListener("click", (e) => {
      if (e.target.closest(".x")) closeBubble();
      else if (e.target.closest(".keep")) sendBubble("pend");
      else if (e.target.closest(".up")) sendBubble("send");
    });
  }

  // -- in a shell: what it is told, and what it asks for (docs/EMBED.md, sections 10 and 11) --

  /** One of the shell's six states. */
  const shellState = (x) => shell.threads([x], { nameOf: () => ({}) }).items[0]?.state;
  /** A thread as the shell reads it: a part rewritten says what it becomes. */
  const forShell = (x) => (x.edit ? { ...x, anchor: { ...x.anchor, edit: x }, messages: [{ ...x.messages[0], text: x.edit.after.trim() || t("Deleted") }, ...x.messages.slice(1)] } : x);
  const nameOf = (a) => ({
    board: a?.heading ?? "",
    where: !a ? "" : a.edit ? [linesText(a.edit), state.written.has(a.edit.id) ? t("Written") : t("Rewritten")].join(" · ") : whereOf(a, 28),
  });

  /** The headings: [{i, depth, label}]. */
  const headings = () => state.blocks.flatMap((b, i) => (/^<h[1-6]/.test(b.html) ? [{ i, depth: Number(b.html[2]), label: el(b.html).textContent.trim() || b.heading }] : []));
  /** The part the person reads: the last heading above the middle of the upper half (-1: before the first). */
  function reading(list) {
    let now = -1;
    // At the very end the last one is read, though it cannot come to the top.
    if (scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2) return list[list.length - 1].i;
    for (const h of list) if ((article.querySelector(`.blk[data-i="${h.i}"]`)?.getBoundingClientRect().top ?? Infinity) < innerHeight / 4) now = h.i;
    return now;
  }
  /** What `selected` says: the place in hand, and always the outline to go by. */
  function shellSelected() {
    const a = state.bubble?.anchor ?? null;
    const sections = [];
    if (a) {
      const i = state.blocks.findIndex((b) => b.line === a.lines[0] && b.end === a.lines[1]);
      const x = state.over.get(i);
      const field = (label, value) => ({ type: "field", label, value: String(value) });
      sections.push({
        title: whereOf(a, 28),
        items: [
          ...(a.heading ? [field(t("Section"), a.heading)] : []),
          field(t("Lines"), a.lines[0] === a.lines[1] ? a.lines[0] : a.lines.join("–")),
          field(t("Text"), a.quote.slice(0, 300)),
          ...(i !== -1 && (!x || isDraft(x)) ? [{ type: "button", id: "rewrite", label: t("Edit this part") }] : []),
        ],
      });
    }
    const list = headings();
    if (list.length) {
      const least = Math.min(...list.map((h) => h.depth));
      const now = reading(list);
      const ends = list.map((h, k) => list[k + 1]?.i ?? state.blocks.length);
      const indent = "\u2003";
      sections.push({
        title: t("Outline"),
        items: [{ type: "list", id: "heading", items: list.map((h, k) => ({ id: String(h.i), label: indent.repeat(h.depth - least) + h.label, now: h.i === now, mark: state.changed.some((i) => i >= h.i && i < ends[k]) ? "wait" : "" })) }],
      });
    }
    return { name: a ? whereOf(a, 40) : "", board: a?.heading ?? "", sections };
  }

  /** The file was written: what is different from what the person last saw. */
  function follow() {
    news.items = changesOf(news.base, state.blocks);
    const key = (c) => JSON.stringify([c.before, c.after]);
    news.at = new Map(news.items.map((c) => [key(c), news.at.get(key(c)) ?? new Date().toISOString()]));
    news.items = news.items.map((c) => ({ ...c, time: news.at.get(key(c)) }));
    state.changed = news.items.filter((c) => c.after !== null).map((c) => c.at);
  }
  /** Goes to a change (where a part was taken out: to what follows it). */
  function goChange(k) {
    const c = news.items[k];
    if (!c) return;
    news.next = k + 1;
    article.querySelector(`.blk[data-i="${Math.min(c.at, state.blocks.length - 1)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  let shellDue = 0;
  function tellShell() {
    if (!shell.on || shellDue) return;
    shellDue = setTimeout(() => {
      shellDue = 0;
      const n = news.items.length;
      shell.tell("work", { kind: "md", title: file.name, path: file.file });
      shell.tell("tools", { items: n ? [{ type: "button", id: "next-change", label: t("{n} changed", { n }) + " ↓" }] : [] });
      shell.tell("selected", shellSelected());
      shell.tell("threads", shell.threads(state.threads.map(forShell), { active: state.active, listening: state.listening, nameOf }));
      shell.tell("changes", {
        items: news.items.map((c, k) => {
          const b = state.blocks[Math.min(c.at, state.blocks.length - 1)];
          return {
            id: String(k),
            title: b?.heading ?? t("Beginning"),
            where: c.after === null || !b ? "" : b.line === b.end ? t("line {a}", { a: b.line }) : t("lines {a}–{b}", { a: b.line, b: b.end }),
            at: c.time,
            before: c.show[0],
            after: c.show[1],
            actions: b ? [{ type: "button", id: `change:${k}`, label: t("Look at it"), look: true }] : [],
          };
        }),
        clear: { type: "button", id: "seen", label: t("Mark all as seen") },
      });
    }, 30);
  }
  const shellAsks = {
    act: (name, value) => {
      const key = String(name);
      if (key === "heading") article.querySelector(`.blk[data-i="${Number(value)}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" });
      else if (key === "next-change") goChange(news.next < news.items.length ? news.next : 0);
      else if (key.startsWith("change:")) goChange(Number(key.slice("change:".length)));
      else if (key === "seen") {
        Object.assign(news, { base: state.blocks, next: 0 });
        follow();
        mark();
      } else if (key === "rewrite" && state.bubble) {
        const { lines } = state.bubble.anchor;
        openEditor(state.blocks.findIndex((b) => b.line === lines[0] && b.end === lines[1]));
      }
    },
    say: async (text, { send = true } = {}) => {
      const b = state.bubble;
      const anchor = b?.anchor ?? null;
      try {
        await act({ op: "new", anchor, text, send });
      } catch (e) {
        console.error(e);
        return false;
      }
      if (send) told([{ board: boardOf(anchor), where: whereOf(anchor), text: text.slice(0, 2000) }]);
      // The place is done with, unless words of its own are still in its box.
      if (b && state.bubble === b && !(state.texts["bubble:" + b.key] ?? "").trim()) closeBubble();
      return true;
    },
    thread: async (threadId, op, text) => {
      if (op === "show") return void show(threadId);
      const x = state.threads.find((y) => y.id === threadId);
      if (!x || !["reply", "edit", "resolve", "send", "unsend", "drop"].includes(op)) return false;
      try {
        if (op === "send") await sendOne(threadId);
        else if (op === "reply") {
          await act({ op: "say", id: threadId, text, send: true });
          told([itemOf(x, text)]);
        } else if (op === "edit") await act({ op, id: threadId, ...(isDraft(x) ? { after: text === t("Deleted") ? "" : text } : { text }) });
        else await act({ op, id: threadId });
        return true;
      } catch (e) {
        console.error(e);
        return false;
      }
    },
    unpoint: () => {
      closeBubble();
      state.active = null;
      mark();
      renderPanel();
    },
  };
  if (shell.on) addEventListener("scroll", tellShell, { passive: true });

  // -- keeping up --

  async function loadComments() {
    try {
      const r = await api.comments(id);
      const sig = JSON.stringify(r);
      if (sig === state.seen) return;
      state.seen = sig;
      state.threads = r.threads;
      state.listening = r.listening;
      if (state.active && !openThreads().some((x) => x.id === state.active)) state.active = null;
      if (state.editing && !inState("pending").some((x) => x.id === state.editing)) state.editing = null;
      const edits = JSON.stringify(state.threads.filter((x) => x.edit).map((x) => [x.id, x.edit.after, stateOf(x), x.resolved]));
      if (edits !== state.edits) {
        state.edits = edits;
        const y = scrollY;
        renderDoc();
        scrollTo(0, y);
      } else mark();
      renderPanel();
    } catch {
      // The server is away for a moment: what was last read stays.
    }
  }

  renderDoc();
  news.base = state.blocks;
  renderPanel();
  if (innerWidth >= 900 && !EMBED) page.classList.add("panel-open");
  if (EMBED) {
    window.tomeEmbed = {
      setTheme: (theme) => applyTheme(theme),
      closeBubble: () => void closeBubble(),
      sendAll: () => void sendAll().catch((e) => console.error(e)),
      showPanel: (on) => {
        page.classList.toggle("panel-open", on ?? !page.classList.contains("panel-open"));
        placeBubble();
      },
      ...(shell.on ? shellAsks : {}),
    };
    // Esc: the box first; else the host's (the part being rewritten and the lists' boxes take theirs first).
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || e.isComposing || e.defaultPrevented) return;
      e.preventDefault();
      if (state.bubble) closeBubble();
      else if (shell.on && state.active) shellAsks.unpoint();
      else tell("escapeUnhandled");
    });
    addEventListener("resize", () => (shell.on ? renderBubble() : placeBubble()));
    sayReady();
  }
  await loadComments();
  setInterval(() => document.visibilityState === "visible" && loadComments().then(tellShell), 1500);

  // Embedded and out of sight (the host shows something else): no request stays open.
  let waiting = null;
  if (EMBED) {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) waiting?.abort();
      else loadComments();
    });
  }
  const shown = () =>
    new Promise((go) => {
      const on = () => {
        if (document.hidden) return;
        document.removeEventListener("visibilitychange", on);
        go();
      };
      document.addEventListener("visibilitychange", on);
    });

  // Follows the file: what something else wrote shows, the new and rewritten blocks marked.
  for (;;) {
    if (EMBED && document.hidden) await shown();
    try {
      waiting = EMBED ? new AbortController() : null;
      const r = await api.wait(id, state.rev, waiting?.signal);
      if (r.rev === null) {
        if (EMBED) closeBubble();
        root.innerHTML = `<div class="center"><div>${esc(t("This file was removed."))}</div><a href="/" target="_top">${esc(t("All files"))}</a></div>`;
        return;
      }
      if (r.rev === state.rev) continue;
      const before = state.blocks;
      const y = scrollY;
      state.rev = r.rev;
      state.text = r.text;
      // Embedded: the box stays open on its place.
      state.draft = state.bubble?.anchor ?? null;
      renderDoc();
      if (shell.on) follow();
      else state.changed = changedBlocks(before, state.blocks);
      mark();
      renderPanel();
      scrollTo(0, y);
    } catch (e) {
      if (EMBED && e?.name === "AbortError") continue;
      await sleep(2000);
    }
  }
}

const m = location.pathname.match(/^\/d\/([0-9a-f]{16})\/?$/);
if (m) showDoc(m[1]);
else showList();
