// The shell every skill brings (docs/EMBED.md, sections 9–13): the toolbar,
// the reply box and the right column around a skill's page, in a browser or
// on a phone. It draws what the page tells it and knows no skill: nothing
// here may ask which kind of work it shows (`kind` only picks the icon).
// Served at /__tome/shell.js; every skill has a copy (scripts/sync-shared.mjs).

// ---- words ----

const zh = {
  "Selected": "选中",
  "Comments": "交互",
  "Changes": "改动",
  "Use": "用",
  "Point": "指",
  "Hide the right column": "收起右栏",
  "More": "更多",
  "Close": "关闭",
  "Zoom in": "放大",
  "Zoom out": "缩小",
  "Fit": "适应窗口",
  "Copy path": "复制路径",
  "Copied": "已复制",
  "Everything open": "全部打开的",
  "The page as before": "以前的样子",
  "{n} problems in the files": "文件里有 {n} 个问题",
  "Opening…": "正在打开…",
  "The page's server does not answer.": "页面的服务没有回应。",
  "Say what to change, or click a place on the work": "说要改什么，或者在作品上点一处",
  "Say how to change it": "对着它说要改什么",
  "Send": "发",
  "Keep": "加入待发",
  "Send all {n}": "一起发 {n} 条",
  "Let go of it": "不指它了",
  "It was not saved. Try again.": "没有存上，再试一次。",
  "Agent working": "在改",
  "{n} done": "改好了 {n} 处",
  "have a look": "等你看",
  "{n} queued": "排队 {n}",
  "the agent takes them in order": "agent 会按顺序来拿",
  "no agent is here yet; they wait in line": "现在没有 agent 在，先排着",
  "Agent took {n}": "agent 拿走了 {n} 条",
  "Nothing waiting": "没有在等的",
  "Done, have a look": "改好了，等你看",
  "The agent has it": "agent 拿走了",
  "Queued": "排队",
  "Kept, not sent": "待发",
  "Whole work": "整个作品",
  "Fine": "可以",
  "Reply": "回复",
  "Reply, or say what is still off": "回复，或者说还差什么",
  "Add a word; the agent hears it at its next step": "补一句，agent 下一步就会看到",
  "Withdraw": "收回",
  "Edit": "改",
  "Delete": "删掉",
  "Save": "保存",
  "Nothing is chosen. Click a place on the work.": "还没选东西。在作品上点一处。",
  "No comments yet. Click a place on the work and say what to change.": "还没有。在作品上点一处，说要改什么。",
  "Nothing changed since you opened it.": "打开之后还没有改动。",
};
const ja = {
  "Selected": "選択中",
  "Comments": "やり取り",
  "Changes": "変更",
  "Use": "使う",
  "Point": "指す",
  "Hide the right column": "右の列をしまう",
  "More": "その他",
  "Close": "閉じる",
  "Zoom in": "拡大",
  "Zoom out": "縮小",
  "Fit": "全体を表示",
  "Copy path": "パスをコピー",
  "Copied": "コピーしました",
  "Everything open": "開いているもの一覧",
  "The page as before": "以前の表示",
  "{n} problems in the files": "ファイルに問題が {n} 件",
  "Opening…": "開いています…",
  "The page's server does not answer.": "ページのサーバーが応答しません。",
  "Say what to change, or click a place on the work": "どう変えるかを書くか、作品の上をクリック",
  "Say how to change it": "ここをどう変えるかを書く",
  "Send": "送信",
  "Keep": "保留に追加",
  "Send all {n}": "{n} 件まとめて送信",
  "Let go of it": "指すのをやめる",
  "It was not saved. Try again.": "保存できませんでした。もう一度お試しください。",
  "Agent working": "作業中",
  "{n} done": "{n} 件できました",
  "have a look": "確認してください",
  "{n} queued": "送信待ち {n}",
  "the agent takes them in order": "agent が順番に受け取ります",
  "no agent is here yet; they wait in line": "いまは agent がいないので、順番待ちです",
  "Agent took {n}": "agent が {n} 件受け取りました",
  "Nothing waiting": "待っているものはありません",
  "Done, have a look": "できたので確認",
  "The agent has it": "agent が受け取りました",
  "Queued": "送信待ち",
  "Kept, not sent": "保留中",
  "Whole work": "作品全体",
  "Fine": "これで OK",
  "Reply": "返信",
  "Reply, or say what is still off": "返信するか、まだ違うところを書く",
  "Add a word; the agent hears it at its next step": "ひとこと足すと、agent の次の手順で届きます",
  "Withdraw": "取り消す",
  "Edit": "編集",
  "Delete": "削除",
  "Save": "保存",
  "Nothing is chosen. Click a place on the work.": "何も選んでいません。作品の上をクリックしてください。",
  "No comments yet. Click a place on the work and say what to change.": "まだありません。作品の上をクリックして、どう変えるかを書いてください。",
  "Nothing changed since you opened it.": "開いてからの変更はありません。",
};
const tables = { zh, ja };
const language = navigator.language || "en";
const lang = language.startsWith("zh") ? "zh" : language.startsWith("ja") ? "ja" : "en";
document.documentElement.lang = lang;
function t(text, values = {}) {
  let out = tables[lang]?.[text] ?? text;
  for (const [k, v] of Object.entries(values)) out = out.replace(`{${k}}`, String(v));
  return out;
}

