// The page: `/` lists the opened files, `/d/<id>` shows one. A sheet is
// drawn a screen at a time (only the rows and columns in view), with its
// frozen panes, merged cells and pictures; a band under the column letters
// tells each column's type and what is odd in it. Cells, columns, rows, a
// picture or the whole file take comments an agent answers; Check lists the
// data's problems, Changes what changed since the file was opened. The page
// never writes the file: what changes it goes through the agent.

// ---- words ----

const zh = {
  "Spreadsheets": "表格",
  "No file is open. An agent opens one with the tome-sheet skill.": "还没有打开的文件。让 agent 用 tome-sheet skill 打开一个。",
  "{n} open comments": "{n} 条未解决的评论",
  "All files": "全部文件",
  "This file was removed.": "这个文件被删掉了。",
  "The file could not be opened.": "文件打不开。",
  "Comments": "评论",
  "Check": "Check",
  "Changes": "Changes",
  "Copy path": "复制路径",
  "Copied": "已复制",
  "An agent is listening. What you send goes to it now.": "Agent 在等。发出的评论马上交给它。",
  "No agent is listening. What you send waits in line, and it takes them in order next time.": "Agent 没在等。发出的评论先排队，它下次来取时按顺序一起拿走。",
  "Agent Online": "Agent 在线",
  "Agent Offline": "Agent 离线",
  "{n} queued": "排队 {n}",
  "Ask about this file, or say what to change.": "对这个文件提问，或者说要怎么改。",
  "What about these cells? Ask, or say what to change.": "这些格子怎么了？提问，或者说要怎么改。",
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
  "Whole file": "整个文件",
  "Comment on the whole file instead": "改成对整个文件评论",
  "No comments yet. Select cells and press C to comment on them.": "还没有评论。选中格子按 C 就能评论。",
  "Moved": "位置已变",
  "was {range}": "原来在 {range}",
  "changed since": "之后被改过",
  "These cells could not be found again; the comment stays here.": "找不到原来那几格了，评论留在这里。",
  "rows": "行",
  "{rows} rows × {cols} columns": "{rows} 行 × {cols} 列",
  "{n} sheets": "{n} 个 sheet",
  "hidden": "隐藏",
  "Not shown here: {what}.": "这里不显示：{what}。",
  "{n} charts": "{n} 个图表",
  "{n} pivot tables": "{n} 个透视表",
  "macros": "宏",
  "pictures placed in cells": "放在单元格里的图片",
  "{n} shapes": "{n} 个形状",
  "Chart (not shown)": "图表（不显示）",
  "{format} picture (not shown)": "{format} 图片（不显示）",
  "text": "文本",
  "number": "数字",
  "date": "日期",
  "formula": "公式",
  "boolean": "真假",
  "error": "错误",
  "empty": "空",
  "{n} errors": "{n} 个错误",
  "{n} as text": "{n} 个是文本",
  "{n} formats": "{n} 种写法",
  "{n} blank": "{n} 个空",
  "{n} unique": "{n} 种",
  "{n} values": "{n} 种值",
  "{a} unique / {b}": "{a} 种 / {b}",
  "key": "主键",
  "text, leading space": "文本，开头有空格",
  "text, trailing space": "文本，结尾有空格",
  "no result here: Excel works it out when it opens the file": "这里没有算出结果：Excel 打开文件时会算",
  "{e} errors · {w} warnings": "{e} 个错误 · {w} 个提醒",
  "No problems found.": "没找到问题。",
  "Click a problem to go to its cells. Ask agent to fix sends it as a comment on those cells.": "点一条跳到那些格子。「让 Agent 修」会在那些格子上发一条评论。",
  "Ask agent to fix": "让 Agent 修",
  "Fix this: {title}. {detail}": "修一下：{title}。{detail}",
  "and {n} more": "还有 {n} 处",
  "Next problem": "下一条",
  "Next change": "下一处",
  "Show old values": "显示旧值",
  "since you opened it · {time}": "从打开时 · {time} 起",
  "Nothing changed since you opened it ({time}).": "从打开时（{time}）起没有改动。",
  "The copy from {time} is kept. Restore puts the file back as it was: the agent does it.": "{time} 的副本还留着。Restore 让 Agent 把文件放回打开时的样子。",
  "Restore…": "Restore…",
  "Put the file back as it was when I opened it ({time}).": "把文件放回我打开时（{time}）的样子。",
  "Formula": "公式",
  "Value recalculated": "重算后的值",
  "Text → number": "文本 → 数字",
  "Text → date": "文本 → 日期",
  "Value": "值",
  "Filled": "填入",
  "Cleared": "清空",
  "Value → formula": "值 → 公式",
  "Formula → value": "公式 → 值",
  "Row added": "加了一行",
  "Row removed": "删了一行",
  "Column added": "加了一列",
  "Column removed": "删了一列",
  "Sheet added": "加了 sheet",
  "Sheet removed": "删了 sheet",
  "row {n}": "第 {n} 行",
  "{n} more changes": "还有 {n} 处改动",
  "Formula error {code}": "公式错误 {code}",
  "Formula without a stored result": "公式没有存着结果",
  "Duplicate row": "重复的行",
  "Number stored as text": "数字存成了文本",
  "Mixed date formats": "日期写法不一",
  "Blank in a filled column": "该填的列有空",
  "Formula differs from its column": "和同列不一样的公式",
  "Empty header": "空表头",
  "Duplicate header": "重复的表头",
  "Row with a different number of fields": "列数不齐的行",
  "{at}: ={formula} points at a deleted cell": "{at}：={formula} 指向被删掉的格子",
  "{at}: ={formula}": "{at}：={formula}",
  "{at} holds {code}": "{at} 是 {code}",
  "{at}: ={formula} shows nothing until the file is calculated": "{at}：={formula} 要在 Excel 里算过才有值",
  "{value} appears {times} times, all cells equal": "{value} 出现 {times} 次，每格都一样",
  "{n} more groups of equal rows": "还有 {n} 组一样的行",
  '"{value}" {why}; SUM skips it': "“{value}”{why}，SUM 会跳过它",
  '{n} cells in {column}, as "{value}" ({why}); SUM skips them': "{column} 有 {n} 格，如“{value}”（{why}），SUM 会跳过",
  "has a leading space": "开头有空格",
  "has a trailing space": "结尾有空格",
  "is in full-width digits": "是全角数字",
  "starts with '": "开头有 '",
  "is text": "是文本",
  "{value} is text; {others} others are dates": "{value} 是文本，另外 {others} 个是日期",
  "{value} is written another way; {others} others are like {like}": "{value} 的写法不同，另外 {others} 个像 {like}",
  "{column} is empty in {n} of {of} rows": "{column} 在 {of} 行里有 {n} 行是空的",
  "a typed value ({value}) where the others are ={example}": "手打的值（{value}），别的格是 ={example}",
  "={formula} where the others are like ={example}": "={formula}，别的格像 ={example}",
  "{columns}: values with no column name": "{columns}：有值但没有列名",
  '"{name}" names {n} columns ({columns})': "“{name}”用在了 {n} 列（{columns}）",
  "row {row} has {fields} fields; the header has {want}": "第 {row} 行有 {fields} 列，表头是 {want} 列",
  "{n} rows, as row {row} ({fields} fields; the header has {want})": "{n} 行，如第 {row} 行（{fields} 列，表头是 {want} 列）",
  "Picture": "图片",
  "column {col}": "{col} 列",
  "column {col} ({name})": "{col} 列（{name}）",
  "columns {from}–{to}": "{from}–{to} 列",
  "rows {from}–{to}": "第 {from}–{to} 行",
  "Click or drag cells, a column or a row to comment on it; Enter sends it to the agent.": "点或拖选格子、一列或一行来评论，回车发给 Agent。",
  "Ask, or say what to change…": "提问，或者说要怎么改…",
  "Close comment": "关闭评论",
  "Send comment": "发送评论",
  "Write something first.": "先写点内容。",
  "Check {n}": "检查 {n}",
  "Problems found": "检查出的问题",
  "This file": "这个文件",
  "Column": "列",
  "Cells": "格子",
  "Type": "类型",
  "Size": "大小",
  "Before": "原来",
  "Look at it": "看这处",
  "Mark all as seen": "都看过了",
  "Ask to put the file back": "让 Agent 把文件放回原样",
};
const ja = {
  "Spreadsheets": "表",
  "No file is open. An agent opens one with the tome-sheet skill.": "開いているファイルはありません。agent が tome-sheet skill で開きます。",
  "{n} open comments": "未解決のコメント {n} 件",
  "All files": "すべてのファイル",
  "This file was removed.": "このファイルは削除されました。",
  "The file could not be opened.": "ファイルを開けません。",
  "Comments": "コメント",
  "Check": "Check",
  "Changes": "Changes",
  "Copy path": "パスをコピー",
  "Copied": "コピーしました",
  "An agent is listening. What you send goes to it now.": "Agent が待っています。送ったコメントはすぐに届きます。",
  "No agent is listening. What you send waits in line, and it takes them in order next time.": "待っている Agent はいません。送ったコメントは送信待ちになり、次に来たとき順番にまとめて届きます。",
  "Agent Online": "Agent オンライン",
  "Agent Offline": "Agent オフライン",
  "{n} queued": "送信待ち {n}",
  "Ask about this file, or say what to change.": "このファイルについて質問するか、どう変えるかを書く。",
  "What about these cells? Ask, or say what to change.": "このセルについて質問するか、どう変えるかを書く。",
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
  "Whole file": "ファイル全体",
  "Comment on the whole file instead": "ファイル全体へのコメントにする",
  "No comments yet. Select cells and press C to comment on them.": "コメントはまだありません。セルを選んで C を押すとコメントできます。",
  "Moved": "位置が変わりました",
  "was {range}": "元は {range}",
  "changed since": "その後変更あり",
  "These cells could not be found again; the comment stays here.": "元のセルが見つかりません。コメントはここに残ります。",
  "rows": "行",
  "{rows} rows × {cols} columns": "{rows} 行 × {cols} 列",
  "{n} sheets": "{n} シート",
  "hidden": "非表示",
  "Not shown here: {what}.": "ここには表示しません：{what}。",
  "{n} charts": "グラフ {n} 個",
  "{n} pivot tables": "ピボットテーブル {n} 個",
  "macros": "マクロ",
  "pictures placed in cells": "セル内の画像",
  "{n} shapes": "図形 {n} 個",
  "Chart (not shown)": "グラフ（表示しません）",
  "{format} picture (not shown)": "{format} 画像（表示しません）",
  "text": "文字列",
  "number": "数値",
  "date": "日付",
  "formula": "数式",
  "boolean": "真偽",
  "error": "エラー",
  "empty": "空",
  "{n} errors": "エラー {n}",
  "{n} as text": "{n} 件が文字列",
  "{n} formats": "{n} 種類の書き方",
  "{n} blank": "空 {n}",
  "{n} unique": "{n} 種類",
  "{n} values": "{n} 種類の値",
  "{a} unique / {b}": "{a} 種類 / {b}",
  "key": "キー",
  "text, leading space": "文字列、先頭に空白",
  "text, trailing space": "文字列、末尾に空白",
  "no result here: Excel works it out when it opens the file": "ここでは結果がありません：Excel で開くと計算されます",
  "{e} errors · {w} warnings": "エラー {e} · 注意 {w}",
  "No problems found.": "問題は見つかりませんでした。",
  "Click a problem to go to its cells. Ask agent to fix sends it as a comment on those cells.": "クリックでそのセルへ移動。「Agent に直してもらう」はそのセルへのコメントとして送ります。",
  "Ask agent to fix": "Agent に直してもらう",
  "Fix this: {title}. {detail}": "直してください：{title}。{detail}",
  "and {n} more": "ほか {n} か所",
  "Next problem": "次の問題",
  "Next change": "次の変更",
  "Show old values": "前の値を表示",
  "since you opened it · {time}": "開いたとき · {time} から",
  "Nothing changed since you opened it ({time}).": "開いたとき（{time}）から変更はありません。",
  "The copy from {time} is kept. Restore puts the file back as it was: the agent does it.": "{time} のコピーを残しています。Restore で Agent がファイルを元に戻します。",
  "Restore…": "Restore…",
  "Put the file back as it was when I opened it ({time}).": "開いたとき（{time}）の状態にファイルを戻してください。",
  "Formula": "数式",
  "Value recalculated": "再計算された値",
  "Text → number": "文字列 → 数値",
  "Text → date": "文字列 → 日付",
  "Value": "値",
  "Filled": "入力",
  "Cleared": "クリア",
  "Value → formula": "値 → 数式",
  "Formula → value": "数式 → 値",
  "Row added": "行を追加",
  "Row removed": "行を削除",
  "Column added": "列を追加",
  "Column removed": "列を削除",
  "Sheet added": "シートを追加",
  "Sheet removed": "シートを削除",
  "row {n}": "{n} 行目",
  "{n} more changes": "ほか {n} か所の変更",
  "Formula error {code}": "数式エラー {code}",
  "Formula without a stored result": "結果が保存されていない数式",
  "Duplicate row": "重複した行",
  "Number stored as text": "文字列として保存された数値",
  "Mixed date formats": "日付の書き方が混在",
  "Blank in a filled column": "埋まっている列の空白",
  "Formula differs from its column": "列のほかと違う数式",
  "Empty header": "空の見出し",
  "Duplicate header": "重複した見出し",
  "Row with a different number of fields": "列数の違う行",
  "{at}: ={formula} points at a deleted cell": "{at}：={formula} は削除されたセルを指しています",
  "{at}: ={formula}": "{at}：={formula}",
  "{at} holds {code}": "{at} は {code}",
  "{at}: ={formula} shows nothing until the file is calculated": "{at}：={formula} は Excel で計算するまで値がありません",
  "{value} appears {times} times, all cells equal": "{value} が {times} 回、全セル同じ",
  "{n} more groups of equal rows": "同じ行のグループがほか {n} 個",
  '"{value}" {why}; SUM skips it': "「{value}」は{why}。SUM が飛ばします",
  '{n} cells in {column}, as "{value}" ({why}); SUM skips them': "{column} の {n} セル（例「{value}」：{why}）。SUM が飛ばします",
  "has a leading space": "先頭に空白があります",
  "has a trailing space": "末尾に空白があります",
  "is in full-width digits": "全角数字です",
  "starts with '": "' で始まります",
  "is text": "文字列です",
  "{value} is text; {others} others are dates": "{value} は文字列、ほか {others} 件は日付",
  "{value} is written another way; {others} others are like {like}": "{value} は書き方が違います。ほか {others} 件は {like} の形",
  "{column} is empty in {n} of {of} rows": "{column} は {of} 行中 {n} 行が空",
  "a typed value ({value}) where the others are ={example}": "手入力の値（{value}）。ほかは ={example}",
  "={formula} where the others are like ={example}": "={formula}。ほかは ={example} の形",
  "{columns}: values with no column name": "{columns}：値があるのに列名がありません",
  '"{name}" names {n} columns ({columns})': "「{name}」が {n} 列（{columns}）にあります",
  "row {row} has {fields} fields; the header has {want}": "{row} 行目は {fields} 列、見出しは {want} 列",
  "{n} rows, as row {row} ({fields} fields; the header has {want})": "{n} 行（例：{row} 行目は {fields} 列、見出しは {want} 列）",
  "Picture": "画像",
  "column {col}": "{col} 列",
  "column {col} ({name})": "{col} 列（{name}）",
  "columns {from}–{to}": "{from}–{to} 列",
  "rows {from}–{to}": "{from}–{to} 行目",
  "Click or drag cells, a column or a row to comment on it; Enter sends it to the agent.": "セル・列・行をクリックかドラッグしてコメント。Enter で Agent に送ります。",
  "Ask, or say what to change…": "質問するか、どう変えるかを書く…",
  "Close comment": "コメントを閉じる",
  "Send comment": "コメントを送信",
  "Write something first.": "先に内容を書いてください。",
  "Check {n}": "チェック {n}",
  "Problems found": "見つかった問題",
  "This file": "このファイル",
  "Column": "列",
  "Cells": "セル",
  "Type": "種類",
  "Size": "大きさ",
  "Before": "以前",
  "Look at it": "これを見る",
  "Mark all as seen": "すべて確認済みにする",
  "Ask to put the file back": "ファイルを元に戻すよう頼む",
};
export const tables = { zh, ja };
// ---- embedded in an app ----
// `?embed=team`, or a host object an app put in before the page's scripts
// (`window.tomeHost`: `{embed, lang, theme, post(message)}`, docs/EMBED.md).
// Then the page is only the sheet and its tabs: no bar, no panel unless the
// host asks, a click or drag on the cells opens a comment box there, the
// host's colours and language; it tells the host what happens (`post`) and
// the host drives it (`window.tomeEmbed`). Without either, nothing below
// changes the page.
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
/** The host's colours and fonts: CSS variables on the page (`--bg`, `--panel`…) and its scheme (also as `data-scheme`, for this page's own colours). */
function applyTheme(theme) {
  if (!EMBED || !theme) return;
  const style = document.documentElement.style;
  for (const [k, v] of Object.entries(theme.vars ?? {})) if (k.startsWith("--")) style.setProperty(k, String(v));
  if (theme.scheme === "dark" || theme.scheme === "light") {
    style.setProperty("color-scheme", theme.scheme);
    document.documentElement.dataset.scheme = theme.scheme;
  }
}
if (EMBED) {
  document.documentElement.classList.add("embed");
  applyTheme(host?.theme);
}
/** The app draws the bar, the comments, Check and Changes itself (docs/EMBED.md, sections 9–12): it is told them. */
// Asked for only in a shell: a server that still runs from before this file has no such file.
const shell = EMBED && host?.shell ? (await import("/__tome/embed.js")).shellOf(host, tell) : { on: false, tell() {} };
// Embedded: the host hears `ready` once the sheet is drawn (or after a few seconds).
let toldReady = false;
let readyBoards = 0;
function maybeReady(late = false) {
  if (!EMBED || toldReady) return;
  if (!late && !readyBoards) return;
  toldReady = true;
  // After the next paint; a page drawn off screen paints no frame, so a timer too.
  let said = false;
  const go = () => {
    if (said) return;
    said = true;
    tell("ready", { boards: readyBoards, hint: t("Click or drag cells, a column or a row to comment on it; Enter sends it to the agent.") });
  };
  requestAnimationFrame(() => requestAnimationFrame(go));
  setTimeout(go, 120);
}
if (EMBED) setTimeout(() => maybeReady(true), 4000);
const language = (EMBED && host?.lang) || navigator.language || "en";
const lang = language.startsWith("zh") ? "zh" : language.startsWith("ja") ? "ja" : "en";
function t(text, values = {}) {
  let out = tables[lang]?.[text] ?? text;
  for (const [k, v] of Object.entries(values)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

// ---- the server ----

const WRITE = { "content-type": "application/json", "x-tome-sheet": "1" };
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
  files: () => call("/api/files"),
  book: (id) => call("/api/book?" + q({ id })),
  rows: (id, sheet, from, to) => call("/api/rows?" + q({ id, sheet, from, to })),
  wait: (id, rev, signal) => call("/api/wait?" + q({ id, rev }), signal ? { signal } : undefined),
  check: (id) => call("/api/check?" + q({ id })),
  diff: (id) => call("/api/diff?" + q({ id })),
  comments: (id) => call("/api/comments?" + q({ id })),
  comment: (id, body) => call("/api/comments?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
  image: (id, sheet, n) => "/api/image?" + q({ id, sheet, n }),
};

// ---- small things ----

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const root = document.getElementById("root");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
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
const X_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const UP_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M3.8 7.6L8 3.4l4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---- addresses (as book.mjs writes them) ----

export function colName(c) {
  let s = "";
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
const colIndex = (s) => [...s.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
const a1 = (r, c) => colName(c) + (r + 1);
/** "E5", "A1:B2", "B:B", "3:5" → {r0, c0, r1, c1} (Infinity for a whole column or row). */
export function parseRange(text) {
  const s = String(text).replace(/\$/g, "").toUpperCase();
  let m = /^([A-Z]{1,3})(\d+)(?::([A-Z]{1,3})(\d+))?$/.exec(s);
  if (m) {
    const r0 = m[2] - 1;
    const r1 = m[3] ? m[4] - 1 : r0;
    const c0 = colIndex(m[1]);
    const c1 = m[3] ? colIndex(m[3]) : c0;
    return { r0: Math.min(r0, r1), r1: Math.max(r0, r1), c0: Math.min(c0, c1), c1: Math.max(c0, c1) };
  }
  m = /^([A-Z]{1,3}):([A-Z]{1,3})$/.exec(s);
  if (m) return { r0: 0, r1: Infinity, c0: Math.min(colIndex(m[1]), colIndex(m[2])), c1: Math.max(colIndex(m[1]), colIndex(m[2])) };
  m = /^(\d+):(\d+)$/.exec(s);
  if (m) return { r0: Math.min(m[1], m[2]) - 1, r1: Math.max(m[1], m[2]) - 1, c0: 0, c1: Infinity };
  return null;
}
const ranges = (text) => String(text ?? "").split(",").map(parseRange).filter(Boolean);
export function rangeText({ r0, c0, r1, c1 }) {
  if (r1 === Infinity) return `${colName(c0)}:${colName(c1)}`;
  if (c1 === Infinity) return `${r0 + 1}:${r1 + 1}`;
  return r0 === r1 && c0 === c1 ? a1(r0, c0) : `${a1(r0, c0)}:${a1(r1, c1)}`;
}
const sheetRef = (name) => (/^[A-Za-z_][\w.]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`);
/** The first index i with list[i] > x, in a sorted Float64Array. */
function upper(list, x) {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid] > x) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

// ---- what a comment waits for (the same rules as the server's, the same in every tome skill) ----

/** "pending" (kept, not sent), "queued" (sent, no agent took it yet), "taken" (an agent got it), "answered" (the agent spoke last). */
const lastOf = (x) => x.messages[x.messages.length - 1];
const stateOf = (x) => (lastOf(x)?.from !== "user" ? "answered" : !x.sent ? "pending" : !x.taken ? "queued" : "taken");
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The order comments go to an agent: as they were sent; those sent together, as they were written. */
const byQueue = (a, b) => cmp(a.sent ?? "", b.sent ?? "") || cmp(lastOf(a)?.at ?? "", lastOf(b)?.at ?? "") || a.n - b.n;

// ---- what Check found, and what changed, in words ----

const WHY = ["has a leading space", "has a trailing space", "is in full-width digits", "starts with '", "is text"];
export function issueTitle(x) {
  return x.kind === "formula-error" ? t("Formula error {code}", { code: x.params.code }) : t(x.title);
}
export function issueDetail(x) {
  const p = { ...x.params };
  if (p.why && WHY.includes(p.why)) p.why = t(p.why);
  if (Array.isArray(p.columns)) p.columns = p.columns.join(", ");
  switch (x.kind) {
    case "formula-error":
      return p.formula === null ? t("{at} holds {code}", p) : p.ref ? t("{at}: ={formula} points at a deleted cell", p) : t("{at}: ={formula}", p);
    case "no-result":
      return t("{at}: ={formula} shows nothing until the file is calculated", p);
    case "duplicate-row":
      return p.groups ? t("{n} more groups of equal rows", { n: p.groups }) : t("{value} appears {times} times, all cells equal", p);
    case "text-number":
      return p.n === 1 ? t('"{value}" {why}; SUM skips it', p) : t('{n} cells in {column}, as "{value}" ({why}); SUM skips them', p);
    case "mixed-dates":
      return p.like === null ? t("{value} is text; {others} others are dates", p) : t("{value} is written another way; {others} others are like {like}", p);
    case "blank":
      return t("{column} is empty in {n} of {of} rows", p);
    case "formula-differs":
      return p.typed ? t("a typed value ({value}) where the others are ={example}", p) : t("={formula} where the others are like ={example}", p);
    case "empty-header":
      return t("{columns}: values with no column name", p);
    case "duplicate-header":
      return t('"{name}" names {n} columns ({columns})', { ...p, n: x.count });
    case "ragged":
      return p.n === 1 ? t("row {row} has {fields} fields; the header has {want}", p) : t("{n} rows, as row {row} ({fields} fields; the header has {want})", p);
    default:
      return x.detail;
  }
}
const CHANGE = { formula: "Formula", recalculated: "Value recalculated", "text-to-number": "Text → number", "text-to-date": "Text → date", value: "Value", added: "Filled", cleared: "Cleared", "value-to-formula": "Value → formula", "formula-to-value": "Formula → value" };
const showCell = (x) => (x.f !== null && x.f !== undefined ? "=" + x.f : x.w === "" ? "∅" : /^\s|\s$/.test(x.w) ? `"${x.w}"` : x.w);

// ---- the list ----

async function showList() {
  document.title = t("Spreadsheets");
  const load = async () => {
    let files = [];
    try {
      files = (await api.files()).files;
    } catch (e) {
      root.innerHTML = `<div class="center">${esc(e.message)}</div>`;
      return;
    }
    root.innerHTML =
      `<div class="list"><h1>${esc(t("Spreadsheets"))}</h1>` +
      (files.length === 0 ? `<p class="dim">${esc(t("No file is open. An agent opens one with the tome-sheet skill."))}</p>` : "") +
      files
        .map((d) => `<a class="list-row" href="/d/${esc(d.id)}${shell.on ? '?shell=1" target="_top' : ""}"><b>${esc(d.name)}</b><span class="dim mono">${esc(d.file)}</span>` + (d.open ? `<span class="count">${esc(t("{n} open comments", { n: d.open }))}</span>` : "") + `</a>`)
        .join("") +
      `</div>`;
  };
  await load();
  maybeReady(true);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && load());
}

// ---- one file ----

const BLOCK = 200;
const CH = 24;
const PH = 40;
const PAD_ROWS = 8;
const PAD_COLS = 6;

async function showBook(id) {
  let book;
  try {
    book = await api.book(id);
  } catch (e) {
    root.innerHTML = `<div class="center"><div>${esc(t("The file could not be opened."))} ${esc(e.message)}</div><a href="/" target="_top">${esc(t("All files"))}</a></div>`;
    maybeReady(true);
    return;
  }
  document.title = book.name;
  if (EMBED) readyBoards = book.sheets.length;
  root.innerHTML = `
    <div class="app">
      <header class="top">
        <a href="/" class="back" title="${esc(t("All files"))}">←</a>
        <b class="name">${esc(book.name)}</b>
        <button class="path mono" title="${esc(t("Copy path"))}">${esc(book.file)}</button>
        <span class="grow"></span>
        <span class="agent-pill"></span>
        <button class="primary sendall" disabled></button>
        <button class="mode" data-mode="check"></button>
        <button class="mode" data-mode="changes"></button>
        <button class="mode" data-mode="comments"></button>
      </header>
      <section class="main">
        <div class="fx"><span class="addr"></span><span class="val"></span><span class="was"></span></div>
        <div class="grid" tabindex="0"><div class="scroller"><div class="sizer"><div class="stage"></div></div></div></div>
        <div class="tabs"></div>
      </section>
      <aside class="side"></aside>
    </div>`;
  const app = root.firstElementChild;
  const $ = (s) => app.querySelector(s);
  const grid = $(".grid");
  const scroller = $(".scroller");
  const sizer = $(".sizer");
  const stage = $(".stage");
  const side = $(".side");
  const pill = $(".agent-pill");
  const sendAllButton = $(".sendall");
  // Embedded: the comment box over the sheet, beside what is selected.
  const ask = EMBED ? document.createElement("div") : null;
  if (ask) {
    ask.className = "ask";
    ask.hidden = true;
    app.append(ask);
    // Check and Changes stay at hand: their toggles at the formula bar's right end (the rest of the bar is the host's).
    $(".fx").insertAdjacentHTML("beforeend", `<span class="views"><button class="mode" data-mode="check"></button><button class="mode" data-mode="changes"></button></span>`);
  }

  /**
   * What the page holds. `si`: the sheet shown; `sel`: what is selected
   * ({r0, c0, r1, c1, kind: "cell" | "range" | "col" | "row", ar, ac (where it
   * started)}, or {kind: "image", n}); `target`: what a new comment is on
   * (null: the whole file); `mode`: the panel ("comments", "check",
   * "changes"); `rows`: per sheet, the blocks of rows read so far.
   */
  const state = {
    book,
    si: Math.max(0, book.sheets.findIndex((s) => !s.hidden)),
    sel: null,
    target: null,
    wholeFile: false,
    mode: "comments",
    threads: [],
    listening: false,
    seen: "",
    texts: {},
    editing: null,
    active: null,
    issues: [],
    issueAt: -1,
    diff: null,
    changeAt: -1,
    showOld: false,
    rows: new Map(),
    // Embedded: the comment box ({key, anchor}, or null) and what was typed in it, per place.
    box: null,
    boxTexts: new Map(),
    boxEmpty: false,
  };
  // In a shell: the changes the person said they have seen (kept in this browser; the file's own copy stays for Restore).
  const SEEN = `tome-sheet:seen:${id}`;
  let seenChanges = new Set();
  try {
    if (shell.on) seenChanges = new Set(JSON.parse(localStorage.getItem(SEEN) ?? "[]"));
  } catch {
    // Nothing kept, or nowhere to keep it.
  }
  let geo = null;

  const sheet = () => state.book.sheets[state.si];
  const openThreads = () => state.threads.filter((x) => !x.resolved);
  const inState = (st) => openThreads().filter((x) => stateOf(x) === st);

  // -- rows, read a block at a time --

  function rowsOf(name) {
    let r = state.rows.get(name);
    if (!r || r.rev !== state.book.rev) state.rows.set(name, (r = { rev: state.book.rev, blocks: new Map() }));
    return r;
  }
  /** A row's cells when they have been read; else asks for its block and draws again when it comes. */
  function rowAt(r) {
    const s = sheet();
    if (r >= s.rows) return [];
    const store = rowsOf(s.name);
    const b = Math.floor(r / BLOCK);
    const got = store.blocks.get(b);
    if (Array.isArray(got)) return got[r - b * BLOCK] ?? [];
    if (got === undefined) {
      store.blocks.set(b, "loading");
      const rev = state.book.rev;
      api
        .rows(id, s.name, b * BLOCK, (b + 1) * BLOCK)
        .then((res) => {
          if (rev !== state.book.rev) return;
          store.blocks.set(b, res.rows);
          draw();
          showFx();
          if (EMBED && drawn()) maybeReady();
        })
        .catch(() => store.blocks.delete(b));
    }
    return null;
  }
  const cellOf = (r, c) => rowAt(r)?.[c] ?? null;
  /** Whether the rows the sheet shown asked for have all come. */
  const drawn = () => ![...rowsOf(sheet().name).blocks.values()].includes("loading");

  // -- the geometry of a sheet --

  function layout() {
    const s = sheet();
    let lastImgRow = 0;
    let lastImgCol = 0;
    for (const x of [...s.images, ...s.charts]) {
      const end = x.to ?? x.from;
      if (end) (lastImgRow = Math.max(lastImgRow, end.r + 1)), (lastImgCol = Math.max(lastImgCol, end.c + 1));
    }
    const nr = Math.max(s.rows, lastImgRow) + PAD_ROWS;
    const nc = Math.min(Math.max(s.cols, lastImgCol) + PAD_COLS, Math.max(s.cols, 2000));
    const hiddenR = new Set(s.hiddenRows);
    const hiddenC = new Set(s.hiddenCols);
    const colX = new Float64Array(nc + 1);
    for (let c = 0; c < nc; c++) colX[c + 1] = colX[c] + (hiddenC.has(c) ? 0 : s.colWidths[c] ?? s.defaultColWidth);
    const rowY = new Float64Array(nr + 1);
    const dh = Math.max(20, s.defaultRowHeight);
    for (let r = 0; r < nr; r++) rowY[r + 1] = rowY[r] + (hiddenR.has(r) ? 0 : Math.max(18, s.rowHeights[r] ?? dh));
    const profiled = s.profile.some((p) => p.filled > 0);
    const merges = new Map();
    const covered = new Set();
    for (const m of s.merges) {
      merges.set(m[0] * 16384 + m[1], m);
      if ((m[2] - m[0] + 1) * (m[3] - m[1] + 1) <= 100000) for (let r = m[0]; r <= m[2]; r++) for (let c = m[1]; c <= m[3]; c++) if (r !== m[0] || c !== m[1]) covered.add(r * 16384 + c);
    }
    geo = {
      nr,
      nc,
      colX,
      rowY,
      RH: Math.max(40, String(nr).length * 8 + 18),
      top: CH + (profiled ? PH : 0),
      profiled,
      fr: Math.min(s.freeze.rows, nr),
      fc: Math.min(s.freeze.cols, nc),
      merges,
      covered,
    };
    sizer.style.width = geo.RH + colX[nc] + "px";
    sizer.style.height = geo.top + rowY[nr] + "px";
    resize();
  }

  function resize() {
    stage.style.width = scroller.clientWidth + "px";
    stage.style.height = scroller.clientHeight + "px";
  }

  // -- marks: what the panel points at, drawn on the cells --

  /** Per cell of the sheet shown: the class it gets (a problem, a change, a comment's cells). */
  let marks = new Map();
  let changed = new Map();
  function remark() {
    marks = new Map();
    changed = new Map();
    const s = sheet();
    const add = (map, r0, c0, r1, c1, cls) => {
      const last = Math.min(r1, geo.nr - 1);
      const right = Math.min(c1, Math.max(s.cols - 1, 0));
      for (let r = r0; r <= last && map.size < 60000; r++) for (let c = c0; c <= right; c++) map.set(r * 16384 + c, cls);
    };
    if (state.mode === "check") {
      for (const x of state.issues) if (x.sheet === s.name) for (const g of ranges(x.cells.join(","))) add(marks, g.r0, g.c0, g.r1, g.c1, x.level === "error" ? "bad" : "warn");
    }
    const news = seenChanges.size ? new Set(changeList().filter((x) => x.sheet === s.name).map((x) => x.range)) : null;
    for (const x of state.diff?.sheets ?? []) if (x.name === s.name) for (const ch of x.cells) if (!news || news.has(ch.at)) changed.set(ch.r * 16384 + ch.c, ch);
  }

  /** The ranges drawn as outlines: the selection, the comment or problem or change in hand. */
  function outlines() {
    const out = [];
    const s = sheet();
    if (state.sel && state.sel.kind !== "image") out.push({ ...state.sel, cls: "sel" });
    const active = state.threads.find((x) => x.id === state.active);
    if (active?.place && active.place.sheet === s.name && active.place.range && active.place.status !== "lost") for (const g of ranges(active.place.range)) out.push({ ...g, cls: "pin" });
    if (state.mode === "check" && state.issues[state.issueAt]?.sheet === s.name) for (const g of ranges(state.issues[state.issueAt].cells.join(","))) out.push({ ...g, cls: state.issues[state.issueAt].level === "error" ? "bad" : "warn" });
    const ch = state.mode === "changes" ? changeList()[state.changeAt] : null;
    if (ch?.sheet === s.name && ch.range) out.push({ ...parseRange(ch.range), cls: "new" });
    return out;
  }

  // -- drawing --

  /** The rows (or columns) in view in a scrolling part: [first, last]. */
  function span(pos, first, size, view) {
    const lo = pos[first] + size;
    const a = Math.max(first, upper(pos, lo) - 1);
    const b = Math.min(pos.length - 2, upper(pos, lo + view));
    return [a, b];
  }

  function draw() {
    if (!geo) return;
    const s = sheet();
    const { colX, rowY, RH, top, fr, fc } = geo;
    const W = scroller.clientWidth;
    const H = scroller.clientHeight;
    const sl = scroller.scrollLeft;
    const st = scroller.scrollTop;
    const FW = colX[fc];
    const FH = rowY[fr];
    const [ra, rb] = span(rowY, fr, st, H - top - FH);
    const [ca, cb] = span(colX, fc, sl, W - RH - FW);
    const quadRows = { top: [0, fr - 1], body: [ra, rb] };
    const quadCols = { left: [0, fc - 1], body: [ca, cb] };
    // Where a cell is, inside its part: the frozen ones do not scroll.
    const xIn = (c, frozen) => (frozen ? colX[c] : colX[c] - FW - sl);
    const yIn = (r, frozen) => (frozen ? rowY[r] : rowY[r] - FH - st);
    const lines = outlines();
    const sel = state.sel;
    const inSel = (r, c) => sel && sel.kind !== "image" && r >= sel.r0 && r <= sel.r1 && c >= sel.c0 && c <= sel.c1;
    const styles = state.book.styles;

    const part = (rowsKey, colsKey) => {
      const [r0, r1] = quadRows[rowsKey];
      const [c0, c1] = quadCols[colsKey];
      const fRow = rowsKey === "top";
      const fCol = colsKey === "left";
      let h = "";
      if (r1 < r0 || c1 < c0) return h;
      const cellHtml = (r, c, w, hgt) => {
        const v = cellOf(r, c);
        const key = r * 16384 + c;
        const ch = changed.get(key);
        const cls = ["c"];
        let text = v?.w ?? "";
        if (v) {
          cls.push("t-" + v.t);
          if (v.f !== undefined) cls.push("f");
          if (v.n) cls.push("nores");
          const st2 = v.s ? styles[v.s] : null;
          if (st2?.bold) cls.push("b");
          if (st2?.align) cls.push("al-" + st2.align);
          if (st2?.wrap) cls.push("wrap");
        }
        if (ch) {
          cls.push("new");
          if (state.showOld) (text = ch.before.w), cls.push("old");
        }
        const m = marks.get(key);
        if (m) cls.push(m);
        if (inSel(r, c)) cls.push("in-sel");
        return `<div class="${cls.join(" ")}" style="left:${xIn(c, fCol)}px;top:${yIn(r, fRow)}px;width:${w}px;height:${hgt}px">${esc(text)}</div>`;
      };
      for (let r = r0; r <= r1; r++) {
        const hgt = rowY[r + 1] - rowY[r];
        if (!hgt) continue;
        for (let c = c0; c <= c1; c++) {
          const key = r * 16384 + c;
          if (geo.covered.has(key)) continue;
          const m = geo.merges.get(key);
          const w = m ? colX[m[3] + 1] - colX[c] : colX[c + 1] - colX[c];
          if (!w) continue;
          h += cellHtml(r, c, w, m ? rowY[m[2] + 1] - rowY[r] : hgt);
        }
      }
      // Merged cells that start above or left of the view.
      for (const m of geo.merges.values()) {
        const [mr0, mc0, mr1, mc1] = m;
        if ((mr0 >= r0 && mc0 >= c0) || mr1 < r0 || mr0 > r1 || mc1 < c0 || mc0 > c1) continue;
        if ((mr0 < fr) !== fRow || (mc0 < fc) !== fCol) continue;
        h += cellHtml(mr0, mc0, colX[mc1 + 1] - colX[mc0], rowY[mr1 + 1] - rowY[mr0]);
      }
      // Outlines, pins, pictures.
      for (const o of lines) {
        const x0 = xIn(o.c0, fCol);
        const y0 = yIn(o.r0, fRow);
        const x1 = o.c1 === Infinity ? xIn(geo.nc, fCol) : xIn(Math.min(o.c1 + 1, geo.nc), fCol);
        const y1 = o.r1 === Infinity ? yIn(geo.nr, fRow) : yIn(Math.min(o.r1 + 1, geo.nr), fRow);
        h += `<div class="box ${o.cls}" style="left:${x0}px;top:${y0}px;width:${Math.max(0, x1 - x0)}px;height:${Math.max(0, y1 - y0)}px"></div>`;
      }
      for (const x of openThreads()) {
        const p = x.place;
        if (!p || p.sheet !== s.name || p.status === "lost" || p.image !== undefined || !p.range) continue;
        const g = ranges(p.range)[0];
        if (!g) continue;
        const r = g.r0;
        const c = g.c1 === Infinity ? g.c0 : g.c1;
        if (r < r0 || r > r1 || c < c0 || c > c1) continue;
        const look = (shell.on ? { pending: " pending", working: " working", taken: " taken", answered: " replied" }[shellState(x)] : { pending: " pending", answered: " replied" }[stateOf(x)]) ?? "";
        h += `<button class="pin${look}${x.id === state.active ? " on" : ""}" data-thread="${esc(x.id)}" style="left:${xIn(c + 1, fCol) - 12}px;top:${Math.max(1, yIn(r, fRow) - 9)}px">${x.n}</button>`;
      }
      if (rowsKey === "body" && colsKey === "body") h += pictures();
      return h;
    };

    const headers = () => {
      // Column letters and the profile band; row numbers. Each inside its own strip: the frozen ones do not scroll.
      const colHead = (c, frozen) => {
        const w = colX[c + 1] - colX[c];
        if (!w) return "";
        const left = frozen ? colX[c] : colX[c] - FW - sl;
        const on = sel && sel.kind !== "image" && c >= sel.c0 && c <= sel.c1 ? (sel.kind === "col" ? " all" : " on") : "";
        const key = s.table.key === c ? ` <i class="key" title="${esc(t("key"))}">⚿</i>` : "";
        let out = `<div class="ch${on}" style="left:${left}px;width:${w}px">${colName(c)}${key}</div>`;
        if (!geo.profiled) return out;
        const p = s.profile[c];
        if (p && p.filled > 0) {
          const pr = describeColumn(p);
          out += `<div class="pf${pr.warn ? " warn" : ""}" style="left:${left}px;width:${w}px" title="${esc(pr.title)}"><b>${esc(pr.type)}</b><span>${esc(pr.detail)}</span><span class="bar"><i style="width:${Math.round((p.filled / Math.max(1, p.n)) * 100)}%"></i></span></div>`;
        } else out += `<div class="pf" style="left:${left}px;width:${w}px"></div>`;
        return out;
      };
      const rowHead = (r, frozen) => {
        const hgt = rowY[r + 1] - rowY[r];
        if (!hgt) return "";
        const on = sel && sel.kind !== "image" && r >= sel.r0 && r <= sel.r1 ? (sel.kind === "row" ? " all" : " on") : "";
        const gone = state.mode === "changes" && removedAt.has(r) ? " gone" : "";
        const title = gone ? ` title="${esc(removedAt.get(r))}"` : "";
        return `<div class="rh${on}${gone}"${title} style="top:${frozen ? rowY[r] : rowY[r] - FH - st}px;height:${hgt}px">${r + 1}</div>`;
      };
      let cols = "";
      for (let c = ca; c <= cb; c++) cols += colHead(c, false);
      let fcols = "";
      for (let c = 0; c < fc; c++) fcols += colHead(c, true);
      let rws = "";
      for (let r = ra; r <= rb; r++) rws += rowHead(r, false);
      let frws = "";
      for (let r = 0; r < fr; r++) frws += rowHead(r, true);
      return (
        `<div class="heads-c" style="left:${RH + FW}px;height:${top}px">${cols}</div>` +
        (fc ? `<div class="heads-c frozen" style="left:${RH}px;width:${FW}px;height:${top}px">${fcols}</div>` : "") +
        `<div class="heads-r" style="top:${top + FH}px;width:${RH}px">${rws}</div>` +
        (fr ? `<div class="heads-r frozen" style="top:${top}px;width:${RH}px;height:${FH}px">${frws}</div>` : "") +
        `<div class="corner" style="width:${RH}px;height:${top}px"></div>`
      );
    };

    stage.innerHTML =
      `<div class="q body" style="left:${RH + FW}px;top:${top + FH}px">${part("body", "body")}</div>` +
      (fr ? `<div class="q top" style="left:${RH + FW}px;top:${top}px;height:${FH}px">${part("top", "body")}</div>` : "") +
      (fc ? `<div class="q left" style="left:${RH}px;top:${top + FH}px;width:${FW}px">${part("body", "left")}</div>` : "") +
      (fr && fc ? `<div class="q corner-q" style="left:${RH}px;top:${top}px;width:${FW}px;height:${FH}px">${part("top", "left")}</div>` : "") +
      (fr ? `<div class="freeze-h" style="top:${top + FH - 1}px"></div>` : "") +
      (fc ? `<div class="freeze-v" style="left:${RH + FW - 1}px"></div>` : "") +
      headers();
    if (EMBED) placeBox();
    tellShell();
  }

  /** The pictures and charts of the sheet, where their anchors put them. */
  function pictures() {
    const s = sheet();
    const { colX, rowY } = geo;
    const at = (p) => (p ? { x: colX[Math.min(p.c, geo.nc)] + p.dx, y: rowY[Math.min(p.r, geo.nr)] + p.dy } : null);
    const box = (x) => {
      const from = x.abs ? { x: x.abs.x, y: x.abs.y } : at(x.from);
      if (!from) return null;
      const to = x.to ? at(x.to) : x.ext ? { x: from.x + x.ext.w, y: from.y + x.ext.h } : null;
      if (!to) return null;
      const left = from.x - colX[geo.fc] - scroller.scrollLeft;
      const top = from.y - rowY[geo.fr] - scroller.scrollTop;
      return { left, top, w: Math.max(4, to.x - from.x), h: Math.max(4, to.y - from.y) };
    };
    let h = "";
    const W = scroller.clientWidth;
    const H = scroller.clientHeight;
    const visible = (b) => b && b.left < W && b.top < H && b.left + b.w > 0 && b.top + b.h > 0;
    s.images.forEach((x) => {
      const b = box(x);
      if (!visible(b)) return;
      const on = state.sel?.kind === "image" && state.sel.n === x.n ? " on" : "";
      const style = `left:${b.left}px;top:${b.top}px;width:${b.w}px;height:${b.h}px`;
      if (x.type) h += `<img class="pic${on}" data-n="${x.n}" alt="${esc(x.descr || x.name)}" title="${esc(x.name)}" src="${esc(api.image(id, s.name, x.n))}" style="${style}" draggable="false">`;
      else h += `<div class="pic none${on}" data-n="${x.n}" title="${esc(x.name)}" style="${style}"><span>${esc(t("{format} picture (not shown)", { format: (x.format || "?").toUpperCase() }))}</span></div>`;
    });
    for (const x of s.charts) {
      const b = box(x);
      if (visible(b)) h += `<div class="chart" title="${esc(x.name)}" style="left:${b.left}px;top:${b.top}px;width:${b.w}px;height:${b.h}px"><span>${esc(t("Chart (not shown)"))}</span></div>`;
    }
    return h;
  }

  /** A column's profile in words: {type, detail, warn, title}. */
  function describeColumn(p) {
    const type = t(p.type);
    let detail = "";
    let warn = true;
    if (p.errors) detail = t("{n} errors", { n: p.errors });
    else if (p.textNumbers) detail = t("{n} as text", { n: p.textNumbers });
    else if (p.dateKinds > 1) detail = t("{n} formats", { n: p.dateKinds });
    else if (p.blank > 0 && p.filled / Math.max(1, p.n) >= 0.9) detail = t("{n} blank", { n: p.blank });
    else {
      warn = false;
      if ((p.type === "number" || p.type === "date" || p.type === "formula") && p.min !== null) detail = p.min === p.max ? p.min : `${p.min}–${p.max}`;
      else if (p.unique === p.filled) detail = t("{n} unique", { n: p.unique });
      else if (p.unique <= 12) detail = t("{n} values", { n: p.unique });
      else detail = t("{a} unique / {b}", { a: p.unique, b: p.filled });
    }
    const title = [p.name || colName(p.c), `${type}`, detail, p.blank ? t("{n} blank", { n: p.blank }) : ""].filter(Boolean).join(" · ");
    return { type, detail, warn, title };
  }

  // -- the formula bar, the tabs, the top bar --

  function showFx() {
    const addr = $(".fx .addr");
    const val = $(".fx .val");
    const was = $(".fx .was");
    const sel = state.sel;
    was.textContent = "";
    if (!sel) {
      addr.textContent = "";
      val.textContent = "";
      return;
    }
    if (sel.kind === "image") {
      const img = sheet().images[sel.n];
      addr.textContent = t("Picture");
      val.textContent = img ? img.name + (img.descr ? ` · ${img.descr}` : "") : "";
      return;
    }
    addr.textContent = rangeText(sel);
    if (sel.kind !== "cell") {
      val.textContent = "";
      return;
    }
    const v = cellOf(sel.r0, sel.c0);
    let note = "";
    if (v?.t === "s" && /^\s/.test(v.w)) note = t("text, leading space");
    else if (v?.t === "s" && /\s$/.test(v.w)) note = t("text, trailing space");
    else if (v?.n) note = t("no result here: Excel works it out when it opens the file");
    const shownText = v ? (v.f !== undefined ? "=" + v.f : v.x ?? v.w) : "";
    val.innerHTML = esc(/^\s|\s$/.test(shownText) ? `"${shownText}"` : shownText) + (v?.f !== undefined && v.w ? ` <span class="dim">${esc(v.w)}</span>` : "") + (note ? ` <span class="dim">${esc(note)}</span>` : "");
    const ch = changed.get(sel.r0 * 16384 + sel.c0);
    if (ch) was.textContent = t("was {range}", { range: showCell(ch.before) });
  }

  /** What the file has that the page does not show, in a sentence ("": nothing). */
  function notShown() {
    const { has } = state.book;
    const not = [];
    if (has.charts) not.push(t("{n} charts", { n: has.charts }));
    if (has.pivots) not.push(t("{n} pivot tables", { n: has.pivots }));
    if (has.macros) not.push(t("macros"));
    if (has.inCellImages) not.push(t("pictures placed in cells"));
    return not.length ? t("Not shown here: {what}.", { what: not.join(", ") }) : "";
  }

  function showTabs() {
    const b = state.book;
    const s = sheet();
    const dots = (name) => {
      let h = "";
      if (openThreads().some((x) => x.anchor?.sheet === name)) h += `<i class="dot"></i>`;
      if (state.diff?.sheets.some((x) => x.name === name)) h += `<i class="dot new"></i>`;
      return h;
    };
    const not = notShown();
    const meta = [t("{rows} rows × {cols} columns", { rows: s.rows, cols: s.allCols }), b.sheets.length > 1 ? t("{n} sheets", { n: b.sheets.length }) : "", b.encoding ? `${b.encoding.toUpperCase()} · ${{ ",": "comma", "\t": "tab", ";": "semicolon", "|": "pipe" }[b.delimiter] ?? b.delimiter}` : ""].filter(Boolean).join(" · ");
    $(".tabs").innerHTML =
      b.sheets.map((x, i) => `<button class="tab${i === state.si ? " on" : ""}${x.hidden ? " hidden" : ""}" data-i="${i}">${esc(x.name)}${x.hidden ? ` <small>${esc(t("hidden"))}</small>` : ""}${dots(x.name)}</button>`).join("") +
      `<span class="meta">${esc(meta)}</span>` +
      (not ? `<span class="not" title="${esc(not)}">${esc(not)}</span>` : "");
  }

  let toldCounts = "";
  function showTop() {
    const errors = state.issues.filter((x) => x.level === "error").length;
    const count = (n, cls) => `<span class="n${n && cls ? " " + cls : ""}">${n}</span>`;
    for (const b of app.querySelectorAll(".top .mode, .fx .mode")) {
      const m = b.dataset.mode;
      b.classList.toggle("on", m === state.mode);
      if (m === "check") b.innerHTML = `${esc(t("Check"))} ${count(state.issues.length, errors ? "bad" : "")}`;
      if (m === "changes") b.innerHTML = `${esc(t("Changes"))} ${count(state.diff?.count ?? 0, "new")}`;
      if (m === "comments") b.innerHTML = `${esc(t("Comments"))} ${count(openThreads().length)} <kbd>C</kbd>`;
    }
    const queued = inState("queued").length;
    pill.className = "agent-pill" + (state.listening ? " on" : queued ? " queued" : "");
    pill.innerHTML = `<span class="dot" aria-hidden="true"></span>` + (state.listening ? esc(t("Agent Online")) : queued ? `<b>${esc(t("{n} queued", { n: queued }))}</b> · ${esc(t("Agent Offline"))}` : esc(t("Agent Offline")));
    const pending = inState("pending").length;
    if (EMBED) {
      const counts = `${pending}|${openThreads().length}`;
      if (counts !== toldCounts) {
        toldCounts = counts;
        tell("counts", { pending, open: openThreads().length });
      }
    }
    tellShell();
    sendAllButton.disabled = pending === 0;
    sendAllButton.hidden = pending === 0;
    sendAllButton.innerHTML = `${esc(t("Send all"))} <span class="n">${pending}</span><kbd>${esc(KEY.all)}</kbd>`;
  }

  // -- the panel --

  /** A box to write in; what was typed outlives the panel being drawn again. */
  const composer = (key, placeholder) => `
    <div class="composer" data-key="${esc(key)}">
      <textarea rows="3" placeholder="${esc(placeholder)}">${esc(state.texts[key] ?? "")}</textarea>
      <div class="actions"><button class="pend">${esc(t("Add to pending"))} <kbd>${esc(KEY.pend)}</kbd></button><button class="primary submit">${esc(t("Send"))} <kbd>${esc(KEY.send)}</kbd></button></div>
    </div>`;

  /** What an anchor is, as a line: "Orders!E5 · qty". */
  function anchorLabel(a, place) {
    if (!a) return t("Whole file");
    if (a.kind === "image") return `${a.sheet} · ${a.imageName ?? t("Picture")}`;
    const range = place?.range ?? a.range;
    const head = a.head?.filter(Boolean) ?? [];
    const multi = state.book.sheets.length > 1 || state.book.kind === "xlsx";
    return `${multi ? sheetRef(a.sheet) + "!" : ""}${range}${head.length ? " · " + head.slice(0, 3).join(", ") : ""}`;
  }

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
    const p = x.place;
    const where =
      p?.status === "lost"
        ? `<div class="lost">${esc(t("Moved"))} · ${esc(t("These cells could not be found again; the comment stays here."))}</div>`
        : p?.status === "moved" && x.anchor?.range
          ? `<div class="moved">${esc(t("was {range}", { range: x.anchor.range }))}</div>`
          : "";
    return (
      `<div class="thread ${st}${on ? " on" : ""}" data-thread="${esc(x.id)}">` +
      `<div class="thread-head"><span class="pin static${{ pending: " pending", answered: " replied" }[st] ?? ""}">${x.n}</span><span class="at mono">${esc(anchorLabel(x.anchor, p))}</span>${chip}` +
      (editing ? `<span class="dim">${esc(t("Editing"))}</span>` : "") +
      `<span class="right">${right}</span></div>` +
      where +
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

  function commentsPanel() {
    const pending = inState("pending").sort(byQueue);
    const queued = inState("queued").sort(byQueue);
    const sent = openThreads()
      .filter((x) => ["taken", "answered"].includes(stateOf(x)))
      .sort((a, b) => cmp(lastOf(b)?.at ?? "", lastOf(a)?.at ?? "") || b.n - a.n);
    let queue = "";
    for (let i = 0; i < queued.length; ) {
      const batch = queued[i].batch;
      let j = i + 1;
      while (batch && j < queued.length && queued[j].batch === batch) j++;
      const group = queued.slice(i, j);
      queue +=
        batch && group.length > 1
          ? `<div class="batch" data-batch="${esc(batch)}"><div class="batch-head"><span>${esc(t("Sent together: {n} · {time}", { n: group.length, time: clock(group[0].sent) }))}</span><span class="grow"></span><button class="link unsend-all">${esc(t("Withdraw all"))}</button></div>${group.map(card).join("")}</div>`
          : group.map(card).join("");
      i = j;
    }
    const target = state.target;
    return (
      `<div class="agent-line${state.listening ? " on" : ""}"><span class="dot" aria-hidden="true"></span><span>${esc(state.listening ? t("An agent is listening. What you send goes to it now.") : t("No agent is listening. What you send waits in line, and it takes them in order next time."))}</span></div>` +
      `<div class="new">` +
      (target ? `<div class="target mono">${esc(anchorLabel(target))}<button class="drop" title="${esc(t("Comment on the whole file instead"))}">×</button></div>` + composer("new", t("What about these cells? Ask, or say what to change.")) : composer("new", t("Ask about this file, or say what to change."))) +
      `</div>` +
      (openThreads().length === 0 ? `<p class="dim empty">${esc(t("No comments yet. Select cells and press C to comment on them."))}</p>` : "") +
      (pending.length ? `<div class="sec"><b>${esc(t("Pending"))}</b><span class="n">${pending.length}</span><span>· ${esc(t("only you can see these; {key} sends them together", { key: KEY.all }))}</span></div>` + pending.map(card).join("") : "") +
      (queued.length ? `<div class="sec"><b>${esc(t("Queued"))}</b><span class="n">${queued.length}</span><span>· ${esc(t("the agent takes them in order next time it checks"))}</span></div>` + queue : "") +
      (sent.length ? `<div class="sec"><b>${esc(t("Sent"))}</b><span class="n">${sent.length}</span></div>` + sent.map(card).join("") : "")
    );
  }

  function checkPanel() {
    const errors = state.issues.filter((x) => x.level === "error").length;
    const head = `<h2>${esc(t("Check"))} <small>${esc(t("{e} errors · {w} warnings", { e: errors, w: state.issues.length - errors }))}</small></h2>`;
    if (!state.issues.length) return head + `<p class="dim empty">${esc(t("No problems found."))}</p>`;
    const multi = state.book.sheets.length > 1;
    return (
      head +
      state.issues
        .map((x, i) => {
          const cells = x.cells.slice(0, 4).join(", ") + (x.cells.length > 4 || x.more ? ` ${t("and {n} more", { n: x.cells.length - 4 + x.more })}` : "");
          return (
            `<div class="issue${i === state.issueAt ? " on" : ""}" data-i="${i}"><i class="${x.level === "error" ? "" : "w"}"></i><span class="title">${esc(issueTitle(x))}</span><code>${esc((multi ? x.sheet + "!" : "") + cells)}</code><small>${esc(issueDetail(x))}</small>` +
            (i === state.issueAt ? `<div class="acts"><span class="grow"></span><button class="link fix-pend">${esc(t("Add to pending"))} <kbd>${esc(KEY.pend)}</kbd></button><button class="small primary fix">${esc(t("Ask agent to fix"))} <kbd>↵</kbd></button></div>` : "") +
            `</div>`
          );
        })
        .join("") +
      `<div class="box">${esc(t("Click a problem to go to its cells. Ask agent to fix sends it as a comment on those cells."))}</div>`
    );
  }

  /** Every change as one list: {sheet, range, kind, label, before, after}. */
  function changeList() {
    const d = state.diff;
    if (!d) return [];
    const out = [];
    for (const s of d.sheets) {
      for (const x of s.cells) {
        // A formula worked out again: what it shows before and now, the formula being the same.
        const look = (v) => showCell(x.kind === "recalculated" ? { w: v.w } : v);
        out.push({ sheet: s.name, range: x.at, label: t(CHANGE[x.kind] ?? "Value"), before: look(x.before), after: look(x.after), del: x.kind !== "added", ins: x.kind !== "cleared" });
      }
      for (const x of s.rowsRemoved) out.push({ sheet: s.name, range: null, row: x.at - 1, label: t("Row removed"), where: t("row {n}", { n: x.row }), before: x.values, del: true });
      for (const x of s.rowsAdded) out.push({ sheet: s.name, range: `${x.row}:${x.row}`, label: t("Row added"), where: t("row {n}", { n: x.row }), after: x.values, ins: true });
      for (const x of s.colsAdded) out.push({ sheet: s.name, range: `${x.col}:${x.col}`, label: t("Column added"), where: t("column {col}", { col: x.col }), after: x.name, ins: true });
      for (const x of s.colsRemoved) out.push({ sheet: s.name, range: null, label: t("Column removed"), where: t("column {col}", { col: x.col }), before: x.name, del: true });
      if (s.more) out.push({ sheet: s.name, range: null, label: t("{n} more changes", { n: s.more }) });
    }
    for (const n of d.sheetsAdded) out.push({ sheet: n, range: null, label: t("Sheet added"), after: n, ins: true });
    for (const n of d.sheetsRemoved) out.push({ sheet: n, range: null, label: t("Sheet removed"), before: n, del: true });
    return seenChanges.size ? out.filter((x) => !seenChanges.has(changeKey(x))) : out;
  }
  /** One change, told from any other (the same cell changed again is another). */
  const changeKey = (x) => JSON.stringify([x.sheet, x.where ?? x.range, x.label, x.before, x.after]);
  /** Rows removed, by where they were: the row of the sheet shown they were just above. */
  let removedAt = new Map();

  function changesPanel() {
    const d = state.diff;
    const since = d?.since ? clock(d.since) : "";
    const head = `<h2>${esc(t("Changes"))} <small>${esc(t("since you opened it · {time}", { time: since }))}</small></h2>`;
    const list = changeList();
    if (!list.length) return head + `<p class="dim empty">${esc(t("Nothing changed since you opened it ({time}).", { time: since }))}</p>`;
    const multi = state.book.sheets.length > 1;
    return (
      head +
      list
        .map(
          (x, i) =>
            `<div class="chg${i === state.changeAt ? " on" : ""}" data-i="${i}"><div class="row"><span>${esc(x.label)}</span><code>${esc((multi ? x.sheet + "!" : "") + (x.where ?? x.range ?? ""))}</code></div>` +
            (x.before !== undefined || x.after !== undefined ? `<div class="diff">${x.before !== undefined && x.del ? `<del>${esc(x.before)}</del>` : ""}${x.after !== undefined && x.ins ? `<ins>${esc(x.after)}</ins>` : ""}</div>` : "") +
            `</div>`,
        )
        .join("") +
      `<div class="box">${esc(t("The copy from {time} is kept. Restore puts the file back as it was: the agent does it.", { time: since }))}<div class="acts"><span class="grow"></span><button class="small restore">${esc(t("Restore…"))}</button></div></div>`
    );
  }

  function renderPanel() {
    const focused = document.activeElement?.closest?.(".composer")?.dataset.key;
    const caret = focused ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    const keys =
      state.mode === "check"
        ? `<span><kbd>↑</kbd><kbd>↓</kbd> ${esc(t("Next problem"))}</span><span><kbd>↵</kbd> ${esc(t("Ask agent to fix"))}</span>`
        : state.mode === "changes"
          ? `<span><kbd>↑</kbd><kbd>↓</kbd> ${esc(t("Next change"))}</span><span><kbd>D</kbd> ${esc(t("Show old values"))}</span>`
          : `<span><kbd>${esc(KEY.send)}</kbd> ${esc(t("Send"))}</span><span><kbd>${esc(KEY.pend)}</kbd> ${esc(t("Add to pending"))}</span><span><kbd>${esc(KEY.all)}</kbd> ${esc(t("Send all"))}</span>`;
    side.innerHTML = `<div class="side-body">${state.mode === "check" ? checkPanel() : state.mode === "changes" ? changesPanel() : commentsPanel()}</div><div class="keys">${keys}</div>`;
    // Embedded: the panel's own composer only for the whole file (Restore asks for it); a place's comment is the box's.
    if (EMBED) side.classList.toggle("whole", state.mode === "comments" && state.wholeFile);
    if (focused) {
      const again = side.querySelector(`.composer[data-key="${CSS.escape(focused)}"] textarea`);
      if (again) {
        again.focus();
        again.setSelectionRange(caret[0], caret[1]);
      }
    }
  }

  function renderAll() {
    remark();
    draw();
    showFx();
    showTabs();
    showTop();
    renderPanel();
  }

  // -- comments --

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
        const anchor = state.target;
        await act({ op: "new", anchor, text, send });
        // Embedded: a new comment sent (not a reply, not one kept pending) is what the host hears.
        if (EMBED && send) tell("commentsSent", { items: [sentItem(anchor, text)] });
      } else await act({ op: "say", id: key.slice("reply:".length), text, send });
      if (how === "all") await sendAll();
    } catch (e) {
      state.texts[key] = text;
      console.error(e);
      renderPanel();
    }
  }

  async function sendAll() {
    // In a shell the words still in the box go too.
    if (shell.on && state.box) await keepWords(state.box);
    const pending = inState("pending");
    const ids = pending.map((x) => x.id);
    if (!ids.length) return;
    // Embedded: what goes, as the host shows it.
    const items = EMBED ? pending.sort(byQueue).map((x) => sentItem(x.anchor, lastOf(x).text)) : null;
    await act({ op: "send-all", ids });
    if (items) tell("commentsSent", { items: items.slice(0, 20) });
  }

  /** Sends one pending comment. */
  async function sendOne(threadId) {
    const x = state.threads.find((y) => y.id === threadId);
    await act({ op: "send", id: threadId });
    if (EMBED && x) tell("commentsSent", { items: [sentItem(x.anchor, lastOf(x).text)] });
  }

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

  /** Shows a thread, and goes to what it is about. */
  function showThread(threadId) {
    if (EMBED) closeBox();
    if (EMBED && !shell.on) setPanel(true);
    state.active = threadId;
    setMode("comments", false);
    const x = state.threads.find((y) => y.id === threadId);
    const p = x?.place;
    if (p && p.status !== "lost") {
      const si = state.book.sheets.findIndex((s) => s.name === p.sheet);
      if (si !== -1 && si !== state.si) switchSheet(si);
      if (p.image !== undefined) select({ kind: "image", n: p.image }, false);
      else if (p.range) goTo(ranges(p.range)[0], false);
    }
    renderAll();
    side.querySelector(".thread.on")?.scrollIntoView({ block: "nearest" });
  }

  /** What a selection is as a comment's anchor. */
  function anchorOfSel(sel) {
    if (!sel) return null;
    const s = sheet();
    if (sel.kind === "image") return { sheet: s.name, kind: "image", image: sel.n, imageName: s.images[sel.n]?.name };
    return { sheet: s.name, range: rangeText(sel), kind: sel.kind };
  }

  function focusComposer() {
    setMode("comments", false);
    state.wholeFile = false;
    state.target = anchorOfSel(state.sel);
    state.active = null;
    renderAll();
    side.querySelector('.composer[data-key="new"] textarea')?.focus();
  }

  // -- embedded: the comment box beside the selection, and the panel the host asks for --

  /** A place's key: the same place keeps its words, another starts empty. */
  const placeKey = (a) => (a.kind === "image" ? `${a.sheet}|image:${a.image}` : `${a.sheet}|${a.range}`);
  /** What a place is, in a person's words: "B3", "B2:D5", "column C (Price)", "rows 3–5", a picture's name. */
  function placeName(a) {
    if (!a) return t("Whole file");
    if (a.kind === "image") return a.imageName ?? t("Picture");
    const g = ranges(a.range);
    if (g.length !== 1) return String(a.range ?? "");
    const { r0, c0, r1, c1 } = g[0];
    if (r1 === Infinity) {
      if (c0 !== c1) return t("columns {from}–{to}", { from: colName(c0), to: colName(c1) });
      const name = a.head?.[0] || state.book.sheets.find((x) => x.name === a.sheet)?.profile?.[c0]?.name;
      return name ? t("column {col} ({name})", { col: colName(c0), name }) : t("column {col}", { col: colName(c0) });
    }
    if (c1 === Infinity) return r0 === r1 ? t("row {n}", { n: r0 + 1 }) : t("rows {from}–{to}", { from: r0 + 1, to: r1 + 1 });
    return rangeText(g[0]);
  }
  const cut = (v, n) => {
    const s = String(v ?? "");
    return s.length > n ? s.slice(0, n - 1) + "…" : s;
  };
  /** A sent comment as the host shows it: {board (the sheet), where, text}. */
  const sentItem = (a, text) => ({ board: cut(a?.sheet ?? "", 120), where: cut(placeName(a), 120), text: cut(text, 2000) });
  const grow = (box) => {
    box.style.height = "auto";
    // Hidden, it has no height to measure: one line until it shows.
    if (box.scrollHeight) box.style.height = Math.min(box.scrollHeight, 120) + "px";
  };

  /** Opens the box on what is selected (the same place keeps its words). */
  function openBox() {
    const a = anchorOfSel(state.sel);
    if (!ask || !a || (a.kind !== "image" && state.sel.r1 === Infinity && state.sel.c1 === Infinity)) return closeBox();
    // In a shell, what was written for the place before is kept, not dropped; a problem in hand gives way.
    if (state.box && state.box.key !== placeKey(a)) keepWords(state.box);
    state.box = { key: placeKey(a), anchor: a };
    state.boxEmpty = false;
    renderBox();
    if (shell.on) {
      state.active = null;
      state.issueAt = -1;
      setMode("comments");
      // On a phone there is one box, the shell's.
      if (ask.hidden) tell("compose");
    }
    ask.querySelector("textarea")?.focus({ preventScroll: true });
  }

  /** In a shell: the words left in a place's box become a pending comment. */
  async function keepWords(b) {
    const text = (state.boxTexts.get(b.key) ?? "").trim();
    if (!shell.on || !text) return;
    state.boxTexts.delete(b.key);
    if (state.box === b) closeBox();
    try {
      await act({ op: "new", anchor: b.anchor, text, send: false });
    } catch (e) {
      // Not saved: they stay with the place.
      state.boxTexts.set(b.key, text);
      console.error(e);
    }
  }

  /** Closes the box; what was typed stays with its place (in a shell: as a pending comment). */
  function closeBox() {
    if (!state.box) return;
    const was = state.box;
    state.box = null;
    keepWords(was);
    renderBox();
    grid.focus({ preventScroll: true });
  }

  const NARROW = () => matchMedia("(max-width: 699px)").matches;
  let boxTold = false;
  function renderBox() {
    if (!ask) return;
    tellShell();
    const b = shell.on && NARROW() ? null : state.box;
    if (Boolean(b) !== boxTold) {
      boxTold = Boolean(b);
      tell("bubble", { open: boxTold });
    }
    if (!b) {
      ask.hidden = true;
      ask.innerHTML = "";
      return;
    }
    // The same place's box stays (what is typed, the caret).
    const form = ask.querySelector(".ask-form");
    if (!form || form.dataset.key !== b.key) {
      const name = placeName(b.anchor);
      ask.innerHTML =
        `<form class="ask-form" data-key="${esc(b.key)}"><label title="${esc(b.anchor.sheet)}">${esc(name)}</label>` +
        `<textarea rows="1" placeholder="${esc(t("Ask, or say what to change…"))}" aria-label="${esc(name)}">${esc(state.boxTexts.get(b.key) ?? "")}</textarea>` +
        `<button type="button" class="x" title="${esc(t("Close comment"))} (esc)" aria-label="${esc(t("Close comment"))}">${X_ICON}</button>` +
        (shell.on ? `<button type="button" class="keep">${esc(t("Add to pending"))} <kbd>${esc(KEY.pend)}</kbd></button>` : "") +
        `<button type="button" class="up" title="${esc(t("Send comment"))} (↵)" aria-label="${esc(t("Send comment"))}">${UP_ICON}</button></form>` +
        `<div class="need" role="alert" hidden>${esc(t("Write something first."))}</div>`;
      grow(ask.querySelector("textarea"));
    }
    ask.querySelector(".need").hidden = !state.boxEmpty;
    placeBox();
  }

  /** Puts the box beside the selection (right, else left, else below or above it), inside the cells; out of sight: hidden. */
  function placeBox() {
    if (!ask || !state.box || (shell.on && NARROW())) return;
    if (drag) return void (ask.hidden = true);
    const g = grid.getBoundingClientRect();
    const area = { left: g.left + geo.RH, top: g.top + geo.top, right: g.right, bottom: g.bottom };
    let r = null;
    for (const el of stage.querySelectorAll(state.box.anchor.kind === "image" ? ".pic.on" : ".box.sel")) {
      // Each part of the sheet draws its own outline; only what shows of it counts.
      const x = el.getBoundingClientRect();
      const q = el.closest(".q")?.getBoundingClientRect() ?? x;
      const left = Math.max(x.left, q.left, area.left);
      const right = Math.min(x.right, q.right, area.right);
      const top = Math.max(x.top, q.top, area.top);
      const bottom = Math.min(x.bottom, q.bottom, area.bottom);
      if (right <= left || bottom <= top) continue;
      r = r ? { left: Math.min(r.left, left), right: Math.max(r.right, right), top: Math.min(r.top, top), bottom: Math.max(r.bottom, bottom) } : { left, right, top, bottom };
    }
    if (!r) return void (ask.hidden = true);
    ask.hidden = false;
    const w = ask.offsetWidth;
    const h = ask.offsetHeight;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
    let left;
    let top = clamp(r.top - 6, area.top + 6, area.bottom - h - 6);
    if (r.right + 8 + w <= area.right - 6) left = r.right + 8;
    else if (r.left - 8 - w >= area.left + 6) left = r.left - 8 - w;
    else {
      left = clamp(r.left, area.left + 6, area.right - w - 6);
      top = r.bottom + 8 + h <= area.bottom - 6 ? r.bottom + 8 : clamp(r.top - h - 8, area.top + 6, area.bottom - h - 6);
    }
    ask.style.left = left + "px";
    ask.style.top = top + "px";
  }

  /** The box's words go to the agent's queue (or kept pending); the host hears what was sent. */
  async function sendBox(keep = false) {
    const b = state.box;
    if (!b) return;
    const text = (state.boxTexts.get(b.key) ?? "").trim();
    if (!text) {
      state.boxEmpty = true;
      renderBox();
      return void ask.querySelector("textarea")?.focus();
    }
    // At once: the box goes; taken back if the server says no.
    state.boxTexts.delete(b.key);
    closeBox();
    try {
      await act({ op: "new", anchor: b.anchor, text, send: !keep });
      if (!keep) tell("commentsSent", { items: [sentItem(b.anchor, text)] });
    } catch (e) {
      state.boxTexts.set(b.key, text);
      if (!state.box) {
        state.box = b;
        renderBox();
      }
      console.error(e);
    }
  }

  /** Shows or hides the panel: the list of comments (the host's `Comments n`), or Check or Changes; hidden, it goes back to comments. */
  function setPanel(on, mode = "comments") {
    app.classList.toggle("panel-open", on);
    setMode(on ? mode : "comments", false);
    resize();
    renderAll();
  }

  if (ask) {
    ask.addEventListener("submit", (e) => e.preventDefault());
    ask.addEventListener("input", (e) => {
      if (!state.box || !e.target.matches("textarea")) return;
      state.boxTexts.set(state.box.key, e.target.value);
      if (state.boxEmpty && e.target.value.trim()) {
        state.boxEmpty = false;
        ask.querySelector(".need").hidden = true;
      }
      grow(e.target);
      placeBox();
    });
    ask.addEventListener("keydown", (e) => {
      // Enter sends, Shift+Enter is a new line, Alt+Enter keeps it pending; nothing while a word is being composed (an input method).
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        e.stopPropagation();
        return void sendBox(e.altKey);
      }
      if (e.key === "Escape" && !e.isComposing) {
        e.preventDefault();
        e.stopPropagation();
        closeBox();
      }
    });
    ask.addEventListener("click", (e) => {
      if (e.target.closest(".x")) return void closeBox();
      if (e.target.closest(".up")) return void sendBox();
      if (e.target.closest(".keep")) return void sendBox(true);
    });
  }

  // -- Check and Changes --

  function goIssue(i) {
    if (!state.issues.length) return;
    state.issueAt = (i + state.issues.length) % state.issues.length;
    const x = state.issues[state.issueAt];
    const si = state.book.sheets.findIndex((s) => s.name === x.sheet);
    if (si !== -1 && si !== state.si) switchSheet(si);
    const g = ranges(x.cells.join(","))[0];
    if (g) goTo(g, false);
    renderAll();
    side.querySelector(".issue.on")?.scrollIntoView({ block: "nearest" });
  }

  async function askFix(send) {
    const x = state.issues[state.issueAt];
    if (!x) return;
    const text = t("Fix this: {title}. {detail}", { title: issueTitle(x), detail: issueDetail(x) });
    try {
      const anchor = issueAnchor(x);
      await act({ op: "new", anchor, text, send });
      if (EMBED && send) tell("commentsSent", { items: [sentItem(anchor, text)] });
    } catch (e) {
      console.error(e);
    }
  }

  function goChange(i) {
    const list = changeList();
    if (!list.length) return;
    state.changeAt = (i + list.length) % list.length;
    const x = list[state.changeAt];
    const si = state.book.sheets.findIndex((s) => s.name === x.sheet);
    if (si !== -1 && si !== state.si) switchSheet(si);
    if (x.range) goTo(parseRange(x.range), false);
    else if (x.row !== undefined) goTo({ r0: x.row, r1: x.row, c0: 0, c1: 0 }, false);
    renderAll();
    side.querySelector(".chg.on")?.scrollIntoView({ block: "nearest" });
  }

  function setMode(mode, render = true) {
    state.mode = mode;
    if (render) renderAll();
  }

  // -- selecting --

  function kindOf(sel) {
    if (sel.r1 === Infinity) return "col";
    if (sel.c1 === Infinity) return "row";
    return sel.r0 === sel.r1 && sel.c0 === sel.c1 ? "cell" : "range";
  }

  function select(sel, render = true) {
    if (sel && sel.kind !== "image") {
      const r0 = Math.min(sel.r0, sel.r1);
      const r1 = Math.max(sel.r0, sel.r1);
      const c0 = Math.min(sel.c0, sel.c1);
      const c1 = Math.max(sel.c0, sel.c1);
      sel = { ...sel, r0, r1, c0, c1 };
      // A merged cell is selected whole.
      for (const m of geo.merges.values()) {
        if (m[0] <= r1 && m[2] >= r0 && m[1] <= c1 && m[3] >= c0 && sel.r1 !== Infinity && sel.c1 !== Infinity) {
          sel.r0 = Math.min(sel.r0, m[0]);
          sel.r1 = Math.max(sel.r1, m[2]);
          sel.c0 = Math.min(sel.c0, m[1]);
          sel.c1 = Math.max(sel.c1, m[3]);
        }
      }
      sel.kind = kindOf(sel);
    }
    state.sel = sel;
    if (state.mode === "comments" && !state.wholeFile) state.target = anchorOfSel(sel);
    // Embedded: the box is on one place; selecting another (not by dragging) closes it.
    if (EMBED && state.box && !drag && (!sel || placeKey(anchorOfSel(sel)) !== state.box.key)) closeBox();
    if (render) {
      draw();
      showFx();
      if (state.mode === "comments") renderPanel();
    }
  }

  /** Scrolls so that a range is in view, and selects it. */
  function goTo(g, render = true) {
    if (!g) return;
    const { colX, rowY, RH, top, fr, fc } = geo;
    const r = Math.min(g.r0, geo.nr - 1);
    const c = g.c1 === Infinity || g.c0 === Infinity ? 0 : Math.min(g.c0, geo.nc - 1);
    const viewH = scroller.clientHeight - top - rowY[fr];
    const viewW = scroller.clientWidth - RH - colX[fc];
    if (r >= fr) {
      const y = rowY[r] - rowY[fr];
      if (y < scroller.scrollTop || y + (rowY[r + 1] - rowY[r]) > scroller.scrollTop + viewH) scroller.scrollTop = Math.max(0, y - viewH / 3);
    }
    if (c >= fc && g.c1 !== Infinity) {
      const x = colX[c] - colX[fc];
      if (x < scroller.scrollLeft || x + (colX[c + 1] - colX[c]) > scroller.scrollLeft + viewW) scroller.scrollLeft = Math.max(0, x - 40);
    }
    select({ r0: g.r0, c0: g.c0, r1: g.r1, c1: g.c1, ar: g.r0, ac: g.c0 }, render);
  }

  /** The cell, column head or row head under a point: {r, c} (-1 for a head). */
  function hit(clientX, clientY) {
    const rect = grid.getBoundingClientRect();
    const gx = clientX - rect.left;
    const gy = clientY - rect.top;
    const { colX, rowY, RH, top, fr, fc } = geo;
    const FW = colX[fc];
    const FH = rowY[fr];
    let c = -1;
    let r = -1;
    if (gx >= RH) {
      const x = gx - RH < FW ? gx - RH : gx - RH - FW + scroller.scrollLeft + FW;
      c = Math.min(geo.nc - 1, Math.max(0, upper(colX, x) - 1));
    }
    if (gy >= top) {
      const y = gy - top < FH ? gy - top : gy - top - FH + scroller.scrollTop + FH;
      r = Math.min(geo.nr - 1, Math.max(0, upper(rowY, y) - 1));
    }
    return { r, c };
  }

  let drag = null;
  grid.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const pin = e.target.closest(".pin");
    if (pin) return void showThread(pin.dataset.thread);
    const pic = e.target.closest(".pic");
    if (pic) {
      state.wholeFile = false;
      select({ kind: "image", n: Number(pic.dataset.n) });
      if (EMBED) openBox();
      return;
    }
    // The scroll bars.
    if (e.target === scroller && (e.offsetX > scroller.clientWidth || e.offsetY > scroller.clientHeight)) return;
    const { r, c } = hit(e.clientX, e.clientY);
    grid.focus({ preventScroll: true });
    state.wholeFile = false;
    const prev = state.sel && state.sel.kind !== "image" ? state.sel : null;
    if (r === -1 && c === -1) return void select({ r0: 0, c0: 0, r1: Infinity, c1: Infinity, ar: 0, ac: 0 });
    let sel;
    if (r === -1) sel = e.shiftKey && prev ? { ...prev, c0: prev.ac, c1: c, r0: 0, r1: Infinity } : { r0: 0, r1: Infinity, c0: c, c1: c, ar: 0, ac: c };
    else if (c === -1) sel = e.shiftKey && prev ? { ...prev, r0: prev.ar, r1: r, c0: 0, c1: Infinity } : { r0: r, r1: r, c0: 0, c1: Infinity, ar: r, ac: 0 };
    else sel = e.shiftKey && prev ? { ...prev, r0: prev.ar, c0: prev.ac, r1: r, c1: c } : { r0: r, c0: c, r1: r, c1: c, ar: r, ac: c };
    drag = { kind: r === -1 ? "col" : c === -1 ? "row" : "cell", sel };
    grid.setPointerCapture(e.pointerId);
    select(sel);
    e.preventDefault();
  });
  grid.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const { r, c } = hit(e.clientX, e.clientY);
    const s = drag.sel;
    let sel;
    if (drag.kind === "col") sel = { ...s, c0: s.ac, c1: Math.max(0, c) };
    else if (drag.kind === "row") sel = { ...s, r0: s.ar, r1: Math.max(0, r) };
    else sel = { ...s, r0: s.ar, c0: s.ac, r1: Math.max(0, r), c1: Math.max(0, c) };
    select(sel);
  });
  const endDrag = () => {
    const was = drag;
    drag = null;
    tellShell();
    return was;
  };
  grid.addEventListener("pointerup", () => {
    // Embedded: what was clicked or dragged over takes a comment at once.
    if (endDrag() && EMBED) openBox();
  });
  grid.addEventListener("pointercancel", endDrag);
  grid.addEventListener("dblclick", (e) => {
    if (e.target.closest(".pin")) return;
    if (EMBED) return void openBox();
    focusComposer();
  });
  scroller.addEventListener("scroll", () => draw(), { passive: true });
  addEventListener("resize", () => {
    resize();
    draw();
    if (shell.on) renderBox();
  });

  function switchSheet(i) {
    state.si = i;
    layout();
    scroller.scrollTop = 0;
    scroller.scrollLeft = 0;
    select({ r0: 0, c0: 0, r1: 0, c1: 0, ar: 0, ac: 0 }, false);
    remark();
  }

  $(".tabs").addEventListener("click", (e) => {
    const tab = e.target.closest(".tab");
    if (!tab) return;
    switchSheet(Number(tab.dataset.i));
    renderAll();
  });
  for (const b of app.querySelectorAll(".top .mode"))
    b.addEventListener("click", () => {
      if (b.dataset.mode === "comments") return void focusComposer();
      setMode(b.dataset.mode);
      if (b.dataset.mode === "check" && state.issueAt === -1 && state.issues.length) goIssue(0);
      if (b.dataset.mode === "changes" && state.changeAt === -1 && changeList().length) goChange(0);
    });
  if (EMBED) {
    for (const b of app.querySelectorAll(".fx .mode"))
      b.addEventListener("click", () => {
        const m = b.dataset.mode;
        if (state.mode === m) return void setPanel(false);
        setMode(m, false);
        setPanel(true, m);
        if (m === "check" && state.issueAt === -1 && state.issues.length) goIssue(0);
        if (m === "changes" && state.changeAt === -1 && changeList().length) goChange(0);
        renderAll();
      });
  }
  sendAllButton.addEventListener("click", () => sendAll());
  $(".path").addEventListener("click", async (e) => {
    const b = e.currentTarget;
    try {
      await navigator.clipboard.writeText(state.book.file);
      b.textContent = t("Copied");
      setTimeout(() => (b.textContent = state.book.file), 1200);
    } catch {
      // No clipboard: the path is on the page to read.
    }
  });

  // The panel.
  side.addEventListener("input", (e) => {
    const key = e.target.closest(".composer")?.dataset.key;
    if (key) state.texts[key] = e.target.value;
  });
  side.addEventListener("keydown", (e) => {
    const key = e.target.closest(".composer")?.dataset.key;
    if (!key) return;
    if (e.key === "Escape") {
      e.preventDefault();
      if (key.startsWith("edit:")) {
        state.editing = null;
        delete state.texts[key];
        renderPanel();
      }
      e.target.blur();
      grid.focus({ preventScroll: true });
      return;
    }
    if (key.startsWith("edit:")) {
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
  side.addEventListener("click", (e) => {
    const thread = e.target.closest(".thread")?.dataset.thread;
    if (e.target.closest(".submit")) return void submit(e.target.closest(".composer").dataset.key, "send");
    if (e.target.closest(".pend")) return void submit(e.target.closest(".composer").dataset.key, "pend");
    if (e.target.closest(".drop")) {
      state.target = null;
      state.wholeFile = true;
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
    if (e.target.closest(".edit")) {
      state.editing = thread;
      state.texts["edit:" + thread] = lastOf(state.threads.find((x) => x.id === thread)).text;
      renderPanel();
      return void side.querySelector(`.composer[data-key="edit:${CSS.escape(thread)}"] textarea`)?.focus();
    }
    if (e.target.closest(".cancel")) {
      state.editing = null;
      delete state.texts["edit:" + thread];
      return void renderPanel();
    }
    if (e.target.closest(".save")) return void saveEdit(thread);
    if (e.target.closest(".fix")) return void askFix(true);
    if (e.target.closest(".fix-pend")) return void askFix(false);
    if (e.target.closest(".restore")) {
      state.texts.new = t("Put the file back as it was when I opened it ({time}).", { time: state.diff?.since ? clock(state.diff.since) : "" });
      state.target = null;
      state.wholeFile = true;
      setMode("comments");
      return void side.querySelector('.composer[data-key="new"] textarea')?.focus();
    }
    const issue = e.target.closest(".issue");
    if (issue && !e.target.closest("button")) return void goIssue(Number(issue.dataset.i));
    const chg = e.target.closest(".chg");
    if (chg) return void goChange(Number(chg.dataset.i));
    if (thread && thread !== state.active) showThread(thread);
  });

  // Keys on the sheet.
  document.addEventListener("keydown", (e) => {
    if (keyAction(e) === "all" && !e.target.closest?.(".composer")) {
      e.preventDefault();
      return void sendAll();
    }
    if (e.target.closest?.("textarea, input")) return;
    if (e.metaKey || e.ctrlKey) {
      if (e.key.toLowerCase() === "c" && state.sel && state.sel.kind !== "image") copySelection();
      return;
    }
    if (EMBED) {
      // Esc closes the box, else it is the host's; Enter or C comments on what is selected.
      if (e.key === "Escape") {
        e.preventDefault();
        if (state.box) closeBox();
        else if (shell.on && (state.active || state.mode !== "comments")) shellAsks.unpoint();
        else tell("escapeUnhandled");
        return;
      }
      if ((e.key === "Enter" || e.key.toLowerCase() === "c") && !e.altKey && state.sel && (state.mode === "comments" || document.activeElement === grid)) {
        e.preventDefault();
        return void openBox();
      }
    }
    if (state.mode === "check" && (e.key === "ArrowDown" || e.key === "ArrowUp") && e.altKey === false && document.activeElement !== grid) {
      e.preventDefault();
      return void goIssue(state.issueAt + (e.key === "ArrowDown" ? 1 : -1));
    }
    if (state.mode === "check" && e.key === "Enter" && document.activeElement !== grid) {
      e.preventDefault();
      return void askFix(!e.altKey);
    }
    if (state.mode === "changes" && (e.key === "ArrowDown" || e.key === "ArrowUp") && document.activeElement !== grid) {
      e.preventDefault();
      return void goChange(state.changeAt + (e.key === "ArrowDown" ? 1 : -1));
    }
    if (state.mode === "changes" && e.key.toLowerCase() === "d") {
      state.showOld = !state.showOld;
      return void draw();
    }
    if (e.key.toLowerCase() === "c" && !e.altKey) {
      e.preventDefault();
      return void focusComposer();
    }
    const move = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[e.key];
    if (move && state.sel && state.sel.kind !== "image") {
      e.preventDefault();
      const s = state.sel;
      const clamp = (v, n) => Math.max(0, Math.min(n - 1, v));
      if (e.shiftKey) {
        const r1 = s.r1 === Infinity ? s.r1 : clamp((s.r0 === s.ar ? s.r1 : s.r0) + move[0], geo.nr);
        const c1 = s.c1 === Infinity ? s.c1 : clamp((s.c0 === s.ac ? s.c1 : s.c0) + move[1], geo.nc);
        select({ ...s, r0: s.ar, c0: s.ac, r1, c1 });
      } else {
        const r = clamp(s.ar + move[0], geo.nr);
        const c = clamp(s.ac + move[1], geo.nc);
        goTo({ r0: r, r1: r, c0: c, c1: c });
      }
    }
    if (e.key === "Escape") select(null);
  });

  function copySelection() {
    const s = state.sel;
    const r1 = Math.min(s.r1, sheet().rows - 1, s.r0 + 5000);
    const c1 = Math.min(s.c1, sheet().cols - 1);
    const lines = [];
    for (let r = s.r0; r <= r1; r++) {
      const row = [];
      for (let c = s.c0; c <= c1; c++) row.push(cellOf(r, c)?.w ?? "");
      lines.push(row.join("\t"));
    }
    navigator.clipboard?.writeText(lines.join("\n")).catch(() => {});
  }

  // -- in a shell: what it is told, and what it asks for (docs/EMBED.md, sections 10 and 11) --

  /** One of the shell's six states. */
  const shellState = (x) => shell.threads([x], { nameOf: () => ({}) }).items[0]?.state;
  /** The problem of Check in hand (null: none). */
  const issueNow = () => (state.mode === "check" ? (state.issues[state.issueAt] ?? null) : null);
  const issueAnchor = (x) => ({ sheet: x.sheet, range: x.cells.slice(0, 200).join(","), kind: "cells", check: x.kind });
  /** What is pointed at: the box's place, or the cells of the problem in hand. */
  const pointed = () => state.box?.anchor ?? (issueNow() ? issueAnchor(issueNow()) : null);
  /** A place in words; the cells of a problem: the first of them. */
  function namePlace(a) {
    const g = a.kind === "image" ? [] : ranges(a.range);
    if (g.length < 2) return cut(placeName(a), 60);
    return g.slice(0, 3).map((x) => placeName({ ...a, range: rangeText(x) })).join(", ") + (g.length > 3 ? " " + t("and {n} more", { n: g.length - 3 }) : "");
  }
  /** Where a comment is now, in words (its cells may have moved since). */
  function nameOf(a) {
    if (!a) return { board: "", where: "" };
    const p = a.place;
    const name = namePlace(p?.range ? { ...a, range: p.range } : a);
    const note = p?.status === "lost" ? t("Moved") : p?.status === "moved" && a.range ? t("was {range}", { range: a.range }) : "";
    return { board: p?.sheet ?? a.sheet ?? "", where: [name, note].filter(Boolean).join(" · ") };
  }

  /** What `selected` says: the place in hand, the problems Check found, and the file. */
  function shellSelected() {
    const s = sheet();
    const field = (label, value, mono = false) => ({ type: "field", label, value: cut(value, 900), mono });
    const button = (bid, label, main = false) => ({ type: "button", id: bid, label, main });
    const sections = [];
    const a = state.box?.anchor ?? null;
    const issue = issueNow();
    if (a) {
      const items = [];
      const sel = a.kind === "image" ? null : ranges(a.range)[0];
      if (a.kind === "image") {
        const img = s.images[a.image];
        if (img?.descr) items.push({ type: "text", text: img.descr });
        if (img) items.push(field(t("Type"), (img.format || "?").toUpperCase()));
      } else if (sel) {
        if (kindOf(sel) === "cell") {
          const v = cellOf(sel.r0, sel.c0);
          items.push(field(t("Value"), v?.w || t("empty")));
          if (v?.f !== undefined) items.push(field(t("Formula"), "=" + v.f, true));
          else if (v?.x !== undefined && v.x !== v.w) items.push(field(t("Formula"), v.x, true));
          if (v?.t === "s" && /^\s/.test(v.w)) items.push({ type: "text", tone: "wait", text: t("text, leading space") });
          else if (v?.t === "s" && /\s$/.test(v.w)) items.push({ type: "text", tone: "wait", text: t("text, trailing space") });
          else if (v?.n) items.push({ type: "text", tone: "wait", text: t("no result here: Excel works it out when it opens the file") });
          const ch = changed.get(sel.r0 * 16384 + sel.c0);
          if (ch) items.push(field(t("Before"), showCell(ch.before), true));
        } else if (sel.r1 !== Infinity && sel.c1 !== Infinity) items.push(field(t("Size"), t("{rows} rows × {cols} columns", { rows: sel.r1 - sel.r0 + 1, cols: sel.c1 - sel.c0 + 1 })));
        // The column it is in: what it is called, what it holds.
        const p = sel.c0 === sel.c1 ? s.profile[sel.c0] : null;
        if (p?.filled > 0) {
          const d = describeColumn(p);
          if (p.name) items.push(field(t("Column"), p.name));
          items.push(field(t("Type"), [d.type, d.detail].filter(Boolean).join(" · ")));
        }
      }
      sections.push({ title: `${a.sheet} › ${placeName(a)}`, items });
    }
    if (state.issues.length) {
      const multi = state.book.sheets.length > 1;
      const items = [{ type: "list", id: "issue", items: state.issues.slice(0, 199).map((x, i) => ({ id: String(i), label: issueTitle(x), note: cut((multi ? x.sheet + "!" : "") + x.cells[0], 24), mark: x.level === "error" ? "bad" : "wait", now: x === issue })) }];
      if (state.issues.length > 199) items.push({ type: "text", tone: "dim", text: t("and {n} more", { n: state.issues.length - 199 }) });
      const found = { title: t("Problems found"), note: String(state.issues.length), items };
      if (issue) sections.push({ title: issueTitle(issue), note: issue.cells.length > 4 || issue.more ? t("and {n} more", { n: Math.max(0, issue.cells.length - 1) + (issue.more ?? 0) }) : "", items: [field(t("Cells"), issue.cells.slice(0, 4).join(", "), true), { type: "text", text: issueDetail(issue) }, button("fix", t("Ask agent to fix"), true), button("fix-pend", t("Add to pending"))] });
      sections.push(found);
    }
    // How big it is and what is not shown stay under the sheet.
    if (state.diff?.count) {
      const title = t("The copy from {time} is kept. Restore puts the file back as it was: the agent does it.", { time: clock(state.diff.since) });
      sections.push({ title: t("This file"), items: [{ ...button("restore", t("Ask to put the file back")), title }] });
    }
    const at = pointed();
    return { name: at ? namePlace(at) : "", board: at?.sheet ?? "", sections };
  }

  const sheetName = (x) => (x.hidden ? `${x.name} (${t("hidden")})` : x.name);
  let shellDue = 0;
  function tellShell() {
    if (!shell.on || shellDue) return;
    shellDue = setTimeout(() => {
      shellDue = 0;
      // Not while a selection is being dragged: once, where it ends.
      if (drag) return;
      const b = state.book;
      const options = b.sheets.map((x, i) => ({ id: String(i), label: sheetName(x) }));
      const now = String(state.si);
      // More sheets than a row of views holds: a menu.
      const few = options.length <= 6;
      shell.tell("work", { kind: "sheet", title: b.name, path: b.file });
      shell.tell("views", few ? { items: options, now } : { items: [], now: "" });
      shell.tell("tools", {
        items: [
          ...(few ? [] : [{ type: "choice", id: "sheet", options, now }]),
          ...(state.issues.length ? [{ type: "button", id: "check", label: t("Check {n}", { n: state.issues.length }), title: t("Next problem") }] : []),
        ],
      });
      shell.tell("selected", shellSelected());
      shell.tell("threads", shell.threads(state.threads.map((x) => (x.anchor ? { ...x, anchor: { ...x.anchor, place: x.place } } : x)), { active: state.active, listening: state.listening, nameOf }));
      const multi = b.sheets.length > 1;
      shell.tell("changes", {
        items: changeList().map((x, i) => ({
          id: changeKey(x),
          title: x.label,
          where: [multi ? x.sheet : "", x.where ?? x.range ?? ""].filter(Boolean).join(" › "),
          ...(x.del && x.before !== undefined ? { before: String(x.before) } : {}),
          ...(x.ins && x.after !== undefined ? { after: String(x.after) } : {}),
          actions: x.range || x.row !== undefined ? [{ type: "button", id: `change:${i}`, label: t("Look at it"), look: true }] : [],
        })),
        clear: { type: "button", id: "seen", label: t("Mark all as seen") },
      });
    }, 30);
  }

  const shellAsks = {
    setView: (view) => {
      const i = Number(view);
      if (!state.book.sheets[i] || i === state.si) return;
      shellAsks.unpoint();
      switchSheet(i);
      renderAll();
    },
    act: (name, value) => {
      const key = String(name);
      const look = (mode, go) => {
        closeBox();
        state.active = null;
        setMode(mode, false);
        go();
      };
      if (key === "sheet") shellAsks.setView(value);
      else if (key === "check") look("check", () => goIssue(state.issueAt + 1));
      else if (key === "issue") look("check", () => goIssue(Number(value)));
      else if (key === "fix") askFix(true);
      else if (key === "fix-pend") askFix(false);
      else if (key.startsWith("change:")) look("changes", () => goChange(Number(key.slice("change:".length))));
      else if (key === "seen") {
        const known = JSON.stringify([...seenChanges, ...changeList().map(changeKey)].slice(-5000));
        seenChanges = new Set(JSON.parse(known));
        state.changeAt = -1;
        try {
          localStorage.setItem(SEEN, known);
        } catch {
          // Nowhere to keep it: seen for as long as the page is open.
        }
        renderAll();
      } else if (key === "restore") {
        // The page never writes the file: a comment on the whole file asks for it, kept for the person to send.
        act({ op: "new", anchor: null, text: t("Put the file back as it was when I opened it ({time}).", { time: state.diff?.since ? clock(state.diff.since) : "" }), send: false }).catch((e) => console.error(e));
      }
    },
    say: async (text, { send = true } = {}) => {
      const b = state.box;
      const anchor = pointed();
      try {
        await act({ op: "new", anchor, text, send });
      } catch (e) {
        console.error(e);
        return false;
      }
      if (send) tell("commentsSent", { items: [sentItem(anchor, text)] });
      // The place is done with, unless words of its own are still in its box.
      if (b && state.box === b && !(state.boxTexts.get(b.key) ?? "").trim()) closeBox();
      if (!b && anchor) shellAsks.unpoint();
      return true;
    },
    thread: async (threadId, op, text) => {
      if (op === "show") return void showThread(threadId);
      const x = state.threads.find((y) => y.id === threadId);
      if (!x || !["reply", "edit", "resolve", "send", "unsend", "drop"].includes(op)) return false;
      try {
        if (op === "send") await sendOne(threadId);
        else if (op === "reply") {
          await act({ op: "say", id: threadId, text, send: true });
          tell("commentsSent", { items: [sentItem(x.anchor, text)] });
        } else await act(op === "edit" ? { op, id: threadId, text } : { op, id: threadId });
        return true;
      } catch (e) {
        console.error(e);
        return false;
      }
    },
    unpoint: () => {
      closeBox();
      state.active = null;
      state.issueAt = -1;
      state.changeAt = -1;
      setMode("comments");
    },
  };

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
      draw();
      showTabs();
      showTop();
      renderPanel();
    } catch {
      // The server is away for a moment: what was last read stays.
    }
  }

  async function loadReview() {
    try {
      const [c, d] = await Promise.all([api.check(id), api.diff(id)]);
      state.issues = c.issues;
      state.diff = d;
      if (state.issueAt >= state.issues.length) state.issueAt = state.issues.length - 1;
      const n = changeList().length;
      if (state.changeAt >= n) state.changeAt = n - 1;
      removedAt = new Map();
      for (const s of d.sheets) if (s.name === sheet().name) for (const x of s.rowsRemoved) removedAt.set(x.at - 1, `${t("Row removed")}: ${x.values}`);
    } catch (e) {
      console.error(e);
    }
  }

  layout();
  state.sel = { r0: 0, c0: 0, r1: 0, c1: 0, ar: 0, ac: 0, kind: "cell" };
  state.target = anchorOfSel(state.sel);
  await Promise.all([loadReview(), loadComments()]);
  renderAll();
  grid.focus({ preventScroll: true });
  if (EMBED) {
    window.tomeEmbed = {
      setTheme: (theme) => {
        applyTheme(theme);
        draw();
      },
      closeBubble: () => void closeBox(),
      sendAll: () => void sendAll(),
      showPanel: (on) => void setPanel(on ?? !app.classList.contains("panel-open")),
      focusBoard: (name) => {
        const i = state.book.sheets.findIndex((x) => x.name === name);
        if (i === -1) return;
        if (i !== state.si) switchSheet(i);
        renderAll();
      },
      ...(shell.on ? shellAsks : {}),
    };
    if (drawn()) maybeReady();
  }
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

  // Follows the file: what an agent writes shows, the changed cells marked.
  for (;;) {
    if (EMBED && document.hidden) await shown();
    try {
      waiting = EMBED ? new AbortController() : null;
      const r = await api.wait(id, state.book.rev, waiting?.signal);
      if (r.rev === null) {
        root.innerHTML = `<div class="center"><div>${esc(t("This file was removed."))}</div><a href="/" target="_top">${esc(t("All files"))}</a></div>`;
        return;
      }
      if (r.rev === state.book.rev) continue;
      const name = sheet().name;
      const keep = { top: scroller.scrollTop, left: scroller.scrollLeft, sel: state.sel };
      state.book = await api.book(id);
      state.rows.clear();
      const si = state.book.sheets.findIndex((s) => s.name === name);
      state.si = si === -1 ? Math.max(0, state.book.sheets.findIndex((s) => !s.hidden)) : si;
      layout();
      scroller.scrollTop = keep.top;
      scroller.scrollLeft = keep.left;
      state.sel = keep.sel;
      state.seen = "";
      await Promise.all([loadReview(), loadComments()]);
      renderAll();
    } catch (e) {
      if (EMBED && e?.name === "AbortError") continue;
      await sleep(2000);
    }
  }
}

const m = location.pathname.match(/^\/d\/([0-9a-f]{16})\/?$/);
if (m) showBook(m[1]);
else showList();
