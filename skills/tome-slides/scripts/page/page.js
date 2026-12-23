// The page: `/` lists the opened decks, `/d/<id>` shows one: its slides in
// a row down the side, the chosen one large with its speaker notes under it
// (`?s=<n>`). It presents the deck full screen (`?present=<n>`), with a
// speaker view in a second window (`?speaker=1`), and lays every slide out
// as a page to print or save as PDF (`/print/<id>`). It follows the deck's
// files (a slide an agent rewrote shows at once, marked), and takes
// comments: on an element of a slide, on an area of it, or on the whole
// deck. An agent that waits for them answers in the thread.

// ---- words ----

const zh = {
  "One slide": "一页",
  "File": "文件",
  "Comes in": "换页",
  "Fade": "淡入",
  "Push in": "推进来",
  "At once": "直接换",
  "Steps": "步数",
  "Place": "位置",
  "Size": "大小",
  "Label": "标签",
  "Slides": "页数",
  "Present from here": "从这页演示",
  "Present from the start": "从头演示",
  "Point at something": "指一处",
  "Go on presenting": "接着演示",
  "Look at it": "看这页",
  "Mark all as seen": "都看过了",
  "Decks": "幻灯片",
  "No deck is open. An agent opens one with the tome-slides skill.": "还没有打开的幻灯片。让 agent 用 tome-slides skill 打开一套。",
  "{n} slides": "{n} 页",
  "{n} open comments": "{n} 条未解决的评论",
  "All decks": "全部幻灯片",
  "This deck was removed.": "这套幻灯片被删掉了。",
  "The deck could not be opened.": "幻灯片打不开。",
  "{n} changed": "改了 {n} 页",
  "Interact": "交互",
  "Comments": "评论",
  "{n} problems in the files": "文件里有 {n} 个问题",
  "No slides yet.": "还没有幻灯片。",
  "This slide's file is missing.": "这一页的文件不在了。",
  "Speaker notes": "演讲备注",
  "No notes for this slide.": "这一页没有备注。",
  "Ask about this deck, or say what to change.": "对这套幻灯片提问，或者说要怎么改。",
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
  "Writing next to it on the slide.": "在幻灯片上它旁边写。",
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
  "Whole deck": "整套幻灯片",
  "Slide {n}": "第 {n} 页",
  "Area": "区域",
  "{n} elements": "{n} 个元素",
  "Drop this place": "不针对这里",
  "No comments yet. Press Comment, then click the slide.": "还没有评论。按「评论」，再点幻灯片。",
  "Present": "演示",
  "Exit": "退出",
  "Speaker view": "演讲者视图",
  "Export PDF": "导出 PDF",
  "Export PowerPoint": "导出 PPTX",
  "Exporting…": "正在导出…",
  "Export failed: {detail}": "导出失败：{detail}",
  "Saved to {file}": "已保存到 {file}",
  "Copy path": "复制路径",
  "Copied": "已复制",
  "→ or a click: next. ←: back. S: speaker view. C: comment. Esc: exit.": "→ 或点一下：下一步。←：上一步。S：演讲者视图。C：评论。Esc：退出。",
  "End of the deck. Esc to exit.": "演示结束。按 Esc 退出。",
  "Now": "当前",
  "Next": "下一步",
  "The end": "结束",
  "Reset": "重置",
  "Waiting for the presentation…": "等演示开始……",
  "The presentation window is closed.": "演示窗口已经关了。",
  "{n} steps": "{n} 步",
  "No comments yet. Click an element or drag over an area of a slide.": "还没有批注。点幻灯片上的元素或拖出区域，直接提修改。",
  "Click an element on the slide or drag over an area to say what to change; ← → for the other slides.": "点幻灯片上的元素或拖出区域，直接写修改意见；← → 换页",
  "→ or a click: next. ←: back. C: comment. Esc: exit.": "→ 或点一下：下一步。←：上一步。C：评论。Esc：退出。",
  "Say how to change it…": "说说怎么改…",
  "Close comment": "关闭批注",
  "Send comment": "发送批注",
  "Write how to change it first.": "先写上要怎么改。",
  "Whole slide": "整页",
  "Button": "按钮",
  "Link": "链接",
  "Input": "输入框",
  "Image": "图片",
  "Heading": "标题",
  "Text": "文字",
  "Element": "元素",
  "List": "列表",
  "Comment on the slide": "批注幻灯片",
};
const ja = {
  "One slide": "1 枚",
  "File": "ファイル",
  "Comes in": "切り替え",
  "Fade": "フェード",
  "Push in": "横から入る",
  "At once": "すぐに切り替え",
  "Steps": "ステップ数",
  "Place": "位置",
  "Size": "サイズ",
  "Label": "ラベル",
  "Slides": "枚数",
  "Present from here": "ここからプレゼン",
  "Present from the start": "最初からプレゼン",
  "Point at something": "場所を指す",
  "Go on presenting": "プレゼンに戻る",
  "Look at it": "これを見る",
  "Mark all as seen": "すべて確認済みにする",
  "Decks": "スライド",
  "No deck is open. An agent opens one with the tome-slides skill.": "開いているスライドはありません。agent が tome-slides skill で開きます。",
  "{n} slides": "{n} 枚",
  "{n} open comments": "未解決のコメント {n} 件",
  "All decks": "すべてのスライド",
  "This deck was removed.": "このスライドは削除されました。",
  "The deck could not be opened.": "スライドを開けません。",
  "{n} changed": "{n} 枚変更",
  "Interact": "インタラクション",
  "Comments": "コメント",
  "{n} problems in the files": "ファイルに問題が {n} 件",
  "No slides yet.": "スライドはまだありません。",
  "This slide's file is missing.": "このスライドのファイルがありません。",
  "Speaker notes": "スピーカーノート",
  "No notes for this slide.": "このスライドにノートはありません。",
  "Ask about this deck, or say what to change.": "このスライドについて質問するか、どう変えるかを書く。",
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
  "Writing next to it on the slide.": "スライドの上、その横で書いています。",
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
  "Whole deck": "スライド全体",
  "Slide {n}": "{n} 枚目",
  "Area": "範囲",
  "{n} elements": "要素 {n} 個",
  "Drop this place": "この場所を外す",
  "No comments yet. Press Comment, then click the slide.": "コメントはまだありません。「コメント」を押してスライドをクリック。",
  "Present": "プレゼン",
  "Exit": "終了",
  "Speaker view": "発表者ビュー",
  "Export PDF": "PDF に書き出す",
  "Export PowerPoint": "PPTX に書き出す",
  "Exporting…": "書き出し中…",
  "Export failed: {detail}": "書き出せませんでした: {detail}",
  "Saved to {file}": "{file} に保存しました",
  "Copy path": "パスをコピー",
  "Copied": "コピーしました",
  "→ or a click: next. ←: back. S: speaker view. C: comment. Esc: exit.": "→ かクリックで次へ。← で戻る。S で発表者ビュー。C でコメント。Esc で終了。",
  "End of the deck. Esc to exit.": "スライドの終わりです。Esc で終了。",
  "Now": "現在",
  "Next": "次",
  "The end": "終わり",
  "Reset": "リセット",
  "Waiting for the presentation…": "プレゼンの開始を待っています…",
  "The presentation window is closed.": "プレゼンのウィンドウは閉じられました。",
  "{n} steps": "{n} ステップ",
  "No comments yet. Click an element or drag over an area of a slide.": "コメントはまだありません。スライドの要素をクリックするか範囲をドラッグして、直してほしいことを書きます。",
  "Click an element on the slide or drag over an area to say what to change; ← → for the other slides.": "スライドの要素をクリックするか範囲をドラッグして、直してほしいことを書く。← → でページ送り",
  "→ or a click: next. ←: back. C: comment. Esc: exit.": "→ かクリックで次へ。← で戻る。C でコメント。Esc で終了。",
  "Say how to change it…": "どう直すか書く…",
  "Close comment": "コメントを閉じる",
  "Send comment": "コメントを送信",
  "Write how to change it first.": "先にどう直すかを書いてください。",
  "Whole slide": "スライド全体",
  "Button": "ボタン",
  "Link": "リンク",
  "Input": "入力欄",
  "Image": "画像",
  "Heading": "見出し",
  "Text": "テキスト",
  "Element": "要素",
  "List": "リスト",
  "Comment on the slide": "スライドにコメント",
};
export const tables = { zh, ja };
// ---- embedded in an app ----
// `?embed=team`, or a host object an app put in before the page's scripts
// (`window.tomeHost`: `{embed, lang, theme, post(message)}`). Then the page is
// only the deck: no bar, no panel unless the host asks, always taking a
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
/** In a shell on a phone: one box, the shell's; the slides in a strip over the one shown. */
const phone = matchMedia("(max-width: 699px)");
/** The work beside an app's own columns: a narrower rail, its pictures with it. */
const narrow = matchMedia("(max-width: 899px)");
const language = (EMBED && host?.lang) || navigator.language || "en";
const lang = language.startsWith("zh") ? "zh" : language.startsWith("ja") ? "ja" : "en";
function t(text, values = {}) {
  let out = tables[lang]?.[text] ?? text;
  for (const [k, v] of Object.entries(values)) out = out.replace(`{${k}}`, String(v));
  return out;
}

