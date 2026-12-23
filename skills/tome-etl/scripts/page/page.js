// The page: `/` lists the opened projects, `/p/<id>` shows one. On the left
// its models, sources, seeds, snapshots and plans (or what `review` found);
// in the middle the graph of who reads whom, whole when it is small, else
// the chosen model with a few levels around it; under it the chosen model:
// its files, columns, tests with their last result, and its SQL. On the
// right the comments, on a model or one of its columns, which an agent
// answers. It reads what dbt wrote and follows it: a new `dbt parse` shows.
// An app can embed it (`?embed=team`, docs/EMBED.md): see "embedded in an app".

// ---- words ----

const zh = {
  "Lineage": "血缘",
  "Pick a model in Models: what it reads and what reads it is drawn here.": "到「模型」里选一个，这里画它的上下游。",
  "What is drawn": "画哪些",
  "Project": "项目",
  "Look at it": "看这个",
  "Mark all as seen": "都看过了",
  "New": "新的",
  "Taken out": "去掉了",
  "{n} models here: too many to draw at once. Pick one in Models, or choose a folder.": "这里有 {n} 个模型，一次画不下。到「模型」里选一个，或者选一个目录。",
  "Projects": "项目",
  "No project is open. An agent opens one with the tome-etl skill.": "还没有打开的项目。让 agent 用 tome-etl skill 打开一个。",
  "{n} models": "{n} 个模型",
  "{n} planned": "{n} 个计划中",
  "{n} to review": "{n} 处待检视",
  "{n} open comments": "{n} 条未解决的评论",
  "not parsed yet": "还没 parse",
  "All projects": "全部项目",
  "This project was removed.": "这个项目被移除了。",
  "The project could not be opened.": "项目打不开。",
  "parsed {when}": "{when} parse",
  "Files changed since: run parse": "之后文件有改动：重新 parse",
  "{n} problems in tome-etl.json": "tome-etl.json 里有 {n} 个问题",
  "Comments": "评论",
  "Models": "模型",
  "Review": "检视",
  "Search": "搜索",
  "All folders": "全部目录",
  "All tags": "全部 tag",
  "Nothing matches.": "没有符合的。",
  "{n} more: narrow the search": "还有 {n} 个：缩小搜索范围",
  "Nothing to review.": "没有要检视的。",
  "Whole project": "整个项目",
  "Around the selected": "选中的上下游",
  "Reads": "上游",
  "Read by": "下游",
  "all": "全部",
  "Planned": "计划中",
  "Passing": "通过",
  "Failing": "失败",
  "To review": "待检视",
  "No manifest yet. Run dbt parse in the project (the agent: parse).": "还没有 manifest。在项目里跑 dbt parse（agent：parse）。",
  "target/manifest.json could not be read. Run dbt parse again.": "target/manifest.json 读不了。重新跑 dbt parse。",
  "{n} models here: too many to draw at once. Pick one on the left, or a folder.": "这里有 {n} 个模型，一次画不下。在左边选一个，或者选一个目录。",
  "Nothing to draw.": "没有可画的。",
  "more beyond": "外面还有",
  "Only the nearest {n} are drawn.": "只画了最近的 {n} 个。",
  "not written yet": "还没写",
  "not found": "找不到",
  "no tests": "没有测试",
  "{n} tests": "{n} 个测试",
  "{n} failing": "{n} 个失败",
  "{n} warn": "{n} 个警告",
  "Select a model.": "点一个模型。",
  "Comment": "评论",
  "Comment on this column": "评论这一列",
  "File": "文件",
  "Properties": "属性文件",
  "Relation": "表",
  "Key": "主键",
  "from a constraint": "来自约束",
  "from unique_key": "来自 unique_key",
  "from its tests": "来自测试",
  "planned": "计划",
  "Tags": "Tag",
  "Last run": "最近一次运行",
  "{n} rows": "{n} 行",
  "Size": "大小",
  "One row": "一行是",
  "Watermark": "水位列",
  "Freshness": "新鲜度",
  "warn after {a}": "超过 {a} 警告",
  "error after {a}": "超过 {a} 报错",
  "not set": "没设",
  "newest row {when}": "最新一行 {when}",
  "Settings": "配置",
  "Note": "备注",
  "Package": "包",
  "(none)": "（无）",
  "Columns": "列",
  "Type": "类型",
  "Description": "说明",
  "Tests": "测试",
  "No columns are described.": "没有写列的说明。",
  "in the warehouse, not described": "库里有，没写说明",
  "SQL": "SQL",
  "Compiled": "编译后",
  "No SQL.": "没有 SQL。",
  "Not written yet. The agent writes {file} from this plan (scaffold).": "还没写。agent 会按这个计划生成 {file}（scaffold）。",
  "Written: this plan can be taken out of tome-etl.json.": "已经写出来了：可以从 tome-etl.json 里去掉这个计划。",
  "Not compiled: dbt compile writes it.": "还没编译：dbt compile 之后才有。",
  "No tests.": "没有测试。",
  "not run": "没跑过",
  "whole model": "整个模型",
  "No tests at all": "完全没有测试",
  "No test of its key": "没有主键测试",
  "Key not tested": "主键没测全",
  "Unique but may be null": "unique 但可能为空",
  "No description": "没有说明",
  "Incremental without a unique key": "增量模型没有 unique_key",
  "Source without freshness": "来源没有 freshness",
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
  "Agent replied": "Agent 已回",
  "Editing": "编辑中",
  "Sent": "已发",
  "Sent together: {n} · {time}": "一起发的 {n} 条 · {time}",
  "only you can see these; {key} sends them together": "只有你看得到，{key} 一起发",
  "the agent takes them in order next time it checks": "Agent 下次来取时按顺序一起拿走",
  "Ask about this project, or say what to change.": "对这个项目提问，或者说要怎么改。",
  "What about this model? Ask, or say what to change.": "这个模型怎么了？提问，或者说要怎么改。",
  "Reply": "回复",
  "Resolve": "解决",
  "Agent": "Agent",
  "You": "你",
  "Whole project, not one model": "整个项目",
  "Drop this place": "不针对这里",
  "No comments yet. Select a model and press Comment.": "还没有评论。选一个模型，按「评论」。",
  "Pick a model; press Comment on it, or + on one of its columns, to tell the agent what to change.": "选一个模型，按「评论」或某一列的 +，告诉 agent 要怎么改。",
  "column {name}": "列 {name}",
  "What about this column? Ask, or say what to change.": "这一列怎么了？提问，或者说要怎么改。",
  "Close comment": "关闭评论",
  "Send comment": "发送评论",
};
const ja = {
  "Lineage": "リネージ",
  "Pick a model in Models: what it reads and what reads it is drawn here.": "「モデル」で 1 つ選ぶと、その上流と下流をここに描きます。",
  "What is drawn": "描く範囲",
  "Project": "プロジェクト",
  "Look at it": "これを見る",
  "Mark all as seen": "すべて確認済みにする",
  "New": "新しい",
  "Taken out": "取り除かれた",
  "{n} models here: too many to draw at once. Pick one in Models, or choose a folder.": "ここには {n} 個のモデルがあり、一度に描けません。「モデル」で 1 つ選ぶか、フォルダを選んでください。",
  "Projects": "プロジェクト",
  "No project is open. An agent opens one with the tome-etl skill.": "開いているプロジェクトはありません。agent が tome-etl skill で開きます。",
  "{n} models": "モデル {n} 個",
  "{n} planned": "計画中 {n} 個",
  "{n} to review": "要確認 {n} 件",
  "{n} open comments": "未解決のコメント {n} 件",
  "not parsed yet": "まだ parse していません",
  "All projects": "すべてのプロジェクト",
  "This project was removed.": "このプロジェクトは一覧から外されました。",
  "The project could not be opened.": "プロジェクトを開けません。",
  "parsed {when}": "{when} に parse",
  "Files changed since: run parse": "その後ファイルが変わっています：parse し直す",
  "{n} problems in tome-etl.json": "tome-etl.json に問題が {n} 件",
  "Comments": "コメント",
  "Models": "モデル",
  "Review": "レビュー",
  "Search": "検索",
  "All folders": "すべてのフォルダ",
  "All tags": "すべてのタグ",
  "Nothing matches.": "該当なし。",
  "{n} more: narrow the search": "あと {n} 個：検索を絞ってください",
  "Nothing to review.": "確認するものはありません。",
  "Whole project": "プロジェクト全体",
  "Around the selected": "選んだモデルの前後",
  "Reads": "上流",
  "Read by": "下流",
  "all": "すべて",
  "Planned": "計画中",
  "Passing": "成功",
  "Failing": "失敗",
  "To review": "要確認",
  "No manifest yet. Run dbt parse in the project (the agent: parse).": "manifest がまだありません。プロジェクトで dbt parse を実行します（agent：parse）。",
  "target/manifest.json could not be read. Run dbt parse again.": "target/manifest.json を読めません。dbt parse をやり直してください。",
  "{n} models here: too many to draw at once. Pick one on the left, or a folder.": "ここにはモデルが {n} 個あり、一度に描けません。左で 1 つ選ぶか、フォルダを選んでください。",
  "Nothing to draw.": "描くものがありません。",
  "more beyond": "この先にもあります",
  "Only the nearest {n} are drawn.": "近い {n} 個だけ描いています。",
  "not written yet": "未作成",
  "not found": "見つかりません",
  "no tests": "テストなし",
  "{n} tests": "テスト {n} 個",
  "{n} failing": "失敗 {n} 個",
  "{n} warn": "警告 {n} 個",
  "Select a model.": "モデルを選んでください。",
  "Comment": "コメント",
  "Comment on this column": "この列にコメント",
  "File": "ファイル",
  "Properties": "プロパティファイル",
  "Relation": "テーブル",
  "Key": "キー",
  "from a constraint": "制約から",
  "from unique_key": "unique_key から",
  "from its tests": "テストから",
  "planned": "計画",
  "Tags": "タグ",
  "Last run": "直近の実行",
  "{n} rows": "{n} 行",
  "Size": "サイズ",
  "One row": "1 行は",
  "Watermark": "ウォーターマーク列",
  "Freshness": "鮮度",
  "warn after {a}": "{a} を超えたら警告",
  "error after {a}": "{a} を超えたらエラー",
  "not set": "未設定",
  "newest row {when}": "最新の行 {when}",
  "Settings": "設定",
  "Note": "メモ",
  "Package": "パッケージ",
  "(none)": "（なし）",
  "Columns": "列",
  "Type": "型",
  "Description": "説明",
  "Tests": "テスト",
  "No columns are described.": "列の説明がありません。",
  "in the warehouse, not described": "DB にはあるが説明なし",
  "SQL": "SQL",
  "Compiled": "コンパイル後",
  "No SQL.": "SQL はありません。",
  "Not written yet. The agent writes {file} from this plan (scaffold).": "未作成です。agent がこの計画から {file} を作ります（scaffold）。",
  "Written: this plan can be taken out of tome-etl.json.": "作成済み：この計画は tome-etl.json から外せます。",
  "Not compiled: dbt compile writes it.": "未コンパイル：dbt compile で作られます。",
  "No tests.": "テストはありません。",
  "not run": "未実行",
  "whole model": "モデル全体",
  "No tests at all": "テストが 1 つもない",
  "No test of its key": "キーのテストがない",
  "Key not tested": "キーのテストが足りない",
  "Unique but may be null": "unique だが null があり得る",
  "No description": "説明がない",
  "Incremental without a unique key": "増分モデルに unique_key がない",
  "Source without freshness": "ソースに freshness がない",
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
  "Agent replied": "Agent 返信済み",
  "Editing": "編集中",
  "Sent": "送信済み",
  "Sent together: {n} · {time}": "まとめて送信 {n} 件 · {time}",
  "only you can see these; {key} sends them together": "あなたにだけ見えます。{key} でまとめて送信",
  "the agent takes them in order next time it checks": "次に Agent が見に来たとき、順番にまとめて受け取ります",
  "Ask about this project, or say what to change.": "このプロジェクトについて質問するか、直したい点を書いてください。",
  "What about this model? Ask, or say what to change.": "このモデルについて質問するか、直したい点を書いてください。",
  "Reply": "返信",
  "Resolve": "解決",
  "Agent": "Agent",
  "You": "あなた",
  "Whole project, not one model": "プロジェクト全体",
  "Drop this place": "ここに限らない",
  "No comments yet. Select a model and press Comment.": "コメントはまだありません。モデルを選んで「コメント」を押します。",
  "Pick a model; press Comment on it, or + on one of its columns, to tell the agent what to change.": "モデルを選び、「コメント」か列の + を押して、直したい点を agent に伝えます。",
  "column {name}": "列 {name}",
  "What about this column? Ask, or say what to change.": "この列について質問するか、直したい点を書いてください。",
  "Close comment": "コメントを閉じる",
  "Send comment": "コメントを送信",
};
export const tables = { zh, ja };
// ---- embedded in an app ----
// `?embed=team`, or a host object an app put in before the page's scripts
// (`window.tomeHost`: `{embed, lang, theme, post(message)}`). Then the page is
// the project alone: no bar, a comment box at the model or the column, the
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
/** Embedded: comments that went to the agent's queue, as the host shows them ({board, where, text}, cut to its sizes). */
function tellSent(items) {
  if (!EMBED || !items.length) return;
  const cut = (s, n) => String(s ?? "").slice(0, n);
  tell("commentsSent", { items: items.slice(0, 20).map((x) => ({ board: cut(x.board, 120), where: cut(x.where, 120), text: cut(x.text, 2000) })) });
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
/** The app draws the bar, the comments and the details itself (docs/EMBED.md, sections 9–12): it is told them. */
const shell = EMBED && host?.shell ? (await import("/__tome/embed.js")).shellOf(host, tell) : { on: false, tell() {} };
const language = (EMBED && host?.lang) || navigator.language || "en";
const lang = language.startsWith("zh") ? "zh" : language.startsWith("ja") ? "ja" : "en";
function t(text, values = {}) {
  let out = tables[lang]?.[text] ?? text;
  for (const [k, v] of Object.entries(values)) out = out.replace(`{${k}}`, String(v));
  return out;
}

// Embedded: the host hears `ready` once the project is drawn (or after a few seconds), with its number of models.
let toldReady = false;
let readyModels = null;
function maybeReady() {
  if (!EMBED || toldReady) return;
  toldReady = true;
  // After the next paint; a page drawn off screen paints no frame, so a timer too.
  let said = false;
  const go = () => {
    if (said) return;
    said = true;
    tell("ready", { ...(readyModels === null ? {} : { boards: readyModels }), hint: t("Pick a model; press Comment on it, or + on one of its columns, to tell the agent what to change.") });
  };
  requestAnimationFrame(() => requestAnimationFrame(go));
  setTimeout(go, 120);
}
if (EMBED) setTimeout(maybeReady, 4000);

// ---- the server ----

const WRITE = { "content-type": "application/json", "x-tome-etl": "1" };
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
  if (EMBED && lost) {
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
const q = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v !== null && v !== undefined)).toString();
const api = {
  projects: () => call("/api/projects"),
  project: (id, rev, signal) => call("/api/project?" + q({ id, rev }), signal ? { signal } : undefined),
  graph: (id, params) => call("/api/graph?" + q({ id, ...params })),
  node: (id, node) => call("/api/node?" + q({ id, node })),
  comments: (id) => call("/api/comments?" + q({ id })),
  comment: (id, body) => call("/api/comments?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
};

// ---- small things ----

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const root = document.getElementById("root");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const gone = (text) => {
  root.innerHTML = `<div class="center"><div>${esc(text)}</div><a href="/"${shell.on ? ' target="_top"' : ""}>${esc(t("All projects"))}</a></div>`;
  maybeReady();
};
const pad = (n) => String(n).padStart(2, "0");
const when = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const bytes = (n) => (n >= 1 << 30 ? `${(n / (1 << 30)).toFixed(1)} GB` : n >= 1 << 20 ? `${(n / (1 << 20)).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);
const count = (n) => Number(n).toLocaleString("en-US");
const FAILED = ["fail", "error", "runtime error"];
const PASSED = ["pass", "success"];

/** A finding's rule in the reader's words. */
const ruleText = (rule) =>
  ({
    "no-tests": t("No tests at all"),
    "no-key-test": t("No test of its key"),
    "key-not-tested": t("Key not tested"),
    "unique-without-not-null": t("Unique but may be null"),
    "no-description": t("No description"),
    "incremental-no-unique-key": t("Incremental without a unique key"),
    "source-no-freshness": t("Source without freshness"),
  })[rule] ?? rule;

/** What a node is, as the small label on it: a model's materialization, or its type. */
const chip = (n) => (n.type === "plan" ? (n.plan === "source" ? "source" : n.materialized ?? "model") : n.type === "unknown" ? "?" : n.materialized ?? n.type);

/** A node's state as its box and its list row show it: {cls, text}. */
function stateOf(n) {
  if (n.type === "plan") return { cls: "plan", text: t("not written yet") };
  if (n.type === "unknown") return { cls: "unknown", text: t("not found") };
  if (n.failing || FAILED.includes(n.status)) return { cls: "failed", text: n.failing ? t("{n} failing", { n: n.failing }) : n.status };
  const tests = n.tests ? t("{n} tests", { n: n.tests }) : n.type === "model" || n.type === "snapshot" ? t("no tests") : "";
  if (n.warned) return { cls: "warn", text: t("{n} warn", { n: n.warned }) };
  if (PASSED.includes(n.status)) return { cls: "ok", text: tests || n.status };
  return { cls: "", text: tests };
}

/** SQL with its Jinja and its comments marked. */
function sqlHtml(text) {
  return esc(text).replace(/(\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}|\{#[\s\S]*?#\})|(--[^\n]*)/g, (m, jinja, note) => (jinja ? `<span class="jinja">${jinja}</span>` : `<span class="note">${note}</span>`));
}

// ---- what a comment waits for (the same rules as the server's, the same in every tome skill) ----
// (`commentState`, not `stateOf`: this page's `stateOf` is a model's.)

/** "pending" (kept, not sent), "queued" (sent, no agent took it yet), "taken" (an agent got it), "answered" (the agent spoke last). */
const lastOf = (x) => x.messages[x.messages.length - 1];
const commentState = (x) => (lastOf(x)?.from !== "user" ? "answered" : !x.sent ? "pending" : !x.taken ? "queued" : "taken");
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
const X_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const UP_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M3.8 7.6L8 3.4l4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---- the list ----

async function showList() {
  document.title = t("Projects");
  let list;
  try {
    list = (await api.projects()).projects;
  } catch {
    return gone(t("The project could not be opened."));
  }
  root.innerHTML = `<div class="list"><h1>${esc(t("Projects"))}</h1>${
    list.length
      ? list
          .map(
            (p) =>
              `<a class="list-row" href="/p/${p.id}"><b>${esc(p.title)}</b><span class="mono dim">${esc(p.root)}</span><span class="dim small">${esc(p.missing ? t("not parsed yet") : t("{n} models", { n: p.models }))}${p.plans ? ` · ${esc(t("{n} planned", { n: p.plans }))}` : ""}${p.findings ? ` · ${esc(t("{n} to review", { n: p.findings }))}` : ""}${p.open ? ` · <span class="count">${esc(t("{n} open comments", { n: p.open }))}</span>` : ""}</span></a>`,
          )
          .join("")
      : `<p class="dim">${esc(t("No project is open. An agent opens one with the tome-etl skill."))}</p>`
  }</div>`;
  maybeReady();
}

// ---- one project ----

const COL = 244;
const ROW = 78;
const NODE_W = 192;
const NODE_H = 60;
const LANE = 20;
const LIST_MAX = 400;

function graphHtml(g, sel, lit, pins = {}) {
  const cols = Math.max(...g.nodes.map((s) => s.at[0])) + 1;
  const lanes = g.lanes ?? {};
  const rows = Math.max(...g.nodes.map((s) => s.at[1]), ...Object.values(lanes).flat().map((c) => c[1])) + 1;
  // a row with a box is a box tall; a row that only lines pass through is thin
  const boxRow = new Set(g.nodes.map((s) => s.at[1]));
  const top = [0];
  for (let r = 0; r < rows; r++) top.push(top[r] + (boxRow.has(r) ? ROW : LANE));
  const mid = (r) => top[r] + (boxRow.has(r) ? NODE_H / 2 : (LANE - 8) / 2);
  const w = (cols - 1) * COL + NODE_W;
  const h = top[rows] - (boxRow.has(rows - 1) ? ROW - NODE_H : 8);
  const pos = Object.fromEntries(g.nodes.map((s) => [s.id, [s.at[0] * COL, top[s.at[1]]]]));
  const lines = [];
  for (const s of g.nodes) {
    for (const n of s.deps) {
      if (!pos[n] || n === s.id) continue;
      const via = [];
      for (const [c, r] of lanes[`${n}>${s.id}`] ?? []) via.push([c * COL, mid(r)], [c * COL + NODE_W, mid(r)]);
      lines.push({ from: n, to: s.id, via, on: lit ? lit.has(n) && lit.has(s.id) : false });
    }
  }
  // the lines that leave or enter one box spread along its side, in the order of where they go or come from
  const port = (key, side, aim) => {
    const group = new Map();
    for (const l of lines) (group.get(l[key]) ?? group.set(l[key], []).get(l[key])).push(l);
    for (const [id, list] of group) {
      list.sort((a, b) => aim(a) - aim(b));
      const gap = list.length > 1 ? Math.min(10, (NODE_H - 24) / (list.length - 1)) : 0;
      list.forEach((l, i) => (l[side] = pos[id][1] + NODE_H / 2 + (i - (list.length - 1) / 2) * gap));
    }
  };
  const yOf = (id) => pos[id][1];
  port("from", "y1", (l) => (l.via.length ? l.via[0][1] : yOf(l.to)));
  port("to", "y2", (l) => (l.via.length ? l.via.at(-1)[1] : yOf(l.from)));
  const edges = lines.map((l) => {
    const pts = [[pos[l.from][0] + NODE_W, l.y1], ...l.via, [pos[l.to][0] - 3, l.y2]];
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const [[x1, y1], [x2, y2]] = [pts[i - 1], pts[i]];
      const k = (x2 - x1) / 2;
      d += i % 2 === 0 ? ` L${x2} ${y2}` : ` C${x1 + k} ${y1} ${x2 - k} ${y2} ${x2} ${y2}`;
    }
    return `<path class="${l.on ? "on" : lit ? "off" : ""}" d="${d}" marker-end="url(#ah${l.on ? "on" : ""})"/>`;
  });
  const nodes = g.nodes
    .map((s) => {
      const st = stateOf(s);
      const cls = ["node", st.cls, s.type, s.id === sel ? "sel" : "", lit && !lit.has(s.id) ? "faint" : "", s.own === false ? "pkg" : ""].filter(Boolean).join(" ");
      const more = (side, on) => (on ? `<i class="more ${side}" title="${esc(t("more beyond"))}"></i>` : "");
      return `<button class="${cls}" data-node="${esc(s.id)}" style="left:${pos[s.id][0]}px;top:${pos[s.id][1]}px" title="${esc(s.name)}">${more("up", s.moreUp)}${more("down", s.moreDown)}<span class="k ${esc(s.type)}">${esc(chip(s))}</span>${s.findings ? `<span class="flag" title="${esc(t("{n} to review", { n: s.findings }))}">${s.findings}</span>` : ""}<div class="t">${esc(s.name)}</div><div class="s">${esc(st.text)}</div></button>`;
    })
    .join("");
  // in a shell: the comments' marks on a model's corner, each a button of its own
  const marks = g.nodes.filter((s) => pins[s.id]).map((s) => `<div class="pins" style="left:${pos[s.id][0]}px;top:${pos[s.id][1]}px">${pins[s.id]}</div>`).join("");
  const marker = (id, color) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" style="fill:${color};stroke:none"/></marker>`;
  return `<div class="graph" style="width:${w}px;height:${h}px"><svg width="${w}" height="${h}" aria-hidden="true"><defs>${marker("ah", "var(--edge)")}${marker("ahon", "var(--sel)")}</defs>${edges.join("")}</svg>${nodes}${marks}</div>`;
}

/** The ids on the way into and out of `id` in a drawn graph. */
function lineage(g, id) {
  if (!g.nodes.some((n) => n.id === id)) return null;
  const lit = new Set([id]);
  const deps = new Map(g.nodes.map((n) => [n.id, n.deps]));
  const kids = new Map(g.nodes.map((n) => [n.id, []]));
  for (const n of g.nodes) for (const d of n.deps) kids.get(d)?.push(n.id);
  for (const next of [deps, kids]) {
    const todo = [id];
    while (todo.length) for (const n of next.get(todo.pop()) ?? []) if (!lit.has(n)) lit.add(n), todo.push(n);
  }
  return lit;
}

async function showProject(id) {
  let p;
  try {
    p = await api.project(id, null);
  } catch (e) {
    return gone(e.code === "NotFound" ? t("This project was removed.") : t("The project could not be opened."));
  }
  const asked = new URLSearchParams(location.search).get("node");
  const state = {
    sel: asked && p.nodes.some((n) => n.id === asked) ? asked : null,
    mode: p.nodes.length > p.maxDraw || (asked && !shell.on) ? "focus" : "all",
    up: 2,
    down: 2,
    folder: "",
    tag: "",
    q: "",
    side: "models",
    tab: "sql",
    graph: null,
    graphKey: "",
    node: null,
    nodeKey: "",
    threads: [],
    listening: false,
    seen: "",
    active: null,
    draft: null, // the place of the comment being written: {node, name, column} or null (the whole project)
    editing: null, // the pending comment being rewritten
    texts: {},
    bubble: null, // embedded: the place the comment box is open at, {node, name, column, key}, or null
    counts: "", // embedded: the counts the host heard last
    view: "lineage", // in a shell: how the project is seen, the graph or one of the side's lists over the whole width
    column: null, // in a shell: the chosen model's column that is pointed at
    seenNodes: p.nodes, // in a shell: the models as the person last saw them (what `changes` is told against)
    changedAt: {},
  };

  root.innerHTML = `<div class="etl">
    <header class="bar"><a href="/" aria-label="${esc(t("All projects"))}">←</a><span class="name"></span><span class="path mono"></span><span class="meta dim"></span><span class="stale"></span><span class="grow"></span><span class="warn"></span><span class="agent-pill"></span><button class="primary sendall" disabled></button><button class="toggle"></button></header>
    <div class="body">
      <aside class="side">
        <div class="tabs side-tabs"><button data-side="models"></button><button data-side="review"></button></div>
        <div class="filters"><input class="search" type="search" placeholder="${esc(t("Search"))}" aria-label="${esc(t("Search"))}"><select class="folder" aria-label="${esc(t("All folders"))}"></select><select class="tag" aria-label="${esc(t("All tags"))}"></select></div>
        <div class="rows"></div>
      </aside>
      <main class="main">
        <div class="tools">
          <div class="seg mode"><button data-mode="all">${esc(t("Whole project"))}</button><button data-mode="focus">${esc(t("Around the selected"))}</button></div>
          <div class="depth"><span class="dim">${esc(t("Reads"))}</span><div class="seg up">${[1, 2, 3, "all"].map((n) => `<button data-up="${n}">${n === "all" ? esc(t("all")) : n}</button>`).join("")}</div><span class="dim">${esc(t("Read by"))}</span><div class="seg down">${[1, 2, 3, "all"].map((n) => `<button data-down="${n}">${n === "all" ? esc(t("all")) : n}</button>`).join("")}</div></div>
          <span class="grow"></span>
          <div class="legend"><span class="plan">${esc(t("Planned"))}</span><span class="ok">${esc(t("Passing"))}</span><span class="failed">${esc(t("Failing"))}</span><span class="flagged">${esc(t("To review"))}</span></div>
        </div>
        <div class="graph-wrap"></div>
        <div class="lower"><section class="pane left"></section><section class="pane right"></section></div>
      </main>
      <aside class="panel"></aside>
    </div>
  </div>`;
  const page = root.querySelector(".etl");
  const $ = (s) => root.querySelector(s);
  const panel = $(".panel");
  // Embedded: the bar is the host's; what it warned of stays, beside the graph's tools.
  if (EMBED) $(".legend").before($(".stale"), $(".warn"));
  const byId = () => new Map(p.nodes.map((n) => [n.id, n]));
  const openThreads = () => state.threads.filter((x) => !x.resolved);
  const inState = (st) => openThreads().filter((x) => commentState(x) === st);

  // -- the bar and the side --

  function renderBar() {
    document.title = p.project;
    $(".name").textContent = p.project;
    $(".path").textContent = p.root;
    $(".meta").textContent = p.missing ? "" : [p.tool.version ? `${p.tool.name} ${p.tool.version}` : p.tool.name, p.tool.adapter, p.parsedAt ? t("parsed {when}", { when: when(p.parsedAt) }) : ""].filter(Boolean).join(" · ");
    $(".stale").textContent = p.stale ? t("Files changed since: run parse") : "";
    $(".stale").title = (p.changed ?? []).join("\n");
    $(".warn").textContent = p.problems.length ? t("{n} problems in tome-etl.json", { n: p.problems.length }) : "";
    $(".warn").title = p.problems.join("\n");
    const n = openThreads().length;
    $(".toggle").textContent = `${t("Comments")}${n ? ` ${n}` : ""}`;
    const queued = inState("queued").length;
    const pill = $(".agent-pill");
    pill.className = "agent-pill" + (state.listening ? " on" : queued ? " queued" : "");
    pill.innerHTML = `<span class="dot" aria-hidden="true"></span>` + (state.listening ? esc(t("Agent Online")) : queued ? `<b>${esc(t("{n} queued", { n: queued }))}</b> · ${esc(t("Agent Offline"))}` : esc(t("Agent Offline")));
    const pending = inState("pending").length;
    $(".sendall").disabled = pending === 0;
    $(".sendall").innerHTML = `${esc(t("Send all"))} <span class="n">${pending}</span>` + (pending ? `<kbd>${esc(KEY.all)}</kbd>` : "");
    if (EMBED && state.counts !== `${pending} ${n}`) {
      state.counts = `${pending} ${n}`;
      tell("counts", { pending, open: n });
    }
    tellShell();
    for (const b of root.querySelectorAll(".side-tabs button")) {
      b.classList.toggle("on", b.dataset.side === state.side);
      b.textContent = b.dataset.side === "models" ? `${t("Models")} ${p.nodes.length}` : `${t("Review")} ${p.findings.length}`;
    }
  }

  function renderFilters() {
    const options = (list, all, chosen) => `<option value="">${esc(all)}</option>${list.map((x) => `<option value="${esc(x.name)}"${x.name === chosen ? " selected" : ""}>${esc(x.name)} (${x.n})</option>`).join("")}`;
    $(".folder").innerHTML = options(p.folders, t("All folders"), state.folder);
    $(".tag").innerHTML = options(p.tags, t("All tags"), state.tag);
    $(".tag").hidden = p.tags.length === 0;
    $(".filters").hidden = state.side !== "models";
  }

  const matches = (n) => {
    if (state.folder && n.folder !== state.folder && !n.folder.startsWith(state.folder + "/")) return false;
    if (state.tag && !(n.tags ?? []).includes(state.tag)) return false;
    return !state.q || n.name.toLowerCase().includes(state.q);
  };

  function renderRows() {
    const box = $(".rows");
    const pins = shell.on ? shellPins("span") : {};
    if (state.side === "review") {
      if (!p.findings.length) return void (box.innerHTML = `<p class="empty">${esc(t("Nothing to review."))}</p>`);
      const groups = new Map();
      for (const f of p.findings) (groups.get(f.rule) ?? groups.set(f.rule, []).get(f.rule)).push(f);
      box.innerHTML = [...groups]
        .map(([rule, list]) => `<h4>${esc(ruleText(rule))} <span class="dim">${list.length}</span></h4>${list.slice(0, LIST_MAX).map((f) => `<button class="row${f.node === state.sel ? " sel" : ""}" data-node="${esc(f.node)}" title="${esc(f.detail)}"><span class="t">${esc(f.name)}</span><span class="d">${esc(f.detail)}</span>${pins[f.node] ?? ""}</button>`).join("")}`)
        .join("");
      return;
    }
    const list = p.nodes.filter(matches);
    if (!list.length) return void (box.innerHTML = `<p class="empty">${esc(t("Nothing matches."))}</p>`);
    let folder = null;
    let html = "";
    for (const n of list.slice(0, LIST_MAX)) {
      if (n.folder !== folder) html += `<h4 class="mono">${esc((folder = n.folder) || "·")}</h4>`;
      const st = stateOf(n);
      html += `<button class="row ${st.cls}${n.id === state.sel ? " sel" : ""}" data-node="${esc(n.id)}"><span class="k ${esc(n.type)}">${esc(chip(n))}</span><span class="t">${esc(n.name)}</span>${n.findings ? `<span class="flag">${n.findings}</span>` : ""}${shell.on ? `<span class="s">${esc(st.text)}</span>${pins[n.id] ?? ""}` : ""}</button>`;
    }
    if (list.length > LIST_MAX) html += `<p class="empty">${esc(t("{n} more: narrow the search", { n: list.length - LIST_MAX }))}</p>`;
    box.innerHTML = html;
  }

  // -- the graph --

  async function loadGraph(force) {
    const focus = state.mode === "focus" ? state.sel : null;
    const params = focus ? { focus, up: state.up, down: state.down } : { folder: state.folder || null, tag: state.tag || null };
    const key = JSON.stringify([params, p.rev, state.mode]);
    if (key === state.graphKey && !force) return renderGraph();
    state.graphKey = key;
    if (state.mode === "focus" && !focus) state.graph = { pick: true };
    else {
      try {
        state.graph = await api.graph(id, params);
      } catch {
        state.graph = { nodes: [] };
      }
      if (key !== state.graphKey) return; // a newer one was asked meanwhile
    }
    renderGraph();
  }

  function renderGraph() {
    for (const b of root.querySelectorAll(".mode button")) b.classList.toggle("on", b.dataset.mode === state.mode);
    for (const b of root.querySelectorAll(".up button")) b.classList.toggle("on", b.dataset.up === String(state.up));
    for (const b of root.querySelectorAll(".down button")) b.classList.toggle("on", b.dataset.down === String(state.down));
    $(".depth").hidden = state.mode !== "focus";
    const wrap = $(".graph-wrap");
    const g = state.graph;
    const say = (text) => (wrap.innerHTML = `<p class="empty big">${esc(text)}</p>`);
    if (p.missing && !p.nodes.length) return say(p.unreadable ? t("target/manifest.json could not be read. Run dbt parse again.") : t("No manifest yet. Run dbt parse in the project (the agent: parse)."));
    if (!g) return;
    if (g.pick) return say(shell.on ? t("Pick a model in Models: what it reads and what reads it is drawn here.") : t("Select a model."));
    if (g.tooMany && shell.on) return say(t("{n} models here: too many to draw at once. Pick one in Models, or choose a folder.", { n: g.tooMany }));
    if (g.tooMany) return say(t("{n} models here: too many to draw at once. Pick one on the left, or a folder.", { n: g.tooMany }));
    if (!g.nodes?.length) return say(t("Nothing to draw."));
    const [sx, sy] = [wrap.scrollLeft, wrap.scrollTop];
    const lit = state.mode === "all" && state.sel ? lineage(g, state.sel) : null;
    wrap.innerHTML = graphHtml(g, state.sel, lit, shell.on ? shellPins("button") : {}) + (g.cut?.trimmed ? `<p class="empty">${esc(t("Only the nearest {n} are drawn.", { n: g.nodes.length }))}</p>` : "");
    wrap.scrollLeft = sx;
    wrap.scrollTop = sy;
    if (shell.on) placeBubble();
  }

  const reveal = () => $(".graph-wrap .node.sel")?.scrollIntoView({ block: "nearest", inline: "nearest" });

  // -- the chosen model --

  async function loadNode(force) {
    const key = JSON.stringify([state.sel, p.rev]);
    if (key === state.nodeKey && !force) return;
    state.nodeKey = key;
    if (!state.sel) state.node = null;
    else {
      try {
        state.node = await api.node(id, state.sel);
      } catch {
        state.node = null;
        state.sel = null;
      }
      if (key !== state.nodeKey) return;
    }
    renderNode();
  }

  const link = (x) => `<button class="ref" data-node="${esc(x.id)}">${esc(x.name)}</button>`;

  function renderNode() {
    const left = $(".left");
    const right = $(".right");
    const d = state.node;
    if (!d) {
      left.innerHTML = `<p class="empty">${esc(t("Select a model."))}</p>`;
      right.innerHTML = "";
      tellShell();
      return;
    }
    const st = stateOf(d);
    const rows = [];
    if (d.pkg) rows.push([t("Package"), `<code>${esc(d.pkg)}</code>`]);
    if (d.path) rows.push([t("File"), `<code>${esc(d.path)}</code>`]);
    if (d.patch && d.patch !== d.path) rows.push([t("Properties"), `<code>${esc(d.patch)}</code>`]);
    if (d.relation) rows.push([t("Relation"), `<code>${esc(d.relation)}</code>`]);
    if (d.grain) rows.push([t("One row"), esc(d.grain)]);
    if (d.key) rows.push([t("Key"), `${d.key.columns.map((c) => `<code>${esc(c)}</code>`).join(" ")} <span class="dim">${esc({ constraint: t("from a constraint"), unique_key: t("from unique_key"), tests: t("from its tests"), plan: t("planned") }[d.key.from] ?? "")}</span>`]);
    if (d.watermark) rows.push([t("Watermark"), `<code>${esc(d.watermark)}</code>`]);
    if (d.freshness) {
      const f = d.freshness;
      const parts = [f.warn ? t("warn after {a}", { a: f.warn }) : null, f.error ? t("error after {a}", { a: f.error }) : null].filter(Boolean);
      rows.push([t("Freshness"), `${esc(parts.length ? parts.join(" · ") : t("not set"))}${f.loadedAt ? ` · <code>${esc(f.loadedAt)}</code>` : ""}${f.status ? ` · <span class="res ${esc(f.status)}">${esc(f.status)}</span>` : ""}${f.maxLoadedAt ? ` <span class="dim">${esc(t("newest row {when}", { when: when(f.maxLoadedAt) }))}</span>` : ""}`]);
    }
    if (d.tags?.length) rows.push([t("Tags"), d.tags.map((x) => `<code>${esc(x)}</code>`).join(" ")]);
    const settings = Object.entries(d.config ?? {});
    if (settings.length) rows.push([t("Settings"), settings.map(([k, v]) => `<code>${esc(k)}: ${esc(typeof v === "string" ? v : JSON.stringify(v))}</code>`).join(" ")]);
    rows.push([t("Reads"), d.reads.length ? d.reads.map(link).join(" ") : esc(t("(none)"))]);
    rows.push([t("Read by"), d.readBy.length ? d.readBy.map(link).join(" ") : esc(t("(none)"))]);
    if (d.result) rows.push([t("Last run"), `<span class="res ${esc(d.result.status)}">${esc(d.result.status)}</span>${d.result.seconds !== null ? ` · ${d.result.seconds}s` : ""}${d.result.rows !== null ? ` · ${esc(t("{n} rows", { n: count(d.result.rows) }))}` : ""}${d.result.at ? ` · <span class="dim">${esc(when(d.result.at))}</span>` : ""}${d.result.message && FAILED.includes(d.result.status) ? `<pre class="msg">${esc(d.result.message)}</pre>` : ""}`]);
    if (d.stats && (d.stats.rows !== null || d.stats.bytes !== null)) rows.push([t("Size"), [d.stats.rows !== null ? t("{n} rows", { n: count(d.stats.rows) }) : null, d.stats.bytes !== null ? bytes(d.stats.bytes) : null].filter(Boolean).map(esc).join(" · ")]);
    if (d.note) rows.push([t("Note"), esc(d.note)]);
    const hint = d.type === "plan" ? `<div class="hint">${esc(t("Not written yet. The agent writes {file} from this plan (scaffold).", { file: d.path }))}</div>` : d.planned ? `<div class="hint">${esc(t("Written: this plan can be taken out of tome-etl.json."))}</div>` : "";
    const review = d.review.length ? `<ul class="review">${d.review.map((f) => `<li><b>${esc(ruleText(f.rule))}</b> <span class="dim">${esc(f.detail)}</span></li>`).join("")}</ul>` : "";
    const cols = d.columns.length
      ? `<table class="cols"><thead><tr><th>${esc(t("Columns"))}</th><th>${esc(t("Type"))}</th><th>${esc(t("Tests"))}</th><th>${esc(t("Description"))}</th><th></th></tr></thead><tbody>${d.columns
          .map((c) => `<tr><td class="mono">${esc(c.name)}${d.key?.columns.some((k) => k.toLowerCase() === c.name.toLowerCase()) ? ' <span class="keymark" title="key">◆</span>' : ""}</td><td class="mono dim">${esc(c.type ?? "")}</td><td>${c.tests.map((x) => `<span class="tchip">${esc(x)}</span>`).join("")}</td><td>${c.undocumented ? `<span class="dim">${esc(t("in the warehouse, not described"))}</span>` : esc(c.description)}</td><td><button class="col-comment" data-column="${esc(c.name)}" title="${esc(t("Comment on this column"))}" aria-label="${esc(t("Comment on this column"))}">＋</button></td></tr>`)
          .join("")}</tbody></table>`
      : d.type === "unknown" ? "" : `<p class="empty">${esc(t("No columns are described."))}</p>`;
    left.innerHTML = `<div class="headline"><h2>${esc(d.name)}</h2><span class="k ${esc(d.type)}">${esc(chip(d))}</span><span class="st ${esc(st.cls)}">${esc(st.text)}</span><span class="grow"></span><button class="comment-here">${esc(t("Comment"))}</button></div>${d.description ? `<p class="desc">${esc(d.description)}</p>` : ""}${hint}${review}<dl class="kv">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl>${cols}`;

    const tabs = [["sql", t("SQL")], ["compiled", t("Compiled")], ["tests", `${t("Tests")} ${d.testList.length}`]].filter(([k]) => k !== "compiled" || d.type === "model");
    if (!tabs.some(([k]) => k === state.tab)) state.tab = "sql";
    let content;
    if (state.tab === "tests") {
      content = d.testList.length
        ? `<ul class="tests">${d.testList
            .map((x) => `<li><div class="row"><span class="res ${esc(x.status ?? "none")}">${esc(x.status ?? t("not run"))}</span><b>${esc(x.kind)}</b><span class="mono">${esc(x.column ?? (x.columns?.length ? x.columns.join(", ") : t("whole model")))}</span><span class="dim">${esc(x.detail ?? "")}</span>${x.failures ? `<span class="res fail">${x.failures}</span>` : ""}</div>${x.message && x.status && !PASSED.includes(x.status) ? `<pre class="msg">${esc(x.message)}</pre>` : ""}</li>`)
            .join("")}</ul>`
        : `<p class="empty">${esc(t("No tests."))}</p>`;
    } else {
      const text = state.tab === "compiled" ? d.compiled : d.sql;
      content = text ? `<pre class="sql">${sqlHtml(text)}</pre>` : `<p class="empty">${esc(state.tab === "compiled" ? t("Not compiled: dbt compile writes it.") : d.type === "plan" ? t("not written yet") : t("No SQL."))}</p>`;
    }
    right.innerHTML = `<div class="tabs node-tabs">${tabs.map(([k, label]) => `<button data-tab="${k}" class="${k === state.tab ? "on" : ""}">${esc(label)}</button>`).join("")}</div>${content}`;
    if (EMBED) placeBubble();
    tellShell();
  }

  // -- choosing --

  async function select(nodeId, { refocus = true } = {}) {
    if (!byId().has(nodeId)) return;
    if (nodeId !== state.sel) state.column = null;
    state.sel = nodeId;
    if (EMBED) {
      // The address keeps `embed=team`; the box of another model's place closes (its words are kept).
      const params = new URLSearchParams(location.search);
      params.set("node", nodeId);
      history.replaceState(null, "", `?${params}`);
      if (state.bubble && state.bubble.node !== nodeId) closeBubble();
    } else history.replaceState(null, "", `?node=${encodeURIComponent(nodeId)}`);
    renderRows();
    // A model that is not on the drawing: the drawing moves to it.
    if (state.mode === "all" && state.graph?.nodes && !state.graph.nodes.some((n) => n.id === nodeId)) state.mode = "focus";
    if (state.mode === "focus" && refocus) await loadGraph(false);
    else renderGraph();
    reveal();
    await loadNode(false);
  }

  root.addEventListener("click", (e) => {
    const pin = shell.on && e.target.closest(".pin[data-thread]");
    if (pin) return void showThread(pin.dataset.thread);
    const node = e.target.closest("[data-node]");
    if (node && shell.on) return void pointAt(node);
    if (node && !e.target.closest(".panel")) return void select(node.dataset.node);
    const side = e.target.closest("[data-side]");
    if (side) {
      state.side = side.dataset.side;
      renderBar();
      renderFilters();
      return void renderRows();
    }
    const mode = e.target.closest("[data-mode]");
    if (mode) {
      state.mode = mode.dataset.mode;
      return void loadGraph(false).then(reveal);
    }
    const depth = e.target.closest("[data-up], [data-down]");
    if (depth) {
      const k = depth.dataset.up !== undefined ? "up" : "down";
      state[k] = depth.dataset[k] === "all" ? "all" : Number(depth.dataset[k]);
      return void loadGraph(false);
    }
    const tab = e.target.closest("[data-tab]");
    if (tab) {
      state.tab = tab.dataset.tab;
      return void renderNode();
    }
    if (e.target.closest(".toggle")) return void page.classList.toggle("panel-open");
    if (e.target.closest(".sendall")) return void sendAll();
    const here = e.target.closest(".comment-here, .col-comment");
    if (here && state.node) {
      if (EMBED) return void openBubble({ node: state.node.id, name: state.node.name, column: here.dataset.column ?? null });
      state.draft = { node: state.node.id, name: state.node.name, column: here.dataset.column ?? null };
      page.classList.add("panel-open");
      renderPanel();
      panel.querySelector('.composer[data-key="new"] textarea')?.focus();
    }
  });
  root.addEventListener("dblclick", (e) => {
    const node = e.target.closest(".graph .node");
    if (node && state.mode === "all") {
      state.mode = "focus";
      loadGraph(false).then(reveal);
    }
  });
  $(".search").addEventListener("input", (e) => {
    state.q = e.target.value.trim().toLowerCase();
    renderRows();
  });
  for (const k of ["folder", "tag"]) {
    $("." + k).addEventListener("change", (e) => {
      state[k] = e.target.value;
      renderRows();
      if (state.mode === "all") loadGraph(false);
    });
  }

  // -- the comments --

  const aboutHtml = (a) => `<b>${esc(a.name)}</b>${a.column ? ` · <span class="mono">${esc(a.column)}</span>` : ""}`;
  /** A box to write in; what was typed outlives the panel being drawn again. */
  const composer = (key, placeholder) => `
    <div class="composer" data-key="${esc(key)}">
      <textarea rows="3" placeholder="${esc(placeholder)}">${esc(state.texts[key] ?? "")}</textarea>
      <div class="actions"><button class="pend">${esc(t("Add to pending"))} <kbd>${esc(KEY.pend)}</kbd></button><button class="primary submit">${esc(t("Send"))} <kbd>${esc(KEY.send)}</kbd></button></div>
    </div>`;

  /** One comment in the panel, as its state shows it. */
  function card(x) {
    const st = commentState(x);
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
      (x.anchor ? "" : `<span class="dim">${esc(t("Whole project, not one model"))}</span>`) +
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
      .filter((x) => ["taken", "answered"].includes(commentState(x)))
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
        ? `<div class="about">${aboutHtml(state.draft)}<button class="drop" title="${esc(t("Drop this place"))}">×</button></div>` + composer("new", t("What about this model? Ask, or say what to change."))
        : composer("new", t("Ask about this project, or say what to change."))) +
      `</div>` +
      (openThreads().length === 0 ? `<p class="dim empty">${esc(t("No comments yet. Select a model and press Comment."))}</p>` : "") +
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
    const draft = state.draft;
    try {
      if (key === "new") {
        state.draft = null;
        await act({ op: "new", anchor: draft ? { node: draft.node, column: draft.column } : null, text, send });
        if (EMBED && send) tellSent([itemOf(draft, text)]);
      } else {
        const onto = state.threads.find((x) => x.id === key.slice("reply:".length));
        await act({ op: "say", id: key.slice("reply:".length), text, send });
        if (EMBED && send) tellSent([itemOf(onto?.anchor, text)]);
      }
      if (how === "all") await sendAll();
    } catch (e) {
      state.texts[key] = text;
      if (key === "new") state.draft = draft;
      console.error(e);
      renderPanel();
    }
  }

  async function sendAll() {
    const pending = inState("pending");
    if (!pending.length) return;
    // Embedded: what goes, as the host shows it.
    const items = EMBED ? pending.sort(byQueue).map((x) => itemOf(x.anchor, lastOf(x).text)) : null;
    await act({ op: "send-all" });
    if (EMBED) tellSent(items);
  }

  /** Embedded: one pending comment sent alone; the host hears it. */
  async function sendOne(threadId) {
    const x = state.threads.find((y) => y.id === threadId);
    await act({ op: "send", id: threadId });
    if (x) tellSent([itemOf(x.anchor, lastOf(x).text)]);
  }

  /** Embedded: what a comment is about, in words: the model, and the column or the whole model. */
  const itemOf = (a, text) => ({ board: a?.name ?? "", where: !a ? t("Whole project") : a.column ? t("column {name}", { name: a.column }) : t("whole model"), text });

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

  panel.addEventListener("input", (e) => {
    const k = e.target.closest(".composer")?.dataset.key;
    if (k) state.texts[k] = e.target.value;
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
      return void renderPanel();
    }
    if (e.target.closest(".resolve")) return void act({ op: "resolve", id: thread });
    if (e.target.closest(".send")) return void (EMBED ? sendOne(thread) : act({ op: "send", id: thread }));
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
    if (thread && thread !== state.active) {
      state.active = thread;
      const a = state.threads.find((x) => x.id === thread)?.anchor;
      renderPanel();
      if (a) select(a.node);
    }
  });
  // Send all, from anywhere on the page.
  document.addEventListener("keydown", (e) => {
    if (keyAction(e) !== "all" || e.target.closest?.(".composer")) return;
    e.preventDefault();
    sendAll();
  });

  // -- embedded: the comment box at a model or a column --
  // Comment (or a column's +) opens it there at once; Enter sends it to the agent's queue, Alt+Enter keeps it
  // pending, Esc closes it (what was typed stays with its place).

  const bubble = EMBED ? page.appendChild(document.createElement("div")) : null;
  if (EMBED) {
    bubble.className = "bubble";
    bubble.hidden = true;
  }
  let bubbleTold = false;

  /** Embedded: the button the box belongs to, while its model is the one shown. */
  const bubbleAt = (a) => (shell.on ? placesOf(a.node)[a.nth ?? 0] ?? null : state.node?.id !== a.node ? null : a.column ? [...root.querySelectorAll(".col-comment")].find((b) => b.dataset.column === a.column) : $(".comment-here"));

  /** Embedded: puts the box under its button (above it near the bottom), inside the window. */
  function placeBubble() {
    if (shell.on) return placeBox();
    const at = state.bubble && bubbleAt(state.bubble);
    if (!at) return;
    const r = at.getBoundingClientRect();
    const w = bubble.offsetWidth;
    const h = bubble.offsetHeight;
    let top = r.bottom + 6;
    if (top + h > innerHeight - 8) top = r.top - h - 6;
    bubble.style.left = `${Math.max(8, Math.min(r.right - w, innerWidth - w - 8))}px`;
    bubble.style.top = `${Math.max(8, Math.min(top, innerHeight - h - 8))}px`;
  }

  /** In a shell: where a model is on the work, in the view it is seen in (a finding of it on each of its rows). */
  const placesOf = (nodeId) => [...$(state.view === "lineage" ? ".graph-wrap" : ".rows").querySelectorAll(`[data-node="${CSS.escape(nodeId)}"]`)];

  /** In a shell: puts the box under its model (over it when there is no room): what comes next, on its right, stays in sight. Its model out of sight: not shown. */
  function placeBox() {
    if (!state.bubble) return;
    const at = bubbleAt(state.bubble);
    const r = at?.getBoundingClientRect();
    const box = at?.closest(".graph-wrap, .rows").getBoundingClientRect();
    const out = !r || r.bottom < box.top || r.top > box.bottom || r.right < box.left || r.left > box.right;
    bubble.style.visibility = out ? "hidden" : "";
    if (out) return;
    const [w, h] = [bubble.offsetWidth, bubble.offsetHeight];
    const under = r.bottom + 10 + h <= innerHeight - 8;
    bubble.style.left = `${Math.max(8, Math.min(r.left + (state.view === "lineage" ? 0 : 24), innerWidth - w - 8))}px`;
    bubble.style.top = `${Math.max(8, under ? r.bottom + 10 : r.top - h - 10)}px`;
  }

  function openBubble(a) {
    const key = `at:${a.node}|${a.column ?? ""}`;
    if (state.bubble?.key === key) state.bubble.nth = a.nth;
    else {
      state.bubble = { ...a, key };
      const name = a.column ? `${a.name} · ${a.column}` : a.name;
      const hint = a.column ? t("What about this column? Ask, or say what to change.") : t("What about this model? Ask, or say what to change.");
      bubble.innerHTML =
        `<form class="pin-form"><label title="${esc(name)}">${esc(name)}</label>` +
        `<textarea rows="1" placeholder="${esc(hint)}" aria-label="${esc(name)}">${esc(state.texts[key] ?? "")}</textarea>` +
        `<button type="button" class="x" title="${esc(t("Close comment"))} (esc)" aria-label="${esc(t("Close comment"))}">${X_ICON}</button>` +
        (shell.on ? `<button type="button" class="keep">${esc(t("Add to pending"))} <kbd>${esc(KEY.pend)}</kbd></button>` : "") +
        `<button type="button" class="up" title="${esc(t("Send comment"))} (↵)" aria-label="${esc(t("Send comment"))}">${UP_ICON}</button></form>`;
    }
    bubble.hidden = false;
    grow(bubble.querySelector("textarea"));
    bubbleAt(a)?.scrollIntoView({ block: "nearest" });
    placeBubble();
    if (!bubbleTold) {
      bubbleTold = true;
      tell("bubble", { open: true });
    }
    bubble.querySelector("textarea").focus();
  }

  function closeBubble() {
    if (!state.bubble) return;
    state.bubble = null;
    bubble.hidden = true;
    bubble.innerHTML = "";
    if (bubbleTold) {
      bubbleTold = false;
      tell("bubble", { open: false });
    }
  }

  /** In a shell: closes the box; what was written in it is kept, not sent. */
  async function keepDraft() {
    const a = state.bubble;
    if (!a) return;
    const text = (state.texts[a.key] ?? "").trim();
    closeBubble();
    if (!text) return;
    delete state.texts[a.key];
    try {
      await act({ op: "new", anchor: { node: a.node, column: a.column }, text, send: false });
    } catch (e) {
      state.texts[a.key] = text;
      console.error(e);
    }
  }

  /** The box grows with what is typed, up to a few lines. */
  function grow(box) {
    box.style.height = "auto";
    box.style.height = `${Math.min(120, box.scrollHeight)}px`;
  }

  /** Embedded: the box's words as a comment on its place. `how`: "send" (to the queue now), "pend" (kept), "all" (kept, then everything pending sent). */
  async function sendBubble(how) {
    const a = state.bubble;
    if (!a) return;
    const text = (state.texts[a.key] ?? "").trim();
    if (!text) {
      if (how !== "all") return void bubble.querySelector("textarea")?.focus();
      closeBubble();
      return void sendAll();
    }
    delete state.texts[a.key];
    closeBubble();
    try {
      await act({ op: "new", anchor: { node: a.node, column: a.column }, text, send: how === "send" });
      if (how === "send") tellSent([itemOf(a, text)]);
      if (how === "all") await sendAll();
    } catch (e) {
      // Not saved: the words wait in the box of that place.
      state.texts[a.key] = text;
      console.error(e);
    }
  }

  // -- in a shell: what it is told, and what it asks for (docs/EMBED.md, sections 10 and 11) --

  const cutLine = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  /** The model a comment is about: by its id, else by its name (a plan that was written is a model now). */
  const nodeOf = (a) => (a ? byId().get(a.node) ?? p.nodes.find((n) => n.name === a.name) ?? null : null);
  function markOf(n) {
    const cls = n ? stateOf(n).cls : "";
    return { failed: "bad", unknown: "bad", warn: "wait", ok: "ok" }[cls] ?? "idle";
  }
  const shellThreads = () => shell.threads(state.threads, { active: state.active, listening: state.listening, nameOf: (a) => ({ board: a?.name ?? "", where: a?.column ?? "" }) });

  /** The comments' marks by model: one look for each state, as in the shell's list. `tag`: a button, or a span inside a row that is one. */
  function shellPins(tag) {
    const look = { pending: " pending", working: " working", taken: " taken", answered: " replied" };
    const out = {};
    for (const x of shellThreads().items) {
      const n = nodeOf(state.threads.find((y) => y.id === x.id)?.anchor);
      if (n) out[n.id] = (out[n.id] ?? "") + `<${tag} class="pin${look[x.state] ?? ""}${x.id === state.active ? " on" : ""}" data-thread="${esc(x.id)}">${x.n}</${tag}>`;
    }
    return out;
  }
  function drawMarks() {
    renderGraph();
    renderRows();
    placeBubble();
    tellShell();
  }

  /** The chosen model in words: [label, value, mono]. */
  function factsOf(d) {
    const rows = [];
    if (d.pkg) rows.push([t("Package"), d.pkg, true]);
    if (d.path) rows.push([t("File"), d.path, true]);
    if (d.patch && d.patch !== d.path) rows.push([t("Properties"), d.patch, true]);
    if (d.relation) rows.push([t("Relation"), d.relation, true]);
    if (d.grain) rows.push([t("One row"), d.grain]);
    if (d.key) rows.push([t("Key"), `${d.key.columns.join(", ")} (${{ constraint: t("from a constraint"), unique_key: t("from unique_key"), tests: t("from its tests"), plan: t("planned") }[d.key.from] ?? d.key.from})`]);
    if (d.watermark) rows.push([t("Watermark"), d.watermark, true]);
    if (d.freshness) {
      const f = d.freshness;
      const parts = [f.warn ? t("warn after {a}", { a: f.warn }) : null, f.error ? t("error after {a}", { a: f.error }) : null].filter(Boolean);
      rows.push([t("Freshness"), [parts.join(" · ") || t("not set"), f.loadedAt, f.status, f.maxLoadedAt ? t("newest row {when}", { when: when(f.maxLoadedAt) }) : null].filter(Boolean).join(" · ")]);
    }
    if (d.tags?.length) rows.push([t("Tags"), d.tags.join(" · ")]);
    for (const [k, x] of Object.entries(d.config ?? {})) rows.push([k, typeof x === "string" ? x : JSON.stringify(x), true]);
    if (d.result) rows.push([t("Last run"), [d.result.status, d.result.seconds !== null ? `${d.result.seconds}s` : null, d.result.rows !== null ? t("{n} rows", { n: count(d.result.rows) }) : null, d.result.at ? when(d.result.at) : null].filter(Boolean).join(" · ")]);
    if (d.stats && (d.stats.rows !== null || d.stats.bytes !== null)) rows.push([t("Size"), [d.stats.rows !== null ? t("{n} rows", { n: count(d.stats.rows) }) : null, d.stats.bytes !== null ? bytes(d.stats.bytes) : null].filter(Boolean).join(" · ")]);
    if (d.note) rows.push([t("Note"), d.note]);
    return rows;
  }

  /** A description's Markdown as lines of words: a table's row is "cell: cell", its rule is nothing. */
  const linesOf = (md) =>
    md
      .split("\n")
      .filter((x) => !/^\s*\|[\s|:-]*$/.test(x))
      .map((x) => (/^\s*\|.*\|\s*$/.test(x) ? x.split("|").map((y) => y.trim()).filter(Boolean).join(": ") : x.trim()))
      .filter(Boolean)
      .slice(0, 12);

  /** What `selected` says: the model chosen and its column, else the project; and what of the project is drawn. */
  function shellSelected() {
    const text = (words, tone) => ({ type: "text", text: words, ...(tone ? { tone } : {}) });
    const field = ([label, value, mono = false]) => ({ type: "field", label, value: String(value), mono });
    const sections = [];
    const chosen = state.sel ? byId().get(state.sel) : null;
    const d = chosen && state.node?.id === chosen.id ? state.node : null;
    if (d) {
      const st = stateOf(d);
      const hint = d.type === "plan" ? [text(t("Not written yet. The agent writes {file} from this plan (scaffold).", { file: d.path }), "dim")] : d.planned ? [text(t("Written: this plan can be taken out of tome-etl.json."), "dim")] : [];
      const broken = d.testList.filter((x) => FAILED.includes(x.status));
      sections.push({
        title: d.name,
        note: [chip(d), st.text].filter(Boolean).join(" · "),
        items: [
          ...(d.description ? linesOf(d.description).map((x) => text(x)) : []),
          ...hint,
          ...d.review.map((f) => text(`${ruleText(f.rule)} · ${f.detail}`, "wait")),
          ...(d.result?.message && FAILED.includes(d.result.status) ? [text(d.result.message, "bad")] : []),
          ...broken.map((x) => text([x.kind, x.column ?? (x.columns?.length ? x.columns.join(", ") : t("whole model")), x.message ?? x.detail, x.failures || null].filter(Boolean).join(" · "), "bad")),
          ...factsOf(d).map(field),
        ],
      });
      const same = (a, b) => (a ?? "").toLowerCase() === b.toLowerCase();
      const testsOf = (c) => d.testList.filter((x) => same(x.column, c.name));
      const c = d.columns.find((x) => x.name === state.column);
      if (c) {
        sections.push({
          title: t("column {name}", { name: c.name }),
          note: c.type ?? "",
          items: [
            ...(c.undocumented ? [text(t("in the warehouse, not described"), "dim")] : c.description ? linesOf(c.description).map((x) => text(x)) : []),
            ...testsOf(c).map((x) => text([x.kind, x.detail, x.status ?? t("not run"), x.failures || null].filter(Boolean).join(" · "), FAILED.includes(x.status) ? "bad" : x.status === "warn" ? "wait" : "dim")),
            ...(testsOf(c).length ? [] : [text(t("No tests."), "dim")]),
          ],
        });
      }
      if (d.columns.length) {
        const mark = (x) => {
          const said = testsOf(x).map((y) => y.status);
          return !said.length ? "" : said.some((y) => FAILED.includes(y)) ? "bad" : said.includes("warn") ? "wait" : said.every((y) => PASSED.includes(y)) ? "ok" : "idle";
        };
        const isKey = (x) => d.key?.columns.some((k) => same(k, x.name));
        sections.push({ title: t("Columns"), note: String(d.columns.length), items: [{ type: "list", id: "column", items: d.columns.map((x) => ({ id: x.name, label: x.name, note: cutLine([isKey(x) ? t("Key") : null, ...x.tests].filter(Boolean).join(" · "), 34), mark: mark(x), now: x.name === state.column })) }] });
      }
      for (const [title, near] of [[t("Reads"), d.reads], [t("Read by"), d.readBy]]) if (near.length) sections.push({ title, note: String(near.length), items: [{ type: "list", id: "node", items: near.map((x) => ({ id: x.id, label: x.name, mark: markOf(byId().get(x.id)) })) }] });
    }
    if (state.view === "lineage" && !p.missing) {
      const options = (all, list) => [{ id: "", label: all }, ...list.slice(0, 59).map((x) => ({ id: x.name, label: `${x.name} (${x.n})` }))];
      const steps = [1, 2, 3, "all"].map((n) => ({ id: String(n), label: n === "all" ? t("all") : String(n) }));
      const items =
        state.mode === "focus"
          ? [{ type: "choice", id: "up", label: t("Reads"), options: steps, now: String(state.up) }, { type: "choice", id: "down", label: t("Read by"), options: steps, now: String(state.down) }]
          : [...(p.folders.length > 1 ? [{ type: "choice", id: "folder", options: options(t("All folders"), p.folders), now: state.folder }] : []), ...(p.tags.length ? [{ type: "choice", id: "tag", options: options(t("All tags"), p.tags), now: state.tag }] : [])];
      if (items.length) sections.push({ title: t("What is drawn"), items });
    }
    sections.push({
      title: t("Project"),
      note: p.missing ? t("not parsed yet") : "",
      items: [
        ...p.problems.slice(0, 8).map((x) => text(x, "bad")),
        ...(p.stale ? [text([t("Files changed since: run parse"), ...(p.changed ?? []).slice(0, 8)].join(" · "), "wait")] : []),
        ...(p.missing ? [] : [text([p.tool.version ? `${p.tool.name} ${p.tool.version}` : p.tool.name, p.tool.adapter, p.parsedAt ? t("parsed {when}", { when: when(p.parsedAt) }) : ""].filter(Boolean).join(" · "), "dim")]),
      ],
    });
    return { name: !chosen ? "" : state.column ? `${chosen.name} › ${state.column}` : chosen.name, board: chosen?.name ?? "", sections };
  }

  /** What changed in the models since the person last saw them: new, taken out, or which part of one is another now. */
  function changedNodes() {
    const parts = [t("SQL"), t("Columns"), t("Tests"), t("Reads"), t("Settings")];
    const before = new Map(state.seenNodes.map((n) => [n.id, n]));
    const out = [];
    for (const n of p.nodes) {
      const old = before.get(n.id);
      before.delete(n.id);
      if (!old) out.push([n, t("New")]);
      else if (old.sum && n.sum && old.sum !== n.sum) {
        const was = old.sum.split(".");
        out.push([n, parts.filter((_, i) => was[i] !== n.sum.split(".")[i]).join(" · ")]);
      }
    }
    for (const n of before.values()) if (!p.nodes.some((x) => x.name === n.name)) out.push([n, t("Taken out"), true]);
    const known = state.changedAt;
    state.changedAt = Object.fromEntries(out.map(([n]) => [n.id, known[n.id]?.sum === n.sum ? known[n.id] : { sum: n.sum, at: new Date().toISOString() }]));
    return out.map(([n, where, taken]) => ({ id: n.id, title: n.name, where, at: state.changedAt[n.id].at, ...(taken ? {} : { actions: [{ type: "button", id: `see:${n.id}`, label: t("Look at it"), look: true }] }) })).sort((a, b) => cmp(b.at, a.at));
  }

  let shellDue = 0;
  function tellShell() {
    if (!shell.on || shellDue) return;
    shellDue = setTimeout(() => {
      shellDue = 0;
      shell.tell("work", { kind: "etl", title: p.project, path: p.root, problems: p.problems.length });
      shell.tell("views", { items: [{ id: "lineage", label: t("Lineage") }, { id: "models", label: `${t("Models")} ${p.nodes.length}` }, { id: "review", label: `${t("Review")} ${p.findings.length}` }], now: state.view });
      shell.tell("tools", { items: state.view === "lineage" && p.nodes.length ? [{ type: "choice", id: "scope", options: [{ id: "all", label: t("Whole project") }, { id: "focus", label: t("Around the selected") }], now: state.mode }] : [] });
      shell.tell("selected", shellSelected());
      shell.tell("threads", shellThreads());
      shell.tell("changes", { items: changedNodes(), clear: { type: "button", id: "seen", label: t("Mark all as seen") } });
    }, 30);
  }

  /** A model clicked on the work: chosen, and a comment on it begun beside it. */
  function pointAt(at) {
    const n = byId().get(at.dataset.node);
    if (!n) return;
    // Pointing at the next model keeps what was written about the one before.
    if (state.bubble && state.bubble.node !== n.id) keepDraft();
    state.active = null;
    state.column = null;
    const nth = placesOf(n.id).indexOf(at);
    const going = select(n.id);
    // On a phone there is one box, the shell's.
    if (matchMedia("(max-width: 699px)").matches) tell("compose");
    else openBubble({ node: n.id, name: n.name, column: null, nth });
    going.then(placeBubble);
  }

  /** A comment opened from its mark or from the shell's list: its model (and column) is chosen too. */
  async function showThread(threadId) {
    if (state.bubble) keepDraft();
    state.active = threadId;
    const a = state.threads.find((x) => x.id === threadId)?.anchor;
    const n = nodeOf(a);
    if (!n) return drawMarks();
    const going = select(n.id);
    state.column = a.column ?? null;
    await going;
    tellShell();
  }

  const shellAsks = {
    setView: (view) => {
      if (!["lineage", "models", "review"].includes(view)) return;
      if (state.bubble) keepDraft();
      state.view = view;
      if (view !== "lineage") state.side = view;
      page.classList.toggle("at-list", view !== "lineage");
      const url = new URL(location.href);
      if (view === "lineage") url.searchParams.delete("view");
      else url.searchParams.set("view", view);
      history.replaceState(null, "", url);
      renderFilters();
      drawMarks();
      if (view === "lineage") reveal();
      else $(".rows .row.sel")?.scrollIntoView({ block: "nearest" });
    },
    act: async (name, value) => {
      if (name === "scope") {
        state.mode = value === "focus" ? "focus" : "all";
        await loadGraph(false);
        reveal();
      } else if (name === "up" || name === "down") {
        state[name] = value === "all" ? "all" : Number(value);
        await loadGraph(false);
      } else if (name === "folder" || name === "tag") {
        state[name] = value;
        renderFilters();
        renderRows();
        await loadGraph(false);
      } else if (name === "column") {
        if (state.bubble) keepDraft();
        state.column = state.column === value ? null : value;
        // A column has no place on the work: the shell's box is the one for it.
        if (state.column) tell("compose");
      } else if (name === "node") await select(value);
      else if (String(name).startsWith("see:")) await select(name.slice("see:".length));
      else if (name === "seen") state.seenNodes = p.nodes;
      tellShell();
    },
    say: async (text, { send = true } = {}) => {
      const n = state.sel ? byId().get(state.sel) : null;
      const anchor = n ? { node: n.id, name: n.name, column: state.column } : null;
      try {
        await act({ op: "new", anchor: anchor && { node: anchor.node, column: anchor.column }, text, send });
      } catch (e) {
        console.error(e);
        return false;
      }
      if (send) tellSent([itemOf(anchor, text)]);
      // The box beside the model is done with, unless it holds words of its own.
      if (state.bubble && !(state.texts[state.bubble.key] ?? "").trim()) closeBubble();
      return true;
    },
    thread: async (threadId, op, text) => {
      if (op === "show") return void showThread(threadId);
      if (!["reply", "edit", "resolve", "send", "unsend", "drop"].includes(op)) return false;
      const x = state.threads.find((y) => y.id === threadId);
      try {
        await act(op === "reply" ? { op: "say", id: threadId, text, send: true } : op === "edit" ? { op, id: threadId, text } : { op, id: threadId });
        if (x && (op === "reply" || op === "send")) tellSent([itemOf(x.anchor, op === "reply" ? text : lastOf(x).text)]);
        return true;
      } catch (e) {
        console.error(e);
        return false;
      }
    },
    unpoint: () => {
      keepDraft();
      Object.assign(state, { active: null, sel: null, column: null });
      if (state.mode === "focus" && p.nodes.length <= p.maxDraw) state.mode = "all";
      const url = new URL(location.href);
      url.searchParams.delete("node");
      history.replaceState(null, "", url);
      loadGraph(false);
      loadNode(false);
      renderRows();
      tellShell();
    },
  };

  if (EMBED) {
    bubble.addEventListener("input", (e) => {
      if (!state.bubble || e.target.tagName !== "TEXTAREA") return;
      state.texts[state.bubble.key] = e.target.value;
      grow(e.target);
      placeBubble();
    });
    bubble.addEventListener("keydown", (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        return void (shell.on ? keepDraft() : closeBubble());
      }
      // Enter sends, Shift+Enter is a new line.
      const how = e.key === "Enter" && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey ? "send" : keyAction(e);
      if (!how) return;
      e.preventDefault();
      e.stopPropagation();
      sendBubble(how);
    });
    bubble.addEventListener("submit", (e) => e.preventDefault());
    bubble.addEventListener("click", (e) => {
      if (e.target.closest(".x")) shell.on ? keepDraft() : closeBubble();
      else if (e.target.closest(".keep")) sendBubble("pend");
      else if (e.target.closest(".up")) sendBubble("send");
    });
    // The box follows its button when the model's pane scrolls or the window changes size.
    root.addEventListener("scroll", placeBubble, true);
    addEventListener("resize", placeBubble);
    // Esc: the comment box first; nothing of the page's own left to close, the host's.
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || e.isComposing || e.defaultPrevented) return;
      if (state.bubble) shell.on ? keepDraft() : closeBubble();
      else if (shell.on && state.active) {
        state.active = null;
        drawMarks();
      } else if (e.target.matches?.("input[type=search]") && e.target.value) return; // the field empties itself
      else tell("escapeUnhandled");
      e.preventDefault();
    });
    window.tomeEmbed = {
      setTheme: (theme) => void applyTheme(theme),
      closeBubble: () => void (shell.on ? keepDraft() : closeBubble()),
      sendAll: () => void sendAll(),
      showPanel: (on) => void page.classList.toggle("panel-open", on ?? !page.classList.contains("panel-open")),
      // A model by its id or its name.
      focusBoard: (model) => {
        const n = p.nodes.find((x) => x.id === model) ?? p.nodes.find((x) => x.name === model);
        if (n) select(n.id);
      },
      ...(shell.on ? shellAsks : {}),
    };
  }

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
      renderPanel();
      renderBar();
      if (shell.on) drawMarks();
    } catch {
      // The server is away for a moment: what was last read stays.
    }
  }

  // -- keeping up --

  if (!state.sel && p.nodes.length <= p.maxDraw) state.sel = (p.nodes.find((n) => n.failing) ?? (shell.on ? null : p.nodes.find((n) => n.type === "plan")))?.id ?? null;
  if (innerWidth >= 1700 && !EMBED) page.classList.add("panel-open");
  if (shell.on) {
    const view = new URLSearchParams(location.search).get("view");
    if (view) shellAsks.setView(view);
    // Too many to draw and none chosen: the list is where to begin.
    else if (state.mode === "focus" && !state.sel) shellAsks.setView("models");
  }
  renderBar();
  renderFilters();
  renderRows();
  renderPanel();
  await Promise.all([loadGraph(true), loadNode(true), loadComments()]);
  reveal();
  // The model chosen stays in sight, also when the shell's right column comes and goes.
  if (EMBED && shell.on) addEventListener("resize", reveal);
  if (EMBED) {
    readyModels = p.nodes.filter((n) => n.type === "model").length;
    maybeReady();
  }

  // Embedded and out of sight (the host shows something else): no request stays open, none starts; read again when shown.
  let waiting = null;
  if (EMBED) document.addEventListener("visibilitychange", () => document.hidden && waiting?.abort());
  const shown = () =>
    new Promise((go) => {
      const on = () => {
        if (document.hidden) return;
        document.removeEventListener("visibilitychange", on);
        go();
      };
      document.addEventListener("visibilitychange", on);
    });
  for (;;) {
    await sleep(document.hidden && !EMBED ? 4000 : 1500);
    if (EMBED && document.hidden) await shown();
    try {
      waiting = EMBED ? new AbortController() : null;
      const next = await api.project(id, p.rev, waiting?.signal);
      if (!next.same) {
        p = next;
        if (state.sel && !byId().has(state.sel)) {
          // A plan that was written is now the model of that name.
          const name = state.node?.name;
          state.sel = p.nodes.find((n) => n.name === name)?.id ?? null;
        }
        renderBar();
        renderFilters();
        renderRows();
        await Promise.all([loadGraph(false), loadNode(false)]);
      }
    } catch (e) {
      if (EMBED && e?.name === "AbortError") continue;
      if (e.code === "NotFound") return gone(t("This project was removed."));
    }
    if (EMBED && document.hidden) continue;
    await loadComments();
    // A comment an agent took and says nothing of is not "working" for ever.
    tellShell();
  }
}

const m = location.pathname.match(/^\/p\/([0-9a-f]{16})\/?$/);
if (m) showProject(m[1]);
else showList();
// Embedded on the list: Esc closes nothing here, it is the host's.
if (EMBED && !m) document.addEventListener("keydown", (e) => e.key === "Escape" && !e.isComposing && tell("escapeUnhandled"));
