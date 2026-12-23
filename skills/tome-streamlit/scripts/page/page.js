// The page: `/` lists the opened apps, `/d/<id>` shows one: the running app
// (it works as it does anywhere: widgets, reruns) with the comments beside
// it. Comment (or C) picks a part of the app: an element, with Alt the block
// around it, or an area dragged over. The comment names that part and the
// line of code that made it; an agent that waits for comments answers in the
// thread and changes the code, and the app reruns at once.

// ---- words ----

const zh = {
  "Say how to change it…": "说说怎么改…",
  "File": "文件",
  "App": "应用",
  "Version": "版本",
  "State": "状态",
  "Written in": "写在",
  "Called from": "从这里调用",
  "Text": "文字",
  "Label": "标签",
  "line {n}": "第 {n} 行",
  "lines {a}–{b}": "第 {a}–{b} 行",
  "Mark all as seen": "都看过了",
  "Streamlit apps": "Streamlit 应用",
  "No app is open. An agent opens one with the tome-streamlit skill.": "还没有打开的应用。让 agent 用 tome-streamlit skill 打开一个。",
  "{n} open comments": "{n} 条未解决的评论",
  "All apps": "全部应用",
  "The app could not be opened.": "应用打不开。",
  "Interact": "交互",
  "Comments": "评论栏",
  "Reload": "重新载入",
  "Full width": "全宽",
  "Desktop": "桌面",
  "Tablet": "平板",
  "Phone": "手机",
  "Running": "运行中",
  "Starting…": "启动中…",
  "Not running": "没在运行",
  "The app is not running. Ask the agent to open it again.": "应用没在运行。让 agent 再打开一次。",
  "Its last output:": "它最后的输出：",
  "Click a part of the app or drag over an area, then the next one. Alt: the block around it. Esc to stop.": "点应用的一部分或拖出一块区域，接着点下一处。按住 Alt：外面那一块。Esc 退出。",
  "An agent is listening. What you send goes to it now.": "Agent 在等。发出的评论马上交给它。",
  "No agent is listening. What you send waits in line, and it takes them in order next time.": "Agent 没在等。发出的评论先排队，它下次来取时按顺序一起拿走。",
  "Agent Online": "Agent 在线",
  "Agent Offline": "Agent 离线",
  "{n} queued": "排队 {n}",
  "Ask about this app, or say what to change.": "对这个应用提问，或者说要怎么改。",
  "What about this part? Ask, or say what to change.": "这里怎么了？提问，或者说要怎么改。",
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
  "Agent working": "Agent 在改",
  "Add": "补充",
  "Add a word: the agent hears it at its next step.": "补一句：Agent 下一步就会看到。",
  "Click the next place to go on: this one is kept pending.": "接着点下一处：这一条会先攒着。",
  "Writing next to it in the app.": "在应用里它旁边写。",
  "Close": "关闭",
  "New": "新的",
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
  "Whole app": "整个应用",
  "Area": "区域",
  "{n} elements": "{n} 个元素",
  "Block": "块",
  "Drop this place": "不针对这里",
  "No comments yet. Press Comment, then click a part of the app.": "还没有评论。按「评论」，再点应用的一部分。",
  "Copy path": "复制路径",
  "Copied": "已复制",
  "line not found": "没找到代码行",
  "Click a part of the app to comment; {key} for the block around it.": "点应用的一部分来评论；按住 {key} 选外面那一块。",
  "No comments yet. Click a part of the app.": "还没有评论。点应用的一部分。",
};
const ja = {
  "Say how to change it…": "どう直すか書く…",
  "File": "ファイル",
  "App": "アプリ",
  "Version": "バージョン",
  "State": "状態",
  "Written in": "書いた場所",
  "Called from": "呼び出し元",
  "Text": "文字",
  "Label": "ラベル",
  "line {n}": "{n} 行目",
  "lines {a}–{b}": "{a}–{b} 行目",
  "Mark all as seen": "すべて確認済みにする",
  "Streamlit apps": "Streamlit アプリ",
  "No app is open. An agent opens one with the tome-streamlit skill.": "開いているアプリはありません。agent が tome-streamlit skill で開きます。",
  "{n} open comments": "未解決のコメント {n} 件",
  "All apps": "すべてのアプリ",
  "The app could not be opened.": "アプリを開けません。",
  "Interact": "インタラクション",
  "Comments": "コメント欄",
  "Reload": "再読み込み",
  "Full width": "全幅",
  "Desktop": "デスクトップ",
  "Tablet": "タブレット",
  "Phone": "スマホ",
  "Running": "実行中",
  "Starting…": "起動中…",
  "Not running": "停止中",
  "The app is not running. Ask the agent to open it again.": "アプリは動いていません。agent にもう一度開いてもらってください。",
  "Its last output:": "最後の出力：",
  "Click a part of the app or drag over an area, then the next one. Alt: the block around it. Esc to stop.": "アプリの一部をクリックするか範囲をドラッグ、続けて次の場所へ。Alt：その外側のブロック。Esc でやめる。",
  "An agent is listening. What you send goes to it now.": "Agent が待っています。送ったコメントはすぐに届きます。",
  "No agent is listening. What you send waits in line, and it takes them in order next time.": "待っている Agent はいません。送ったコメントは送信待ちになり、次に来たとき順番にまとめて届きます。",
  "Agent Online": "Agent オンライン",
  "Agent Offline": "Agent オフライン",
  "{n} queued": "送信待ち {n}",
  "Ask about this app, or say what to change.": "このアプリについて質問するか、どう変えるかを書く。",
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
  "Agent working": "Agent 作業中",
  "Add": "付け足す",
  "Add a word: the agent hears it at its next step.": "ひとこと付け足す：Agent は次の手順で読みます。",
  "Click the next place to go on: this one is kept pending.": "次の場所をクリックして続ける：これは保留にしておきます。",
  "Writing next to it in the app.": "アプリの中、その横で書いています。",
  "Close": "閉じる",
  "New": "新規",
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
  "Whole app": "アプリ全体",
  "Area": "範囲",
  "{n} elements": "要素 {n} 個",
  "Block": "ブロック",
  "Drop this place": "この場所を外す",
  "No comments yet. Press Comment, then click a part of the app.": "コメントはまだありません。「コメント」を押してアプリの一部をクリック。",
  "Copy path": "パスをコピー",
  "Copied": "コピーしました",
  "line not found": "コードの行が見つかりません",
  "Click a part of the app to comment; {key} for the block around it.": "アプリの一部をクリックしてコメント。{key} でその外側のブロック。",
  "No comments yet. Click a part of the app.": "コメントはまだありません。アプリの一部をクリック。",
};
export const tables = { zh, ja };
// ---- embedded in an app ----
// `?embed=team`, or a host object an app put in before the page's scripts
// (`window.tomeHost`: `{embed, lang, theme, post(message)}`). Then the page is
// only the running app: no bar, no panel unless the host asks, always taking
// a comment, the host's colours and language; it tells the host what happens
// (`post`) and the host drives it (`window.tomeEmbed`). Without either,
// nothing below changes the page.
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
/** The host's colours and fonts: CSS variables on the page (`--bg`, `--canvas`…) and its scheme. */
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
/** The app draws the bar, the comments and the details itself (docs/EMBED.md, sections 9–12): it is told them. Its file is asked for only then: a server still running from before has none. */
const shell = EMBED && host?.shell ? (await import("/__tome/embed.js")).shellOf(host, tell) : { on: false, tell() {} };
const language = (EMBED && host?.lang) || navigator.language || "en";
const lang = language.startsWith("zh") ? "zh" : language.startsWith("ja") ? "ja" : "en";
function t(text, values = {}) {
  let out = tables[lang]?.[text] ?? text;
  for (const [k, v] of Object.entries(values)) out = out.replace(`{${k}}`, String(v));
  return out;
}

