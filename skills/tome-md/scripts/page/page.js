// The page: `/` lists the opened files, `/d/<id>` shows one. A file is
// shown as it reads, follows the file when something writes it (an agent's
// edit: what changed is marked), and takes comments: on selected text, or
// on the whole file. An agent that waits for them answers in the thread.
import { changedBlocks, locate, split } from "/doc.js";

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
  "Agent listening": "Agent 在等",
  "Agent not listening": "Agent 没在等",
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
  "Agent listening": "Agent 待機中",
  "Agent not listening": "Agent 不在",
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

const WRITE = { "content-type": "application/json", "x-tome-md": "1" };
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
            `<a class="list-row" href="/d/${esc(d.id)}"><b>${esc(d.name)}</b><span class="dim mono">${esc(d.file)}</span>` +
            (d.open ? `<span class="count">${esc(t("{n} open comments", { n: d.open }))}</span>` : "") +
            `</a>`,
        )
        .join("") +
      `</div>`;
  };
  await load();
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && load());
}

// ---- one file ----

async function showDoc(id) {
  let file;
  try {
    file = await api.doc(id);
  } catch (e) {
    root.innerHTML = `<div class="center"><div>${esc(t("The file could not be opened."))} ${esc(e.message)}</div><a href="/">${esc(t("All files"))}</a></div>`;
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
        <button class="primary sendall" disabled></button>
        <button class="toggle"></button>
      </header>
      <main><article class="doc"></article></main>
      <aside class="panel"></aside>
      <button class="float" hidden>${esc(t("Comment"))}</button>
    </div>`;
  const page = root.firstElementChild;
  const article = page.querySelector(".doc");
  const panel = page.querySelector(".panel");
  const float = page.querySelector(".float");
  const changedButton = page.querySelector(".changed");
  const toggle = page.querySelector(".toggle");
  const pill = page.querySelector(".agent-pill");
  const sendAllButton = page.querySelector(".sendall");

  /** What the page holds. `draft`: the anchor of the comment being written (null: the whole file); `editing`: the pending comment being rewritten. */
  const state = { text: file.text, rev: file.rev, blocks: [], changed: [], threads: [], listening: false, active: null, draft: null, editing: null, texts: {}, seen: "" };

  // -- the document --

  function renderDoc() {
    const { front, blocks } = split(state.text);
    state.blocks = blocks;
    article.innerHTML =
      (front !== null ? `<details class="front"><summary>${esc(t("Properties"))}</summary><pre>${esc(front)}</pre></details>` : "") +
      blocks.map((b, i) => `<section class="blk" data-i="${i}">${b.html}</section>`).join("");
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

  const blockText = (i) => article.querySelector(`.blk[data-i="${i}"]`)?.textContent ?? "";
  const openThreads = () => state.threads.filter((x) => !x.resolved);
  const inState = (st) => openThreads().filter((x) => stateOf(x) === st);

  /** Puts the marks on the blocks: what changed, where each open thread is, the one in hand. */
  function mark() {
    for (const s of article.querySelectorAll(".blk")) {
      s.classList.remove("changed", "active", "drafted");
      s.querySelector(".pins")?.remove();
    }
    const at = (i) => article.querySelector(`.blk[data-i="${i}"]`);
    for (const i of state.changed) at(i)?.classList.add("changed");
    for (const x of openThreads()) {
      const i = locate(state.blocks, x.anchor, blockText);
      const s = at(i);
      if (!s) continue;
      let pins = s.querySelector(".pins");
      if (!pins) s.prepend((pins = el(`<span class="pins"></span>`)));
      const look = { pending: " pending", answered: " replied" }[stateOf(x)] ?? "";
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
    pill.innerHTML = `<span class="dot" aria-hidden="true"></span>` + (state.listening ? esc(t("Agent listening")) : queued ? `<b>${esc(t("{n} queued", { n: queued }))}</b> · ${esc(t("Agent not listening"))}` : esc(t("Agent not listening")));
    const pending = inState("pending").length;
    sendAllButton.disabled = pending === 0;
    sendAllButton.innerHTML = `${esc(t("Send all"))} <span class="n">${pending}</span>` + (pending ? `<kbd>${esc(KEY.all)}</kbd>` : "");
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
      (x.anchor ? "" : `<span class="dim">${esc(t("Whole file"))}</span>`) +
      (editing ? `<span class="dim">${esc(t("Editing"))}</span>` : "") +
      `<span class="right">${right}</span></div>` +
      (x.anchor ? `<blockquote>${esc(x.anchor.quote.slice(0, 200))}</blockquote>` : "") +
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
        ? `<blockquote>${esc(state.draft.quote.slice(0, 300))}<button class="drop" title="${esc(t("Drop the selection"))}">×</button></blockquote>` + composer("new", t("What about this part? Ask, or say what to change."))
        : composer("new", t("Ask about this file, or say what to change."))) +
      `</div>` +
      (openThreads().length === 0 ? `<p class="dim empty">${esc(t("No comments yet. Select some text to comment on it."))}</p>` : "") +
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

  /** Shows a thread, and brings what it is about into view. */
  function show(threadId) {
    state.active = threadId;
    page.classList.add("panel-open");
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
  });
  sendAllButton.addEventListener("click", () => sendAll());
  // Send all, from anywhere on the page.
  document.addEventListener("keydown", (e) => {
    if (keyAction(e) !== "all" || e.target.closest?.(".composer")) return;
    e.preventDefault();
    sendAll();
  });
  article.addEventListener("click", (e) => {
    const pin = e.target.closest(".pin");
    if (pin) show(pin.dataset.thread);
  });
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
    if (!a || !b || !article.contains(a) || !quote) return null;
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
  const settled = () => {
    selecting = false;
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
    state.draft = anchor;
    state.active = null;
    getSelection().removeAllRanges();
    page.classList.add("panel-open");
    mark();
    renderPanel();
    panel.querySelector('.composer[data-key="new"] textarea')?.focus();
  });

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
      mark();
      renderPanel();
    } catch {
      // The server is away for a moment: what was last read stays.
    }
  }

  renderDoc();
  renderPanel();
  if (innerWidth >= 900) page.classList.add("panel-open");
  await loadComments();
  setInterval(() => document.visibilityState === "visible" && loadComments(), 1500);

  // Follows the file: what something else wrote shows, the new and rewritten blocks marked.
  for (;;) {
    try {
      const r = await api.wait(id, state.rev);
      if (r.rev === null) {
        root.innerHTML = `<div class="center"><div>${esc(t("This file was removed."))}</div><a href="/">${esc(t("All files"))}</a></div>`;
        return;
      }
      if (r.rev === state.rev) continue;
      const before = state.blocks;
      const y = scrollY;
      state.rev = r.rev;
      state.text = r.text;
      state.draft = null;
      renderDoc();
      state.changed = changedBlocks(before, state.blocks);
      mark();
      renderPanel();
      scrollTo(0, y);
    } catch {
      await sleep(2000);
    }
  }
}

const m = location.pathname.match(/^\/d\/([0-9a-f]{16})\/?$/);
if (m) showDoc(m[1]);
else showList();
