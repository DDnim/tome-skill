// The page: `/` lists the opened designs, `/d/<id>` shows one: its boards
// side by side on a canvas (drag to move, pinch or ⌘ + scroll to zoom), or
// one board alone (`?b=<file>`). It follows the design's files (a board an
// agent rewrote shows at once, marked), and takes comments: on an element
// of a board, on an area of it, or on the whole design. An agent that waits
// for them answers in the thread.

// ---- words ----

const zh = {
  "Canvas": "画布",
  "One board": "单张",
  "Boards": "画板",
  "Board": "画板",
  "File": "文件",
  "Size": "大小",
  "Place": "位置",
  "Label": "标签",
  "See it alone": "单独看",
  "Present from here": "从这张演示",
  "Look at it": "看这张",
  "Mark all as seen": "都看过了",
  "Designs": "设计稿",
  "No design is open. An agent opens one with the tome-design skill.": "还没有打开的设计稿。让 agent 用 tome-design skill 打开一个。",
  "{n} boards": "{n} 张画板",
  "{n} open comments": "{n} 条未解决的评论",
  "All designs": "全部设计稿",
  "This design was removed.": "这个设计稿被删掉了。",
  "The design could not be opened.": "设计稿打不开。",
  "{n} changed": "改了 {n} 张",
  "Interact": "交互",
  "Comments": "评论",
  "Fit": "适应",
  "Zoom out": "缩小",
  "Zoom in": "放大",
  "{n} problems in the files": "文件里有 {n} 个问题",
  "No boards yet.": "还没有画板。",
  "This board's file is missing.": "这张画板的文件不在了。",
  "Back to the canvas": "回到画布",
  "Previous board": "上一张",
  "Next board": "下一张",
  "Double-click a board to see it alone.": "双击画板单独看。",
  "Ask about this design, or say what to change.": "对这个设计稿提问，或者说要怎么改。",
  "What about this part? Ask, or say what to change.": "这里怎么了？提问，或者说要怎么改。",
  "Reply": "回复",
  "Resolve": "解决",
  "An agent is listening. What you send goes to it now.": "Agent 在等。发出的评论马上交给它。",
  "No agent is listening. What you send waits in line, and it takes them in order next time.": "Agent 没在等。发出的评论先排队，它下次来取时按顺序一起拿走。",
  "Agent Online": "Agent 在线",
  "Agent Offline": "Agent 离线",
  "{n} queued": "排队 {n}",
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
  "Click an element or drag over an area, then the next one. Esc to stop.": "点一个元素或拖出一块区域，接着点下一处。Esc 退出。",
  "Click the next place to go on: this one is kept pending.": "接着点下一处：这一条会先攒着。",
  "Writing next to it on the board.": "在画板上它旁边写。",
  "Close": "关闭",
  "New": "新的",
  "Agent replied": "Agent 已回",
  "Editing": "编辑中",
  "Sent": "已发",
  "Sent together: {n} · {time}": "一起发的 {n} 条 · {time}",
  "only you can see these; {key} sends them together": "只有你看得到，{key} 一起发",
  "the agent takes them in order next time it checks": "Agent 下次来取时按顺序一起拿走",
  "Agent": "Agent",
  "You": "你",
  "Whole design": "整个设计稿",
  "Area": "区域",
  "{n} elements": "{n} 个元素",
  "Drop this place": "不针对这里",
  "No comments yet. Press Comment, then click a board.": "还没有评论。按「评论」，再点画板。",
  "No comments yet. Click an element or drag over an area of a board.": "还没有批注。点选画板上的元素或拖出区域，直接提修改。",
  "Present": "演示",
  "Exit": "退出",
  "Restart": "重新开始",
  "Click anywhere to see what leads to another board. ← → for the others, C to comment.": "点空白处会闪出能跳到别的画板的地方。← → 换一张，C 评论。",
  "Copy path": "复制路径",
  "Copied": "已复制",
  "Say how to change it…": "说说怎么改…",
  "Close comment": "关闭批注",
  "Send comment": "发送批注",
  "Write how to change it first.": "先写上要怎么改。",
  "Screen": "画面",
  "Button": "按钮",
  "Link": "链接",
  "Input": "输入框",
  "Image": "图片",
  "Heading": "标题",
  "Text": "文字",
  "Element": "元素",
  "List": "列表",
  "Comment on the screen": "批注画面",
};
const ja = {
  "Canvas": "キャンバス",
  "One board": "1 枚",
  "Boards": "ボード",
  "Board": "ボード",
  "File": "ファイル",
  "Size": "サイズ",
  "Place": "位置",
  "Label": "ラベル",
  "See it alone": "単独で見る",
  "Present from here": "ここから表示",
  "Look at it": "これを見る",
  "Mark all as seen": "すべて確認済みにする",
  "Designs": "デザイン",
  "No design is open. An agent opens one with the tome-design skill.": "開いているデザインはありません。agent が tome-design skill で開きます。",
  "{n} boards": "ボード {n} 枚",
  "{n} open comments": "未解決のコメント {n} 件",
  "All designs": "すべてのデザイン",
  "This design was removed.": "このデザインは削除されました。",
  "The design could not be opened.": "デザインを開けません。",
  "{n} changed": "{n} 枚変更",
  "Interact": "インタラクション",
  "Comments": "コメント",
  "Fit": "全体",
  "Zoom out": "縮小",
  "Zoom in": "拡大",
  "{n} problems in the files": "ファイルに問題が {n} 件",
  "No boards yet.": "ボードはまだありません。",
  "This board's file is missing.": "このボードのファイルがありません。",
  "Back to the canvas": "キャンバスに戻る",
  "Previous board": "前のボード",
  "Next board": "次のボード",
  "Double-click a board to see it alone.": "ボードをダブルクリックすると単独で表示。",
  "Ask about this design, or say what to change.": "このデザインについて質問するか、どう変えるかを書く。",
  "What about this part? Ask, or say what to change.": "この部分について質問するか、どう変えるかを書く。",
  "Reply": "返信",
  "Resolve": "解決",
  "An agent is listening. What you send goes to it now.": "Agent が待っています。送ったコメントはすぐに届きます。",
  "No agent is listening. What you send waits in line, and it takes them in order next time.": "待っている Agent はいません。送ったコメントは送信待ちになり、次に来たとき順番にまとめて届きます。",
  "Agent Online": "Agent オンライン",
  "Agent Offline": "Agent オフライン",
  "{n} queued": "送信待ち {n}",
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
  "Click an element or drag over an area, then the next one. Esc to stop.": "要素をクリックするか範囲をドラッグ、続けて次の場所へ。Esc でやめる。",
  "Click the next place to go on: this one is kept pending.": "次の場所をクリックして続ける：これは保留にしておきます。",
  "Writing next to it on the board.": "ボードの上、その横で書いています。",
  "Close": "閉じる",
  "New": "新規",
  "Agent replied": "Agent 返信済み",
  "Editing": "編集中",
  "Sent": "送信済み",
  "Sent together: {n} · {time}": "まとめて送信 {n} 件 · {time}",
  "only you can see these; {key} sends them together": "あなたにだけ見えます。{key} でまとめて送信",
  "the agent takes them in order next time it checks": "次に Agent が見に来たとき、順番にまとめて受け取ります",
  "Agent": "Agent",
  "You": "あなた",
  "Whole design": "デザイン全体",
  "Area": "範囲",
  "{n} elements": "要素 {n} 個",
  "Drop this place": "この場所を外す",
  "No comments yet. Press Comment, then click a board.": "コメントはまだありません。「コメント」を押してボードをクリック。",
  "No comments yet. Click an element or drag over an area of a board.": "コメントはまだありません。ボードの要素をクリックするか範囲をドラッグして、直してほしいことを書きます。",
  "Present": "プレゼン",
  "Exit": "終了",
  "Restart": "最初から",
  "Click anywhere to see what leads to another board. ← → for the others, C to comment.": "空いている所をクリックすると、別のボードへ進める場所が光ります。← → で前後、C でコメント。",
  "Copy path": "パスをコピー",
  "Copied": "コピーしました",
  "Say how to change it…": "どう直すか書く…",
  "Close comment": "コメントを閉じる",
  "Send comment": "コメントを送信",
  "Write how to change it first.": "先にどう直すかを書いてください。",
  "Screen": "画面",
  "Button": "ボタン",
  "Link": "リンク",
  "Input": "入力欄",
  "Image": "画像",
  "Heading": "見出し",
  "Text": "テキスト",
  "Element": "要素",
  "List": "リスト",
  "Comment on the screen": "画面にコメント",
};
export const tables = { zh, ja };
// ---- embedded in an app ----
// `?embed=team`, or a host object an app put in before the page's scripts
// (`window.tomeHost`: `{embed, lang, theme, post(message)}`). Then the page is
// only the canvas: no bar, no panel unless the host asks, always taking a
// comment, the host's colours and language; it tells the host what happens
// (`post`) and the host drives it (`window.tomeEmbed`). Without either,
// nothing below changes the page.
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
/** The app draws the bar, the comments and the details itself (docs/EMBED.md, sections 9–12): it is told them. */
const shell = EMBED && host?.shell ? (await import("/__tome/embed.js")).shellOf(host, tell) : { on: false, tell() {} };
const language = (EMBED && host?.lang) || navigator.language || "en";
const lang = language.startsWith("zh") ? "zh" : language.startsWith("ja") ? "ja" : "en";
function t(text, values = {}) {
  let out = tables[lang]?.[text] ?? text;
  for (const [k, v] of Object.entries(values)) out = out.replace(`{${k}}`, String(v));
  return out;
}

