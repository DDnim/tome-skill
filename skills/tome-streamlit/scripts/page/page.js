// The page: `/` lists the opened apps, `/d/<id>` shows one: the running app
// (it works as it does anywhere: widgets, reruns) with the comments beside
// it. Comment (or C) picks a part of the app: an element, with Alt the block
// around it, or an area dragged over. The comment names that part and the
// line of code that made it; an agent that waits for comments answers in the
// thread and changes the code, and the app reruns at once.

// ---- words ----

const zh = {
  "Streamlit apps": "Streamlit 应用",
  "No app is open. An agent opens one with the tome-streamlit skill.": "还没有打开的应用。让 agent 用 tome-streamlit skill 打开一个。",
  "{n} open comments": "{n} 条未解决的评论",
  "All apps": "全部应用",
  "The app could not be opened.": "应用打不开。",
  "Comment": "评论",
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
  "Click a part of the app, or drag over an area. Alt: the block around it. Esc to stop.": "点应用的一部分，或者拖出一块区域。按住 Alt：外面那一块。Esc 退出。",
  "An agent is listening. What you send goes to it now.": "Agent 在等。发出的评论马上交给它。",
  "No agent is listening. What you send waits in line, and it takes them in order next time.": "Agent 没在等。发出的评论先排队，它下次来取时按顺序一起拿走。",
  "Agent listening": "Agent 在等",
  "Agent not listening": "Agent 没在等",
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
};
const ja = {
  "Streamlit apps": "Streamlit アプリ",
  "No app is open. An agent opens one with the tome-streamlit skill.": "開いているアプリはありません。agent が tome-streamlit skill で開きます。",
  "{n} open comments": "未解決のコメント {n} 件",
  "All apps": "すべてのアプリ",
  "The app could not be opened.": "アプリを開けません。",
  "Comment": "コメント",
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
  "Click a part of the app, or drag over an area. Alt: the block around it. Esc to stop.": "アプリの一部をクリックするか、範囲をドラッグ。Alt：その外側のブロック。Esc でやめる。",
  "An agent is listening. What you send goes to it now.": "Agent が待っています。送ったコメントはすぐに届きます。",
  "No agent is listening. What you send waits in line, and it takes them in order next time.": "待っている Agent はいません。送ったコメントは送信待ちになり、次に来たとき順番にまとめて届きます。",
  "Agent listening": "Agent 待機中",
  "Agent not listening": "Agent 不在",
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
};
export const tables = { zh, ja };
const language = navigator.language || "en";
const lang = language.startsWith("zh") ? "zh" : language.startsWith("ja") ? "ja" : "en";
function t(text, values = {}) {
  let out = tables[lang]?.[text] ?? text;
  for (const [k, v] of Object.entries(values)) out = out.replace(`{${k}}`, String(v));
  return out;
}

// ---- the server ----