// ---- the server ----

const WRITE = { "content-type": "application/json", "x-tome-streamlit": "1" };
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
  apps: () => call("/api/apps"),
  app: (id) => call("/api/app?" + q({ id })),
  source: (id, e) => call("/api/source?" + q({ id, path: JSON.stringify(e.path ?? null), type: e.type ?? "", kind: e.kind ?? "", label: e.label ?? "", text: (e.text ?? "").slice(0, 300) })),
  code: (id, file) => call("/api/code?" + q({ id, ...(file ? { file } : {}) })),
  comments: (id) => call("/api/comments?" + q({ id })),
  comment: (id, body) => call("/api/comments?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
};

// ---- small things ----

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const root = document.getElementById("root");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const typing = (e) => e.target.closest?.("input, textarea, select, [contenteditable]");
const el = (html) => {
  const d = document.createElement("template");
  d.innerHTML = html.trim();
  return d.content.firstElementChild;
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const base = (file) => String(file ?? "").split("/").pop();

// ---- what a comment waits for (the same rules as the server's, the same in every tome skill) ----

/** "pending" (kept, not sent), "queued" (sent, no agent took it yet), "taken" (an agent got it), "answered" (the agent spoke last). */
const lastOf = (x) => x.messages[x.messages.length - 1];
const stateOf = (x) => (lastOf(x)?.from !== "user" ? "answered" : !x.sent ? "pending" : !x.taken ? "queued" : "taken");
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The order comments go to an agent: as they were sent; those sent together, as they were written. */
const byQueue = (a, b) => cmp(a.sent ?? "", b.sent ?? "") || cmp(lastOf(a)?.at ?? "", lastOf(b)?.at ?? "") || a.n - b.n;
const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
/** How long an agent that took a comment and said nothing since counts as working on it. */
const WORKING_MS = 15 * 60 * 1000;
/** An agent took it and spoke of it lately (comment-status), or took it lately: it works on it now. */
const working = (x) => !x.resolved && stateOf(x) === "taken" && Date.now() - Date.parse(x.steps?.length ? x.steps[x.steps.length - 1].at : x.taken) < WORKING_MS;
/** In a shell as narrow as a phone there is one box to write in, the shell's. */
const ONE_BOX = () => shell.on && matchMedia("(max-width: 699px)").matches;
/** A window too narrow for the panel beside the app (it covers it then). */
const NARROW = () => matchMedia("(max-width: 899px)").matches;
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
/** The keys: send one, keep it pending, send everything pending. */
const KEY = MAC ? { send: "⌘↵", pend: "⌥↵", all: "⇧⌘↵" } : { send: "Ctrl+↵", pend: "Alt+↵", all: "Ctrl+Shift+↵" };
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

const UP_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M3.8 7.6L8 3.4l4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const X_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

// ---- the list ----

async function showList() {
  document.title = t("Streamlit apps");
  const load = async () => {
    let apps = [];
    try {
      apps = (await api.apps()).apps;
    } catch (e) {
      root.innerHTML = `<div class="center">${esc(e.message)}</div>`;
      return;
    }
    root.innerHTML =
      `<div class="list"><h1>${esc(t("Streamlit apps"))}</h1>` +
      (apps.length === 0 ? `<p class="dim">${esc(t("No app is open. An agent opens one with the tome-streamlit skill."))}</p>` : "") +
      apps
        .map(
          (a) =>
            `<a class="list-row" href="/d/${esc(a.id)}"><b>${esc(a.title)}</b><span class="dim">${esc(a.running ? t("Running") : t("Not running"))}</span><span class="dim mono">${esc(a.file)}</span>` +
            (a.open ? `<span class="count">${esc(t("{n} open comments", { n: a.open }))}</span>` : "") +
            `</a>`,
        )
        .join("") +
      `</div>`;
  };
  await load();
  if (EMBED) tell("ready");
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && load());
}

// ---- one app ----

const WIDTHS = [
  { key: "full", label: "Full width", w: null },
  { key: "desktop", label: "Desktop", w: 1280 },
  { key: "tablet", label: "Tablet", w: 834 },
  { key: "phone", label: "Phone", w: 390 },
];