// ---- the server ----

const WRITE = { "content-type": "application/json", "x-tome-design": "1" };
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
  designs: () => call("/api/designs"),
  design: (id) => call("/api/design?" + q({ id })),
  wait: (id, rev, signal) => call("/api/wait?" + q({ id, rev }), signal ? { signal } : undefined),
  comments: (id) => call("/api/comments?" + q({ id })),
  comment: (id, body) => call("/api/comments?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
};
const fileUrl = (id, file) => `/f/${id}/${file.split("/").map(encodeURIComponent).join("/")}`;

// ---- small things ----

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const root = document.getElementById("root");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const el = (html) => {
  const d = document.createElement("template");
  d.innerHTML = html.trim();
  return d.content.firstElementChild;
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const typing = (e) => e.target.closest?.("input, textarea, select, [contenteditable]");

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
/** A window too narrow for the panel beside the boards (it covers them then). */
const NARROW = () => matchMedia("(max-width: 899px)").matches;
/** An agent took it and spoke of it lately (comment-status), or took it lately: it works on it now. */
const working = (x) => !x.resolved && stateOf(x) === "taken" && Date.now() - Date.parse(x.steps?.length ? x.steps[x.steps.length - 1].at : x.taken) < WORKING_MS;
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
const X_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const UP_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M3.8 7.6L8 3.4l4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** A box as tall as what it holds (up to its limit). */
function growBox(box) {
  if (!box) return;
  box.style.height = "auto";
  box.style.height = Math.min(box.scrollHeight, 120) + "px";
}
const CHECK_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.4 6.3l2.3 2.3 4.9-5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---- the list ----

async function showList() {
  document.title = t("Designs");
  const load = async () => {
    let designs = [];
    try {
      designs = (await api.designs()).designs;
    } catch (e) {
      root.innerHTML = `<div class="center">${esc(e.message)}</div>`;
      return;
    }
    root.innerHTML =
      `<div class="list"><h1>${esc(t("Designs"))}</h1>` +
      (designs.length === 0 ? `<p class="dim">${esc(t("No design is open. An agent opens one with the tome-design skill."))}</p>` : "") +
      designs
        .map(
          (d) =>
            `<a class="list-row" href="/d/${esc(d.id)}"><b>${esc(d.title)}</b><span class="dim">${esc(t("{n} boards", { n: d.boards }))}</span><span class="dim mono">${esc(d.root)}</span>` +
            (d.open ? `<span class="count">${esc(t("{n} open comments", { n: d.open }))}</span>` : "") +
            `</a>`,
        )
        .join("") +
      `</div>`;
  };
  await load();
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && load());
}

// ---- one design ----

