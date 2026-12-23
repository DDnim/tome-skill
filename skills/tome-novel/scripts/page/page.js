// A studio's page: `/` lists its works, `/w/<id>` shows one. The middle
// shows the work in one of the views its grammar names, and the thing in
// hand below it (its fields and its text). Anything can be pointed at (a
// thing, a line between two, a field, a passage, the whole work) and talked
// about on the right, where the moves are (buttons that go to the agent,
// or run a script of the studio) and the checks. The page follows the
// files: what an agent or a script changed is marked green and can be
// undone; a new thing it made is dashed until the person takes it.
import { changedBlocks, split } from "/doc.js";
import { PALETTE, VIEWS, bodyHtml, esc, layoutGraph, world } from "/views.js";

// ---- words ----

const zh = {
  "Works": "作品",
  "No work is open. An agent opens one with this studio's skill.": "还没有打开的作品。让 agent 用这个 studio 的 skill 打开一个。",
  "{n} open comments": "{n} 条未解决的评论",
  "Views": "看法",
  "Things": "东西",
  "Outputs": "产出",
  "Other works": "别的作品",
  "not written yet": "还没写",
  "Find…": "找…",
  "Moves": "动作",
  "Checks": "检查",
  "Comments": "评论",
  "rule": "规则",
  "ask": "判断",
  "format": "格式",
  "Ask the agent": "问 agent",
  "Agent listening": "Agent 在听",
  "Agent offline": "Agent 离线",
  "{n} queued": "排队 {n}",
  "Pointing at:": "指着：",
  "the whole work": "整个作品",
  "Ask about it, or say what to change…": "问它，或者让它改…",
  "Keep": "攒着",
  "Send": "发送",
  "Send all": "全部发送",
  "Pending": "待发",
  "Queued": "排队中",
  "Agent got it": "Agent 已收到",
  "Agent working": "Agent 在改",
  "Add": "补充",
  "Add a word: the agent hears it at its next step.": "补一句：Agent 下一步就会看到。",
  "Writing next to it.": "在它旁边写。",
  "Point at the next one to go on: this one is kept pending.": "接着指下一处：这一条会先攒着。",
  "Close": "关闭",
  "New": "新的",
  "Replied": "已回",
  "Running": "在跑",
  "Withdraw": "撤回",
  "Resolve": "解决",
  "Reply": "回复",
  "Delete": "删除",
  "Send this one": "单独发送",
  "You": "你",
  "Agent": "Agent",
  "Script": "脚本",
  "Move": "动作",
  "Check": "检查",
  "Changed {n} files": "改了 {n} 个文件",
  "Undo": "撤销",
  "Undone": "已撤销",
  "Take": "收下",
  "Drop": "不要",
  "Taken": "收下了",
  "Dropped": "不要了",
  "The agent changed {n} files": "agent 刚改了 {n} 个文件",
  "A script changed {n} files": "脚本刚改了 {n} 个文件",
  "{n} new things wait for you": "{n} 个新东西等你收下",
  "proposed by the agent, not in the work yet": "agent 提的，还没写进作品",
  "Point at one first: {kind}": "先指一个{kind}",
  "Fields": "字段",
  "Copy path": "复制路径",
  "Copied": "已复制",
  "nothing found": "没找到",
  "not taken yet": "还没收下",
  "{n} more": "还有 {n} 条",
  "No comments yet. Point at something and say what you think.": "还没有评论。指着一个东西说说。",
  "none": "没有",
  "Undid {n} files": "撤销了 {n} 个文件",
  "kept {n} changed since": "{n} 个之后又被改过，没动",
  "The studio's grammar has problems": "studio.json 有问题",
  "The work's files": "作品里的",
  "{n} things": "{n} 个",
  "the whole thing": "整个",
  "the whole file": "整个文件",
  "Click a thing, a line or a field, or select a passage, to comment. Moves and checks are on the right.": "点一个东西、一条关系或一个字段，或选中一段文字，就能评论；动作和检查在右边。",
  "Pick a work.": "选一个作品。",
  "Say how to change it…": "说说怎么改…",
  "Add to pending": "加入待发",
  "Close comment": "关闭批注",
  "Send comment": "发送批注",
  "Open the text": "打开正文",
  "Close the text": "收起",
  "Open it": "打开",
  "Its links": "连着的",
  "Point at": "指着",
  "File": "文件",
  "All of them": "全部",
  "In {view}": "{view}里的",
  "Look at it": "看它",
  "Mark all as seen": "都看过了",
  "Check: {id}": "查：{id}",
  "No rule found anything.": "规则没有查出什么。",
};
const ja = {
  "Works": "作品",
  "No work is open. An agent opens one with this studio's skill.": "開いている作品はありません。agent がこの studio の skill で開きます。",
  "{n} open comments": "未解決のコメント {n} 件",
  "Views": "ビュー",
  "Things": "もの",
  "Outputs": "成果",
  "Other works": "ほかの作品",
  "not written yet": "まだない",
  "Find…": "探す…",
  "Moves": "アクション",
  "Checks": "チェック",
  "Comments": "コメント",
  "rule": "ルール",
  "ask": "判断",
  "format": "形式",
  "Ask the agent": "agent に聞く",
  "Agent listening": "Agent 待機中",
  "Agent offline": "Agent オフライン",
  "{n} queued": "送信待ち {n}",
  "Pointing at:": "指している：",
  "the whole work": "作品全体",
  "Ask about it, or say what to change…": "質問するか、どう変えるかを書く…",
  "Keep": "保留",
  "Send": "送信",
  "Send all": "まとめて送信",
  "Pending": "保留中",
  "Queued": "送信待ち",
  "Agent got it": "Agent 受信済み",
  "Agent working": "Agent 作業中",
  "Add": "付け足す",
  "Add a word: the agent hears it at its next step.": "ひとこと付け足す：Agent は次の手順で読みます。",
  "Writing next to it.": "その横で書いています。",
  "Point at the next one to go on: this one is kept pending.": "次の場所を指して続ける：これは保留にしておきます。",
  "Close": "閉じる",
  "New": "新規",
  "Replied": "返信済み",
  "Running": "実行中",
  "Withdraw": "保留に戻す",
  "Resolve": "解決",
  "Reply": "返信",
  "Delete": "削除",
  "Send this one": "これだけ送信",
  "You": "あなた",
  "Agent": "Agent",
  "Script": "スクリプト",
  "Move": "アクション",
  "Check": "チェック",
  "Changed {n} files": "{n} ファイル変更",
  "Undo": "元に戻す",
  "Undone": "戻しました",
  "Take": "受け取る",
  "Drop": "いらない",
  "Taken": "受け取り済み",
  "Dropped": "見送り",
  "The agent changed {n} files": "agent が {n} ファイルを変更しました",
  "A script changed {n} files": "スクリプトが {n} ファイルを変更しました",
  "{n} new things wait for you": "新しいもの {n} 件が受け取り待ち",
  "proposed by the agent, not in the work yet": "agent の提案。まだ作品に入っていません",
  "Point at one first: {kind}": "先に{kind}を指してください",
  "Fields": "フィールド",
  "Copy path": "パスをコピー",
  "Copied": "コピーしました",
  "nothing found": "見つかりません",
  "not taken yet": "まだ受け取っていない",
  "{n} more": "ほか {n} 件",
  "No comments yet. Point at something and say what you think.": "コメントはまだありません。何かを指して話しかけてください。",
  "none": "なし",
  "Undid {n} files": "{n} ファイルを戻しました",
  "kept {n} changed since": "{n} 件はその後変更されたので残しました",
  "The studio's grammar has problems": "studio.json に問題があります",
  "The work's files": "作品のファイル",
  "{n} things": "{n} 件",
  "the whole thing": "全体",
  "the whole file": "ファイル全体",
  "Click a thing, a line or a field, or select a passage, to comment. Moves and checks are on the right.": "もの・線・フィールドをクリックするか、文章を選ぶとコメントできます。アクションとチェックは右側。",
  "Pick a work.": "作品を選んでください。",
  "Say how to change it…": "どう直すか書く…",
  "Add to pending": "保留に追加",
  "Close comment": "コメントを閉じる",
  "Send comment": "コメントを送信",
  "Open the text": "本文を開く",
  "Close the text": "閉じる",
  "Open it": "開く",
  "Its links": "つながり",
  "Point at": "指す先",
  "File": "ファイル",
  "All of them": "一覧",
  "In {view}": "{view}の中",
  "Look at it": "見る",
  "Mark all as seen": "すべて確認済みにする",
  "Check: {id}": "チェック：{id}",
  "No rule found anything.": "ルールでは何も見つかっていません。",
};
// ---- embedded in an app ----
// `?embed=team`, or a host object an app put in before the page's scripts
// (`window.tomeHost`: `{embed, lang, theme, post(message)}`, docs/EMBED.md).
// Then the page is the work alone: no bar of its own, the app's colours and
// language, a click on a thing, a line, a field or a passage starts a
// comment; it tells the host what happens (`post`) and the host drives it
// (`window.tomeEmbed`). Without either, nothing below changes the page.
const host = window.tomeHost ?? null;
const EMBED = new URLSearchParams(location.search).get("embed") === "team" || Boolean(host?.embed);
/** Tells the host (embedded, through the `post` it put in): `ready`, `commentsSent`, `escapeUnhandled`, `bubble`, `board`, `counts`, `serverLost`, `serverBack`. */
function tell(type, more = {}) {
  if (!EMBED || typeof host?.post !== "function") return;
  try {
    host.post({ type, ...more });
  } catch {
    // The host is gone: nobody to tell.
  }
}
/** The host's colours and fonts: CSS variables on the page (`--bg`, `--panel`…) and its scheme. */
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
/**
 * The app draws the bar, the comments and the details itself (docs/EMBED.md, sections 9–12): it is told them.
 * Asked for only in a shell: a server that still runs from before this file has no such file.
 */
const shell = EMBED && host?.shell ? (await import("/__tome/embed.js")).shellOf(host, tell) : { on: false, tell() {} };
/** A path of the page, embedded still when this one is (and still in the shell's frame). */
const here = (p) => (EMBED ? `${p}?embed=team${new URLSearchParams(location.search).get("host") === "shell" ? "&host=shell" : ""}` : p);
/** Embedded: `ready` once the work is drawn, after the next paint or a short timer (a page off screen paints no frame). */
let toldReady = false;
function sayReady(hint) {
  if (!EMBED || toldReady) return;
  toldReady = true;
  let said = false;
  const go = () => {
    if (said) return;
    said = true;
    tell("ready", { hint });
  };
  requestAnimationFrame(() => requestAnimationFrame(go));
  setTimeout(go, 120);
}
/** Embedded: what the host may call; the work's page adds to it. */
const driven = { setTheme: (theme) => applyTheme(theme) };
if (EMBED) window.tomeEmbed = driven;

const language = (EMBED && host?.lang) || navigator.language || "en";
const lang = language.startsWith("zh") ? "zh" : language.startsWith("ja") ? "ja" : "en";
export const tables = { zh, ja };
function t(text, values = {}) {
  let out = tables[lang]?.[text] ?? text;
  for (const [k, v] of Object.entries(values)) out = out.replace(`{${k}}`, String(v));
  return out;
}

// ---- the server ----

const WRITE = { "content-type": "application/json", "x-tome-studio": "1" };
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
  if (!res.ok) throw new Error(body?.detail || `HTTP ${res.status}`);
  return body;
}
const q = (params) => new URLSearchParams(params).toString();
const post = (url, body) => call(url, { method: "POST", headers: WRITE, body: JSON.stringify(body) });
const api = {
  works: () => call("/api/works"),
  work: (id) => call("/api/work?" + q({ id })),
  wait: (id, rev, listening, signal) => call("/api/wait?" + q({ id, rev, listening: listening ? "1" : "0" }), { signal }),
  file: (id, path, turn) => "/api/file?" + q(turn ? { id, path, turn } : { id, path }),
  blob: (id, hash) => fetch("/api/blob?" + q({ id, hash })).then((r) => (r.ok ? r.text() : null)),
  comment: (id, body) => post("/api/comments?" + q({ id }), body),
  move: (id, body) => post("/api/move?" + q({ id }), body),
  undo: (id, turn) => post("/api/undo?" + q({ id }), { turn }),
  proposal: (id, body) => post("/api/proposal?" + q({ id }), body),
};

// ---- small things ----

const root = document.getElementById("root");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const KEY = MAC ? { send: "⌘↵", pend: "⌥↵", all: "⇧⌘↵", undo: "⌘Z" } : { send: "Ctrl+↵", pend: "Alt+↵", all: "Ctrl+Shift+↵", undo: "Ctrl+Z" };
const lastOf = (x) => x.messages[x.messages.length - 1];
const stateOf = (x) => (x.run?.state === "running" ? "running" : lastOf(x)?.from !== "user" ? "answered" : !x.sent ? "pending" : !x.taken ? "queued" : "taken");
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const byQueue = (a, b) => cmp(a.sent ?? "", b.sent ?? "") || cmp(lastOf(a)?.at ?? "", lastOf(b)?.at ?? "") || a.n - b.n;
const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
/** How long an agent that took a comment and said nothing since counts as working on it. */
const WORKING_MS = 15 * 60 * 1000;
/** An agent took it and spoke of it lately (comment-status), or took it lately: it works on it now. */
const working = (x) => !x.resolved && stateOf(x) === "taken" && Date.now() - Date.parse(x.steps?.length ? x.steps[x.steps.length - 1].at : x.taken) < WORKING_MS;
/** A window too narrow for a bubble beside a place: it is a sheet along the bottom. */
const NARROW = () => matchMedia("(max-width: 699px)").matches;
function keyAction(e) {
  if (e.key !== "Enter" || e.isComposing) return null;
  if ((e.metaKey || e.ctrlKey) && e.shiftKey) return "all";
  if (e.metaKey || e.ctrlKey) return "send";
  if (e.altKey) return "pend";
  return null;
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? "") || e.target?.isContentEditable;
const isText = (p) => /\.(md|markdown|txt|log|csv|yaml|yml|json)$/i.test(p);
const X_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const UP_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M3.8 7.6L8 3.4l4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** A box as tall as what it holds (up to its limit). */
function growBox(box) {
  if (!box) return;
  box.style.height = "auto";
  box.style.height = Math.min(box.scrollHeight, 120) + "px";
}
const isImage = (p) => /\.(png|jpe?g|gif|webp|svg)$/i.test(p);

