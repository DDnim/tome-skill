// One board of a game, inside the page (an iframe of another port: a game's code runs here
// and can reach neither the page nor its calls). It reads the game's files, shows them as
// its kind does (a scene that runs, a level, a sheet of art, the numbers, a table, a note),
// and talks to the page by messages only: what the person pointed at, a slider moved, a
// pin clicked; the page tells it the comments to mark and when it is taking one.
import { loadGame, normalizeGame } from "/lib/run.mjs";

const P = new URLSearchParams(location.search);
export const ID = P.get("id") ?? "";
export const BOARD = P.get("board") ?? "";
export const MODE = P.get("mode") === "focus" ? "focus" : "canvas";
/** A kept result that was counted before the game's last change. */
export const STALE = P.get("stale") === "1";
const FROM = P.get("from");
/**
 * The page is embedded in an app (`?embed=team`): it always takes a comment, so a board
 * where the person works with the pointer (a scene being played, a sheet being painted)
 * holds the comments off while that goes on (`host.hold`), and a control (a slider, a
 * button) stays a control.
 */
export const EMBED = P.get("embed") === "1";
/** The app around the page has the numbers, what they mean and the keys (docs/EMBED.md, section 12): a board tells them (`numbers`) and does not show them. */
export const SHELL = P.get("shell") === "1";
/** How a place on a scene's picture is marked: the app's colours in a shell. */
export const MARK = { line: "#e0892b", wash: "rgba(224,137,43,0.18)" };

// ---- words ----