async function showDesign(id) {
  let design;
  try {
    design = await api.design(id);
  } catch (e) {
    root.innerHTML = `<div class="center"><div>${esc(t("The design could not be opened."))} ${esc(e.message)}</div><a href="/" target="_top">${esc(t("All designs"))}</a></div>`;
    if (shell.on) tell("ready", { boards: 0 });
    return;
  }
  root.innerHTML = `
    <div class="design-page">
      <header class="bar">
        <a href="/" title="${esc(t("All designs"))}">←</a>
        <b class="title"></b>
        <button class="path mono" title="${esc(t("Copy path"))}"></button>
        <span class="problems"></span>
        <span class="grow"></span>
        <button class="changed" hidden></button>
        <button class="out" title="${esc(t("Zoom out"))}">−</button>
        <button class="zoom" title="${esc(t("Fit"))}"></button>
        <button class="in" title="${esc(t("Zoom in"))}">+</button>
        <button class="present-button">${esc(t("Present"))}<kbd>P</kbd></button>
        <button class="pick">${esc(t("Interact"))}<kbd>C</kbd></button>
        <span class="agent-pill"></span>
        <button class="primary sendall" disabled></button>
        <button class="toggle"></button>
      </header>
      <div class="body">
        <div class="stage"><div class="world"></div><div class="empty-canvas" hidden>${esc(t("No boards yet."))}</div><div class="hint" hidden></div></div>
        <aside class="panel"></aside>
      </div>
    </div>`;
  const page = root.firstElementChild;
  const stage = page.querySelector(".stage");
  const world = page.querySelector(".world");
  const panel = page.querySelector(".panel");
  const hint = page.querySelector(".hint");
  const changedButton = page.querySelector(".changed");
  const toggle = page.querySelector(".toggle");
  const pill = page.querySelector(".agent-pill");
  const sendAllButton = page.querySelector(".sendall");
  const pickButton = page.querySelector(".pick");
  const zoomButton = page.querySelector(".zoom");
  // The thread in hand (being written, or opened from its pin), next to its place on the board.
  const bubble = el(`<div class="bubble" hidden></div>`);
  page.append(bubble);

  /**
   * What the page holds. `view`: the canvas's offset and scale. `focus`: the
   * board shown alone (its file), or null. `draft`: the place of the comment
   * being written (null: the whole design). `sizes`: each board's content
   * size, as its probe tells.
   */
  const state = {
    design,
    view: { x: 0, y: 0, s: 1 },
    focus: null,
    selected: null,
    picking: false,
    changed: new Set(),
    // When each changed board did, by file.
    changedAt: {},
    threads: [],
    listening: false,
    active: null,
    draft: null,
    editing: null,
    texts: {},
    seen: "",
    sizes: {},
    present: null,
    // Embedded: the person moved or zoomed the canvas (a new size then keeps their view, not a fit).
    moved: false,
    // Embedded: the words being written and the place they are for ("": none); another place starts empty.
    draftKey: "",
    draftText: "",
    // Embedded: the empty box was sent (it says what it needs).
    draftEmpty: false,
  };
  const boardOf = (file) => state.design.boards.find((b) => b.file === file) ?? null;
  const boardName = (b) => b?.title || b?.file || "";
  const openThreads = () => state.threads.filter((x) => !x.resolved);
  const inState = (st) => openThreads().filter((x) => stateOf(x) === st);

  // -- the bar --

  function renderBar() {
    const d = state.design;
    document.title = d.title;
    page.querySelector(".title").textContent = d.title;
    const pathButton = page.querySelector(".path");
    if (!pathButton.dataset.copied) pathButton.textContent = d.root;
    page.querySelector(".problems").textContent = d.problems ? "⚠ " + t("{n} problems in the files", { n: d.problems }) : "";
    changedButton.hidden = state.changed.size === 0;
    changedButton.textContent = t("{n} changed", { n: state.changed.size }) + " ×";
    zoomButton.textContent = Math.round(state.view.s * 100) + "%";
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
    tell("counts", { pending, open: n });
    const pres = page.querySelector(".present");
    for (const b of [sendAllButton, pres?.querySelector(".p-sendall")]) {
      if (!b) continue;
      b.disabled = pending === 0;
      b.innerHTML = `${esc(t("Send all"))} <span class="n">${pending}</span>` + (pending ? `<kbd>${esc(KEY.all)}</kbd>` : "");
    }
    if (pres) {
      pres.querySelector(".p-pick").classList.toggle("on", state.picking);
      pres.querySelector(".p-toggle").textContent = toggle.textContent;
    }
    tellShell();
  }

  // -- the canvas --

  function applyView() {
    const { x, y, s } = state.view;
    world.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    world.style.setProperty("--inv", String(1 / s));
    world.style.setProperty("--zoom", String(s));
    // Embedded, the strips over the boards keep to the room above them (a group's title is
    // there): smaller when the canvas is small, gone when even that does not fit.
    if (EMBED) {
      stage.classList.toggle("strip-small", s < 0.22);
      stage.classList.toggle("strip-none", s < 0.1);
    }
    const g = (EMBED ? 16 : 24) * s;
    // Dots this close together are only a darker ground.
    if (shell.on) stage.classList.toggle("no-dots", g < 7);
    stage.style.backgroundSize = `${g}px ${g}px`;
    stage.style.backgroundPosition = `${x}px ${y}px`;
    zoomButton.textContent = Math.round(s * 100) + "%";
    tellShell();
    placeBubble();
  }

  /** What is drawn on the canvas, in its px: {x, y, w, h}. */
  function bounds() {
    const items = [...state.design.boards.map((b) => [b.x, b.y - 30, b.w, b.h + 30]), ...state.design.notes.map((n) => [n.x, n.y, n.w ?? 400, 80])];
    if (items.length === 0) return null;
    const x = Math.min(...items.map((i) => i[0]));
    const y = Math.min(...items.map((i) => i[1]));
    return { x, y, w: Math.max(...items.map((i) => i[0] + i[2])) - x, h: Math.max(...items.map((i) => i[1] + i[3])) - y };
  }

  function fit() {
    const b = bounds();
    const r = stage.getBoundingClientRect();
    if (!b || r.width === 0) return;
    const pad = EMBED ? 32 : 48;
    const s = clamp(Math.min((r.width - pad * 2) / b.w, (r.height - pad * 2) / b.h), 0.05, 1);
    state.view = { s, x: (r.width - b.w * s) / 2 - b.x * s, y: (r.height - b.h * s) / 2 - b.y * s };
    state.moved = false;
    applyView();
  }

  /** Zooms by `k` around a point of the stage (its own px). */
  function zoomAt(k, px, py) {
    const { x, y, s } = state.view;
    const ns = clamp(s * k, 0.05, 4);
    state.view = { s: ns, x: px - ((px - x) * ns) / s, y: py - ((py - y) * ns) / s };
    state.moved = true;
    applyView();
  }
  const zoomMid = (k) => {
    const r = stage.getBoundingClientRect();
    zoomAt(k, r.width / 2, r.height / 2);
  };

  /** Brings a place of a board into view on the canvas (zooming in when it is too small to see). */
  function reveal(board, rect) {
    const r = stage.getBoundingClientRect();
    const [rx, ry, rw, rh] = rect ?? [0, 0, board.w, board.h];
    let s = state.view.s;
    if (Math.max(rw, rh) * s < 60 || board.w * s > r.width * 1.5) s = clamp(Math.min((r.width * 0.6) / Math.max(rw, 1), (r.height * 0.6) / Math.max(rh, 1), 1), 0.1, 1);
    const cx = board.x + rx + rw / 2;
    const cy = board.y + ry + rh / 2;
    state.view = { s, x: r.width / 2 - cx * s, y: r.height / 2 - cy * s };
    applyView();
  }

  /** The canvas's frames, kept by file: a frame is drawn again only when its board changed. */
  const frames = new Map();

  function frameSrc(b) {
    return `${fileUrl(id, b.file)}?clip=1&r=${b.rev}-${state.design.assets}`;
  }

  function renderWorld() {
    const d = state.design;
    page.querySelector(".empty-canvas").hidden = d.boards.length > 0;
    for (const [file, f] of frames) {
      if (!boardOf(file)) {
        f.node.remove();
        frames.delete(file);
      }
    }
    for (const b of d.boards) {
      let f = frames.get(b.file);
      if (!f) {
        const node = el(`<div class="frame" data-file="${esc(b.file)}"><div class="strip" title="${esc(t("Double-click a board to see it alone."))}"></div><div class="screen"${EMBED ? ` role="img" aria-label="${esc(t("Comment on the screen"))}"` : ""}></div><div class="marks"></div></div>`);
        world.append(node);
        f = { node, src: null, exists: null };
        frames.set(b.file, f);
      }
      const { node } = f;
      node.style.left = b.x + "px";
      node.style.top = b.y + "px";
      node.style.width = b.w + "px";
      const screen = node.querySelector(".screen");
      screen.style.width = b.w + "px";
      screen.style.height = b.h + "px";
      node.querySelector(".strip").innerHTML = EMBED
        ? `<b>${esc(boardName(b))}</b><span class="size">${Math.round(b.w)} × ${Math.round(b.h)}</span>`
        : b.title ? `<b>${esc(b.title)}</b> <span>${esc(b.file)}</span>` : `<b>${esc(b.file)}</b>`;
      if (!b.exists) {
        if (f.exists !== false) screen.innerHTML = `<div class="missing">${esc(t("This board's file is missing."))}</div>`;
        f.exists = false;
        f.src = null;
      } else {
        const src = frameSrc(b);
        if (f.src !== src) {
          // A new iframe each time: the board starts afresh, as a reload would.
          screen.innerHTML = `<iframe sandbox="allow-scripts" title="${esc(boardName(b))}"></iframe>`;
          screen.firstElementChild.src = src;
          f.src = src;
        }
        f.exists = true;
      }
      node.classList.toggle("selected", state.selected === b.file);
      node.classList.toggle("changed", state.changed.has(b.file));
    }
    // Back to front as the index lists them.
    for (const b of d.boards) world.append(frames.get(b.file).node);
    for (const n of world.querySelectorAll(".cnote")) n.remove();
    for (const n of d.notes) {
      const node = el(`<div class="cnote ${n.kind}"></div>`);
      node.textContent = n.text;
      node.style.left = n.x + "px";
      node.style.top = n.y + "px";
      if (n.w) node.style[n.kind === "title" ? "maxWidth" : "width"] = n.w + "px";
      world.prepend(node);
    }
    tellShell();
    renderMarks();
  }

  /** A comment's place, in the board's px: [x, y, w, h]. */
  const placeOf = (anchor) => anchor.rect;

  /** The pins of the open threads and the place in hand, on a board's marks layer. */
  function marksFor(file, layer) {
    layer.innerHTML = "";
    const spot = (r, look = "") => {
      const s = el(`<div class="spot${look}">${EMBED && look === " draft" ? "<i></i><i></i><i></i><i></i>" : ""}</div>`);
      Object.assign(s.style, { left: r[0] + "px", top: r[1] + "px", width: Math.max(r[2], 4) + "px", height: Math.max(r[3], 4) + "px" });
      layer.append(s);
    };
    if (state.draft && state.draft.board === file) spot(placeOf(state.draft), " draft");
    for (const x of openThreads()) {
      if (!x.anchor || x.anchor.board !== file) continue;
      const r = placeOf(x.anchor);
      const st = stateOf(x);
      const busy = working(x);
      // Where the agent works now, and what it answered on a board that changed since.
      if (busy) spot(r, " working");
      else if (x.id === state.active) spot(r);
      else if (st === "answered" && state.changed.has(file)) spot(r, " changed");
      const look = busy ? " working" : ({ pending: " pending", answered: " replied", ...(shell.on ? { taken: " taken" } : {}) }[st] ?? "");
      const step = busy && x.steps?.length && !bubbleOn(x.id) ? `<span class="pin-step">${esc(x.steps[x.steps.length - 1].text)}</span>` : "";
      const pin = el(`<button class="pin${look}${x.id === state.active ? " on" : ""}" data-thread="${esc(x.id)}">${x.n}${step}</button>`);
      const b = boardOf(file);
      pin.style.left = clamp(r[0] + r[2], 0, (b?.w ?? 1e9) - 4) + "px";
      pin.style.top = clamp(r[1], 4, 1e9) + "px";
      layer.append(pin);
    }
  }

  function renderMarks() {
    for (const [file, f] of frames) marksFor(file, f.node.querySelector(".marks"));
    if (state.focus) {
      const layer = page.querySelector(".focus .marks");
      if (layer) marksFor(state.focus, layer);
    }
    placeBubble();
  }

  // Moving and zooming the canvas.
  stage.addEventListener(
    "wheel",
    (e) => {
      if (state.focus) return;
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
      else {
        state.view.x -= e.deltaX;
        state.view.y -= e.deltaY;
        state.moved = true;
        applyView();
      }
    },
    { passive: false },
  );
  let drag = null;
  stage.addEventListener("pointerdown", (e) => {
    if (state.focus || e.button !== 0 || e.target.closest(".pin")) return;
    drag = { x: e.clientX, y: e.clientY, vx: state.view.x, vy: state.view.y, moved: false };
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    stage.classList.add("panning");
    state.view.x = drag.vx + dx;
    state.view.y = drag.vy + dy;
    state.moved = true;
    applyView();
  });
  const endDrag = (e) => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    stage.classList.remove("panning");
    if (moved) return;
    // A click: selects the board under it (none: nothing selected).
    const frame = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.classList?.contains("frame") || n.closest?.(".frame"));
    const file = (frame?.classList.contains("frame") ? frame : frame?.closest(".frame"))?.dataset.file ?? null;
    // A second click on the same board soon after: that board alone.
    const twice = file && lastClick.file === file && e.timeStamp - lastClick.at < 450;
    lastClick = twice ? { file: null, at: 0 } : { file, at: e.timeStamp };
    state.selected = file;
    if (twice && boardOf(file)?.exists) return openFocus(file);
    renderWorld();
  };
  let lastClick = { file: null, at: 0 };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", () => {
    drag = null;
    stage.classList.remove("panning");
  });
  world.addEventListener("click", (e) => {
    const pin = e.target.closest(".pin");
    if (pin) show(pin.dataset.thread);
  });

  // -- one board alone --

  function openFocus(file) {
    const b = boardOf(file);
    if (!b) return;
    state.focus = file;
    state.selected = file;
    page.classList.add("focused");
    const url = new URL(location.href);
    url.searchParams.set("b", file);
    history.replaceState(null, "", url);
    renderFocus(true);
    tellShell();
    tell("board", { open: true });
  }

  function closeFocus() {
    if (!state.focus) return;
    state.focus = null;
    page.querySelector(".focus")?.remove();
    page.classList.remove("focused");
    const url = new URL(location.href);
    url.searchParams.delete("b");
    history.replaceState(null, "", url);
    renderWorld();
    setPicking(state.picking);
    tell("board", { open: false });
  }

  function step(by) {
    const files = state.design.boards.filter((b) => b.exists).map((b) => b.file);
    const at = files.indexOf(state.focus);
    if (at === -1 || files.length < 2) return;
    openFocus(files[(at + by + files.length) % files.length]);
  }

  /** Draws the board shown alone. `again`: its file or its place changed (a new iframe). */
  function renderFocus(again) {
    const b = boardOf(state.focus);
    if (!b || !b.exists) return closeFocus();
    let node = page.querySelector(".focus");
    if (!node) {
      node = el(`
        <div class="focus">
          <div class="focus-head">
            <button class="back" title="${esc(t("Back to the canvas"))}">←</button>
            <button class="prev" title="${esc(t("Previous board"))}">‹</button>
            <button class="next" title="${esc(t("Next board"))}">›</button>
            <b class="name"></b><span class="dim mono file"></span>
          </div>
          <div class="focus-scroll"><div class="focus-room"><div class="sizer"><div class="screen"></div><div class="marks"></div></div></div></div>
        </div>`);
      stage.parentElement.insertBefore(node, panel);
      node.querySelector(".back").addEventListener("click", closeFocus);
      node.querySelector(".prev").addEventListener("click", () => step(-1));
      node.querySelector(".next").addEventListener("click", () => step(1));
      node.querySelector(".marks").addEventListener("click", (e) => {
        const pin = e.target.closest(".pin");
        if (pin) show(pin.dataset.thread);
      });
      new ResizeObserver(() => layoutFocus()).observe(node.querySelector(".focus-scroll"));
      node.querySelector(".focus-scroll").addEventListener("scroll", placeBubble, { passive: true });
    }
    node.querySelector(".name").textContent = b.title || b.file;
    node.querySelector(".file").textContent = b.title ? b.file : "";
    const many = state.design.boards.filter((x) => x.exists).length > 1;
    node.querySelector(".prev").disabled = !many;
    node.querySelector(".next").disabled = !many;
    const screen = node.querySelector(".screen");
    const src = `${fileUrl(id, b.file)}?r=${b.rev}-${state.design.assets}`;
    if (again || screen.dataset.src !== src) {
      screen.innerHTML = `<iframe sandbox="allow-scripts" title="${esc(boardName(b))}"></iframe>`;
      screen.firstElementChild.src = src;
      screen.dataset.src = src;
    }
    layoutFocus();
    renderMarks();
    setPicking(state.picking);
  }

  /** The board alone at its own width (smaller when the window is narrower), as tall as what it holds. */
  function layoutFocus() {
    const node = page.querySelector(".focus");
    const b = boardOf(state.focus);
    if (!node || !b) return;
    const room = node.querySelector(".focus-room");
    const sizer = node.querySelector(".sizer");
    const screen = node.querySelector(".screen");
    const avail = node.querySelector(".focus-scroll").clientWidth - 48;
    const s = clamp(avail / b.w, 0.1, 1);
    const h = Math.max(b.h, state.sizes[b.file]?.h ?? 0);
    screen.style.width = b.w + "px";
    screen.style.height = h + "px";
    sizer.style.width = b.w + "px";
    sizer.style.transform = `scale(${s})`;
    sizer.style.setProperty("--inv", String(1 / s));
    room.style.width = b.w * s + "px";
    room.style.height = h * s + "px";
    placeBubble();
  }

  // -- presenting: one board at a time, full window, its links lead on --

  const existing = () => state.design.boards.filter((b) => b.exists).map((b) => b.file);

  function openPresent(file) {
    const start = boardOf(file)?.exists ? file : existing()[0];
    if (!start) return;
    const pointed = state.picking;
    if (state.picking) setPicking(false);
    state.present = { file: null, trail: [], start, pointed };
    const node = el(`
      <div class="present">
        <div class="present-bar">
          <button class="exit">${esc(t("Exit"))}<kbd>Esc</kbd></button>
          <span class="grow"></span>
          <b class="name"></b><span class="count"></span>
          <span class="grow"></span>
          <button class="restart">${esc(t("Restart"))}<kbd>R</kbd></button>
          <button class="p-pick">${esc(t("Interact"))}<kbd>C</kbd></button>
          <button class="primary sendall p-sendall" disabled></button>
          <button class="p-toggle"></button>
        </div>
        <div class="present-body">
          <div class="present-stage"><div class="device"></div><div class="present-tip">${esc(t("Click anywhere to see what leads to another board. ← → for the others, C to comment."))}</div></div>
        </div>
      </div>`);
    page.append(node);
    if (shell.on) state.selected = start;
    // The comments go along: the same panel, beside the board.
    node.querySelector(".present-body").append(panel);
    node.querySelector(".exit").addEventListener("click", closePresent);
    node.querySelector(".restart").addEventListener("click", () => presentGo(state.present.start, "fresh", "fade"));
    node.querySelector(".p-pick").addEventListener("click", () => setPicking(!state.picking));
    node.querySelector(".p-toggle").addEventListener("click", () => page.classList.toggle("panel-open"));
    new ResizeObserver(layoutPresent).observe(node.querySelector(".present-stage"));
    setTimeout(() => node.querySelector(".present-tip")?.classList.add("gone"), 5000);
    presentGo(start, "fresh");
    renderBar();
  }

  function closePresent() {
    if (!state.present) return;
    const { pointed } = state.present;
    if (state.picking) setPicking(false);
    state.present = null;
    page.querySelector(".body").append(panel);
    page.querySelector(".present")?.remove();
    const url = new URL(location.href);
    url.searchParams.delete("present");
    history.replaceState(null, "", url);
    // In a shell, pointing is on as it was before.
    if (shell.on) setPicking(pointed);
    renderBar();
  }

  /**
   * Shows a board. `how`: "forward" (on the way: Backspace comes back here), "back", "fresh" (the way starts
   * again) or "same" (the board shown, drawn again). `kind`: how it comes in, "slide" (from the side, the old
   * one pushed away; back: the other way), "up" (from below, over the old one; back: the old one goes down),
   * "fade" or "none".
   */
  function presentGo(file, how, kind = "slide") {
    const p = state.present;
    const b = boardOf(file);
    if (!p || !b?.exists) return;
    const move = ["slide", "up", "fade", "none"].includes(kind) ? kind : "slide";
    if (how === "fresh") p.trail = [];
    else if (how === "forward" && p.file && p.file !== file) p.trail.push({ file: p.file, kind: move });
    p.file = file;
    if (shell.on && how !== "same") {
      state.selected = file;
      tellShell();
    }
    const node = page.querySelector(".present");
    const files = existing();
    node.querySelector(".name").textContent = boardName(b);
    node.querySelector(".count").textContent = `${files.indexOf(file) + 1} / ${files.length}`;
    const url = new URL(location.href);
    url.searchParams.set("present", file);
    history.replaceState(null, "", url);
    const device = node.querySelector(".device");
    const old = device.querySelector(`iframe[data-n="${device.dataset.current}"]`);
    const frame = el(`<iframe sandbox="allow-scripts" title="${esc(boardName(b))}"></iframe>`);
    frame.dataset.n = String(++presentCount);
    frame.dataset.file = file;
    frame.dataset.rev = `${b.rev}-${state.design.assets}`;
    frame.style.width = b.w + "px";
    frame.style.height = b.h + "px";
    device.dataset.current = frame.dataset.n;
    const W = device.clientWidth || b.w;
    const H = device.clientHeight || b.h;
    // Where the new board starts and where the old one goes: [x, y, opacity].
    const instant = !old || how === "same" || move === "none";
    let from = [0, 0, 0];
    let away = [0, 0, 1];
    let under = false;
    if (!instant) {
      if (how === "fresh" || move === "fade") from = [0, 0, 0];
      else if (how === "back") {
        under = true;
        from = move === "up" ? [0, 0, 1] : [-W * 0.3, 0, 1];
        away = move === "up" ? [0, H, 1] : [W, 0, 1];
      } else {
        from = move === "up" ? [0, H, 1] : [W, 0, 1];
        away = move === "up" ? [0, 0, 1] : [-W * 0.3, 0, 1];
      }
    }
    placeFrame(frame, from, false);
    if (under) device.insertBefore(frame, old);
    else device.append(frame);
    layoutPresent();
    frame.addEventListener(
      "load",
      () => {
        if (device.dataset.current !== frame.dataset.n) return;
        void frame.offsetWidth;
        placeFrame(frame, [0, 0, 1], !instant);
        if (old) placeFrame(old, away, !instant);
        setTimeout(() => {
          for (const f of device.querySelectorAll("iframe")) if (f.dataset.n !== device.dataset.current) f.remove();
        }, instant ? 0 : 360);
      },
      { once: true },
    );
    frame.src = `${fileUrl(id, file)}?r=${frame.dataset.rev}`;
  }
  let presentCount = 0;

  function placeFrame(f, [x, y, o], animate) {
    f.style.transition = animate ? "transform 0.34s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.22s ease-out" : "none";
    f.style.transform = `translate(${x}px, ${y}px) scale(${f.dataset.s ?? 1})`;
    f.style.opacity = String(o);
  }

  /** The board at its own size, smaller when the window is: it scrolls inside, as on the device. */
  function layoutPresent() {
    const node = page.querySelector(".present");
    const b = boardOf(state.present?.file);
    if (!node || !b) return;
    const room = node.querySelector(".present-stage");
    const s = clamp(Math.min((room.clientWidth - 48) / b.w, (room.clientHeight - 72) / b.h), 0.1, 1);
    const device = node.querySelector(".device");
    device.style.width = b.w * s + "px";
    device.style.height = b.h * s + "px";
    const current = device.querySelector(`iframe[data-n="${device.dataset.current}"]`);
    if (current) {
      current.dataset.s = String(s);
      current.style.transform = current.style.transform.replace(/scale\([^)]*\)/, `scale(${s})`);
    }
  }

  function presentKey(e) {
    const p = state.present;
    const files = existing();
    const at = files.indexOf(p.file);
    if (e.key === "Escape") {
      if (shell.on && (state.draft || state.active)) closeBubble();
      else if (state.picking) setPicking(false);
      else if (state.draft) {
        state.draft = null;
        renderPanel();
      } else closePresent();
    } else if (e.key === "c" || e.key === "C") setPicking(!state.picking);
    else if (e.key === "ArrowRight" && at < files.length - 1) presentGo(files[at + 1], "forward");
    else if (e.key === "ArrowLeft" && at > 0) presentGo(files[at - 1], "back");
    else if (e.key === "Backspace" && p.trail.length) {
      const last = p.trail.pop();
      presentGo(last.file, "back", last.kind);
    } else if (e.key === "r" || e.key === "R") presentGo(p.start, "fresh", "fade");
    else return;
    e.preventDefault();
  }

  // -- taking a comment on a board --

  function iframes() {
    return [...page.querySelectorAll(".screen iframe, .device iframe")];
  }
  function setPicking(on) {
    state.picking = on;
    stage.classList.toggle("picking", on && !state.focus && !state.present);
    page.querySelector(".focus")?.classList.toggle("picking", on);
    for (const f of iframes()) f.contentWindow?.postMessage({ tome: 1, type: "pick", on, ...probeLook() }, "*");
    hint.hidden = !on || EMBED;
    hint.textContent = t("Click an element or drag over an area, then the next one. Esc to stop.");
    if (state.present) {
      if (on) page.querySelector(".present-stage").append(hint);
      else stage.append(hint);
    } else if (state.focus) {
      // The hint shows over the board alone too.
      const focus = page.querySelector(".focus");
      if (on) focus.append(hint);
      else stage.append(hint);
    } else stage.append(hint);
    renderBar();
  }

  /** Embedded: how the probe marks what is under the pointer (the host's colours). */
  function probeLook() {
    if (!EMBED) return {};
    const css = getComputedStyle(document.documentElement);
    return { embed: true, look: { line: css.getPropertyValue("--hover-line").trim(), wash: css.getPropertyValue("--sel-wash").trim() } };
  }

  // Embedded: the host hears `ready` once every board drew (or after a few seconds).
  const readyBoards = new Set();
  let toldReady = false;
  function maybeReady(late = false) {
    if (!EMBED || toldReady) return;
    const want = state.design.boards.filter((b) => b.exists).map((b) => b.file);
    if (!late && !want.every((f) => readyBoards.has(f))) return;
    toldReady = true;
    // After the next paint; a page drawn off screen paints no frame, so a timer too.
    let said = false;
    const go = () => {
      if (said) return;
      said = true;
      tell("ready", { boards: want.length });
    };
    requestAnimationFrame(() => requestAnimationFrame(go));
    setTimeout(go, 120);
  }

  /** Embedded: a place's key (another place starts with an empty box). */
  const placeKey = (a) => `${a.board}|${a.element?.path ?? a.rect.map((v) => Math.round(v)).join(",")}`;
  /** Embedded: what a place is, in a person's words (`Button “Sign in”`, `Screen`, `Area`). */
  function placeName(a) {
    const b = boardOf(a.board);
    if (!a.element && b && !a.elements?.length && a.rect[2] >= b.w && a.rect[3] >= b.h) return t("Screen");
    if (!a.element) return t("Area") + (a.elements?.length ? " · " + t("{n} elements", { n: a.elements.length }) : "");
    const tag = a.element.tag ?? "";
    if (["body", "html", "main"].includes(tag) || (b && a.rect[2] * a.rect[3] >= 0.8 * b.w * b.h)) return t("Screen");
    const kinds = [
      [["button"], t("Button")],
      [["a"], t("Link")],
      [["input", "textarea", "select"], t("Input")],
      [["img", "svg", "picture", "video", "canvas"], t("Image")],
      [["ul", "ol"], t("List")],
      [["p", "span", "label", "small", "strong", "em"], t("Text")],
      [["h1", "h2", "h3", "h4", "h5", "h6"], t("Heading")],
    ];
    const kind = kinds.find(([tags]) => tags.includes(tag))?.[1] ?? t("Element");
    const words = String(a.element.text || a.element.label || "").replace(/\s+/g, " ").trim();
    if (!words) return kind;
    const short = words.length > 18 ? words.slice(0, 18) + "…" : words;
    return lang === "en" ? `${kind} “${short}”` : `${kind}「${short}」`;
  }

  /** Embedded: the place clicked takes the box; another place than before starts empty, the same one keeps its words. */
  async function takePlace(next) {
    const key = placeKey(next);
    // In a shell, what was written for the place before is kept, not dropped.
    if (shell.on && key !== state.draftKey) await keepDraft();
    if (key !== state.draftKey) {
      state.draftKey = key;
      state.draftText = "";
    }
    state.draft = next;
    state.draftEmpty = false;
    state.active = null;
    if (shell.on) state.selected = next.board;
    renderMarks();
    renderPanel();
    const box = bubble.querySelector(".pin-form textarea");
    // Presenting, or on a phone, there is no box beside the place: the shell's is the one.
    if (shell.on && !box) tell("compose");
    if (box) {
      box.focus();
      box.select();
    }
  }

  /** Embedded: the box's words go to the agent's queue as a comment of their own; the host hears what was sent. */
  async function sendDraft(send = true) {
    const anchor = state.draft;
    if (!anchor) return;
    const text = state.draftText.trim();
    if (!text) {
      state.draftEmpty = true;
      renderBubble();
      return void bubble.querySelector(".pin-form textarea")?.focus();
    }
    const item = { board: boardName(boardOf(anchor.board)), where: placeName(anchor), text };
    // At once: the box goes; taken back if the server says no.
    state.draft = null;
    state.draftKey = "";
    state.draftText = "";
    renderMarks();
    renderPanel();
    try {
      await act({ op: "new", anchor, text, send });
      if (send) tell("commentsSent", { items: [item] });
    } catch (e) {
      state.draft = anchor;
      state.draftKey = placeKey(anchor);
      state.draftText = text;
      renderMarks();
      renderPanel();
      console.error(e);
    }
  }

  /** The board an iframe shows, from the message's source. */
  function fileOfSource(source) {
    const frame = iframes().find((f) => f.contentWindow === source);
    if (!frame) return null;
    if (frame.closest(".present")) return frame.dataset.file ?? null;
    if (frame.closest(".focus")) return state.focus;
    return frame.closest(".frame")?.dataset.file ?? null;
  }

  addEventListener("message", (e) => {
    const m = e.data;
    if (!m || m.tome !== 1) return;
    const file = fileOfSource(e.source);
    if (!file) return;
    if (m.type === "ready") {
      if (state.present) e.source.postMessage({ tome: 1, type: "hints", on: true }, "*");
      if (state.picking) e.source.postMessage({ tome: 1, type: "pick", on: true, ...probeLook() }, "*");
      readyBoards.add(file);
      maybeReady();
    } else if (m.type === "go" && typeof m.file === "string") {
      // A link to another board: that board, where the link was clicked.
      if (!boardOf(m.file)?.exists) return;
      if (state.present) presentGo(m.file, "forward", m.transition);
      else if (state.focus === file) openFocus(m.file);
    } else if (m.type === "size" && Number.isFinite(m.h)) {
      state.sizes[file] = { w: m.w, h: m.h };
      if (state.focus === file) layoutFocus();
    } else if ((m.type === "pick" || m.type === "area") && state.picking && Array.isArray(m.rect)) {
      // Interacting stays on: the next place takes the one in hand, whose words are kept pending (none: it goes).
      const next = { board: file, rect: m.rect, element: m.type === "pick" ? m.element : null, elements: m.type === "area" ? (m.elements ?? []) : [] };
      if (EMBED) return void takePlace(next);
      void (async () => {
        await keepDraft();
        state.draft = next;
        state.active = null;
        // Narrow: the panel would cover the board; the bubble is a sheet below it.
        page.classList.toggle("panel-open", !NARROW());
        renderMarks();
        renderPanel();
        page.querySelector('.composer[data-key="new"] textarea')?.focus();
      })();
    } else if (m.type === "key") key({ key: m.key, preventDefault() {}, target: document.body });
  });

  // -- the panel --

  /** What a place is, in words: the board, then the element or the area. */
  function aboutHtml(a) {
    const b = boardOf(a.board);
    const name = `<b>${esc(boardName(b) || a.board)}</b>`;
    if (a.element) {
      const what = a.element.text ? `“${a.element.text.slice(0, 120)}”` : "";
      return `${name} · <span class="mono">${esc(a.element.tag ?? "")}</span> ${esc(what)}`;
    }
    return `${name} · ${esc(t("Area"))}${a.elements?.length ? " · " + esc(t("{n} elements", { n: a.elements.length })) : ""}`;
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
      (x.anchor ? "" : `<span class="dim">${esc(t("Whole design"))}</span>`) +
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

  /** What the bubble shows: the place in hand ({draft}), or the opened thread ({thread}); null: no bubble (presenting, or another board shown alone). */
  function bubbleSubject() {
    if (state.present) return null;
    // In a shell on a phone there is one box, the shell's.
    if (shell.on && matchMedia("(max-width: 699px)").matches) return null;
    const x = state.draft || shell.on ? null : state.threads.find((th) => th.id === state.active && !th.resolved);
    const a = state.draft ?? x?.anchor;
    if (!a?.board || (state.focus && state.focus !== a.board)) return null;
    return state.draft ? { draft: true, a } : { thread: x, a };
  }
  /** Whether the bubble holds that thread (null: the place in hand). */
  const bubbleOn = (threadId) => {
    const s = bubbleSubject();
    return threadId === null ? Boolean(s?.draft) : s?.thread?.id === threadId;
  };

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
      bubble.classList.remove("pin-bubble");
      return;
    }
    if (EMBED && s.draft) {
      // The same place's box stays (what is typed, the caret); only what it says changes.
      const form = bubble.querySelector(".pin-form");
      if (!form || form.dataset.key !== state.draftKey) {
        const name = placeName(s.a);
        bubble.innerHTML =
          `<form class="pin-form" data-key="${esc(state.draftKey)}"><label title="${esc(boardName(boardOf(s.a.board)))}">${esc(name)}</label>` +
          `<textarea rows="1" placeholder="${esc(t("Say how to change it…"))}" aria-label="${esc(name)}" required>${esc(state.draftText)}</textarea>` +
          `<button type="button" class="x" title="${esc(t("Close comment"))}" aria-label="${esc(t("Close comment"))}">${X_ICON}</button>` +
          (shell.on ? `<button type="button" class="keep">${esc(t("Add to pending"))} <kbd>${esc(KEY.pend)}</kbd></button>` : "") +
          `<button type="button" class="up" title="${esc(t("Send comment"))}" aria-label="${esc(t("Send comment"))}">${UP_ICON}</button></form>` +
          `<div class="need" role="alert" hidden>${esc(t("Write how to change it first."))}</div>`;
        bubble.classList.add("pin-bubble");
        growBox(bubble.querySelector("textarea"));
      }
      bubble.querySelector(".need").hidden = !state.draftEmpty;
      return void placeBubble();
    }
    bubble.classList.remove("pin-bubble");
    bubble.innerHTML = s.draft
      ? `<div class="thread on new-place"><div class="thread-head"><span class="chip pending">${esc(t("New"))}</span><span class="right"><button class="link close" title="${esc(t("Close"))} (esc)">×</button></span></div>` +
        `<div class="about">${aboutHtml(s.a)}</div>` +
        composer("new", t("What about this part? Ask, or say what to change.")) +
        (state.picking ? `<div class="bubble-foot">${esc(t("Click the next place to go on: this one is kept pending."))}</div>` : "") +
        `</div>`
      : card(s.thread, true);
    placeBubble();
  }

  /** Puts the bubble beside its place (its pin, or the place in hand), inside what shows the board; out of sight: hidden. */
  function placeBubble() {
    const s = bubbleSubject();
    const layer = !s ? null : state.focus ? page.querySelector(".focus .marks") : frames.get(s.a.board)?.node.querySelector(".marks");
    const target = !layer ? null : s.draft ? layer.querySelector(".spot.draft") : layer.querySelector(`.pin[data-thread="${CSS.escape(s.thread.id)}"]`);
    if (!target || !bubble.firstChild) return void (bubble.hidden = true);
    const r = target.getBoundingClientRect();
    const box = (state.focus ? page.querySelector(".focus-scroll") : stage).getBoundingClientRect();
    if (r.bottom < box.top || r.top > box.bottom || r.right < box.left || r.left > box.right) return void (bubble.hidden = true);
    bubble.hidden = false;
    if (matchMedia("(max-width: 699px)").matches) {
      // A phone: a sheet along the bottom.
      bubble.style.left = bubble.style.top = "";
      return;
    }
    const w = bubble.offsetWidth;
    const h = bubble.offsetHeight;
    if (shell.beside) {
      const at = shell.beside(r, box, w, h);
      bubble.style.left = at.left + "px";
      bubble.style.top = at.top + "px";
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
    if (EMBED && !shell.on) return void (state.draft = null);
    if (shell.on) {
      const words = state.draftText.trim();
      Object.assign(state, { draft: null, draftKey: "", draftText: "" });
      if (!words) return;
      try {
        await act({ op: "new", anchor: before, text: words, send: false });
      } catch (e) {
        Object.assign(state, { draft: before, draftKey: placeKey(before), draftText: words });
        console.error(e);
      }
      return;
    }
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
    renderMarks();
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
          (bubbleOn(null) ? `<p class="dim writing">${esc(t("Writing next to it on the board."))}</p>` : composer("new", t("What about this part? Ask, or say what to change.")))
        : composer("new", t("Ask about this design, or say what to change."))) +
      `</div>` +
      (openThreads().length === 0 ? `<p class="dim empty">${esc(EMBED ? t("No comments yet. Click an element or drag over an area of a board.") : t("No comments yet. Press Comment, then click a board."))}</p>` : "") +
      (pending.length ? `<div class="sec"><b>${esc(t("Pending"))}</b><span class="n">${pending.length}</span><span>· ${esc(t("only you can see these; {key} sends them together", { key: KEY.all }))}</span></div>` + pending.map((x) => card(x)).join("") : "") +
      (queued.length ? `<div class="sec"><b>${esc(t("Queued"))}</b><span class="n">${queued.length}</span><span>· ${esc(t("the agent takes them in order next time it checks"))}</span></div>` + queue : "") +
      (sent.length ? `<div class="sec"><b>${esc(t("Sent"))}</b><span class="n">${sent.length}</span></div>` + sent.map((x) => card(x)).join("") : "");
    renderBubble();
    tellShell();
    if (focused) {
      const again = page.querySelector(`.composer[data-key="${CSS.escape(focused)}"] textarea`);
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
    const onto = key.startsWith("reply:") ? state.threads.find((x) => x.id === key.slice("reply:".length)) : null;
    const send = how === "send" || (onto && stateOf(onto) === "taken");
    try {
      if (key === "new") {
        const anchor = state.draft;
        state.draft = null;
        await act({ op: "new", anchor, text, send });
        // Embedded: a new comment sent (not a reply, not one kept pending) is what the host hears.
        if (send) tell("commentsSent", { items: [{ board: anchor ? boardName(boardOf(anchor.board)) : "", where: anchor ? placeName(anchor) : t("Whole design"), text }] });
      } else await act({ op: "say", id: key.slice("reply:".length), text, send });
      if (how === "all") await sendAll();
    } catch (e) {
      state.texts[key] = text;
      console.error(e);
      renderPanel();
    }
    renderMarks();
  }

  async function sendAll() {
    const pending = inState("pending");
    if (!pending.length) return;
    // Embedded: what goes, as the host shows it.
    const items = EMBED ? pending.map((x) => ({ board: x.anchor ? boardName(boardOf(x.anchor.board)) : "", where: x.anchor ? placeName(x.anchor) : t("Whole design"), text: lastOf(x).text })) : null;
    await act({ op: "send-all" });
    if (items) tell("commentsSent", { items });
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

  /** Shows a thread, and brings its place into view. */
  function show(threadId) {
    // The place in hand gives way: its words kept pending.
    if (state.draft) void keepDraft().then(() => (renderMarks(), renderPanel()));
    state.active = threadId;
    page.classList.add("panel-open");
    if (NARROW() && bubbleSubject()) page.classList.remove("panel-open");
    const x = state.threads.find((th) => th.id === threadId);
    const a = x?.anchor;
    const b = a ? boardOf(a.board) : null;
    if (b && state.present) {
      if (state.present.file !== b.file) presentGo(b.file, "forward", "fade");
    } else if (b) {
      if (state.focus && state.focus !== b.file) openFocus(b.file);
      if (state.focus) {
        const scroller = page.querySelector(".focus-scroll");
        const s = clamp((scroller.clientWidth - 48) / b.w, 0.1, 1);
        scroller.scrollTo({ top: Math.max(0, a.rect[1] * s - scroller.clientHeight / 3), behavior: "smooth" });
      } else reveal(b, a.rect);
    }
    renderMarks();
    renderPanel();
    renderBar();
    panel.querySelector(".thread.on")?.scrollIntoView({ block: "nearest" });
  }

  const onInput = (e) => {
    if (EMBED && e.target.closest(".pin-form")) {
      state.draftText = e.target.value;
      if (state.draftEmpty && e.target.value.trim()) {
        state.draftEmpty = false;
        bubble.querySelector(".need").hidden = true;
      }
      return void growBox(e.target);
    }
    const k = e.target.closest(".composer")?.dataset.key;
    if (k) state.texts[k] = e.target.value;
  };
  const onKeydown = (e) => {
    if (EMBED && e.target.closest(".pin-form")) {
      // Enter sends, Shift+Enter is a new line; nothing while a word is being composed (an input method).
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        return void sendDraft(!(shell.on && e.altKey));
      }
      if (e.key === "Escape" && !e.isComposing) {
        e.preventDefault();
        e.stopPropagation();
        return void closeBubble();
      }
      return;
    }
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
        e.stopPropagation();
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
  };
  const onClick = (e) => {
    if (EMBED && e.target.closest(".pin-form .x")) return void closeBubble();
    if (EMBED && e.target.closest(".pin-form .up")) return void sendDraft();
    if (EMBED && e.target.closest(".pin-form .keep")) return void sendDraft(false);
    const thread = e.target.closest(".thread")?.dataset.thread;
    if (e.target.closest(".close")) return void closeBubble();
    if (e.target.closest(".submit")) return void submit(e.target.closest(".composer").dataset.key, "send");
    if (e.target.closest(".pend")) return void submit(e.target.closest(".composer").dataset.key, "pend");
    if (e.target.closest(".drop")) {
      state.draft = null;
      renderMarks();
      return void renderPanel();
    }
    if (e.target.closest(".resolve")) return void act({ op: "resolve", id: thread });
    if (e.target.closest(".send")) return void act({ op: "send", id: thread });
    if (e.target.closest(".unsend")) return void act({ op: "unsend", id: thread });
    if (e.target.closest(".unsend-all")) {
      const batch = e.target.closest(".batch").dataset.batch;
      return void (async () => {
        for (const x of inState("queued").filter((y) => y.batch === batch)) await api.comment(id, { op: "unsend", id: x.id }).catch(() => {});
        await loadComments();
      })();
    }
    if (e.target.closest(".drop-it")) return void act({ op: "drop", id: thread });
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
  // Send all: the button in the bar (and in the presenting bar), or the keys from anywhere on the page.
  page.addEventListener("click", (e) => e.target.closest(".sendall") && sendAll());
  document.addEventListener("keydown", (e) => {
    if (keyAction(e) !== "all" || e.target.closest?.(".composer")) return;
    e.preventDefault();
    sendAll();
  });

  // -- in a shell: what it is told, and what it asks for (docs/EMBED.md, sections 10 and 11) --

  function seen() {
    state.changed.clear();
    renderWorld();
    renderBar();
  }

  /** What `selected` says: the place in hand, else the board chosen, and always the boards to go to. */
  function shellSelected() {
    const file = state.draft?.board ?? state.selected;
    const b = file ? boardOf(file) : null;
    const field = (label, value, mono = false) => ({ type: "field", label, value: String(value), mono });
    const sections = [];
    if (b && state.draft) {
      const { element, rect } = state.draft;
      sections.push({
        title: placeName(state.draft),
        note: element?.tag ?? "",
        items: [
          ...(element?.text ? [field(t("Text"), element.text.slice(0, 300))] : []),
          ...(element?.label ? [field(t("Label"), element.label)] : []),
          field(t("Place"), rect.slice(0, 2).map(Math.round).join(", ")),
          field(t("Size"), rect.slice(2).map(Math.round).join(" × ")),
        ],
      });
    }
    if (b) {
      sections.push({
        title: state.draft ? t("Board") : boardName(b),
        items: [
          ...(state.draft ? [field(t("Board"), boardName(b))] : []),
          field(t("File"), b.file, true),
          field(t("Size"), `${Math.round(b.w)} × ${Math.round(b.h)}`),
          ...(state.focus || state.present ? [] : [{ type: "button", id: "alone", label: t("See it alone"), disabled: !b.exists }]),
          ...(state.present ? [] : [{ type: "button", id: "present", label: t("Present from here"), disabled: !b.exists }]),
        ],
      });
    }
    sections.push({
      title: t("Boards"),
      note: String(state.design.boards.length),
      items: [{ type: "list", id: "board", items: state.design.boards.map((x) => ({ id: x.file, label: boardName(x), now: x.file === file, mark: x.exists ? (state.changed.has(x.file) ? "wait" : "") : "bad" })) }],
    });
    return { name: b ? (state.draft ? placeName(state.draft) : boardName(b)) : "", board: b ? boardName(b) : "", sections };
  }

  let shellDue = 0;
  function tellShell() {
    if (!shell.on || shellDue) return;
    shellDue = setTimeout(() => {
      shellDue = 0;
      const d = state.design;
      shell.tell("work", { kind: "design", title: d.title, path: d.root, problems: d.problems ?? 0 });
      shell.tell("views", { items: [{ id: "canvas", label: t("Canvas") }, { id: "one", label: t("One board") }, { id: "present", label: t("Present") }], now: state.present ? "present" : state.focus ? "one" : "canvas" });
      shell.tell("mode", { now: state.picking ? "point" : "use" });
      shell.tell("zoom", { now: state.focus || state.present ? null : Math.round(state.view.s * 100) / 100 });
      shell.tell("selected", shellSelected());
      shell.tell("threads", shell.threads(state.threads, { active: state.active, listening: state.listening, nameOf: (a) => (a ? { board: boardName(boardOf(a.board)) || a.board, where: placeName(a) } : { board: "", where: "" }) }));
      shell.tell("changes", {
        items: [...state.changed].map((f) => ({ id: f, title: boardName(boardOf(f)) || f, where: f, at: state.changedAt[f] ?? null, actions: [{ type: "button", id: `see:${f}`, label: t("Look at it"), look: true }] })).reverse(),
        clear: { type: "button", id: "seen", label: t("Mark all as seen") },
      });
    }, 30);
  }

  /** A board, in the view the person is in. */
  function goBoard(file) {
    const b = boardOf(file);
    if (!b) return;
    if (state.present) return void presentGo(file, "fresh", "fade");
    if (state.focus) return void (b.exists && openFocus(file));
    state.selected = file;
    renderWorld();
    reveal(b);
    // From far away the board is a stamp: near enough to read it, then.
    const r = stage.getBoundingClientRect();
    if (b.w * state.view.s < r.width * 0.4) zoomAt(Math.min((r.width * 0.7) / b.w, (r.height * 0.8) / b.h, 1) / state.view.s, r.width / 2, r.height / 2);
  }
  const shellAsks = {
    setView: (view) => {
      const file = state.draft?.board ?? state.present?.file ?? state.focus ?? state.selected ?? existing()[0];
      if (view === "present") return void openPresent(file);
      closePresent();
      if (view === "one") openFocus(file);
      else closeFocus();
      renderBar();
    },
    setMode: (mode) => void setPicking(mode === "point"),
    zoomBy: (k) => void (!state.focus && !state.present && zoomMid(k)),
    act: (name, value) => {
      if (name === "board") goBoard(value);
      else if (name === "seen") seen();
      else if (name === "alone") openFocus(state.draft?.board ?? state.selected);
      else if (name === "present") openPresent(state.draft?.board ?? state.selected);
      else if (String(name).startsWith("see:")) goBoard(name.slice("see:".length));
    },
    say: async (text, { send = true } = {}) => {
      const b = boardOf(state.selected);
      const anchor = state.draft ?? (b ? { board: b.file, rect: [0, 0, Math.round(b.w), Math.round(b.h)], element: null, elements: [] } : null);
      try {
        await act({ op: "new", anchor, text, send });
      } catch (e) {
        console.error(e);
        return false;
      }
      if (send) tell("commentsSent", { items: [{ board: anchor ? boardName(boardOf(anchor.board)) : "", where: anchor ? placeName(anchor) : t("Whole design"), text }] });
      // The place is done with, unless words of its own are still in its box.
      if (state.draft === anchor && !state.draftText.trim()) Object.assign(state, { draft: null, draftKey: "" });
      renderMarks();
      renderPanel();
      return true;
    },
    thread: async (threadId, op, text) => {
      if (op === "show") return void show(threadId);
      if (!["reply", "edit", "resolve", "send", "unsend", "drop"].includes(op)) return false;
      try {
        await act(op === "reply" ? { op: "say", id: threadId, text, send: true } : op === "edit" ? { op, id: threadId, text } : { op, id: threadId });
        return true;
      } catch (e) {
        console.error(e);
        return false;
      }
    },
    unpoint: async () => {
      await closeBubble();
      state.active = null;
      state.selected = null;
      renderWorld();
      renderPanel();
    },
  };

  // -- the bar's buttons and the keys --

  changedButton.addEventListener("click", () => {
    seen();
  });
  toggle.addEventListener("click", () => page.classList.toggle("panel-open"));
  pickButton.addEventListener("click", () => setPicking(!state.picking));
  page.querySelector(".present-button").addEventListener("click", () => openPresent(state.focus ?? state.selected));
  zoomButton.addEventListener("click", fit);
  page.querySelector(".in").addEventListener("click", () => zoomMid(1.25));
  page.querySelector(".out").addEventListener("click", () => zoomMid(0.8));
  page.querySelector(".path").addEventListener("click", async (e) => {
    const b = e.currentTarget;
    try {
      await navigator.clipboard.writeText(state.design.root);
      b.dataset.copied = "1";
      b.textContent = t("Copied");
      setTimeout(() => {
        delete b.dataset.copied;
        b.textContent = state.design.root;
      }, 1200);
    } catch {
      // No clipboard: the path is on the page to read.
    }
  });

  function key(e) {
    if (typing(e)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (state.present) return presentKey(e);
    if (EMBED) {
      if (shell.on && ["c", "C"].includes(e.key)) return void setPicking(!state.picking);
      if (shell.on && ["p", "P"].includes(e.key)) return void openPresent(state.focus ?? state.selected);
      if (e.key === "Escape") {
        if (bubbleSubject() || (shell.on && state.active)) closeBubble();
        else if (state.focus) closeFocus();
        else tell("escapeUnhandled");
        return void e.preventDefault();
      }
      if (["c", "C", "p", "P"].includes(e.key)) return;
    }
    if (e.key === "p" || e.key === "P") {
      e.preventDefault();
      return openPresent(state.focus ?? state.selected);
    }
    if (e.key === "Escape") {
      if (bubbleSubject()) closeBubble();
      else if (state.picking) setPicking(false);
      else if (state.draft) {
        state.draft = null;
        renderMarks();
        renderPanel();
      } else if (state.focus) closeFocus();
      return;
    }
    if (e.key === "c" || e.key === "C") setPicking(!state.picking);
    else if (state.focus && e.key === "ArrowLeft") step(-1);
    else if (state.focus && e.key === "ArrowRight") step(1);
    else if (!state.focus && (e.key === "f" || e.key === "F")) fit();
    else if (!state.focus && e.key === "0") {
      const r = stage.getBoundingClientRect();
      zoomAt(1 / state.view.s, r.width / 2, r.height / 2);
    } else if (!state.focus && e.key === "Enter" && state.selected) openFocus(state.selected);
    else return;
    e.preventDefault();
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
      renderMarks();
      renderPanel();
      renderBar();
    } catch {
      // The server is away for a moment: what was last read stays.
    }
  }

  renderBar();
  renderWorld();
  renderPanel();
  // The panel first: the canvas fits into what is left beside it.
  if (innerWidth >= 1100 && !EMBED) page.classList.add("panel-open");
  fit();
  if (EMBED) {
    setPicking(true);
    window.tomeEmbed = {
      closeBubble: () => void closeBubble(),
      fit: () => void (!state.focus && fit()),
      setTheme: (theme) => {
        applyTheme(theme);
        setPicking(state.picking);
      },
      focusBoard: (file) => {
        const b = boardOf(file);
        if (!b) return;
        if (state.focus) closeFocus();
        state.selected = file;
        renderWorld();
        reveal(b);
      },
      showPanel: (on) => void page.classList.toggle("panel-open", on ?? !page.classList.contains("panel-open")),
      closeFocus: () => void closeFocus(),
      sendAll: () => void sendAll(),
      ...(shell.on ? shellAsks : {}),
    };
    if (!state.design.boards.some((b) => b.exists)) maybeReady(true);
    setTimeout(() => maybeReady(true), 4000);
  }
  const asked = new URL(location.href).searchParams.get("b");
  if (asked && boardOf(asked)?.exists) openFocus(asked);
  const presented = new URL(location.href).searchParams.get("present");
  if (presented !== null) openPresent(presented);
  await loadComments();
  setInterval(() => document.visibilityState === "visible" && loadComments(), 1500);
  addEventListener("resize", () => (!state.focus ? (EMBED && !state.moved ? fit() : applyView()) : placeBubble()));
  // An agent that stops speaking of a comment for a while no longer shows as working on it.
  setInterval(() => {
    if (!state.threads.some((x) => stateOf(x) === "taken")) return;
    renderMarks();
    renderBar();
  }, 60000);

  // Embedded and out of sight (the host shows something else): no request stays open.
  let waiting = null;
  if (EMBED) {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) waiting?.abort();
      else loadComments();
    });
  }
  const shown = () => new Promise((go) => {
    const on = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", on);
      go();
    };
    document.addEventListener("visibilitychange", on);
  });

  // Follows the design: boards something rewrote show at once, marked.
  for (;;) {
    if (EMBED && document.hidden) await shown();
    try {
      waiting = EMBED ? new AbortController() : null;
      const r = await api.wait(id, state.design.rev, waiting?.signal);
      if (r.rev === null) {
        root.innerHTML = `<div class="center"><div>${esc(t("This design was removed."))}</div><a href="/" target="_top">${esc(t("All designs"))}</a></div>`;
        return;
      }
      if (r.rev === state.design.rev) continue;
      const before = new Map(state.design.boards.map((b) => [b.file, b]));
      const hadBoards = state.design.boards.length > 0;
      state.design = r;
      for (const b of r.boards) {
        const old = before.get(b.file);
        if (!old || old.rev !== b.rev || old.x !== b.x || old.y !== b.y || old.w !== b.w || old.h !== b.h) {
          state.changed.add(b.file);
          state.changedAt[b.file] = new Date().toISOString();
        }
      }
      for (const f of [...state.changed]) if (!boardOf(f)) state.changed.delete(f);
      if (state.draft && !boardOf(state.draft.board)) state.draft = null;
      renderWorld();
      renderBar();
      renderPanel();
      if (!hadBoards && r.boards.length) fit();
      if (state.focus) renderFocus(false);
      if (state.present) {
        const device = page.querySelector(".present .device");
        const shown = device?.querySelector(`iframe[data-n="${device.dataset.current}"]`);
        const b = boardOf(state.present.file);
        if (!b?.exists) closePresent();
        else if (shown?.dataset.rev !== `${b.rev}-${r.assets}`) presentGo(b.file, "same");
      }
    } catch (e) {
      if (EMBED && e?.name === "AbortError") continue;
      await sleep(2000);
    }
  }
}

const m = location.pathname.match(/^\/d\/([0-9a-f]{16})\/?$/);
if (m) showDesign(m[1]);
else showList();