// ---- the server ----

const WRITE = { "content-type": "application/json", "x-tome-slides": "1" };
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
  decks: () => call("/api/decks"),
  deck: (id) => call("/api/deck?" + q({ id })),
  wait: (id, rev, signal) => call("/api/wait?" + q({ id, rev }), signal ? { signal } : undefined),
  comments: (id) => call("/api/comments?" + q({ id })),
  comment: (id, body) => call("/api/comments?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
};
const fileUrl = (id, file, params) => `/f/${id}/${file.split("/").map(encodeURIComponent).join("/")}?${q(params)}`;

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
const frameHtml = (title) => `<iframe sandbox="allow-scripts" tabindex="-1" title="${esc(title)}"></iframe>`;
const gone = (text) => (root.innerHTML = `<div class="center"><div>${esc(text)}</div><a href="/" target="_top">${esc(t("All decks"))}</a></div>`);

/** Embedded: the wait in flight, aborted when the page goes out of sight (no request stays open then). */
let waiting = null;
if (EMBED) document.addEventListener("visibilitychange", () => document.hidden && waiting?.abort());
/** Until the page is in sight again. */
const inSight = () =>
  new Promise((go) => {
    const on = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", on);
      go();
    };
    document.addEventListener("visibilitychange", on);
  });

/** Follows a deck: calls `changed(deck)` each time its files change, until it is removed. */
async function follow(id, deck, changed) {
  for (;;) {
    if (EMBED && document.hidden) await inSight();
    try {
      waiting = EMBED ? new AbortController() : null;
      const r = await api.wait(id, deck.rev, waiting?.signal);
      if (r.rev === null) return gone(t("This deck was removed."));
      if (r.rev === deck.rev) continue;
      const before = deck;
      deck = r;
      changed(r, before);
    } catch (e) {
      if (EMBED && e?.name === "AbortError") continue;
      await sleep(2000);
    }
  }
}

/** The slide shown at its size inside a box, scaled to fit: the scale. */
function fitInto(box, w, h, pad = 0) {
  const s = Math.min((box.clientWidth - pad * 2) / w, (box.clientHeight - pad * 2) / h);
  return s > 0 ? s : 0.1;
}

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
/** A window too narrow for the panel beside the slide (it covers it then). */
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
  document.title = t("Decks");
  const load = async () => {
    let decks = [];
    try {
      decks = (await api.decks()).decks;
    } catch (e) {
      root.innerHTML = `<div class="center">${esc(e.message)}</div>`;
      return;
    }
    root.innerHTML =
      `<div class="list"><h1>${esc(t("Decks"))}</h1>` +
      (decks.length === 0 ? `<p class="dim">${esc(t("No deck is open. An agent opens one with the tome-slides skill."))}</p>` : "") +
      decks
        .map(
          (d) =>
            `<a class="list-row" href="/d/${esc(d.id)}"><b>${esc(d.title)}</b><span class="dim">${esc(t("{n} slides", { n: d.slides }))}</span><span class="dim mono">${esc(d.root)}</span>` +
            (d.open ? `<span class="count">${esc(t("{n} open comments", { n: d.open }))}</span>` : "") +
            `</a>`,
        )
        .join("") +
      `</div>`;
  };
  await load();
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && load());
  if (EMBED) {
    // Embedded, the list is only a way to a deck: Esc is the host's, and it hears the list is there.
    window.tomeEmbed = { setTheme: applyTheme, closeBubble: () => {} };
    document.addEventListener("keydown", (e) => e.key === "Escape" && tell("escapeUnhandled"));
    tell("ready", { boards: 0 });
  }
}

// ---- one deck ----