async function showApp(id) {
  let app;
  try {
    app = await api.app(id);
  } catch (e) {
    root.innerHTML = `<div class="center"><div>${esc(t("The app could not be opened."))} ${esc(e.message)}</div><a href="/" target="_top">${esc(t("All apps"))}</a></div>`;
    // Embedded: the host stops waiting; the page says what went wrong.
    if (EMBED) tell("ready");
    return;
  }
  document.title = app.title;
  const appOrigin = `${location.protocol}//${location.hostname}:${app.proxy}`;
  root.innerHTML = `
    <div class="app-page">
      <header class="bar">
        <a href="/" title="${esc(t("All apps"))}">←</a>
        <b class="title"></b>
        <button class="path mono" title="${esc(t("Copy path"))}"></button>
        <span class="status"></span>
        <span class="grow"></span>
        <span class="widths">${WIDTHS.map((w) => `<button data-w="${w.key}" title="${esc(t(w.label))}${w.w ? " · " + w.w : ""}">${esc(t(w.label))}</button>`).join("")}</span>
        <button class="reload">${esc(t("Reload"))}</button>
        <button class="pick">${esc(t("Interact"))}<kbd>C</kbd></button>
        <span class="agent-pill"></span>
        <button class="primary sendall" disabled></button>
        <button class="toggle"></button>
      </header>
      <div class="body">
        <div class="stage"><div class="device"><iframe title="${esc(app.title)}"></iframe></div><div class="down" hidden></div><div class="hint" hidden></div></div>
        <aside class="panel"></aside>
        ${EMBED ? `<button class="embed-pick" aria-pressed="false">${esc(t("Interact"))}</button>` : ""}
      </div>
    </div>`;
  const page = root.firstElementChild;
  const stage = page.querySelector(".stage");
  const device = page.querySelector(".device");
  const frame = page.querySelector("iframe");
  const panel = page.querySelector(".panel");
  const hint = page.querySelector(".hint");
  const down = page.querySelector(".down");
  const toggle = page.querySelector(".toggle");
  const pickButton = page.querySelector(".pick");
  const pill = page.querySelector(".agent-pill");
  const sendAllButton = page.querySelector(".sendall");
  // The thread in hand (being written, or opened from its pin), next to its place in the app.
  const bubble = el(`<div class="bubble" hidden></div>`);
  page.append(bubble);

  /** `draft`: the place of the comment being written (null: the whole app); `editing`: the pending comment being rewritten; `sources`: a part's line of code, by its path. */
  const state = { app, width: "full", picking: false, threads: [], listening: false, active: null, draft: null, editing: null, texts: {}, seen: "", sources: {}, where: null };
  const openThreads = () => state.threads.filter((x) => !x.resolved);
  const inState = (st) => openThreads().filter((x) => stateOf(x) === st);
  const toApp = (msg) => frame.contentWindow?.postMessage({ tome: 1, ...msg }, appOrigin);

  function load() {
    state.shown = false;
    frame.src = `${appOrigin}${app.path}`;
  }

  // -- the bar --

  /** Embedded: the counts the host was last told. */
  let countsTold = "";
  function renderBar() {
    page.querySelector(".title").textContent = state.app.title;
    const p = page.querySelector(".path");
    if (!p.dataset.copied) p.textContent = state.app.file;
    const s = page.querySelector(".status");
    s.className = "status " + (state.app.ready ? "up" : state.app.running ? "starting" : "gone");
    s.textContent = state.app.ready ? t("Running") : state.app.running ? t("Starting…") : t("Not running");
    for (const b of page.querySelectorAll(".widths button")) b.classList.toggle("on", b.dataset.w === state.width);
    pickButton.classList.toggle("on", state.picking);
    const n = openThreads().length;
    toggle.textContent = `${t("Comments")} ${n}`;
    const queued = inState("queued").length;
    const busy = openThreads().filter(working);
    if (busy.length) {
      // Those the agent took together, and how many of them it answered.
      const last = busy.map((x) => x.taken).sort().pop();
      const group = state.threads.filter((x) => x.taken === last);
      const done = group.filter((x) => x.resolved || stateOf(x) === "answered").length;
      pill.className = "agent-pill working";
      pill.innerHTML = `<span class="dot" aria-hidden="true"></span>${esc(t("Agent working"))}` + (group.length > 1 ? ` · ${done}/${group.length}` : "");
    } else {
      pill.className = "agent-pill" + (state.listening ? " on" : queued ? " queued" : "");
      pill.innerHTML = `<span class="dot" aria-hidden="true"></span>` + (state.listening ? esc(t("Agent Online")) : queued ? `<b>${esc(t("{n} queued", { n: queued }))}</b> · ${esc(t("Agent Offline"))}` : esc(t("Agent Offline")));
    }
    const pending = inState("pending").length;
    if (EMBED && `${pending}/${n}` !== countsTold) {
      countsTold = `${pending}/${n}`;
      tell("counts", { pending, open: n });
    }
    tellShell();
    sendAllButton.disabled = pending === 0;
    sendAllButton.innerHTML = `${esc(t("Send all"))} <span class="n">${pending}</span>` + (pending ? `<kbd>${esc(KEY.all)}</kbd>` : "");
  }

  function layout() {
    const w = WIDTHS.find((x) => x.key === state.width)?.w ?? null;
    device.classList.toggle("sized", w !== null);
    device.style.width = w ? `${w}px` : "";
    placeBubble();
  }

  function renderDown() {
    const gone = !state.app.ready && !state.app.running;
    // Embedded, there is no bar to say the app is starting: the stage says it.
    const starting = EMBED && !state.app.ready && state.app.running && !state.shown;
    down.hidden = !gone && !starting;
    if (gone) down.innerHTML = `<p>${esc(t("The app is not running. Ask the agent to open it again."))}</p>` + (state.app.log ? `<p class="dim">${esc(t("Its last output:"))}</p><pre>${esc(state.app.log)}</pre>` : "");
    else if (starting) down.innerHTML = `<p class="dim">${esc(t("Starting…"))}</p>`;
    // Embedded: an app that failed to start is shown too (with what it said).
    if (EMBED && gone) maybeReady(true);
  }

  /** What to do on this page, in a line: the host's footer shows it. */
  const embedHint = () => t("Click a part of the app to comment; {key} for the block around it.", { key: MAC ? "⌥" : "Alt" });
  // Embedded: the host hears `ready` once the app shows (or failed to start; or after a few seconds).
  let toldReady = false;
  function maybeReady(late = false) {
    if (!EMBED || toldReady) return;
    if (!late && !state.shown) return;
    toldReady = true;
    // After the next paint; a page drawn off screen paints no frame, so a timer too.
    let said = false;
    const go = () => {
      if (said) return;
      said = true;
      tell("ready", { boards: 1, hint: embedHint() });
    };
    requestAnimationFrame(() => requestAnimationFrame(go));
    setTimeout(go, 120);
  }

  /** Embedded: how the probe marks what is under the pointer and the place in hand (the host's colours). */
  function probeLook() {
    if (!EMBED) return {};
    const css = getComputedStyle(document.documentElement);
    const v = (name) => css.getPropertyValue(name).trim();
    // In a shell the pins too: one look for each state, as in its list.
    const pins = shell.on ? { queue: v("--queue"), "queue-text": v("--queue-text"), pending: v("--pending-line"), work: v("--work"), "work-text": v("--work-text"), "work-wash": v("--work-wash"), new: v("--new"), dim: v("--dim"), panel: v("--panel"), text: v("--text"), on: v("--on-mark"), sel: v("--sel") } : null;
    return { embed: true, look: { line: v("--hover-line"), wash: v("--sel-wash"), sel: v("--sel-line"), ...(pins ? { pins } : {}) } };
  }

  /** Embedded: a place in the app in words, for the host ("button “Refresh” · app.py:9", "Block · column", "Area · 3 elements"). */
  /** The line that made a part: kept with a comment's place, else looked up ({file, line, code, stack}, or null). */
  const sourceOf = (e) => (e.source !== undefined ? e.source : e.path ? state.sources[`${e.kind}:${e.path.join(",")}`] : null) ?? null;
  /** In a shell: what names a part, its label or a few words of its own (not a chart's axes or a table's cells). */
  const PICTURE = /chart|frame|table|plot|figure|map|graph/i;
  const saidBy = (e) => String(e.label || (PICTURE.test(e.type ?? "") || (e.text ?? "").length > 60 ? "" : e.text) || "").replace(/\s+/g, " ").trim();
  function placeName(a) {
    if (!a) return t("Whole app");
    const part = (e) => {
      const name = e.kind === "block" ? t("Block") + (e.type ? ` · ${e.type}` : "") : (e.type ?? e.testid ?? "");
      const what = shell.on ? saidBy(e) : String(e.label || e.text || "").replace(/\s+/g, " ").trim();
      const src = sourceOf(e);
      return `${name}${what ? ` “${what.slice(0, 60)}”` : ""}${src ? ` · ${base(src.file)}:${src.line}` : ""}`;
    };
    if (a.element) return part(a.element);
    return t("Area") + (a.elements?.length ? ` · ${t("{n} elements", { n: a.elements.length })}` : "");
  }
  /** Embedded: tells the host comments went to the agent's queue: [{board, where, text}], cut to what it takes. */
  function tellSent(list) {
    if (!EMBED || !list.length) return;
    const cut = (s, n) => String(s ?? "").slice(0, n);
    const board = state.app.title || base(state.app.file);
    tell("commentsSent", { items: list.slice(0, 20).map((x) => ({ board: cut(board, 120), where: cut(placeName(x.anchor), 120), text: cut(x.text, 2000) })) });
  }

  // -- the pins, in the app --

  const placeOf = (a) => a?.element ?? a?.elements?.[0] ?? null;
  /** The part the bubble stands by: the place in hand, else the opened thread's. */
  function bubblePart() {
    const x = state.draft ? null : state.threads.find((th) => th.id === state.active && !th.resolved);
    const e = placeOf(state.draft ?? x?.anchor);
    return e?.path ? { kind: e.kind, path: e.path, key: `${e.kind}:${e.path.join(",")}` } : null;
  }
  function sendMarks() {
    const marks = [];
    const works = [];
    for (const x of openThreads()) {
      const e = placeOf(x.anchor);
      if (!e?.path) continue;
      const busy = working(x);
      // What the agent does now shows beside its pin, unless the bubble shows it.
      const step = busy && x.steps?.length && !bubbleOn(x.id) ? x.steps[x.steps.length - 1].text : null;
      marks.push({ n: x.n, kind: e.kind, path: e.path, on: x.id === state.active, look: busy ? "working" : ({ pending: "pending", answered: "replied", ...(shell.on ? { taken: "taken" } : {}) }[stateOf(x)] ?? null), step });
      // In a shell a part with several comments being worked on has one outline.
      if (busy && !(shell.on && works.some((w) => w.kind === e.kind && w.path.join(",") === e.path.join(",")))) works.push({ kind: e.kind, path: e.path });
    }
    const active = state.threads.find((x) => x.id === state.active);
    const spot = placeOf(state.draft) ?? placeOf(active?.anchor);
    const part = bubblePart();
    toApp({ type: "marks", marks, works, spot: spot?.path ? { kind: spot.kind, path: spot.path } : null, anchor: part ? { kind: part.kind, path: part.path } : null });
  }

  // -- taking a comment --

  function setPicking(on) {
    state.picking = on;
    stage.classList.toggle("picking", on);
    toApp({ type: "pick", on, ...probeLook() });
    hint.hidden = !on || EMBED;
    hint.textContent = t("Click a part of the app or drag over an area, then the next one. Alt: the block around it. Esc to stop.");
    // Embedded: the toggle is pressed while the app is used as it is (not taking a comment).
    if (EMBED) page.querySelector(".embed-pick")?.setAttribute("aria-pressed", String(!on));
    renderBar();
  }

  async function lookUp(e) {
    if (!e || !e.path) return;
    const k = `${e.kind}:${e.path.join(",")}`;
    if (k in state.sources) return;
    state.sources[k] = undefined;
    try {
      state.sources[k] = (await api.source(id, e)).source;
    } catch {
      state.sources[k] = null;
    }
    renderPanel();
  }

  addEventListener("message", (e) => {
    const m = e.data;
    if (e.source !== frame.contentWindow || e.origin !== appOrigin || !m || m.tome !== 1) return;
    if (m.type === "ready") {
      if (state.picking || shell.on) toApp({ type: "pick", on: state.picking, ...probeLook() });
      sendMarks();
      if (EMBED) {
        state.shown = true;
        renderDown();
        maybeReady();
      }
    } else if ((m.type === "pick" || m.type === "area") && state.picking) {
      // Pointing stays on: the next place takes the one in hand, whose words are kept pending (none: it goes).
      const next = { element: m.type === "pick" ? m.element : null, elements: m.type === "area" ? (m.elements ?? []) : [], rect: m.rect, width: m.width };
      void (async () => {
        await keepDraft();
        state.draft = next;
        state.active = null;
        state.where = null;
        // Narrow: the panel would cover the app; the bubble is a sheet below it.
        // Embedded: the bubble alone, unless there is no part for it to stand by.
        if (EMBED) {
          if (!bubblePart()) page.classList.add("panel-open");
        } else page.classList.toggle("panel-open", !NARROW());
        sendMarks();
        renderPanel();
        lookUp(placeOf(state.draft));
        // In a shell every part of an area is told with its line; with no part to stand by, or on a phone, the shell's box is the one.
        if (shell.on) {
          for (const e of next.elements.slice(1)) lookUp(e);
          if (ONE_BOX() || !bubblePart()) tell("compose");
        }
        page.querySelector('.composer[data-key="new"] textarea')?.focus();
      })();
    } else if (m.type === "where") {
      // Where the bubble's part is in the app (null: out of sight).
      const part = bubblePart();
      const rect = part && m.key === part.key && Array.isArray(m.rect) ? m.rect : null;
      const had = Boolean(state.where);
      state.where = rect;
      if (had !== Boolean(rect)) renderPanel();
      else placeBubble();
      // Embedded: the bubble is where the words go; it takes them at once.
      if (EMBED && !had && rect && state.draft && !document.activeElement?.closest?.(".composer")) bubble.querySelector('.composer[data-key="new"] textarea')?.focus();
    } else if (m.type === "show") {
      const x = openThreads().find((th) => th.n === m.n);
      if (x) show(x.id);
    } else if (m.type === "key" && m.all && shell.on) void sendAll();
    else if (m.type === "key") key({ key: m.key, preventDefault() {}, target: document.body });
  });

  // -- the panel --

  function partHtml(e) {
    const what = e.label || e.text;
    const head = `<b>${esc(e.kind === "block" ? `${t("Block")} · ${e.type ?? ""}` : (e.type ?? e.testid ?? ""))}</b>${e.key ? ` <span class="mono">key=${esc(e.key)}</span>` : ""}`;
    const k = e.path ? `${e.kind}:${e.path.join(",")}` : null;
    const src = e.source !== undefined ? e.source : k ? state.sources[k] : null;
    // The line, and where a helper that made it was called from.
    const via = (src?.stack ?? []).slice(1, 3).map((f) => `← ${base(f[0])}:${f[1]}`).join(" ");
    const line = src ? `<div class="src mono" title="${esc(src.file)}:${src.line}">${esc(base(src.file))}:${src.line}  ${esc(src.code ?? "")}${via ? `<span class="dim">  ${esc(via)}</span>` : ""}</div>` : src === null && k && k in state.sources ? `<div class="src dim">${esc(t("line not found"))}</div>` : "";
    return `${head} ${what ? esc(`“${what.slice(0, 120)}”`) : ""}${line}`;
  }
  function aboutHtml(a) {
    if (a.element) return partHtml(a.element);
    return `<b>${esc(t("Area"))}</b>${a.elements?.length ? " · " + esc(t("{n} elements", { n: a.elements.length })) : ""}` + (a.elements?.[0] ? `<div>${partHtml(a.elements[0])}</div>` : "");
  }

  /** A box to write in; what was typed outlives the panel being drawn again. `add`: words for the agent working on it, sent at once. */
  const composer = (key, placeholder, add = false) => `
    <div class="composer" data-key="${esc(key)}">
      <textarea rows="${add ? 2 : 3}" placeholder="${esc(placeholder)}">${esc(state.texts[key] ?? "")}</textarea>
      <div class="actions">${add ? "" : `<button class="pend">${esc(t("Add to pending"))} <kbd>${esc(KEY.pend)}</kbd></button>`}<button class="primary submit">${esc(add ? t("Add") : t("Send"))} <kbd>${esc(KEY.send)}</kbd></button></div>
    </div>`;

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
    const editing = st === "pending" && state.editing === x.id;
    const chip = {
      pending: `<span class="chip pending">${esc(t("Pending"))}</span>`,
      queued: `<span class="chip queued">${CLOCK_ICON}${esc(t("Queued"))}</span>`,
      taken: busy
        ? `<span class="chip working"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${esc(t("Agent working"))}</span><span class="meta">${esc(clock(x.taken))}</span>`
        : `<span class="chip got">${CHECK_ICON}${esc(t("Agent got it"))}</span><span class="meta">${esc(clock(x.taken))}</span>`,
      answered: `<span class="chip replied">${esc(t("Agent replied"))}</span>`,
    }[st];
    const right =
      (st === "queued" ? `<button class="link unsend">${esc(t("Withdraw"))}</button>` : st === "pending" ? "" : `<button class="link resolve">${esc(t("Resolve"))}</button>`) +
      (inBubble ? `<button class="link close" title="${esc(t("Close"))} (esc)">×</button>` : "");
    const messages = editing ? x.messages.slice(0, -1) : x.messages;
    const said = (m) => `<div class="message ${esc(m.from)}"><i>${esc(m.from === "agent" ? t("Agent") : t("You"))}</i><div>${esc(m.text)}</div></div>`;
    // The agent's steps this round come before its answer.
    const words = st === "answered" && x.steps?.length ? messages.slice(0, -1).map(said).join("") + stepsHtml(x, inBubble) + said(lastOf(x)) : messages.map(said).join("") + stepsHtml(x, inBubble);
    const box = inBubble || (on && !bubbleOn(x.id));
    return (
      `<div class="thread ${st}${busy ? " working" : ""}${on ? " on" : ""}" data-thread="${esc(x.id)}">` +
      `<div class="thread-head"><span class="pin static${busy ? " working" : ({ pending: " pending", answered: " replied" }[st] ?? "")}">${x.n}</span>${chip}` +
      (x.anchor ? "" : `<span class="dim">${esc(t("Whole app"))}</span>`) +
      (editing ? `<span class="dim">${esc(t("Editing"))}</span>` : "") +
      `<span class="right">${right}</span></div>` +
      (x.anchor ? `<div class="about">${aboutHtml(x.anchor)}</div>` : "") +
      words +
      (editing
        ? `<div class="composer" data-key="edit:${esc(x.id)}"><textarea rows="3">${esc(state.texts["edit:" + x.id] ?? lastOf(x).text)}</textarea>` +
          `<div class="actions"><button class="cancel">${esc(t("Cancel"))} <kbd>esc</kbd></button><button class="primary save">${esc(t("Save"))} <kbd>${esc(KEY.send)}</kbd></button></div></div>`
        : st === "pending"
          ? `<div class="acts"><button class="link edit">${esc(t("Edit"))}</button><button class="link drop-it">${esc(t("Delete"))}</button><span class="grow"></span><button class="small send">${esc(t("Send this one"))}</button></div>`
          : box
            ? st === "taken"
              ? composer("reply:" + x.id, t("Add a word: the agent hears it at its next step."), true)
              : composer("reply:" + x.id, t("Reply"))
            : "") +
      `</div>`
    );
  }

  /** What the bubble shows: the place in hand ({draft}), or the opened thread ({thread}); null: no bubble (no part to stand by, or it is out of sight). */
  function bubbleSubject() {
    if (!bubblePart() || !state.where) return null;
    // In a shell: only the box for a new comment (the shell has the threads), and on a phone the shell's own.
    if (shell.on && (!state.draft || ONE_BOX())) return null;
    return state.draft ? { draft: true, a: state.draft } : { thread: state.threads.find((th) => th.id === state.active) };
  }
  /** Whether the bubble holds that thread (null: the place in hand). */
  const bubbleOn = (threadId) => {
    const s = bubbleSubject();
    return threadId === null ? Boolean(s?.draft) : s?.thread?.id === threadId;
  };

  /** Embedded: whether the host was told the bubble is open. */
  let bubbleTold = false;
  function renderBubble() {
    const s = bubbleSubject();
    if (EMBED && Boolean(s) !== bubbleTold) {
      bubbleTold = Boolean(s);
      tell("bubble", { open: bubbleTold });
    }
    if (!s) {
      bubble.hidden = true;
      bubble.innerHTML = "";
      return;
    }
    if (shell.on) return void renderPinForm();
    bubble.innerHTML = s.draft
      ? `<div class="thread on new-place"><div class="thread-head"><span class="chip pending">${esc(t("New"))}</span><span class="right"><button class="link close" title="${esc(t("Close"))} (esc)">×</button></span></div>` +
        `<div class="about">${aboutHtml(s.a)}</div>` +
        composer("new", t("What about this part? Ask, or say what to change.")) +
        (state.picking ? `<div class="bubble-foot">${esc(t("Click the next place to go on: this one is kept pending."))}</div>` : "") +
        `</div>`
      : card(s.thread, true);
    placeBubble();
  }

  /** In a shell: the box by the place in hand; its words stay in it while the rest is drawn again (a word may be being composed). */
  let formFor = null;
  function renderPinForm() {
    const name = placeName(state.draft);
    if (formFor !== state.draft || !bubble.querySelector(".pin-form")) {
      formFor = state.draft;
      bubble.classList.add("pin-bubble");
      bubble.innerHTML =
        `<div class="composer pin-form" data-key="new"><label></label>` +
        `<textarea rows="1" placeholder="${esc(t("Say how to change it…"))}">${esc(state.texts.new ?? "")}</textarea>` +
        `<button class="close" title="${esc(t("Close"))}" aria-label="${esc(t("Close"))}">${X_ICON}</button>` +
        `<button class="pend">${esc(t("Add to pending"))} <kbd>${esc(KEY.pend)}</kbd></button>` +
        `<button class="submit" title="${esc(t("Send"))}" aria-label="${esc(t("Send"))}">${UP_ICON}</button></div>`;
    }
    const label = bubble.querySelector("label");
    label.textContent = label.title = name;
    bubble.querySelector("textarea").setAttribute("aria-label", name);
    growForm();
    placeBubble();
  }
  function growForm() {
    const box = bubble.querySelector(".pin-form textarea");
    if (!box) return;
    box.style.height = "";
    if (box.value) box.style.height = Math.min(box.scrollHeight, 120) + "px";
  }

  /** Puts the bubble beside its part (where the app says it is), inside the stage. */
  function placeBubble() {
    if (!bubbleSubject() || !bubble.firstChild) return void (bubble.hidden = true);
    const f = frame.getBoundingClientRect();
    const [x, y, w0, h0] = state.where;
    const r = { left: f.left + x, top: f.top + y, right: f.left + x + w0, bottom: f.top + y + h0 };
    const s = stage.getBoundingClientRect();
    const box = { left: Math.max(s.left, f.left), top: Math.max(s.top, f.top), right: Math.min(s.right, f.right), bottom: Math.min(s.bottom, f.bottom) };
    bubble.hidden = false;
    if (matchMedia("(max-width: 699px)").matches) {
      // A phone: a sheet along the bottom.
      bubble.style.left = bubble.style.top = "";
      return;
    }
    const w = bubble.offsetWidth;
    const h = bubble.offsetHeight;
    if (shell.on) {
      // Under the part, or over it: parts are often as wide as the app.
      const under = r.bottom + 8 + h <= box.bottom - 8 ? r.bottom + 8 : r.top - 8 - h >= box.top + 8 ? r.top - 8 - h : box.bottom - 8 - h;
      bubble.style.left = clamp(r.left, box.left + 8, Math.max(box.left + 8, box.right - w - 8)) + "px";
      bubble.style.top = Math.max(box.top + 8, under) + "px";
      return;
    }
    let left = r.right + 10;
    if (left + w > box.right - 8) left = r.left - w - 10;
    left = clamp(left, box.left + 8, Math.max(box.left + 8, box.right - w - 8));
    const top = clamp(r.top - 8, box.top + 8, Math.max(box.top + 8, box.bottom - h - 8));
    bubble.style.left = left + "px";
    bubble.style.top = top + "px";
  }

  /** The place in hand goes: its words kept pending, if it has any. */
  async function keepDraft() {
    const before = state.draft;
    if (!before) return;
    const text = (state.texts.new ?? "").trim();
    state.draft = null;
    if (!text) return;
    state.texts.new = "";
    try {
      await act({ op: "new", anchor: before, text, send: false });
    } catch (e) {
      state.draft = before;
      state.texts.new = text;
      console.error(e);
    }
  }

  /** Closes the bubble: the place in hand kept pending (or dropped when empty), the opened thread put down. */
  async function closeBubble() {
    if (bubbleOn(null) || (shell.on && state.draft)) await keepDraft();
    else state.active = null;
    state.where = null;
    sendMarks();
    renderPanel();
  }

  function renderPanel() {
    const focused = document.activeElement?.closest?.(".composer")?.dataset.key;
    const caret = focused ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    const pending = inState("pending").sort(byQueue);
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
        ? `<div class="batch" data-batch="${esc(batch)}"><div class="batch-head"><span>${esc(t("Sent together: {n} · {time}", { n: group.length, time: clock(group[0].sent) }))}</span><span class="grow"></span><button class="link unsend-all">${esc(t("Withdraw all"))}</button></div>${group.map((x) => card(x)).join("")}</div>`
        : group.map((x) => card(x)).join("");
      i = j;
    }
    panel.innerHTML =
      `<div class="agent-line${state.listening ? " on" : ""}"><span class="dot" aria-hidden="true"></span><span>${esc(state.listening ? t("An agent is listening. What you send goes to it now.") : t("No agent is listening. What you send waits in line, and it takes them in order next time."))}</span></div>` +
      `<div class="new">` +
      (state.draft
        ? `<div class="about">${aboutHtml(state.draft)}<button class="drop" title="${esc(t("Drop this place"))}">×</button></div>` +
          (bubbleOn(null) ? `<p class="dim writing">${esc(t("Writing next to it in the app."))}</p>` : composer("new", t("What about this part? Ask, or say what to change.")))
        : composer("new", t("Ask about this app, or say what to change."))) +
      `</div>` +
      (openThreads().length === 0 ? `<p class="dim empty">${esc(EMBED ? t("No comments yet. Click a part of the app.") : t("No comments yet. Press Comment, then click a part of the app."))}</p>` : "") +
      (pending.length ? `<div class="sec"><b>${esc(t("Pending"))}</b><span class="n">${pending.length}</span><span>· ${esc(t("only you can see these; {key} sends them together", { key: KEY.all }))}</span></div>` + pending.map((x) => card(x)).join("") : "") +
      (queued.length ? `<div class="sec"><b>${esc(t("Queued"))}</b><span class="n">${queued.length}</span><span>· ${esc(t("the agent takes them in order next time it checks"))}</span></div>` + queue : "") +
      (sent.length ? `<div class="sec"><b>${esc(t("Sent"))}</b><span class="n">${sent.length}</span></div>` + sent.map((x) => card(x)).join("") : "");
    renderBubble();
    tellShell();
    if (focused) {
      const again = page.querySelector(`.composer[data-key="${CSS.escape(focused)}"] textarea`);
      if (again && again !== document.activeElement) {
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
    const onto = key.startsWith("reply:") ? state.threads.find((x) => x.id === key.slice("reply:".length)) : null;
    const send = how === "send" || (onto && stateOf(onto) === "taken");
    const anchor = key === "new" ? state.draft : null;
    try {
      if (key === "new") {
        state.draft = null;
        await act({ op: "new", anchor, text, send });
        // Embedded: a comment sent to the queue (not one kept pending) is what the host hears.
        if (EMBED && send) tellSent([{ anchor, text }]);
      } else {
        await act({ op: "say", id: key.slice("reply:".length), text, send });
        // A reply sent waits in the queue too; words added to one the agent works on reach it at its next step.
        if (EMBED && send && onto && stateOf(onto) !== "taken") tellSent([{ anchor: onto.anchor, text }]);
      }
      if (how === "all") await sendAll();
    } catch (e) {
      state.texts[key] = text;
      // In a shell the box is by its place: both come back.
      if (shell.on && key === "new") state.draft ??= anchor;
      console.error(e);
      renderPanel();
    }
    sendMarks();
  }

  async function sendAll() {
    const pending = inState("pending");
    if (!pending.length) return;
    // Embedded: what goes, as the host shows it, in the order it goes.
    const items = EMBED ? pending.sort(byQueue).map((x) => ({ anchor: x.anchor, text: lastOf(x).text })) : null;
    await act({ op: "send-all" });
    if (items) tellSent(items);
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

  function show(threadId) {
    // The place in hand gives way: its words kept pending.
    if (state.draft) void keepDraft().then(() => (sendMarks(), renderPanel()));
    if (threadId !== state.active) state.where = null;
    state.active = threadId;
    // Embedded: the panel only when the host asks for it, or the thread has no part to stand by.
    if (EMBED) {
      if (!bubblePart()) page.classList.add("panel-open");
    } else page.classList.toggle("panel-open", !NARROW() || !bubblePart());
    const e = placeOf(state.threads.find((th) => th.id === threadId)?.anchor);
    if (e?.path) toApp({ type: "reveal", kind: e.kind, path: e.path });
    sendMarks();
    renderPanel();
    renderBar();
    panel.querySelector(".thread.on")?.scrollIntoView({ block: "nearest" });
  }

  const onInput = (e) => {
    const key = e.target.closest(".composer")?.dataset.key;
    if (key) state.texts[key] = e.target.value;
    if (shell.on) growForm();
  };
  const onKeydown = (e) => {
    const key = e.target.closest(".composer")?.dataset.key;
    if (!key) return;
    if (e.key === "Escape" && !key.startsWith("edit:") && e.currentTarget === bubble) {
      e.preventDefault();
      e.stopPropagation();
      return void closeBubble();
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
    // In a shell's box ↵ sends, as in the shell's own; ⇧↵ is a new line.
    const how = keyAction(e) ?? (shell.on && e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229 ? "send" : null);
    if (!how) return;
    e.preventDefault();
    e.stopPropagation();
    submit(key, how);
  };
  const onClick = (e) => {
    const thread = e.target.closest(".thread")?.dataset.thread;
    if (e.target.closest(".close")) return void closeBubble();
    if (e.target.closest(".submit")) return void submit(e.target.closest(".composer").dataset.key, "send");
    if (e.target.closest(".pend")) return void submit(e.target.closest(".composer").dataset.key, "pend");
    if (e.target.closest(".drop")) {
      state.draft = null;
      sendMarks();
      return void renderPanel();
    }
    if (e.target.closest(".resolve")) return void act({ op: "resolve", id: thread }).then(sendMarks);
    if (e.target.closest(".send")) {
      const x = state.threads.find((y) => y.id === thread);
      return void act({ op: "send", id: thread }).then(() => {
        if (EMBED && x) tellSent([{ anchor: x.anchor, text: lastOf(x).text }]);
        sendMarks();
      });
    }
    if (e.target.closest(".unsend")) return void act({ op: "unsend", id: thread }).then(sendMarks);
    if (e.target.closest(".unsend-all")) {
      const batch = e.target.closest(".batch").dataset.batch;
      return void (async () => {
        for (const x of inState("queued").filter((y) => y.batch === batch)) await api.comment(id, { op: "unsend", id: x.id }).catch(() => {});
        await loadComments();
      })();
    }
    if (e.target.closest(".drop-it")) return void act({ op: "drop", id: thread }).then(sendMarks);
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
  };
  for (const box of [panel, bubble]) {
    box.addEventListener("input", onInput);
    box.addEventListener("keydown", onKeydown);
    box.addEventListener("click", onClick);
  }
  sendAllButton.addEventListener("click", () => sendAll());

  // -- in a shell: what it is told, and what it asks for (docs/EMBED.md, sections 10 and 11) --

  /** The app's code as the page read it, by file: {name, at, rev, text, seen (its text when the person last looked; null: not there then)}. */
  const code = new Map();
  const opened = Date.now();
  let readingCode = false;
  async function loadCode() {
    if (!shell.on || readingCode) return;
    readingCode = true;
    try {
      const first = code.size === 0;
      for (const f of (await api.code(id)).files) {
        const had = code.get(f.file);
        if (had?.rev === f.rev) continue;
        const { text } = await api.code(id, f.file);
        code.set(f.file, { ...f, text, seen: had ? had.seen : !first && Date.parse(f.at) > opened ? null : text });
        if (!had) continue;
        // The lines moved: the place in hand is looked up again.
        state.sources = {};
        for (const e of [state.draft?.element, ...(state.draft?.elements ?? [])]) lookUp(e);
      }
      tellShell();
    } catch {
      // The server is away for a moment, or is one from before this call.
    } finally {
      readingCode = false;
    }
  }
  /** What changed in a file: the lines from the first that differs to the last; the words too when they are few. */
  function changeOf(c) {
    const item = { id: c.file, title: c.name, at: c.at };
    if (typeof c.seen !== "string" || typeof c.text !== "string") return item;
    const a = c.seen.split("\n");
    const b = c.text.split("\n");
    let head = 0;
    while (head < a.length && head < b.length && a[head] === b[head]) head++;
    let end = 0;
    while (end < a.length - head && end < b.length - head && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
    const last = b.length - end;
    item.where = last > head + 1 ? t("lines {a}–{b}", { a: head + 1, b: last }) : t("line {n}", { n: head + 1 });
    const before = a.slice(head, a.length - end);
    const after = b.slice(head, last);
    if (before.length <= 1 && after.length <= 1) Object.assign(item, { before: before.join("").trim(), after: after.join("").trim() });
    return item;
  }

  const RELOAD = { type: "button", id: "reload", label: t("Reload") };
  /** What `selected` says: the place in hand with the line that made it, and the app. */
  function shellSelected() {
    const a = state.draft;
    const field = (label, value, mono = false) => ({ type: "field", label, value: String(value), mono });
    const typeOf = (e) => (e.kind === "block" ? t("Block") + (e.type ? ` · ${e.type}` : "") : (e.type ?? e.testid ?? ""));
    const lineOf = (src) => `${base(src.file)}:${src.line}`;
    const sections = [];
    if (a?.element) {
      const e = a.element;
      const src = sourceOf(e);
      const looked = e.path && state.sources[`${e.kind}:${e.path.join(",")}`] !== undefined;
      sections.push({
        title: (saidBy(e) || typeOf(e)).slice(0, 80),
        note: saidBy(e) ? typeOf(e) : "",
        items: [
          ...(src ? [field(t("Written in"), lineOf(src), true), ...(src.code ? [{ type: "code", text: src.code }] : [])] : looked || !e.path ? [{ type: "text", tone: "dim", text: t("line not found") }] : []),
          ...(src?.stack ?? []).slice(1, 3).map((f) => field(t("Called from"), `${base(f[0])}:${f[1]}`, true)),
          ...(e.key ? [field("key", e.key, true)] : []),
          ...(e.label ? [field(t("Label"), e.label)] : []),
          ...(e.text && e.text !== e.label && !PICTURE.test(e.type ?? "") ? [field(t("Text"), e.text.slice(0, 300))] : []),
        ],
      });
    } else if (a) {
      sections.push({
        title: t("Area"),
        note: t("{n} elements", { n: a.elements.length }),
        items: a.elements.map((e) => {
          const src = sourceOf(e);
          return field(typeOf(e), [saidBy(e).slice(0, 60), src && lineOf(src)].filter(Boolean).join(" · "));
        }),
      });
    }
    sections.push({
      title: t("App"),
      items: [
        field(t("State"), state.app.ready ? t("Running") : state.app.running ? t("Starting…") : t("Not running")),
        field(t("File"), base(state.app.file), true),
        ...(state.app.streamlit ? [field(t("Version"), `Streamlit ${state.app.streamlit}`)] : []),
        ...(ONE_BOX() ? [RELOAD] : []),
      ],
    });
    return { name: a ? placeName(a) : "", sections };
  }

  let shellDue = 0;
  function tellShell() {
    if (!shell.on || shellDue) return;
    shellDue = setTimeout(() => {
      shellDue = 0;
      const changed = [...code.values()].filter((c) => c.text !== c.seen);
      shell.tell("work", { kind: "streamlit", title: state.app.title, path: state.app.file });
      shell.tell("tools", {
        items: [
          // On a phone the app is as wide as the screen anyway, and Reload is with the app's details.
          ...(ONE_BOX() && state.width === "full" ? [] : [{ type: "choice", id: "width", options: WIDTHS.map((w) => ({ id: w.key, label: t(w.label) })), now: state.width }]),
          ...(ONE_BOX() ? [] : [RELOAD]),
        ],
      });
      shell.tell("mode", { now: state.picking ? "point" : "use" });
      shell.tell("selected", shellSelected());
      shell.tell("threads", shell.threads(state.threads, { active: state.active, listening: state.listening, nameOf: (a) => ({ board: "", where: a ? placeName(a) : t("Whole app") }) }));
      shell.tell("changes", { items: changed.sort((x, y) => cmp(y.at, x.at)).map(changeOf), clear: { type: "button", id: "seen", label: t("Mark all as seen") } });
    }, 30);
  }

  const shellAsks = {
    setMode: (mode) => {
      setPicking(mode === "point");
      if (mode === "use") frame.focus();
    },
    act: (name, value) => {
      if (name === "reload") load();
      else if (name === "width" && WIDTHS.some((w) => w.key === value)) {
        state.width = value;
        layout();
        renderBar();
      } else if (name === "seen") {
        for (const c of code.values()) c.seen = c.text;
        tellShell();
      }
    },
    say: async (text, { send = true } = {}) => {
      const anchor = state.draft;
      try {
        await act({ op: "new", anchor, text, send });
      } catch (e) {
        console.error(e);
        return false;
      }
      if (EMBED && send) tellSent([{ anchor, text }]);
      // The place is done with, unless words of its own are still in its box.
      if (state.draft === anchor && !(state.texts.new ?? "").trim()) state.draft = null;
      sendMarks();
      renderPanel();
      return true;
    },
    thread: async (threadId, op, text) => {
      if (op === "show") return void show(threadId);
      const x = state.threads.find((y) => y.id === threadId);
      if (!x || !["reply", "edit", "resolve", "send", "unsend", "drop"].includes(op)) return false;
      const added = stateOf(x) === "taken";
      try {
        await act(op === "reply" ? { op: "say", id: threadId, text, send: true } : op === "edit" ? { op, id: threadId, text } : { op, id: threadId });
      } catch (e) {
        console.error(e);
        return false;
      }
      if (EMBED && (op === "send" || (op === "reply" && !added))) tellSent([{ anchor: x.anchor, text: op === "send" ? lastOf(x).text : text }]);
      sendMarks();
      return true;
    },
    unpoint: async () => {
      await closeBubble();
      state.active = null;
      sendMarks();
      renderPanel();
    },
  };

  // -- the bar's buttons and the keys --

  toggle.addEventListener("click", () => page.classList.toggle("panel-open"));
  pickButton.addEventListener("click", () => setPicking(!state.picking));
  // Embedded: the one control kept over the app, taking a comment or using the app.
  if (EMBED) page.querySelector(".embed-pick").addEventListener("click", () => setPicking(!state.picking));
  page.querySelector(".reload").addEventListener("click", load);
  page.querySelector(".widths").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-w]");
    if (!b) return;
    state.width = b.dataset.w;
    layout();
    renderBar();
  });
  page.querySelector(".path").addEventListener("click", async (e) => {
    const b = e.currentTarget;
    try {
      await navigator.clipboard.writeText(state.app.file);
      b.dataset.copied = "1";
      b.textContent = t("Copied");
      setTimeout(() => {
        delete b.dataset.copied;
        b.textContent = state.app.file;
      }, 1200);
    } catch {
      // No clipboard: the path is on the page to read.
    }
  });

  function key(e) {
    // Send all, from anywhere on the page but a box (a box sends its own words first).
    if (keyAction(e) === "all" && !e.target.closest?.(".composer")) {
      e.preventDefault();
      return void sendAll();
    }
    if (typing(e)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (EMBED) {
      if (shell.on && ["c", "C"].includes(e.key)) return void setPicking(!state.picking);
      // Always taking a comment: Esc closes the bubble (or puts the place in hand down), else the host's.
      if (e.key === "Escape") {
        if (bubbleSubject() || (shell.on && (state.draft || state.active))) closeBubble();
        else if (state.draft) void keepDraft().then(() => (sendMarks(), renderPanel()));
        else tell("escapeUnhandled");
        e.preventDefault();
      }
      return;
    }
    if (e.key === "Escape") {
      if (bubbleSubject()) closeBubble();
      else if (state.picking) setPicking(false);
      else if (state.draft) {
        state.draft = null;
        sendMarks();
        renderPanel();
      }
      return;
    }
    if (e.key === "c" || e.key === "C") {
      e.preventDefault();
      setPicking(!state.picking);
    }
  }
  document.addEventListener("keydown", key);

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
      sendMarks();
      renderPanel();
      renderBar();
    } catch {
      // The server is away for a moment: what was last read stays.
    }
  }

  async function loadApp() {
    try {
      const was = state.app;
      state.app = await api.app(id);
      // Started again after it was down: the page shows it again.
      if (!was.ready && state.app.ready && !down.hidden) load();
      renderBar();
      renderDown();
      loadCode();
    } catch {
      // The server is away for a moment.
    }
  }

  layout();
  renderBar();
  renderDown();
  renderPanel();
  if (innerWidth >= 1100 && !EMBED) page.classList.add("panel-open");
  load();
  if (EMBED) {
    setPicking(true);
    window.tomeEmbed = {
      closeBubble: () => void closeBubble(),
      setTheme: (theme) => {
        applyTheme(theme);
        setPicking(state.picking);
      },
      showPanel: (on) => void page.classList.toggle("panel-open", on ?? !page.classList.contains("panel-open")),
      sendAll: () => void sendAll(),
      ...(shell.on ? shellAsks : {}),
    };
    loadCode();
    // Streamlit may take long to start: the host stops waiting after a few seconds anyway.
    setTimeout(() => maybeReady(true), 4000);
    // Out of sight and back (the host showed something else): read again at once.
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) return;
      loadComments();
      loadApp();
    });
  }
  await loadComments();
  setInterval(() => document.visibilityState === "visible" && loadComments(), 1500);
  setInterval(() => document.visibilityState === "visible" && loadApp(), 3000);
  addEventListener("resize", placeBubble);
  // In a shell a window as narrow as a phone's has one box, and no widths to choose.
  if (shell.on) matchMedia("(max-width: 699px)").addEventListener("change", () => renderPanel());
  stage.addEventListener("scroll", placeBubble, { passive: true });
  // An agent that stops speaking of a comment for a while no longer shows as working on it.
  setInterval(() => {
    if (!state.threads.some((x) => stateOf(x) === "taken")) return;
    sendMarks();
    renderBar();
  }, 60000);
}

const m = location.pathname.match(/^\/d\/([0-9a-f]{16})\/?$/);
if (m) showApp(m[1]);
else showList();
