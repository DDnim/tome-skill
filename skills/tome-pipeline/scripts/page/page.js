// The page: `/` lists the opened pipelines, `/p/<id>` shows one: its steps as
// a graph colored by their state in a run (the latest unless another is
// chosen), and under it the chosen step: what it is, its log, the files it
// made (pictures, sound, video, text and tables shown), and, when it is a
// question for a person that waits, a form to answer it. On the right the
// comments, on a step or the whole pipeline, which an agent that waits takes
// and answers. It follows the files: a running pipeline's graph moves as its
// steps end.

// ---- words ----

const zh = {
  "Steps": "步骤",
  "Skill": "Skill",
  "This run": "这次运行",
  "Runs": "每次运行",
  "Started": "开始",
  "Whole log": "看完整日志",
  "Look at it": "看这一步",
  "Mark all as seen": "都看过了",
  "New step": "新的步骤",
  "Taken out": "去掉了",
  "Model": "模型",
  "Open": "打开",
  "Title": "名字",
  "Note": "说明",
  "Its script or prompt was rewritten.": "脚本或提示词改过了。",
  "{n} lines": "{n} 行",
  "The skill is to be updated.": "skill 要更新。",
  "Pipelines": "流水线",
  "No pipeline is open. An agent opens one with the tome-pipeline skill.": "还没有打开的流水线。让 agent 用 tome-pipeline skill 打开一条。",
  "{n} steps": "{n} 步",
  "never run": "还没跑过",
  "All pipelines": "全部流水线",
  "This pipeline was removed.": "这条流水线被删掉了。",
  "The pipeline could not be opened.": "流水线打不开。",
  "{n} problems in pipeline.json": "pipeline.json 里有 {n} 个问题",
  "Not written yet": "还没实装",
  "Done": "做完",
  "Unchanged, taken": "输入没变，跳过",
  "Running": "运行中",
  "Failed": "失败",
  "Waits for you": "等人",
  "No steps yet.": "还没有步骤。",
  "not written yet": "未实装",
  "not run yet": "还没跑",
  "waiting for {s}": "等 {s}",
  "not reached": "还没轮到",
  "running": "运行中",
  "try {n}": "第 {n} 次",
  "unchanged · {run}": "跳过 · 用 {run} 的",
  "waits for you": "等你回答",
  "interrupted": "中断了",
  "stopped": "停了",
  "not in this run": "这次没跑",
  "done": "做完",
  "failed": "失败",
  "waiting": "等人",
  "Run": "运行",
  "Kind": "种类",
  "Script": "脚本",
  "Prompt": "提示词",
  "Question": "问题",
  "Needs": "需要",
  "Makes": "产出",
  "Retries": "重试",
  "Time limit": "超时",
  "Always runs": "每次都跑",
  "yes (it reads the outside world)": "是（读外面的东西）",
  "Log": "日志",
  "No log.": "没有日志。",
  "Files": "产出的文件",
  "No files.": "没有文件。",
  "Select a step.": "点一个步骤。",
  "Not written yet: {file}": "还没写：{file}",
  "After fixing it, carry the run on:": "修好之后接着跑：",
  "Taken from run {run}: its inputs did not change.": "输入没变，直接用了 {run} 的结果。",
  "Answer": "回答",
  "Or write your own:": "或者自己写：",
  "Send answer": "回答",
  "Sending…": "正在发送…",
  "Answered. The run goes on.": "回答了，流水线接着跑。",
  "Could not answer: {detail}": "回答失败：{detail}",
  "Running now (pid {pid})": "正在运行（pid {pid}）",
  "beginning cut": "前面省略了",
  "Download": "下载",
  "(none)": "（无）",
  "Comments": "评论",
  "Comment": "评论",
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
  "Ask about this pipeline, or say what to change.": "对这条流水线提问，或者说要怎么改。",
  "What about this step? Ask, or say what to change.": "这一步怎么了？提问，或者说要怎么改。",
  "Reply": "回复",
  "Resolve": "解决",
  "Agent": "Agent",
  "You": "你",
  "Whole pipeline, not one step": "整条流水线",
  "Drop this place": "不针对这里",
  "No comments yet. Select a step and press Comment.": "还没有评论。选一个步骤，按「评论」。",
  "{n} open comments": "{n} 条未解决的评论",
  "run {run}": "{run} 那次",
  "Writes outside": "写到外面",
  "Params of this run": "这次的参数",
  "(empty)": "（空）",
  "default": "默认",
  "was {v}": "原来是 {v}",
  "Can not be copied": "没法复制",
  "A copy, whole by itself: it runs on another machine as it is": "独立的一份：带着流水线和运行器的副本，换台机器也能跑",
  "Points at this folder: this machine only": "指向这个文件夹：只在这台机器上能用",
  "Params": "参数",
  "must be given": "必须给",
  "default: the day it runs": "默认：运行那天",
  "Reports when done": "完成时报告",
  "It can not be copied:": "没法复制成独立的 skill：",
  "Make it a skill…": "做成 skill…",
  "Ask the agent to make this pipeline a skill": "让 agent 把这条流水线做成 skill",
  "{n} places": "装了 {n} 处",
  "To be updated": "要更新",
  "Not installed": "还没装",
  "Up to date": "最新",
  "Old name still there": "旧名字还在",
  "Taken": "被占了",
  "No place": "没地方",
  "pipeline.json or the steps changed after it was made": "装上之后 pipeline.json 或步骤改过",
  "One made from this pipeline under an older name is there: Update takes it away": "旁边还有一份用旧名字装的：点「更新」会把它卸掉",
  "Installed as a copy, and the pipeline can not be copied now: update it as a link": "装的是副本，可流水线现在做不成副本：改成链接再更新",
  "A SKILL.md not made from this pipeline is there: it is left as it is": "那里有一份不是这条流水线做的 SKILL.md：不写、不删",
  "No .claude/ folder above the pipeline: install it for all your sessions": "流水线上面没有 .claude/ 文件夹：装到我的所有会话",
  "Install as": "装成",
  "Copy": "副本",
  "Link": "链接",
  "Make those paths the pipeline's own, or install it as a link.": "把这些路径改成流水线自己的，或者装成链接。",
  "Export .zip": "导出 .zip",
  "{name}.zip: a copy of the pipeline as it is now, to give to someone": "{name}.zip：现在这条流水线的副本，给别人用",
  "Only a copy is given away, and this pipeline can not be copied.": "只能导出副本，而这条流水线做不成副本。",
  "In a new session, say what it makes, or /{name}: the agent runs it.": "新开的会话里说要做什么，或者 /{name}，agent 就会跑它。",
  "Where it is installed": "装到哪",
  "as a copy, made now": "按副本、现在生成的样子",
  "as a link, made now": "按链接、现在生成的样子",
  "All my sessions": "我的所有会话",
  "This project": "这个项目",
  "Every session on this machine": "这台机器上的所有会话",
  "Sessions in {folder}": "在 {folder} 里开的会话",
  "skill.to in pipeline.json": "pipeline.json 的 skill.to",
  "Installed as a copy: Update makes it a link": "装的是副本：点「更新」改成链接",
  "Installed as a link: Update makes it a copy": "装的是链接：点「更新」改成副本",
  "Made {when}": "{when} 装的",
  "Working…": "正在处理…",
  "Install": "装上",
  "Update": "更新",
  "Remove": "卸下",
  "Also for other agents:": "也给其他 agent 链上：",
  "Taken away from {place}": "已从「{place}」卸下",
  "{place}: already up to date": "{place}：已经是最新",
  "Installed: {place}": "装好了：{place}",
  "linked for {n} other agents' folders": "链到 {n} 个其他 agent 的文件夹",
  "Make this pipeline a skill: write skill in pipeline.json (a name, and a description in the words people say), then install it for all my sessions.": "把这条流水线做成 skill：在 pipeline.json 里写 skill（名字，和用人会说的话写的说明），再装到我的所有会话。",
  "Ask, or say what to change…": "提问，或者说要怎么改…",
  "Close comment": "关闭评论",
  "Send comment": "发送评论",
  "Write the comment first.": "先写评论。",
  "Click a step to see its log and files, and to comment on it.": "点一个步骤，看它的日志和产出，也可以直接评论它。",
};
const ja = {
  "Steps": "ステップ",
  "Skill": "Skill",
  "This run": "この実行",
  "Runs": "実行の一覧",
  "Started": "開始",
  "Whole log": "ログ全体を見る",
  "Look at it": "このステップを見る",
  "Mark all as seen": "すべて確認済みにする",
  "New step": "新しいステップ",
  "Taken out": "取り除かれた",
  "Model": "モデル",
  "Open": "開く",
  "Title": "名前",
  "Note": "説明",
  "Its script or prompt was rewritten.": "スクリプトかプロンプトが書き直された。",
  "{n} lines": "{n} 行",
  "The skill is to be updated.": "skill の更新が必要。",
  "Pipelines": "パイプライン",
  "No pipeline is open. An agent opens one with the tome-pipeline skill.": "開いているパイプラインはありません。agent が tome-pipeline skill で開きます。",
  "{n} steps": "{n} ステップ",
  "never run": "まだ実行していません",
  "All pipelines": "すべてのパイプライン",
  "This pipeline was removed.": "このパイプラインは削除されました。",
  "The pipeline could not be opened.": "パイプラインを開けません。",
  "{n} problems in pipeline.json": "pipeline.json に問題が {n} 件",
  "Not written yet": "未実装",
  "Done": "完了",
  "Unchanged, taken": "入力が同じなのでスキップ",
  "Running": "実行中",
  "Failed": "失敗",
  "Waits for you": "人を待っている",
  "No steps yet.": "ステップはまだありません。",
  "not written yet": "未実装",
  "not run yet": "まだ実行していません",
  "waiting for {s}": "{s} 待ち",
  "not reached": "まだ",
  "running": "実行中",
  "try {n}": "{n} 回目",
  "unchanged · {run}": "スキップ · {run} のもの",
  "waits for you": "回答待ち",
  "interrupted": "中断",
  "stopped": "停止",
  "not in this run": "今回は対象外",
  "done": "完了",
  "failed": "失敗",
  "waiting": "回答待ち",
  "Run": "実行",
  "Kind": "種類",
  "Script": "スクリプト",
  "Prompt": "プロンプト",
  "Question": "質問",
  "Needs": "前提",
  "Makes": "出力",
  "Retries": "リトライ",
  "Time limit": "タイムアウト",
  "Always runs": "毎回実行",
  "yes (it reads the outside world)": "はい（外部を読む）",
  "Log": "ログ",
  "No log.": "ログはありません。",
  "Files": "出力ファイル",
  "No files.": "ファイルはありません。",
  "Select a step.": "ステップを選んでください。",
  "Not written yet: {file}": "未作成：{file}",
  "After fixing it, carry the run on:": "直したら続きから実行：",
  "Taken from run {run}: its inputs did not change.": "入力が同じなので {run} の結果を使いました。",
  "Answer": "回答",
  "Or write your own:": "または自分で書く：",
  "Send answer": "回答する",
  "Sending…": "送信中…",
  "Answered. The run goes on.": "回答しました。続きを実行します。",
  "Could not answer: {detail}": "回答できませんでした: {detail}",
  "Running now (pid {pid})": "実行中（pid {pid}）",
  "beginning cut": "前半は省略",
  "Download": "ダウンロード",
  "(none)": "（なし）",
  "Comments": "コメント",
  "Comment": "コメント",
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
  "Ask about this pipeline, or say what to change.": "このパイプラインについて質問するか、直したい点を書いてください。",
  "What about this step? Ask, or say what to change.": "このステップについて質問するか、直したい点を書いてください。",
  "Reply": "返信",
  "Resolve": "解決",
  "Agent": "Agent",
  "You": "あなた",
  "Whole pipeline, not one step": "パイプライン全体",
  "Drop this place": "ここに限らない",
  "No comments yet. Select a step and press Comment.": "コメントはまだありません。ステップを選んで「コメント」を押します。",
  "{n} open comments": "未解決のコメント {n} 件",
  "run {run}": "{run} の実行",
  "Writes outside": "外に書く",
  "Params of this run": "この実行のパラメータ",
  "(empty)": "（空）",
  "default": "既定",
  "was {v}": "前は {v}",
  "Can not be copied": "コピーできない",
  "A copy, whole by itself: it runs on another machine as it is": "単体で動くコピー：パイプラインとランナーの写し付きで、別のマシンでもそのまま動く",
  "Points at this folder: this machine only": "このフォルダを指す：このマシンだけで使える",
  "Params": "パラメータ",
  "must be given": "必須",
  "default: the day it runs": "既定：実行日",
  "Reports when done": "完了時に報告",
  "It can not be copied:": "単体のコピーにできません：",
  "Make it a skill…": "skill にする…",
  "Ask the agent to make this pipeline a skill": "このパイプラインを skill にするよう agent に頼む",
  "{n} places": "{n} か所にインストール済み",
  "To be updated": "更新が必要",
  "Not installed": "未インストール",
  "Up to date": "最新",
  "Old name still there": "旧い名前のものが残っている",
  "Taken": "別のものがある",
  "No place": "置き場所がない",
  "pipeline.json or the steps changed after it was made": "インストール後に pipeline.json かステップが変わった",
  "One made from this pipeline under an older name is there: Update takes it away": "旧い名前でインストールしたものが隣にある：「更新」で取り除く",
  "Installed as a copy, and the pipeline can not be copied now: update it as a link": "コピーでインストールしたが、今はコピーできない：リンクにして更新する",
  "A SKILL.md not made from this pipeline is there: it is left as it is": "このパイプラインから作ったのではない SKILL.md がある：そのままにする",
  "No .claude/ folder above the pipeline: install it for all your sessions": "パイプラインの上に .claude/ フォルダがない：すべてのセッション向けにインストールする",
  "Install as": "インストール方法",
  "Copy": "コピー",
  "Link": "リンク",
  "Make those paths the pipeline's own, or install it as a link.": "それらのパスをパイプライン自身のものにするか、リンクでインストールする。",
  "Export .zip": ".zip で書き出す",
  "{name}.zip: a copy of the pipeline as it is now, to give to someone": "{name}.zip：今のパイプラインのコピー。人に渡す用",
  "Only a copy is given away, and this pipeline can not be copied.": "渡せるのはコピーだけで、このパイプラインはコピーできない。",
  "In a new session, say what it makes, or /{name}: the agent runs it.": "新しいセッションで作りたいものを言うか /{name} と打てば、agent が実行する。",
  "Where it is installed": "インストール先",
  "as a copy, made now": "コピーとして、今作るとこうなる",
  "as a link, made now": "リンクとして、今作るとこうなる",
  "All my sessions": "すべてのセッション",
  "This project": "このプロジェクト",
  "Every session on this machine": "このマシンのすべてのセッション",
  "Sessions in {folder}": "{folder} で開いたセッション",
  "skill.to in pipeline.json": "pipeline.json の skill.to",
  "Installed as a copy: Update makes it a link": "コピーでインストール済み：「更新」でリンクにする",
  "Installed as a link: Update makes it a copy": "リンクでインストール済み：「更新」でコピーにする",
  "Made {when}": "{when} にインストール",
  "Working…": "処理中…",
  "Install": "インストール",
  "Update": "更新",
  "Remove": "削除",
  "Also for other agents:": "ほかの agent にもリンク：",
  "Taken away from {place}": "「{place}」から削除した",
  "{place}: already up to date": "{place}：もう最新",
  "Installed: {place}": "インストールした：{place}",
  "linked for {n} other agents' folders": "ほかの agent のフォルダ {n} か所にリンク",
  "Make this pipeline a skill: write skill in pipeline.json (a name, and a description in the words people say), then install it for all my sessions.": "このパイプラインを skill にして：pipeline.json に skill（名前と、人が言う言葉で書いた説明）を書いて、すべてのセッション向けにインストールして。",
  "Ask, or say what to change…": "質問、または直したい点…",
  "Close comment": "コメントを閉じる",
  "Send comment": "コメントを送信",
  "Write the comment first.": "先にコメントを書いてください。",
  "Click a step to see its log and files, and to comment on it.": "ステップをクリックすると、ログと出力が見られ、そのままコメントできます。",
};
export const tables = { zh, ja };
// ---- embedded in an app ----
// `?embed=team`, or a host object an app put in before the page's scripts
// (`window.tomeHost`: `{embed, lang, theme, post(message)}`). Then the page is
// the pipeline alone: no bar of its own around the runs, no legend, no panel
// unless the host asks, a click on a step takes a comment, the host's colours
// and language; it tells the host what happens (`post`) and the host drives it
// (`window.tomeEmbed`). Without either, nothing below changes the page.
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
  // Until a pipeline is open: the theme, and no comment box to close.
  window.tomeEmbed = { setTheme: (theme) => void applyTheme(theme), closeBubble: () => {} };
}
/** Embedded: the host hears `ready` once, when the page is drawn (or after a few seconds anyway). */
let toldReady = false;
function maybeReady(more = {}) {
  if (!EMBED || toldReady) return;
  toldReady = true;
  // After the next paint; a page drawn off screen paints no frame, so a timer too.
  let said = false;
  const go = () => {
    if (said) return;
    said = true;
    tell("ready", more);
  };
  requestAnimationFrame(() => requestAnimationFrame(go));
  setTimeout(go, 120);
}
if (EMBED) setTimeout(() => maybeReady(), 4000);
/** Embedded: Esc closes what the page has open (`closeOnEsc` says whether it did), else the host hears it. */
let closeOnEsc = () => false;
if (EMBED) {
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.isComposing || e.defaultPrevented) return;
    e.preventDefault();
    if (!closeOnEsc()) tell("escapeUnhandled");
  });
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