const zh = {
  "Play": "播放", "Pause": "暂停", "Again": "重来", "Back a tick": "退一帧", "On a tick": "进一帧", "Trail": "轨迹", "Boxes": "碰撞框",
  "Tuning": "数值", "What the numbers mean": "换算", "Keys": "按键", "live": "实时", "paused": "暂停", "replaying · a key takes over": "回放中 · 按键接管",
  "tick": "帧", "Reset": "还原", "Grid": "网格", "Letters": "字符", "Legend": "图例", "Frames": "帧", "Animations": "动画",
  "Colours": "换色", "Double-click to play": "双击来玩", "This board could not be shown.": "这块板显示不出来。", "nothing here": "这里没有东西",
  "Speed": "速度", "row": "行", "column": "列", "frame": "帧", "Click the picture, then play with the keys.": "点一下画面，再用键盘玩。",
  "Play with the keys or ▶. Stopped, click the picture to comment.": "用键盘或 ▶ 来玩。暂停时点画面里的东西写修改意见。", "Comment": "批注",
  "Palette": "调色板", "No tweaks: the rules export none.": "没有可调的数值：规则里没有声明。",
  "Back to before the last thing you did": "回到上一步操作之前", "On past the next thing you did": "前进到下一步操作之后",
  "No result here.": "这里没有结果。", "counted": "统计于", "Counted before the game's last change: count it again.": "这是游戏上一次改动之前统计的：请重新统计。", "too few runs to tell": "局数太少，看不出来", "Targets": "目标", "target": "目标", "what is measured": "量的是什么", "wanted": "想要", "now": "现在", "was": "之前", "runs": "局", "of the runs were won": "的局赢了", "Stage by stage": "一关一关看", "got there": "走到这里", "passed it": "通过", "ended here": "在这里结束", "after": "过关后", "How the runs ended": "这些局是怎么结束的", "What the runs had, and what it did to winning": "这些局带着什么，对胜率有什么影响", "runs with it": "带着它的局", "won with": "带着时胜率", "won without": "不带时胜率", "difference": "相差", "is quiet": "以内算正常", "Numbers of a run": "一局的数字", "middle": "中位", "middle half": "中间一半", "least to most": "最小到最大", "seconds": "秒数",
  "Points of win rate: the runs that had it, less the runs that did not": "胜率差（百分点）：带着它的那些局，减去没带的那些局",
  "The median of the runs": "这些局的中位数",
  "Under a picture: what the kept runs counted for it.": "图下面：留下来的统计里它自己的数字。",
  "Under a picture: points of win rate with it less without, who played, and the share of runs that had it.": "图下面：带它与不带它的胜率差（百分点）、谁玩的、多少局带了它。",
  "Pencil": "铅笔", "Eraser": "橡皮", "Fill": "填充", "Take a colour": "取色", "Undo": "撤销", "Redo": "重做", "Not written into the file": "没写进文件",
  "This sheet's file has problems. Mend them in the file, then paint.": "这张图的文件有问题。先在文件里改好，再来画。",
  "Click a frame below to paint it. Right-click a pixel to take its colour. What you paint is written into the sheet's file.": "点下面的一帧来画它。右键点一个像素取它的颜色。画的内容会写进这张图的文件。",
};
const ja = {
  "Play": "再生", "Pause": "一時停止", "Again": "やり直す", "Back a tick": "1 フレーム戻る", "On a tick": "1 フレーム進む", "Trail": "軌跡", "Boxes": "当たり判定",
  "Tuning": "数値", "What the numbers mean": "換算", "Keys": "キー", "live": "ライブ", "paused": "一時停止", "replaying · a key takes over": "リプレイ中 · キーで引き継ぐ",
  "tick": "フレーム", "Reset": "戻す", "Grid": "グリッド", "Letters": "文字", "Legend": "凡例", "Frames": "フレーム", "Animations": "アニメーション",
  "Colours": "色替え", "Double-click to play": "ダブルクリックで遊ぶ", "This board could not be shown.": "このボードを表示できません。", "nothing here": "ここには何もありません",
  "Speed": "速度", "row": "行", "column": "列", "frame": "フレーム", "Click the picture, then play with the keys.": "画面をクリックしてからキーで遊ぶ。",
  "Play with the keys or ▶. Stopped, click the picture to comment.": "キーか ▶ で遊ぶ。止めているときは画面の物をクリックしてコメント。", "Comment": "コメント",
  "Palette": "パレット", "No tweaks: the rules export none.": "調整できる数値はありません（ルールが宣言していません）。",
  "Back to before the last thing you did": "直前の操作の前へ戻る", "On past the next thing you did": "次の操作の後へ進む",
  "No result here.": "ここに結果はありません。", "counted": "集計", "Counted before the game's last change: count it again.": "ゲームの最後の変更より前の集計です。もう一度集計してください。", "too few runs to tell": "回数が少なくて分かりません", "Targets": "目標", "target": "目標", "what is measured": "測るもの", "wanted": "ねらい", "now": "今", "was": "前回", "runs": "回", "of the runs were won": "のプレイで勝ち", "Stage by stage": "ステージごと", "got there": "到達", "passed it": "通過", "ended here": "ここで終了", "after": "通過後", "How the runs ended": "プレイの終わり方", "What the runs had, and what it did to winning": "プレイが持っていたものと、勝率への影響", "runs with it": "持っていたプレイ", "won with": "ありの勝率", "won without": "なしの勝率", "difference": "差", "is quiet": "以内は平常", "Numbers of a run": "1 プレイの数字", "middle": "中央値", "middle half": "中央の半分", "least to most": "最小〜最大", "seconds": "秒数",
  "Points of win rate: the runs that had it, less the runs that did not": "勝率の差（ポイント）：それを持っていた回から、持っていなかった回を引いたもの",
  "The median of the runs": "これらの回の中央値",
  "Under a picture: what the kept runs counted for it.": "絵の下：残した集計がそれについて数えた数字。",
  "Under a picture: points of win rate with it less without, who played, and the share of runs that had it.": "絵の下：それがある時とない時の勝率の差（ポイント）、誰が遊んだか、それを持っていた回の割合。",
  "Pencil": "鉛筆", "Eraser": "消しゴム", "Fill": "塗りつぶし", "Take a colour": "色を取る", "Undo": "元に戻す", "Redo": "やり直す", "Not written into the file": "ファイルに書けませんでした",
  "This sheet's file has problems. Mend them in the file, then paint.": "このシートのファイルに問題があります。ファイルを直してから描いてください。",
  "Click a frame below to paint it. Right-click a pixel to take its colour. What you paint is written into the sheet's file.": "下のフレームをクリックすると、そのフレームを描けます。ピクセルを右クリックするとその色を取ります。描いた内容はこのシートのファイルに書き込まれます。",
};
export const tables = { zh, ja };
const language = P.get("lang") || navigator.language || "en";
const lang = language.startsWith("zh") ? "zh" : language.startsWith("ja") ? "ja" : "en";
export const t = (s) => tables[lang]?.[s] ?? s;