async function showDeck(id) {
  let deck;
  try {
    deck = await api.deck(id);
  } catch (e) {
    root.innerHTML = `<div class="center"><div>${esc(t("The deck could not be opened."))} ${esc(e.message)}</div><a href="/" target="_top">${esc(t("All decks"))}</a></div>`;
    if (shell.on) tell("ready", { boards: 0 });
    return;
  }
  const params = new URL(location.href).searchParams;
  if (params.get("speaker") === "1") return showSpeaker(id, deck);

  root.innerHTML = `
    <div class="deck-page">
      <header class="bar">
        <a href="/" title="${esc(t("All decks"))}">←</a>
        <b class="title"></b>
        <button class="path mono" title="${esc(t("Copy path"))}"></button>
        <span class="problems"></span>
        <span class="grow"></span>
        <button class="changed" hidden></button>
        <button class="export">${esc(t("Export PDF"))}</button>
        <button class="export-pptx" title="${esc(t("Export PowerPoint"))}">${esc(t("Export PowerPoint"))}</button>
        <button class="present-button">${esc(t("Present"))}<kbd>P</kbd></button>
        <button class="pick">${esc(t("Interact"))}<kbd>C</kbd></button>
        <span class="agent-pill"></span>
        <button class="primary sendall" disabled></button>
        <button class="toggle"></button>
      </header>
      <div class="body">
        <nav class="rail"></nav>
        <main class="main">
          <div class="stage">
            <div class="room"><div class="sizer"><div class="screen"${EMBED ? ` role="img" aria-label="${esc(t("Comment on the slide"))}"` : ""}></div><div class="marks"></div></div></div>
            <div class="empty" hidden>${esc(t("No slides yet."))}</div>
            <div class="hint" hidden></div>
          </div>
          <section class="notes"><div class="notes-head"><b>${esc(t("Speaker notes"))}</b><span class="dim steps"></span></div><div class="notes-text"></div></section>
        </main>
        <aside class="panel"></aside>
      </div>
    </div>`;
  const page = root.firstElementChild;
  const rail = page.querySelector(".rail");
  const stage = page.querySelector(".stage");
  const panel = page.querySelector(".panel");
  const hint = page.querySelector(".hint");
  const changedButton = page.querySelector(".changed");
  const toggle = page.querySelector(".toggle");
  const pill = page.querySelector(".agent-pill");
  const sendAllButton = page.querySelector(".sendall");
  const pickButton = page.querySelector(".pick");
  // The thread in hand (being written, or opened from its pin), next to its place on the slide.
  const bubble = el(`<div class="bubble" hidden></div>`);
  page.append(bubble);

  /**
   * What the page holds. `current`: the slide shown large (its file).
   * `draft`: the place of the comment being written (null: the whole deck).
   * `steps`: how many steps each slide has, as its probe tells. `present`:
   * the presentation, while it runs.
   */
  const state = {
    deck,
    current: null,
    picking: false,
    changed: new Set(),
    threads: [],
    listening: false,
    active: null,
    draft: null,
    editing: null,
    texts: {},
    seen: "",
    steps: {},
    present: null,
    touched: new Set(),
    // In a shell: the slide the person chose, which their words are about (null: the whole deck); when each
    // slide changed and what its notes said before ({file: {at, notes}}); what became of each export.
    held: null,
    changes: {},
    exports: {},
    // Embedded: the words being written in the box by the place, and the place they are for ("": none); another place starts empty.
    draftKey: "",
    draftText: "",
    // Embedded: the empty box was sent (it says what it needs).
    draftEmpty: false,
  };
  const slides = () => state.deck.slides;
  const shown = () => slides().filter((s) => s.exists);
  const slideOf = (file) => slides().find((s) => s.file === file) ?? null;
  const numberOf = (file) => slides().findIndex((s) => s.file === file) + 1;
  const slideName = (s) => (s ? s.title || s.file : "");
  /** A slide as the host shows it: its title, or `Slide n`. */
  const slideLabel = (file) => slideOf(file)?.title || (numberOf(file) ? t("Slide {n}", { n: numberOf(file) }) : file);
  const openThreads = () => state.threads.filter((x) => !x.resolved);
  const inState = (st) => openThreads().filter((x) => stateOf(x) === st);
  const size = () => state.deck.size;
  const rev = (s) => `${s.rev}-${state.deck.assets}`;

  // -- the bar --

  /** Embedded: the counts the host last heard. */
  let toldCounts = "";
  function renderBar() {
    const d = state.deck;
    document.title = d.title;
    page.querySelector(".title").textContent = d.title;
    const pathButton = page.querySelector(".path");
    if (!pathButton.dataset.copied) pathButton.textContent = d.root;
    page.querySelector(".problems").textContent = d.problems ? "⚠ " + t("{n} problems in the files", { n: d.problems }) : "";
    changedButton.hidden = state.changed.size === 0;
    changedButton.textContent = t("{n} changed", { n: state.changed.size }) + " ×";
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
    if (EMBED && toldCounts !== `${pending}/${n}`) {
      toldCounts = `${pending}/${n}`;
      tell("counts", { pending, open: n });
    }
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

  // -- the slides down the side --

  const thumbs = new Map();
  const thumbW = () => (!shell.on ? 168 : phone.matches ? 104 : narrow.matches ? 120 : 168);

  function renderRail() {
    const [w, h] = size();
    const tw = thumbW();
    const s = tw / w;
    for (const [file, th] of thumbs) {
      if (!slideOf(file)) {
        th.node.remove();
        thumbs.delete(file);
      }
    }
    const counts = {};
    for (const x of openThreads()) if (x.anchor) counts[x.anchor.slide] = (counts[x.anchor.slide] ?? 0) + 1;
    for (const [i, sl] of slides().entries()) {
      let th = thumbs.get(sl.file);
      if (!th) {
        const node = el(`<button class="thumb" data-file="${esc(sl.file)}"><span class="num"></span><span class="tframe"><span class="tscale"></span></span><span class="tname"></span><span class="badge" hidden></span></button>`);
        th = { node, src: null };
        thumbs.set(sl.file, th);
      }
      rail.append(th.node);
      const { node } = th;
      node.querySelector(".num").textContent = String(i + 1);
      node.querySelector(".tname").textContent = sl.title ?? "";
      const frame = node.querySelector(".tframe");
      frame.style.width = tw + "px";
      frame.style.height = h * s + "px";
      const inner = node.querySelector(".tscale");
      Object.assign(inner.style, { width: w + "px", height: h + "px", transform: `scale(${s})` });
      if (!sl.exists) {
        if (th.src !== "missing") inner.innerHTML = `<span class="missing">${esc(t("This slide's file is missing."))}</span>`;
        th.src = "missing";
      } else {
        const src = fileUrl(id, sl.file, { clip: 1, r: rev(sl) });
        if (th.src !== src) {
          inner.innerHTML = frameHtml(slideName(sl));
          inner.firstElementChild.src = src;
          th.src = src;
        }
      }
      const badge = node.querySelector(".badge");
      badge.hidden = !counts[sl.file];
      badge.textContent = String(counts[sl.file] ?? "");
      node.classList.toggle("current", sl.file === state.current);
      node.classList.toggle("changed", state.changed.has(sl.file));
    }
  }

  if (shell.on) for (const m of [phone, narrow]) m.addEventListener("change", renderRail);
  rail.addEventListener("click", (e) => {
    const th = e.target.closest(".thumb");
    if (th) choose(th.dataset.file);
  });

  // -- the slide shown large --

  function choose(file, { scroll = true } = {}) {
    const sl = slideOf(file);
    if (!sl) return;
    state.current = file;
    if (shell.on) state.held = file;
    state.changed.delete(file);
    // Embedded, the box goes with its slide (its words stay with the place, for a click there again).
    // In a shell the words are kept pending instead.
    if (shell.on && state.draft && state.draft.slide !== file) void keepDraft();
    else if (EMBED && state.draft && state.draft.slide !== file) state.draft = null;
    const url = new URL(location.href);
    url.searchParams.set("s", String(numberOf(file)));
    url.searchParams.delete("present");
    history.replaceState(null, "", url);
    renderMain(false);
    renderRail();
    renderBar();
    if (EMBED) renderPanel();
    if (scroll) thumbs.get(file)?.node.scrollIntoView({ block: "nearest" });
  }

  function step(by) {
    const list = slides();
    const at = list.findIndex((s) => s.file === state.current);
    const to = list[clamp(at + by, 0, list.length - 1)];
    if (to && to.file !== state.current) choose(to.file);
  }

  /** In a shell the page is a frame itself: when what has the keys goes from it, they would leave the page. Here they come back to it. */
  function keepKeys(node) {
    if (shell.on && node.contains(document.activeElement)) window.focus();
  }

  function renderMain(again) {
    const sl = slideOf(state.current);
    page.querySelector(".empty").hidden = slides().length > 0;
    const screen = stage.querySelector(".screen");
    const [w, h] = size();
    screen.style.width = w + "px";
    screen.style.height = h + "px";
    if (!sl) {
      screen.innerHTML = "";
      delete screen.dataset.src;
    } else if (!sl.exists) {
      screen.innerHTML = `<div class="missing">${esc(t("This slide's file is missing."))}</div>`;
      delete screen.dataset.src;
    } else {
      const src = fileUrl(id, sl.file, { clip: 1, r: rev(sl) });
      if (again || screen.dataset.src !== src) {
        keepKeys(screen);
        screen.innerHTML = frameHtml(slideName(sl));
        screen.firstElementChild.src = src;
        screen.dataset.src = src;
      }
    }
    page.querySelector(".notes-text").textContent = sl?.notes || t("No notes for this slide.");
    page.querySelector(".notes-text").classList.toggle("dim", !sl?.notes);
    const n = sl ? (state.steps[sl.file] ?? 0) : 0;
    page.querySelector(".notes .steps").textContent = n ? t("{n} steps", { n }) : "";
    layoutMain();
    renderMarks();
    tellShell();
  }

  function layoutMain() {
    const [w, h] = size();
    const room = stage.querySelector(".room");
    const sizer = stage.querySelector(".sizer");
    const s = fitInto(stage, w, h, 28);
    sizer.style.transform = `scale(${s})`;
    sizer.style.setProperty("--inv", String(1 / s));
    room.style.width = w * s + "px";
    room.style.height = h * s + "px";
    placeBubble();
  }
  new ResizeObserver(layoutMain).observe(stage);

  /** The pins of the open threads on the slide shown, and the place in hand. */
  function renderMarks() {
    const layer = stage.querySelector(".marks");
    layer.innerHTML = "";
    const file = state.current;
    const spot = (r, look = "") => {
      const s = el(`<div class="spot${look}">${EMBED && look === " draft" ? "<i></i><i></i><i></i><i></i>" : ""}</div>`);
      Object.assign(s.style, { left: r[0] + "px", top: r[1] + "px", width: Math.max(r[2], 4) + "px", height: Math.max(r[3], 4) + "px" });
      layer.append(s);
    };
    if (state.draft && state.draft.slide === file) spot(state.draft.rect, " draft");
    const [w] = size();
    for (const x of openThreads()) {
      if (!x.anchor || x.anchor.slide !== file) continue;
      const r = x.anchor.rect;
      const st = stateOf(x);
      const busy = working(x);
      // Where the agent works now, and what it answered on a slide that changed since.
      if (busy) spot(r, " working");
      else if (x.id === state.active) spot(r);
      else if (st === "answered" && state.touched.has(file)) spot(r, " changed");
      const look = busy ? " working" : ({ pending: " pending", answered: " replied", ...(shell.on ? { taken: " taken" } : {}) }[st] ?? "");
      const step = busy && x.steps?.length && !bubbleOn(x.id) ? `<span class="pin-step">${esc(x.steps[x.steps.length - 1].text)}</span>` : "";
      const pin = el(`<button class="pin${look}${x.id === state.active ? " on" : ""}" data-thread="${esc(x.id)}">${x.n}${step}</button>`);
      pin.style.left = clamp(r[0] + r[2], 0, w - 4) + "px";
      pin.style.top = clamp(r[1], 4, 1e9) + "px";
      layer.append(pin);
    }
    placeBubble();
  }
  stage.querySelector(".marks").addEventListener("click", (e) => {
    const pin = e.target.closest(".pin");
    if (pin) show(pin.dataset.thread);
  });

  // -- presenting: full screen, one slide and step at a time --

  const channel = "BroadcastChannel" in window ? new BroadcastChannel(`tome-slides-${id}`) : null;
  let presentCount = 0;

  function openPresent(file, fromStart = false) {
    const list = shown();
    const start = fromStart ? list[0] : (list.find((s) => s.file === file) ?? list[0]);
    if (!start) return;
    if (state.picking) setPicking(false);
    // The slide gets the whole screen: the comments come back with C or the button.
    state.present = { file: null, step: 0, end: false, black: false, full: false, panel: page.classList.contains("panel-open") };
    page.classList.remove("panel-open");
    const node = el(`
      <div class="present">
        <div class="present-body">
          <div class="present-stage"><div class="device"></div><div class="blank" hidden></div><div class="present-end" hidden>${esc(t("End of the deck. Esc to exit."))}</div><div class="present-tip">${esc(EMBED ? t("→ or a click: next. ←: back. C: comment. Esc: exit.") : t("→ or a click: next. ←: back. S: speaker view. C: comment. Esc: exit."))}</div></div>
        </div>
        <div class="present-bar">
          <button class="exit">${esc(t("Exit"))}<kbd>Esc</kbd></button>
          <span class="count"></span>
          <span class="grow"></span>
          <button class="speaker-button">${esc(t("Speaker view"))}<kbd>S</kbd></button>
          <button class="p-pick">${esc(t("Interact"))}<kbd>C</kbd></button>
          <button class="primary sendall p-sendall" disabled></button>
          <button class="p-toggle"></button>
        </div>
      </div>`);
    page.append(node);
    node.querySelector(".present-body").append(panel);
    node.querySelector(".exit").addEventListener("click", closePresent);
    node.querySelector(".speaker-button").addEventListener("click", openSpeaker);
    node.querySelector(".p-pick").addEventListener("click", () => setPicking(!state.picking));
    node.querySelector(".p-toggle").addEventListener("click", () => {
      page.classList.toggle("panel-open");
      layoutPresent();
    });
    node.querySelector(".present-end").addEventListener("click", () => presentKey({ key: "ArrowRight", preventDefault() {} }));
    // The bar shows while the mouse moves, and goes when it rests.
    let rest = 0;
    node.addEventListener("pointermove", () => {
      node.classList.add("moving");
      clearTimeout(rest);
      rest = setTimeout(() => node.classList.remove("moving"), 1800);
    });
    new ResizeObserver(layoutPresent).observe(node.querySelector(".present-stage"));
    setTimeout(() => node.querySelector(".present-tip")?.classList.add("gone"), 4000);
    // Full screen when the browser lets it (a click or a key asked for it); embedded, the host's canvas is the screen.
    if (!EMBED)
      document.documentElement.requestFullscreen?.().then(
        () => state.present && (state.present.full = true),
        () => {},
      );
    presentGo(start.file, 0, "fresh");
    renderBar();
    if (EMBED) {
      // The box by the place goes (its words stay with the place; in a shell they are kept pending).
      if (shell.on) void keepDraft();
      else state.draft = null;
      renderMarks();
      renderPanel();
    }
    tell("board", { open: true });
  }

  function closePresent() {
    if (!state.present) return;
    // Embedded: words written in the panel while presenting are kept pending (the box by the place takes over).
    if (EMBED && state.draft) void keepDraft();
    if (state.picking) setPicking(false);
    const was = state.present.file;
    page.classList.toggle("panel-open", state.present.panel || page.classList.contains("panel-open"));
    state.present = null;
    page.querySelector(".body").append(panel);
    page.querySelector(".present")?.remove();
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    channel?.postMessage({ type: "bye" });
    if (was) choose(was);
    renderBar();
    if (EMBED) {
      setPicking(true);
      renderPanel();
      tell("board", { open: false });
    }
  }
  document.addEventListener("fullscreenchange", () => {
    // Leaving full screen (Esc in the browser) ends the presentation it began.
    if (!document.fullscreenElement && state.present?.full) closePresent();
  });

  const transitionOf = (s) => s.transition ?? state.deck.transition;

  /**
   * Shows a slide at a step. `how`: "forward", "back", "fresh" (no motion
   * but a fade) or "same" (the slide shown, drawn again).
   */
  function presentGo(file, stepAt, how) {
    const p = state.present;
    const sl = slideOf(file);
    if (!p || !sl?.exists) return;
    const node = page.querySelector(".present");
    const device = node.querySelector(".device");
    const old = device.querySelector(`iframe[data-n="${device.dataset.current}"]`);
    if (old && p.file === file && how !== "same") {
      // The same slide: only its steps change.
      p.step = stepAt;
      old.contentWindow?.postMessage({ tome: 1, type: "step", at: stepAt }, "*");
      return presentChanged();
    }
    // The move belongs to the slide that comes in (going back: the one that goes).
    const kind = how === "back" && p.file ? transitionOf(slideOf(p.file) ?? sl) : transitionOf(sl);
    p.file = file;
    p.step = stepAt;
    if (shell.on && how !== "same") {
      state.held = file;
      if (state.draft && state.draft.slide !== file) void keepDraft();
    }
    const [w, h] = size();
    const frame = el(frameHtml(slideName(sl)));
    frame.dataset.n = String(++presentCount);
    frame.dataset.file = file;
    frame.dataset.rev = rev(sl);
    frame.style.width = w + "px";
    frame.style.height = h + "px";
    device.dataset.current = frame.dataset.n;
    const W = device.clientWidth || w;
    const instant = !old || how === "same" || kind === "none";
    let from = [0, 0];
    let away = [0, 1];
    if (!instant && kind === "slide" && how !== "fresh") {
      from = how === "back" ? [-W, 1] : [W, 1];
      away = how === "back" ? [W, 1] : [-W, 1];
    } else if (!instant) {
      from = [0, 0];
      away = [0, 1];
    }
    placeFrame(frame, from, false);
    device.append(frame);
    layoutPresent();
    frame.addEventListener(
      "load",
      () => {
        if (device.dataset.current !== frame.dataset.n) return;
        void frame.offsetWidth;
        placeFrame(frame, [0, 1], !instant);
        if (old) placeFrame(old, away, !instant);
        setTimeout(() => {
          for (const f of device.querySelectorAll("iframe")) {
            if (f.dataset.n === device.dataset.current) continue;
            keepKeys(f);
            f.remove();
          }
        }, instant ? 0 : 520);
      },
      { once: true },
    );
    frame.src = fileUrl(id, file, { clip: 1, step: stepAt, r: frame.dataset.rev });
    presentChanged();
  }

  function placeFrame(f, [x, o], animate) {
    f.style.transition = animate ? "transform 0.5s cubic-bezier(0.25, 0.8, 0.25, 1), opacity 0.4s ease-out" : "none";
    f.style.transform = `translateX(${x}px) scale(${f.dataset.s ?? 1})`;
    f.style.opacity = String(o);
  }

  /** The slide as large as the window lets it be. */
  function layoutPresent() {
    const node = page.querySelector(".present");
    if (!node) return;
    const [w, h] = size();
    const room = node.querySelector(".present-stage");
    const s = fitInto(room, w, h);
    const device = node.querySelector(".device");
    device.style.width = w * s + "px";
    device.style.height = h * s + "px";
    for (const f of device.querySelectorAll("iframe")) {
      f.dataset.s = String(s);
      f.style.transform = f.style.transform.replace(/scale\([^)]*\)/, `scale(${s})`) || `scale(${s})`;
    }
  }

  /** The presentation moved: its counter, the URL, and the speaker view. */
  function presentChanged() {
    const p = state.present;
    const node = page.querySelector(".present");
    const list = shown();
    const at = list.findIndex((s) => s.file === p.file);
    node.querySelector(".count").textContent = `${at + 1} / ${list.length}`;
    node.querySelector(".present-end").hidden = !p.end;
    node.querySelector(".blank").hidden = !p.black;
    const url = new URL(location.href);
    url.searchParams.set("present", String(numberOf(p.file)));
    url.searchParams.delete("s");
    history.replaceState(null, "", url);
    tellSpeaker();
    tellShell();
  }

  /** Tells the speaker view where the presentation is. */
  function tellSpeaker() {
    const p = state.present;
    if (p) channel?.postMessage({ type: "at", file: p.file, step: p.step, end: p.end, steps: state.steps, startedAt: p.startedAt });
  }

  function next() {
    const p = state.present;
    if (p.end) return;
    const list = shown();
    const at = list.findIndex((s) => s.file === p.file);
    if (p.step < (state.steps[p.file] ?? 0)) presentGo(p.file, p.step + 1, "forward");
    else if (at < list.length - 1) presentGo(list[at + 1].file, 0, "forward");
    else {
      p.end = true;
      presentChanged();
    }
  }

  function back() {
    const p = state.present;
    if (p.end) {
      p.end = false;
      return presentChanged();
    }
    const list = shown();
    const at = list.findIndex((s) => s.file === p.file);
    if (p.step > 0) presentGo(p.file, p.step - 1, "back");
    else if (at > 0) presentGo(list[at - 1].file, state.steps[list[at - 1].file] ?? 0, "back");
  }

  function presentKey(e) {
    const p = state.present;
    const list = shown();
    if (e.key === "Escape") {
      if (shell.on && (state.draft || state.active)) closeBubble();
      else if (state.picking) setPicking(false);
      else if (state.draft) {
        state.draft = null;
        renderPanel();
      } else closePresent();
    } else if (e.key === "c" || e.key === "C") setPicking(!state.picking);
    else if ((e.key === "s" || e.key === "S") && !EMBED) openSpeaker();
    else if (e.key === "b" || e.key === "B") {
      p.black = !p.black;
      presentChanged();
    } else if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) {
      if (e.shiftKey && e.key === " ") back();
      else next();
    } else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) back();
    else if (e.key === "Home") {
      p.end = false;
      presentGo(list[0].file, 0, "back");
    } else if (e.key === "End") {
      p.end = false;
      const last = list[list.length - 1];
      presentGo(last.file, state.steps[last.file] ?? 0, "forward");
    } else return;
    e.preventDefault();
  }

  function openSpeaker() {
    if (!state.present) return;
    state.present.startedAt ??= Date.now();
    window.open(`/d/${id}?speaker=1`, `tome-slides-speaker-${id}`, "width=1200,height=760");
    setTimeout(tellSpeaker, 600);
  }

  channel?.addEventListener("message", (e) => {
    const m = e.data;
    if (!state.present || !m) return;
    if (m.type === "hello") {
      state.present.startedAt ??= Date.now();
      tellSpeaker();
    } else if (m.type === "key") presentKey({ key: m.key, shiftKey: m.shift, preventDefault() {} });
    else if (m.type === "reset") {
      state.present.startedAt = Date.now();
      tellSpeaker();
    }
  });
  addEventListener("pagehide", () => channel?.postMessage({ type: "bye" }));

  // -- taking a comment on a slide --

  function iframes() {
    return [...page.querySelectorAll(".screen iframe, .device iframe")];
  }
  function setPicking(on) {
    state.picking = on;
    for (const f of iframes()) f.contentWindow?.postMessage({ tome: 1, type: "pick", on, ...probeLook() }, "*");
    stage.classList.toggle("picking", on);
    hint.hidden = !on || EMBED;
    hint.textContent = t("Click an element or drag over an area, then the next one. Esc to stop.");
    if (state.present && on) page.querySelector(".present-stage").append(hint);
    else stage.append(hint);
    renderBar();
  }

  /** Embedded: how the probe marks what is under the pointer (the host's colours). */
  function probeLook() {
    if (!EMBED) return {};
    const css = getComputedStyle(document.documentElement);
    return { embed: true, look: { line: css.getPropertyValue("--hover-line").trim(), wash: css.getPropertyValue("--sel-wash").trim() } };
  }

  // Embedded: the host hears `ready` once the slide shown drew (or after a few seconds).
  let toldReady = false;
  function maybeReady(late = false) {
    if (!EMBED || toldReady) return;
    if (!late && !slideOf(state.current)?.exists) return;
    toldReady = true;
    // After the next paint; a page drawn off screen paints no frame, so a timer too.
    let said = false;
    const go = () => {
      if (said) return;
      said = true;
      tell("ready", { boards: slides().length, hint: t("Click an element on the slide or drag over an area to say what to change; ← → for the other slides.") });
    };
    requestAnimationFrame(() => requestAnimationFrame(go));
    setTimeout(go, 120);
  }

  /** Embedded: a place's key (another place starts with an empty box). */
  const placeKey = (a) => `${a.slide}|${a.element?.path ?? a.rect.map((v) => Math.round(v)).join(",")}`;
  /** The slide itself, no place on it (said in a shell's reply box). */
  const isWhole = (a) => !a.element && !a.elements?.length && a.rect[2] >= size()[0] && a.rect[3] >= size()[1];
  /** Embedded: what a place is, in a person's words (`Button “Sign in”`, `Whole slide`, `Area`). */
  function placeName(a) {
    const [w, h] = size();
    if (isWhole(a)) return t("Whole slide");
    if (!a.element) return t("Area") + (a.elements?.length ? " · " + t("{n} elements", { n: a.elements.length }) : "");
    const tag = a.element.tag ?? "";
    if (["body", "html", "main"].includes(tag) || a.rect[2] * a.rect[3] >= 0.8 * w * h) return t("Whole slide");
    const kinds = [
      [["button"], t("Button")],
      [["a"], t("Link")],
      [["input", "textarea", "select"], t("Input")],
      [["img", "svg", "picture", "video", "canvas"], t("Image")],
      [["ul", "ol"], t("List")],
      [["p", "span", "label", "small", "strong", "em", "li"], t("Text")],
      [["h1", "h2", "h3", "h4", "h5", "h6"], t("Heading")],
    ];
    const kind = kinds.find(([tags]) => tags.includes(tag))?.[1] ?? t("Element");
    const words = String(a.element.text || a.element.label || "").replace(/\s+/g, " ").trim();
    if (!words) return kind;
    const short = words.length > 18 ? words.slice(0, 18) + "…" : words;
    return lang === "en" ? `${kind} “${short}”` : `${kind}「${short}」`;
  }
  /** Embedded: a comment as the host shows it (`commentsSent`). */
  const sentItem = (anchor, text) => ({ board: anchor ? slideLabel(anchor.slide) : state.deck.title, where: anchor ? placeName(anchor) : t("Whole deck"), text });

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
    if (shell.on) state.held = next.slide;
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
    const item = sentItem(anchor, text);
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

  /** The slide an iframe shows, from the message's source. */
  function frameOf(source) {
    return iframes().find((f) => f.contentWindow === source) ?? [...rail.querySelectorAll("iframe")].find((f) => f.contentWindow === source) ?? null;
  }

  addEventListener("message", (e) => {
    const m = e.data;
    if (!m || m.tome !== 1) return;
    const frame = frameOf(e.source);
    if (!frame) return;
    const inPresent = Boolean(frame.closest(".present"));
    const file = inPresent ? frame.dataset.file : (frame.closest(".thumb")?.dataset.file ?? state.current);
    if (!file) return;
    if (m.type === "ready") {
      if (Number.isFinite(m.steps) && state.steps[file] !== m.steps) {
        state.steps[file] = m.steps;
        if (file === state.current) renderMain(false);
        tellSpeaker();
      }
      if (inPresent) e.source.postMessage({ tome: 1, type: "present", on: true }, "*");
      if (state.picking && !frame.closest(".thumb")) e.source.postMessage({ tome: 1, type: "pick", on: true, ...probeLook() }, "*");
      if (!inPresent && !frame.closest(".thumb") && file === state.current) maybeReady();
    } else if (frame.closest(".thumb")) return;
    else if (m.type === "go" && typeof m.file === "string") {
      // A link to another slide: that slide.
      if (!slideOf(m.file)?.exists) return;
      if (state.present) presentGo(m.file, 0, "forward");
      else choose(m.file);
    } else if (m.type === "next" && inPresent) next();
    else if ((m.type === "pick" || m.type === "area") && state.picking && Array.isArray(m.rect)) {
      // Interacting stays on: the next place takes the one in hand, whose words are kept pending (none: it goes).
      const next = { slide: file, rect: m.rect, element: m.type === "pick" ? m.element : null, elements: m.type === "area" ? (m.elements ?? []) : [] };
      // Embedded, the box by the place takes it (presenting: the panel, as in the browser).
      if (EMBED && (shell.on || !state.present)) return void takePlace(next);
      void (async () => {
        await keepDraft();
        state.draft = next;
        state.active = null;
        // Narrow: the panel would cover the slide; the bubble is a sheet below it. Presenting: the panel holds it.
        page.classList.toggle("panel-open", Boolean(state.present) || !NARROW());
        layoutPresent();
        renderMarks();
        renderPanel();
        page.querySelector('.composer[data-key="new"] textarea')?.focus();
      })();
    } else if (m.type === "key") key({ key: m.key, shiftKey: m.shift, preventDefault() {}, target: document.body });
  });

  // -- the panel --

  /** What a place is, in words: the slide, then the element or the area. */
  function aboutHtml(a) {
    const n = numberOf(a.slide);
    const name = `<b>${esc(n ? t("Slide {n}", { n }) : a.slide)}</b>`;
    if (a.element) {
      const what = a.element.text ? `“${a.element.text.slice(0, 120)}”` : "";
      return `${name} · <span class="mono">${esc(a.element.tag ?? "")}</span> ${esc(what)}`;
    }
    if (isWhole(a)) return `${name} · ${esc(t("Whole slide"))}`;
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
      (x.anchor ? "" : `<span class="dim">${esc(t("Whole deck"))}</span>`) +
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

  /** What the bubble shows: the place in hand ({draft}), or the opened thread ({thread}); null: no bubble (presenting, or another slide shown). */
  function bubbleSubject() {
    if (state.present) return null;
    // In a shell on a phone there is one box, the shell's; the threads are the shell's everywhere.
    if (shell.on && phone.matches) return null;
    const x = state.draft || shell.on ? null : state.threads.find((th) => th.id === state.active && !th.resolved);
    const a = state.draft ?? x?.anchor;
    if (!a?.slide || a.slide !== state.current) return null;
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
          `<form class="pin-form" data-key="${esc(state.draftKey)}"><label title="${esc(slideLabel(s.a.slide))}">${esc(name)}</label>` +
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

  /** Puts the bubble beside its place (its pin, or the place in hand), inside the stage; out of sight: hidden. */
  function placeBubble() {
    const s = bubbleSubject();
    const layer = s ? stage.querySelector(".marks") : null;
    const target = !layer ? null : s.draft ? layer.querySelector(".spot.draft") : layer.querySelector(`.pin[data-thread="${CSS.escape(s.thread.id)}"]`);
    if (!target || !bubble.firstChild) return void (bubble.hidden = true);
    const r = target.getBoundingClientRect();
    const box = stage.getBoundingClientRect();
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
    if (shell.on) {
      const words = state.draftText.trim();
      Object.assign(state, { draft: null, draftKey: "", draftText: "" });
      if (!words) return;
      try {
        await act({ op: "new", anchor: before, text: words, send: false });
      } catch (e) {
        // Not saved: the words go back to their place, unless another took over since.
        if (!state.draft) Object.assign(state, { draft: before, draftKey: placeKey(before), draftText: words });
        console.error(e);
      }
      return;
    }
    // Embedded, the box by the place keeps its words for that place; nothing is kept pending.
    if (EMBED && !state.present) return void (state.draft = null);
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
          (bubbleOn(null) ? `<p class="dim writing">${esc(t("Writing next to it on the slide."))}</p>` : composer("new", t("What about this part? Ask, or say what to change.")))
        : composer("new", t("Ask about this deck, or say what to change."))) +
      `</div>` +
      (openThreads().length === 0 ? `<p class="dim empty-note">${esc(EMBED ? t("No comments yet. Click an element or drag over an area of a slide.") : t("No comments yet. Press Comment, then click the slide."))}</p>` : "") +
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
        if (send) tell("commentsSent", { items: [sentItem(anchor, text)] });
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
    const items = EMBED ? pending.sort(byQueue).slice(0, 20).map((x) => sentItem(x.anchor, lastOf(x).text)) : null;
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

  /** Shows a thread, and the slide it is on. */
  function show(threadId) {
    // The place in hand gives way: its words kept pending.
    if (state.draft) void keepDraft().then(() => (renderMarks(), renderPanel()));
    state.active = threadId;
    page.classList.add("panel-open");
    const x = state.threads.find((th) => th.id === threadId);
    const sl = x?.anchor ? slideOf(x.anchor.slide) : null;
    if (sl && state.present) {
      if (state.present.file !== sl.file) presentGo(sl.file, state.steps[sl.file] ?? 0, "fresh");
      layoutPresent();
    } else if (sl && sl.file !== state.current) choose(sl.file);
    if (NARROW() && bubbleSubject()) page.classList.remove("panel-open");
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
    state.touched.clear();
    state.changes = {};
    renderMarks();
    renderRail();
    renderBar();
  }

  const slideNumber = (file) => (numberOf(file) ? t("Slide {n}", { n: numberOf(file) }) : file);

  /** What `selected` says: the place in hand, the slide chosen, and always what the whole deck can be made into. */
  function shellSelected() {
    const file = state.draft?.slide ?? state.held;
    const sl = file ? slideOf(file) : null;
    const field = (label, value, mono = false) => ({ type: "field", label, value: String(value), mono });
    const sections = [];
    if (sl && state.draft) {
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
    if (sl) {
      const steps = state.steps[sl.file] ?? 0;
      sections.push({
        title: slideNumber(sl.file),
        note: sl.title ?? "",
        items: [
          field(t("File"), sl.file, true),
          field(t("Comes in"), { fade: t("Fade"), slide: t("Push in"), none: t("At once") }[transitionOf(sl)] ?? transitionOf(sl)),
          ...(steps ? [field(t("Steps"), steps)] : []),
          ...(sl.exists ? [] : [{ type: "text", tone: "bad", text: t("This slide's file is missing.") }]),
          ...(state.present ? [] : [{ type: "button", id: "present", label: t("Present from here"), disabled: !sl.exists }]),
        ],
      });
    }
    const made = (kind) => state.exports[kind];
    const button = (kind, label) => ({ type: "button", id: `export:${kind}`, label: made(kind)?.busy ? t("Exporting…") : label, disabled: Boolean(made(kind)?.busy) || !shown().length });
    sections.push({
      title: t("Whole deck"),
      items: [
        field(t("Slides"), slides().length),
        field(t("Size"), size().join(" × ")),
        ...(state.present || sl ? [] : [{ type: "button", id: "present-all", label: t("Present from the start"), disabled: !shown().length }]),
        button("pdf", t("Export PDF")),
        button("pptx", t("Export PowerPoint")),
        ...["pdf", "pptx"].flatMap((kind) => (made(kind)?.file ? [{ type: "text", tone: "dim", text: t("Saved to {file}", { file: made(kind).file }) }] : made(kind)?.error ? [{ type: "text", tone: "bad", text: t("Export failed: {detail}", { detail: made(kind).error }) }] : [])),
      ],
    });
    return { name: sl ? (state.draft ? placeName(state.draft) : slideNumber(sl.file)) : "", board: sl ? slideNumber(sl.file) : "", sections };
  }

  let shellDue = 0;
  function tellShell() {
    if (!shell.on || shellDue) return;
    shellDue = setTimeout(() => {
      shellDue = 0;
      const d = state.deck;
      const p = state.present;
      const list = p ? shown() : slides();
      const at = list.findIndex((s) => s.file === (p ? p.file : state.current)) + 1;
      const steps = p ? (state.steps[p.file] ?? 0) : 0;
      shell.tell("work", { kind: "slides", title: d.title, path: d.root, problems: d.problems ?? 0 });
      shell.tell("views", { items: [{ id: "one", label: t("One slide") }, { id: "present", label: t("Present") }], now: p ? "present" : "one" });
      shell.tell("tools", {
        items: [
          ...(list.length ? [{ type: "text", tone: "dim", text: `${at} / ${list.length}${steps ? ` · ${p.step} / ${steps}` : ""}` }] : []),
          // Presenting, a click goes on: pointing is asked for (the C key, or this).
          ...(p ? [{ type: "button", id: "point", label: state.picking ? t("Go on presenting") : t("Point at something"), title: "C", main: state.picking }] : []),
        ],
      });
      shell.tell("selected", shellSelected());
      shell.tell("threads", shell.threads(state.threads, { active: state.active, listening: state.listening, nameOf: (a) => (a ? { board: slideNumber(a.slide), where: placeName(a) } : { board: "", where: "" }) }));
      shell.tell("changes", {
        items: Object.entries(state.changes)
          .filter(([file]) => slideOf(file))
          .map(([file, c]) => {
            const notes = slideOf(file).notes ?? "";
            return { id: file, title: [slideNumber(file), slideOf(file).title].filter(Boolean).join(" · "), where: file, at: c.at, ...(notes !== c.notes ? { before: c.notes, after: notes } : {}), actions: [{ type: "button", id: `see:${file}`, label: t("Look at it"), look: true }] };
          })
          .sort((a, b) => cmp(b.at, a.at)),
        clear: { type: "button", id: "seen", label: t("Mark all as seen") },
      });
    }, 30);
  }

  /** A slide, in the view the person is in. */
  function goSlide(file) {
    if (!state.present) return void choose(file);
    if (slideOf(file)?.exists) presentGo(file, 0, "fresh");
  }
  async function shellExport(kind) {
    if (!["pdf", "pptx"].includes(kind) || state.exports[kind]?.busy) return;
    state.exports[kind] = { busy: true };
    tellShell();
    try {
      state.exports[kind] = { file: await makeExport(kind) };
    } catch (e) {
      state.exports[kind] = { error: e.message };
    }
    tellShell();
  }
  /** The shell's button took the keys: back to the slides. */
  const present = (file, fromStart) => {
    openPresent(file, fromStart);
    window.focus();
  };
  const shellAsks = {
    setView: (view) => {
      if (view === "present") return void (!state.present && present(state.current));
      closePresent();
      window.focus();
    },
    act: (name, value) => {
      const id = String(name);
      if (id === "present") present(state.draft?.slide ?? state.held ?? state.current);
      else if (id === "present-all") present(null, true);
      else if (id === "point" && state.present) {
        setPicking(!state.picking);
        window.focus();
      } else if (id === "seen") seen();
      else if (id.startsWith("see:")) goSlide(id.slice("see:".length));
      else if (id.startsWith("export:")) void shellExport(id.slice("export:".length));
    },
    say: async (text, { send = true } = {}) => {
      const [w, h] = size();
      const sl = slideOf(state.held);
      const anchor = state.draft ?? (sl ? { slide: sl.file, rect: [0, 0, w, h], element: null, elements: [] } : null);
      try {
        await act({ op: "new", anchor, text, send });
      } catch (e) {
        console.error(e);
        return false;
      }
      if (send) tell("commentsSent", { items: [sentItem(anchor, text)] });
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
      state.held = null;
      renderMarks();
      renderPanel();
    },
  };

  // -- the bar's buttons and the keys --

  changedButton.addEventListener("click", seen);
  toggle.addEventListener("click", () => page.classList.toggle("panel-open"));
  pickButton.addEventListener("click", () => setPicking(!state.picking));
  page.querySelector(".present-button").addEventListener("click", () => openPresent(state.current));
  /** The server makes the file in the deck's exports/; the page downloads it with a plain link. The file's path (null: the print dialog makes it). */
  async function makeExport(kind) {
    const res = await fetch("/api/export?" + q({ id, kind }), { method: "POST", headers: WRITE });
    const body = await res.json().catch(() => null);
    // No Chrome to make a PDF with: the print dialog makes one.
    if (body?.code === "NoChrome" && kind === "pdf") return void window.open(`/print/${id}?auto=1`, "_blank");
    if (!res.ok) throw new Error(body?.detail || `HTTP ${res.status}`);
    const a = Object.assign(document.createElement("a"), { href: body.download, download: body.file.split("/").pop() });
    document.body.append(a);
    a.click();
    a.remove();
    return body.file;
  }
  async function exportAs(b, kind, label) {
    if (b.disabled) return;
    b.disabled = true;
    b.textContent = t("Exporting…");
    try {
      const file = await makeExport(kind);
      if (file) b.title = t("Saved to {file}", { file });
    } catch (err) {
      b.title = t("Export failed: {detail}", { detail: err.message });
      b.dataset.failed = "1";
      setTimeout(() => delete b.dataset.failed, 4000);
    } finally {
      b.disabled = false;
      b.textContent = t(label);
    }
  }
  page.querySelector(".export").addEventListener("click", (e) => exportAs(e.currentTarget, "pdf", "Export PDF"));
  page.querySelector(".export-pptx").addEventListener("click", (e) => exportAs(e.currentTarget, "pptx", "Export PowerPoint"));
  page.querySelector(".path").addEventListener("click", async (e) => {
    const b = e.currentTarget;
    try {
      await navigator.clipboard.writeText(state.deck.root);
      b.dataset.copied = "1";
      b.textContent = t("Copied");
      setTimeout(() => {
        delete b.dataset.copied;
        b.textContent = state.deck.root;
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
      // Esc: the box first, else the host's; comments are always taken (no C).
      if (e.key === "Escape") {
        if (bubbleSubject() || (shell.on && (state.draft || state.active))) closeBubble();
        else tell("escapeUnhandled");
        return void e.preventDefault();
      }
      if (e.key === "c" || e.key === "C") return;
    }
    if (e.key === "p" || e.key === "P") {
      e.preventDefault();
      return openPresent(state.current, e.shiftKey);
    }
    if (e.key === "Escape") {
      if (bubbleSubject()) closeBubble();
      else if (state.picking) setPicking(false);
      else if (state.draft) {
        state.draft = null;
        renderMarks();
        renderPanel();
      }
      return;
    }
    if (e.key === "c" || e.key === "C") setPicking(!state.picking);
    else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) step(-1);
    else if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) step(1);
    else if (e.key === "Home") step(-1e6);
    else if (e.key === "End") step(1e6);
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
      renderRail();
      renderBar();
    } catch {
      // The server is away for a moment: what was last read stays.
    }
  }

  const asked = Number(params.get("s"));
  const first = slides()[clamp((Number.isInteger(asked) && asked > 0 ? asked : 1) - 1, 0, Math.max(0, slides().length - 1))];
  state.current = first?.file ?? null;
  if (shell.on && asked > 0) state.held = state.current;
  if (innerWidth >= 1200 && !EMBED) page.classList.add("panel-open");
  renderBar();
  renderRail();
  renderMain(true);
  renderPanel();
  if (EMBED) {
    setPicking(true);
    window.tomeEmbed = {
      setTheme: (theme) => {
        applyTheme(theme);
        setPicking(state.picking);
      },
      closeBubble: () => void closeBubble(),
      sendAll: () => void sendAll(),
      showPanel: (on) => {
        page.classList.toggle("panel-open", on ?? !page.classList.contains("panel-open"));
        layoutPresent();
      },
      fit: () => (state.present ? layoutPresent() : layoutMain()),
      closeFocus: () => void closePresent(),
      // A slide by its file or its number (from 1).
      focusBoard: (which) => {
        const sl = typeof which === "number" ? slides()[which - 1] : slideOf(which);
        if (!sl) return;
        if (state.present) {
          if (sl.exists) presentGo(sl.file, 0, "fresh");
        } else choose(sl.file);
      },
      ...(shell.on ? shellAsks : {}),
    };
    if (!slideOf(state.current)?.exists) maybeReady(true);
    setTimeout(() => maybeReady(true), 4000);
    // Back in sight: what changed meanwhile (the wait for the deck itself starts again by itself).
    document.addEventListener("visibilitychange", () => !document.hidden && loadComments());
  }
  const presented = Number(params.get("present"));
  if (Number.isInteger(presented) && presented > 0) openPresent(slides()[presented - 1]?.file ?? null);
  await loadComments();
  setInterval(() => document.visibilityState === "visible" && loadComments(), 1500);
  addEventListener("resize", placeBubble);
  // An agent that stops speaking of a comment for a while no longer shows as working on it.
  setInterval(() => {
    if (!state.threads.some((x) => stateOf(x) === "taken")) return;
    renderMarks();
    renderBar();
  }, 60000);

  // Follows the deck: slides something rewrote show at once, marked.
  await follow(id, state.deck, (r, before) => {
    const old = new Map(before.slides.map((s) => [s.file, s]));
    const resized = before.size.join() !== r.size.join();
    state.deck = r;
    for (const s of r.slides) {
      const o = old.get(s.file);
      if (!o || o.rev !== s.rev || o.notes !== s.notes || o.title !== s.title || resized) {
        state.changed.add(s.file);
        // Kept for the comments the agent answered there, also on the slide shown.
        state.touched.add(s.file);
        // What the notes said when the person last looked, however often they change.
        const first = state.changes[s.file];
        state.changes[s.file] = { at: new Date().toISOString(), notes: first ? first.notes : (o?.notes ?? "") };
      }
    }
    for (const f of [...state.changed]) if (!slideOf(f)) state.changed.delete(f);
    if (state.draft && !slideOf(state.draft.slide)) state.draft = null;
    if (!slideOf(state.current)) state.current = r.slides[0]?.file ?? null;
    if (state.held && !slideOf(state.held)) state.held = null;
    state.changed.delete(state.current);
    renderRail();
    renderMain(resized);
    renderBar();
    renderPanel();
    if (state.present) {
      const device = page.querySelector(".present .device");
      const frame = device?.querySelector(`iframe[data-n="${device.dataset.current}"]`);
      const sl = slideOf(state.present.file);
      if (!sl?.exists) closePresent();
      else if (frame?.dataset.rev !== rev(sl) || resized) presentGo(sl.file, state.present.step, "same");
    }
  });
}

// ---- the speaker view: the slide now, what comes next, the notes, the time ----

function showSpeaker(id, deck) {
  document.title = `${t("Speaker view")} · ${deck.title}`;
  root.innerHTML = `
    <div class="speaker">
      <header class="sp-bar">
        <b class="sp-time">00:00</b><button class="sp-reset">${esc(t("Reset"))}</button>
        <span class="grow"></span>
        <span class="sp-count dim"></span>
        <span class="grow"></span>
        <span class="sp-clock dim"></span>
      </header>
      <div class="sp-body">
        <section class="sp-now"><div class="sp-label">${esc(t("Now"))}</div><div class="sp-box"><div class="sp-device"></div></div></section>
        <section class="sp-side">
          <div class="sp-label">${esc(t("Next"))}</div><div class="sp-box small"><div class="sp-device"></div><div class="sp-the-end" hidden>${esc(t("The end"))}</div></div>
          <div class="sp-label">${esc(t("Speaker notes"))}</div><div class="sp-notes"></div>
        </section>
      </div>
      <div class="sp-wait">${esc(t("Waiting for the presentation…"))}</div>
    </div>`;
  const node = root.firstElementChild;
  const channel = "BroadcastChannel" in window ? new BroadcastChannel(`tome-slides-${id}`) : null;
  const at = { file: null, step: 0, end: false, steps: {}, startedAt: null };
  const slideOf = (file) => deck.slides.find((s) => s.file === file) ?? null;

  /** Puts a slide at a step into a box: a new frame only when the slide or its file changed. */
  function put(box, sl, stepAt) {
    const device = box.querySelector(".sp-device");
    if (!sl) {
      device.innerHTML = "";
      delete device.dataset.src;
      return;
    }
    const [w, h] = deck.size;
    const src = fileUrl(id, sl.file, { clip: 1, step: stepAt, r: `${sl.rev}-${deck.assets}` });
    const same = device.dataset.file === sl.file && device.dataset.rev === `${sl.rev}-${deck.assets}`;
    if (!same) {
      device.innerHTML = frameHtml(sl.title || sl.file);
      const f = device.firstElementChild;
      Object.assign(f.style, { width: w + "px", height: h + "px" });
      f.src = src;
      device.dataset.file = sl.file;
      device.dataset.rev = `${sl.rev}-${deck.assets}`;
    } else device.firstElementChild?.contentWindow?.postMessage({ tome: 1, type: "step", at: stepAt }, "*");
    device.dataset.step = String(stepAt);
    layout(box);
  }

  function layout(box) {
    const [w, h] = deck.size;
    const s = fitInto(box, w, h);
    const device = box.querySelector(".sp-device");
    Object.assign(device.style, { width: w * s + "px", height: h * s + "px" });
    const f = device.firstElementChild;
    if (f) f.style.transform = `scale(${s})`;
  }
  for (const box of node.querySelectorAll(".sp-box")) new ResizeObserver(() => layout(box)).observe(box);

  function render() {
    node.querySelector(".sp-wait").hidden = Boolean(at.file);
    if (!at.file) return;
    const list = deck.slides.filter((s) => s.exists);
    const i = list.findIndex((s) => s.file === at.file);
    const sl = slideOf(at.file);
    const n = at.steps[at.file] ?? 0;
    node.querySelector(".sp-count").textContent = `${i + 1} / ${list.length}` + (n ? ` · ${at.step} / ${n}` : "");
    const [now, nextBox] = node.querySelectorAll(".sp-box");
    put(now, at.end ? null : sl, at.step);
    let nextSlide = null;
    let nextStep = 0;
    if (!at.end && at.step < n) {
      nextSlide = sl;
      nextStep = at.step + 1;
    } else if (!at.end && i < list.length - 1) nextSlide = list[i + 1];
    put(nextBox, nextSlide, nextStep);
    node.querySelector(".sp-the-end").hidden = Boolean(nextSlide);
    const notes = node.querySelector(".sp-notes");
    notes.textContent = sl?.notes || t("No notes for this slide.");
    notes.classList.toggle("dim", !sl?.notes);
  }

  const two = (n) => String(n).padStart(2, "0");
  setInterval(() => {
    const d = new Date();
    node.querySelector(".sp-clock").textContent = `${two(d.getHours())}:${two(d.getMinutes())}`;
    if (at.startedAt) {
      const s = Math.max(0, Math.floor((Date.now() - at.startedAt) / 1000));
      node.querySelector(".sp-time").textContent = (s >= 3600 ? `${Math.floor(s / 3600)}:` : "") + `${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
    }
  }, 500);
  node.querySelector(".sp-reset").addEventListener("click", () => channel?.postMessage({ type: "reset" }));

  channel?.addEventListener("message", (e) => {
    const m = e.data;
    if (m?.type === "at") {
      Object.assign(at, { file: m.file, step: m.step, end: m.end, steps: m.steps ?? {}, startedAt: m.startedAt ?? at.startedAt });
      render();
    } else if (m?.type === "bye") {
      at.file = null;
      node.querySelector(".sp-wait").textContent = t("The presentation window is closed.");
      render();
    }
  });
  channel?.postMessage({ type: "hello" });

  const KEYS = ["ArrowRight", "ArrowDown", "PageDown", " ", "Enter", "ArrowLeft", "ArrowUp", "PageUp", "Backspace", "Home", "End", "b", "B"];
  const forward = (k, shift) => KEYS.includes(k) && (channel?.postMessage({ type: "key", key: k, shift }), true);
  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (forward(e.key, e.shiftKey)) e.preventDefault();
  });
  // Keys pressed while a slide in this window has the focus come as messages.
  addEventListener("message", (e) => {
    if (e.data?.tome === 1 && e.data.type === "key") forward(e.data.key, e.data.shift);
  });

  follow(id, deck, (r) => {
    deck = r;
    render();
  });
}

const m = location.pathname.match(/^\/d\/([0-9a-f]{16})\/?$/);
if (m) showDeck(m[1]);
else showList();