// ---- small things ----

/** Any text of the page's, safe in HTML and no longer than it may be: what the page tells may come from a game's or a board's own code. */
const esc = (s, max = 400) => String(s ?? "").slice(0, max).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const some = (v, max) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object").slice(0, max) : []);
const num = (v, or = 0) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : or);
const svg = (d) => `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  use: svg('<path d="M5 8V4a1 1 0 012 0v3V3a1 1 0 012 0v4V4a1 1 0 012 0v5c0 3-1.500 4.500-3.500 4.500S5 12.500 3.500 10L5 8z"/>'),
  point: svg('<path d="M4 2.500l8.500 5-4 1-1.800 4z"/>'),
  wide: svg('<path d="M9.500 2.500h4v4M6.500 13.500h-4v-4M13.500 2.500L9 7M2.500 13.500L7 9"/>'),
  more: svg('<path d="M3.500 8h.01M8 8h.01M12.500 8h.01" stroke-width="2.200"/>'),
  up: svg('<path d="M8 13V3M4 7l4-4 4 4"/>'),
  x: svg('<path d="M4.500 4.500l7 7M11.500 4.500l-7 7"/>'),
  plus: svg('<path d="M8 3.500v9M3.500 8h9"/>'),
  minus: svg('<path d="M3.500 8h9"/>'),
};
const KINDS = {
  design: '<rect x="2" y="3" width="8" height="8" rx="1"/><path d="M12 6h2v8H6v-1"/>',
  slides: '<rect x="2" y="4" width="12" height="8" rx="1"/><path d="M4 2h8M4 14h8"/>',
  md: '<path d="M4 2h5l3 3v9H4zM6 8h4M6 11h4"/>',
  board: '<path d="M2 12c2-6 4 2 6-3s3-5 6-5M11 13l3-3"/>',
  sheet: '<rect x="2" y="3" width="12" height="10" rx="1"/><path d="M2 6.500h12M2 10h12M6 3v10"/>',
  pipeline: '<rect x="1.500" y="6" width="4" height="4" rx="1"/><rect x="10.500" y="2" width="4" height="4" rx="1"/><rect x="10.500" y="10" width="4" height="4" rx="1"/><path d="M5.500 8H8M8 4v8M8 4h2.500M8 12h2.500"/>',
  etl: '<ellipse cx="8" cy="4" rx="5" ry="2"/><path d="M3 4v8c0 1 2 2 5 2s5-1 5-2V4M3 8c0 1 2 2 5 2s5-1 5-2"/>',
  streamlit: '<path d="M3 4h10M3 8h10M3 12h10"/>',
  video: '<rect x="2" y="3" width="12" height="10" rx="1.500"/><path d="M7 6l3 2-3 2z"/>',
  game: '<rect x="1.500" y="5" width="13" height="7" rx="3.500"/><path d="M4.500 8.500h2M5.500 7.500v2M10.500 8h.01M12 9.200h.01"/>',
  project: '<circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="1.500"/>',
  feed: '<path d="M3 3a10 10 0 0110 10M3 7a6 6 0 016 6M3.500 12.500h.01"/>',
};
const kindIcon = (k) => svg(Object.hasOwn(KINDS, k) ? KINDS[k] : '<path d="M8 4C6 2.500 4 2.500 2 3v10c2-.500 4-.500 6 1 2-1.500 4-1.500 6-1V3c-2-.500-4-.500-6 1zM8 4v10"/>');
const MARKS = ["run", "wait", "bad", "ok", "idle"];
const mark = (k) => (MARKS.includes(k) ? `<i class="mk ${k}"></i>` : "");
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const KEY = MAC ? { keep: "⌥↵", all: "⇧⌘↵" } : { keep: "Alt+↵", all: "Ctrl+Shift+↵" };
const composing = (e) => e.isComposing || e.keyCode === 229;
const clock = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "");

// ---- the frame ----

const root = document.getElementById("shell");
root.innerHTML = `
  <main class="pan mid">
    <header class="bar">
      <span class="kind"></span><b class="title cut"></b><span class="problems"></span>
      <span class="seg views" role="tablist" hidden></span>
      <span class="grow"></span>
      <span class="tools"></span>
      <span class="seg mode" title="C" hidden><button data-mode="use">${ICON.use}<span>${esc(t("Use"))}</span></button><button data-mode="point">${ICON.point}<span>${esc(t("Point"))}</span></button></span>
      <span class="zoom" hidden><button class="icon" data-zoom="0.8" title="${esc(t("Zoom out"))}" aria-label="${esc(t("Zoom out"))}">${ICON.minus}</button><button class="now" data-zoom="fit" title="${esc(t("Fit"))}"></button><button class="icon" data-zoom="1.25" title="${esc(t("Zoom in"))}" aria-label="${esc(t("Zoom in"))}">${ICON.plus}</button></span>
      <button class="icon widen" title="${esc(t("Hide the right column"))}" aria-label="${esc(t("Hide the right column"))}">${ICON.wide}</button>
      <button class="icon more" title="${esc(t("More"))}" aria-label="${esc(t("More"))}">${ICON.more}</button>
    </header>
    <div class="work"><div class="veil">${esc(t("Opening…"))}</div><div class="lost" role="alert" hidden>${esc(t("The page's server does not answer."))}</div></div>
    <footer class="foot">
      <div class="stat"><span class="stat-now cut" style="display:flex;align-items:center;gap:8px"></span><span class="grow"></span><button class="btn open-side"></button><button class="btn main all" hidden></button></div>
      <div class="say"><span class="ref" hidden><span class="cut"></span><button title="${esc(t("Let go of it"))}" aria-label="${esc(t("Let go of it"))}">${ICON.x}</button></span><textarea rows="1"></textarea><button class="btn keep" hidden>${esc(t("Keep"))} <kbd>${KEY.keep}</kbd></button><button class="send" title="${esc(t("Send"))}" aria-label="${esc(t("Send"))}">${ICON.up}</button></div>
    </footer>
  </main>
  <aside class="pan side" hidden>
    <nav class="tabs" role="tablist"></nav>
    <div class="pane"></div>
  </aside>`;
const $ = (sel) => root.querySelector(sel);
const pane = $(".pane");
const box = $(".say textarea");

/** What the page told last, by type; and what the person has in hand here. */
const told = {};
const hand = { tab: null, threads: {}, editing: null, open: null, failed: false, sliding: null };
let frame = null;
const page = () => frame?.contentWindow?.tomeEmbed ?? {};
/** Asks the page for something it may not have; what it gives (a promise or nothing). */
function ask(method, ...args) {
  try {
    const p = page();
    return typeof p[method] === "function" ? p[method](...args) : undefined;
  } catch (e) {
    console.error(e);
    return undefined;
  }
}

// ---- drawing ----

/** One control of the contract's seven; an unknown one draws nothing. */
function control(c) {
  const id = esc(c.id, 200);
  switch (c.type) {
    case "text":
      return `<p class="text ${["dim", "wait", "bad"].includes(c.tone) ? c.tone : ""}">${esc(c.text, 2000)}</p>`;
    case "field":
      return `<div class="field"><span>${esc(c.label, 60)}</span><b class="${c.mono ? "mono" : ""}">${esc(c.value, 1000)}</b></div>`;
    case "button":
      return `<button class="btn${c.main ? " main" : ""}" data-act="${id}"${c.look ? " data-look" : ""} title="${esc(c.title)}"${c.disabled ? " disabled" : ""}>${esc(c.label, 60)}</button>`;
    case "choice": {
      const options = some(c.options, 60);
      const label = c.label ? `<span class="dim">${esc(c.label, 60)}</span>` : "";
      // Few and short: side by side; else a menu.
      const seg = options.length <= 4 && options.every((o) => String(o.label ?? "").length <= 12);
      return seg
        ? `<span class="pick">${label}<span class="seg">${options.map((o) => `<button data-act="${id}" data-value="${esc(o.id)}" class="${o.id === c.now ? "on" : ""}">${esc(o.label, 60)}</button>`).join("")}</span></span>`
        : `<label class="pick">${label}<select data-act="${id}">${options.map((o) => `<option value="${esc(o.id)}"${o.id === c.now ? " selected" : ""}>${esc(o.label, 80)}</option>`).join("")}</select></label>`;
    }
    case "slider": {
      const moved = c.was !== undefined && c.was !== null && num(c.was) !== num(c.value);
      return (
        `<div class="slide${moved ? " moved" : ""}" data-slide="${id}"><div class="top"><span class="grow cut">${esc(c.label, 80)}</span>${moved ? `<small>${esc(c.was, 20)} →</small>` : ""}<b>${esc(c.value, 20)}</b><small>${esc(c.unit, 20)}</small></div>` +
        `<input type="range" data-act="${id}" aria-label="${esc(c.label, 80)}" min="${num(c.min)}" max="${num(c.max, 1)}" step="${num(c.step) > 0 ? num(c.step) : "any"}" value="${num(c.value)}">${c.note ? `<div class="note">${esc(c.note)}</div>` : ""}</div>`
      );
    }
    case "list":
      return `<div class="list">${some(c.items, 200).map((i) => `<button data-act="${id}" data-value="${esc(i.id)}" class="${i.now ? "on" : ""}">${mark(i.mark)}<span class="cut">${esc(i.label, 120)}</span>${i.note ? `<small>${esc(i.note, 40)}</small>` : ""}</button>`).join("")}</div>`;
    case "code":
      return `<div class="code">${esc(c.text, 4000)}</div>`;
    default:
      return "";
  }
}
/** Controls one after another; buttons beside each other share a row. */
function controls(list) {
  let out = "";
  let row = "";
  const flush = () => {
    if (row) out += `<div class="acts">${row}</div>`;
    row = "";
  };
  for (const c of some(list, 200)) {
    if (c.type === "button") row += control(c);
    else {
      flush();
      out += control(c);
    }
  }
  flush();
  return out;
}

const threads = () => some(told.threads?.items, 500);
const inState = (...states) => threads().filter((x) => states.includes(x.state));

function drawBar() {
  const w = told.work ?? {};
  document.title = String(w.title ?? "tome");
  $(".kind").innerHTML = kindIcon(w.kind);
  $(".title").textContent = String(w.title ?? "").slice(0, 200);
  $(".problems").textContent = num(w.problems) > 0 ? t("{n} problems in the files", { n: num(w.problems) }) : "";
  const views = some(told.views?.items, 6);
  $(".views").hidden = views.length < 2;
  $(".views").innerHTML = views.map((v) => `<button role="tab" aria-selected="${v.id === told.views.now}" class="${v.id === told.views.now ? "on" : ""}" data-view="${esc(v.id)}">${esc(v.label, 40)}</button>`).join("");
  $(".tools").innerHTML = some(told.tools?.items, 3).filter((c) => ["button", "choice", "text"].includes(c.type)).map(control).join("");
  $(".mode").hidden = !["use", "point"].includes(told.mode?.now);
  for (const b of root.querySelectorAll("[data-mode]")) b.classList.toggle("on", b.dataset.mode === told.mode?.now);
  const zoom = told.zoom?.now;
  $(".zoom").hidden = typeof zoom !== "number";
  if (typeof zoom === "number") $(".zoom .now").textContent = Math.round(zoom * 100) + "%";
}

/** One line for what the agent does now: the only place that says it. */
function drawFoot() {
  const busy = inState("working");
  const back = inState("answered");
  const queued = inState("queued");
  const taken = inState("taken");
  const kept = inState("pending").length;
  const line = (m, head, rest = "") => `${mark(m)}<b>${esc(head)}</b><span class="cut dim">${esc(rest)}</span>`;
  const step = busy.map((x) => x.steps?.[x.steps.length - 1]).filter(Boolean).sort((a, b) => (a.at < b.at ? 1 : -1))[0]?.text;
  $(".stat-now").innerHTML = busy.length
    ? line("run", `${t("Agent working")}${busy.length > 1 ? ` ${busy.length}` : ""}`, step ?? busy[0].messages?.[busy[0].messages.length - 1]?.text)
    : back.length
      ? line("wait", t("{n} done", { n: back.length }), t("have a look"))
      : queued.length
        ? line("idle", t("{n} queued", { n: queued.length }), told.threads?.listening ? t("the agent takes them in order") : t("no agent is here yet; they wait in line"))
        : taken.length
          ? line("idle", t("Agent took {n}", { n: taken.length }))
          : line("idle", t("Nothing waiting"));
  const all = $(".all");
  all.hidden = kept === 0;
  all.innerHTML = `${esc(t("Send all {n}", { n: kept }))} <kbd>${KEY.all}</kbd>`;
  const side = $(".open-side");
  side.hidden = !told.work;
  side.textContent = `${t("Comments")} ${threads().length || ""}`.trim();
  const name = String(told.selected?.name ?? "");
  $(".ref").hidden = !name;
  $(".ref .cut").textContent = name.slice(0, 80);
  box.placeholder = hand.failed ? t("It was not saved. Try again.") : name ? t("Say how to change it") : t("Say what to change, or click a place on the work");
  $(".keep").hidden = !box.value.trim();
}

const GROUPS = [
  ["answered", "wait", "Done, have a look"],
  ["working", "run", "Agent working"],
  ["taken", "idle", "The agent has it"],
  ["queued", "idle", "Queued"],
  ["pending", "idle", "Kept, not sent"],
];
const groupName = { "Done, have a look": () => t("Done, have a look"), "Agent working": () => t("Agent working"), "The agent has it": () => t("The agent has it"), Queued: () => t("Queued"), "Kept, not sent": () => t("Kept, not sent") };

function threadHtml(x) {
  const on = x.id === hand.open;
  const editing = on && hand.editing === x.id && x.state === "pending";
  const said = some(x.messages, 200);
  const steps = some(x.steps, 60);
  const words = (m) => `<div class="${m.from === "agent" ? "agent" : "user"} words">${esc(m.text, 8000)}</div>`;
  const list = steps.length ? `<ul class="steps">${(on ? steps : steps.slice(-3)).map((s, i, a) => `<li class="${x.state === "working" && i === a.length - 1 ? "now" : ""}">${esc(s.text)}</li>`).join("")}</ul>` : "";
  // The agent's steps this round come before its answer.
  const body = x.state === "answered" ? said.slice(0, -1).map(words).join("") + list + said.slice(-1).map(words).join("") : said.map(words).join("") + list;
  const b = (op, label, main = false) => `<button class="btn${main ? " main" : ""}" data-op="${op}">${esc(label)}</button>`;
  const draft = hand.threads[x.id] ?? "";
  const does = editing
    ? `<textarea data-draft aria-label="${esc(t("Edit"))}">${esc(draft, 8000)}</textarea><div class="does">${b("save", t("Save"), true)}</div>`
    : x.state === "pending"
      ? `<div class="does">${b("send", t("Send"), true)}${b("editing", t("Edit"))}${b("drop", t("Delete"))}</div>`
      : x.state === "queued"
        ? `<div class="does">${b("unsend", t("Withdraw"))}</div>`
        : `<textarea data-draft placeholder="${esc(x.state === "answered" ? t("Reply, or say what is still off") : t("Add a word; the agent hears it at its next step"))}" aria-label="${esc(t("Reply"))}">${esc(draft, 8000)}</textarea><div class="does">${b("resolve", t("Fine"), x.state === "answered" && !draft.trim())}${b("reply", t("Reply"), Boolean(draft.trim()))}</div>`;
  const where = [x.board, x.where].filter(Boolean).join(" › ") || t("Whole work");
  return `<div class="th${on ? " on" : ""}" data-thread="${esc(x.id)}"><span class="pin ${esc(x.state, 20)}">${num(x.n)}</span><div class="body"><div class="at">${esc(where)}${x.at ? ` · ${esc(clock(x.at))}` : ""}</div>${body}${on ? controls(some(x.actions, 4).filter((c) => c.type === "button")) + does : ""}</div></div>`;
}

const tabNow = () => hand.tab ?? (some(told.selected?.sections, 1).length && !threads().length ? "selected" : "threads");

function drawSide() {
  $(".side").hidden = !told.work;
  const now = tabNow();
  const changes = some(told.changes?.items, 200);
  const back = inState("answered").length;
  const tab = (id, label, n, wait = false) => `<button role="tab" data-tab="${id}" aria-selected="${id === now}" class="${id === now ? "on" : ""}">${esc(label)}${n ? `<small class="${wait ? "wait" : ""}">${n}</small>` : ""}</button>`;
  $(".tabs").innerHTML =
    tab("selected", t("Selected"), 0) + tab("threads", t("Comments"), back || threads().length, back > 0) + tab("changes", t("Changes"), changes.length) + `<button class="close" aria-label="${esc(t("Close"))}">${ICON.x}</button>`;
  // What is being typed or dragged stays under the hand while the rest is drawn again.
  const at = document.activeElement;
  const typing = at?.matches?.("[data-draft]") ? { id: at.closest(".th").dataset.thread, caret: [at.selectionStart, at.selectionEnd] } : null;
  if (hand.sliding && now === "selected") return void drawSlides();
  const none = (s) => `<p class="none">${esc(s)}</p>`;
  let html = "";
  if (now === "selected") {
    html = some(told.selected?.sections, 20)
      .map(section)
      .join("") || none(t("Nothing is chosen. Click a place on the work."));
  } else if (now === "changes") {
    html =
      changes
        .map(
          (c) =>
            `<div class="ch"><div class="top"><b class="cut">${esc(c.title, 160)}</b><small>${esc(clock(c.at))}</small></div>${c.where ? `<div class="where">${esc(c.where)}</div>` : ""}` +
            (c.before !== undefined || c.after !== undefined ? `<div><span class="del">${esc(c.before, 1000)}</span> <span class="add">${esc(c.after, 1000)}</span></div>` : "") +
            controls(c.actions) +
            `</div>`,
        )
        .join("") + (changes.length && told.changes.clear ? controls([told.changes.clear]) : "") || none(t("Nothing changed since you opened it."));
  } else {
    html =
      GROUPS.map(([state, m, label]) => {
        const list = inState(state);
        return list.length ? `<section class="sect"><h3>${mark(m)}${esc(groupName[label]())}<small>${list.length}</small></h3>${list.map(threadHtml).join("")}</section>` : "";
      }).join("") || none(t("No comments yet. Click a place on the work and say what to change."));
  }
  const top = pane.scrollTop;
  pane.innerHTML = html;
  pane.scrollTop = top;
  if (typing) {
    const again = pane.querySelector(`.th[data-thread="${CSS.escape(typing.id)}"] [data-draft]`);
    again?.focus();
    again?.setSelectionRange(...typing.caret);
  }
}

const section = (s) => `<section class="sect">${s.title ? `<h3><span class="cut">${esc(s.title, 120)}</span>${s.note ? `<small>${esc(s.note, 120)}</small>` : ""}</h3>` : ""}${controls(s.items)}</section>`;

/** While a slider is dragged, its section keeps its elements (the hand is on one): their numbers follow; the other sections are drawn again. */
function drawSlides() {
  const all = some(told.selected?.sections, 20);
  const nodes = [...pane.querySelectorAll(".sect")];
  if (nodes.length === all.length) all.forEach((s, i) => !nodes[i].querySelector("[data-slide]") && (nodes[i].outerHTML = section(s)));
  for (const s of all) {
    for (const c of some(s.items, 200)) {
      if (c.type !== "slider") continue;
      const node = pane.querySelector(`[data-slide="${CSS.escape(String(c.id))}"]`);
      if (!node) continue;
      node.querySelector(".top b").textContent = String(c.value);
      if (c.id !== hand.sliding) node.querySelector("input").value = String(num(c.value));
    }
  }
}

let due = 0;
/** Draws once for all the page told at a time (a timer: a page out of sight paints no frame). */
function draw() {
  if (due) return;
  due = setTimeout(() => {
    due = 0;
    drawBar();
    drawFoot();
    drawSide();
  }, 16);
}

// ---- the page's side ----

/** WTome's colours as the page's variables (docs/EMBED.md, sections 6 and 12). */
function theme() {
  const css = getComputedStyle(document.documentElement);
  const c = (name) => css.getPropertyValue(`--${name}`).trim();
  const vars = {
    bg: c("panel"), canvas: c("ground"), dot: c("dot"), panel: c("pop"), line: c("line"), "inner-line": c("line"), frame: "#ffffff", text: c("ink"), dim: c("ink3"), strip: c("ink3"), wash: c("wash"), hover: c("wash"),
    accent: c("ink"), "accent-text": c("panel"), "accent-hover": c("ink"), sel: c("you"), "sel-line": c("you"), "sel-wash": c("you-wash"), "hover-line": c("you-line"),
    pin: c("you"), "pin-text": c("you"), "pin-wash": c("you-wash"), "on-mark": c("on"), new: c("wait"), "new-wash": c("wait-wash"), "replied-text": c("wait"), queue: c("you"), "queue-text": c("you"), "queue-wash": c("you-wash"), "pending-line": c("you"),
    work: c("run"), "work-text": c("run"), "work-wash": c("run-wash"), shadow: c("shadow"), "shadow-pop": c("shadow"), "radius-frame": "4px", "radius-box": "12px", "radius-button": "7px", font: c("font"), mono: c("mono"),
  };
  return { scheme: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light", vars: Object.fromEntries(Object.entries(vars).map(([k, v]) => [`--${k}`, v])) };
}

/** The part of the work shown is in the address, so that a reload comes back to it. */
function follow() {
  try {
    const inner = new URL(frame.contentWindow.location.href);
    const here = new URL(location.href);
    for (const k of new Set([...here.searchParams.keys(), ...inner.searchParams.keys()])) {
      if (["shell", "embed", "host"].includes(k)) continue;
      if (inner.searchParams.has(k)) here.searchParams.set(k, inner.searchParams.get(k));
      else here.searchParams.delete(k);
    }
    if (here.href !== location.href) history.replaceState(null, "", here);
  } catch {
    // The frame is between pages.
  }
}

const VALUES = ["work", "views", "tools", "mode", "zoom", "selected", "threads", "changes"];
function hear(m) {
  if (!m || typeof m !== "object") return;
  if (VALUES.includes(m.type)) {
    const before = told[m.type];
    told[m.type] = m;
    if (m.type === "threads") {
      // A pin was clicked: its thread, in the list. One that is gone is put down.
      if (m.active && m.active !== before?.active) {
        hand.tab = "threads";
        hand.open = m.active;
        root.classList.add("side-open");
        setTimeout(() => pane.querySelector(".th.on")?.scrollIntoView({ block: "nearest" }), 40);
      } else if (!m.active && before?.active === hand.open) hand.open = null;
    }
    if (m.type !== "zoom") follow();
    return draw();
  }
  if (m.type === "ready") return void $(".veil").classList.add("gone");
  if (m.type === "serverLost" || m.type === "serverBack") return void ($(".lost").hidden = m.type === "serverBack");
  if (m.type === "compose") return box.focus();
}

window.tomeShellHost = Object.freeze({ embed: "team", shell: 1, lang, theme: theme(), post: hear });
{
  const url = new URL(location.href);
  url.searchParams.delete("shell");
  url.searchParams.set("embed", "team");
  url.searchParams.set("host", "shell");
  frame = document.createElement("iframe");
  frame.src = url.pathname + url.search;
  frame.addEventListener("load", () => {
    // The keys go to the work at once.
    frame.contentWindow.focus();
    setTimeout(() => $(".veil").classList.add("gone"), 6000);
  });
  $(".work").prepend(frame);
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => ask("setTheme", theme()));

// ---- what the person does here ----

function size() {
  box.style.height = "";
  if (box.value) box.style.height = Math.min(box.scrollHeight, 140) + "px";
}
async function say(send) {
  const text = box.value.trim();
  if (!text) return;
  // At once: the words go; back if the page could not save them.
  box.value = "";
  hand.failed = false;
  size();
  draw();
  const saved = await ask("say", text, { send });
  if (saved === false || saved === undefined) {
    if (!box.value) box.value = text;
    hand.failed = true;
    size();
  }
  draw();
}

root.addEventListener("click", (e) => {
  const at = (sel) => e.target.closest(sel);
  let n;
  if ((n = at("[data-view]"))) return void ask("setView", n.dataset.view);
  if ((n = at("[data-mode]"))) return void ask("setMode", n.dataset.mode);
  if ((n = at("[data-zoom]"))) return void (n.dataset.zoom === "fit" ? ask("fit") : ask("zoomBy", Number(n.dataset.zoom)));
  if ((n = at("[data-tab]"))) {
    hand.tab = n.dataset.tab;
    return draw();
  }
  if (at(".close")) return void root.classList.remove("side-open");
  if (at(".open-side")) return void root.classList.add("side-open");
  if (at(".widen")) return void root.classList.toggle("wide");
  if (at(".all")) return void ask("sendAll");
  if (at(".ref button")) return void ask("unpoint");
  if (at(".send")) return void say(true);
  if (at(".keep")) return void say(false);
  if ((n = at(".more"))) return menu(n);
  // On a phone the sheet is over the work: what goes to a place there puts it away.
  if (at("[data-look]")) root.classList.remove("side-open");
  if ((n = at("button[data-act]"))) return void ask("act", n.dataset.act, n.dataset.value, { done: true, ...(at(".th") ? { thread: at(".th").dataset.thread } : {}) });
  if ((n = at("[data-op]"))) return void operate(n.closest(".th").dataset.thread, n.dataset.op);
  if ((n = at(".th")) && n.dataset.thread !== hand.open) {
    hand.open = n.dataset.thread;
    hand.editing = null;
    ask("thread", hand.open, "show");
    return draw();
  }
});
async function operate(id, op) {
  const x = threads().find((th) => th.id === id);
  if (!x) return;
  if (op === "editing") {
    hand.editing = id;
    hand.threads[id] = x.messages[x.messages.length - 1]?.text ?? "";
    drawSide();
    const words = pane.querySelector("[data-draft]");
    words?.focus();
    return void words?.setSelectionRange(words.value.length, words.value.length);
  }
  const text = (hand.threads[id] ?? "").trim();
  if ((op === "save" || op === "reply") && !text) return void pane.querySelector(".th.on [data-draft]")?.focus();
  const done = await ask("thread", id, op === "save" ? "edit" : op, text);
  if (done === false) return;
  if (op === "save" || op === "reply") delete hand.threads[id];
  if (op === "save") hand.editing = null;
  if (op === "resolve" || op === "drop") hand.open = null;
  draw();
}

root.addEventListener("input", (e) => {
  if (e.target === box) {
    hand.failed = false;
    size();
    return drawFoot();
  }
  if (e.target.matches("[data-draft]")) {
    const id = e.target.closest(".th").dataset.thread;
    const had = Boolean(hand.threads[id]?.trim());
    hand.threads[id] = e.target.value;
    if (had !== Boolean(e.target.value.trim()) && hand.editing !== id) {
      const does = e.target.closest(".th").querySelector(".does");
      does.querySelector('[data-op="resolve"]')?.classList.toggle("main", had && !e.target.value.trim());
      does.querySelector('[data-op="reply"]')?.classList.toggle("main", !had);
    }
    return;
  }
  if (e.target.matches("input[data-act]")) {
    hand.sliding = e.target.dataset.act;
    ask("act", hand.sliding, Number(e.target.value), { done: false });
  }
});
root.addEventListener("change", (e) => {
  if (e.target.matches("input[data-act]")) {
    hand.sliding = null;
    ask("act", e.target.dataset.act, Number(e.target.value), { done: true });
    draw();
  } else if (e.target.matches("select[data-act]")) ask("act", e.target.dataset.act, e.target.value, { done: true });
});

document.addEventListener("keydown", (e) => {
  if (composing(e)) return;
  if (e.key === "Enter" && e.shiftKey && (e.metaKey || e.ctrlKey)) {
    e.preventDefault();
    return void ask("sendAll");
  }
  if (e.target === box) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      return void say(!e.altKey);
    }
    if (e.key === "Escape") return void frame.contentWindow.focus();
    return;
  }
  if (e.target.matches?.("[data-draft]")) {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      const th = e.target.closest(".th").dataset.thread;
      operate(th, hand.editing === th ? "save" : "reply");
    } else if (e.key === "Escape") {
      hand.editing = null;
      e.target.blur();
      draw();
    }
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches?.("input, select")) return;
  if ((e.key === "c" || e.key === "C") && told.mode?.now) ask("setMode", told.mode.now === "use" ? "point" : "use");
  else if (e.key === "Escape") {
    if (root.classList.contains("side-open")) root.classList.remove("side-open");
    else ask("unpoint");
  }
});

/** The rest: seldom wanted, so behind one button. */
function menu(button) {
  const open = document.querySelector(".menu");
  if (open) return open.remove();
  const m = document.createElement("div");
  m.className = "menu";
  const before = new URL(location.href);
  before.searchParams.delete("shell");
  m.innerHTML = `${told.work?.path ? `<button data-copy>${esc(t("Copy path"))}</button>` : ""}<a href="/">${esc(t("Everything open"))}</a><a href="${esc(before.pathname + before.search, 2000)}">${esc(t("The page as before"))}</a>`;
  const r = button.getBoundingClientRect();
  m.style.top = r.bottom + 4 + "px";
  m.style.right = Math.max(8, innerWidth - r.right) + "px";
  document.body.append(m);
  m.querySelector("[data-copy]")?.addEventListener("click", async (e) => {
    try {
      await navigator.clipboard.writeText(String(told.work.path));
      e.target.textContent = t("Copied");
    } catch {
      e.target.textContent = String(told.work.path);
    }
  });
  const away = (e) => {
    if (e.type === "keydown" && e.key !== "Escape") return;
    if (e.type === "pointerdown" && (m.contains(e.target) || button.contains(e.target))) return;
    m.remove();
    for (const k of ["pointerdown", "keydown", "blur"]) removeEventListener(k, away, true);
  };
  for (const k of ["pointerdown", "keydown", "blur"]) addEventListener(k, away, true);
}
draw();