// ---- small things ----

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const el = (html) => {
  const d = document.createElement("template");
  d.innerHTML = html.trim();
  return d.content.firstElementChild;
};
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const round = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
export const fileUrl = (rel) => `/f/${ID}/${rel.split("/").map(encodeURIComponent).join("/")}`;
export async function readText(rel) {
  const res = await fetch(fileUrl(rel));
  if (!res.ok) throw new Error(`${rel}: ${res.status === 404 ? "no such file" : `HTTP ${res.status}`}`);
  return res.text();
}

// ---- the page ----

const handlers = {};
/** Where the pointer last went down or up on this board, in its own px: a pick or a pin's click carries it, so the page puts its bubble there. */
let pointer = null;
for (const type of ["pointerdown", "pointerup"]) addEventListener(type, (e) => (pointer = [Math.round(e.clientX), Math.round(e.clientY)]), true);
/** What the page last said: the comments of this board, the one shown, whether a comment is being taken. */
let asked = false;
let held = false;
export const host = {
  threads: [],
  active: null,
  /** A comment is taken here now: the page takes them, and the board does not hold them off. */
  picking: false,
  /** Embedded: the board holds comments off (`on`) while the person plays or paints, and takes them again after. */
  hold(on) {
    held = Boolean(on);
    const now = asked && !held;
    if (now === host.picking) return;
    host.picking = now;
    for (const fn of handlers.pick ?? []) fn({ type: "pick", on: now });
  },
  send(msg) {
    const at = (msg.type === "pick" || msg.type === "pin") && pointer && !msg.at ? { at: pointer } : {};
    if (window.parent !== window && FROM) window.parent.postMessage({ tome: 1, board: BOARD, ...msg, ...at }, FROM);
  },
  on(type, fn) {
    (handlers[type] ??= []).push(fn);
  },
};
addEventListener("message", (e) => {
  if (e.source !== window.parent || e.origin !== FROM || !e.data || e.data.tome !== 1) return;
  const m = e.data;
  if (m.type === "hello" || m.type === "threads") {
    host.threads = Array.isArray(m.threads) ? m.threads : host.threads;
    host.active = m.active ?? null;
  }
  if (m.type === "hello" || m.type === "pick") {
    asked = Boolean(m.picking ?? m.on);
    host.picking = asked && !held;
  }
  for (const fn of handlers[m.type] ?? []) fn(m);
  if (m.type === "hello") for (const type of ["threads", "pick"]) for (const fn of handlers[type] ?? []) fn(m);
  // The page opened a comment of this board: where its pin is now, for the page's bubble.
  if ((m.type === "hello" || m.type === "threads") && m.place && host.active) {
    requestAnimationFrame(() => {
      const pin = document.querySelector(`.pin[data-thread="${CSS.escape(host.active)}"]`);
      const r = pin?.getBoundingClientRect();
      if (r && r.width) host.send({ type: "place", id: host.active, at: [Math.round(r.right), Math.round(r.top)] });
    });
  }
});

// The page's keys work while a board has the focus (a running board keeps its own).
export const forwardKeys = (own = () => false) =>
  addEventListener("keydown", (e) => {
    if (e.target.closest?.("input, textarea, select") && e.key !== "Escape") return;
    if (e.metaKey || e.ctrlKey || e.altKey || own(e)) return;
    if (["Escape", "c", "C", "f", "F", "0"].includes(e.key)) {
      if (e.key === "Escape" || host.picking) e.preventDefault();
      host.send({ type: "key", key: e.key });
    }
  });

/** A pin of a thread: the numbered mark the page's comments have. */
export function pinEl(thread) {
  // An agent at work on it: the pin pulses, with what the agent does now beside it.
  const look = thread.working ? " working" : ({ pending: " pending", answered: " replied", ...(SHELL ? { taken: " taken" } : {}) }[thread.state] ?? "");
  const step = thread.working && thread.step ? `<span class="pin-step">${esc(String(thread.step))}</span>` : "";
  const b = el(`<button class="pin${look}${thread.id === host.active ? " on" : ""}" data-thread="${esc(String(thread.id))}">${Number(thread.n)}${step}</button>`);
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    host.send({ type: "pin", id: thread.id });
  });
  return b;
}

/**
 * Parts of a board made of elements that can be pointed at: `mark(element, anchor)` says what
 * an element is; while the page takes a comment, the one under the pointer is outlined and
 * a click sends its anchor. `pins()` puts each thread's pin on the element with its key;
 * a thread whose element is gone goes to the top, when `loose(thread)` says it is this part's.
 */
