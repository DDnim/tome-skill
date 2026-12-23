// The page: `/` lists the opened games, `/g/<id>` shows one: its boards side by side on a
// canvas (drag to move, pinch or ⌘ + scroll to zoom), or one board alone (`?b=<board>`),
// where a scene is played, stopped and taken back, and the numbers are moved. A board is a
// frame of the second port: the game's code runs there and can not reach this page or its
// calls; the two talk by messages. The page follows the game's files (a board whose files an
// agent rewrote is drawn again, marked, and a run goes on from the same keys), writes the
// tuning file when a slider moves and a sheet of art when the person paints on its board,
// and takes comments on what a board shows: a thing, a tile, some pixels, a number, a line.
// An agent that waits for them answers in the thread.

// ---- words ----

const zh = {
  "All": "全部",
  "Numbers": "数值",
  "File": "文件",
  "Place": "位置",
  "Moment": "时刻",
  "Boards": "画板",
  "Keys": "按键",
  "What the numbers mean": "换算",
  "Put it back": "改回去",
  "Look at it": "看这张",
  "Mark all as seen": "都看过了",
  "Games": "游戏",
  "No game is open. An agent opens one with the tome-game skill.": "还没有打开的游戏。让 agent 用 tome-game skill 打开一个。",
  "{n} scenes": "{n} 个场景",
  "{n} open comments": "{n} 条未解决的评论",
  "All games": "全部游戏",
  "This game was removed.": "这个游戏被删掉了。",
  "The game could not be opened.": "游戏打不开。",
  "{n} changed": "改了 {n} 块",
  "Interact": "交互",
  "Comments": "评论",
  "Fit": "适应",
  "Zoom out": "缩小",
  "Zoom in": "放大",
  "{n} problems in the files": "文件里有 {n} 个问题",
  "No boards yet.": "还没有板子。",
  "This board's file is missing.": "这块板的文件不在了。",
  "Click a thing, a tile, a pixel or a number, or drag over an area, then the next one. Esc to stop.": "点一个东西、一格、一个像素或一个数值，或者拖出一块区域，接着点下一处。Esc 退出。",
  "Back to the canvas": "回到画布",
  "Previous board": "上一块",
  "Next board": "下一块",
  "Double-click a board to work on it alone.": "双击板子进它的工作台。",
  "Ask about this game, or say what to change.": "对这个游戏提问，或者说要怎么改。",
  "What about this? Ask, or say what to change.": "这里怎么了？提问，或者说要怎么改。",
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
  "Whole game": "整个游戏",
  "Drop this place": "不针对这里",
  "No comments yet. Press Comment, then click on a board.": "还没有评论。按「评论」，再点板子上的东西。",
  "Copy path": "复制路径",
  "Copied": "已复制",
  "Play": "玩",
  "Levels": "关卡",
  "Art": "图像",
  "Numbers, tables and notes": "数值・表・说明",
  "Simulations": "模拟",
  "Palette": "调色板",
  "Tuning": "数值",
  "tick {n}": "第 {n} 帧",
  "{n} things": "{n} 个东西",
  "area": "区域",
  "you moved": "你动过",
  "Show that moment": "回到那一刻",
  "what you did and the picture go with it": "你的操作和这一刻的画面会一起带上",
  "The picture of that moment": "那一刻的画面",
  "Say how to change it…": "说说怎么改…",
  "Close comment": "关闭批注",
  "Send comment": "发送批注",
  "Write how to change it first.": "先写上要怎么改。",
  "No comments yet. Click a thing on a board, or drag over an area.": "还没有批注。点选板子上的东西或拖出区域，直接提修改。",
  "Play, switch boards, move the numbers; click a thing on a board to say what to change (stop a running scene first).": "试玩、切板、调参数；点选画面里的东西写修改意见（游戏运行时先暂停）。",
  "Thing": "物体",
  "Tile": "格子",
  "Area": "区域",
  "Spot": "位置",
  "Pixels": "像素",
  "Frame": "帧",
  "Animation": "动画",
  "Colour swap": "换色",
  "Colour": "颜色",
  "Picture": "图片",
  "Number": "数值",
  "Legend": "图例",
  "Line": "行",
  "Row": "行",
  "Cell": "单元格",
  "Result": "结果",
};
const ja = {
  "All": "すべて",
  "Numbers": "数値",
  "File": "ファイル",
  "Place": "位置",
  "Moment": "時点",
  "Boards": "ボード",
  "Keys": "キー",
  "What the numbers mean": "換算",
  "Put it back": "元に戻す",
  "Look at it": "これを見る",
  "Mark all as seen": "すべて確認済みにする",
  "Games": "ゲーム",
  "No game is open. An agent opens one with the tome-game skill.": "開いているゲームはありません。agent が tome-game skill で開きます。",
  "{n} scenes": "シーン {n} 個",
  "{n} open comments": "未解決のコメント {n} 件",
  "All games": "すべてのゲーム",
  "This game was removed.": "このゲームは削除されました。",
  "The game could not be opened.": "ゲームを開けません。",
  "{n} changed": "{n} 枚変更",
  "Interact": "インタラクション",
  "Comments": "コメント",
  "Fit": "全体",
  "Zoom out": "縮小",
  "Zoom in": "拡大",
  "{n} problems in the files": "ファイルに問題が {n} 件",
  "No boards yet.": "ボードはまだありません。",
  "This board's file is missing.": "このボードのファイルがありません。",
  "Click a thing, a tile, a pixel or a number, or drag over an area, then the next one. Esc to stop.": "物・タイル・ピクセル・数値をクリックするか範囲をドラッグ、続けて次の場所へ。Esc でやめる。",
  "Back to the canvas": "キャンバスに戻る",
  "Previous board": "前のボード",
  "Next board": "次のボード",
  "Double-click a board to work on it alone.": "ボードをダブルクリックすると、その作業台が開きます。",
  "Ask about this game, or say what to change.": "このゲームについて質問するか、どう変えるかを書く。",
  "What about this? Ask, or say what to change.": "ここについて質問するか、どう変えるかを書く。",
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
  "Whole game": "ゲーム全体",
  "Drop this place": "この場所を外す",
  "No comments yet. Press Comment, then click on a board.": "コメントはまだありません。「コメント」を押してボードの上をクリック。",
  "Copy path": "パスをコピー",
  "Copied": "コピーしました",
  "Play": "プレイ",
  "Levels": "ステージ",
  "Art": "アート",
  "Numbers, tables and notes": "数値・表・メモ",
  "Simulations": "シミュレーション",
  "Palette": "パレット",
  "Tuning": "数値",
  "tick {n}": "{n} フレーム目",
  "{n} things": "{n} 個の物",
  "area": "範囲",
  "you moved": "動かした数値",
  "Show that moment": "その瞬間に戻る",
  "what you did and the picture go with it": "操作とこの瞬間の画面も一緒に届きます",
  "The picture of that moment": "その瞬間の画面",
  "Say how to change it…": "どう直すか書く…",
  "Close comment": "コメントを閉じる",
  "Send comment": "コメントを送信",
  "Write how to change it first.": "先にどう直すかを書いてください。",
  "No comments yet. Click a thing on a board, or drag over an area.": "コメントはまだありません。ボードの物をクリックするか範囲をドラッグして、直してほしいことを書きます。",
  "Play, switch boards, move the numbers; click a thing on a board to say what to change (stop a running scene first).": "遊ぶ・ボードを切り替える・数値を動かす。画面の物をクリックして直してほしいことを書く（プレイ中は先に止める）。",
  "Thing": "物",
  "Tile": "タイル",
  "Area": "範囲",
  "Spot": "位置",
  "Pixels": "ピクセル",
  "Frame": "フレーム",
  "Animation": "アニメーション",
  "Colour swap": "色替え",
  "Colour": "色",
  "Picture": "画像",
  "Number": "数値",
  "Legend": "凡例",
  "Line": "行",
  "Row": "行",
  "Cell": "セル",
  "Result": "結果",
};
export const tables = { zh, ja };
// ---- embedded in an app ----
// `?embed=team`, or a host object an app put in before the page's scripts
// (`window.tomeHost`: `{embed, lang, theme, post(message)}`). Then the page is
// only the game: no bar, no panel unless the host asks, always taking a
// comment (a scene shown alone takes them while it is stopped: running, its keys
// and clicks are the game's), the host's colours and language; it tells the host
// what happens (`post`) and the host drives it (`window.tomeEmbed`). Without
// either, nothing below changes the page.
const host = window.tomeHost ?? null;
const EMBED = new URLSearchParams(location.search).get("embed") === "team" || Boolean(host?.embed);
/** Tells the host (embedded, through the `post` it put in): `ready`, `commentsSent`, `escapeUnhandled`, `bubble`, `board`, `counts`, `serverLost`, `serverBack`. */
function tellHost(type, more = {}) {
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
/** The app draws the bar, the comments, the numbers and the details itself (docs/EMBED.md, sections 9–12): it is told them. */
const shell = EMBED && host?.shell ? (await import("/__tome/embed.js")).shellOf(host, tellHost) : { on: false, tell() {} };
const language = (EMBED && host?.lang) || navigator.language || "en";
const lang = language.startsWith("zh") ? "zh" : language.startsWith("ja") ? "ja" : "en";
function t(text, values = {}) {
  let out = tables[lang]?.[text] ?? text;
  for (const [k, v] of Object.entries(values)) out = out.replace(`{${k}}`, String(v));
  return out;
}

// ---- the server ----

const WRITE = { "content-type": "application/json", "x-tome-game": "1" };
/** Embedded: the page's server stopped answering (told once), then answered again. */
let lost = false;
async function call(url, init) {
  let res;
  try {
    res = await fetch(url, init);
  } catch (e) {
    if (EMBED && e?.name !== "AbortError" && !lost) {
      lost = true;
      tellHost("serverLost");
    }
    throw e;
  }
  if (lost) {
    lost = false;
    tellHost("serverBack");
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
  games: () => call("/api/games"),
  game: (id) => call("/api/game?" + q({ id })),
  wait: (id, rev, signal) => call("/api/wait?" + q({ id, rev }), signal ? { signal } : undefined),
  comments: (id) => call("/api/comments?" + q({ id })),
  comment: (id, body) => call("/api/comments?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
  tuning: (id, values) => call("/api/tuning?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify({ values }) }),
  paint: (id, body) => call("/api/paint?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
  replay: (id, thread) => call("/api/replay?" + q({ id, thread })),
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
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const typing = (e) => e.target.closest?.("input, textarea, select, [contenteditable]");
const short = (v) => String(Math.round(v * 1000) / 1000);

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
/** A window too narrow for the panel beside the boards (it covers them then). */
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
const X_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const UP_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M3.8 7.6L8 3.4l4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** A box as tall as what it holds (up to its limit). */
function growBox(box) {
  if (!box) return;
  box.style.height = "auto";
  box.style.height = Math.min(box.scrollHeight, 120) + "px";
}
/** Embedded: what to do on the page, in the host's footer. */
const HINT = () => t("Play, switch boards, move the numbers; click a thing on a board to say what to change (stop a running scene first).");
const CHECK_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.4 6.3l2.3 2.3 4.9-5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---- the list ----

async function showList() {
  document.title = t("Games");
  const load = async () => {
    let games = [];
    try {
      games = (await api.games()).games;
    } catch (e) {
      root.innerHTML = `<div class="center">${esc(e.message)}</div>`;
      return;
    }
    root.innerHTML =
      `<div class="list"><h1>${esc(t("Games"))}</h1>` +
      (games.length === 0 ? `<p class="dim">${esc(t("No game is open. An agent opens one with the tome-game skill."))}</p>` : "") +
      games
        .map(
          (d) =>
            `<a class="list-row" href="/g/${esc(d.id)}"><b>${esc(d.title)}</b><span class="dim">${esc(t("{n} scenes", { n: d.scenes }))}</span><span class="dim mono">${esc(d.root)}</span>` +
            (d.open ? `<span class="count">${esc(t("{n} open comments", { n: d.open }))}</span>` : "") +
            `</a>`,
        )
        .join("") +
      `</div>`;
  };
  await load();
  tellHost("ready", { boards: 0, hint: HINT() });
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && load());
}

// ---- one game ----

async function showGame(id) {
  let game;
  try {
    game = await api.game(id);
  } catch (e) {
    root.innerHTML = `<div class="center"><div>${esc(t("The game could not be opened."))} ${esc(e.message)}</div><a href="/" target="_top">${esc(t("All games"))}</a></div>`;
    if (shell.on) tellHost("ready", { boards: 0 });
    return;
  }
  root.innerHTML = `
    <div class="game-page">
      <header class="bar">
        <a href="/" title="${esc(t("All games"))}">←</a>
        <b class="title"></b>
        <button class="path mono" title="${esc(t("Copy path"))}"></button>
        <span class="problems"></span>
        <span class="grow"></span>
        <button class="changed" hidden></button>
        <button class="out" title="${esc(t("Zoom out"))}">−</button>
        <button class="zoom" title="${esc(t("Fit"))}"></button>
        <button class="in" title="${esc(t("Zoom in"))}">+</button>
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
   * What the page holds. `view`: the canvas's offset and scale. `focus`: the board shown
   * alone (its id), or null. `draft`: what the comment being written is about ({anchor,
   * attach}; null: the whole game). `sessions`: what was played on a board, kept so that a
   * board drawn again goes on from it. `moved`: the numbers the person moved since the last
   * comment ({name: [before, now]}); a comment says them.
   */
  const state = {
    game,
    view: { x: 0, y: 0, s: 1 },
    focus: null,
    selected: null,
    picking: false,
    changed: new Set(),
    threads: [],
    listening: false,
    active: null,
    draft: null,
    editing: null,
    texts: {},
    seen: "",
    sessions: {},
    moved: {},
    // In a shell: the numbers' ranges, what they mean and the keys, as a board said them; what each
    // number was before it changed here or in the file ({name: {before, at}}); when each board changed.
    numbers: null,
    turned: {},
    changedAt: {},
    // Where the bubble's place is on its board, in the board's own px ({board, at: [x, y]}); null: beside the board.
    place: null,
    // Embedded: the person moved or zoomed the canvas (a new size then keeps their view, not a fit).
    viewMoved: false,
    // Embedded: the words being written and the place they are for ("": none); another place starts empty.
    draftKey: "",
    draftText: "",
    // Embedded: the empty box was sent (it says what it needs).
    draftEmpty: false,
  };
  const boardOf = (bid) => state.game.boards.find((b) => b.id === bid) ?? null;
  const boardName = (b) => (b ? t(b.title) : "");
  const openThreads = () => state.threads.filter((x) => !x.resolved);
  const inState = (st) => openThreads().filter((x) => stateOf(x) === st);

  // -- the boards' frames: another port, reached by messages only --

  const playOrigin = () => `${location.protocol}//${location.hostname}:${state.game.play}`;
  // A table is told the kept results of runs, to say beside a row what the runs said of it (! before one counted before the last change).
  const runsOf = () => state.game.boards.filter((x) => x.kind === "sim").map((x) => `${x.stale ? "!" : ""}${x.file}`).join(",");
  const frameSrc = (b, mode) => `${playOrigin()}/b/board.html?` + q({ id, board: b.id, mode, from: location.origin, lang, r: b.rev, ...(b.stale ? { stale: 1 } : {}), ...(b.kind === "table" && runsOf() ? { runs: runsOf() } : {}), ...(EMBED ? { embed: 1 } : {}), ...(shell.on ? { shell: 1 } : {}) });
  const iframes = () => [...page.querySelectorAll(".screen iframe, .focus-fill iframe")];
  /** Says something to a board that has said it is there (before that its frame is not the board's yet). */
  const tell = (frame, msg) => frame.dataset.ready && frame.contentWindow?.postMessage({ tome: 1, ...msg }, playOrigin());
  const tellAll = (msg, but = null) => {
    for (const f of iframes()) if (f.contentWindow !== but) tell(f, msg);
  };
  /** The open comments of a board, as its frame marks them. */
  const threadsOn = (bid) =>
    openThreads()
      .filter((x) => x.anchor?.board === bid)
      .map((x) => ({ id: x.id, n: x.n, state: stateOf(x), anchor: x.anchor, working: working(x), step: working(x) && x.steps?.length && !bubbleOn(x.id) ? x.steps[x.steps.length - 1].text : null }));
  // `place`: the board says where the opened comment's pin is, when the page does not know it.
  const tellThreads = (frame) => tell(frame, { type: "threads", threads: threadsOn(frame.dataset.board), active: state.active, place: Boolean(state.active && !state.place && frame === frameOf(frame.dataset.board)) });
  const newFrame = (b, mode) => {
    // Its own origin (the second port), and nothing that leaves the frame: no windows, no leading the page away.
    const frame = el(`<iframe sandbox="allow-scripts allow-same-origin" title="${esc(boardName(b))}"></iframe>`);
    frame.dataset.board = b.id;
    frame.dataset.mode = mode;
    frame.src = frameSrc(b, mode);
    return frame;
  };

  // -- the bar --

  let countsTold = "";
  function renderBar() {
    const d = state.game;
    document.title = d.title;
    page.querySelector(".title").textContent = d.title;
    const pathButton = page.querySelector(".path");
    if (!pathButton.dataset.copied) pathButton.textContent = d.root;
    page.querySelector(".problems").textContent = d.problems ? "⚠ " + t("{n} problems in the files", { n: d.problems }) : "";
    changedButton.hidden = state.changed.size === 0;
    changedButton.textContent = t("{n} changed", { n: state.changed.size }) + " ×";
    zoomButton.textContent = Math.round(state.view.s * 100) + "%";
    pickButton.classList.toggle("on", state.picking);
    toggle.textContent = `${t("Comments")} ${openThreads().length}`;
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
    // Embedded: the host hears the counts when they change.
    const counts = `${pending}/${openThreads().length}`;
    if (counts !== countsTold) {
      countsTold = counts;
      tellHost("counts", { pending, open: openThreads().length });
    }
    sendAllButton.disabled = pending === 0;
    tellShell();
    sendAllButton.innerHTML = `${esc(t("Send all"))} <span class="n">${pending}</span>` + (pending ? `<kbd>${esc(KEY.all)}</kbd>` : "");
  }

  // -- the canvas --

  function applyView() {
    const { x, y, s } = state.view;
    world.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    world.style.setProperty("--inv", String(1 / s));
    // The boards' names keep their size down to a quarter, then shrink with the canvas: rows of small boards stay apart.
    world.style.setProperty("--lab", String(Math.min(1 / s, 4)));
    const g = 24 * s;
    stage.style.backgroundSize = `${g}px ${g}px`;
    stage.style.backgroundPosition = `${x}px ${y}px`;
    zoomButton.textContent = Math.round(s * 100) + "%";
    // Dots this close together are only a darker ground.
    if (shell.on) stage.classList.toggle("no-dots", g < 7);
    tellShell();
    placeBubble();
  }

  /** What is drawn on the canvas, in its px: {x, y, w, h}. */
  function bounds() {
    const items = [...state.game.boards.map((b) => [b.x, b.y - 30, b.w, b.h + 30]), ...state.game.notes.map((n) => [n.x, n.y, 400, 80])];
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
    state.viewMoved = false;
    applyView();
  }

  /** Zooms by `k` around a point of the stage (its own px). */
  function zoomAt(k, px, py) {
    const { x, y, s } = state.view;
    const ns = clamp(s * k, 0.05, 4);
    state.view = { s: ns, x: px - ((px - x) * ns) / s, y: py - ((py - y) * ns) / s };
    state.viewMoved = true;
    applyView();
  }
  const zoomMid = (k) => {
    const r = stage.getBoundingClientRect();
    zoomAt(k, r.width / 2, r.height / 2);
  };

  /** Brings a board into view on the canvas (zooming when it is too small or too large to see). */
  function reveal(board) {
    const r = stage.getBoundingClientRect();
    let s = state.view.s;
    if (board.w * s < 240 || board.w * s > r.width * 1.2) s = clamp(Math.min((r.width * 0.7) / board.w, (r.height * 0.7) / board.h, 1), 0.1, 1);
    state.view = { s, x: r.width / 2 - (board.x + board.w / 2) * s, y: r.height / 2 - (board.y + board.h / 2) * s };
    applyView();
  }

  /** The canvas's frames, kept by board: a frame is made again only when what its board shows changed. */
  const frames = new Map();

  function renderWorld() {
    const d = state.game;
    page.querySelector(".empty-canvas").hidden = d.boards.length > 0;
    for (const [bid, f] of frames) {
      if (!boardOf(bid)) {
        f.node.remove();
        frames.delete(bid);
      }
    }
    for (const b of d.boards) {
      let f = frames.get(b.id);
      if (!f) {
        const node = el(`<div class="frame"><div class="strip" title="${esc(t("Double-click a board to work on it alone."))}"></div><div class="screen"></div></div>`);
        node.dataset.board = b.id;
        world.append(node);
        f = { node, src: null, exists: null };
        frames.set(b.id, f);
      }
      const { node } = f;
      node.style.left = b.x + "px";
      node.style.top = b.y + "px";
      node.style.width = b.w + "px";
      const screen = node.querySelector(".screen");
      screen.style.width = b.w + "px";
      screen.style.height = b.h + "px";
      const n = openThreads().filter((x) => x.anchor?.board === b.id).length;
      node.querySelector(".strip").innerHTML = `<b>${esc(boardName(b))}</b> <span>${esc(b.file ?? "")}</span>` + (n ? `<span class="pin-count">${n}</span>` : "");
      if (!b.exists) {
        if (f.exists !== false) screen.innerHTML = `<div class="missing">${esc(t("This board's file is missing."))}</div>`;
        f.exists = false;
        f.src = null;
      } else {
        const src = frameSrc(b, "canvas");
        if (f.src !== src) {
          // A new frame each time: the board starts afresh from the files as they are now.
          screen.replaceChildren(newFrame(b, "canvas"));
          f.src = src;
        }
        f.exists = true;
      }
      node.classList.toggle("selected", state.selected === b.id);
      node.classList.toggle("changed", state.changed.has(b.id));
    }
    for (const n of world.querySelectorAll(".cnote")) n.remove();
    for (const n of d.notes) {
      const node = el(`<div class="cnote ${n.kind}"></div>`);
      node.textContent = t(n.text);
      node.style.left = n.x + "px";
      node.style.top = n.y + "px";
      world.prepend(node);
    }
    tellShell();
  }

  /** The comments' marks: each frame draws its own, where the thing is now. */
  function renderMarks() {
    for (const f of iframes()) tellThreads(f);
    for (const [bid, f] of frames) {
      const b = boardOf(bid);
      if (!b) continue;
      const n = openThreads().filter((x) => x.anchor?.board === bid).length;
      f.node.querySelector(".strip").innerHTML = `<b>${esc(boardName(b))}</b> <span>${esc(b.file ?? "")}</span>` + (n ? `<span class="pin-count">${n}</span>` : "");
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
        state.viewMoved = true;
        applyView();
      }
    },
    { passive: false },
  );
  let drag = null;
  stage.addEventListener("pointerdown", (e) => {
    if (state.focus || e.button !== 0) return;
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
    state.viewMoved = true;
    applyView();
  });
  let lastClick = { board: null, at: 0 };
  const endDrag = (e) => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    stage.classList.remove("panning");
    if (moved) return;
    // A click: selects the board under it (none: nothing selected).
    const hit = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.closest?.(".frame"));
    const bid = hit?.closest(".frame")?.dataset.board ?? null;
    // The count of a board's comments: the first of them.
    if (hit?.closest(".pin-count")) {
      const first = openThreads().find((x) => x.anchor?.board === bid);
      if (first) return show(first.id);
    }
    // A second click on the same board soon after: that board alone.
    const twice = bid && lastClick.board === bid && e.timeStamp - lastClick.at < 450;
    lastClick = twice ? { board: null, at: 0 } : { board: bid, at: e.timeStamp };
    state.selected = bid;
    if (twice && boardOf(bid)?.exists) return openFocus(bid);
    renderWorld();
  };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", () => {
    drag = null;
    stage.classList.remove("panning");
  });

  // -- one board alone: where it is worked on --

  function openFocus(bid) {
    const b = boardOf(bid);
    if (!b) return;
    if (!state.focus) tellHost("board", { open: true });
    // In a shell a scene is there to be played, anything else to be pointed at; the shell's switch changes it.
    if (shell.on && state.focus !== bid) state.picking = b.kind !== "play";
    state.focus = bid;
    state.selected = bid;
    page.classList.add("focused");
    const url = new URL(location.href);
    url.searchParams.set("b", bid);
    history.replaceState(null, "", url);
    renderFocus();
  }

  function closeFocus() {
    if (!state.focus) return;
    state.focus = null;
    if (shell.on) state.picking = true;
    page.querySelector(".focus")?.remove();
    page.classList.remove("focused");
    const url = new URL(location.href);
    url.searchParams.delete("b");
    history.replaceState(null, "", url);
    renderWorld();
    setPicking(state.picking);
    tellHost("board", { open: false });
  }

  function step(by) {
    const ids = state.game.boards.filter((b) => b.exists).map((b) => b.id);
    const at = ids.indexOf(state.focus);
    if (at === -1 || ids.length < 2) return;
    openFocus(ids[(at + by + ids.length) % ids.length]);
  }

  /** Draws the board shown alone: a new frame when the board, or what it shows, is another. */
  function renderFocus() {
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
          <div class="focus-fill"></div>
        </div>`);
      stage.parentElement.insertBefore(node, panel);
      node.querySelector(".back").addEventListener("click", closeFocus);
      node.querySelector(".prev").addEventListener("click", () => step(-1));
      node.querySelector(".next").addEventListener("click", () => step(1));
    }
    node.querySelector(".name").textContent = boardName(b);
    node.querySelector(".file").textContent = b.file ?? "";
    const many = state.game.boards.filter((x) => x.exists).length > 1;
    node.querySelector(".prev").disabled = !many;
    node.querySelector(".next").disabled = !many;
    const fill = node.querySelector(".focus-fill");
    const src = frameSrc(b, "focus");
    if (fill.dataset.src !== src) {
      const frame = newFrame(b, "focus");
      // The keys go to the board at once: a scene is played without a click first.
      frame.addEventListener("load", () => !typing({ target: document.activeElement ?? document.body }) && frame.focus());
      fill.replaceChildren(frame);
      fill.dataset.src = src;
    }
    setPicking(state.picking);
  }

  // -- taking a comment on a board --

  function setPicking(on) {
    state.picking = on;
    stage.classList.toggle("picking", on && !state.focus);
    page.querySelector(".focus")?.classList.toggle("picking", on);
    tellAll({ type: "pick", on });
    hint.hidden = !on || EMBED;
    hint.textContent = t("Click a thing, a tile, a pixel or a number, or drag over an area, then the next one. Esc to stop.");
    const focus = page.querySelector(".focus");
    if (on && focus) focus.append(hint);
    else stage.append(hint);
    renderBar();
    // Here after a board is shown alone or the canvas comes back: the bubble follows its board.
    placeBubble();
  }

  /** The place in hand goes from the boards (`but`: a board that marked a new one itself). */
  function dropDraft(but = null) {
    if (!state.draft) return;
    state.draft = null;
    tellAll({ type: "draft", on: false }, but);
  }

  // -- embedded: the comment box by the place, and what the host hears --

  // The host hears `ready` once every board drew (or after a few seconds).
  const readyBoards = new Set();
  let toldReady = false;
  function maybeReady(late = false) {
    if (!EMBED || toldReady) return;
    const want = state.game.boards.filter((b) => b.exists).map((b) => b.id);
    if (!late && !want.every((bid) => readyBoards.has(bid))) return;
    toldReady = true;
    // After the next paint; a page drawn off screen paints no frame, so a timer too.
    let said = false;
    const go = () => {
      if (said) return;
      said = true;
      tellHost("ready", { boards: want.length, hint: HINT() });
    };
    requestAnimationFrame(() => requestAnimationFrame(go));
    setTimeout(go, 120);
  }

  /** A place's key (another place starts with an empty box). */
  const placeKey = (a) => `${a.board}|${a.key ?? JSON.stringify(a.rect ?? a.at ?? null)}`;
  /** What a place is, in a person's words (`Thing “hero”`, `Tile “#”`, `Number “gravity”`, `Area`). */
  function placeName(a) {
    const key = String(a.key ?? "");
    const kind = key.slice(0, key.indexOf(":") + 1 || key.length);
    const rest = key.slice(kind.length);
    const named = (word, name) => {
      const words = String(name ?? "").replace(/\s+/g, " ").trim();
      if (!words) return word;
      const shown = words.length > 24 ? words.slice(0, 24) + "…" : words;
      return lang === "en" ? `${word} “${shown}”` : `${word}「${shown}」`;
    };
    let out;
    if (a.thing) out = named(t("Thing"), a.thing.id);
    else if (kind === "tile:" || (a.place?.ch && !kind)) out = named(t("Tile"), a.place?.ch);
    else if (kind === "px:") out = named(t("Pixels"), rest.split(":")[0]);
    else if (kind === "frame:") out = named(t("Frame"), rest);
    else if (kind === "anim:") out = named(t("Animation"), rest);
    else if (kind === "swap:") out = named(t("Colour swap"), rest);
    else if (kind === "colour:") out = named(t("Colour"), rest);
    else if (kind === "tweak:") out = named(t("Number"), rest);
    else if (kind === "legend:") out = named(t("Legend"), rest);
    else if (kind === "line:") out = named(t("Line"), a.place?.text ?? rest);
    else if (kind === "row:" || kind === "key:") out = named(t("Row"), rest);
    else if (kind === "cell:") out = named(t("Cell"), rest.replace(":", "."));
    else if (key === "image") out = t("Picture");
    else if (["target:", "stage:", "end:", "with:", "score:"].includes(kind) || key === "won") out = named(t("Result"), rest || key);
    else if (a.area || a.rect) out = t("Area") + (a.things?.length ? " · " + t("{n} things", { n: a.things.length }) : "");
    else out = t("Spot");
    if (Number.isInteger(a.tick)) out += " · " + t("tick {n}", { n: a.tick });
    return out.slice(0, 120);
  }

  /** The keys go back to a scene shown alone, once the box is gone. */
  const backToBoard = () => state.focus && !bubbleSubject() && page.querySelector(".focus-fill iframe")?.focus();

  /** The place pointed at takes the box; another place than before starts empty, the same one keeps its words. */
  async function takePlace(anchor, attach, at, source) {
    const key = placeKey(anchor);
    // In a shell, what was written for the place before is kept, not dropped.
    if (shell.on && key !== state.draftKey) await keepDraft(source);
    if (state.draft) dropDraft(source);
    if (key !== state.draftKey) {
      state.draftKey = key;
      state.draftText = "";
    }
    if (Object.keys(state.moved).length) anchor.tweaks = { ...state.moved };
    else delete anchor.tweaks;
    state.draft = { anchor, attach };
    state.draftEmpty = false;
    state.active = null;
    state.place = at ? { board: anchor.board, at } : null;
    if (shell.on) state.selected = anchor.board;
    renderMarks();
    renderPanel();
    const box = bubble.querySelector(".pin-form textarea");
    if (shell.on && !box) tellHost("compose");
    if (box) {
      box.focus();
      box.select();
    }
  }

  /** The box's words go to the agent's queue as a comment of their own; the host hears what was sent. */
  async function sendDraft(send = true) {
    const draft = state.draft;
    if (!draft) return;
    const text = state.draftText.trim();
    if (!text) {
      state.draftEmpty = true;
      renderBubble();
      return void bubble.querySelector(".pin-form textarea")?.focus();
    }
    const item = { board: boardName(boardOf(draft.anchor.board)).slice(0, 120), where: placeName(draft.anchor), text: text.slice(0, 2000) };
    // At once: the box goes; taken back if the server says no.
    dropDraft();
    state.draftKey = "";
    state.draftText = "";
    renderMarks();
    renderPanel();
    backToBoard();
    try {
      await act({ op: "new", anchor: draft.anchor, attach: draft.attach ?? null, text, send });
      if (draft.anchor.tweaks) state.moved = {};
      if (send) tellHost("commentsSent", { items: [item] });
    } catch (e) {
      state.draft = draft;
      state.draftKey = placeKey(draft.anchor);
      state.draftText = text;
      renderMarks();
      renderPanel();
      console.error(e);
    }
  }

  // -- the numbers: a slider of a board writes the game's tuning file --

  /** What is waiting to be written, and the file's revisions this page made itself. */
  const tune = { waiting: null, busy: false, own: new Set() };
  async function writeTuning() {
    if (tune.busy) return;
    tune.busy = true;
    while (tune.waiting) {
      const values = tune.waiting;
      tune.waiting = null;
      try {
        const done = await api.tuning(id, values);
        tune.own.add(done.tune);
      } catch (e) {
        console.error(e);
      }
    }
    tune.busy = false;
  }

  // -- the art: a brush on a sheet's board writes that sheet's file --

  /** The strokes on their way to the file, one after another: how many, and whose board. */
  const brush = { chain: Promise.resolve(), busy: 0, board: null };
  function paint(frame, bid, m) {
    const file = boardOf(bid).file;
    brush.busy++;
    brush.board = bid;
    brush.chain = brush.chain.then(async () => {
      try {
        const done = await api.paint(id, { file, frame: m.frame, pixels: m.pixels });
        adopt(done.game, bid);
        tell(frame, { type: "painted", seq: m.seq, text: done.text });
      } catch (e) {
        tell(frame, { type: "painted", seq: m.seq, failed: String(e?.message ?? e) });
      } finally {
        brush.busy--;
      }
    });
  }

  /** A point a board sent, in its own px: [x, y], or null. */
  const pointOf = (v) => (Array.isArray(v) && v.length === 2 && v.every((n) => Number.isFinite(n)) ? [v[0], v[1]] : null);

  addEventListener("message", (e) => {
    const m = e.data;
    if (!m || m.tome !== 1 || e.origin !== playOrigin()) return;
    const frame = iframes().find((f) => f.contentWindow === e.source);
    const bid = frame?.dataset.board;
    if (!bid || !boardOf(bid)) return;
    const alone = frame.dataset.mode === "focus";
    if (m.type === "ready") {
      frame.dataset.ready = "1";
      if (shell.on) tell(frame, { type: "theme", vars: boardTheme() });
      tell(frame, { type: "hello", threads: threadsOn(bid), active: state.active, picking: state.picking, session: alone ? (state.sessions[bid] ?? null) : null });
      readyBoards.add(bid);
      maybeReady();
    } else if (m.type === "open" && EMBED && !alone) {
      // A double-click on a board of the canvas: that board alone (the place its first click took goes, when nothing was written).
      if (state.draft && !state.draftText.trim()) {
        dropDraft();
        renderMarks();
        renderPanel();
      }
      if (boardOf(bid).exists) openFocus(bid);
    } else if (m.type === "pick" && state.picking && m.anchor && typeof m.anchor === "object") {
      // Interacting stays on: the next place takes the one in hand, whose words are kept pending (none: it goes).
      const anchor = { ...m.anchor, board: bid };
      const attach = m.attach && typeof m.attach === "object" ? m.attach : null;
      const at = pointOf(m.at);
      if (EMBED) return void takePlace(anchor, attach, at, e.source);
      void (async () => {
        await keepDraft(e.source);
        if (Object.keys(state.moved).length) anchor.tweaks = { ...state.moved };
        else delete anchor.tweaks;
        state.draft = { anchor, attach };
        state.active = null;
        state.place = at ? { board: bid, at } : null;
        // Narrow: the panel would cover the board; the bubble is a sheet below it.
        page.classList.toggle("panel-open", !NARROW());
        renderMarks();
        renderPanel();
        page.querySelector('.composer[data-key="new"] textarea')?.focus();
      })();
    } else if (m.type === "pin" && typeof m.id === "string") show(m.id, pointOf(m.at) ? { board: bid, at: pointOf(m.at) } : null);
    else if (m.type === "place" && m.id === state.active && pointOf(m.at) && !state.place) {
      state.place = { board: bid, at: pointOf(m.at) };
      placeBubble();
    }
    else if (m.type === "session" && alone && m.session && typeof m.session === "object") state.sessions[bid] = m.session;
    else if (m.type === "numbers" && shell.on && m.tweaks && typeof m.tweaks === "object") {
      state.numbers = { tweaks: m.tweaks, derived: Array.isArray(m.derived) ? m.derived : [], keys: Array.isArray(m.keys) ? m.keys : (state.numbers?.keys ?? []) };
      tellShell();
    } else if (m.type === "tuning" && m.values && typeof m.values === "object") {
      const values = {};
      for (const [k, v] of Object.entries(m.values)) if (typeof v === "number" && Number.isFinite(v)) values[k] = v;
      for (const [k, v] of Object.entries(values)) {
        const before = state.moved[k]?.[0] ?? (typeof m.before?.[k] === "number" ? m.before[k] : state.game.tuning[k]);
        if (before === v || before === undefined) delete state.moved[k];
        else state.moved[k] = [before, v];
        turn(k, m.before?.[k] ?? before, v);
      }
      Object.assign(state.game.tuning, values);
      // The other boards follow at once; the file a moment later.
      tellAll({ type: "tuning", values: { ...state.game.tuning } }, e.source);
      tune.waiting = { ...(tune.waiting ?? {}), ...values };
      writeTuning();
      tellShell();
    } else if (m.type === "paint" && alone && boardOf(bid).kind === "art" && typeof m.frame === "string" && Array.isArray(m.pixels)) paint(frame, bid, m);
    else if (m.type === "key" && typeof m.key === "string") key({ key: m.key, preventDefault() {}, target: document.body });
  });

  // -- the panel --

  /** What a comment is about, in words: the board, then the thing, the place in a file, the number. */
  function aboutHtml(a) {
    const b = boardOf(a.board);
    const parts = [`<b>${esc(boardName(b) || a.board)}</b>`];
    const mono = (s) => `<span class="mono">${esc(s)}</span>`;
    if (a.thing) parts.push(mono(a.thing.id) + (a.thing.placed ? ` ${mono(a.thing.placed)}` : a.thing.from ? ` ${mono(a.thing.from)}` : ""));
    else if (a.things?.length) parts.push(esc(t("{n} things", { n: a.things.length })));
    if (a.place) parts.push(mono(a.place.text && /:\d+:\d+$/.test(a.place.text) ? a.place.text : `${a.place.file}${a.place.line ? `:${a.place.line}` : ""}${a.place.col ? `:${a.place.col}` : ""}`) + (a.place.what ? ` ${esc(a.place.what.slice(0, 120))}` : ""));
    if (a.area) parts.push(`${esc(t("area"))} ${mono(`${a.area.file}${a.area.lines ? `:${a.area.lines[0]}–${a.area.lines[1]}` : ""}`)}${a.area.what ? ` ${esc(a.area.what)}` : ""}`);
    if (a.tweak) parts.push(mono(a.tweak));
    if (Number.isInteger(a.tick)) parts.push(esc(t("tick {n}", { n: a.tick })));
    let html = parts.join(" · ");
    if (a.tweaks && Object.keys(a.tweaks).length) {
      html += `<span class="tw">${esc(t("you moved"))}: ${Object.entries(a.tweaks)
        .map(([k, v]) => `${esc(k)} ${esc(short(v[0]))} → ${esc(short(v[1]))}`)
        .join(", ")}</span>`;
    }
    return html;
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
      (x.anchor ? "" : `<span class="dim">${esc(t("Whole game"))}</span>`) +
      (editing ? `<span class="dim">${esc(t("Editing"))}</span>` : "") +
      `<span class="right">${right}</span></div>` +
      (x.anchor ? `<div class="about">${aboutHtml(x.anchor)}</div>` : "") +
      (on && x.anchor?.shot ? `<img class="shot" alt="${esc(t("The picture of that moment"))}" src="/api/shot?${esc(q({ id, thread: x.id }))}">` : "") +
      (on && x.anchor?.replay ? `<button class="small moment">▶ ${esc(t("Show that moment"))}</button>` : "") +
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

  /** The frame that shows a board now: alone, or on the canvas (null: another board is shown alone). */
  function frameOf(bid) {
    if (state.focus) return state.focus === bid ? page.querySelector(".focus-fill iframe") : null;
    return frames.get(bid)?.node.querySelector(".screen iframe") ?? null;
  }

  /** What the bubble shows: the place in hand ({draft}), or the opened thread ({thread}); null: no bubble. */
  function bubbleSubject() {
    // In a shell on a phone there is one box, the shell's.
    if (shell.on && matchMedia("(max-width: 699px)").matches) return null;
    const x = state.draft || shell.on ? null : state.threads.find((th) => th.id === state.active && !th.resolved);
    const a = state.draft?.anchor ?? x?.anchor;
    if (!a?.board || !boardOf(a.board) || (state.focus && state.focus !== a.board)) return null;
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
      tellHost("bubble", { open: bubbleTold });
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
    const d = state.draft;
    const kept = d?.attach?.replay ? `<div class="dim with">${esc(t("what you did and the picture go with it"))}</div>` : "";
    bubble.innerHTML = s.draft
      ? `<div class="thread on new-place"><div class="thread-head"><span class="chip pending">${esc(t("New"))}</span><span class="right"><button class="link close" title="${esc(t("Close"))} (esc)">×</button></span></div>` +
        `<div class="about">${aboutHtml(s.a)}</div>${kept}` +
        composer("new", t("What about this? Ask, or say what to change.")) +
        (state.picking ? `<div class="bubble-foot">${esc(t("Click the next place to go on: this one is kept pending."))}</div>` : "") +
        `</div>`
      : card(s.thread, true);
    placeBubble();
  }

  /**
   * Puts the bubble beside its place: the point the board said (where the person clicked, or the pin), carried
   * from the board's px to the window through its frame; not known: beside the board's top right. The marks are
   * the board's own, inside its frame. Out of sight: hidden.
   */
  function placeBubble() {
    const s = bubbleSubject();
    const frame = s ? frameOf(s.a.board) : null;
    if (!frame || !bubble.firstChild) return void (bubble.hidden = true);
    const fr = frame.getBoundingClientRect();
    const k = frame.offsetWidth ? fr.width / frame.offsetWidth : 1;
    const at = state.place?.board === s.a.board ? state.place.at : null;
    const r = at ? { left: fr.left + at[0] * k, right: fr.left + at[0] * k, top: fr.top + at[1] * k, bottom: fr.top + at[1] * k } : { left: fr.left, right: fr.right, top: fr.top, bottom: fr.top };
    const box = (state.focus ? page.querySelector(".focus-fill") : stage).getBoundingClientRect();
    if (r.bottom < box.top || r.top > box.bottom || r.right < box.left || r.left > box.right) return void (bubble.hidden = true);
    bubble.hidden = false;
    if (matchMedia("(max-width: 699px)").matches) {
      // A phone: a sheet along the bottom.
      bubble.style.left = bubble.style.top = "";
      return;
    }
    const w = bubble.offsetWidth;
    const h = bubble.offsetHeight;
    let left = r.right + 14;
    if (left + w > box.right - 8) left = r.left - w - 14;
    left = clamp(left, box.left + 8, Math.max(box.left + 8, box.right - w - 8));
    const top = clamp(r.top - 8, box.top + 8, Math.max(box.top + 8, box.bottom - h - 8));
    bubble.style.left = left + "px";
    bubble.style.top = top + "px";
  }

  /** The place in hand goes: its words kept pending, if it has any (`but`: a board that marked a new place itself). */
  async function keepDraft(but = null) {
    const before = state.draft;
    if (!before) return;
    // Embedded, the box's words stay with their place (`draftText`) and go only when sent.
    if (EMBED && !shell.on) return void dropDraft(but);
    if (shell.on) {
      const words = state.draftText.trim();
      dropDraft(but);
      Object.assign(state, { draftKey: "", draftText: "" });
      if (!words) return;
      try {
        await act({ op: "new", anchor: before.anchor, attach: before.attach ?? null, text: words, send: false });
        if (before.anchor?.tweaks) state.moved = {};
      } catch (e) {
        Object.assign(state, { draft: before, draftKey: placeKey(before.anchor), draftText: words });
        console.error(e);
      }
      return;
    }
    const text = (state.texts.new ?? "").trim();
    dropDraft(but);
    if (!text) return;
    state.texts.new = "";
    try {
      await act({ op: "new", anchor: before.anchor, attach: before.attach ?? null, text, send: false });
      if (before.anchor?.tweaks) state.moved = {};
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
    state.place = null;
    renderMarks();
    renderPanel();
    if (EMBED) backToBoard();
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
    const d = state.draft;
    const kept = d?.attach?.replay ? `<div class="dim with">${esc(t("what you did and the picture go with it"))}</div>` : "";
    const shot = typeof d?.attach?.shot === "string" && d.attach.shot.startsWith("data:image/png;base64,") ? `<img class="shot" alt="${esc(t("The picture of that moment"))}" src="${esc(d.attach.shot)}">` : "";
    panel.innerHTML =
      `<div class="agent-line${state.listening ? " on" : ""}"><span class="dot" aria-hidden="true"></span><span>${esc(state.listening ? t("An agent is listening. What you send goes to it now.") : t("No agent is listening. What you send waits in line, and it takes them in order next time."))}</span></div>` +
      `<div class="new">` +
      (d
        ? `<div class="about">${aboutHtml(d.anchor)}<button class="drop" title="${esc(t("Drop this place"))}">×</button></div>${shot}${kept}` +
          (bubbleOn(null) ? `<p class="dim writing">${esc(t("Writing next to it on the board."))}</p>` : composer("new", t("What about this? Ask, or say what to change.")))
        : composer("new", t("Ask about this game, or say what to change."))) +
      `</div>` +
      (openThreads().length === 0 ? `<p class="dim empty">${esc(EMBED ? t("No comments yet. Click a thing on a board, or drag over an area.") : t("No comments yet. Press Comment, then click on a board."))}</p>` : "") +
      (pending.length ? `<div class="sec"><b>${esc(t("Pending"))}</b><span class="n">${pending.length}</span><span>· ${esc(t("only you can see these; {key} sends them together", { key: KEY.all }))}</span></div>` + pending.map((x) => card(x)).join("") : "") +
      (queued.length ? `<div class="sec"><b>${esc(t("Queued"))}</b><span class="n">${queued.length}</span><span>· ${esc(t("the agent takes them in order next time it checks"))}</span></div>` + queue : "") +
      (sent.length ? `<div class="sec"><b>${esc(t("Sent"))}</b><span class="n">${sent.length}</span></div>` + sent.map((x) => card(x)).join("") : "");
    tellShell();
    renderBubble();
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
    const send = how === "send" || Boolean(onto && stateOf(onto) === "taken");
    const draft = state.draft;
    try {
      if (key === "new") {
        dropDraft();
        await act({ op: "new", anchor: draft?.anchor ?? null, attach: draft?.attach ?? null, text, send });
        // The numbers moved were said: the next comment says what moves from here.
        if (draft?.anchor?.tweaks) state.moved = {};
        // Embedded: a new comment sent (not a reply, not one kept pending) is what the host hears.
        if (send) tellHost("commentsSent", { items: [itemOf(draft?.anchor ?? null, text)] });
      } else await act({ op: "say", id: key.slice("reply:".length), text, send });
      if (how === "all") await sendAll();
    } catch (e) {
      state.texts[key] = text;
      if (key === "new") state.draft = draft;
      console.error(e);
      renderPanel();
    }
    renderMarks();
  }

  /** A comment as the host shows what was sent: its board, its place in words, its text. */
  const itemOf = (anchor, text) => ({ board: anchor ? boardName(boardOf(anchor.board)).slice(0, 120) : "", where: anchor ? placeName(anchor) : t("Whole game"), text: String(text).slice(0, 2000) });

  async function sendAll() {
    const pending = inState("pending");
    if (!pending.length) return;
    // Embedded: what goes, as the host shows it.
    const items = EMBED ? pending.sort(byQueue).slice(0, 20).map((x) => itemOf(x.anchor, lastOf(x).text)) : null;
    await act({ op: "send-all" });
    if (items) tellHost("commentsSent", { items });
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

  /** Shows a thread, and its board. `place`: where its pin was clicked ({board, at}), else the board says where it is. */
  function show(threadId, place = null) {
    // The place in hand gives way: its words kept pending.
    if (state.draft) void keepDraft().then(() => (renderMarks(), renderPanel()));
    state.active = threadId;
    state.place = place;
    // Embedded, the panel is the host's to show: the thread opens in the bubble by its place.
    if (!EMBED) page.classList.add("panel-open");
    const x = state.threads.find((th) => th.id === threadId);
    const b = x?.anchor ? boardOf(x.anchor.board) : null;
    if (b && state.focus && state.focus !== b.id) openFocus(b.id);
    else if (b && !state.focus) {
      state.selected = b.id;
      reveal(b);
      renderWorld();
    }
    if (NARROW() && bubbleSubject()) page.classList.remove("panel-open");
    renderMarks();
    renderPanel();
    renderBar();
    panel.querySelector(".thread.on")?.scrollIntoView({ block: "nearest" });
  }

  /** The board of a comment, alone, at the moment the comment was made: what the person did, played again. */
  async function showMoment(threadId) {
    const x = state.threads.find((th) => th.id === threadId);
    const b = x?.anchor ? boardOf(x.anchor.board) : null;
    if (!b?.exists) return;
    let session;
    try {
      session = await api.replay(id, threadId);
    } catch (e) {
      return void console.error(e);
    }
    state.sessions[b.id] = session;
    const shown = page.querySelector(".focus-fill iframe");
    if (state.focus === b.id && shown) tell(shown, { type: "restore", session });
    else openFocus(b.id);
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
      dropDraft();
      renderMarks();
      return void renderPanel();
    }
    if (e.target.closest(".moment")) return void showMoment(thread);
    if (e.target.closest(".resolve")) return void act({ op: "resolve", id: thread });
    if (e.target.closest(".send")) {
      const x = state.threads.find((th) => th.id === thread);
      return void act({ op: "send", id: thread }).then(() => x && tellHost("commentsSent", { items: [itemOf(x.anchor, lastOf(x).text)] }), console.error);
    }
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
  // Send all: the button in the bar, or the keys from anywhere on the page.
  sendAllButton.addEventListener("click", sendAll);
  document.addEventListener("keydown", (e) => {
    if (keyAction(e) !== "all" || e.target.closest?.(".composer")) return;
    e.preventDefault();
    sendAll();
  });

  // -- in a shell: what it is told, and what it asks for (docs/EMBED.md, sections 10 and 11) --

  function seen() {
    state.changed.clear();
    state.turned = {};
    renderWorld();
    renderBar();
  }

  /** The number a tweak has when the tuning file does not say one. */
  const standard = (name) => state.numbers?.tweaks[name]?.value;
  /** A number is another now: what it was before is kept, so that it can be put back. */
  function turn(name, before, now) {
    const was = state.turned[name]?.before ?? before;
    if (typeof was !== "number" || was === now) delete state.turned[name];
    else state.turned[name] = { before: was, at: new Date().toISOString() };
  }
  /** Sets a number from the shell: the boards follow at once, the file a moment later. `held`: the slider is still in the hand. */
  let writing = 0;
  function setNumber(name, value, held = false) {
    const before = state.game.tuning[name] ?? standard(name);
    if (!Number.isFinite(value) || typeof before !== "number") return;
    const first = state.moved[name]?.[0] ?? before;
    if (first === value) delete state.moved[name];
    else state.moved[name] = [first, value];
    turn(name, before, value);
    state.game.tuning[name] = value;
    tellAll({ type: "tuning", values: { [name]: value }, held });
    tune.waiting = { ...(tune.waiting ?? {}), [name]: value };
    clearTimeout(writing);
    writing = setTimeout(writeTuning, held ? 150 : 0);
    tellShell();
  }

  /** The app's colours, for the boards' own frames. */
  function boardTheme() {
    const css = getComputedStyle(document.documentElement);
    const names = ["bg", "panel", "line", "text", "dim", "wash", "accent", "accent-text", "pin", "pin-wash", "pin-text", "on-mark", "queue", "work", "work-text", "work-wash", "new", "pending-line"];
    return Object.fromEntries(names.map((n) => [`--${n}`, css.getPropertyValue(`--${n}`).trim()]).filter(([, v]) => v));
  }

  const ROW_NAMES = () => [t("Play"), t("Levels"), t("Art"), t("Numbers"), t("Simulations")];
  /** The boards that are there, of a row (none: all). */
  const inRow = (row = null) => state.game.boards.filter((b) => b.exists && (row === null || b.row === row));

  /** What `selected` says: the place in hand, the board, the game's numbers, its keys, and the boards to go to. */
  function shellSelected() {
    const a = state.draft?.anchor ?? null;
    const b = boardOf(a?.board ?? state.selected);
    const field = (label, value, mono = false) => ({ type: "field", label, value: String(value), mono });
    const sections = [];
    if (a && b) {
      const place = a.place ? (a.place.text && /:\d+:\d+$/.test(a.place.text) ? a.place.text : [a.place.file, a.place.line, a.place.col].filter(Boolean).join(":")) : (a.thing?.placed ?? a.thing?.from ?? (a.area ? `${a.area.file}${a.area.lines ? `:${a.area.lines.join("–")}` : ""}` : ""));
      sections.push({
        title: placeName({ ...a, tick: null }),
        note: a.place?.what ?? a.area?.what ?? a.thing?.kind ?? "",
        items: [
          ...(place ? [field(t("Place"), place, true)] : []),
          ...(Number.isInteger(a.tick) ? [field(t("Moment"), t("tick {n}", { n: a.tick }))] : []),
          ...(state.draft.attach?.replay ? [{ type: "text", tone: "dim", text: t("what you did and the picture go with it") }] : []),
        ],
      });
    } else if (b?.file) sections.push({ title: boardName(b), items: [field(t("File"), b.file, true)] });
    // The numbers beside what they change; the board of the numbers has them itself.
    const tweaks = Object.entries(state.numbers?.tweaks ?? {});
    if (tweaks.length && (!b || ["play", "level"].includes(b.kind))) {
      sections.push({
        title: t("Numbers"),
        items: tweaks.map(([name, w]) => ({ type: "slider", id: `number:${name}`, label: name, value: short(state.game.tuning[name] ?? w.value), min: w.min, max: w.max, step: w.step, unit: w.unit ?? "", note: w.note ?? "", ...(state.turned[name] ? { was: short(state.turned[name].before) } : {}) })),
      });
      if (state.numbers.derived.length) sections.push({ title: t("What the numbers mean"), items: state.numbers.derived.map((d) => field(d.name, `${typeof d.value === "number" ? short(d.value) : d.value} ${d.unit ?? ""}`.trim())) });
    }
    if (b?.kind === "play" && state.numbers?.keys.length) sections.push({ title: t("Keys"), items: state.numbers.keys.map((k) => field(k.name, k.keys, true)) });
    sections.push({ title: t("Boards"), note: String(state.game.boards.length), items: [{ type: "list", id: "board", items: state.game.boards.map((x) => ({ id: x.id, label: boardName(x), note: ROW_NAMES()[x.row] ?? "", now: x === b, mark: !x.exists ? "bad" : state.changed.has(x.id) ? "wait" : "" })) }] });
    return { name: b ? (a ? placeName(a) : boardName(b)) : "", board: b ? boardName(b) : "", sections };
  }

  let shellDue = 0;
  function tellShell() {
    if (!shell.on || shellDue) return;
    shellDue = setTimeout(() => {
      shellDue = 0;
      const d = state.game;
      const now = boardOf(state.focus);
      const rows = [0, 1, 2, 3, 4].filter((row) => inRow(row).length);
      const beside = now ? inRow(now.row) : [];
      shell.tell("work", { kind: "game", title: d.title, path: d.root, problems: d.problems ?? 0 });
      shell.tell("views", { items: [...rows.map((row) => ({ id: `row-${row}`, label: ROW_NAMES()[row] })), { id: "all", label: t("All") }], now: now ? `row-${now.row}` : "all" });
      shell.tell("tools", { items: beside.length > 1 ? [{ type: "choice", id: "board", options: beside.map((b) => ({ id: b.id, label: boardName(b) })), now: now.id }] : [] });
      shell.tell("mode", { now: state.picking ? "point" : "use" });
      shell.tell("zoom", { now: state.focus ? null : Math.round(state.view.s * 100) / 100 });
      shell.tell("selected", shellSelected());
      shell.tell("threads", shell.threads(state.threads, {
        active: state.active,
        listening: state.listening,
        nameOf: (a) => (a ? { board: boardName(boardOf(a.board)) || a.board, where: a.whole ? "" : placeName(a), ...(a.replay ? { actions: [{ type: "button", id: "moment", label: t("Show that moment"), look: true }] } : {}) } : { board: "", where: "" }),
      }));
      const at = (x, y) => (x.at < y.at ? 1 : -1);
      shell.tell("changes", {
        items: [
          ...Object.entries(state.turned).map(([name, x]) => ({ id: `number:${name}`, title: name, where: d.boards.find((b) => b.kind === "tuning")?.file ?? "", at: x.at, before: String(short(x.before)), after: String(short(d.tuning[name] ?? standard(name))), actions: [{ type: "button", id: `back:${name}`, label: t("Put it back") }] })),
          ...[...state.changed].map((f) => ({ id: f, title: boardName(boardOf(f)) || f, where: boardOf(f)?.file ?? "", at: state.changedAt[f] ?? "", actions: [{ type: "button", id: `see:${f}`, label: t("Look at it"), look: true }] })),
        ].sort(at),
        clear: { type: "button", id: "seen", label: t("Mark all as seen") },
      });
    }, 30);
  }

  /** A board, in the view the person is in. */
  function goBoard(bid) {
    const b = boardOf(bid);
    if (!b) return;
    if (state.focus) return void (b.exists && openFocus(bid));
    state.selected = bid;
    renderWorld();
    reveal(b);
  }
  /** The board last looked at in each row, to come back to. */
  const lastIn = {};
  const shellAsks = {
    setView: (view) => {
      const was = boardOf(state.focus);
      if (was) lastIn[was.row] = was.id;
      if (view === "all") return void closeFocus();
      const boards = inRow(Number(String(view).slice("row-".length)));
      const next = boards.find((b) => b.id === (state.focus ? lastIn[b.row] : state.selected)) ?? boards.find((b) => b.id === lastIn[b.row]) ?? boards[0];
      if (next) openFocus(next.id);
    },
    setMode: (mode) => {
      setPicking(mode === "point");
      if (mode === "use") backToBoard();
    },
    zoomBy: (k) => void (!state.focus && zoomMid(k)),
    act: (name, value, { done = true, thread = null } = {}) => {
      const key = String(name);
      if (key === "board") goBoard(value);
      else if (key === "seen") seen();
      else if (key === "moment" && thread) showMoment(thread);
      else if (key.startsWith("see:")) goBoard(key.slice("see:".length));
      else if (key.startsWith("number:")) setNumber(key.slice("number:".length), Number(value), !done);
      else if (key.startsWith("back:")) setNumber(key.slice("back:".length), state.turned[key.slice("back:".length)]?.before);
    },
    say: async (text, { send = true } = {}) => {
      const draft = state.draft;
      const b = boardOf(state.selected);
      // About a board: the numbers moved go with it, and what was done on a scene.
      const anchor = draft?.anchor ?? (b ? { board: b.id, kind: b.kind, scene: b.scene ?? null, whole: true, ...(Object.keys(state.moved).length ? { tweaks: { ...state.moved } } : {}) } : null);
      const session = b?.kind === "play" ? state.sessions[b.id] : null;
      try {
        await act({ op: "new", anchor, attach: draft ? (draft.attach ?? null) : session ? { replay: { ...session, tuning: { ...state.game.tuning } } } : null, text, send });
      } catch (e) {
        console.error(e);
        return false;
      }
      if (anchor?.tweaks) state.moved = {};
      if (send) tellHost("commentsSent", { items: [itemOf(anchor, text)] });
      // The place is done with, unless words of its own are still in its box.
      if (state.draft === draft && !state.draftText.trim()) {
        dropDraft();
        state.draftKey = "";
      }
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
      renderMarks();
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
  zoomButton.addEventListener("click", fit);
  page.querySelector(".in").addEventListener("click", () => zoomMid(1.25));
  page.querySelector(".out").addEventListener("click", () => zoomMid(0.8));
  page.querySelector(".path").addEventListener("click", async (e) => {
    const b = e.currentTarget;
    try {
      await navigator.clipboard.writeText(state.game.root);
      b.dataset.copied = "1";
      b.textContent = t("Copied");
      setTimeout(() => {
        delete b.dataset.copied;
        b.textContent = state.game.root;
      }, 1200);
    } catch {
      // No clipboard: the path is on the page to read.
    }
  });

  function key(e) {
    if (typing(e)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (EMBED) {
      // Comments are always taken here: Esc closes the box, then the board alone, then it is the host's.
      if (e.key === "Escape") {
        if (bubbleSubject() || (shell.on && state.active)) closeBubble();
        else if (state.focus) closeFocus();
        else tellHost("escapeUnhandled");
        return void e.preventDefault();
      }
      if (e.key === "c" || e.key === "C") return void (shell.on && setPicking(!state.picking));
    }
    if (e.key === "Escape") {
      if (bubbleSubject()) closeBubble();
      else if (state.picking) setPicking(false);
      else if (state.draft) {
        dropDraft();
        renderMarks();
        renderPanel();
      } else if (state.focus) closeFocus();
      return;
    }
    if (e.key === "c" || e.key === "C") setPicking(!state.picking);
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

  /**
   * Takes the game as its files are now. A board whose files changed is drawn again and marked;
   * numbers something else wrote into the tuning file go to the boards as they are. What the
   * person painted on a board here (`painted`: that board) is their own hand: nothing is
   * marked, and that board keeps its frame, which shows the stroke already.
   */
  function adopt(r, painted = null) {
    if (r.rev === state.game.rev) return;
    const before = new Map(state.game.boards.map((b) => [b.id, b]));
    const hadBoards = state.game.boards.length > 0;
    const tuned = r.tune !== state.game.tune;
    const mine = tune.own.has(r.tune) || tune.busy || tune.waiting !== null;
    const held = state.game.tuning;
    state.game = r;
    if (tuned && mine) state.game.tuning = { ...r.tuning, ...held };
    if (!painted) {
      for (const b of r.boards) {
        const old = before.get(b.id);
        // In a shell: what only says the numbers the person just moved here again is no news to them.
        if (shell.on && old && tuned && mine && ["sim", "table"].includes(b.kind)) continue;
        if (!old || old.rev !== b.rev) {
          state.changed.add(b.id);
          state.changedAt[b.id] = new Date().toISOString();
        }
      }
    }
    for (const bid of [...state.changed]) if (!boardOf(bid)) state.changed.delete(bid);
    if (state.draft && !boardOf(state.draft.anchor.board)) dropDraft();
    const alone = painted && state.focus === painted && boardOf(painted)?.exists ? page.querySelector(".focus-fill") : null;
    if (alone) alone.dataset.src = frameSrc(boardOf(painted), "focus");
    // While the person paints, the canvas under the board is not seen: its boards are drawn again when they go back to it.
    if (!alone) renderWorld();
    renderBar();
    renderPanel();
    if (!hadBoards && r.boards.length) fit();
    if (state.focus) renderFocus();
    // Numbers this page did not write (an agent's, an editor's): the boards take them, and they are no move of the person's.
    if (tuned && !mine) {
      state.moved = {};
      for (const k of new Set([...Object.keys(held), ...Object.keys(r.tuning)])) turn(k, held[k] ?? standard(k), r.tuning[k] ?? standard(k));
      tellShell();
      tellAll({ type: "tuning", values: { ...r.tuning }, from: "file" });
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
        if (shell.on) tellAll({ type: "theme", vars: boardTheme() });
      },
      // A board shown on the canvas, selected (as tome-design's); a double-click or Enter shows it alone.
      focusBoard: (bid) => {
        const b = boardOf(bid);
        if (!b) return;
        if (state.focus) closeFocus();
        state.selected = bid;
        renderWorld();
        reveal(b);
      },
      showPanel: (on) => {
        page.classList.toggle("panel-open", on ?? !page.classList.contains("panel-open"));
        placeBubble();
      },
      closeFocus: () => void closeFocus(),
      sendAll: () => void sendAll(),
      ...(shell.on ? shellAsks : {}),
    };
    if (!state.game.boards.some((b) => b.exists)) maybeReady(true);
    setTimeout(() => maybeReady(true), 4000);
  }
  const asked = new URL(location.href).searchParams.get("b");
  if (asked && boardOf(asked)?.exists) openFocus(asked);
  await loadComments();
  setInterval(() => document.visibilityState === "visible" && loadComments(), 1500);
  addEventListener("resize", () => (!state.focus ? (EMBED && !state.viewMoved ? fit() : applyView()) : placeBubble()));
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
  const shown = () =>
    new Promise((go) => {
      const on = () => {
        if (document.hidden) return;
        document.removeEventListener("visibilitychange", on);
        go();
      };
      document.addEventListener("visibilitychange", on);
    });

  // Follows the game's files: a board whose files something rewrote is drawn again, marked;
  // numbers something else wrote into the tuning file go to the boards as they are.
  for (;;) {
    if (EMBED && document.hidden) await shown();
    try {
      waiting = EMBED ? new AbortController() : null;
      const r = await api.wait(id, state.game.rev, waiting?.signal);
      if (r.rev === null) {
        root.innerHTML = `<div class="center"><div>${esc(t("This game was removed."))}</div><a href="/" target="_top">${esc(t("All games"))}</a></div>`;
        return;
      }
      adopt(r, brush.busy ? brush.board : null);
    } catch (e) {
      if (EMBED && e?.name === "AbortError") continue;
      await sleep(2000);
    }
  }
}

const m = location.pathname.match(/^\/g\/([0-9a-f]{16})\/?$/);
if (m) showGame(m[1]);
else showList();