// ---- the list of works ----

async function showList() {
  let got;
  try {
    got = await api.works();
  } catch (e) {
    root.innerHTML = `<div class="center">${esc(e.message)}</div>`;
    sayReady();
    return;
  }
  document.title = got.studio.title;
  root.innerHTML =
    `<div class="list"><h1>${esc(got.studio.title)} <span class="dim mono">${esc(got.studio.name)}</span></h1>` +
    (got.works.length === 0 ? `<p class="dim">${esc(t("No work is open. An agent opens one with this studio's skill."))}</p>` : "") +
    got.works.map((w) => `<a class="list-row" href="${esc(here(`/w/${w.id}`))}"><b>${esc(w.title)}</b><span class="dim mono">${esc(w.dir)}</span>${w.open ? `<span class="count">${esc(t("{n} open comments", { n: w.open }))}</span>` : ""}</a>`).join("") +
    `</div>`;
  sayReady(t("Pick a work."));
}

// ---- one work ----

async function showWork(id) {
  const saved = (k, v) => {
    const key = `tome-studio:${id}:${k}`;
    if (v === undefined) {
      try {
        return JSON.parse(localStorage.getItem(key) ?? "null");
      } catch {
        return null;
      }
    }
    localStorage.setItem(key, JSON.stringify(v));
  };
  const state = {
    data: null,
    w: null,
    view: saved("view"),
    adhoc: null,
    allHits: new Set(),
    selected: null,
    file: null,
    pointer: null,
    texts: {},
    active: null,
    filter: "",
    sort: {},
    positions: saved("positions") ?? {},
    seenTurn: saved("seenTurn"),
    toast: null,
    old: new Map(),
    writing: false,
    // Embedded: the graph was panned or zoomed by hand (the host's fit leaves it).
    moved: false,
    // Embedded: the last press was on the work (the view, the thing in hand), not on the rail or the panel.
    downOnWork: false,
    // Embedded: what the host was last told.
    toldAlone: false,
    toldBubble: false,
    toldCounts: null,
    // In a shell: the text of the thing in hand is open below the view; the graph's camera; when the page was opened.
    reading: false,
    camera: null,
    box: null,
    opened: new Date().toISOString(),
  };
  root.innerHTML = `
    <div class="studio">
      <header class="top"></header>
      <nav class="rail"></nav>
      <main class="middle"><div class="stage"></div><section class="docpane" hidden></section></main>
      <aside class="panel"></aside>
      <div class="toast" hidden></div>
      ${shell.on ? '<div class="pins"></div>' : ""}
      <div class="bubble" hidden></div>
    </div>`;
  const page = root.firstElementChild;
  const top = page.querySelector(".top");
  const rail = page.querySelector(".rail");
  const stage = page.querySelector(".stage");
  const docpane = page.querySelector(".docpane");
  const panel = page.querySelector(".panel");
  const toastEl = page.querySelector(".toast");
  // The words in hand (C at what is pointed at), or the opened thread, next to its place.
  const bubble = page.querySelector(".bubble");

  try {
    state.data = await api.work(id);
  } catch (e) {
    root.innerHTML = `<div class="center"><div>${esc(e.message)}</div><a href="${esc(here("/"))}">${esc(t("Works"))}</a></div>`;
    sayReady();
    return;
  }

  // -- what the page reads from the data --

  const views = () => state.data.studio.views;
  const currentView = () => state.adhoc ?? views().find((v) => v.id === state.view) ?? views()[0];
  const threads = () => state.data.threads.filter((x) => !x.resolved);
  const inState = (st) => threads().filter((x) => stateOf(x) === st);
  const thing = (tid) => state.w.byId.get(tid);
  /** The last turn the page marks: ended, not undone, not dismissed, with something to show. */
  const shownTurn = () => state.data.turns.find((x) => x.ended && !x.undone && (x.changes.length || x.proposals.length)) ?? null;
  const undoable = () => state.data.turns.find((x) => x.ended && !x.undone && x.changes.length) ?? null;
  /** In a shell: the turns with changes the person has not said they saw (the last one, and any since the page was opened), the last first. */
  const unseenTurns = () => {
    const all = state.data.turns;
    const at = state.seenTurn ? all.findIndex((x) => x.id === state.seenTurn) : -1;
    const since = (at >= 0 ? all.slice(0, at) : all).filter((x) => x.ended && !x.undone && x.changes.length);
    return at >= 0 ? since : since.filter((x, i) => i === 0 || x.ended > state.opened);
  };
  /** The change of a file the page marks now. */
  const changeOf = (path) => {
    if (shell.on) return unseenTurns().flatMap((x) => x.changes).find((c) => c.path === path) ?? null;
    const turn = shownTurn();
    return turn && turn.id !== state.seenTurn ? turn.changes.find((c) => c.path === path) : null;
  };
  const changedPaths = () => {
    if (shell.on) return new Set(unseenTurns().flatMap((x) => x.changes.map((c) => c.path)));
    const turn = shownTurn();
    return turn && turn.id !== state.seenTurn ? new Set(turn.changes.map((c) => c.path)) : new Set();
  };
  const flagged = () => {
    const s = new Set();
    for (const c of state.data.checks) for (const h of c.hits ?? []) if (h.thing) s.add(h.thing);
    return s;
  };
  const label = (a) => {
    if (!a) return t("the whole work");
    if (a.label) return a.label;
    if (a.link) return `${state.w.name(thing(a.link.from))} — ${a.link.label ?? a.link.field} — ${state.w.name(thing(a.link.to))}`;
    const x = a.thing ? thing(a.thing) : null;
    const base = x ? `${x.kind} · ${state.w.name(x)}` : a.file ?? "";
    if (a.field) return `${base} · ${a.field}`;
    if (a.quote) return `${base} · “${a.quote.slice(0, 24)}${a.quote.length > 24 ? "…" : ""}”`;
    return base;
  };
  /** Embedded: a comment as the host hears it: which part of the work (`board`), the place on it (`where`), the words. */
  const sentItem = (a, text, where = null) => {
    const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
    const x = a?.thing ? thing(a.thing) : null;
    let board = state.data.work.title;
    let at = t("the whole work");
    if (a?.link) {
      board = `${state.w.name(thing(a.link.from))} — ${state.w.name(thing(a.link.to))}`;
      at = a.link.label ?? a.link.field;
    } else if (x || a?.file) {
      board = x ? `${x.kind} · ${state.w.name(x)}` : a.file;
      at = a.field ? a.field : a.quote ? `“${cut(a.quote, 60)}”` : t(x ? "the whole thing" : "the whole file");
    }
    return { board: cut(board, 120), where: cut(where ?? at, 120), text: cut(text, 2000) };
  };
  const tellSent = (items) => items.length && tell("commentsSent", { items: items.slice(0, 20) });

  // -- drawing --

  function render() {
    state.w = world(state.data);
    document.title = `${state.data.work.title} · ${state.data.studio.title}`;
    renderTop();
    renderRail();
    renderStage();
    renderDoc();
    renderPanel();
  }

  function renderTop() {
    const d = state.data;
    const turn = shownTurn();
    if (shell.on) return;
    const fresh = turn && turn.id !== state.seenTurn;
    const byScript = turn?.why?.move && !turn.why.threads;
    const queued = inState("queued").length;
    const n = d.checks.reduce((s, c) => s + (c.hits?.length ?? 0), 0);
    if (EMBED) {
      // Embedded: no bar of the page's own (the host has its toolbar); only what just changed, to undo it.
      top.innerHTML = fresh
        ? `<span class="changed-bar">${turn.changes.length ? esc(t(byScript ? "A script changed {n} files" : "The agent changed {n} files", { n: turn.changes.length })) : ""}${turn.proposals.length ? `${turn.changes.length ? " · " : ""}${esc(t("{n} new things wait for you", { n: turn.proposals.length }))}` : ""}` +
          (undoable()?.id === turn.id ? `<button class="link undo">${esc(t("Undo"))} <kbd>${KEY.undo}</kbd></button>` : "") +
          `<button class="link dismiss" title="×">×</button></span>`
        : "";
      return;
    }
    top.innerHTML =
      `<a class="back" href="/" title="${esc(t("Works"))}">‹</a><b class="name">${esc(d.work.title)}</b>` +
      `<span class="studio-name">${esc(d.studio.name)}</span><button class="path mono" title="${esc(t("Copy path"))}">${esc(d.work.dir)}</button><span class="grow"></span>` +
      (fresh
        ? `<span class="changed-bar">${turn.changes.length ? esc(t(byScript ? "A script changed {n} files" : "The agent changed {n} files", { n: turn.changes.length })) : ""}${turn.proposals.length ? `${turn.changes.length ? " · " : ""}${esc(t("{n} new things wait for you", { n: turn.proposals.length }))}` : ""}` +
          (undoable()?.id === turn.id ? `<button class="link undo">${esc(t("Undo"))} <kbd>${KEY.undo}</kbd></button>` : "") +
          `<button class="link dismiss" title="×">×</button></span>`
        : "") +
      `<button class="btn checks-btn">${esc(t("Checks"))} <span class="n${n ? " bad" : ""}">${n}</span></button>` +
      pillHtml(d, queued);
  }

  /** Where the agent is: working on what it took (and how many of those it answered), listening, or away. */
  function pillHtml(d, queued) {
    const busy = threads().filter(working);
    if (busy.length) {
      const last = busy.map((x) => x.taken).sort().pop();
      const group = d.threads.filter((x) => x.taken === last && !x.run);
      const done = group.filter((x) => x.resolved || stateOf(x) === "answered").length;
      return `<span class="agent-pill working"><i></i>${esc(t("Agent working"))}${group.length > 1 ? ` · ${done}/${group.length}` : ""}</span>`;
    }
    return `<span class="agent-pill${d.listening ? " on" : queued ? " queued" : ""}"><i></i>${esc(d.listening ? t("Agent listening") : queued ? `${t("{n} queued", { n: queued })} · ${t("Agent offline")}` : t("Agent offline"))}</span>`;
  }

  function renderRail() {
    if (shell.on) return;
    const d = state.data;
    const cur = currentView();
    const counts = {};
    for (const x of d.things) if (!x.proposed) counts[x.kind] = (counts[x.kind] ?? 0) + 1;
    const files = new Set(d.files);
    const focused = document.activeElement?.classList?.contains("find");
    rail.innerHTML =
      `<input class="find" placeholder="${esc(t("Find…"))}" value="${esc(state.filter)}"><div class="found"></div>` +
      `<h4>${esc(t("Views"))}</h4>` +
      views()
        .map((v, i) => `<button class="v${!state.adhoc && v.id === cur.id ? " on" : ""}" data-view="${esc(v.id)}"><span class="vt">${esc(v.type)}</span>${esc(v.id)}${i < 9 ? `<kbd>${i + 1}</kbd>` : ""}</button>`)
        .join("") +
      `<h4>${esc(t("Things"))}</h4>` +
      Object.keys(d.studio.things)
        .map((k, i) => `<button class="v kindrow${state.adhoc?.things?.[0] === k ? " on" : ""}" data-kind="${esc(k)}"><i class="d" style="background:${PALETTE[i % PALETTE.length]}"></i>${esc(k)}<span class="n">${counts[k] ?? 0}</span></button>`)
        .join("") +
      (d.studio.outputs.length
        ? `<h4>${esc(t("Outputs"))}</h4>` + d.studio.outputs.map((o) => `<button class="v out${files.has(o.file) ? "" : " missing"}${state.file === o.file ? " on" : ""}" data-file="${esc(o.file)}">${esc(o.file)}${files.has(o.file) ? "" : `<span class="n">${esc(t("not written yet"))}</span>`}</button>`).join("")
        : "") +
      (d.others.length && !EMBED ? `<h4>${esc(t("Other works"))}</h4>` + d.others.map((o) => `<a class="v" href="/w/${esc(o.id)}">${esc(o.title)}</a>`).join("") : "");
    if (focused) {
      const f = rail.querySelector(".find");
      f.focus();
      f.setSelectionRange(f.value.length, f.value.length);
    }
    renderFound();
  }

  function renderFound() {
    const box = rail.querySelector(".found");
    const qy = state.filter.trim().toLowerCase();
    if (!qy || currentView().type === "table") return void (box.innerHTML = "");
    const hits = state.data.things.filter((x) => (state.w.name(x) + " " + x.name + " " + (x.body ?? "")).toLowerCase().includes(qy)).slice(0, 12);
    box.innerHTML = hits.length ? hits.map((x) => `<button class="hit" data-go="${esc(x.id)}"><span class="dim">${esc(x.kind)}</span> ${esc(state.w.name(x))}</button>`).join("") : `<div class="dim small">${esc(t("nothing found"))}</div>`;
  }

  function viewCtx() {
    return { changed: changedPaths(), flagged: flagged(), filter: state.filter, sort: state.sort };
  }

  function renderStage() {
    const v = currentView();
    const draw = VIEWS[v.type];
    const scroll = [stage.scrollLeft, stage.scrollTop];
    const ctx = viewCtx();
    if (v.type === "graph") {
      const kept = state.positions[v.id] ?? {};
      ctx.kept = kept;
      const things = state.data.things.filter((x) => v.things.includes(x.kind));
      const ids = new Set(things.map((x) => x.id));
      const edges = state.data.edges.filter((e) => ids.has(e.from) && ids.has(e.to) && (!v.links || v.links.includes(e.link)));
      // A new thing is laid out among the ones already placed, which stay where they are.
      ctx.positions = { ...layoutGraph(things, edges, kept) };
      state.positions[v.id] = { ...kept, ...ctx.positions };
    }
    const out = draw(state.w, v, ctx);
    stage.className = `stage ${v.type}`;
    stage.innerHTML = out.html;
    state.drawn = { view: v, ...out };
    state.camera = null;
    if (v.type === "graph") wireGraph(out);
    if (v.type === "doc" && out.file) loadManuscriptFile(out.file);
    [stage.scrollLeft, stage.scrollTop] = scroll;
    docpane.hidden = v.type === "doc" ? !state.file : !(state.selected || state.file);
    mark();
  }

  async function loadManuscriptFile(file) {
    const box = stage.querySelector(".manuscript");
    try {
      const res = await fetch(api.file(id, file));
      const text = res.ok ? await res.text() : "";
      box.innerHTML = `<article class="ms-part" data-file="${esc(file)}"><div class="ms-body" data-file="${esc(file)}">${bodyHtml(text, 1).html}</div></article>`;
    } catch {
      box.innerHTML = `<p class="dim">${esc(file)}: ${esc(t("not written yet"))}</p>`;
    }
  }

  /** Marks what is selected and pointed at, without drawing again. */
  function mark() {
    if (shell.on) docpane.hidden = !paneOpen();
    for (const el of page.querySelectorAll(".sel, .pointed")) el.classList.remove("sel", "pointed");
    for (const el of [...stage.querySelectorAll(".working"), ...docpane.querySelectorAll(".working")]) el.classList.remove("working");
    // What the agent works on now.
    for (const x of threads().filter(working)) for (const el of placesOf(x.anchor)) el.classList.add("working");
    if (state.selected) for (const el of stage.querySelectorAll(`[data-thing="${CSS.escape(state.selected)}"]`)) el.classList.add("sel");
    const p = state.pointer;
    if (p?.link && state.drawn?.edges) {
      const i = state.drawn.edges.findIndex((e) => e.from === p.link.from && e.to === p.link.to && e.field === p.link.field);
      stage.querySelector(`[data-edge="${i}"]`)?.classList.add("pointed");
    }
    if (shell.on && p?.quote) for (const el of placesOf(p)) if (el.matches(".blk")) el.classList.add("pointed");
    if (shell.on && p?.field) stage.querySelector(`tr[data-thing="${CSS.escape(p.thing)}"] td[data-field="${CSS.escape(p.field)}"]`)?.classList.add("pointed");
    if (p?.field) docpane.querySelector(`.field[data-field="${CSS.escape(p.field)}"]`)?.classList.add("pointed");
    // Embedded: the thing in hand is the part shown alone (Esc closes it before the host's own).
    const alone = !docpane.hidden && Boolean(state.selected || state.file);
    if (EMBED && alone !== state.toldAlone) {
      state.toldAlone = alone;
      tell("board", { open: alone });
    }
    const pointing = panel.querySelector(".pointing b");
    if (pointing) pointing.textContent = label(state.pointer);
    panel.querySelector(".pointing .unpoint")?.toggleAttribute("hidden", !state.pointer);
    for (const b of panel.querySelectorAll(".move[data-on]")) {
      const kind = b.dataset.on;
      const x = state.pointer?.thing ? thing(state.pointer.thing) : null;
      const ok = x && x.kind === kind && !x.proposed;
      b.disabled = !ok && !b.classList.contains("running");
      b.querySelector(".on").textContent = ok ? `· ${state.w.name(x)}` : "";
      b.title = ok ? b.dataset.say : t("Point at one first: {kind}", { kind });
    }
    renderBubble();
    if (shell.on) {
      renderPins();
      tellShell();
    }
  }

  /** The elements that show a place on the page now (a thing in the view, a link, a field of the thing in hand). */
  function placesOf(a) {
    if (!a) return [];
    if (a.link && state.drawn?.edges) {
      const i = state.drawn.edges.findIndex((e) => e.from === a.link.from && e.to === a.link.to && e.field === a.link.field);
      const edge = i >= 0 ? stage.querySelector(`[data-edge="${i}"]`) : null;
      return edge ? [edge] : [];
    }
    const out = [];
    if (shell.on && a.quote) {
      // The passage itself, where its text is on the page (the view's, or the one open below it).
      const of = a.thing ? `[data-thing="${CSS.escape(a.thing)}"]` : `[data-file="${CSS.escape(a.file ?? "")}"]`;
      const [from, to] = a.lines ?? [0, 0];
      const found = [...stage.querySelectorAll(`.ms-body${of} .blk`), ...(docpane.hidden ? [] : docpane.querySelectorAll(`.body${of} .blk`))].filter((el) => {
        const [l1, l2] = el.dataset.lines.split("-").map(Number);
        return l1 <= to && from <= l2;
      });
      if (found.length) return found;
    }
    if (shell.on && a.file && a.file === state.file && !docpane.hidden) return [docpane.querySelector("header")].filter(Boolean);
    if (shell.on && a.field) {
      const cell = stage.querySelector(`tr[data-thing="${CSS.escape(a.thing ?? "")}"] td[data-field="${CSS.escape(a.field)}"]`);
      if (cell) return [cell];
    }
    if (a.field && a.thing === state.selected) {
      const f = docpane.querySelector(`.field[data-field="${CSS.escape(a.field)}"]`);
      if (f && !docpane.hidden) out.push(f);
    }
    if (a.thing) {
      const el = (shell.on ? stage.querySelector(`h2[data-thing="${CSS.escape(a.thing)}"]`) : null) ?? stage.querySelector(`[data-thing="${CSS.escape(a.thing)}"]`);
      if (el) out.push(el);
    }
    return out;
  }

  /** What the bubble shows: the words in hand at what is pointed at ({draft}), or the opened thread ({thread}); null: none. */
  function bubbleSubject() {
    // In a shell the threads are the shell's, and on a phone there is one box, the shell's.
    if (shell.on) return state.writing && !NARROW() && state.pointer && placesOf(state.pointer).length ? { draft: true, a: state.pointer } : null;
    if (state.writing && state.pointer && placesOf(state.pointer).length) return { draft: true, a: state.pointer };
    const x = state.active ? state.data.threads.find((u) => u.id === state.active && !u.resolved) : null;
    if (x?.anchor && placesOf(x.anchor).length) return { thread: x, a: x.anchor };
    return null;
  }
  const bubbleOn = (tid) => {
    const s = bubbleSubject();
    return tid === null ? Boolean(s?.draft) : s?.thread?.id === tid;
  };

  function renderBubble() {
    const s = bubbleSubject();
    const key = s ? (s.draft ? "new" : `t:${s.thread.id}`) : "";
    const sig = s ? JSON.stringify(shell.on ? [key, s.a] : [key, s.draft ? label(s.a) : s.thread, state.texts]) : "";
    if (EMBED && Boolean(s) !== Boolean(state.toldBubble)) {
      state.toldBubble = Boolean(s);
      tell("bubble", { open: state.toldBubble });
    }
    if (!s) {
      bubble.hidden = true;
      bubble.innerHTML = "";
      bubble.dataset.sig = "";
      bubble.dataset.key = "";
      return;
    }
    if (bubble.dataset.sig !== sig) {
      const focused = document.activeElement?.closest?.(".bubble .composer")?.dataset.key;
      const caret = focused ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
      bubble.classList.toggle("pin-bubble", shell.on);
      bubble.innerHTML = shell.on
        ? formHtml(s.a)
        : s.draft
        ? `<div class="thread on"><div class="thread-head"><span class="chip pending">${esc(t("New"))}</span><span class="right"><button class="link close" title="${esc(t("Close"))} (esc)">×</button></span></div>` +
          `<div class="target">${esc(label(s.a))}</div>` +
          `<div class="composer" data-key="new"><textarea rows="3" placeholder="${esc(t("Ask about it, or say what to change…"))}">${esc(state.texts.new ?? "")}</textarea>` +
          `<div class="actions"><button class="pend">${esc(t("Keep"))} <kbd>${KEY.pend}</kbd></button><button class="primary submit">${esc(t("Send"))} <kbd>${KEY.send}</kbd></button></div></div>` +
          `<div class="bubble-foot">${esc(t("Point at the next one to go on: this one is kept pending."))}</div></div>`
        : card(s.thread, true);
      const opened = bubble.dataset.key !== key;
      bubble.dataset.sig = sig;
      bubble.dataset.key = key;
      // Embedded: a new place takes the words at once.
      if (EMBED && s.draft && (opened || shell.on) && !focused) requestAnimationFrame(() => bubble.querySelector('.composer[data-key="new"] textarea')?.focus());
      if (focused) {
        const box = bubble.querySelector(`.composer[data-key="${CSS.escape(focused)}"] textarea`);
        if (box) {
          box.focus();
          if (caret) box.setSelectionRange(caret[0], caret[1]);
        }
      }
    }
    placeBubble();
    // Measured once it is in sight.
    if (shell.on) growBox(bubble.querySelector("textarea"));
  }

  /** In a shell: the box beside the place, one line that grows (the same as the other tome skills'). */
  function formHtml(a) {
    const name = a.field ?? (a.quote ? `“${a.quote.replace(/\s+/g, " ").slice(0, 24)}”` : a.link ? a.link.label || a.link.field : a.thing ? state.w.name(thing(a.thing)) : a.file ?? "");
    const icon = (cls, title, svg) => `<button type="button" class="${cls}" title="${esc(title)}" aria-label="${esc(title)}">${svg}</button>`;
    return (
      `<form class="pin-form composer" data-key="new"><label title="${esc(label(a))}">${esc(name)}</label>` +
      `<textarea rows="1" placeholder="${esc(t("Say how to change it…"))}" aria-label="${esc(label(a))}">${esc(state.texts.new ?? "")}</textarea>` +
      icon("x close", t("Close comment"), X_ICON) +
      `<button type="button" class="keep pend">${esc(t("Add to pending"))} <kbd>${KEY.pend}</kbd></button>` +
      icon("up submit", t("Send comment"), UP_ICON) +
      `</form>`
    );
  }

  /** Puts the bubble beside its place, inside the middle of the page; out of sight: hidden. */
  function placeBubble() {
    const s = bubble.firstChild ? bubbleSubject() : null;
    const el = s ? placesOf(s.a)[0] : null;
    if (!el) return void (bubble.hidden = true);
    let r = shell.on ? rectOf(el) : el.getBoundingClientRect();
    // Embedded: a field's row has no box of its own (display: contents): the box of its name and value.
    if (EMBED && !r.width && !r.height && el.children.length) {
      const rs = [...el.children].map((c) => c.getBoundingClientRect());
      const [left, top] = [Math.min(...rs.map((x) => x.left)), Math.min(...rs.map((x) => x.top))];
      const [right, bottom] = [Math.max(...rs.map((x) => x.right)), Math.max(...rs.map((x) => x.bottom))];
      r = { left, top, right, bottom };
    }
    const box = page.querySelector(".middle").getBoundingClientRect();
    if (r.bottom < box.top || r.top > box.bottom || r.right < box.left || r.left > box.right) return void (bubble.hidden = true);
    bubble.hidden = false;
    if (NARROW()) {
      bubble.style.left = bubble.style.top = "";
      return;
    }
    const w = bubble.offsetWidth;
    const h = bubble.offsetHeight;
    if (shell.on) {
      // Under its place (over it when there is no room), where the place is in sight.
      const seen = (docpane.contains(el) ? docpane : stage).getBoundingClientRect();
      if (r.bottom < seen.top || r.top > seen.bottom) return void (bubble.hidden = true);
      const under = Math.min(r.bottom, seen.bottom) + 8;
      const y = under + h <= box.bottom - 8 ? under : Math.max(r.top, seen.top) - h - 8;
      bubble.style.left = clamp(r.left, box.left + 8, Math.max(box.left + 8, box.right - w - 8)) + "px";
      bubble.style.top = clamp(y, box.top + 8, Math.max(box.top + 8, box.bottom - h - 8)) + "px";
      return;
    }
    let left = r.right + 10;
    if (left + w > box.right - 8) left = r.left - w - 10;
    left = clamp(left, box.left + 8, Math.max(box.left + 8, box.right - w - 8));
    const top = clamp(r.top - 8, box.top + 8, Math.max(box.top + 8, box.bottom - h - 8));
    bubble.style.left = left + "px";
    bubble.style.top = top + "px";
  }
  /** In a shell: the comments' pins on the work now, each with the element it is on. */
  let pins = [];
  // The graph pans and zooms, the views scroll: the bubble follows its place.
  (function follow() {
    if (bubble.firstChild) placeBubble();
    if (shell.on) placePins();
    requestAnimationFrame(follow);
  })();

  /** Writing at what is pointed at moves on: the words in hand are kept pending at the place they were for. */
  async function keepWords(before) {
    const text = (state.texts.new ?? "").trim();
    if (!before || !text) return;
    state.texts.new = "";
    const kept = await act(() => api.comment(id, { op: "new", anchor: { ...before, label: label(before) }, text, send: false }));
    if (!kept && shell.on && !(state.texts.new ?? "").trim()) {
      // Not saved: the words come back, at the place they were for.
      Object.assign(state, { pointer: before, writing: true });
      state.texts.new = text;
      renderPanel();
    }
  }
  /** Called with the pointer before a change of it: while writing beside a place, the next place takes over. */
  function repointed(before) {
    if (!state.writing || !before || JSON.stringify(before) === JSON.stringify(state.pointer)) return;
    void keepWords(before);
    if (!state.pointer || !placesOf(state.pointer).length) state.writing = false;
  }

  /** Closes the bubble: words in hand stay in the panel's box; the opened thread is put down. */
  function closeBubble() {
    if (shell.on) {
      // In a shell the words are kept pending at their place, as when the next place is pointed at.
      const at = state.pointer;
      if (state.writing) state.writing = false;
      else state.active = null;
      renderPanel();
      return void keepWords(at);
    }
    if (bubbleOn(null)) state.writing = false;
    else state.active = null;
    renderPanel();
  }

  // -- the graph: drag a thing, pan, zoom --

  function wireGraph(out) {
    const svg = stage.querySelector("svg.graph");
    if (!svg) return;
    let box = svg.dataset.box.split(" ").map(Number);
    const setBox = () => {
      svg.setAttribute("viewBox", box.join(" "));
      if (shell.on) {
        state.box = box;
        tellShell();
      }
    };
    if (shell.on) {
      // Drawn again (a file changed): the camera stays where the person put it.
      if (state.moved && state.box) box = state.box;
      const size = () => svg.getBoundingClientRect();
      state.camera = {
        scale: () => Math.min(size().width / box[2], size().height / box[3]) || 1,
        zoomBy: (k) => {
          const f = 1 / k;
          box = [box[0] + (box[2] * (1 - f)) / 2, box[1] + (box[3] * (1 - f)) / 2, box[2] * f, box[3] * f];
          state.moved = true;
          setBox();
        },
        /** Brings a thing that is out of sight to the middle. */
        show: (tid) => {
          const p = out.positions[tid];
          const n = svg.querySelector(`[data-thing="${CSS.escape(tid)}"]`)?.getBoundingClientRect();
          const s = size();
          if (!p || !n || (n.left >= s.left && n.right <= s.right && n.top >= s.top && n.bottom <= s.bottom)) return;
          box = [p[0] - box[2] / 2, p[1] - box[3] / 2, box[2], box[3]];
          state.moved = true;
          setBox();
        },
      };
      setBox();
    }
    const toSvg = (e) => {
      const r = svg.getBoundingClientRect();
      const s = Math.max(box[2] / r.width, box[3] / r.height);
      const ox = (r.width * s - box[2]) / 2;
      const oy = (r.height * s - box[3]) / 2;
      return [box[0] + (e.clientX - r.left) * s - ox, box[1] + (e.clientY - r.top) * s - oy, s];
    };
    let drag = null;
    svg.addEventListener("pointerdown", (e) => {
      const node = e.target.closest(".node");
      const [x, y] = toSvg(e);
      drag = node ? { node, id: node.dataset.thing, x, y, moved: false } : e.target.closest(".edge") ? null : { pan: true, cx: e.clientX, cy: e.clientY, box: [...box], moved: false };
      if (drag) {
        try {
          svg.setPointerCapture(e.pointerId);
        } catch {
          // a pointer the page did not see go down
        }
      }
    });
    svg.addEventListener("pointermove", (e) => {
      if (!drag) return;
      if (drag.pan) {
        const r = svg.getBoundingClientRect();
        const s = Math.max(box[2] / r.width, box[3] / r.height);
        box = [drag.box[0] - (e.clientX - drag.cx) * s, drag.box[1] - (e.clientY - drag.cy) * s, box[2], box[3]];
        drag.moved = drag.moved || Math.abs(e.clientX - drag.cx) + Math.abs(e.clientY - drag.cy) > 3;
        if (drag.moved) state.moved = true;
        return setBox();
      }
      const [x, y] = toSvg(e);
      if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 4) return;
      drag.moved = true;
      const p = out.positions[drag.id];
      p[0] += x - drag.x;
      p[1] += y - drag.y;
      drag.x = x;
      drag.y = y;
      const v = currentView();
      // Draw again with the new place; keep where the camera is.
      const keep = [...box];
      state.positions[v.id] = { ...(state.positions[v.id] ?? {}), ...out.positions };
      const again = VIEWS.graph(state.w, v, { ...viewCtx(), positions: state.positions[v.id] });
      const fresh = new DOMParser().parseFromString(`<div>${again.html}</div>`, "text/html").querySelector("svg.graph");
      svg.innerHTML = fresh.innerHTML;
      box = keep;
      setBox();
      state.drawn.edges = again.edges;
      mark();
    });
    svg.addEventListener("pointerup", (e) => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (d.moved && !d.pan) {
        saved("positions", state.positions);
        return;
      }
      if (d.moved) return;
      const edge = e.target.closest(".edge");
      if (d.node) select(d.id);
      else if (edge) {
        const x = state.drawn.edges[Number(edge.dataset.edge)];
        if (x) pointAt({ link: { from: x.from, to: x.to, field: x.field, label: x.label } });
      } else if (shell.on) closeFocus();
      else pointAt(null);
    });
    // From the keyboard (or a click that came without a pointer): Enter on a thing or a line.
    svg.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const node = e.target.closest(".node");
      if (node) select(node.dataset.thing);
    });
    svg.addEventListener("click", (e) => {
      const edge = e.target.closest(".edge");
      // A press on a line begins no drag, so it comes here (in a shell; elsewhere it is not heard).
      if (e.detail !== 0 && !(shell.on && edge)) return;
      const node = e.target.closest(".node");
      if (node) select(node.dataset.thing);
      else if (edge) {
        const x = state.drawn.edges[Number(edge.dataset.edge)];
        if (x) pointAt({ link: { from: x.from, to: x.to, field: x.field, label: x.label } });
      }
    });
    svg.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const [x, y] = toSvg(e);
        const f = Math.exp(e.deltaY * 0.0015);
        box = [x - (x - box[0]) * f, y - (y - box[1]) * f, box[2] * f, box[3] * f];
        state.moved = true;
        setBox();
      },
      { passive: false },
    );
  }

  // -- the thing in hand --

  /** The things that link here: a chip each, or, past 8 of one kind through one field, one chip that opens them as a table. */
  function inChips(incoming) {
    const groups = new Map();
    for (const e of incoming) {
      const k = `${thing(e.from)?.kind}\u0000${e.field}`;
      groups.set(k, [...(groups.get(k) ?? []), e]);
    }
    return [...groups.values()]
      .map((es) => {
        if (es.length <= 8) return es.map((e) => `<button class="chip-link" data-go="${esc(e.from)}">${esc(state.w.name(thing(e.from)))}<i>${esc(e.label)}</i></button>`).join("");
        const kind = thing(es[0].from)?.kind ?? "";
        return `<button class="chip-link many" data-many="${esc(kind)}" data-ids="${esc(es.map((e) => e.from).join("\n"))}">${esc(kind)} × ${es.length}<i>${esc(es[0].label)}</i></button>`;
      })
      .join("");
  }

  async function renderDoc() {
    const v = currentView();
    if (!state.selected && !state.file) {
      docpane.hidden = true;
      docpane.innerHTML = "";
      return;
    }
    docpane.hidden = v.type === "doc" && !state.file;
    if (state.file) return renderFileDoc(state.file);
    const x = thing(state.selected);
    if (!x) {
      state.selected = null;
      docpane.hidden = true;
      return;
    }
    const def = state.data.studio.things[x.kind];
    const fields = Object.keys(def.fields ?? {});
    for (const l of state.data.studio.links) if (l.from === x.kind && !fields.includes(l.field)) fields.push(l.field);
    const extra = Object.keys(x.values).filter((f) => !fields.includes(f));
    const proposal = x.proposed ? state.data.proposals.find((p) => p.path === x.path && p.turn === x.proposed) : null;
    const incoming = state.data.edges.filter((e) => e.to === x.id);
    const hits = state.data.checks.flatMap((c) => (c.hits ?? []).filter((h) => h.thing === x.id).map((h) => ({ ...h, check: c })));
    const problems = state.data.problems.filter((p) => p.thing === x.id);
    let media = "";
    if (def.source === "files") {
      if (isImage(x.path)) media = `<img class="media" src="${esc(api.file(id, x.path, x.proposed))}" alt="${esc(x.name)}">`;
      else if (isText(x.path)) media = `<pre class="media-text" data-src="${esc(api.file(id, x.path, x.proposed))}"></pre>`;
    }
    const changed = changeOf(x.note ?? x.path);
    let changedSet = new Set();
    if (changed?.was && x.body !== undefined) {
      const key = changed.was;
      if (!state.old.has(key)) state.old.set(key, await api.blob(id, key));
      const old = state.old.get(key);
      if (old !== null && old !== undefined) {
        const body = (s) => s.replace(/^---\n[\s\S]*?\n---[ \t]*\n?/, "");
        changedSet = new Set(changedBlocks(split(body(old)).blocks, split(x.body).blocks));
      }
    }
    if (state.selected !== x.id || state.file) return;
    const body = bodyHtml(x.body, x.bodyLine, changedSet);
    docpane.innerHTML =
      `<header><span class="kind" style="--c:${PALETTE[state.w.kindIndex(x.kind) % PALETTE.length]}">${esc(x.kind)}</span><b>${esc(state.w.name(x))}</b>` +
      `<button class="path mono" title="${esc(t("Copy path"))}" data-path="${esc(state.data.work.dir + "/" + (x.note ?? x.path))}">${esc(x.path)}${x.row ? `:${x.row}` : ""}</button><span class="grow"></span><button class="link close" title="esc">×</button></header>` +
      (proposal ? `<div class="proposal-bar"><span>${esc(t("proposed by the agent, not in the work yet"))}</span><button class="small primary take" data-turn="${esc(proposal.turn)}" data-path="${esc(proposal.path)}">${esc(t("Take"))}</button><button class="small drop-p" data-turn="${esc(proposal.turn)}" data-path="${esc(proposal.path)}">${esc(t("Drop"))}</button></div>` : "") +
      (hits.length || problems.length ? `<div class="hits">${hits.map((h) => `<div class="hit-row ${esc(h.check.level)}">${esc(h.say)}</div>`).join("")}${problems.map((p) => `<div class="hit-row bad">${esc(p.field ?? "")}: ${esc(p.problem)}</div>`).join("")}</div>` : "") +
      media +
      `<div class="fields">${[...fields, ...extra].map((f) => `<div class="field" data-field="${esc(f)}"><span class="fl">${esc(f)}</span><span class="fv">${state.w.show(x, f)}</span></div>`).join("")}` +
      (incoming.length ? `<div class="field in"><span class="fl">←</span><span class="fv">${inChips(incoming)}</span></div>` : "") +
      `</div>` +
      (body.html ? `<div class="body" data-thing="${esc(x.id)}">${body.html}</div>` : "");
    const pre = docpane.querySelector("pre.media-text");
    if (pre) fetch(pre.dataset.src).then((r) => r.text()).then((s) => (pre.textContent = s.slice(0, 200000)));
    mark();
  }

  async function renderFileDoc(file) {
    let text = "";
    try {
      const res = await fetch(api.file(id, file));
      text = res.ok ? await res.text() : "";
    } catch {
      text = "";
    }
    if (state.file !== file) return;
    const changed = changeOf(file);
    let changedSet = new Set();
    if (changed && /\.md$/i.test(file)) {
      const old = changed.was ? await api.blob(id, changed.was) : "";
      changedSet = new Set(changedBlocks(split(old ?? "").blocks, split(text).blocks));
    }
    const md = /\.(md|markdown)$/i.test(file);
    docpane.innerHTML =
      `<header><span class="kind">${esc(t("Outputs"))}</span><b>${esc(file)}</b><button class="path mono" data-path="${esc(state.data.work.dir + "/" + file)}">${esc(file)}</button><span class="grow"></span><button class="link close">×</button></header>` +
      (text ? (md ? `<div class="body" data-file="${esc(file)}">${bodyHtml(text, 1, changedSet).html}</div>` : `<pre class="media-text${changed ? " changed" : ""}">${esc(text)}</pre>`) : `<p class="dim pad">${esc(t("not written yet"))}</p>`);
    if (shell.on) mark();
  }

  // -- the panel: moves, checks, comments --

  function tellCounts() {
    const pending = inState("pending").length;
    const counts = `${pending}/${threads().length}`;
    if (!EMBED || counts === state.toldCounts) return;
    state.toldCounts = counts;
    tell("counts", { pending, open: threads().length });
  }

  function renderPanel() {
    const focused = document.activeElement?.closest?.(".composer")?.dataset.key;
    const caret = focused ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    const d = state.data;
    const running = new Set(threads().filter((x) => x.run?.state === "running").map((x) => x.move?.id));
    const moves = d.studio.moves
      .map((m) => `<button class="move${m.run ? " run" : ""}${running.has(m.id) ? " running" : ""}" data-move="${esc(m.id)}"${m.on ? ` data-on="${esc(m.on)}"` : ""} data-say="${esc(m.say ?? "")}" title="${esc(m.say ?? "")}">${m.run ? "▶ " : ""}${esc(m.id)}<span class="on"></span>${running.has(m.id) ? ` · ${esc(t("Running"))}` : ""}</button>`)
      .join("");
    const checkRows = [];
    for (const c of d.checks) {
      if (c.ask) checkRows.push(`<div class="check ask"><span class="tag">${esc(t("ask"))}</span><span class="say">${esc(c.id)}</span><button class="small ask-btn" data-check="${esc(c.id)}">${esc(t("Ask the agent"))}</button></div>`);
      else if (c.error) checkRows.push(`<div class="check bad"><span class="tag">${esc(t("rule"))}</span><span class="say">${esc(c.id)}: ${esc(c.error)}</span></div>`);
      else {
        // A rule that finds many: the first few, then how many more (every one is marked where it is).
        const shown = state.allHits.has(c.id) ? c.hits : c.hits.slice(0, 5);
        for (const h of shown) checkRows.push(`<div class="check ${esc(c.level)}${h.proposed ? " untaken" : ""}"${h.thing ? ` data-go="${esc(h.thing)}"` : ""}><span class="tag">${esc(t("rule"))}</span><span class="say">${esc(h.say)}${h.proposed ? ` <i class="dim">${esc(t("not taken yet"))}</i>` : ""}</span></div>`);
        if (c.hits.length > shown.length) checkRows.push(`<button class="check more" data-more="${esc(c.id)}"><span class="tag"></span><span class="say dim">${esc(t("{n} more", { n: c.hits.length - shown.length }))}</span></button>`);
      }
    }
    for (const p of d.problems) checkRows.push(`<div class="check bad"${p.thing ? ` data-go="${esc(p.thing)}"` : ""}><span class="tag">${esc(t("format"))}</span><span class="say">${esc(p.thing ? state.w.name(thing(p.thing)) || p.thing : p.path)}${p.field ? ` · ${esc(p.field)}` : ""}: ${esc(p.problem)}</span></div>`);
    const grammar = d.grammarProblems ?? [];
    if (shell.on) return tellCounts(), mark();
    const okRules = d.checks.filter((c) => !c.ask && !c.error && c.hits.length === 0).map((c) => c.id);
    const pending = threads().filter((x) => stateOf(x) === "pending").sort(byQueue);
    const queued = inState("queued").sort(byQueue);
    tellCounts();
    const rest = threads()
      .filter((x) => ["taken", "answered", "running"].includes(stateOf(x)))
      .sort((a, b) => cmp(lastOf(b)?.at ?? "", lastOf(a)?.at ?? "") || b.n - a.n);
    panel.innerHTML =
      `<section class="moves"><h4>${esc(t("Moves"))}</h4><div class="move-list">${moves || `<span class="dim">${esc(t("none"))}</span>`}</div></section>` +
      `<section class="checks"><h4>${esc(t("Checks"))} <span class="n">${checkRows.length + grammar.length}</span></h4>${checkRows.join("")}${okRules.length ? `<div class="check ok"><span class="tag">✓</span><span class="say dim">${okRules.map(esc).join("、")}</span></div>` : ""}${grammar.map((g) => `<div class="check bad"><span class="tag">studio.json</span><span class="say">${esc(g)}</span></div>`).join("")}</section>` +
      `<section class="comments"><h4>${esc(t("Comments"))} <span class="n">${threads().length}</span>${pending.length ? `<button class="small primary sendall">${esc(t("Send all"))} ${pending.length} <kbd>${KEY.all}</kbd></button>` : ""}</h4>` +
      (threads().length === 0 ? `<p class="dim small">${esc(t("No comments yet. Point at something and say what you think."))}</p>` : "") +
      [...pending, ...queued, ...rest].map((x) => card(x)).join("") +
      `</section>` +
      `<div class="composer main" data-key="new"><div class="pointing">${esc(t("Pointing at:"))} <b>${esc(label(state.pointer))}</b><button class="link unpoint"${state.pointer ? "" : " hidden"}>×</button></div>` +
      (state.writing && state.pointer && placesOf(state.pointer).length
        ? `<p class="dim small writing">${esc(t("Writing next to it."))}</p></div>`
        : `<textarea rows="3" placeholder="${esc(t("Ask about it, or say what to change…"))}">${esc(state.texts.new ?? "")}</textarea>` +
          `<div class="actions"><button class="pend">${esc(t("Keep"))} <kbd>${KEY.pend}</kbd></button><button class="primary submit">${esc(t("Send"))} <kbd>${KEY.send}</kbd></button></div></div>`);
    if (focused) {
      const box = panel.querySelector(`.composer[data-key="${CSS.escape(focused)}"] textarea`);
      if (box) {
        box.focus();
        if (caret) box.setSelectionRange(caret[0], caret[1]);
      }
    }
    mark();
  }

  /** What the agent did on a thread this round (comment-status), the last one going on while it works. */
  function stepsHtml(x, all) {
    const steps = x.steps ?? [];
    if (!steps.length) return "";
    const busy = working(x);
    const shown = all ? steps : steps.slice(-4);
    return `<ul class="steps">` + shown.map((s, i) => `<li class="${busy && i === shown.length - 1 ? "now" : ""}"><span>${esc(s.text)}</span><span class="meta">${esc(clock(s.at))}</span></li>`).join("") + `</ul>`;
  }

  /** One comment, as its state shows it: in the panel, or in the bubble (`inBubble`) by its place. */
  function card(x, inBubble = false) {
    const st = stateOf(x);
    const on = x.id === state.active;
    const busy = working(x);
    const chip = {
      pending: `<span class="chip pending">${esc(t("Pending"))}</span>`,
      queued: `<span class="chip queued">${esc(t("Queued"))}</span>`,
      taken: busy ? `<span class="chip working"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${esc(t("Agent working"))}</span>` : `<span class="chip got">${esc(t("Agent got it"))}</span>`,
      running: `<span class="chip got"><span class="spin"></span>${esc(t("Running"))}</span>`,
      answered: `<span class="chip replied">${esc(t("Replied"))}</span>`,
    }[st];
    const what = x.move ? `<span class="badge">${esc(t("Move"))} · ${esc(x.move.id)}</span>` : x.check ? `<span class="badge">${esc(t("Check"))} · ${esc(x.check)}</span>` : "";
    const right =
      (st === "queued" ? `<button class="link unsend">${esc(t("Withdraw"))}</button>` : st === "pending" ? "" : st === "running" ? "" : `<button class="link resolve">${esc(t("Resolve"))}</button>`) +
      (inBubble ? ` <button class="link close" title="${esc(t("Close"))} (esc)">×</button>` : "");
    const turn = x.turn ? state.data.turns.find((u) => u.id === x.turn) : null;
    const who = (m) => (m.from === "agent" ? t("Agent") : m.from === "script" ? t("Script") : t("You"));
    const turnHtml = turn && turn.ended && (turn.changes.length || turn.proposals.length || turn.taken?.length || turn.dropped?.length)
      ? `<div class="turn${turn.undone ? " undone" : ""}">` +
        (turn.changes.length ? `<div class="tc">${esc(t("Changed {n} files", { n: turn.changes.length }))}${turn.undone ? ` · ${esc(t("Undone"))}` : undoable()?.id === turn.id ? ` <button class="link undo" data-turn="${esc(turn.id)}">${esc(t("Undo"))}</button>` : ""}</div><div class="tfiles">${turn.changes.map((c) => `<button class="tf" data-path="${esc(c.path)}">${c.was === null ? "+" : c.now === null ? "−" : "~"} ${esc(c.path)}</button>`).join("")}</div>` : "") +
        turn.proposals.map((p) => `<div class="tp"><span class="dashed">${esc(p)}</span><button class="small primary take" data-turn="${esc(turn.id)}" data-path="${esc(p)}">${esc(t("Take"))}</button><button class="small drop-p" data-turn="${esc(turn.id)}" data-path="${esc(p)}">${esc(t("Drop"))}</button></div>`).join("") +
        (turn.taken ?? []).map((p) => `<div class="tp done">✓ ${esc(p)} · ${esc(t("Taken"))}</div>`).join("") +
        (turn.dropped ?? []).map((p) => `<div class="tp done">✗ ${esc(p)} · ${esc(t("Dropped"))}</div>`).join("") +
        `</div>`
      : "";
    const said = (m) => `<div class="message ${esc(m.from)}"><i>${esc(who(m))} · ${esc(clock(m.at))}</i><div class="${m.from === "script" ? "mono pre" : ""}">${esc(m.text)}</div></div>`;
    const shown = x.messages.filter((m) => m.text);
    // The agent's steps this round come before its answer.
    const words = st === "answered" && x.steps?.length && lastOf(x)?.from === "agent" ? shown.slice(0, -1).map(said).join("") + stepsHtml(x, inBubble) + said(lastOf(x)) : shown.map(said).join("") + stepsHtml(x, inBubble);
    const box = inBubble || (on && !bubbleOn(x.id));
    const reply = `<div class="composer" data-key="reply:${esc(x.id)}"><textarea rows="2" placeholder="${esc(st === "taken" ? t("Add a word: the agent hears it at its next step.") : t("Reply"))}">${esc(state.texts["reply:" + x.id] ?? "")}</textarea><div class="actions">` +
      (st === "taken" ? `<button class="primary submit">${esc(t("Add"))} <kbd>${KEY.send}</kbd></button>` : `<button class="pend">${esc(t("Keep"))} <kbd>${KEY.pend}</kbd></button><button class="primary submit">${esc(t("Send"))} <kbd>${KEY.send}</kbd></button>`) +
      `</div></div>`;
    return (
      `<div class="thread ${st}${busy ? " working" : ""}${on ? " on" : ""}" data-thread="${esc(x.id)}">` +
      `<div class="thread-head"><span class="pin${busy ? " working" : ""}">${x.n}</span>${chip}${what}<span class="right">${right}</span></div>` +
      `<div class="target">${esc(label(x.anchor))}</div>` +
      words +
      turnHtml +
      (st === "pending"
        ? `<div class="acts"><button class="link drop-it">${esc(t("Delete"))}</button><span class="grow"></span><button class="small send">${esc(t("Send this one"))}</button></div>`
        : box && st !== "running"
          ? reply
          : "") +
      `</div>`
    );
  }

  // -- doing things --

  function toast(text) {
    toastEl.textContent = text;
    toastEl.hidden = false;
    clearTimeout(state.toast);
    state.toast = setTimeout(() => (toastEl.hidden = true), 3200);
  }

  /** Does it and reads the work again; whether it was done (what went wrong is said on the page). */
  async function act(fn) {
    let done = true;
    try {
      await fn();
    } catch (e) {
      done = false;
      toast(e.message);
    }
    await reload();
    return done;
  }

  /** Embedded: pointing at a place starts a comment there, in the box beside it (no key first). */
  function writeHere() {
    if (!EMBED || !state.downOnWork || !state.pointer || !placesOf(state.pointer).length) return false;
    if (shell.on && NARROW()) {
      state.active = null;
      tell("compose");
      return false;
    }
    state.writing = true;
    state.active = null;
    renderPanel();
    return true;
  }

  function select(tid, { point = true } = {}) {
    state.selected = tid;
    state.file = null;
    if (point) {
      const x = thing(tid);
      const before = state.pointer;
      state.pointer = x ? { thing: tid } : null;
      repointed(before);
    }
    renderDoc();
    docpane.hidden = shell.on ? !paneOpen() : currentView().type === "doc";
    if (!(point && writeHere())) mark();
  }

  function pointAt(anchor) {
    const before = state.pointer;
    state.pointer = anchor;
    repointed(before);
    if (!writeHere()) mark();
  }

  function openFile(file) {
    state.file = file;
    state.selected = null;
    const before = state.pointer;
    state.pointer = { file };
    repointed(before);
    docpane.hidden = false;
    renderDoc();
    mark();
  }

  function setView(v, adhoc = null) {
    if (shell.on && state.writing) {
      // The next view may not show the place: its words are kept.
      state.writing = false;
      void keepWords(state.pointer);
    }
    state.adhoc = adhoc;
    state.moved = false;
    if (!adhoc) {
      state.view = v;
      saved("view", v);
    }
    renderRail();
    renderStage();
    renderDoc();
  }

  /** What a box says now (read from the box itself: a tool may fill it without an input event). */
  function boxText(key) {
    const box = page.querySelector(`.composer[data-key="${CSS.escape(key)}"] textarea`);
    if (box) state.texts[key] = box.value;
    return (state.texts[key] ?? "").trim();
  }

  async function submit(key, how) {
    const text = boxText(key);
    if (!text) return;
    const onto = key.startsWith("reply:") ? state.data.threads.find((x) => x.id === key.slice(6)) : null;
    const send = how === "send" || (onto && stateOf(onto) === "taken");
    state.texts[key] = "";
    if (key === "new") {
      const anchor = state.pointer ? { ...state.pointer, label: label(state.pointer) } : null;
      // Embedded: the words went with their place; the box beside it closes.
      if (EMBED && bubbleOn(null)) state.writing = false;
      const at = state.pointer;
      const saved = await act(async () => {
        await api.comment(id, { op: "new", anchor, text, send });
        if (send) tellSent([sentItem(anchor, text)]);
      });
      if (!saved && shell.on && !(state.texts.new ?? "").trim()) {
        Object.assign(state, { pointer: at, writing: true });
        state.texts.new = text;
        renderPanel();
      } else if (saved && shell.on) placeDone(at);
    } else if (key.startsWith("reply:")) {
      await act(async () => {
        await api.comment(id, { op: "say", id: key.slice(6), text, send });
        if (send) tellSent([sentItem(onto?.anchor ?? null, text)]);
      });
    }
  }

  /** Sends one kept comment (or every one), and tells the host what went. */
  async function sendKept(only = null) {
    const kept = threads().filter((x) => stateOf(x) === "pending" && (only === null || x.id === only));
    return act(async () => {
      await api.comment(id, only === null ? { op: "send-all" } : { op: "send", id: only });
      tellSent(kept.sort(byQueue).map((x) => sentItem(x.anchor, lastOf(x)?.text ?? "")));
    });
  }

  async function sendAll() {
    if (boxText("new")) await submit("new", "pend");
    await sendKept();
  }

  async function undoLast() {
    const turn = undoable();
    if (!turn) return;
    await act(async () => {
      const r = await api.undo(id, turn.id);
      toast(t("Undid {n} files", { n: turn.changes.length - r.kept.length }) + (r.kept.length ? ` · ${t("kept {n} changed since", { n: r.kept.length })}` : ""));
    });
  }

  // -- the selection in a text --

  function selectionAnchor() {
    const sel = getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    const blk = (n) => (n.nodeType === 1 ? n : n.parentElement)?.closest(".blk");
    const a = blk(range.startContainer);
    const b = blk(range.endContainer);
    const quote = sel.toString().trim();
    if (!a || !b || !quote) return null;
    const host = a.closest("[data-thing], [data-file]");
    if (!host || host !== b.closest("[data-thing], [data-file]")) return null;
    const [l1] = a.dataset.lines.split("-").map(Number);
    const [, l2] = b.dataset.lines.split("-").map(Number);
    return { ...(host.dataset.thing ? { thing: host.dataset.thing } : { file: host.dataset.file }), quote: quote.slice(0, 4000), lines: [l1, Math.max(l1, l2)] };
  }
  document.addEventListener("pointerup", () =>
    setTimeout(() => {
      const a = selectionAnchor();
      if (a) {
        if (a.thing && a.thing !== state.selected && currentView().type !== "doc") state.selected = a.thing;
        pointAt(a);
      }
    }, 0),
  );

  // -- events --

  if (EMBED) page.addEventListener("pointerdown", (e) => (state.downOnWork = stage.contains(e.target) || docpane.contains(e.target)), true);

  top.addEventListener("click", (e) => {
    if (e.target.closest(".undo")) return void undoLast();
    if (e.target.closest(".dismiss")) {
      state.seenTurn = shownTurn()?.id ?? null;
      saved("seenTurn", state.seenTurn);
      return render();
    }
    if (e.target.closest(".checks-btn")) return panel.querySelector(".checks")?.scrollIntoView({ behavior: "smooth" });
    const p = e.target.closest(".path");
    if (p) {
      navigator.clipboard?.writeText(state.data.work.dir).then(() => toast(t("Copied")));
    }
  });

  rail.addEventListener("input", (e) => {
    if (!e.target.classList.contains("find")) return;
    state.filter = e.target.value;
    if (currentView().type === "table") renderStage();
    else renderFound();
  });
  rail.addEventListener("click", (e) => {
    const v = e.target.closest("[data-view]");
    if (v) return setView(v.dataset.view);
    const k = e.target.closest("[data-kind]");
    if (k) return setView(null, { id: `#${k.dataset.kind}`, type: "table", things: [k.dataset.kind] });
    const f = e.target.closest("[data-file]");
    if (f && !f.classList.contains("missing")) return openFile(f.dataset.file);
    const go = e.target.closest("[data-go]");
    if (go) return select(go.dataset.go);
  });

  stage.addEventListener("click", (e) => {
    if (currentView().type === "graph") return;
    if (!getSelection()?.isCollapsed) return;
    const th = e.target.closest("th[data-sort]");
    if (th) {
      const v = currentView();
      const cur = state.sort[v.id];
      state.sort[v.id] = cur?.col === th.dataset.sort ? { col: th.dataset.sort, desc: !cur.desc } : { col: th.dataset.sort, desc: false };
      return renderStage();
    }
    const wl = e.target.closest(".wikilink");
    if (wl) {
      const x = state.data.things.find((u) => u.name === wl.dataset.name || state.w.name(u) === wl.dataset.name);
      if (x) return select(x.id);
    }
    const go = e.target.closest("[data-go]");
    if (go) return select(go.dataset.go);
    const el = e.target.closest("[data-thing]");
    if (shell.on && e.target.closest(".blk")) return pointAtBlock(e.target.closest(".blk"));
    if (!el) return void (shell.on && closeFocus());
    if (e.target.closest(".blk")) return; // a passage: the selection points
    select(el.dataset.thing);
    const td = e.target.closest("td[data-field]");
    if (td) pointAt({ thing: el.dataset.thing, field: td.dataset.field });
  });

  docpane.addEventListener("click", (e) => {
    if (shell.on && e.target.closest(".close")) {
      // The text is put away; the thing stays in hand.
      state.reading = false;
      if (state.file) return closeFocus();
      return mark();
    }
    if (e.target.closest(".close")) {
      state.selected = null;
      state.file = null;
      docpane.hidden = true;
      return mark();
    }
    const many = e.target.closest("[data-many]");
    if (many) return setView(null, { id: `#${many.dataset.many}←`, type: "table", things: [many.dataset.many], ids: many.dataset.ids.split("\n") });
    const take = e.target.closest(".take, .drop-p");
    if (take) return act(() => api.proposal(id, { turn: take.dataset.turn, path: take.dataset.path, take: take.classList.contains("take") }));
    const p = e.target.closest(".path");
    if (p) return navigator.clipboard?.writeText(p.dataset.path).then(() => toast(t("Copied")));
    const go = e.target.closest("[data-go]");
    if (go) return select(go.dataset.go);
    const wl = e.target.closest(".wikilink");
    if (wl) {
      const x = state.data.things.find((u) => u.name === wl.dataset.name || state.w.name(u) === wl.dataset.name);
      if (x) return select(x.id);
    }
    const f = e.target.closest(".field[data-field]");
    if (f && state.selected) return pointAt({ thing: state.selected, field: f.dataset.field });
    if (shell.on && e.target.closest(".blk") && getSelection()?.isCollapsed !== false) pointAtBlock(e.target.closest(".blk"));
  });

  panel.addEventListener("input", (e) => {
    const c = e.target.closest(".composer");
    if (c && e.target.tagName === "TEXTAREA") state.texts[c.dataset.key] = e.target.value;
  });
  panel.addEventListener("keydown", (e) => {
    const c = e.target.closest(".composer");
    if (!c) return;
    const a = keyAction(e);
    if (a === "all") {
      e.preventDefault();
      return void sendAll();
    }
    if (a) {
      e.preventDefault();
      return void submit(c.dataset.key, a);
    }
    if (e.key === "Escape") e.target.blur();
  });
  panel.addEventListener("click", async (e) => {
    const c = e.target.closest(".composer");
    if (c && e.target.closest(".submit")) return submit(c.dataset.key, "send");
    if (c && e.target.closest(".pend")) return submit(c.dataset.key, "pend");
    if (e.target.closest(".unpoint")) return pointAt(null);
    if (e.target.closest(".sendall")) return sendAll();
    const m = e.target.closest(".move");
    if (m && !m.disabled) {
      const text = boxText("new");
      state.texts.new = "";
      const on = state.pointer?.thing ?? state.selected;
      const move = state.data.studio.moves.find((x) => x.id === m.dataset.move);
      return act(async () => {
        await api.move(id, { move: m.dataset.move, on, text, keep: e.altKey });
        // An agent's move goes to its queue like a comment; a script's runs here.
        if (move && !move.run && !e.altKey) tellSent([sentItem(move.on && on ? { thing: on } : null, text || move.say || move.id, `${t("Move")} · ${move.id}`)]);
      });
    }
    const ask = e.target.closest(".ask-btn");
    if (ask) {
      const text = boxText("new");
      state.texts.new = "";
      const check = state.data.checks.find((c) => c.id === ask.dataset.check);
      return act(async () => {
        await api.comment(id, { op: "new", anchor: null, text, check: ask.dataset.check, send: true });
        tellSent([sentItem(null, text || check?.ask || ask.dataset.check, `${t("Check")} · ${ask.dataset.check}`)]);
      });
    }
    const many = e.target.closest("[data-many]");
    if (many) return setView(null, { id: `#${many.dataset.many}←`, type: "table", things: [many.dataset.many], ids: many.dataset.ids.split("\n") });
    const take = e.target.closest(".take, .drop-p");
    if (take) return act(() => api.proposal(id, { turn: take.dataset.turn, path: take.dataset.path, take: take.classList.contains("take") }));
    if (e.target.closest(".undo")) return undoLast();
    const tf = e.target.closest(".tf");
    if (tf) {
      const x = state.data.things.find((u) => u.path === tf.dataset.path || u.note === tf.dataset.path);
      if (x) return select(x.id);
      if (state.data.files.includes(tf.dataset.path)) return openFile(tf.dataset.path);
      return;
    }
    const more = e.target.closest("[data-more]");
    if (more) {
      state.allHits.add(more.dataset.more);
      return renderPanel();
    }
    const go = e.target.closest("[data-go]");
    if (go) return select(go.dataset.go);
    const th = e.target.closest(".thread");
    if (!th) return;
    const tid = th.dataset.thread;
    if (e.target.closest(".resolve")) return act(() => api.comment(id, { op: "resolve", id: tid, resolved: true }));
    if (e.target.closest(".unsend")) return act(() => api.comment(id, { op: "unsend", id: tid }));
    if (e.target.closest(".send")) return sendKept(tid);
    if (e.target.closest(".drop-it")) return act(() => api.comment(id, { op: "drop", id: tid }));
    if (e.target.closest(".composer")) return;
    state.active = state.active === tid ? null : tid;
    const x = state.data.threads.find((u) => u.id === tid);
    if (state.active && x?.anchor?.thing && thing(x.anchor.thing)) {
      state.selected = x.anchor.thing;
      state.file = null;
      renderDoc();
    } else if (state.active && x?.anchor?.file) openFile(x.anchor.file);
    renderPanel();
    page.querySelector(`.thread[data-thread="${CSS.escape(tid)}"] textarea`)?.focus();
  });

  bubble.addEventListener("input", (e) => {
    const c = e.target.closest(".composer");
    if (c && e.target.tagName === "TEXTAREA") state.texts[c.dataset.key] = e.target.value;
    if (shell.on) growBox(e.target);
  });
  bubble.addEventListener("submit", (e) => e.preventDefault());
  bubble.addEventListener("keydown", (e) => {
    const c = e.target.closest(".composer");
    if (!c) return;
    // In a shell ↵ sends and ⇧↵ is a new line; nothing while a word is being composed (an input method).
    const plain = shell.on && e.key === "Enter" && !e.isComposing && e.keyCode !== 229 && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && e.target.tagName === "TEXTAREA";
    const a = plain ? "send" : keyAction(e);
    if (a === "all") {
      e.preventDefault();
      return void sendAll();
    }
    if (a) {
      e.preventDefault();
      return void submit(c.dataset.key, a);
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeBubble();
    }
  });
  bubble.addEventListener("click", (e) => {
    const c = e.target.closest(".composer");
    if (c && e.target.closest(".submit")) return void submit(c.dataset.key, "send");
    if (c && e.target.closest(".pend")) return void submit(c.dataset.key, "pend");
    if (e.target.closest(".close")) return closeBubble();
    const tid = e.target.closest(".thread")?.dataset.thread;
    if (!tid) return;
    if (e.target.closest(".resolve")) return act(() => api.comment(id, { op: "resolve", id: tid, resolved: true }));
    if (e.target.closest(".unsend")) return act(() => api.comment(id, { op: "unsend", id: tid }));
    if (e.target.closest(".send")) return sendKept(tid);
    if (e.target.closest(".drop-it")) return act(() => api.comment(id, { op: "drop", id: tid }));
  });

  document.addEventListener("keydown", (e) => {
    if (shell.on && !e.defaultPrevented && keyAction(e) === "all") {
      e.preventDefault();
      return void sendAll();
    }
    if (typing(e)) return;
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
      e.preventDefault();
      return void undoLast();
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^[1-9]$/.test(e.key) && views()[Number(e.key) - 1]) return setView(views()[Number(e.key) - 1].id);
    if (e.key === "c" || e.key === "C") {
      // Writing beside what is pointed at, when the view shows it; else in the panel.
      e.preventDefault();
      if (state.pointer && placesOf(state.pointer).length) {
        state.writing = true;
        state.active = null;
        renderPanel();
      }
      if (shell.on && !bubbleSubject()) return tell("compose");
      return page.querySelector('.composer[data-key="new"] textarea')?.focus();
    }
    if (e.key === "/") {
      e.preventDefault();
      return rail.querySelector(".find")?.focus();
    }
    if (e.key === "Escape") {
      if (bubbleSubject() || (shell.on && state.active)) return closeBubble();
      if (EMBED) {
        // Embedded: the box, then the thing in hand; else the host closes its own.
        e.preventDefault();
        if (state.pointer || state.selected || state.file) return closeFocus();
        return tell("escapeUnhandled");
      }
      if (state.pointer) return pointAt(null);
      state.selected = null;
      state.file = null;
      docpane.hidden = true;
      mark();
    }
  });

  /** Puts down what is in hand: the place pointed at, and the thing or file shown below the view. */
  function closeFocus() {
    const before = state.pointer;
    state.pointer = null;
    repointed(before);
    state.selected = null;
    state.file = null;
    state.reading = false;
    docpane.hidden = true;
    mark();
  }

  // -- in a shell: what it is told, and what it asks for (docs/EMBED.md, sections 10 and 11) --
  // All of it is read from the studio's own model: its kinds, views, checks, moves and outputs.

  /** What is in hand: the place pointed at, else the thing chosen, else the file open. */
  const inHand = () => state.pointer ?? (state.selected ? { thing: state.selected } : state.file ? { file: state.file } : null);
  /** A thing with a text (or a picture, a file) to read, which the view does not show already. */
  const readable = (x) => Boolean(x) && (Boolean(x.body?.trim()) || state.data.studio.things[x.kind]?.source === "files") && !(currentView().type === "doc" && currentView().things?.[0] === x.kind);
  /** Whether the pane below the view is open: a file, or the text of the thing in hand when the person opened it. */
  const paneOpen = () => Boolean(state.file) || Boolean(state.reading && state.selected && readable(thing(state.selected)));
  const inStage = (tid) => stage.querySelector(`[data-thing="${CSS.escape(tid)}"]`);

  /** A paragraph clicked or tapped: the passage pointed at is the whole of it. */
  function pointAtBlock(blk) {
    const of = blk.closest("[data-thing], [data-file]");
    if (!of) return;
    if (of.dataset.thing) Object.assign(state, { selected: of.dataset.thing, file: null });
    const quote = blk.textContent.trim();
    if (!quote) return;
    pointAt({ ...(of.dataset.thing ? { thing: of.dataset.thing } : { file: of.dataset.file }), quote: quote.slice(0, 4000), lines: blk.dataset.lines.split("-").map(Number) });
  }

  /** Takes a thing in hand and shows it: in this view, else in the first one that has its kind, else in the table of its kind. */
  function goThing(tid) {
    const x = thing(tid);
    if (!x) return;
    if (!inStage(tid)) {
      const v = views().find((u) => u.things?.includes(x.kind)) ?? views().find((u) => u.spans?.some((sp) => sp.things === x.kind));
      if (v && v.id !== currentView().id) setView(v.id);
      if (!inStage(tid)) setView(null, tableOf(x.kind));
    }
    select(tid);
    if (currentView().type === "graph") state.camera?.show(tid);
    else (stage.querySelector(`h2[data-thing="${CSS.escape(tid)}"]`) ?? inStage(tid))?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  const tableOf = (kind) => ({ id: `#${kind}`, type: "table", things: [kind] });

  /** Brings what a comment is about into sight. */
  function goAnchor(a) {
    if (a?.file) openFile(a.file);
    else if (a?.link) {
      if (!placesOf(a).length) {
        const v = views().find((u) => u.type === "graph" && u.id !== currentView().id && [a.link.from, a.link.to].every((tid) => u.things.includes(thing(tid)?.kind)));
        if (v) setView(v.id);
      }
      state.camera?.show(a.link.from);
    } else if (a?.thing) {
      goThing(a.thing);
      if (a.quote && !placesOf(a)[0]?.matches(".blk")) {
        state.reading = true;
        renderDoc();
      }
      if (a.quote) placesOf(a)[0]?.scrollIntoView({ block: "nearest" });
    }
  }

  /** A comment on a place is saved: the place is let go of, its thing stays in hand. */
  function placeDone(at) {
    if (at && at === state.pointer) state.pointer = at.thing ? { thing: at.thing } : null;
    renderPanel();
  }

  // What a control does is kept here and named by a number: a path or an id may be longer than a control's id.
  const deeds = [];
  const deedAt = new Map();
  function deed(...what) {
    const key = JSON.stringify(what);
    if (!deedAt.has(key)) {
      deedAt.set(key, String(deeds.length));
      deeds.push(what);
    }
    return deedAt.get(key);
  }
  const press = (label, what, more = {}) => ({ type: "button", id: deed(...what), label, ...more });
  const list = (id, items) => ({ type: "list", id, items });
  const says = (text, tone) => ({ type: "text", text, ...(tone ? { tone } : {}) });

  /** A field's value in plain words. */
  function plain(x, f) {
    const linked = state.w.linked(x, f);
    if (linked.length) return linked.map((l) => state.w.name(l.thing) + (l.label ? ` ${l.label}` : "")).join("、");
    const v = x.values?.[f];
    if (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)) return "—";
    if (typeof v === "boolean") return v ? "✓" : "✗";
    if (typeof v === "number") return String(Math.round(v * 100) / 100);
    if (Array.isArray(v)) return v.join("、");
    return typeof v === "object" ? JSON.stringify(v) : String(v);
  }
  function fieldsOf(x) {
    const fields = Object.keys(state.data.studio.things[x.kind]?.fields ?? {});
    for (const l of state.data.studio.links) if (l.from === x.kind && !fields.includes(l.field)) fields.push(l.field);
    return [...fields, ...Object.keys(x.values).filter((f) => !fields.includes(f))];
  }
  /** The links that point at a thing, those of one kind through one field together. */
  function incoming(x) {
    const groups = new Map();
    for (const e of state.data.edges) {
      if (e.to !== x.id || !thing(e.from)) continue;
      const k = JSON.stringify([thing(e.from).kind, e.field]);
      groups.set(k, [...(groups.get(k) ?? []), e]);
    }
    return [...groups.values()];
  }
  const settles = (p) => [press(t("Take"), ["settle", p.turn, p.path, true], { main: true }), press(t("Drop"), ["settle", p.turn, p.path, false])];
  /** Findings of the rules, a row each that goes to its thing. */
  const markOf = (level) => (level === "bad" ? "bad" : "wait");
  /** The checks the agent is asked: beside the views while they are few, else with the other checks. */
  const askChecks = () => state.data.checks.filter((c) => c.ask);
  const askButton = (c) => press(t("Check: {id}", { id: c.id }), ["ask", c.id], { title: c.ask });
  const FEW_ASKS = 2;

  function thingSections(x, a) {
    const d = state.data;
    const fields = fieldsOf(x);
    const proposal = x.proposed ? d.proposals.find((p) => p.path === x.path && p.turn === x.proposed) : null;
    const found = d.checks.flatMap((c) => (c.hits ?? []).filter((h) => h.thing === x.id).map((h) => says(h.say, c.level === "bad" ? "bad" : "wait")));
    const broken = d.problems.filter((p) => p.thing === x.id).map((p) => says(`${p.field ? `${p.field}: ` : ""}${p.problem}`, "bad"));
    const goes = [
      ...fields.flatMap((f) => state.w.linked(x, f).map((l) => ({ id: deed("go", l.thing.id), label: state.w.name(l.thing), note: `${f}${l.label ? ` · ${l.label}` : ""}` }))),
      ...incoming(x).flatMap((es) => {
        const { kind } = thing(es[0].from);
        if (es.length > 8) return [{ id: deed("many", kind, es.map((e) => e.from)), label: `${kind} × ${es.length}`, note: `← ${es[0].field}` }];
        return es.map((e) => ({ id: deed("go", e.from), label: state.w.name(thing(e.from)), note: `← ${kind} · ${e.label || e.field}` }));
      }),
    ];
    const open = paneOpen();
    return {
      about: {
        title: state.w.name(x),
        note: x.kind,
        items: [
          ...(proposal ? [says(t("proposed by the agent, not in the work yet"), "wait"), ...settles(proposal)] : []),
          ...found,
          ...broken,
          ...(a.quote ? [{ type: "code", text: a.quote }] : []),
          ...fields.map((f) => ({ type: "field", label: f, value: plain(x, f) })),
          { type: "field", label: t("File"), value: `${x.path}${x.row ? `:${x.row}` : ""}`, mono: true },
          ...(readable(x) ? [press(open ? t("Close the text") : x.body?.trim() ? t("Open the text") : t("Open it"), ["read"])] : []),
          ...(fields.length && !a.quote ? [{ type: "choice", id: "field", label: t("Point at"), options: [{ id: "", label: t("the whole thing") }, ...fields.map((f) => ({ id: f, label: f }))], now: a.field ?? "" }] : []),
        ],
      },
      links: goes.length ? [{ title: t("Its links"), note: String(goes.length), items: [list("do", goes)] }] : [],
    };
  }

  /** What `selected` says: what is in hand, what can be done with it, what the rules found, and everything to go to. */
  function shellSelected() {
    const d = state.data;
    const a = inHand();
    const x = a?.thing ? thing(a.thing) : null;
    const sections = [];
    let links = [];
    if (a?.link) {
      const ends = [a.link.from, a.link.to].map(thing).filter(Boolean);
      sections.push({ title: a.link.label || a.link.field, items: [list("do", ends.map((e) => ({ id: deed("go", e.id), label: state.w.name(e), note: e.kind })))] });
    } else if (a?.file) sections.push({ title: a.file, items: [...(a.quote ? [{ type: "code", text: a.quote }] : []), press(t("Close the text"), ["put-down"])] });
    else if (x) {
      const of = thingSections(x, a);
      sections.push(of.about);
      links = of.links;
    }

    const running = new Set(threads().filter((u) => u.run?.state === "running").map((u) => u.move?.id));
    const moves = d.studio.moves.map((m) => {
      const ok = !m.on || (x && x.kind === m.on && !x.proposed);
      return press(`${m.run ? "▶ " : ""}${m.id}${running.has(m.id) ? ` · ${t("Running")}` : ""}`, ["move", m.id], { title: ok ? m.say ?? "" : t("Point at one first: {kind}", { kind: m.on }), disabled: !ok || running.has(m.id) });
    });
    if (moves.length) sections.push({ title: t("Moves"), items: moves });
    sections.push(...links);

    const asks = askChecks();
    const found = d.checks.flatMap((c) => (c.hits ?? []).map((h) => ({ c, h })));
    const goes = found.filter(({ h }) => h.thing).map(({ c, h }) => ({ id: deed("go", h.thing), label: h.say, note: h.proposed ? t("not taken yet") : "", mark: markOf(c.level), now: h.thing === x?.id }));
    const broken = [
      ...found.filter(({ h }) => !h.thing).map(({ c, h }) => says(h.say, c.level === "bad" ? "bad" : "wait")),
      ...d.checks.filter((c) => c.error).map((c) => says(`${c.id}: ${c.error}`, "bad")),
      ...d.problems.map((p) => says(`${(p.thing && state.w.name(thing(p.thing))) || p.thing || p.path}${p.field ? ` · ${p.field}` : ""}: ${p.problem}`, "bad")),
      ...(d.grammarProblems ?? []).map((g) => says(`studio.json: ${g}`, "bad")),
    ];
    const rules = d.checks.some((c) => !c.ask);
    if (rules || broken.length || asks.length > FEW_ASKS) {
      sections.push({
        title: t("Checks"),
        note: goes.length + broken.length ? String(goes.length + broken.length) : "",
        items: [...(goes.length ? [list("do", goes)] : []), ...broken, ...(goes.length + broken.length ? [] : [says(t("No rule found anything."), "dim")]), ...(asks.length > FEW_ASKS ? asks.map(askButton) : [])],
      });
    }
    // The views past the six the bar holds.
    const rest = views().slice(6);
    if (rest.length) sections.push({ title: t("Views"), items: [list("do", rest.map((v) => ({ id: deed("view", v.id), label: v.id, now: !state.adhoc && v.id === currentView().id })))] });

    const here = d.things.filter((u) => inStage(u.id));
    const flags = flagged();
    const changed = changedPaths();
    if (here.length) {
      sections.push({
        title: t("In {view}", { view: currentView().id.replace(/^#/, "") }),
        note: String(here.length),
        items: [list("do", here.slice(0, 200).map((u) => ({ id: deed("go", u.id), label: state.w.name(u), note: u.kind, now: u.id === x?.id, mark: u.proposed || changed.has(u.path) || flags.has(u.id) ? "wait" : "" })))],
      });
    }
    const counts = {};
    for (const u of d.things) if (!u.proposed) counts[u.kind] = (counts[u.kind] ?? 0) + 1;
    sections.push({ title: t("All of them"), items: [list("do", Object.keys(d.studio.things).map((k) => ({ id: deed("kind", k), label: k, note: String(counts[k] ?? 0), now: state.adhoc?.things?.[0] === k })))] });
    if (d.studio.outputs.length) {
      const there = d.studio.outputs.filter((o) => d.files.includes(o.file));
      const not = d.studio.outputs.filter((o) => !d.files.includes(o.file));
      sections.push({ title: t("Outputs"), items: [...(there.length ? [list("do", there.map((o) => ({ id: deed("file", o.file), label: o.file, now: state.file === o.file })))] : []), ...not.map((o) => says(`${o.file} · ${t("not written yet")}`, "dim"))] });
    }
    return { name: a ? label(a) : "", board: x?.kind ?? "", sections };
  }

  // -- the threads, as the shell shows them, and their pins on the work --

  /** Which part of the work a comment is about, and the place on it, in words. */
  function placeOf({ x }) {
    const a = x.anchor;
    const at = a ? sentItem(a, "") : { board: "", where: "" };
    const what = x.move ? `${t("Move")} · ${x.move.id}` : x.check ? `${t("Check")} · ${x.check}` : "";
    const whole = Boolean(a?.thing || a?.file) && !a.field && !a.quote;
    const turn = x.turn ? state.data.turns.find((u) => u.id === x.turn && u.ended && !u.undone) : null;
    const waits = (turn?.proposals ?? []).map((path) => ({ turn: turn.id, path }));
    return {
      board: at.board,
      where: [whole ? "" : at.where, what].filter(Boolean).join(" · "),
      actions: [
        ...(waits.length === 1 ? settles(waits[0]) : waits.length ? [press(t("{n} new things wait for you", { n: waits.length }), ["see", waits[0].path])] : []),
        ...(turn?.changes.length && undoable()?.id === turn.id ? [press(t("Undo"), ["undo", turn.id])] : []),
      ],
    };
  }
  function shellThreads() {
    const told = shell.threads(
      state.data.threads.map((x) => ({ ...x, anchor: { x }, messages: x.messages.map((m) => ({ ...m, from: m.from === "user" ? "user" : "agent" })) })),
      { active: state.active, listening: state.data.listening, nameOf: placeOf },
    );
    // A move or a check may have been sent without a word.
    for (const x of told.items) x.messages = x.messages.filter((m) => m.text);
    return told;
  }

  function renderPins() {
    const box = page.querySelector(".pins");
    const look = { pending: " pending", working: " working", taken: " taken", answered: " replied" };
    const had = new Map();
    pins = [];
    box.innerHTML = "";
    for (const x of shellThreads().items) {
      const el = placesOf(state.data.threads.find((u) => u.id === x.id)?.anchor)[0];
      if (!el) continue;
      const node = document.createElement("button");
      node.className = `pin${look[x.state] ?? ""}${x.id === state.active ? " on" : ""}`;
      node.dataset.thread = x.id;
      node.textContent = String(x.n);
      node.setAttribute("aria-label", `${t("Comments")} ${x.n}`);
      box.append(node);
      // Pins on one place stand side by side.
      const nth = had.get(el) ?? 0;
      had.set(el, nth + 1);
      pins.push({ node, el, nth });
    }
    placePins();
  }
  /** Where an element is; a line between two things: around its middle. */
  function rectOf(el) {
    const line = el.matches(".edge") ? el.querySelector(".line") : null;
    if (!line) return el.getBoundingClientRect();
    const p = line.getPointAtLength(line.getTotalLength() / 2).matrixTransform(line.getScreenCTM());
    return new DOMRect(p.x - 24, p.y - 10, 48, 20);
  }
  function placePins() {
    for (const { node, el, nth } of pins) {
      const seen = (docpane.contains(el) ? docpane : stage).getBoundingClientRect();
      const r = rectOf(el);
      const x = Math.min(r.right, seen.right - 14) - nth * 24;
      const y = Math.max(r.top, seen.top + 12);
      node.hidden = !el.isConnected || !(r.width || r.height) || r.bottom < seen.top + 12 || r.top > seen.bottom - 6 || x < seen.left + 6 || r.left > seen.right - 6;
      node.style.transform = `translate(${Math.round(x - 11)}px, ${Math.round(y - 11)}px)`;
    }
  }
  /** Opens a comment: its place in sight, its thread the active one. Opened again: told again, the shell may show something else by now. */
  function showThread(tid) {
    const x = state.data.threads.find((u) => u.id === tid);
    if (!x) return;
    state.downOnWork = false;
    if (state.active === tid) {
      state.active = null;
      shell.tell("threads", shellThreads());
    }
    state.active = tid;
    goAnchor(x.anchor);
    renderPanel();
  }
  if (shell.on) {
    page.querySelector(".pins").addEventListener("click", (e) => {
      const pin = e.target.closest(".pin");
      if (pin) showThread(pin.dataset.thread);
    });
  }

  // -- the changes --

  // What a changed file says now and did not, and the other way round: {before, after}, by the two contents.
  const diffs = new Map();
  function diffOf(c) {
    if (!isText(c.path)) return {};
    const key = `${c.was}:${c.now}`;
    if (!diffs.has(key)) {
      diffs.set(key, {});
      void (async () => {
        const [was, is] = await Promise.all([c.was, c.now].map((h) => (h ? api.blob(id, h) : "")));
        const lines = (s) => (s ?? "").split("\n").filter((l) => l.trim() && l.trim() !== "---");
        const minus = (p, q) => {
          const n = new Map();
          for (const l of q) n.set(l, (n.get(l) ?? 0) + 1);
          return p.filter((l) => !n.get(l) || (n.set(l, n.get(l) - 1), false));
        };
        const cut = (s) => (s.length > 300 ? s.slice(0, 299) + "…" : s);
        const [gone, come] = [cut(minus(lines(was), lines(is)).join("\n")), cut(minus(lines(is), lines(was)).join("\n"))];
        diffs.set(key, { ...(gone ? { before: gone } : {}), ...(come ? { after: come } : {}) });
        tellShell();
      })().catch(() => {});
    }
    return diffs.get(key);
  }
  function shellChanges() {
    const d = state.data;
    const nameAt = (path) => {
      const here = d.things.filter((u) => u.path === path || u.note === path);
      return here.length === 1 ? `${here[0].kind} · ${state.w.name(here[0])}` : path;
    };
    const canSee = (path) => d.things.some((u) => u.path === path || u.note === path) || (d.files.includes(path) && isText(path));
    const waits = d.proposals.map((p) => ({ id: `p:${deed("see", p.path)}`, title: nameAt(p.path), where: `${p.path} · ${t("proposed by the agent, not in the work yet")}`, at: d.turns.find((u) => u.id === p.turn)?.ended ?? null, actions: [...settles(p), press(t("Look at it"), ["see", p.path], { look: true })] }));
    const unseen = unseenTurns();
    const items = unseen.flatMap((turn) => {
      const byScript = turn.why?.move && !turn.why.threads;
      // Undo puts a whole turn back: beside its one file, else on a line of its own.
      const undo = undoable()?.id === turn.id ? [press(t("Undo"), ["undo", turn.id])] : [];
      const one = turn.changes.length === 1;
      return [
        ...(undo.length && !one ? [{ id: turn.id, title: t(byScript ? "A script changed {n} files" : "The agent changed {n} files", { n: turn.changes.length }), at: turn.ended, actions: undo }] : []),
        ...turn.changes.map((c) => ({ id: `${turn.id}:${deed("see", c.path)}`, title: nameAt(c.path), where: c.path, at: turn.ended, ...diffOf(c), actions: [...(canSee(c.path) ? [press(t("Look at it"), ["see", c.path], { look: true })] : []), ...(one ? undo : [])] })),
      ];
    });
    return { items: [...waits, ...items], ...(unseen.length ? { clear: press(t("Mark all as seen"), ["seen"]) } : {}) };
  }

  let shellDue = 0;
  function tellShell() {
    if (!shell.on || shellDue) return;
    shellDue = setTimeout(() => {
      shellDue = 0;
      const d = state.data;
      const v = currentView();
      shell.tell("work", { kind: d.studio.name.replace(/^tome-/, ""), title: d.work.title, path: d.work.dir, problems: d.problems.length + (d.grammarProblems?.length ?? 0) });
      shell.tell("views", { items: views().slice(0, 6).map((u) => ({ id: u.id, label: u.id })), now: state.adhoc ? "" : v.id });
      shell.tell("tools", { items: askChecks().length <= FEW_ASKS ? askChecks().map(askButton) : [] });
      shell.tell("zoom", { now: state.camera ? Math.round(state.camera.scale() * 100) / 100 : null });
      shell.tell("selected", shellSelected());
      shell.tell("threads", shellThreads());
      shell.tell("changes", shellChanges());
    }, 30);
  }

  /** A move's button, or a check for the agent: the words in the box beside the place go with it. */
  async function pressMove(mid) {
    const move = state.data.studio.moves.find((m) => m.id === mid);
    if (!move) return;
    const text = state.writing ? boxText("new") : "";
    const on = move.on ? inHand()?.thing : null;
    const done = await act(async () => {
      await api.move(id, { move: mid, on, text });
      if (!move.run) tellSent([sentItem(on ? { thing: on } : null, text || move.say || move.id, `${t("Move")} · ${move.id}`)]);
    });
    if (done && text) wordsGone();
  }
  async function pressAsk(cid) {
    const text = state.writing ? boxText("new") : "";
    const check = state.data.checks.find((c) => c.id === cid);
    const done = await act(async () => {
      await api.comment(id, { op: "new", anchor: null, text, check: cid, send: true });
      tellSent([sentItem(null, text || check?.ask || cid, `${t("Check")} · ${cid}`)]);
    });
    if (done && text) wordsGone();
  }
  function wordsGone() {
    Object.assign(state, { writing: false });
    state.texts.new = "";
    renderPanel();
  }

  const doing = {
    go: (tid) => goThing(tid),
    view: (vid) => setView(vid),
    kind: (kind) => setView(null, tableOf(kind)),
    many: (kind, ids) => setView(null, { ...tableOf(kind), id: `#${kind}←`, ids }),
    file: (file) => openFile(file),
    see: (path) => {
      const x = state.data.things.find((u) => u.path === path || u.note === path);
      if (x) goThing(x.id);
      else if (state.data.files.includes(path)) openFile(path);
    },
    read: () => {
      state.reading = !paneOpen();
      const tid = inHand()?.thing;
      if (tid) state.selected = tid;
      renderDoc();
      mark();
    },
    "put-down": () => closeFocus(),
    move: (mid) => pressMove(mid),
    ask: (cid) => pressAsk(cid),
    settle: (turn, path, take) => act(() => api.proposal(id, { turn, path, take })),
    // Only the turn the button was drawn for: another one may have ended meanwhile.
    undo: (turn) => (undoable()?.id === turn ? undoLast() : undefined),
    seen: () => {
      state.seenTurn = state.data.turns.find((x) => x.ended && !x.undone && x.changes.length)?.id ?? state.seenTurn;
      saved("seenTurn", state.seenTurn);
      render();
    },
  };
  const shellAsks = {
    setView: (vid) => void (views().some((v) => v.id === vid) && setView(vid)),
    zoomBy: (k) => void state.camera?.zoomBy(k),
    act: (name, value) => {
      // Asked for from outside the work: no box opens beside the place.
      state.downOnWork = false;
      if (name === "field") {
        const tid = inHand()?.thing;
        if (tid) pointAt(value ? { thing: tid, field: value } : { thing: tid });
        return;
      }
      const what = deeds[Number(name === "do" ? value : name)];
      if (what) void doing[what[0]]?.(...what.slice(1));
    },
    say: async (text, { send = true } = {}) => {
      const a = inHand();
      const anchor = a ? { ...a, label: label(a) } : null;
      const done = await act(async () => {
        await api.comment(id, { op: "new", anchor, text, send });
        if (send) tellSent([sentItem(anchor, text)]);
      });
      // The place is done with, unless words of its own are still in its box; its thing stays in hand.
      if (done && !(state.texts.new ?? "").trim()) {
        state.writing = false;
        placeDone(a);
      }
      return done;
    },
    thread: async (tid, op, text) => {
      if (op === "show") return void showThread(tid);
      const x = state.data.threads.find((u) => u.id === tid);
      if (!x) return false;
      if (op === "send") return sendKept(tid);
      if (op === "reply") {
        return act(async () => {
          await api.comment(id, { op: "say", id: tid, text, send: true });
          tellSent([sentItem(x.anchor, text)]);
        });
      }
      if (op === "resolve") return act(() => api.comment(id, { op, id: tid, resolved: true }));
      if (op === "edit") return act(() => api.comment(id, { op, id: tid, text }));
      if (op === "unsend" || op === "drop") return act(() => api.comment(id, { op, id: tid }));
      return false;
    },
    unpoint: () => {
      state.active = null;
      closeFocus();
    },
  };

  // -- following the files --

  async function reload() {
    try {
      state.data = await api.work(id);
    } catch (e) {
      // Embedded, with the server away: the host says so over the page.
      if (!(EMBED && lost)) toast(e.message);
      return;
    }
    render();
  }

  render();
  if (EMBED) {
    // The list of comments, moves and checks beside the work when there is room; the host shows and hides it.
    if (innerWidth < 760) page.classList.add("panel-off");
    Object.assign(driven, {
      setTheme: (theme) => applyTheme(theme),
      closeBubble: () => void (bubbleSubject() && closeBubble()),
      sendAll: () => void sendAll(),
      showPanel: (on) => {
        page.classList.toggle("panel-off", on === undefined ? !page.classList.contains("panel-off") : !on);
        placeBubble();
      },
      fit: () => {
        if (shell.on) state.moved = false;
        if (currentView().type === "graph" && !state.moved) renderStage();
        placeBubble();
      },
      closeFocus: () => closeFocus(),
      focusBoard: (tid) => void (thing(tid) && select(tid, { point: false })),
      ...(shell.on ? shellAsks : {}),
    });
    // The graph's scale follows the window.
    if (shell.on) addEventListener("resize", () => tellShell());
    sayReady(t("Click a thing, a line or a field, or select a passage, to comment. Moves and checks are on the right."));
    setTimeout(() => sayReady(), 4000);
  }

  // Embedded and out of sight (the host shows something else): no request stays open.
  let waiting = null;
  if (EMBED) {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) waiting?.abort();
      else void reload();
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
  (async () => {
    for (;;) {
      if (EMBED && document.hidden) await shown();
      try {
        waiting = EMBED ? new AbortController() : null;
        const r = await api.wait(id, state.data.rev, state.data.listening, waiting?.signal);
        if (r.changed) await reload();
      } catch (e) {
        if (EMBED && e?.name === "AbortError") continue;
        await sleep(2000);
        // Embedded: once the server answers again, the host hears it now, not after a long poll.
        if (EMBED && lost) await reload();
      }
    }
  })();
}

const m = location.pathname.match(/^\/w\/([0-9a-f]+)/);
if (m) showWork(m[1]);
else showList();