export function pickables(root, base, { loose = () => true } = {}) {
  const anchors = new Map();
  let hot = null;
  const find = (target) => {
    for (let n = target; n && n !== root.parentElement; n = n.parentElement) if (anchors.has(n)) return n;
    return null;
  };
  root.addEventListener("pointermove", (e) => {
    if (!host.picking) return;
    const n = find(e.target);
    if (n === hot) return;
    hot?.classList.remove("hot");
    hot = n;
    hot?.classList.add("hot");
  });
  root.addEventListener(
    "click",
    (e) => {
      if (!host.picking) return;
      // Embedded, comments are always taken: a slider, a button or a pin still does what it does.
      if (EMBED && e.target.closest?.("input, select, textarea, button, a")) return;
      e.preventDefault();
      e.stopPropagation();
      const n = find(e.target);
      if (!n) return;
      n.classList.remove("hot");
      host.send({ type: "pick", anchor: { ...base, ...anchors.get(n) } });
    },
    true,
  );
  const api = {
    mark(node, anchor) {
      anchors.set(node, anchor);
      node.classList.add("pickable");
      return node;
    },
    clear() {
      anchors.clear();
    },
    pins() {
      for (const p of root.querySelectorAll(".pin.placed")) p.remove();
      for (const n of root.querySelectorAll(".working-place")) n.classList.remove("working-place");
      let free = 0;
      for (const th of host.threads) {
        const node = [...anchors.entries()].find(([, a]) => a.key && a.key === th.anchor?.key)?.[0];
        if (!node && !loose(th)) continue;
        if (node && th.working) node.classList.add("working-place");
        const pin = pinEl(th);
        pin.classList.add("placed");
        if (node) {
          node.style.position ||= "relative";
          node.append(pin);
        } else {
          pin.style.cssText = `position:absolute;left:${8 + free++ * 26}px;top:8px`;
          root.append(pin);
        }
      }
    },
  };
  host.on("threads", () => api.pins());
  host.on("pick", () => {
    root.classList.toggle("picking", host.picking);
    if (!host.picking) hot?.classList.remove("hot");
  });
  return api;
}

// ---- start ----

const root = document.getElementById("root");
document.body.classList.add(MODE);
if (SHELL) {
  document.documentElement.classList.add("shelled");
  host.on("theme", (m) => {
    for (const [k, v] of Object.entries(m.vars ?? {})) if (/^--[a-z-]+$/.test(k)) document.documentElement.style.setProperty(k, String(v));
    Object.assign(MARK, { line: m.vars?.["--pin"] ?? MARK.line, wash: m.vars?.["--pin-wash"] ?? MARK.wash });
  });
}
// Embedded, a board on the canvas opens alone on a double-click, as its name above it does.
if (EMBED && MODE === "canvas") addEventListener("dblclick", () => host.send({ type: "open" }));

async function start() {
  const raw = JSON.parse(await readText("game.json"));
  const { game } = normalizeGame(raw);
  const env = { read: readText, load: (p) => import(fileUrl(p)) };
  const at = BOARD.indexOf(":");
  const kind = at === -1 ? BOARD : BOARD.slice(0, at);
  const arg = at === -1 ? "" : BOARD.slice(at + 1);
  const ctx = { root, game, env, arg, kind, load: () => loadGame(game, env) };
  if (kind === "play") return (await import("/b/play.mjs")).play(ctx);
  if (kind === "level") return (await import("/b/level.mjs")).level(ctx);
  if (kind === "art" || kind === "palette") return (await import("/b/art.mjs")).art(ctx);
  if (kind === "tuning") return (await import("/b/play.mjs")).tuningBoard(ctx);
  if (kind === "table" || kind === "doc") return (await import("/b/table.mjs")).table(ctx);
  if (kind === "sim") return (await import("/b/sim.mjs")).sim(ctx);
  throw new Error(`no board ${BOARD}`);
}

start()
  .then(() => host.send({ type: "ready" }))
  .catch((e) => {
    console.error(e);
    root.innerHTML = `<div class="failed"><b>${esc(t("This board could not be shown."))}</b><pre>${esc(e?.message ?? e)}</pre></div>`;
    host.send({ type: "ready", failed: String(e?.message ?? e).slice(0, 300) });
  });