const WRITE = { "content-type": "application/json", "x-tome-pipeline": "1" };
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
const q = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v !== null && v !== undefined)).toString();
const api = {
  pipelines: () => call("/api/pipelines"),
  pipeline: (id, run, signal) => call("/api/pipeline?" + q({ id, run }), signal ? { signal } : undefined),
  step: (id, run, step) => call("/api/step?" + q({ id, run, step })),
  answer: (id, body) => call("/api/answer?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
  comments: (id, signal) => call("/api/comments?" + q({ id }), signal ? { signal } : undefined),
  comment: (id, body) => call("/api/comments?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
  skill: (id, mode) => call("/api/skill?" + q({ id, mode })),
  install: (id, body) => call("/api/skill?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
};
const fileUrl = (id, run, step, file, params = {}) => `/o/${id}/${encodeURIComponent(run)}/${encodeURIComponent(step)}/${file.split("/").map(encodeURIComponent).join("/")}${Object.keys(params).length ? "?" + q(params) : ""}`;

// ---- small things ----

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const root = document.getElementById("root");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const el = (html) => {
  const d = document.createElement("template");
  d.innerHTML = html.trim();
  return d.content.firstElementChild;
};
const gone = (text) => {
  root.innerHTML = `<div class="center"><div>${esc(text)}</div><a href="/"${shell.on ? ' target="_top"' : ""}>${esc(t("All pipelines"))}</a></div>`;
  maybeReady();
};
const shortRun = (r) => (r ? r.replace(/^\d{4}-(\d\d)-(\d\d)_(\d\d)(\d\d)(\d\d)(-\d+)?$/, "$1-$2 $3:$4") : "");
const dur = (ms) => (ms >= 60000 ? `${Math.floor(ms / 60000)}m${String(Math.round((ms % 60000) / 1000)).padStart(2, "0")}s` : `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)}s`);
const size = (n) => (n >= 1 << 20 ? `${(n / (1 << 20)).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);
const ext = (f) => (f.match(/\.([a-z0-9]+)$/i)?.[1] ?? "").toLowerCase();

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
/** Embedded: the comment box's close and send. */
const X_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const UP_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M3.8 7.6L8 3.4l4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** A box as tall as what it holds (up to its limit). */
function growBox(box) {
  if (!box) return;
  box.style.height = "auto";
  box.style.height = Math.min(box.scrollHeight, 120) + "px";
}
/** Embedded: words cut to what the host takes, on one line unless `lines`. */
const cut = (s, n, lines = false) => {
  const x = lines ? String(s ?? "").trim() : String(s ?? "").replace(/\s+/g, " ").trim();
  return x.length > n ? x.slice(0, n - 1) + "…" : x;
};
const CHECK_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.4 6.3l2.3 2.3 4.9-5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---- the list ----

async function showList() {
  document.title = t("Pipelines");
  let list;
  try {
    list = (await api.pipelines()).pipelines;
  } catch {
    return gone(t("The pipeline could not be opened."));
  }
  root.innerHTML = `<div class="list"><h1>${esc(t("Pipelines"))}</h1>${
    list.length
      ? list
          .map(
            (p) => `<a class="list-row" href="/p/${p.id}"><b>${esc(p.title)}</b><span class="mono dim">${esc(p.root)}</span><span class="dim" style="font-size:12px">${esc(t("{n} steps", { n: p.steps }))} · ${
              p.last ? `<span class="dot ${esc(p.last.state)}"></span>${esc(shortRun(p.last.run))} ${esc(t(p.last.state))}` : esc(t("never run"))
            }${p.open ? ` · <span class="count">${esc(t("{n} open comments", { n: p.open }))}</span>` : ""}</span></a>`,
          )
          .join("")
      : `<p class="dim">${esc(t("No pipeline is open. An agent opens one with the tome-pipeline skill."))}</p>`
  }</div>`;
  maybeReady();
}

// ---- one pipeline ----

/** The skill made from the pipeline, chosen like a step (its chip in the bar). */
const SKILL = "@skill";
/** A place's state, where the skill is (or is not) installed. */
const PLACE_STATE = { ok: "Up to date", stale: "To be updated", missing: "Not installed", renamed: "Old name still there", blocked: "Can not be copied", foreign: "Taken", nowhere: "No place" };
const PLACE_WHY = {
  stale: "pipeline.json or the steps changed after it was made",
  renamed: "One made from this pipeline under an older name is there: Update takes it away",
  blocked: "Installed as a copy, and the pipeline can not be copied now: update it as a link",
  foreign: "A SKILL.md not made from this pipeline is there: it is left as it is",
  nowhere: "No .claude/ folder above the pipeline: install it for all your sessions",
};
const SKILL_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const COL = 236;
const ROW = 92;
const NODE_W = 176;
const NODE_H = 72;
const LANE = 22;

function stepLine(v, s) {
  const st = v.run?.steps?.[s.id];
  if (!s.implemented && (!st || st.state === "pending" || st.state === "failed")) return { cls: "plan", text: t("not written yet") };
  if (!st) return { cls: "", text: t("not run yet") };
  switch (st.state) {
    case "pending": {
      const before = s.needs.find((n) => !["done", "skipped"].includes(v.run.steps[n]?.state));
      return { cls: "", text: before ? t("waiting for {s}", { s: v.steps.find((x) => x.id === before)?.title ?? before }) : t("not reached") };
    }
    case "running":
      return { cls: "running", text: `${t("running")} · ${dur(Date.now() - Date.parse(st.startedAt))}${st.tries > 1 ? ` · ${t("try {n}", { n: st.tries })}` : ""}` };
    case "done":
      return { cls: "done", text: st.ms !== undefined ? dur(st.ms) : t("done") };
    case "skipped":
      return { cls: "skipped", text: t("unchanged · {run}", { run: shortRun(st.from) }) };
    case "failed":
      return { cls: "failed", text: st.error ?? t("failed") };
    case "waiting":
      return { cls: "waiting", text: t("waits for you") };
    case "interrupted":
      return { cls: "interrupted", text: t("interrupted") };
    case "off":
      return { cls: "", text: t("not in this run") };
    default:
      return { cls: "", text: st.state };
  }
}

function graphHtml(v, sel, pins = {}, over = {}) {
  if (!v.steps.length) return `<p class="empty" style="margin:12px 16px">${esc(t("No steps yet."))}</p>`;
  const cols = Math.max(...v.steps.map((s) => s.at[0])) + 1;
  const lanes = v.lanes ?? {};
  const rows = Math.max(...v.steps.map((s) => s.at[1]), ...Object.values(lanes).flat().map((c) => c[1])) + 1;
  // a row with a box is a box tall; a row that only lines pass through is thin
  const boxRow = new Set(v.steps.map((s) => s.at[1]));
  const top = [0];
  for (let r = 0; r < rows; r++) top.push(top[r] + (boxRow.has(r) ? ROW : LANE));
  const mid = (r) => top[r] + (boxRow.has(r) ? NODE_H / 2 : (LANE - 8) / 2);
  const w = (cols - 1) * COL + NODE_W;
  const h = top[rows] - (boxRow.has(rows - 1) ? ROW - NODE_H : 8);
  const pos = Object.fromEntries(v.steps.map((s) => [s.id, [s.at[0] * COL, top[s.at[1]]]]));
  // each line: from the right of what it needs, straight through each empty cell it passes, to the left of the step
  const lines = [];
  for (const s of v.steps) {
    for (const n of s.needs) {
      if (!pos[n] || n === s.id) continue;
      const via = [];
      for (const [c, r] of lanes[`${n}>${s.id}`] ?? []) via.push([c * COL, mid(r)], [c * COL + NODE_W, mid(r)]);
      lines.push({ from: n, to: s.id, via, ok: ["done", "skipped"].includes(v.run?.steps?.[n]?.state) });
    }
  }
  // the lines that leave or enter one box spread along its side, in the order of where they go or come from
  const port = (key, side, aim) => {
    const group = new Map();
    for (const l of lines) (group.get(l[key]) ?? group.set(l[key], []).get(l[key])).push(l);
    for (const [id, list] of group) {
      list.sort((a, b) => aim(a) - aim(b));
      const gap = list.length > 1 ? Math.min(12, (NODE_H - 28) / (list.length - 1)) : 0;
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
    return `<path class="${l.ok ? "ok" : ""}" d="${d}" marker-end="url(#ah${l.ok ? "ok" : ""})"/>`;
  });
  const nodes = v.steps
    .map((s) => {
      const line = stepLine(v, s);
      return `<button class="node ${line.cls}${s.id === sel ? " sel" : ""}" data-step="${esc(s.id)}" style="left:${pos[s.id][0]}px;top:${pos[s.id][1]}px">${pins[s.id] ? `<span class="pin${pins[s.id].look}">${pins[s.id].n}</span>` : ""}<span class="k">${esc(s.kind)}</span>${s.outside ? `<span class="out" title="${esc(t("Writes outside"))}: ${esc(s.outside)}">↗</span>` : ""}<div class="t">${esc(s.title)} ${s.title !== s.id ? `<span class="mono">${esc(s.id)}</span>` : ""}</div><div class="s" title="${esc(line.text)}">${esc(line.text)}</div></button>`;
    })
    .join("");
  // in a shell: the comments' marks on a step's corner, each a button of its own
  const marks = v.steps.filter((s) => over[s.id]).map((s) => `<div class="pins" style="left:${pos[s.id][0]}px;top:${pos[s.id][1]}px">${over[s.id]}</div>`).join("");
  const marker = (id, color) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" style="fill:${color};stroke:none"/></marker>`;
  return `<div class="graph" style="width:${w}px;height:${h}px"><svg width="${w}" height="${h}" aria-hidden="true"><defs>${marker("ah", "var(--edge)")}${marker("ahok", "var(--ok)")}</defs>${edges.join("")}</svg>${nodes}${marks}</div>`;
}

function defHtml(s) {
  const rows = [[t("Kind"), `<code>${esc(s.kind)}</code>`]];
  if (s.kind === "sh") rows.push([t("Script"), `<code>${esc(s.run)}</code>`]);
  if (s.kind === "agent") rows.push([t("Prompt"), `<code>${esc(s.prompt)}</code>${s.model ? ` · <code>${esc(s.model)}</code>` : ""}`]);
  if (s.kind === "human") rows.push([t("Question"), esc(s.ask)]);
  rows.push([t("Needs"), s.needs.length ? s.needs.map((n) => `<code>${esc(n)}</code>`).join(" ") : esc(t("(none)"))]);
  rows.push([t("Makes"), s.out.length ? s.out.map((n) => `<code>${esc(n)}</code>`).join(" ") : esc(t("(none)"))]);
  if (s.retry) rows.push([t("Retries"), String(s.retry)]);
  if (s.timeoutMs) rows.push([t("Time limit"), dur(s.timeoutMs)]);
  if (s.fresh) rows.push([t("Always runs"), esc(t("yes (it reads the outside world)"))]);
  if (s.outside) rows.push([t("Writes outside"), `<span class="outside">↗</span> ${esc(s.outside)}`]);
  const note = s.note ? `<p class="note">${esc(s.note)}</p>` : "";
  return `${note}<dl class="kv">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl>`;
}

/** A CSV or TSV's first rows as a table. */
function tableHtml(text, sep) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = [];
    let cur = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted) {
        if (c === '"' && line[i + 1] === '"') (cur += '"'), i++;
        else if (c === '"') quoted = false;
        else cur += c;
      } else if (c === '"' && cur === "") quoted = true;
      else if (c === sep) cells.push(cur), (cur = "");
      else cur += c;
    }
    cells.push(cur);
    rows.push(cells);
    if (rows.length > 60) break;
  }
  if (!rows.length) return "";
  const [head, ...body] = rows;
  return `<table><thead><tr>${head.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

async function previewInto(box, url, file, bytes) {
  const e = ext(file);
  if (["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(e)) box.innerHTML = `<img src="${esc(url)}" alt="${esc(file)}">`;
  else if (["mp3", "wav", "m4a", "ogg"].includes(e)) box.innerHTML = `<audio controls preload="metadata" src="${esc(url)}"></audio>`;
  else if (["mp4", "webm", "mov"].includes(e)) box.innerHTML = `<video controls preload="metadata" src="${esc(url)}"></video>`;
  else if (/^(txt|md|json|jsonl|ndjson|csv|tsv|srt|vtt|log|ya?ml|toml|xml|sql|html?|css|js|mjs|py|sh)$/.test(e) && bytes <= 512 * 1024) {
    try {
      const res = await fetch(url);
      let text = await res.text();
      if (e === "csv" || e === "tsv") {
        box.innerHTML = tableHtml(text, e === "csv" ? "," : "\t");
        return;
      }
      if (e === "json") {
        try {
          text = JSON.stringify(JSON.parse(text), null, 2);
        } catch {
          // as it is
        }
      }
      box.innerHTML = `<pre>${esc(text.length > 6000 ? text.slice(0, 6000) + "\n…" : text)}</pre>`;
    } catch {
      box.innerHTML = "";
    }
  }
}

async function showPipeline(id) {
  let v;
  try {
    v = await api.pipeline(id, null);
  } catch (e) {
    return gone(e.code === "NotFound" ? t("This pipeline was removed.") : t("The pipeline could not be opened."));
  }
  let sel = new URLSearchParams(location.search).get("step");
  let chosenRun = null; // null: follow the latest
  let lowerKey = "";
  let stepData = null;
  // The comments: the threads, whether an agent waits, the one opened, the place of the one being written, the pending one being rewritten, what is typed.
  const cm = { threads: [], listening: false, seen: "", active: null, draft: null, editing: null, texts: {} };
  const openThreads = () => cm.threads.filter((x) => !x.resolved);
  const inState = (st) => openThreads().filter((x) => stateOf(x) === st);

  root.innerHTML = `<div class="pipe">
    <header class="bar"><a href="/" aria-label="${esc(t("All pipelines"))}">←</a><span class="name"></span><span class="path mono"></span><button class="skill-chip" hidden></button><span class="grow"></span><span class="warn"></span><span class="busy dim"></span><div class="runs"></div><span class="agent-pill"></span><button class="primary sendall" disabled></button><button class="toggle"></button></header>
    <div class="body">
      <main class="main">
        <div class="params" hidden></div>
        <div class="legend"><span class="plan">${esc(t("Not written yet"))}</span><span class="done">${esc(t("Done"))}</span><span class="skipped">${esc(t("Unchanged, taken"))}</span><span class="running">${esc(t("Running"))}</span><span class="failed">${esc(t("Failed"))}</span><span class="waiting">${esc(t("Waits for you"))}</span><span class="outside" hidden>${esc(t("Writes outside"))}</span></div>
        <div class="graph-wrap"></div>
        <div class="lower"><section class="pane left"></section><section class="pane right"></section></div>
      </main>
      <aside class="panel"></aside>
    </div>
  </div>`;
  const page = root.querySelector(".pipe");
  const $ = (s) => root.querySelector(s);
  const panel = $(".panel");

  // -- embedded: a click on a step opens a comment box beside it --

  /** The box's step (null: closed); whether it was sent empty. What is typed stays with its step (`cm.texts["step:<id>"]`). */
  const eb = { step: null, empty: false };
  const bubble = EMBED ? el(`<div class="bubble" hidden></div>`) : null;
  if (bubble) page.append(bubble);
  let bubbleTold = false;
  let countsTold = "";
  const nodeOf = (step) => root.querySelector(`.node[data-step="${CSS.escape(step)}"]`);
  /** Embedded: what the host shows of a comment sent: which step (or the pipeline), the run in words, the words. */
  const sentItem = (anchor, text) => ({
    board: cut(anchor ? anchor.title ?? anchor.step : v.title, 120),
    where: cut(!anchor ? t("Whole pipeline, not one step") : anchor.run ? t("run {run}", { run: shortRun(anchor.run) }) : anchor.step, 120),
    text: cut(text, 2000, true),
  });
  const tellSent = (items) => void (items.length && tell("commentsSent", { items: items.slice(0, 20) }));

  function renderBubble() {
    if (!EMBED) return;
    const s = eb.step ? v.steps.find((x) => x.id === eb.step) : null;
    if (!s) eb.step = null;
    if (Boolean(s) !== bubbleTold) {
      bubbleTold = Boolean(s);
      tell("bubble", { open: bubbleTold });
    }
    if (!s) {
      bubble.hidden = true;
      bubble.innerHTML = "";
      return;
    }
    // The same step's box stays (what is typed, the caret).
    if (bubble.querySelector(".pin-form")?.dataset.step !== s.id) {
      bubble.innerHTML =
        `<form class="pin-form" data-step="${esc(s.id)}"><label title="${esc(s.id)}">${esc(s.title)}</label>` +
        `<textarea rows="1" placeholder="${esc(t("Ask, or say what to change…"))}" aria-label="${esc(s.title)}">${esc(cm.texts["step:" + s.id] ?? "")}</textarea>` +
        `<button type="button" class="x" title="${esc(t("Close comment"))}" aria-label="${esc(t("Close comment"))}">${X_ICON}</button>` +
        (shell.on ? `<button type="button" class="keep">${esc(t("Add to pending"))} <kbd>${esc(KEY.pend)}</kbd></button>` : "") +
        `<button type="button" class="up" title="${esc(t("Send comment"))}" aria-label="${esc(t("Send comment"))}">${UP_ICON}</button></form>` +
        `<div class="need" role="alert" hidden>${esc(t("Write the comment first."))}</div>`;
      growBox(bubble.querySelector("textarea"));
    }
    bubble.querySelector(".need").hidden = !eb.empty;
    placeBubble();
  }

  /** Puts the box beside its step, inside the graph's view; the step out of sight: hidden. */
  function placeBubble() {
    if (!EMBED || !eb.step) return;
    const node = nodeOf(eb.step);
    const wrap = $(".graph-wrap");
    if (!node || !wrap || !bubble.firstChild) return void (bubble.hidden = true);
    const r = node.getBoundingClientRect();
    const box = wrap.getBoundingClientRect();
    if (r.bottom < box.top || r.top > box.bottom || r.right < box.left || r.left > box.right) return void (bubble.hidden = true);
    bubble.hidden = false;
    const w = bubble.offsetWidth;
    const h = bubble.offsetHeight;
    const clamp = (x, lo, hi) => Math.min(Math.max(x, lo), hi);
    let left = r.right + 10;
    if (left + w > innerWidth - 8) left = r.left - w - 10;
    left = clamp(left, 8, Math.max(8, innerWidth - w - 8));
    // No room on either side: under the step.
    const under = left < r.right && left + w > r.left;
    let top = under ? r.bottom + 8 : r.top + r.height / 2 - h / 2;
    if (shell.on) {
      // Under the step (over it when there is no room): what comes next, on its right, stays in sight.
      left = clamp(r.left, 8, Math.max(8, innerWidth - w - 8));
      top = r.bottom + 10 + h > innerHeight - 8 ? r.top - h - 10 : r.bottom + 10;
    }
    bubble.style.left = left + "px";
    bubble.style.top = clamp(top, 8, Math.max(8, innerHeight - h - 8)) + "px";
  }

  function openBubble(step) {
    // In a shell on a phone there is one box, the shell's.
    if (shell.on && matchMedia("(max-width: 699px)").matches) return void tell("compose");
    eb.step = step;
    eb.empty = false;
    renderBubble();
    const box = bubble.querySelector(".pin-form textarea");
    if (box) {
      box.focus();
      box.setSelectionRange(box.value.length, box.value.length);
    }
  }

  /** Closes the box; what was typed stays with its step. */
  function closeBubble() {
    eb.step = null;
    eb.empty = false;
    renderBubble();
  }

  /** In a shell: closes the box; what was written in it is kept, not sent. */
  async function keepDraft() {
    const step = eb.step;
    const text = (cm.texts["step:" + step] ?? "").trim();
    closeBubble();
    if (!step || !text) return;
    cm.texts["step:" + step] = "";
    try {
      await act({ op: "new", anchor: { step, run: v.run?.run ?? null }, text, send: false });
    } catch (e) {
      cm.texts["step:" + step] = text;
      console.error(e);
    }
  }

  /** The box's words go to the agent's queue as a comment on the step (`send` false: kept); the host hears what was sent. */
  async function sendBubble(send = true) {
    const s = v.steps.find((x) => x.id === eb.step);
    if (!s) return;
    const key = "step:" + s.id;
    const text = (cm.texts[key] ?? "").trim();
    if (!text) {
      eb.empty = true;
      renderBubble();
      return void bubble.querySelector(".pin-form textarea")?.focus();
    }
    const anchor = { step: s.id, title: s.title, run: v.run?.run ?? null };
    // At once: the box goes; taken back if the server says no.
    cm.texts[key] = "";
    closeBubble();
    try {
      await act({ op: "new", anchor: { step: anchor.step, run: anchor.run }, text, send });
      if (send) tellSent([sentItem(anchor, text)]);
    } catch (e) {
      console.error(e);
      cm.texts[key] = text;
      openBubble(s.id);
    }
  }

  if (EMBED) {
    bubble.addEventListener("input", (e) => {
      if (!e.target.closest(".pin-form textarea") || !eb.step) return;
      cm.texts["step:" + eb.step] = e.target.value;
      if (eb.empty && e.target.value.trim()) {
        eb.empty = false;
        bubble.querySelector(".need").hidden = true;
      }
      growBox(e.target);
      placeBubble();
    });
    bubble.addEventListener("keydown", (e) => {
      // Enter sends, Shift+Enter is a new line; nothing while a word is being composed (an input method).
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        return void sendBubble(!(shell.on && e.altKey));
      }
      if (e.key === "Escape" && !e.isComposing) {
        e.preventDefault();
        e.stopPropagation();
        if (shell.on) keepDraft();
        else closeBubble();
      }
    });
    bubble.addEventListener("click", (e) => {
      if (e.target.closest(".pin-form .x")) return void (shell.on ? keepDraft() : closeBubble());
      if (e.target.closest(".pin-form .keep")) return void sendBubble(false);
      if (e.target.closest(".pin-form .up")) return void sendBubble();
    });
    bubble.addEventListener("submit", (e) => e.preventDefault());
    closeOnEsc = () => {
      if (!eb.step) {
        if (!shell.on || !cm.active) return false;
        cm.active = null;
        renderTop();
        return true;
      }
      if (shell.on) keepDraft();
      else closeBubble();
      return true;
    };
    addEventListener("resize", placeBubble);
    $(".graph-wrap").addEventListener("scroll", placeBubble);
  }

  const renderTop = () => {
    document.title = v.title;
    $(".name").textContent = v.title;
    $(".path").textContent = v.root;
    $(".warn").textContent = v.problems.length ? t("{n} problems in pipeline.json", { n: v.problems.length }) : "";
    $(".warn").title = v.problems.join("\n");
    $(".busy").textContent = v.busy ? t("Running now (pid {pid})", { pid: v.busy.pid }) : "";
    const chip = $(".skill-chip");
    chip.hidden = Boolean(v.problems.length);
    if (!v.skill) {
      // No skill in pipeline.json yet: the agent writes it (a name, a description in people's words) when asked.
      chip.className = "skill-chip missing";
      chip.textContent = t("Make it a skill…");
      chip.title = t("Ask the agent to make this pipeline a skill");
    } else {
      const sk = v.skill;
      chip.className = `skill-chip ${sk.state === "ok" ? "" : sk.state === "stale" ? "stale" : "missing"}${sel === SKILL ? " on" : ""}`;
      const said = sk.state === "ok" ? t("{n} places", { n: sk.count }) : sk.state === "stale" ? t("To be updated") : t("Not installed");
      chip.innerHTML = `${SKILL_ICON}skill <b>/${esc(sk.name)}</b> · ${esc(said)}`;
      chip.title = said;
    }
    const params = $(".params");
    const values = v.run?.params;
    params.hidden = !values || !v.params.length;
    if (values) {
      const from = (n) => (Object.hasOwn(v.run.was ?? {}, n) ? t("was {v}", { v: v.run.was[n] === "" ? t("(empty)") : v.run.was[n] }) : (v.run.set ?? []).includes(n) ? "--set" : t("default"));
      params.innerHTML = `<span class="lbl">${esc(t("Params of this run"))}</span>${Object.entries(values)
        .map(([n, x]) => `<span class="p"><span class="k">${esc(n)}</span><span class="v${x === "" ? " dim" : ""}">${esc(x === "" ? t("(empty)") : x)}</span><span class="src">${esc(from(n))}</span></span>`)
        .join("")}`;
    }
    $(".legend .outside").hidden = !v.steps.some((s) => s.outside);
    const runName = v.run?.run ?? null;
    $(".runs").innerHTML = v.runs.map((r) => `<button data-run="${esc(r.run)}" class="${r.run === runName ? "on" : ""}"><span class="dot ${esc(r.state ?? "")}"></span>${esc(shortRun(r.run))}${r.state && r.state !== "done" ? ` ${esc(t(r.state))}` : ""}</button>`).join("");
    const n = openThreads().length;
    $(".toggle").textContent = `${t("Comments")}${n ? ` ${n}` : ""}`;
    const queued = inState("queued").length;
    const pill = $(".agent-pill");
    pill.className = "agent-pill" + (cm.listening ? " on" : queued ? " queued" : "");
    pill.innerHTML = `<span class="dot" aria-hidden="true"></span>` + (cm.listening ? esc(t("Agent Online")) : queued ? `<b>${esc(t("{n} queued", { n: queued }))}</b> · ${esc(t("Agent Offline"))}` : esc(t("Agent Offline")));
    const pending = inState("pending").length;
    $(".sendall").disabled = pending === 0;
    $(".sendall").innerHTML = `${esc(t("Send all"))} <span class="n">${pending}</span>` + (pending ? `<kbd>${esc(KEY.all)}</kbd>` : "");
    const pins = {};
    for (const x of openThreads()) if (x.anchor) pins[x.anchor.step] = { n: x.n, look: { pending: " pending", answered: " replied" }[stateOf(x)] ?? "" };
    const wrap = $(".graph-wrap");
    const sx = wrap.scrollLeft;
    const sy = wrap.scrollTop;
    wrap.innerHTML = shell.on ? graphHtml(v, sel, {}, shellPins()) : graphHtml(v, sel, pins);
    wrap.scrollLeft = sx;
    if (shell.on) wrap.scrollTop = sy;
    if (EMBED) {
      // The host's toolbar: Send all n, Comments n.
      if (`${pending}/${n}` !== countsTold) {
        countsTold = `${pending}/${n}`;
        tell("counts", { pending, open: n });
      }
      renderBubble();
      tellShell();
    }
  };

  const renderLower = async (force) => {
    const left = $(".left");
    const right = $(".right");
    if (shell.on) page.classList.toggle("at-skill", sel === SKILL && Boolean(v.skill));
    if (sel === SKILL && v.skill) return void (await renderSkill(force));
    if (shell.on) return void (await renderWork());
    const s = v.steps.find((x) => x.id === sel);
    if (!s) {
      left.innerHTML = `<p class="empty">${esc(t("Select a step."))}</p>`;
      right.innerHTML = "";
      lowerKey = "";
      return;
    }
    const st = v.run?.steps?.[s.id] ?? null;
    const runName = v.run?.run ?? null;
    const key = JSON.stringify([s, st, runName]);
    if (key === lowerKey && !force && st?.state !== "running") return;
    const keepAnswer = key === lowerKey && left.querySelector(".answer");
    lowerKey = key;
    stepData = runName && st && st.state !== "off" ? await api.step(id, runName, s.id).catch(() => null) : null;
    const line = stepLine(v, s);
    let hint = "";
    if (!s.implemented) hint = `<div class="hint">${esc(t("Not written yet: {file}", { file: s.kind === "sh" ? s.run.split(/\s/)[0] : s.prompt }))}</div>`;
    else if (st && ["failed", "interrupted"].includes(st.state)) hint = `<div class="hint">${esc(t("After fixing it, carry the run on:"))}<br><code>pipeline.mjs resume "${esc(v.root)}"</code></div>`;
    else if (st?.state === "skipped") hint = `<div class="hint">${esc(t("Taken from run {run}: its inputs did not change.", { run: st.from }))}</div>`;
    const log = stepData?.log;
    const logHtml = log && log.text ? `<pre class="log">${log.cut ? `<span style="color:var(--log-dim)">… ${esc(t("beginning cut"))}</span>\n` : ""}${esc(log.text)}</pre>` : `<p class="empty">${esc(t("No log."))}</p>`;
    const form = s.kind === "human" && st?.state === "waiting" ? answerHtml(s) : "";
    if (keepAnswer && form) {
      left.querySelector(".log-box").innerHTML = logHtml;
    } else {
      left.innerHTML = `<div class="headline"><h2>${esc(s.title)}${s.title !== s.id ? ` <span class="mono dim">${esc(s.id)}</span>` : ""}</h2><span class="st ${esc(line.cls)}">${esc(line.text)}</span><span class="grow"></span><button class="comment-here">${esc(t("Comment"))}</button></div>${form}${hint}${defHtml(s)}${s.kind !== "human" ? `<h3>${esc(t("Log"))}</h3><div class="log-box">${logHtml}</div>` : ""}`;
      const pre = left.querySelector("pre.log");
      if (pre) pre.scrollTop = pre.scrollHeight;
      if (form) wireAnswer(left, s, runName);
    }
    const files = (stepData?.files ?? []).filter((f) => !f.file.startsWith("_"));
    right.innerHTML = `<h3 style="margin-top:0">${esc(t("Files"))}</h3>${
      files.length
        ? `<ul class="files">${files.map((f) => `<li><div class="row"><a href="${esc(fileUrl(id, runName, s.id, f.file))}" target="_blank" rel="noopener">${esc(f.file)}</a><span>${esc(size(f.size))} · <a href="${esc(fileUrl(id, runName, s.id, f.file, { download: 1 }))}">${esc(t("Download"))}</a></span></div><div class="preview" data-file="${esc(f.file)}" data-size="${f.size}"></div></li>`).join("")}</ul>`
        : `<p class="empty">${esc(t("No files."))}</p>`
    }${stepData?.prompt ? `<h3>${esc(t("Prompt"))}</h3><a class="mono" href="${esc(fileUrl(id, runName, s.id, "_prompt.md"))}" target="_blank" rel="noopener">_prompt.md</a>` : ""}`;
    for (const box of right.querySelectorAll(".preview")) previewInto(box, fileUrl(id, runName, s.id, box.dataset.file), box.dataset.file, Number(box.dataset.size));
  };

  /** The skill made from the pipeline: where it is installed (the project's, the user's), as a copy or a link, given away as a zip, and its SKILL.md. */
  const renderSkill = async (force) => {
    const left = $(".left");
    const right = $(".right");
    const sk = v.skill;
    const mode = skillMode(sk);
    const key = JSON.stringify(["skill", sk, v.params, v.steps.map((s) => s.outside), mode, sk.places.map(picked), skillBusy, skillMsg]);
    if (key === lowerKey && !force) return;
    lowerKey = key;
    const code = (x) => `<code>${esc(x)}</code>`;
    const param = (x) => `${code(x.name)}${x.default === null ? ` (${esc(t("must be given"))})` : x.default === "{today}" ? ` (${esc(t("default: the day it runs"))})` : x.default === "" ? "" : ` (${esc(t("default"))} ${code(x.default)})`}`;
    const outside = v.steps.filter((s) => s.outside);
    const rows = [
      [t("Params"), v.params.length ? v.params.map(param).join(" · ") : esc(t("(none)"))],
      [t("Writes outside"), outside.length ? outside.map((s) => code(s.id)).join(" · ") : esc(t("(none)"))],
      [t("Reports when done"), sk.results.length ? sk.results.map(code).join(" · ") : esc(t("(none)"))],
    ];
    const seg = `<span class="seg" role="group" aria-label="${esc(t("Install as"))}"><button data-mode="copy" class="${mode === "copy" ? "on" : ""}"${sk.copy.ok ? "" : ` disabled title="${esc(t("It can not be copied:"))}"`}>${esc(t("Copy"))}</button><button data-mode="link" class="${mode === "link" ? "on" : ""}">${esc(t("Link"))}</button></span>`;
    const how = t(mode === "copy" ? "A copy, whole by itself: it runs on another machine as it is" : "Points at this folder: this machine only");
    const stops = sk.copy.ok ? "" : `<div class="stops">${esc(t("It can not be copied:"))}<ul>${sk.copy.stops.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${esc(t("Make those paths the pipeline's own, or install it as a link."))}</div>`;
    const give = sk.copy.ok
      ? `<a class="btn" href="/api/skill.zip?${q({ id })}" download="${esc(sk.name)}.zip">${esc(t("Export .zip"))}</a><span>${esc(t("{name}.zip: a copy of the pipeline as it is now, to give to someone", { name: sk.name }))}</span>`
      : `<button disabled>${esc(t("Export .zip"))}</button><span>${esc(t("Only a copy is given away, and this pipeline can not be copied."))}</span>`;
    const warns = sk.copy.ok && sk.warn.length ? `<ul class="warns">${sk.warn.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
    const msg = skillMsg ? `<div class="hint${skillMsg.ok ? " ok" : " warn"}">${esc(skillMsg.text)}</div>` : "";
    const use = sk.count ? `<div class="hint ok">${esc(t("In a new session, say what it makes, or /{name}: the agent runs it.", { name: sk.name }))}</div>` : "";
    left.innerHTML = `<div class="headline"><h2>skill <span class="mono">/${esc(sk.name)}</span></h2><span class="st ${sk.state === "ok" ? "done" : "waiting"}">${esc(sk.state === "ok" ? t("{n} places", { n: sk.count }) : sk.state === "stale" ? t("To be updated") : t("Not installed"))}</span><span class="grow"></span><button class="comment-here">${esc(t("Comment"))}</button></div><p class="note">${esc(sk.description)}</p><dl class="kv">${rows.map(([k, x]) => `<dt>${esc(k)}</dt><dd>${x}</dd>`).join("")}</dl>
      <div class="install"><div class="install-top"><h3>${esc(t("Where it is installed"))}</h3><span class="dim">${esc(t("Install as"))}</span>${seg}<span class="dim how">${esc(how)}</span></div>${stops}${sk.places.map((x) => placeRow(x, mode)).join("")}<div class="give">${give}</div>${warns}</div>${msg}${use}`;
    const got = await api.skill(id, mode).catch(() => null);
    right.innerHTML = `<h3 style="margin-top:0">SKILL.md <span class="dim">· ${esc(t(mode === "copy" ? "as a copy, made now" : "as a link, made now"))}</span></h3>${got?.text ? `<pre class="skill-md">${esc(got.text)}</pre>` : `<p class="empty">${esc(t("(none)"))}</p>`}`;
  };

  // -- installing the skill --

  /** How the page installs the skill: chosen with the buttons, else as it is installed, else as pipeline.json says (a copy only when it can be). */
  let chosenMode = null;
  let skillBusy = null; // the place being installed or taken away
  let skillMsg = null; // {ok, text} of the last of those
  const agentPick = {}; // place → the agents' folders chosen while it is not installed
  const skillMode = (sk) => {
    const m = chosenMode ?? sk.places.find((x) => x.mode)?.mode ?? sk.mode;
    return m === "copy" && !sk.copy.ok ? "link" : m;
  };
  /** The agents' folders a place links from: as they are when it is installed, else the chosen ones (all at first). */
  const picked = (x) => (x.mode ? x.agents.filter((a) => a.linked).map((a) => a.dir) : agentPick[x.at] ?? x.agents.map((a) => a.dir));
  const placeName = (at) => t(at === "user" ? "All my sessions" : "This project");
  const shortDir = (d) => (d.lastIndexOf("/.") >= 0 ? d.slice(d.lastIndexOf("/.") + 1) : d);
  const placeRow = (x, mode) => {
    const project = x.dir?.match(/([^/]+)\/\.claude\/skills\/[^/]+$/)?.[1];
    const sub = x.at === "user" ? t("Every session on this machine") : project ? t("Sessions in {folder}", { folder: project }) : t("skill.to in pipeline.json");
    // Installed the other way than the buttons say: up to date as it is; Update makes it the way chosen.
    const differs = x.mode && x.mode !== mode && (x.state === "ok" || x.state === "stale");
    const st = x.state;
    const why = differs ? t(x.mode === "copy" ? "Installed as a copy: Update makes it a link" : "Installed as a link: Update makes it a copy") : PLACE_WHY[x.state] ? t(PLACE_WHY[x.state]) : x.madeAt ? t("Made {when}", { when: new Date(x.madeAt).toLocaleString() }) : "";
    const busy = skillBusy === x.at;
    const btn = (act, cls, label) => `<button class="${cls}" data-act="${act}" data-at="${esc(x.at)}"${skillBusy ? " disabled" : ""}>${esc(t(label))}</button>`;
    const acts = busy ? `<span class="dim">${esc(t("Working…"))}</span>` : x.state === "missing" ? btn("install", "primary", "Install") : ["stale", "renamed", "blocked"].includes(st) ? btn("install", "primary", "Update") + btn("remove", "danger", "Remove") : x.state === "ok" ? (differs ? btn("install", "", "Update") : "") + btn("remove", "danger", "Remove") : "";
    const chosen = picked(x);
    const off = Boolean(skillBusy) || x.state === "nowhere" || x.state === "foreign";
    const agents = x.agents.length ? `<div class="agents">${esc(t("Also for other agents:"))}${x.agents.map((a) => `<label class="cb"><input type="checkbox" data-agent="${esc(a.dir)}" data-at="${esc(x.at)}"${chosen.includes(a.dir) ? " checked" : ""}${off ? " disabled" : ""}><code>${esc(shortDir(a.dir))}</code></label>`).join("")}</div>` : "";
    const cls = { ok: "done", stale: "waiting", renamed: "waiting", blocked: "failed", foreign: "failed" }[st] ?? "dim";
    return `<div class="place"><div class="w">${esc(placeName(x.at))}<small>${esc(sub)}</small></div><div class="p">${x.dir ? `<code>${esc(x.dir)}</code>` : ""}${agents}${why ? `<div class="why">${esc(why)}</div>` : ""}</div><div class="s st ${cls}">${esc(t(PLACE_STATE[st]))}</div><div class="act">${acts}</div></div>`;
  };
  /** Installs (or makes again) or takes away the skill at a place, then shows what happened. */
  const install = async (at, act, agents = null) => {
    const sk = v.skill;
    const x = sk.places.find((p) => p.at === at);
    const body = act === "remove" ? { at, remove: true } : { at, mode: act === "agents" ? x.mode : skillMode(sk), agents: agents ?? picked(x) };
    skillBusy = at;
    skillMsg = null;
    await renderSkill(true);
    try {
      const r = await api.install(id, body);
      const where = placeName(at);
      skillMsg = { ok: true, text: act === "remove" ? t("Taken away from {place}", { place: where }) : r.state === "unchanged" && act !== "agents" ? t("{place}: already up to date", { place: where }) : t("Installed: {place}", { place: where }) + (r.links?.length ? ` · ${t("linked for {n} other agents' folders", { n: r.links.length })}` : "") };
      delete agentPick[at];
    } catch (err) {
      skillMsg = { ok: false, text: err.message };
    }
    skillBusy = null;
    await refresh(true);
  };

  const answerHtml = (s) => {
    const choices = s.choicesList ?? [];
    return `<form class="answer" style="margin-top:12px"><p style="margin:0 0 8px;font-weight:600">${esc(s.ask)}</p>${choices.map((c, i) => `<label class="choice"><input type="radio" name="c" value="${esc(c)}"> <span class="mono dim">${i + 1}</span> <span>${esc(c)}</span></label>`).join("")}${choices.length ? `<div class="dim" style="font-size:12px;margin:6px 0 4px">${esc(t("Or write your own:"))}</div>` : ""}<textarea name="text" aria-label="${esc(t("Answer"))}"></textarea><div class="go"><button class="primary" type="submit">${esc(t("Send answer"))}</button><span class="msg dim" style="font-size:12px"></span></div></form>`;
  };
  const wireAnswer = (left, s, runName) => {
    const form = left.querySelector(".answer");
    form.addEventListener("change", (e) => {
      if (e.target.name === "c") form.elements.text.value = e.target.value;
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = form.elements.text.value.trim();
      if (!text) return form.elements.text.focus();
      const button = form.querySelector("button");
      const msg = form.querySelector(".msg");
      button.disabled = true;
      msg.textContent = t("Sending…");
      try {
        await api.answer(id, { step: s.id, text, run: runName });
        msg.textContent = t("Answered. The run goes on.");
      } catch (err) {
        button.disabled = false;
        msg.textContent = t("Could not answer: {detail}", { detail: err.message });
      }
    });
  };

  root.addEventListener("change", (e) => {
    const box = sel === SKILL && v.skill && e.target.closest(".install input[data-agent]");
    if (!box) return;
    const x = v.skill.places.find((p) => p.at === box.dataset.at);
    const chosen = new Set(picked(x));
    if (box.checked) chosen.add(box.dataset.agent);
    else chosen.delete(box.dataset.agent);
    // Installed there: the links change now. Not yet: what Install will do.
    if (x.mode) return void install(x.at, "agents", [...chosen]);
    agentPick[x.at] = [...chosen];
  });
  const select = (step) => {
    if (shell.on && step !== SKILL) steps.last = step;
    sel = step;
    if (EMBED) {
      // Embedded: the address keeps `embed=team`.
      const p = new URLSearchParams(location.search);
      if (sel === null) p.delete("step");
      else p.set("step", sel);
      history.replaceState(null, "", `?${p}`);
    } else history.replaceState(null, "", `?step=${encodeURIComponent(sel)}`);
    renderTop();
    renderLower(true);
  };
  root.addEventListener("click", (e) => {
    const pin = shell.on && e.target.closest(".pins [data-thread]");
    if (pin) return void showThread(pin.dataset.thread);
    const node = e.target.closest(".node");
    if (node && shell.on) {
      // Pointing at the next step keeps what was written about the one before.
      if (eb.step && eb.step !== node.dataset.step) keepDraft();
      cm.active = null;
    }
    if (node && EMBED) {
      // Embedded: a click on a step is a comment on it, no mode to switch on first.
      select(node.dataset.step);
      return void openBubble(node.dataset.step);
    }
    if (node) return void select(node.dataset.step);
    if (e.target.closest(".skill-chip")) {
      if (v.skill) return void select(SKILL);
      // Not a skill yet: ask the agent, in a comment on the whole pipeline, which the person can change before sending.
      cm.draft = null;
      if (!cm.texts.new) cm.texts.new = t("Make this pipeline a skill: write skill in pipeline.json (a name, and a description in the words people say), then install it for all my sessions.");
      page.classList.add("panel-open");
      renderPanel();
      return void panel.querySelector('.composer[data-key="new"] textarea')?.focus();
    }
    const modeButton = sel === SKILL && e.target.closest(".install .seg button");
    if (modeButton) {
      chosenMode = modeButton.dataset.mode;
      skillMsg = null;
      return void renderSkill(true);
    }
    const act = sel === SKILL && e.target.closest(".install button[data-act]");
    if (act) return void install(act.dataset.at, act.dataset.act);
    const r = e.target.closest(".runs button");
    if (r) {
      chosenRun = r.dataset.run === v.runs[0]?.run ? null : r.dataset.run;
      return void refresh(true);
    }
    if (e.target.closest(".toggle")) return void page.classList.toggle("panel-open");
    if (e.target.closest(".sendall")) return void sendAll();
    if (e.target.closest(".comment-here") && sel === SKILL) {
      cm.draft = null;
      page.classList.add("panel-open");
      renderPanel();
      return void panel.querySelector('.composer[data-key="new"] textarea')?.focus();
    }
    const s = e.target.closest(".comment-here") && v.steps.find((x) => x.id === sel);
    if (s && EMBED) return void openBubble(s.id);
    if (s) {
      cm.draft = { step: s.id, title: s.title, run: v.run?.run ?? null };
      page.classList.add("panel-open");
      renderPanel();
      panel.querySelector('.composer[data-key="new"] textarea')?.focus();
    }
  });

  // -- the comments --

  const aboutHtml = (a) => `<b>${esc(a.title)}</b>${a.run ? ` · <span class="dim">${esc(t("run {run}", { run: shortRun(a.run) }))}</span>` : ""}`;
  /** A box to write in; what was typed outlives the panel being drawn again. */
  const composer = (key, placeholder) => `
    <div class="composer" data-key="${esc(key)}">
      <textarea rows="3" placeholder="${esc(placeholder)}">${esc(cm.texts[key] ?? "")}</textarea>
      <div class="actions"><button class="pend">${esc(t("Add to pending"))} <kbd>${esc(KEY.pend)}</kbd></button><button class="primary submit">${esc(t("Send"))} <kbd>${esc(KEY.send)}</kbd></button></div>
    </div>`;

  /** One comment in the panel, as its state shows it. */
  function card(x) {
    const st = stateOf(x);
    const on = x.id === cm.active;
    const editing = st === "pending" && cm.editing === x.id;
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
      (x.anchor ? "" : `<span class="dim">${esc(t("Whole pipeline, not one step"))}</span>`) +
      (editing ? `<span class="dim">${esc(t("Editing"))}</span>` : "") +
      `<span class="right">${right}</span></div>` +
      (x.anchor ? `<div class="about">${aboutHtml(x.anchor)}</div>` : "") +
      messages.map((m) => `<div class="message ${esc(m.from)}"><i>${esc(m.from === "agent" ? t("Agent") : t("You"))}</i><div>${esc(m.text)}</div></div>`).join("") +
      (editing
        ? `<div class="composer" data-key="edit:${esc(x.id)}"><textarea rows="3">${esc(cm.texts["edit:" + x.id] ?? lastOf(x).text)}</textarea>` +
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
      `<div class="agent-line${cm.listening ? " on" : ""}"><span class="dot" aria-hidden="true"></span><span>${esc(cm.listening ? t("An agent is listening. What you send goes to it now.") : t("No agent is listening. What you send waits in line, and it takes them in order next time."))}</span></div>` +
      `<div class="new">` +
      (cm.draft
        ? `<div class="about">${aboutHtml(cm.draft)}<button class="drop" title="${esc(t("Drop this place"))}">×</button></div>` + composer("new", t("What about this step? Ask, or say what to change."))
        : composer("new", t("Ask about this pipeline, or say what to change."))) +
      `</div>` +
      (openThreads().length === 0 ? `<p class="dim empty">${esc(t("No comments yet. Select a step and press Comment."))}</p>` : "") +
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
    const text = (cm.texts[key] ?? "").trim();
    if (!text) return void (how === "all" && sendAll());
    cm.texts[key] = "";
    const send = how === "send";
    const draft = cm.draft;
    try {
      if (key === "new") {
        cm.draft = null;
        await act({ op: "new", anchor: draft ? { step: draft.step, run: draft.run } : null, text, send });
        // Embedded: a comment sent (not one kept pending) is what the host hears.
        if (EMBED && send) tellSent([sentItem(draft, text)]);
      } else {
        const onto = cm.threads.find((x) => x.id === key.slice("reply:".length));
        await act({ op: "say", id: key.slice("reply:".length), text, send });
        if (EMBED && send) tellSent([sentItem(onto?.anchor ?? null, text)]);
      }
      if (how === "all") await sendAll();
    } catch (e) {
      cm.texts[key] = text;
      if (key === "new") cm.draft = draft;
      console.error(e);
      renderPanel();
    }
  }

  async function sendAll() {
    if (!inState("pending").length) return;
    // Embedded: what goes, as the host shows it.
    const items = EMBED ? inState("pending").sort(byQueue).map((x) => sentItem(x.anchor, lastOf(x).text)) : null;
    await act({ op: "send-all" });
    if (items) tellSent(items);
  }

  /** One pending comment sent alone. */
  async function sendOne(threadId) {
    const x = cm.threads.find((y) => y.id === threadId);
    await act({ op: "send", id: threadId });
    if (EMBED && x) tellSent([sentItem(x.anchor, lastOf(x).text)]);
  }

  /** Saves a pending comment's new words. */
  async function saveEdit(threadId) {
    const key = "edit:" + threadId;
    const text = (cm.texts[key] ?? "").trim();
    try {
      if (text) await act({ op: "edit", id: threadId, text });
      delete cm.texts[key];
      cm.editing = null;
      renderPanel();
    } catch (e) {
      console.error(e);
    }
  }

  panel.addEventListener("input", (e) => {
    const k = e.target.closest(".composer")?.dataset.key;
    if (k) cm.texts[k] = e.target.value;
  });
  panel.addEventListener("keydown", (e) => {
    const key = e.target.closest(".composer")?.dataset.key;
    if (!key) return;
    if (key.startsWith("edit:")) {
      if (e.key === "Escape") {
        e.preventDefault();
        cm.editing = null;
        delete cm.texts[key];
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
      cm.draft = null;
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
      cm.editing = thread;
      cm.texts["edit:" + thread] = lastOf(cm.threads.find((x) => x.id === thread)).text;
      renderPanel();
      return void panel.querySelector(`.composer[data-key="edit:${CSS.escape(thread)}"] textarea`)?.focus();
    }
    if (e.target.closest(".cancel")) {
      cm.editing = null;
      delete cm.texts["edit:" + thread];
      return void renderPanel();
    }
    if (e.target.closest(".save")) return void saveEdit(thread);
    if (thread && thread !== cm.active) {
      cm.active = thread;
      const a = cm.threads.find((x) => x.id === thread)?.anchor;
      renderPanel();
      if (a && v.steps.some((x) => x.id === a.step)) select(a.step);
    }
  });
  // Send all, from anywhere on the page (not from the answer to a question: that box is the run's).
  document.addEventListener("keydown", (e) => {
    if (keyAction(e) !== "all" || e.target.closest?.(".composer, .answer")) return;
    e.preventDefault();
    // In a shell, what is written beside a step goes too.
    if (shell.on && eb.step) return void keepDraft().then(sendAll);
    sendAll();
  });

  async function loadComments(signal) {
    try {
      const r = await api.comments(id, signal);
      const sig = JSON.stringify(r);
      if (sig === cm.seen) return;
      cm.seen = sig;
      cm.threads = r.threads;
      cm.listening = r.listening;
      if (cm.active && !openThreads().some((x) => x.id === cm.active)) cm.active = null;
      if (cm.editing && !inState("pending").some((x) => x.id === cm.editing)) cm.editing = null;
      renderPanel();
      renderTop();
    } catch {
      // The server is away for a moment: what was last read stays.
    }
  }

  // -- in a shell: what it is told, and what it asks for (docs/EMBED.md, sections 10 and 11) --

  /** The steps as the person last saw them (what `changes` is told against), when each changed, the one to come back to from the skill, and what of a step is shown under the graph, by step. */
  const steps = { seen: v.steps, at: {}, last: null, shown: {} };
  const MARK = { running: "run", waiting: "wait", failed: "bad", interrupted: "bad", stopped: "bad", done: "ok", skipped: "ok" };
  /** The lines of a log the shell shows; the whole of a longer one is shown under the graph when asked for. */
  const LOG_LINES = 12;
  /** The whole log, chosen like a file. */
  const WHOLE_LOG = "@log";
  const markOf = (s) => MARK[v.run?.steps?.[s.id]?.state] ?? "idle";
  const stepName = (step) => v.steps.find((x) => x.id === step)?.title ?? step;
  const field = (label, value, mono = false) => ({ type: "field", label, value: String(value), mono });

  /** The step's definition in words: [label, value, mono]. */
  function factsOf(s) {
    const rows = [[t("Kind"), s.kind, true]];
    if (s.kind === "sh") rows.push([t("Script"), s.run ?? "", true]);
    if (s.kind === "agent") rows.push([t("Prompt"), s.prompt ?? "", true]);
    if (s.model) rows.push([t("Model"), s.model, true]);
    if (s.kind === "human") rows.push([t("Question"), s.ask]);
    rows.push([t("Makes"), s.out.join(" · ") || t("(none)"), s.out.length > 0]);
    if (s.retry) rows.push([t("Retries"), s.retry]);
    if (s.timeoutMs) rows.push([t("Time limit"), dur(s.timeoutMs)]);
    if (s.fresh) rows.push([t("Always runs"), t("yes (it reads the outside world)")]);
    if (s.outside) rows.push([t("Writes outside"), "↗ " + s.outside]);
    return rows;
  }

  /** What changed in the steps since the person last saw them. */
  function changedSteps() {
    const words = (s) => Object.fromEntries([[t("Title"), s.title], ...factsOf(s), [t("Needs"), s.needs.join(", ")], [t("Note"), s.note]].map(([k, x]) => [k, String(x ?? "")]));
    const before = new Map(steps.seen.map((s) => [s.id, s]));
    const out = [];
    for (const s of v.steps) {
      const old = before.get(s.id);
      before.delete(s.id);
      if (!old) {
        out.push({ id: s.id, title: s.title, where: t("New step") });
        continue;
      }
      const [a, b] = [words(old), words(s)];
      const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => (a[k] ?? "") !== (b[k] ?? ""));
      const line = (x) => keys.filter((k) => x[k]).map((k) => `${k}: ${x[k]}`).join("\n");
      const rewritten = old.source !== s.source;
      if (keys.length || rewritten) out.push({ id: s.id, title: s.title, where: rewritten ? `${s.prompt ?? s.run ?? s.id} · ${t("Its script or prompt was rewritten.")}` : s.id, ...(keys.length ? { before: line(a), after: line(b) } : {}) });
    }
    for (const s of before.values()) out.push({ id: s.id, title: s.title, where: t("Taken out"), gone: true });
    const known = steps.at;
    steps.at = Object.fromEntries(out.map((c) => {
      const what = JSON.stringify([c, v.steps.find((s) => s.id === c.id)?.source]);
      return [c.id, known[c.id]?.what === what ? known[c.id] : { what, at: new Date().toISOString() }];
    }));
    return out
      .map(({ gone: taken, ...c }) => ({ ...c, at: steps.at[c.id].at, ...(taken ? {} : { actions: [{ type: "button", id: `see:${c.id}`, label: t("Look at it"), look: true }] }) }))
      .sort((a, b) => cmp(b.at, a.at));
  }

  /** The files the shown step made (`_prompt.md`: what an agent step was asked). */
  const stepFiles = (s) => {
    // Those its definition names first, in its order.
    const rank = (f) => (s.out.indexOf(f.file) + 1 || Infinity);
    return [...(stepData?.files ?? []).filter((f) => !f.file.startsWith("_")).sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b))), ...(stepData?.prompt ? [{ file: "_prompt.md", size: 0 }] : [])];
  };
  const logLines = () => (stepData?.log?.text ?? "").trim().split("\n").filter((l, i) => l || i);
  /** What of the step is under the graph: the file or the log chosen, else its first file, else the log of one that failed. */
  function shownOf(s) {
    const files = stepFiles(s);
    const long = logLines().length > LOG_LINES || stepData?.log?.cut;
    const chosen = steps.shown[s.id];
    if (chosen === WHOLE_LOG ? stepData?.log?.text : files.some((f) => f.file === chosen)) return chosen;
    if (files.length && !files[0].file.startsWith("_")) return files[0].file;
    return long && ["failed", "interrupted"].includes(v.run?.steps?.[s.id]?.state) ? WHOLE_LOG : null;
  }

  /** Under the graph: the question that waits for the person, and the file or the log being looked at. What else is known of the step is the shell's. */
  async function renderWork() {
    const left = $(".left");
    const right = $(".right");
    const s = v.steps.find((x) => x.id === sel);
    const runName = v.run?.run ?? null;
    const st = s ? v.run?.steps?.[s.id] : null;
    const got = s && runName && st && st.state !== "off" ? await api.step(id, runName, s.id).catch(() => null) : null;
    // Another step was chosen meanwhile: that one's turn.
    if ((s?.id ?? null) !== sel || (v.run?.run ?? null) !== runName) return;
    stepData = got;
    lowerKey = "";
    const put = (box, key, html) => {
      if (box.dataset.shows === key) return false;
      box.dataset.shows = key;
      box.innerHTML = html;
      return true;
    };
    // What is typed in an answer stays while the question is the same.
    if (s?.kind === "human" && st?.state === "waiting") {
      if (put(left, JSON.stringify(["ask", s.id, runName, s.ask, s.choicesList]), answerHtml(s))) wireAnswer(left, s, runName);
    } else put(left, "", "");
    const what = s ? shownOf(s) : null;
    if (what === null) put(right, "", "");
    else if (what === WHOLE_LOG) {
      const { text, cut: some, size: bytes } = stepData.log;
      const at = right.querySelector("pre.log");
      const end = !at || at.scrollTop + at.clientHeight >= at.scrollHeight - 8;
      if (put(right, JSON.stringify(["log", s.id, runName, bytes]), `<div class="work-head"><b>${esc(t("Log"))}</b><span class="dim">${esc(size(bytes))}${some ? ` · ${esc(t("beginning cut"))}` : ""}</span></div><pre class="log">${esc(text)}</pre>`) && end) right.querySelector("pre.log").scrollTop = 1e9;
    } else {
      const f = stepFiles(s).find((x) => x.file === what);
      const url = fileUrl(id, runName, s.id, f.file);
      if (put(right, JSON.stringify(["file", s.id, runName, f, st.endedAt ?? null]), `<div class="work-head"><b class="mono">${esc(f.file)}</b>${f.size ? `<span class="dim">${esc(size(f.size))}</span>` : ""}<span class="grow"></span><a href="${esc(url)}" target="_blank" rel="noopener">${esc(t("Open"))}</a><a href="${esc(fileUrl(id, runName, s.id, f.file, { download: 1 }))}">${esc(t("Download"))}</a></div><div class="preview"></div>`)) previewInto(right.querySelector(".preview"), url, f.file, f.size);
    }
    placeBubble();
    tellShell();
  }

  /** The comments' marks on the steps: one look for each state, as in the shell's list. */
  function shellPins() {
    const look = { pending: " pending", working: " working", taken: " taken", answered: " replied" };
    const out = {};
    for (const x of shellThreads().items) {
      const step = cm.threads.find((y) => y.id === x.id)?.anchor?.step;
      if (step) out[step] = (out[step] ?? "") + `<button class="pin${look[x.state] ?? ""}${x.id === cm.active ? " on" : ""}" data-thread="${esc(x.id)}" aria-label="${esc(t("Comment"))} ${x.n}">${x.n}</button>`;
    }
    return out;
  }
  const shellThreads = () => shell.threads(cm.threads, { active: cm.active, listening: cm.listening, nameOf: (a) => (a ? { board: a.title ?? a.step, where: a.run ? t("run {run}", { run: shortRun(a.run) }) : "" } : { board: "", where: "" }) });

  /** What `selected` says: the step chosen (or the skill, or the whole pipeline), and always the run looked at and the others. */
  function shellSelected() {
    const s = v.steps.find((x) => x.id === sel);
    const sections = [];
    const listOf = (list) => ({ type: "list", id: "step", items: list.map((x) => ({ id: x.id, label: x.title, note: stepLine(v, x).text, mark: markOf(x), now: x.id === sel })) });
    if (sel === SKILL && v.skill) {
      const sk = v.skill;
      const param = (x) => `${x.name} (${x.default === null ? t("must be given") : x.default === "{today}" ? t("default: the day it runs") : `${t("default")}: ${x.default || t("(empty)")}`})`;
      const outside = v.steps.filter((x) => x.outside);
      sections.push({
        title: `/${sk.name}`,
        note: sk.state === "ok" ? t("{n} places", { n: sk.count }) : sk.state === "stale" ? t("To be updated") : t("Not installed"),
        items: [
          { type: "text", text: sk.description },
          field(t("Params"), v.params.map(param).join(" · ") || t("(none)")),
          field(t("Writes outside"), outside.map((x) => x.title).join(" · ") || t("(none)")),
          field(t("Reports when done"), sk.results.join(" · ") || t("(none)"), sk.results.length > 0),
        ],
      });
      return { name: "", sections };
    }
    if (s) {
      const st = v.run?.steps?.[s.id] ?? null;
      const line = stepLine(v, s);
      const text = (words, tone) => ({ type: "text", text: words, ...(tone ? { tone } : {}) });
      const hint = !s.implemented
        ? [text(t("Not written yet: {file}", { file: s.kind === "sh" ? (s.run ?? "").split(/\s/)[0] : s.prompt }), "dim")]
        : ["failed", "interrupted"].includes(st?.state)
          ? [...(st.error ? [text(st.error, "bad")] : []), text(t("After fixing it, carry the run on:"), "dim"), { type: "code", text: `pipeline.mjs resume "${v.root}"` }]
          : st?.state === "skipped"
            ? [text(t("Taken from run {run}: its inputs did not change.", { run: shortRun(st.from) }), "dim")]
            : [];
      sections.push({ title: s.title, note: line.cls === "done" ? `${t("done")}${st.ms !== undefined ? ` · ${line.text}` : ""}` : line.cls === "failed" ? t("failed") : line.text, items: [...(s.note ? [text(s.note)] : []), ...hint, ...factsOf(s).map((x) => field(...x))] });
      if (s.needs.length) sections.push({ title: t("Needs"), items: [listOf(v.steps.filter((x) => s.needs.includes(x.id)))] });
      const files = stepFiles(s);
      const shown = stepData ? shownOf(s) : null;
      if (files.length) sections.push({ title: t("Files"), note: String(files.length), items: [{ type: "list", id: "file", items: files.map((f) => ({ id: f.file, label: f.file, note: f.size ? size(f.size) : t("Prompt"), now: f.file === shown })) }] });
      const log = logLines();
      if (log.length) sections.push({ title: t("Log"), note: stepData.log.cut ? size(stepData.log.size) : t("{n} lines", { n: log.length }), items: [{ type: "code", text: log.slice(-LOG_LINES).join("\n").slice(-3900) }, ...(log.length > LOG_LINES ? [{ type: "button", id: "log", label: t("Whole log"), disabled: shown === WHOLE_LOG }] : [])] });
    } else {
      if (v.problems.length) sections.push({ title: t("{n} problems in pipeline.json", { n: v.problems.length }), items: v.problems.slice(0, 8).map((x) => ({ type: "text", text: x, tone: "bad" })) });
      const about = [];
      if (v.skill?.state === "stale") about.push({ type: "text", text: t("The skill is to be updated."), tone: "wait" });
      if (!v.skill && !v.problems.length && v.steps.length) about.push({ type: "button", id: "make-skill", label: t("Make it a skill…"), title: t("Ask the agent to make this pipeline a skill") });
      if (v.steps.length) sections.push({ title: t("Steps"), note: String(v.steps.length), items: [listOf(v.steps)] });
      if (about.length) sections.push({ title: "", items: about });
    }
    if (v.run) {
      const on = Object.values(v.run.steps ?? {}).filter((x) => x.state !== "off");
      const value = (n, x) => `${x === "" ? t("(empty)") : x} (${Object.hasOwn(v.run.was ?? {}, n) ? t("was {v}", { v: v.run.was[n] === "" ? t("(empty)") : v.run.was[n] }) : (v.run.set ?? []).includes(n) ? "--set" : t("default")})`;
      sections.push({
        title: t("This run"),
        note: t(v.run.state),
        items: [
          ...(v.busy ? [{ type: "text", text: t("Running now (pid {pid})", { pid: v.busy.pid }), tone: "dim" }] : []),
          ...(v.run.startedAt ? [field(t("Started"), new Date(v.run.startedAt).toLocaleString([], { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }))] : []),
          field(t("Done"), `${on.filter((x) => ["done", "skipped"].includes(x.state)).length} / ${on.length}`),
          ...Object.entries(v.run.params ?? {}).map(([n, x]) => field(n, value(n, x), true)),
        ],
      });
    }
    if (v.runs.length > 1) sections.push({ title: t("Runs"), note: String(v.runs.length), items: [{ type: "list", id: "run", items: v.runs.map((r) => ({ id: r.run, label: shortRun(r.run), note: r.state ? t(r.state) : "", mark: MARK[r.state] ?? "idle", now: r.run === v.run?.run })) }] });
    return { name: s ? s.title : "", sections };
  }

  let shellDue = 0;
  function tellShell() {
    if (!shell.on || shellDue) return;
    shellDue = setTimeout(() => {
      shellDue = 0;
      shell.tell("work", { kind: "pipeline", title: v.title, path: v.root, problems: v.problems.length });
      if (v.skill || steps.views) {
        steps.views = true;
        shell.tell("views", { items: v.skill ? [{ id: "steps", label: t("Steps") }, { id: "skill", label: t("Skill") }] : [], now: sel === SKILL && v.skill ? "skill" : "steps" });
      }
      shell.tell("selected", shellSelected());
      shell.tell("threads", shellThreads());
      shell.tell("changes", { items: changedSteps(), clear: { type: "button", id: "seen", label: t("Mark all as seen") } });
    }, 30);
  }

  /** A step, with the graph brought to it. */
  function goStep(step) {
    if (!v.steps.some((x) => x.id === step)) return;
    if (eb.step && eb.step !== step) keepDraft();
    select(step);
    nodeOf(step)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  /** A comment opened from its mark or from the shell's list: its step is chosen too. */
  function showThread(threadId) {
    if (eb.step) keepDraft();
    cm.active = threadId;
    const step = cm.threads.find((x) => x.id === threadId)?.anchor?.step;
    if (v.steps.some((x) => x.id === step)) goStep(step);
    else renderTop();
  }

  const shellAsks = {
    setView: (view) => {
      if (eb.step) keepDraft();
      if (view === "skill" && v.skill) select(SKILL);
      else if (view === "steps" && sel === SKILL) select(steps.last);
    },
    act: async (name, value) => {
      if (name === "step") goStep(value);
      else if (String(name).startsWith("see:")) goStep(name.slice("see:".length));
      else if (name === "file" || name === "log") {
        steps.shown[sel] = name === "log" ? WHOLE_LOG : value;
        await renderWork();
      } else if (name === "run") {
        chosenRun = value === v.runs[0]?.run ? null : value;
        await refresh(true);
      } else if (name === "seen") {
        steps.seen = v.steps;
        tellShell();
      } else if (name === "make-skill") {
        // Kept, not sent: the person reads it, changes it, and sends it from the list.
        const text = t("Make this pipeline a skill: write skill in pipeline.json (a name, and a description in the words people say), then install it for all my sessions.");
        const asked = () => openThreads().find((x) => !x.anchor && x.messages[0].text === text);
        if (!asked()) await act({ op: "new", anchor: null, text, send: false }).catch((e) => console.error(e));
        cm.active = asked()?.id ?? null;
        renderTop();
      }
    },
    say: async (text, { send = true } = {}) => {
      const s = v.steps.find((x) => x.id === sel);
      const anchor = s ? { step: s.id, title: s.title, run: v.run?.run ?? null } : null;
      try {
        await act({ op: "new", anchor: anchor && { step: anchor.step, run: anchor.run }, text, send });
      } catch (e) {
        console.error(e);
        return false;
      }
      if (send) tellSent([sentItem(anchor, text)]);
      // The box beside the step is done with, unless it holds words of its own.
      if (eb.step && !(cm.texts["step:" + eb.step] ?? "").trim()) closeBubble();
      return true;
    },
    thread: async (threadId, op, text) => {
      if (op === "show") return void showThread(threadId);
      if (!["reply", "edit", "resolve", "send", "unsend", "drop"].includes(op)) return false;
      const x = cm.threads.find((y) => y.id === threadId);
      try {
        await act(op === "reply" ? { op: "say", id: threadId, text, send: true } : op === "edit" ? { op, id: threadId, text } : { op, id: threadId });
        if (x && (op === "reply" || op === "send")) tellSent([sentItem(x.anchor, op === "reply" ? text : lastOf(x).text)]);
        return true;
      } catch (e) {
        console.error(e);
        return false;
      }
    },
    unpoint: () => {
      keepDraft();
      cm.active = null;
      select(null);
    },
  };

  let lastRev = "";
  const refresh = async (force, signal) => {
    try {
      v = await api.pipeline(id, chosenRun, signal);
    } catch (e) {
      if (e.code === "NotFound") return gone(t("This pipeline was removed."));
      return;
    }
    const running = v.run?.state === "running";
    if (v.rev !== lastRev || force || running) {
      lastRev = v.rev;
      renderTop();
      await renderLower(force);
    } else tellShell();
  };
  // In a shell nothing is pointed at until the person points, but for the step that needs a look.
  if (!sel && shell.on) sel = v.steps.find((s) => ["failed", "waiting", "running", "interrupted"].includes(v.run?.steps?.[s.id]?.state))?.id ?? null;
  else if (!sel) sel = v.steps.find((s) => ["failed", "waiting", "running", "interrupted"].includes(v.run?.steps?.[s.id]?.state))?.id ?? v.steps[0]?.id ?? null;
  if (innerWidth >= 1500 && !EMBED) page.classList.add("panel-open");
  renderPanel();
  await Promise.all([refresh(true), loadComments()]);
  if (shell.on) {
    // The step chosen stays in sight, also when the shell's right column comes and goes.
    const inSight = () => void (sel && nodeOf(sel)?.scrollIntoView({ block: "nearest", inline: "nearest" }));
    inSight();
    addEventListener("resize", inSight);
  }
  if (EMBED) {
    window.tomeEmbed = {
      setTheme: (theme) => void applyTheme(theme),
      closeBubble: () => void (shell.on ? keepDraft() : closeBubble()),
      sendAll: () => void sendAll().catch((e) => console.error(e)),
      showPanel: (on) => void page.classList.toggle("panel-open", on ?? !page.classList.contains("panel-open")),
      focusBoard: (step) => {
        if (!v.steps.some((x) => x.id === step)) return;
        select(step);
        nodeOf(step)?.scrollIntoView({ block: "nearest", inline: "nearest" });
      },
      ...(shell.on ? shellAsks : {}),
    };
    maybeReady({ boards: v.steps.length, hint: t("Click a step to see its log and files, and to comment on it.") });
  }

  // Embedded and out of sight (the host shows something else): no request stays open, none starts; shown, read again.
  let polling = null;
  if (EMBED) {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) polling?.abort();
      else {
        refresh(false);
        loadComments();
      }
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
  for (;;) {
    await sleep(document.hidden ? 4000 : 1500);
    if (EMBED && document.hidden) await shown();
    polling = EMBED ? new AbortController() : null;
    await refresh(false, polling?.signal);
    await loadComments(polling?.signal);
  }
}

const m = location.pathname.match(/^\/p\/([0-9a-f]{16})\/?$/);
if (m) showPipeline(m[1]);
else showList();