const WRITE = { "content-type": "application/json", "x-tome-streamlit": "1" };
async function call(url, init) {
  const res = await fetch(url, init);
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
  comments: (id) => call("/api/comments?" + q({ id })),
  comment: (id, body) => call("/api/comments?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
};

// ---- small things ----

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const root = document.getElementById("root");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const typing = (e) => e.target.closest?.("input, textarea, select, [contenteditable]");
const base = (file) => String(file ?? "").split("/").pop();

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
    root.innerHTML = `<div class="center"><div>${esc(t("The app could not be opened."))} ${esc(e.message)}</div><a href="/">${esc(t("All apps"))}</a></div>`;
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
        <button class="pick">${esc(t("Comment"))}<kbd>C</kbd></button>
        <span class="agent-pill"></span>
        <button class="primary sendall" disabled></button>
        <button class="toggle"></button>
      </header>
      <div class="body">
        <div class="stage"><div class="device"><iframe title="${esc(app.title)}"></iframe></div><div class="down" hidden></div><div class="hint" hidden></div></div>
        <aside class="panel"></aside>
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

  /** `draft`: the place of the comment being written (null: the whole app); `editing`: the pending comment being rewritten; `sources`: a part's line of code, by its path. */
  const state = { app, width: "full", picking: false, threads: [], listening: false, active: null, draft: null, editing: null, texts: {}, seen: "", sources: {} };
  const openThreads = () => state.threads.filter((x) => !x.resolved);
  const inState = (st) => openThreads().filter((x) => stateOf(x) === st);
  const toApp = (msg) => frame.contentWindow?.postMessage({ tome: 1, ...msg }, appOrigin);

  function load() {
    frame.src = `${appOrigin}${app.path}`;
  }

  // -- the bar --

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
    pill.className = "agent-pill" + (state.listening ? " on" : queued ? " queued" : "");
    pill.innerHTML = `<span class="dot" aria-hidden="true"></span>` + (state.listening ? esc(t("Agent listening")) : queued ? `<b>${esc(t("{n} queued", { n: queued }))}</b> · ${esc(t("Agent not listening"))}` : esc(t("Agent not listening")));
    const pending = inState("pending").length;
    sendAllButton.disabled = pending === 0;
    sendAllButton.innerHTML = `${esc(t("Send all"))} <span class="n">${pending}</span>` + (pending ? `<kbd>${esc(KEY.all)}</kbd>` : "");
  }

  function layout() {
    const w = WIDTHS.find((x) => x.key === state.width)?.w ?? null;
    device.classList.toggle("sized", w !== null);
    device.style.width = w ? `${w}px` : "";
  }

  function renderDown() {
    const gone = !state.app.ready && !state.app.running;
    down.hidden = !gone;
    if (gone) down.innerHTML = `<p>${esc(t("The app is not running. Ask the agent to open it again."))}</p>` + (state.app.log ? `<p class="dim">${esc(t("Its last output:"))}</p><pre>${esc(state.app.log)}</pre>` : "");
  }

  // -- the pins, in the app --

  const placeOf = (a) => a?.element ?? a?.elements?.[0] ?? null;
  function sendMarks() {
    const marks = [];
    for (const x of openThreads()) {
      const e = placeOf(x.anchor);
      if (e?.path) marks.push({ n: x.n, kind: e.kind, path: e.path, on: x.id === state.active, look: { pending: "pending", answered: "replied" }[stateOf(x)] ?? null });
    }
    const active = state.threads.find((x) => x.id === state.active);
    const spot = placeOf(state.draft) ?? placeOf(active?.anchor);
    toApp({ type: "marks", marks, spot: spot?.path ? { kind: spot.kind, path: spot.path } : null });
  }

  // -- taking a comment --

  function setPicking(on) {
    state.picking = on;
    stage.classList.toggle("picking", on);
    toApp({ type: "pick", on });
    hint.hidden = !on;
    hint.textContent = t("Click a part of the app, or drag over an area. Alt: the block around it. Esc to stop.");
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
      if (state.picking) toApp({ type: "pick", on: true });
      sendMarks();
    } else if ((m.type === "pick" || m.type === "area") && state.picking) {
      state.draft = { element: m.type === "pick" ? m.element : null, elements: m.type === "area" ? (m.elements ?? []) : [], rect: m.rect, width: m.width };
      if (state.draft.element === null && state.draft.elements.length === 0) state.draft.element = null;
      state.active = null;
      setPicking(false);
      page.classList.add("panel-open");
      sendMarks();
      renderPanel();
      lookUp(placeOf(state.draft));
      panel.querySelector('.composer[data-key="new"] textarea')?.focus();
    } else if (m.type === "show") {
      const x = openThreads().find((th) => th.n === m.n);
      if (x) show(x.id);
    } else if (m.type === "key") key({ key: m.key, preventDefault() {}, target: document.body });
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
      pending: `<span class="chip pending">${esc(t("Pending"))}</span>`,
      queued: `<span class="chip queued">${CLOCK_ICON}${esc(t("Queued"))}</span>`,
      taken: `<span class="chip got">${CHECK_ICON}${esc(t("Agent got it"))}</span><span class="meta">${esc(clock(x.taken))}</span>`,
      answered: `<span class="chip replied">${esc(t("Agent replied"))}</span>`,
    }[st];
    const right = st === "queued" ? `<button class="link unsend">${esc(t("Withdraw"))}</button>` : st === "pending" ? "" : `<button class="link resolve">${esc(t("Resolve"))}</button>`;
    const messages = editing ? x.messages.slice(0, -1) : x.messages;
    return (
      `<div class="thread ${st}${on ? " on" : ""}" data-thread="${esc(x.id)}">` +
      `<div class="thread-head"><span class="pin static${{ pending: " pending", answered: " replied" }[st] ?? ""}">${x.n}</span>${chip}` +
      (x.anchor ? "" : `<span class="dim">${esc(t("Whole app"))}</span>`) +
      (editing ? `<span class="dim">${esc(t("Editing"))}</span>` : "") +
      `<span class="right">${right}</span></div>` +
      (x.anchor ? `<div class="about">${aboutHtml(x.anchor)}</div>` : "") +
      messages.map((m) => `<div class="message ${esc(m.from)}"><i>${esc(m.from === "agent" ? t("Agent") : t("You"))}</i><div>${esc(m.text)}</div></div>`).join("") +
      (editing
        ? `<div class="composer" data-key="edit:${esc(x.id)}"><textarea rows="3">${esc(state.texts["edit:" + x.id] ?? lastOf(x).text)}</textarea>` +
          `<div class="actions"><button class="cancel">${esc(t("Cancel"))} <kbd>esc</kbd></button><button class="primary save">${esc(t("Save"))} <kbd>${esc(KEY.send)}</kbd></button></div></div>`
        : st === "pending"
          ? `<div class="acts"><button class="link edit">${esc(t("Edit"))}</button><button class="link drop-it">${esc(t("Delete"))}</button><span class="grow"></span><button class="small send">${esc(t("Send this one"))}</button></div>`
          : on
            ? composer("reply:" + x.id, t("Reply"))
            : "") +
      `</div>`
    );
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
        ? `<div class="batch" data-batch="${esc(batch)}"><div class="batch-head"><span>${esc(t("Sent together: {n} · {time}", { n: group.length, time: clock(group[0].sent) }))}</span><span class="grow"></span><button class="link unsend-all">${esc(t("Withdraw all"))}</button></div>${group.map(card).join("")}</div>`
        : group.map(card).join("");
      i = j;
    }
    panel.innerHTML =
      `<div class="agent-line${state.listening ? " on" : ""}"><span class="dot" aria-hidden="true"></span><span>${esc(state.listening ? t("An agent is listening. What you send goes to it now.") : t("No agent is listening. What you send waits in line, and it takes them in order next time."))}</span></div>` +
      `<div class="new">` +
      (state.draft
        ? `<div class="about">${aboutHtml(state.draft)}<button class="drop" title="${esc(t("Drop this place"))}">×</button></div>` + composer("new", t("What about this part? Ask, or say what to change."))
        : composer("new", t("Ask about this app, or say what to change."))) +
      `</div>` +
      (openThreads().length === 0 ? `<p class="dim empty">${esc(t("No comments yet. Press Comment, then click a part of the app."))}</p>` : "") +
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
      } else await act({ op: "say", id: key.slice("reply:".length), text, send });
      if (how === "all") await sendAll();
    } catch (e) {
      state.texts[key] = text;
      console.error(e);
      renderPanel();
    }
    sendMarks();
  }

  async function sendAll() {
    if (inState("pending").length) await act({ op: "send-all" });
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
    state.active = threadId;
    page.classList.add("panel-open");
    const e = placeOf(state.threads.find((th) => th.id === threadId)?.anchor);
    if (e?.path) toApp({ type: "reveal", kind: e.kind, path: e.path });
    sendMarks();
    renderPanel();
    renderBar();
    panel.querySelector(".thread.on")?.scrollIntoView({ block: "nearest" });
  }

  panel.addEventListener("input", (e) => {
    const key = e.target.closest(".composer")?.dataset.key;
    if (key) state.texts[key] = e.target.value;
  });
  panel.addEventListener("keydown", (e) => {
    const key = e.target.closest(".composer")?.dataset.key;
    if (!key) return;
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
      sendMarks();
      return void renderPanel();
    }
    if (e.target.closest(".resolve")) return void act({ op: "resolve", id: thread }).then(sendMarks);
    if (e.target.closest(".send")) return void act({ op: "send", id: thread }).then(sendMarks);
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
  });
  sendAllButton.addEventListener("click", () => sendAll());

  // -- the bar's buttons and the keys --

  toggle.addEventListener("click", () => page.classList.toggle("panel-open"));
  pickButton.addEventListener("click", () => setPicking(!state.picking));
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
    if (e.key === "Escape") {
      if (state.picking) setPicking(false);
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
    } catch {
      // The server is away for a moment.
    }
  }

  layout();
  renderBar();
  renderDown();
  renderPanel();
  if (innerWidth >= 1100) page.classList.add("panel-open");
  load();
  await loadComments();
  setInterval(() => document.visibilityState === "visible" && loadComments(), 1500);
  setInterval(() => document.visibilityState === "visible" && loadApp(), 3000);
}

const m = location.pathname.match(/^\/d\/([0-9a-f]{16})\/?$/);
if (m) showApp(m[1]);
else showList();
