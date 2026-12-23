// tome-video page: the opened projects (/), and one project (/v/<id>?s=<segment>):
// its segments on the left, the chosen segment's still (drag its elements, or
// comment on a place), voice and line in the middle, the comments on the right.

// ---- embedded in an app ----
// `?embed=team`, or a host object an app put in before the page's scripts
// (`window.tomeHost`: `{embed, lang, theme, post(message)}`). Then the page is
// the segments and the picture only: no bar, no comments panel unless the host
// asks, a click or a drag on the picture always starts a comment, the host's
// colours and language; it tells the host what happens (`post`) and the host
// drives it (`window.tomeEmbed`). Without either, nothing below changes the page.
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
/** In a shell on a phone: one box, the shell's; the segments in a strip over the picture. */
const phone = matchMedia("(max-width: 699px)");
const LANG = (EMBED && host?.lang) || navigator.language || "en";
const ZH = /^zh/i.test(LANG);
const T = ZH
  ? {
      projects: "视频工程", none: "还没有打开的工程。让 Agent 运行 video.mjs open <工程目录>。", back: "工程列表",
      working: "Agent 在改", add: "补充", addHint: "补一句：Agent 下一步就会看到。", close: "关闭", newOne: "新的", nextHint: "接着点下一处：这一条会先攒着。",
      comment: "交互", rendering: "渲染中…", old: "画面已过期（代码或位置改了）", noStill: "还没有静帧", rerender: "重画这一帧",
      rerenderAll: "重画全部", frame: "帧", play: "听这句", inVideo: "在成片里看", line: "台词", lineChanged: "台词改了，还没发给 Agent",
      sendLine: "发给 Agent：改台词、重新生成语音", lineNote: "补充说明（可不填）", revert: "还原",
      element: "元素", reset: "复位", shared: (n) => `这个元素在 ${n} 段里出现，会一起动`, drag: "拖框移动元素；Alt + 滚轮缩放；方向键微调（Shift ×10）；双击画面上的字直接改",
      textSaved: (f) => `改好了（${f}），正在重画`,
      versions: "版本", verN: (n) => `${n} 个，点一张看大图`, inUse: "在用", verLine: "台词：", newVer: "再做一个版本", newVerHint: "新版本想怎么改（发给 Agent）", newVerSent: "已发给 Agent，做好后会出现在这里",
      useVer: (id) => `用版本 ${id}`, chosenMsg: (id) => `已换成版本 ${id}，正在重画`, chosenLine: (id) => `已换成版本 ${id}；台词不同，已发给 Agent 重新生成配音`, playVer: "听这一版", kindVersion: "新版本", viewing: (id) => `版本 ${id} · 还没选用`, textSent: "这段字在代码里不是只写了一处，已发给 Agent 去改", textIsLine: "这是台词（字幕），在下面的台词框里改：改完会重新生成语音", kindText: "改字",
      write: "写评论…", send: "发送", addPending: "加入待发", sendAll: "全部发送", sendOne: "单独发送", edit: "编辑", del: "删除", save: "保存", editing: "编辑中",
      withdraw: "撤回", withdrawAll: "全部撤回", cancel: "取消", reply: "回复…", resolve: "解决", reopen: "重新打开",
      stPending: "待发", stQueued: "排队中", stGot: "Agent 已收到", stReplied: "Agent 已回", secSent: "已发",
      pendingHint: (k) => `只有你看得到，${k} 一起发`, queuedHint: "Agent 下次来取时按顺序一起拿走", together: (n, time) => `一起发的 ${n} 条 · ${time}`,
      comments: "评论", whole: "关于整个视频…", listening: "Agent 在等。发出的评论马上交给它。", notListening: "Agent 没在等。发出的评论先排队，它下次来取时按顺序一起拿走。",
      pillOn: "Agent 在线", pillOff: "Agent 离线", pillQueued: (n) => `排队 ${n}`, noComments: "还没有评论。按 C 在画面上点一下或拖一块。",
      kindLine: "改台词", kindPicture: "画面", kindSegment: "整段", errSegments: "段落命令出错：", errStills: "静帧命令出错：", segN: (n) => `${n} 段`,
      playAll: "从头播放", pause: "暂停", resume: "继续", srcVideo: "成片", srcStills: "静帧 + 配音", stopEdit: "停下，改这一段",
      videoOld: "成片比后来的改动旧，这里看到的是改之前的样子；「静帧 + 配音」是改之后的。", stillsNote: "每段一张静帧配上它的语音，没有动画和配乐；改过的台词、语音和位置都已经在里面。", noVideo: "还没有成片",
      rec: "录音", recHold: "按住录音", recRelease: "松开结束", recHint: "按住按钮（或按住 R）念这一句，松开就存下来。几条波形用同一把时间尺：竖线是每一秒，点波形从那里听。",
      recNow: "现在的配音", recTake: "录音", recNew: "正在录…", recUse: "用这条替换配音", recUsed: "已发给 Agent", recDrop: "删掉", recSaving: "保存中…",
      recSaved: (s) => `存好了，${s} 秒`, recSilent: "没录到声音（太小声或太短）", recNoMic: "打不开麦克风：", recMicWait: "正在打开麦克风…",
      recSentMsg: "已发给 Agent：用这条录音替换配音", kindRecording: "换成录音", around: "连着前后听", aroundTip: "从上一段听到下一段（中间是这一条），段与段之间的停顿和成片一样", aroundNow: (names) => `连播：${names}`, aroundThis: "这一段",
      recTrim: "✂ 剪切", recTrimSave: "保存剪切", recTrimCancel: "取消", recTrimAll: "全部留下",
      recTrimHint: "拖两条竖线定开头和结尾，或在波形上点一下，近的那条就移过去。灰色的部分会剪掉（原始录音一直留着，可以再改）。▶ 只听留下的部分。",
      recTrimInfo: (a, b) => `留 ${a.toFixed(2)}–${b.toFixed(2)} 秒 · 共 ${(b - a).toFixed(2)} 秒`, recTrimmed: (s) => `剪好了，${s} 秒`,
      recDiff: (d) => (Math.abs(d) < 0.05 ? "和现在差不多长" : d > 0 ? `比现在长 ${d.toFixed(1)} 秒` : `比现在短 ${(-d).toFixed(1)} 秒`),
      readyHint: "点分段，再点或拖画面上的位置写修改意见；拖框移动元素；空格试听旁白", sayHow: "说说怎么改…", closeComment: "关闭批注", sendComment: "发送批注",
      bySegment: "按段", wholeVideo: "整片", length: "长度", sec: (n) => `${n} 秒`, segCount: "段数", place: "位置", size: "大小", voice: "配音", group: "所在部分",
      moveX: "左右挪", moveY: "上下挪", moveS: "缩放", recClose: "收起录音", look: "看这一段", seen: "都看过了", putBack: "放回去", newSeg: "新的一段", newVoice: "换了配音",
      needWords: "先写上要怎么改。", area: "区域", noCommentsEmbed: "还没有评论。在画面上点一下或拖一块，直接写修改意见。",
    }
  : {
      projects: "Video projects", none: "No project is open. Ask the agent to run video.mjs open <folder>.", back: "Projects",
      working: "Agent working", add: "Add", addHint: "Add a word: the agent hears it at its next step.", close: "Close", newOne: "New", nextHint: "Click the next place to go on: this one is kept pending.",
      comment: "Interact", rendering: "Rendering…", old: "Out of date (code or a move changed)", noStill: "No still yet", rerender: "Draw again",
      rerenderAll: "Draw all again", frame: "frame", play: "Play line", inVideo: "Watch in the video", line: "Line", lineChanged: "The line changed and is not sent yet",
      sendLine: "Send to Agent: change the line, make the voice again", lineNote: "Anything to add (optional)", revert: "Revert",
      element: "Element", reset: "Reset", shared: (n) => `This element is in ${n} segments; they move together`, drag: "Drag a box to move it; Alt + wheel to scale; arrow keys nudge (Shift ×10); double-click a text to change it",
      textSaved: (f) => `Changed (${f}); drawing again`,
      versions: "Versions", verN: (n) => `${n}; click one to see it large`, inUse: "in use", verLine: "Line: ", newVer: "Make another version", newVerHint: "What the new version should change (to the agent)", newVerSent: "Sent to the agent; it shows up here when made",
      useVer: (id) => `Use version ${id}`, chosenMsg: (id) => `Version ${id} is in use; drawing again`, chosenLine: (id) => `Version ${id} is in use; its line differs, sent to the agent to make the voice again`, playVer: "Play this version", kindVersion: "New version", viewing: (id) => `Version ${id} · not in use`, textSent: "The code does not have this text in exactly one place; sent to the agent", textIsLine: "This is the line (subtitle): change it in the line box below, and its voice is made again", kindText: "Text",
      write: "Write a comment…", send: "Send", addPending: "Add to pending", sendAll: "Send all", sendOne: "Send this one", edit: "Edit", del: "Delete", save: "Save", editing: "Editing",
      withdraw: "Withdraw", withdrawAll: "Withdraw all", cancel: "Cancel", reply: "Reply…", resolve: "Resolve", reopen: "Reopen",
      stPending: "Pending", stQueued: "Queued", stGot: "Agent got it", stReplied: "Agent replied", secSent: "Sent",
      pendingHint: (k) => `only you can see these; ${k} sends them together`, queuedHint: "the agent takes them in order next time it checks", together: (n, time) => `Sent together: ${n} · ${time}`,
      comments: "Comments", whole: "About the whole video…", listening: "An agent is listening. What you send goes to it now.", notListening: "No agent is listening. What you send waits in line, and it takes them in order next time.",
      pillOn: "Agent Online", pillOff: "Agent Offline", pillQueued: (n) => `${n} queued`, noComments: "No comments. Press C, then click or drag on the picture.",
      kindLine: "Line", kindPicture: "Picture", kindSegment: "Segment", errSegments: "The segments command failed: ", errStills: "The stills command failed: ", segN: (n) => `${n} segments`,
      playAll: "Play from the start", pause: "Pause", resume: "Resume", srcVideo: "Video", srcStills: "Stills + voice", stopEdit: "Stop and edit this segment",
      videoOld: "The video is older than later changes, so it shows them as they were; Stills + voice shows them now.", stillsNote: "Each segment's still with its voice, no motion or music; changed lines, voices and moves are in it.", noVideo: "No video made yet",
      rec: "Record", recHold: "Hold to record", recRelease: "Release to stop", recHint: "Hold the button (or hold R), say the line, let go: it is kept. The waveforms share one time scale: a tick every second; click a waveform to listen from there.",
      recNow: "Current voice", recTake: "Take", recNew: "Recording…", recUse: "Use this as the voice", recUsed: "Sent to the agent", recDrop: "Delete", recSaving: "Saving…",
      recSaved: (s) => `Kept, ${s} s`, recSilent: "Nothing heard (too quiet or too short)", recNoMic: "Cannot open the microphone: ", recMicWait: "Opening the microphone…",
      recSentMsg: "Sent to the agent: use this take as the voice", kindRecording: "Recorded voice", around: "Play with neighbours", aroundTip: "Plays the segment before, this one (or this take) and the one after, with the same pauses as the video", aroundNow: (names) => `Playing: ${names}`, aroundThis: "this segment",
      recTrim: "✂ Trim", recTrimSave: "Save trim", recTrimCancel: "Cancel", recTrimAll: "Keep all",
      recTrimHint: "Drag the two lines to set the start and the end, or click the waveform to move the nearer one there. The grey parts are cut (the whole recording stays, so it can be changed again). ▶ plays only the part kept.",
      recTrimInfo: (a, b) => `keep ${a.toFixed(2)}–${b.toFixed(2)} s · ${(b - a).toFixed(2)} s`, recTrimmed: (s) => `Trimmed, ${s} s`,
      recDiff: (d) => (Math.abs(d) < 0.05 ? "about as long as now" : d > 0 ? `${d.toFixed(1)} s longer than now` : `${(-d).toFixed(1)} s shorter than now`),
      readyHint: "Pick a segment, then click or drag on its picture to comment; drag a box to move it; Space plays the voice", sayHow: "Say how to change it…", closeComment: "Close comment", sendComment: "Send comment",
      bySegment: "By segment", wholeVideo: "Whole video", length: "Length", sec: (n) => `${n} s`, segCount: "Segments", place: "Place", size: "Size", voice: "Voice", group: "Part",
      moveX: "Across", moveY: "Down", moveS: "Scale", recClose: "Close recording", look: "Look at it", seen: "Mark all as seen", putBack: "Put it back", newSeg: "New segment", newVoice: "New voice",
      needWords: "Write how to change it first.", area: "Area", noCommentsEmbed: "No comments yet. Click or drag on the picture to say what to change.",
    };
// Embedded in an app that speaks Japanese: its words for what the embedded page says (the rest stays English).
const JA = {
  readyHint: "セグメントを選び、画面をクリックかドラッグして直してほしいことを書きます。枠のドラッグで要素を移動、Space で音声を再生",
  sayHow: "どう直すか書く…", closeComment: "コメントを閉じる", sendComment: "コメントを送信", needWords: "先にどう直すかを書いてください。", area: "範囲",
  noCommentsEmbed: "コメントはまだありません。画面をクリックかドラッグして、直してほしいことを書きます。",
  frame: "フレーム", element: "要素", kindLine: "セリフ", kindText: "文字", kindVersion: "新しい版", kindRecording: "録音の音声", kindSegment: "セグメント全体",
  // What a shell is told (docs/EMBED.md, section 10).
  bySegment: "セグメントごと", wholeVideo: "動画全体", length: "長さ", sec: (n) => `${n} 秒`, segCount: "セグメント数", place: "位置", size: "サイズ", voice: "音声", group: "パート",
  moveX: "左右", moveY: "上下", moveS: "拡大率", recClose: "録音を閉じる", look: "これを見る", seen: "すべて確認済みにする", putBack: "元に戻す", newSeg: "新しいセグメント", newVoice: "音声が新しくなりました",
  addPending: "保留に追加", kindPicture: "画面", versions: "版", playAll: "最初から再生", srcVideo: "完成動画", rerender: "描き直す", rerenderAll: "すべて描き直す", rendering: "描画中…",
  around: "前後とつなげて聞く", inVideo: "動画で見る", rec: "録音", reset: "位置を戻す", shared: (n) => `この要素は ${n} 個のセグメントにあり、一緒に動きます`,
  drag: "枠をドラッグで要素を移動、Alt + ホイールで拡大縮小、矢印キーで微調整（Shift で 10 倍）、画面の文字はダブルクリックで直接変更",
  videoOld: "完成動画は後の変更より古く、変更前のままです。静止画 + 音声なら変更後が見られます。", errSegments: "セグメントのコマンドが失敗しました: ", errStills: "静止画のコマンドが失敗しました: ",
};
if (EMBED && /^ja/i.test(LANG)) Object.assign(T, JA);

const root = document.getElementById("root");
const H = { "x-tome-video": "1", "content-type": "application/json" };
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (k === "style") e.style.cssText = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k instanceof Node ? k : String(k));
  return e;
};
/** Embedded: the page's server stopped answering (told once), then answered again. */
let lost = false;
const api = async (url, body, signal) => {
  let res;
  try {
    res = await fetch(url, { ...(body === undefined ? {} : { method: "POST", headers: H, body: JSON.stringify(body) }), ...(signal ? { signal } : {}) });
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
  const v = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(v.detail || `HTTP ${res.status}`);
  return v;
};

// ---- what a comment waits for (the same rules as the server's, the same in every tome skill) ----

/** "pending" (kept, not sent), "queued" (sent, no agent took it yet), "taken" (an agent got it), "answered" (the agent spoke last). */
const lastOf = (x) => x.messages[x.messages.length - 1];
const stateOf = (x) => (lastOf(x)?.from !== "user" ? "answered" : !x.sent ? "pending" : !x.taken ? "queued" : "taken");
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The order comments go to an agent: as they were sent; those sent together, as they were written. */
const byQueue = (a, b) => cmp(a.sent ?? "", b.sent ?? "") || cmp(lastOf(a)?.at ?? "", lastOf(b)?.at ?? "") || a.n - b.n;
/** How long an agent that took a comment and said nothing since counts as working on it. */
const WORKING_MS = 15 * 60 * 1000;
/** An agent took it and spoke of it lately (comment-status), or took it lately: it works on it now. */
const working = (x) => !x.resolved && stateOf(x) === "taken" && Date.now() - Date.parse(x.steps?.length ? x.steps[x.steps.length - 1].at : x.taken) < WORKING_MS;
const DOTS = '<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>';
const hhmm = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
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
/** A comment's state as a chip. */
function chip(cls, text, icon = "") {
  const c = el("span", { class: "chip " + cls });
  c.innerHTML = icon;
  c.append(text);
  return c;
}

// ---- the list ----

async function showList() {
  document.title = T.projects;
  const { projects } = await api("/api/projects");
  root.replaceChildren(
    el("div", { class: "list" }, el("h1", {}, T.projects), projects.length ? projects.map((p) => el("a", { class: "item", href: `/v/${p.id}${EMBED ? "?embed=team" : ""}` }, el("div", {}, p.title), el("div", { class: "dim small" }, p.root), p.open ? el("div", { class: "small", style: "color:var(--pin)" }, `${T.comments} ${p.open}`) : null)) : el("p", { class: "dim" }, T.none)),
  );
  if (EMBED) {
    window.tomeEmbed = { setTheme: (theme) => applyTheme(theme), closeBubble: () => {} };
    maybeReady(true);
  }
}

// Embedded: the host hears `ready` once the chosen segment's still is drawn (or there is none yet, or after a few seconds).
let toldReady = false;
function maybeReady(late = false) {
  if (!EMBED || toldReady) return;
  const img = R.stage?.querySelector("img.still");
  if (!late && img && !img.complete) return;
  toldReady = true;
  // After the next paint; a page drawn off screen paints no frame, so a timer too.
  let said = false;
  const go = () => {
    if (said) return;
    said = true;
    tell("ready", { boards: S.p?.segments.length ?? 0, hint: T.readyHint });
  };
  requestAnimationFrame(() => requestAnimationFrame(go));
  setTimeout(go, 120);
}

// ---- one project ----

const S = {
  id: null, p: null, rev: null, cur: null, frame: null, commenting: false, sel: null, threads: [], listening: false,
  texts: {}, // a comment box's words, by its key, while they are written
  editing: null, // the pending comment being rewritten
  draft: null, // the place picked on the picture whose words are being written: {rect, element, segment, frame, version}
  active: null, // the thread opened from its pin, shown in the bubble
  drafts: {}, // segment → edited line
  asked: new Set(), // frames already asked to render while the still is missing / old
  // In a shell: the segment the person chose, which their words are about (null: the whole video); what changed
  // since they last looked ({key: {kind, id, at, before?, after?}}); the moves as the file last had them.
  held: null, changes: {}, moves: {},
};
const segById = (id) => S.p?.segments.find((s) => s.id === id);
const fileUrl = (rel, v) => `/f/${S.id}/${rel.split("/").map(encodeURIComponent).join("/")}${v ? `?v=${v}` : ""}`;
const stillOf = (frame) => S.p?.stills[String(frame)] ?? null;
const versionsOf = (seg) => S.p?.versions?.[seg] ?? null;
// The version on screen when it is not the chosen one (S.view), else null.
const viewing = () => {
  const e = versionsOf(S.cur);
  return S.view && e && S.view !== e.chosen && e.list.some((v) => v.id === S.view) ? S.view : null;
};
const stillKey = (frame = S.frame, seg = S.cur, ver = viewing()) => (ver ? `${frame}~${seg}~${ver}` : String(frame));
const curStill = () => S.p?.stills[stillKey()] ?? null;

async function showProject(id) {
  S.id = id;
  const q = new URLSearchParams(location.search);
  const v = await api(`/api/project?id=${id}`);
  take(v);
  if (shell.on && segById(q.get("s"))) S.held = q.get("s");
  S.cur = segById(q.get("s"))?.id ?? S.p.segments[0]?.id ?? null;
  S.frame = segById(S.cur)?.frame ?? null;
  build();
  render();
  if (EMBED) startEmbed();
  loadComments();
  watch();
  // Embedded and out of sight, nothing is asked.
  setInterval(() => (!EMBED || !document.hidden) && loadComments(), 2500);
  // An agent that stops speaking of a comment for a while no longer shows as working on it.
  setInterval(() => {
    if (!S.threads.some((t) => stateOf(t) === "taken")) return;
    renderPins();
    renderReview();
  }, 60000);
  // Every segment's still, so the list has pictures: the missing ones first.
  ask(S.p.segments.map((s) => s.frame).filter((f) => !stillOf(f)));
}

function take(v) {
  if (shell.on) {
    // The moves a still was drawn with: an element's box follows a new one from there.
    for (const st of Object.values(v.stills)) st.moves = st.drawn;
    if (S.p) noteChanges(S.p, v);
    S.moves = structuredClone(v.layout);
  }
  S.p = v;
  S.rev = v.rev;
  // The stills folder relative to the project, from any still's absolute dir: the server gives files by name only.
  document.title = v.title;
}

// Embedded and out of sight (the host shows something else): no request stays open.
let waiting = null;
const shown = () =>
  new Promise((go) => {
    const on = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", on);
      go();
    };
    document.addEventListener("visibilitychange", on);
  });

async function watch() {
  for (;;) {
    if (EMBED && document.hidden) await shown();
    try {
      waiting = EMBED ? new AbortController() : null;
      const v = await api(`/api/project?id=${S.id}&rev=${S.rev}`, undefined, waiting?.signal);
      if (v.rev && v.rev !== S.rev && v.segments) {
        take(v);
        if (!segById(S.cur)) S.cur = S.p.segments[0]?.id ?? null;
        render();
      }
    } catch (e) {
      if (EMBED && e?.name === "AbortError") continue;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

/** Embedded: what the host may do to the page, and what it hears first. */
function startEmbed() {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) waiting?.abort();
    else loadComments();
  });
  window.tomeEmbed = {
    setTheme: (theme) => {
      applyTheme(theme);
      renderRec();
    },
    closeBubble: () => void closeBubble(),
    sendAll: () => void sendAll(),
    showPanel: (on) => {
      R.app.classList.toggle("panel-open", on ?? !R.app.classList.contains("panel-open"));
      layoutStage();
    },
    ...(shell.on ? shellAsks : {}),
  };
  const img = R.stage.querySelector("img.still");
  if (img && !img.complete) {
    img.addEventListener("load", () => maybeReady(), { once: true });
    img.addEventListener("error", () => maybeReady(true), { once: true });
  } else maybeReady(true);
  setTimeout(() => maybeReady(true), 4000);
}

async function loadComments() {
  try {
    const v = await api(`/api/comments?id=${S.id}`);
    const sig = JSON.stringify(v);
    if (sig === S.cSig) return;
    S.cSig = sig;
    S.threads = v.threads;
    S.listening = v.listening;
    if (S.editing && !S.threads.some((t) => t.id === S.editing && !t.resolved && stateOf(t) === "pending")) S.editing = null;
    if (S.active && !S.threads.some((t) => t.id === S.active && !t.resolved)) S.active = null;
    renderReview();
    renderSide();
    renderPins();
    renderBubble();
    renderSegs();
  } catch {
    // try again later
  }
}

function askVersion(frame, segment, version) {
  const key = `${frame}~${segment}~${version}`;
  if (S.p.busy.includes(key)) return;
  api(`/api/stills?id=${S.id}`, { frames: [], versions: [{ frame, segment, version }] }).catch(() => {});
}

function ask(frames) {
  const want = frames.filter((f) => f !== null && !S.p.busy.includes(String(f)));
  if (!want.length) return;
  for (const f of want) S.asked.add(f);
  api(`/api/stills?id=${S.id}`, { frames: want }).catch(() => {});
}

// The fixed frame of the page; render() fills it.
const R = {};
function build() {
  R.status = el("span", { class: "status" });
  R.commentBtn = el("button", { onclick: () => setCommenting(!S.commenting), title: "C" }, T.comment, el("kbd", {}, "C"));
  R.pill = el("span", { class: "agent-pill" });
  R.sendAll = el("button", { class: "primary sendall", disabled: true, onclick: () => sendAll() });
  R.segs = el("div", { class: "segs" });
  R.stage = el("div", { class: "stage" });
  R.under = el("div", { class: "under" });
  R.side = el("div", { class: "side" });
  // Embedded, the bar is the host's: what is being drawn (or went wrong) shows above the picture.
  R.main = el("div", { class: "main" }, EMBED ? R.status : null, R.stage, R.under);
  root.replaceChildren(
    (R.app = el("div", { class: "app" },
      el("div", { class: "bar" }, el("a", { href: "/" }, "←"), el("span", { class: "title" }, S.p.title), el("span", { class: "dim small" }, T.segN(S.p.segments.length)), el("span", { class: "grow" }), EMBED ? null : R.status, el("button", { onclick: () => ask(S.p.segments.map((s) => s.frame)) }, T.rerenderAll), el("button", { class: "primary", onclick: () => (S.play ? stopPlay() : startPlay(playMode(), 0)) }, "▶ ", T.playAll, el("kbd", {}, "P")), R.commentBtn, R.pill, R.sendAll),
      R.segs, R.main, R.side)),
  );
  new ResizeObserver(() => layoutStage()).observe(R.main);
  document.addEventListener("keydown", onKey);
  document.addEventListener("keyup", (e) => (e.key === "r" || e.key === "R") && S.rec.chunks && recStop());
}

function render() {
  renderStatus();
  renderSegs();
  renderStage();
  renderUnder();
  renderSide();
}

function renderStatus() {
  const busy = S.p.busy.length;
  const err = S.p.segmentsError ? T.errSegments + S.p.segmentsError : S.p.stillsError ? T.errStills + S.p.stillsError : "";
  const flash = S.flash && Date.now() < S.flash.until ? S.flash.text : "";
  R.status.className = "status" + (err ? " err" : busy || flash ? " busy" : "");
  R.status.textContent = err ? err.slice(0, 120) : flash ? flash + (busy ? ` · ${T.rendering} ${busy}` : "") : busy ? `${T.rendering} ${busy}` : "";
  R.status.title = err;
  tellShell();
}

function renderSegs() {
  if (!R.segs) return;
  const open = {};
  for (const t of S.threads) if (!t.resolved && t.anchor) open[t.anchor.segment] = (open[t.anchor.segment] ?? 0) + 1;
  const kids = [];
  let group = null;
  for (const s of S.p.segments) {
    if (s.group !== group) {
      group = s.group;
      kids.push(el("div", { class: "group" }, `${s.group}  ${s.groupTitle}`));
    }
    const st = stillOf(s.frame);
    const dur = ((s.end - s.start) / S.p.fps).toFixed(1);
    kids.push(
      el("div", { class: "seg" + (s.id === S.cur ? " cur" : ""), "data-id": s.id, onclick: () => pick(s.id) },
        st?.file ? el("img", { class: "thumb" + (st.old ? " old" : ""), src: `/f/${S.id}/${S.p.stillsRel}/${st.file}?v=${st.v}`, loading: "lazy", alt: "" }) : el("div", { class: "thumb" }),
        el("div", {}, el("div", { class: "t" }, S.drafts[s.id] ?? s.text), el("div", { class: "meta" }, `${s.id} · ${dur}s`, S.drafts[s.id] !== undefined ? " · ✎" : "", versionsOf(s.id) ? ` · ${T.versions} ${versionsOf(s.id).list.length}` : "", open[s.id] ? el("span", { class: "c" }, ` · ●${open[s.id]}`) : null)),
      ),
    );
  }
  const top = R.segs.scrollTop;
  const left = R.segs.scrollLeft;
  R.segs.replaceChildren(...kids);
  R.segs.scrollTop = top;
  R.segs.scrollLeft = left;
}

/** The segment shown, in the page's address (in a shell the rest of it stays: the page is still the shell's). */
function addressOf(id) {
  const url = new URL(shell.on ? location.href : `/v/${S.id}`, location.href);
  url.searchParams.set("s", id);
  history.replaceState(null, "", shell.on ? url : `/v/${S.id}?s=${encodeURIComponent(id)}`);
}

function pick(id, scroll = false) {
  if (S.play) return seekPlay(segById(id).start);
  // Another segment: the place in hand gives way (its words kept pending), the opened thread is put down.
  if (S.draft) void keepDraft();
  S.active = null;
  stopAround();
  S.view = null;
  S.cur = id;
  if (shell.on) S.held = id;
  S.frame = segById(id).frame;
  S.sel = null;
  addressOf(id);
  render();
  if (scroll) R.segs.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" });
}

// ---- the stage: still, boxes, pins ----

let scale = 1; // stage px per video px
function layoutStage() {
  if (!S.p) return;
  const w = R.stage.clientWidth;
  scale = w / S.p.width;
  R.stage.style.height = `${(w * S.p.height) / S.p.width}px`;
  placeBoxes();
  renderPins();
  placeBubble();
}

function renderStage() {
  const seg = segById(S.cur);
  if (!seg) return R.stage.replaceChildren(el("div", { class: "note" }, "—"));
  if (S.play) return;
  const key = stillKey();
  const st = curStill();
  // In a shell the place in hand follows its element, which was moved meanwhile.
  if (shell.on && S.draft?.element) {
    const b = st?.boxes.find((x) => x.id === S.draft.element.id);
    if (b) S.draft.rect = S.draft.element.box = [b.x, b.y, b.w, b.h];
  }
  const busy = S.p.busy.includes(key);
  if ((!st || st.old) && !busy && !S.asked.has(`${key}:${st?.at ?? ""}`)) {
    S.asked.add(`${key}:${st?.at ?? ""}`);
    if (viewing()) askVersion(S.frame, S.cur, viewing());
    else
    ask([S.frame]);
  }
  const kids = [];
  if (st?.file) kids.push(el("img", { class: "still" + (st.old ? " old" : ""), src: `/f/${S.id}/${S.p.stillsRel}/${st.file}?v=${st.v}`, alt: "", draggable: "false" }));
  const note = [viewing() ? T.viewing(viewing()) : "", busy ? T.rendering : st?.error ? st.error : !st?.file ? T.noStill : st.old ? T.old : ""].filter(Boolean).join(" · ");
  if (note) kids.push(el("div", { class: "note" + (st?.error && !busy ? " err" : "") }, note));
  R.boxes = (st?.file && !st.error ? st.boxes : []).map((b) => {
    const d = el("div", { class: "box" + (S.sel === b.id ? " sel" : ""), "data-id": b.id }, el("span", { class: "lab" }, b.id));
    d._b = b;
    d.addEventListener("pointerdown", (e) => boxDown(e, d));
    d.addEventListener("wheel", (e) => boxWheel(e, d), { passive: false });
    return d;
  });
  kids.push(...R.boxes);
  R.pins = el("div", {});
  kids.push(R.pins);
  R.stage.replaceChildren(...kids);
  R.stage.classList.toggle("commenting", S.commenting);
  R.stage.onpointerdown = stageDown;
  R.stage.ondblclick = stageDbl;
  renderBubble();
  layoutStage();
}

function placeBoxes() {
  for (const d of R.boxes ?? []) {
    const b = d._b;
    Object.assign(d.style, { left: `${b.x * scale}px`, top: `${b.y * scale}px`, width: `${b.w * scale}px`, height: `${b.h * scale}px` });
  }
}

const moveOf = (id) => ({ dx: 0, dy: 0, s: 1, ...(S.p.layout[id] ?? {}) });

async function saveMove(id, m) {
  S.p.layout[id] = { dx: Math.round(m.dx), dy: Math.round(m.dy), s: m.s };
  if (shell.on) {
    noteMove(id, S.moves[id], S.p.layout[id]);
    // Another element is in hand now than the one the box was open at.
    if (S.draft && S.draft.element?.id !== id) {
      void keepDraft();
      renderPins();
      renderBubble();
    }
  }
  renderUnder();
  try {
    await api(`/api/move?id=${S.id}`, { element: id, dx: m.dx, dy: m.dy, s: m.s, frame: S.frame });
  } catch (e) {
    alertLine(e.message);
  }
}

function boxDown(e, d) {
  if (S.commenting || e.button !== 0) return;
  e.stopPropagation();
  e.preventDefault();
  const b = d._b;
  S.sel = b.id;
  for (const x of R.boxes) x.classList.toggle("sel", x === d);
  const st = curStill();
  // The box carries the pixels it covers, so they move with the pointer.
  d.style.backgroundImage = `url("/f/${S.id}/${S.p.stillsRel}/${st.file}?v=${st.v}")`;
  d.style.backgroundSize = `${S.p.width * scale}px ${S.p.height * scale}px`;
  d.style.backgroundPosition = `${-b.x * scale}px ${-b.y * scale}px`;
  d.classList.add("drag");
  const x0 = e.clientX;
  const y0 = e.clientY;
  d.setPointerCapture(e.pointerId);
  const moveH = (ev) => {
    d.style.transform = `translate(${ev.clientX - x0}px, ${ev.clientY - y0}px)`;
    d.querySelector(".lab").textContent = `${b.id}  ${Math.round((ev.clientX - x0) / scale)}, ${Math.round((ev.clientY - y0) / scale)}`;
  };
  const up = (ev) => {
    d.removeEventListener("pointermove", moveH);
    d.removeEventListener("pointerup", up);
    d.classList.remove("drag");
    const dxv = (ev.clientX - x0) / scale;
    const dyv = (ev.clientY - y0) / scale;
    renderUnder();
    if (Math.abs(dxv) < 2 && Math.abs(dyv) < 2) {
      d.style.transform = "";
      d.style.backgroundImage = "";
      d.querySelector(".lab").textContent = b.id;
      // Embedded, a click on an element (not a drag) is a comment on it.
      if (EMBED) pickPlace([b.x, b.y, b.w, b.h], { id: b.id, box: [b.x, b.y, b.w, b.h] }, null);
      return;
    }
    const m = moveOf(b.id);
    saveMove(b.id, { dx: m.dx + dxv / b.k, dy: m.dy + dyv / b.k, s: m.s });
  };
  d.addEventListener("pointermove", moveH);
  d.addEventListener("pointerup", up);
}

let wheelTimer = null;
function boxWheel(e, d) {
  if (!e.altKey || S.commenting) return;
  e.preventDefault();
  const b = d._b;
  const m = moveOf(b.id);
  m.s = Math.max(0.1, Math.min(10, Math.round(m.s * (e.deltaY < 0 ? 1.05 : 1 / 1.05) * 1000) / 1000));
  S.p.layout[b.id] = m;
  S.sel = b.id;
  d.style.transform = `scale(${m.s / (curStill().moves?.[b.id]?.s ?? 1)})`;
  renderUnder();
  clearTimeout(wheelTimer);
  wheelTimer = setTimeout(() => saveMove(b.id, m), 350);
}

let nudgeTimer = null;
function nudge(dx, dy) {
  const id = S.sel;
  const b = R.boxes?.find((d) => d._b.id === id)?._b;
  if (!b) return;
  const m = moveOf(id);
  m.dx += dx / b.k;
  m.dy += dy / b.k;
  S.p.layout[id] = m;
  const d = R.boxes.find((x) => x._b.id === id);
  d.style.outlineColor = "var(--pin)";
  d.style.left = `${(b.x + (m.dx - (curStill().moves?.[id]?.dx ?? 0)) * b.k) * scale}px`;
  d.style.top = `${(b.y + (m.dy - (curStill().moves?.[id]?.dy ?? 0)) * b.k) * scale}px`;
  renderUnder();
  clearTimeout(nudgeTimer);
  nudgeTimer = setTimeout(() => saveMove(id, m), 500);
}

// ---- comments on the picture ----

function setCommenting(on) {
  S.commenting = on;
  R.commentBtn.classList.toggle("on", on);
  R.stage.classList.toggle("commenting", on);
}

function stagePoint(e) {
  const r = R.stage.getBoundingClientRect();
  return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale];
}

// Double-click a text in the picture: an input over it. Enter: written to the code (or sent to the agent).
// A short message in the bar, kept for a while through renders.
function say(text) {
  S.flash = { text, until: Date.now() + 8000 };
  renderStatus();
  setTimeout(renderStatus, 8100);
}

function stageDbl(e) {
  if (S.commenting) return;
  const [x, y] = stagePoint(e);
  const t = (curStill()?.texts ?? []).filter((t) => x >= t.x - 4 && x <= t.x + t.w + 4 && y >= t.y - 4 && y <= t.y + t.h + 4).sort((a, b) => a.w * a.h - b.w * b.h)[0];
  if (!t) return;
  e.preventDefault();
  // Embedded, the two clicks opened an empty comment box there: the text is changed instead.
  if (EMBED && S.draft && !(S.texts.new ?? "").trim()) {
    S.draft = null;
    renderPins();
    renderBubble();
  }
  const seg = segById(S.cur);
  if (t.line || seg.text.replace(/\s/g, "").includes(t.text.replace(/\s/g, ""))) {
    say(T.textIsLine);
    R.under.querySelector(".lineedit textarea")?.focus();
    return;
  }
  R.stage.querySelector(".textedit")?.remove();
  const input = el("input", { class: "textedit", value: t.text, style: `left:${t.x * scale - 6}px;top:${t.y * scale - 4}px;min-width:${t.w * scale + 12}px;height:${t.h * scale + 8}px;font-size:${Math.max(13, t.h * scale * 0.7)}px` });
  input.addEventListener("pointerdown", (ev) => ev.stopPropagation());
  input.addEventListener("dblclick", (ev) => ev.stopPropagation());
  let done = false;
  const save = async () => {
    if (done) return;
    done = true;
    input.remove();
    const to = input.value.trim();
    if (!to || to === t.text) return;
    try {
      const r = await api(`/api/text?id=${S.id}`, { segment: S.cur, frame: S.frame, from: t.text, to, rect: [t.x, t.y, t.w, t.h] });
      say(r.changed ? T.textSaved(`${r.changed.file}:${r.changed.line}`) : T.textSent);
      if (r.sent) told([sentItem({ segment: S.cur, frame: S.frame, kind: "text", text: { from: t.text, to } }, "")]);
      t.text = to; // until the still comes back
      if (r.sent) loadComments();
    } catch (err) {
      alertLine(err.message);
    }
  };
  input.addEventListener("keydown", (ev) => {
    ev.stopPropagation();
    if (ev.key === "Enter" && !ev.isComposing) save();
    if (ev.key === "Escape") ((done = true), input.remove());
  });
  input.addEventListener("blur", save);
  R.stage.append(input);
  input.focus();
  input.select();
}

function stageDown(e) {
  if (e.button !== 0 || e.target.closest(".bubble")) return;
  // Embedded, the picture always takes a comment (an element's box still moves it when dragged).
  if (!S.commenting || EMBED) {
    if ((e.target === R.stage || e.target.classList.contains("still")) && (!EMBED || S.sel)) {
      S.sel = null;
      for (const x of R.boxes ?? []) x.classList.remove("sel");
      renderUnder();
    }
    if (!EMBED) return;
  }
  if (e.target.closest(".pin")) return;
  e.preventDefault();
  const [x0, y0] = stagePoint(e);
  const area = el("div", { class: "area" });
  R.stage.append(area);
  let rect = [x0, y0, 0, 0];
  const mv = (ev) => {
    const [x, y] = stagePoint(ev);
    rect = [Math.min(x, x0), Math.min(y, y0), Math.abs(x - x0), Math.abs(y - y0)];
    Object.assign(area.style, { left: `${rect[0] * scale}px`, top: `${rect[1] * scale}px`, width: `${rect[2] * scale}px`, height: `${rect[3] * scale}px` });
  };
  const up = () => {
    window.removeEventListener("pointermove", mv);
    window.removeEventListener("pointerup", up);
    let element = null;
    if (rect[2] < 6 && rect[3] < 6) {
      // A click: the smallest element under it, and a small mark around the point.
      const hits = (curStill()?.boxes ?? []).filter((b) => x0 >= b.x && x0 <= b.x + b.w && y0 >= b.y && y0 <= b.y + b.h).sort((a, b) => a.w * a.h - b.w * b.h);
      if (hits[0]) element = { id: hits[0].id, box: [hits[0].x, hits[0].y, hits[0].w, hits[0].h] };
      rect = element ? element.box : [x0 - 20, y0 - 20, 40, 40];
      Object.assign(area.style, { left: `${rect[0] * scale}px`, top: `${rect[1] * scale}px`, width: `${rect[2] * scale}px`, height: `${rect[3] * scale}px` });
    }
    pickPlace(rect, element, area);
  };
  window.addEventListener("pointermove", mv);
  window.addEventListener("pointerup", up);
}

/** A place picked on the picture: the one in hand gives way (its words kept pending), this one opens in the bubble. Pointing stays on. */
async function pickPlace(rect, element, area) {
  area?.remove();
  const next = { rect: rect.map(Math.round), element, segment: S.cur, frame: S.frame, version: viewing() };
  // In a shell the same place clicked again keeps its words in the box.
  if (!shell.on || !S.draft || placeKey(S.draft) !== placeKey(next)) await keepDraft();
  S.draft = next;
  S.active = null;
  if (shell.on) S.held = next.segment;
  if (EMBED) {
    // Another place than before starts with an empty box; the same one keeps its words.
    const key = placeKey(S.draft);
    if (key !== S.draftKey) {
      S.draftKey = key;
      S.texts.new = "";
    }
    S.draftEmpty = false;
  }
  renderPins();
  renderBubble();
  const box = R.bubble?.querySelector("textarea");
  box?.focus();
  if (EMBED) box?.select();
  // On a phone there is no box beside the place: the shell's is the one.
  if (shell.on && !box) tell("compose");
}

const draftAnchor = (d) => ({ segment: d.segment, frame: d.frame, kind: "picture", rect: d.rect, element: d.element, version: d.version });

/** The place in hand goes: its words kept pending, if it has any. */
async function keepDraft() {
  const d = S.draft;
  if (!d) return;
  S.draft = null;
  // Embedded, nothing is kept pending: the words stay with their place, for when it is clicked again.
  if (EMBED && !shell.on) return;
  if (shell.on) S.draftKey = "";
  const text = (S.texts.new ?? "").trim();
  if (!text) return;
  S.texts.new = "";
  try {
    await post({ op: "new", send: false, text, anchor: draftAnchor(d) });
  } catch (e) {
    S.draft = d;
    S.texts.new = text;
    if (shell.on) S.draftKey = placeKey(d);
    alertLine(e.message);
  }
  loadComments();
}

/** Closes the bubble: the place in hand kept pending (or dropped when empty), the opened thread put down. */
async function closeBubble() {
  if (S.draft) await keepDraft();
  else S.active = null;
  renderPins();
  renderBubble();
  renderSide();
}

/** A pin opens its thread in the bubble beside it (and shows it in the panel). */
function openThread(id) {
  if (S.draft) void keepDraft();
  S.active = id;
  renderPins();
  renderBubble();
  renderSide();
  document.getElementById(`t-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
}

/** What the bubble shows: the place in hand ({draft}), or the opened thread ({thread}) when it is on this segment's picture. */
function bubbleSubject() {
  if (S.play) return null;
  // In a shell on a phone there is one box, the shell's; the threads are the shell's everywhere.
  if (shell.on && (phone.matches || !S.draft)) return null;
  if (S.draft) return S.draft.segment === S.cur ? { draft: S.draft } : null;
  const t = S.threads.find((x) => x.id === S.active && !x.resolved);
  return t && t.anchor?.kind === "picture" && t.anchor.segment === S.cur && t.anchor.rect ? { thread: t } : null;
}
const bubbleOn = (id) => bubbleSubject()?.thread?.id === id;

// ---- embedded: the comment box, and what the host hears was sent ----

const X_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const UP_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M3.8 7.6L8 3.4l4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** A button with an icon. */
const iconButton = (cls, title, icon, onclick) => {
  const b = el("button", { type: "button", class: cls, title, "aria-label": title, onclick });
  b.innerHTML = icon;
  return b;
};
/** A box as tall as what it holds (up to its limit). */
function growBox(box) {
  if (!box) return;
  box.style.height = "auto";
  box.style.height = Math.min(box.scrollHeight, 120) + "px";
}
/** A place's key (another place starts with an empty box). */
const placeKey = (d) => `${d.segment}|${d.frame}|${d.version ?? ""}|${d.element?.id ?? d.rect.join(",")}`;
/** Where on the segment a comment is, in a person's words: `frame 120 · Element title`, `Line`… */
function whereOf(a) {
  if (!a) return "";
  const kind = { line: T.kindLine, text: T.kindText, version: T.kindVersion, recording: T.kindRecording, segment: T.kindSegment }[a.kind];
  if (kind) return kind;
  return [a.frame !== null && a.frame !== undefined ? `${T.frame} ${a.frame}` : "", a.element ? `${T.element} ${a.element.id}` : T.area, a.version ? `v ${a.version}` : ""].filter(Boolean).join(" · ");
}
/** What the host shows of a comment sent: its segment, the place, the words (a changed line or text when it has none). */
function sentItem(a, text) {
  const words = String(text ?? "").trim() || (a?.line ? `${a.line.from} → ${a.line.to}` : a?.text ? `${a.text.from} → ${a.text.to}` : a?.recording ? a.recording.file : "");
  return { board: (a?.segment ?? "").slice(0, 120), where: whereOf(a).slice(0, 120), text: words.slice(0, 2000) };
}
/** Embedded: these went to the agent's queue. */
function told(items) {
  const list = items.filter((x) => x.text);
  if (list.length) tell("commentsSent", { items: list.slice(0, 20) });
}

/** Embedded: the box's words go to the agent's queue as a comment of their own; the host hears what was sent. */
async function sendDraft(send = true) {
  const d = S.draft;
  if (!d) return;
  const text = (S.texts.new ?? "").trim();
  if (!text) {
    S.draftEmpty = true;
    R.bubble?.querySelector(".need")?.removeAttribute("hidden");
    return void R.bubble?.querySelector("textarea")?.focus();
  }
  // At once: the box goes; taken back if the server says no.
  S.draft = null;
  S.draftKey = "";
  S.texts.new = "";
  renderPins();
  renderBubble();
  try {
    await post({ op: "new", send, text, anchor: draftAnchor(d) });
    if (send) told([sentItem(draftAnchor(d), text)]);
  } catch (e) {
    S.draft = d;
    S.draftKey = placeKey(d);
    S.texts.new = text;
    renderPins();
    renderBubble();
    alertLine(e.message);
  }
  loadComments();
}

/** Embedded: a place's name: the element, or the area; the version looked at. */
const placeName = (d) => [d.element ? `${T.element} ${d.element.id}` : T.area, d.version ? `v ${d.version}` : ""].filter(Boolean).join(" · ");
/** Embedded: the comment box beside the place: what it is about, the words, close and send. */
function embedForm(d) {
  const name = placeName(d);
  const ta = el("textarea", { rows: 1, placeholder: T.sayHow, "aria-label": name, "data-key": "new" });
  ta.value = S.texts.new ?? "";
  const need = el("div", { class: "need", role: "alert", hidden: !S.draftEmpty }, T.needWords);
  ta.addEventListener("input", () => {
    S.texts.new = ta.value;
    if (S.draftEmpty && ta.value.trim()) {
      S.draftEmpty = false;
      need.hidden = true;
    }
    growBox(ta);
  });
  ta.addEventListener("keydown", (e) => {
    // Enter sends, Shift+Enter is a new line; nothing while a word is being composed (an input method).
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      e.stopPropagation();
      return void sendDraft(!(shell.on && e.altKey));
    }
    if (e.key === "Escape" && !e.isComposing) {
      e.preventDefault();
      e.stopPropagation();
      closeBubble();
    }
  });
  return [
    el("form", { class: "pin-form", onsubmit: (e) => e.preventDefault() },
      el("label", { title: `${d.segment} · ${T.frame} ${d.frame}` }, name),
      ta,
      iconButton("x", T.closeComment, X_ICON, () => closeBubble()),
      shell.on ? el("button", { type: "button", class: "keep", onclick: () => sendDraft(false) }, T.addPending, el("kbd", {}, KEY.pend)) : null,
      iconButton("up", T.sendComment, UP_ICON, () => sendDraft())),
    need,
  ];
}

let bubbleTold = false;
function renderBubble() {
  const had = R.bubble?.contains(document.activeElement) ? document.activeElement : null;
  const focused = had ? [had.dataset.key, had.selectionStart, had.selectionEnd] : null;
  R.bubble?.remove();
  R.bubble = null;
  const s = bubbleSubject();
  if (EMBED && Boolean(s) !== bubbleTold) {
    bubbleTold = Boolean(s);
    tell("bubble", { open: bubbleTold });
  }
  tellShell();
  if (!s || !R.stage) return;
  let kids;
  if (EMBED && s.draft) kids = embedForm(s.draft);
  else if (s.draft) {
    const go = (how) =>
      submitBox("new", how, async (text, send) => {
        const d = S.draft;
        S.draft = null;
        try {
          await post({ op: "new", send, text, anchor: draftAnchor(d) });
        } catch (e) {
          S.draft = d;
          throw e;
        }
      });
    kids = [
      el("div", { class: "head" }, chip("pending", T.newOne), s.draft.element ? el("span", { class: "small dim" }, `${T.element}: ${s.draft.element.id}`) : null, el("span", { class: "grow" }), el("button", { class: "link close", title: `${T.close} (esc)`, onclick: closeBubble }, "×")),
      el("div", { style: "margin-top:6px" }, box("new", T.write, 3, go)),
      el("div", { class: "row", style: "margin-top:6px" }, el("span", { class: "grow" }), ...boxButtons(go)),
      S.commenting ? el("div", { class: "small dim", style: "margin-top:6px" }, T.nextHint) : null,
    ];
  } else kids = [threadView(s.thread, true)];
  const b = el("div", { class: "bubble" + (EMBED && s.draft ? " pin-bubble" : ""), onpointerdown: (e) => e.stopPropagation(), ondblclick: (e) => e.stopPropagation() }, ...kids);
  b.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || S.editing) return;
    e.preventDefault();
    e.stopPropagation();
    closeBubble();
  });
  R.bubble = b;
  R.stage.append(b);
  if (EMBED && s.draft) growBox(b.querySelector("textarea"));
  placeBubble();
  if (focused) {
    const again = b.querySelector(`textarea[data-key="${CSS.escape(focused[0] ?? "")}"]`);
    if (again) {
      again.focus();
      again.setSelectionRange(focused[1], focused[2]);
    }
  }
}

/** Puts the bubble beside its place on the picture (a sheet along the bottom on a phone). */
function placeBubble() {
  const b = R.bubble;
  const s = bubbleSubject();
  if (!b || !s) return;
  if (matchMedia("(max-width: 699px)").matches) {
    b.style.left = b.style.top = b.style.maxHeight = "";
    return;
  }
  const [x, y, w, h] = s.draft ? s.draft.rect : s.thread.anchor.rect;
  const W = R.stage.clientWidth;
  const H = R.stage.clientHeight;
  b.style.maxHeight = `${Math.max(120, H - 8)}px`;
  const bw = b.offsetWidth;
  const bh = b.offsetHeight;
  if (shell.beside) {
    const at = shell.beside({ left: x * scale, top: y * scale, right: (x + w) * scale, bottom: (y + h) * scale }, { left: 0, top: 0, right: W, bottom: H }, bw, bh);
    return void Object.assign(b.style, { left: `${at.left}px`, top: `${at.top}px` });
  }
  let left = (x + w) * scale + 14;
  if (left + bw > W - 4) left = x * scale - bw - 14;
  left = Math.max(4, Math.min(left, W - bw - 4));
  const top = Math.max(4, Math.min(y * scale, H - bh - 4));
  Object.assign(b.style, { left: `${left}px`, top: `${top}px` });
}

function renderPins() {
  if (!R.pins) return;
  const spot = ([x, y, w, h], cls) => el("div", { class: cls, style: `left:${x * scale}px;top:${y * scale}px;width:${w * scale}px;height:${h * scale}px` });
  const here = S.threads.filter((t) => t.anchor?.kind === "picture" && t.anchor.segment === S.cur && t.anchor.rect && !(shell.on && t.resolved));
  R.pins.replaceChildren(
    // The place in hand, and where the agent works now.
    ...(S.draft && S.draft.segment === S.cur ? [spot(S.draft.rect, "area")] : []),
    ...here.filter(working).map((t) => spot(t.anchor.rect, "area working")),
    ...here.map((t) => {
      const [x, y, w] = t.anchor.rect;
      const busy = working(t);
      const look = t.resolved ? " done" : busy ? " working" : ({ pending: " pending", answered: " replied", ...(shell.on ? { taken: " taken" } : {}) }[stateOf(t)] ?? "");
      const step = busy && t.steps?.length && !bubbleOn(t.id) ? el("span", { class: "pin-step" }, t.steps[t.steps.length - 1].text) : null;
      return el("div", { class: "pin" + look + (t.id === S.active ? " on" : ""), style: `left:${(x + w) * scale}px;top:${y * scale}px`, title: t.messages[0]?.text ?? "", onclick: () => openThread(t.id) }, t.n, step);
    }),
  );
}

// ---- under the stage: frame, voice, element, line ----

function renderUnder() {
  const seg = segById(S.cur);
  tellShell();
  if (!seg) return R.under.replaceChildren();
  if (S.play) {
    if (shell.on) holdPlaying();
    return R.under.replaceChildren(...playerUnder(seg));
  }
  const range = el("input", { type: "range", min: seg.start, max: seg.end - 1, value: S.frame });
  const label = el("span", { class: "small dim" }, `${T.frame} ${S.frame}  (${(S.frame / S.p.fps).toFixed(2)}s)`);
  range.addEventListener("input", () => (label.textContent = `${T.frame} ${range.value}  (${(range.value / S.p.fps).toFixed(2)}s)`));
  range.addEventListener("change", () => {
    S.frame = Number(range.value);
    S.sel = null;
    renderStage();
  });
  const audio = seg.audio ? el("audio", { src: fileUrl(seg.audio, S.p.audio[seg.id]), preload: "none" }) : null;
  const kids = [
    el("div", { class: "row scrub" }, el("strong", {}, seg.id), range, label, shell.on ? null : el("button", { onclick: () => (viewing() ? askVersion(S.frame, seg.id, viewing()) : ask([S.frame])) }, T.rerender)),
    versionsRow(seg),
    el("div", { class: "row" },
      audio ? el("button", { onclick: () => (audio.paused ? audio.play() : (audio.pause(), (audio.currentTime = 0))) }, "▶ ", T.play, el("kbd", {}, "Space")) : null, audio,
      // In a shell, what else can be done to the segment is in its right column (shellSelected).
      ...(shell.on ? [] : [
        audio ? el("button", { title: T.aroundTip, onclick: () => playAround(seg) }, "⇆ ", T.around, el("kbd", {}, "L")) : null,
        S.p.video ? el("button", { onclick: () => startPlay("video", seg.start, seg) }, T.inVideo) : null,
        el("button", { class: S.rec.on ? "on" : null, onclick: () => recEnable(!S.rec.on) }, "🎙 ", T.rec),
        el("span", { class: "small dim" }, T.drag),
      ])),
  ];
  if (S.rec.on) {
    R.rec = el("div", { class: "rec" });
    kids.push(R.rec);
    renderRec(seg);
  } else R.rec = null;
  if (S.sel && !shell.on) {
    const m = moveOf(S.sel);
    const n = S.p.segments.filter((s) => (stillOf(s.frame)?.boxes ?? []).some((b) => b.id === S.sel)).length;
    const field = (k, step) => {
      const i = el("input", { type: "number", step, value: k === "s" ? m.s : Math.round(m[k]) });
      i.addEventListener("change", () => saveMove(S.sel, { ...moveOf(S.sel), [k]: Number(i.value) || (k === "s" ? 1 : 0) }));
      return el("label", { class: "small" }, `${k} `, i);
    };
    kids.push(el("div", { class: "inspector row" }, el("strong", {}, S.sel), field("dx", 1), field("dy", 1), field("s", 0.05), el("button", { onclick: () => api(`/api/move?id=${S.id}`, { element: S.sel, reset: true, frame: S.frame }).then((v) => ((S.p.layout = v.layout), renderUnder())) }, T.reset), n > 1 ? el("span", { class: "small dim" }, T.shared(n)) : null));
  }
  const draft = S.drafts[seg.id];
  const ta = el("textarea", { rows: 2 });
  ta.value = draft ?? seg.text;
  const note = el("input", { placeholder: T.lineNote, style: "flex:1;min-width:160px" });
  const box = el("div", { class: "lineedit" + (draft !== undefined ? " changed" : "") });
  const sendBtn = el("button", { class: "primary", disabled: draft === undefined }, T.sendLine);
  const revert = el("button", { disabled: draft === undefined }, T.revert);
  ta.addEventListener("input", () => {
    if (ta.value === seg.text) delete S.drafts[seg.id];
    else S.drafts[seg.id] = ta.value;
    const changed = S.drafts[seg.id] !== undefined;
    box.classList.toggle("changed", changed);
    sendBtn.disabled = !changed;
    revert.disabled = !changed;
  });
  ta.addEventListener("change", renderSegs);
  revert.onclick = () => {
    delete S.drafts[seg.id];
    renderUnder();
    renderSegs();
  };
  sendBtn.onclick = async () => {
    const anchor = { segment: seg.id, frame: S.frame, kind: "line", line: { from: seg.text, to: ta.value } };
    await api(`/api/comments?id=${S.id}`, { op: "new", send: true, text: note.value, anchor });
    told([sentItem(anchor, note.value)]);
    delete S.drafts[seg.id];
    renderUnder();
    renderSegs();
    loadComments();
  };
  box.append(el("div", { class: "small dim" }, T.line, draft !== undefined ? ` · ${T.lineChanged}` : ""), ta, el("div", { class: "row", style: "margin-top:6px" }, note, revert, sendBtn));
  kids.push(box);
  R.under.replaceChildren(...kids.filter(Boolean));
  R.audio = audio;
}

// ---- my own voice: hold to record; the takes' waveforms under the current voice, on one time scale ----

S.trim = null; // {seg, take, a, b}: the take whose start and end are being set, in seconds of the whole recording
S.rec = { on: false, ctx: null, stream: null, node: null, pre: [], preLen: 0, chunks: null, len: 0, seg: null, saving: false, msg: "" };
const waves = new Map(); // url → Promise<{data, sr, dur} | null>
function waveOf(url) {
  if (!waves.has(url))
    waves.set(url, fetch(url).then((r) => r.arrayBuffer()).then((b) => new OfflineAudioContext(1, 1, 48000).decodeAudioData(b)).then((a) => ({ data: a.getChannelData(0), sr: a.sampleRate, dur: a.duration })).catch(() => null));
  return waves.get(url);
}
const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

/** One waveform on `c`; its width is `span` seconds, so rows drawn with the same span line up. */
function drawWave(c, w, span, color, at = null) {
  const dpr = devicePixelRatio || 1;
  const W = c.clientWidth || 600;
  const H = c.clientHeight || 56;
  c.width = Math.round(W * dpr);
  c.height = Math.round(H * dpr);
  const g = c.getContext("2d");
  g.scale(dpr, dpr);
  g.fillStyle = cssVar("--line");
  for (let s = 1; s < span; s++) g.fillRect(Math.round((s / span) * W), 0, 1, H);
  g.fillRect(0, Math.round(H / 2), W, 1);
  if (!w || !span) return;
  const px = Math.max(1, Math.min(W, Math.round((w.dur / span) * W)));
  const per = w.data.length / px;
  g.fillStyle = color;
  for (let x = 0; x < px; x++) {
    let lo = 0;
    let hi = 0;
    const end = Math.min(w.data.length, Math.floor((x + 1) * per));
    for (let i = Math.floor(x * per); i < end; i++) {
      const v = w.data[i];
      if (v < lo) lo = v;
      else if (v > hi) hi = v;
    }
    g.fillRect(x, H / 2 - (hi * H) / 2, 1, Math.max(1, ((hi - lo) * H) / 2));
  }
  if (at !== null) {
    g.fillStyle = cssVar("--pin");
    g.fillRect(Math.round((at / span) * W), 0, 2, H);
  }
}

// The panel: the current voice, the take being recorded, the kept takes (newest first), and the hold button.
function renderRec(seg = segById(S.cur)) {
  if (!R.rec || !seg) return;
  const r = S.rec;
  const takes = S.p.recordings?.[seg.id] ?? [];
  const rows = [];
  rows.push({ key: "now", label: T.recNow, url: seg.audio ? fileUrl(seg.audio, S.p.audio[seg.id]) : null, color: cssVar("--sel") });
  if (r.chunks && r.seg === seg.id) rows.push({ key: "live", label: T.recNew, live: true, color: cssVar("--bad") });
  takes.forEach((t, i) => {
    const trimming = S.trim?.seg === seg.id && S.trim.take === t.id;
    rows.push({ key: t.id, label: `${T.recTake} ${takes.length - i}`, url: trimming && t.full ? fileUrl(t.full.file, t.full.v) : fileUrl(t.file, t.v), color: cssVar("--accent"), take: t, trim: trimming });
  });
  R.recRows = rows;
  const hold = el("button", { class: "rechold" + (r.chunks ? " live" : ""), disabled: !r.ctx || r.saving }, r.chunks ? `● ${T.recRelease}` : `● ${T.recHold}`, el("kbd", {}, "R"));
  hold.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    recStart();
    const up = () => (removeEventListener("pointerup", up), removeEventListener("pointercancel", up), recStop());
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
  });
  R.rec.replaceChildren(
    el("div", { class: "small dim" }, T.recHint),
    ...rows.map((row) => {
      row.canvas = el("canvas", { title: row.live ? null : "▶" });
      row.info = el("div", { class: "small dim" });
      const t = row.take;
      if (row.trim) return trimRow(seg, row);
      const acts = row.live ? [] : [el("button", { onclick: () => playRow(row) }, "▶"), el("button", { title: T.aroundTip, onclick: () => playAround(seg, t ? row.url : null, row.label) }, "⇆")];
      if (t) acts.push(t.sent ? el("span", { class: "small dim" }, T.recUsed) : el("button", { class: "primary", onclick: () => useTake(seg, t) }, T.recUse), el("button", { title: T.recTrim, onclick: () => startTrim(seg, t) }, "✂"), el("button", { onclick: () => dropTake(seg, t) }, T.recDrop));
      row.canvas.addEventListener("click", (e) => {
        if (row.live || !row.wave) return;
        const b = row.canvas.getBoundingClientRect();
        playRow(row, ((e.clientX - b.left) / b.width) * R.recSpan);
      });
      return el("div", { class: "recrow" + (row.live ? " live" : "") }, el("div", {}, el("div", {}, row.label), row.info), row.canvas, el("div", { class: "row", style: "gap:4px" }, acts));
    }),
    el("div", { class: "row" }, hold, r.msg ? el("span", { class: "small" + (/[:：]/.test(r.msg) ? " err" : "") }, r.msg) : null, !r.ctx && !r.msg ? el("span", { class: "small dim" }, T.recMicWait) : null),
  );
  // Draw when every waveform is in: they share the longest one's length.
  Promise.all(rows.map((row) => (row.url ? waveOf(row.url) : null))).then((ws) => {
    if (R.recRows !== rows) return;
    rows.forEach((row, i) => (row.wave = ws[i]));
    drawRows();
  });
}

function drawRows(liveWave = null) {
  const rows = R.recRows ?? [];
  const now = rows[0]?.wave?.dur ?? 0;
  const span = Math.max(1, Math.ceil(Math.max(...rows.map((row) => (row.trim ? 0 : row.live ? liveWave?.dur ?? 0 : row.wave?.dur ?? 0))) * 2) / 2);
  R.recSpan = span;
  for (const row of rows) {
    if (row.trim) {
      drawTrim(row);
      continue;
    }
    const w = row.live ? liveWave : row.wave;
    drawWave(row.canvas, w, span, row.color, playing?.row === row ? playing.audio.currentTime : null);
    if (w) row.info.textContent = `${w.dur.toFixed(2)} s` + (row.key !== "now" && now ? ` · ${T.recDiff(w.dur - now)}` : "");
  }
}

let playing = null; // {audio, row}
function playRow(row, from = 0, until = null) {
  const again = playing?.row === row && (from === 0 || row.trim);
  if (playing) {
    playing.audio.pause();
    playing = null;
    drawRows();
  }
  if (again || !row.url) return;
  const a = new Audio(row.url);
  playing = { audio: a, row };
  a.addEventListener("loadedmetadata", () => ((a.currentTime = from), a.play().catch(() => {})), { once: true });
  a.addEventListener("ended", () => playing?.audio === a && ((playing = null), drawRows()));
  const tick = () => {
    if (playing?.audio !== a || !row.canvas.isConnected) return;
    if (until !== null && a.currentTime >= until) {
      a.pause();
      playing = null;
      return drawRows();
    }
    row.trim ? drawTrim(row) : drawWave(row.canvas, row.wave, R.recSpan, row.color, a.currentTime);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// ---- the segment with its neighbours: the one before, this one (its voice or a take), the one after ----

let chain = null; // {audio, timer, stopped}
function stopAround() {
  if (!chain) return false;
  chain.stopped = true;
  chain.audio?.pause();
  clearTimeout(chain.timer);
  chain.done?.();
  chain = null;
  return true;
}

/** `url`: what to play for this segment (a take); null: its voice. Pressed again while playing: stops. */
async function playAround(seg, url = null, label = null) {
  if (stopAround()) return;
  if (playing) playRow(playing.row);
  R.audio?.pause();
  const i = S.p.segments.indexOf(seg);
  const voice = (s) => (s?.audio ? fileUrl(s.audio, S.p.audio[s.id]) : null);
  // The pause after a segment in the video: its length less its voice's.
  const pause = async (s) => {
    const w = voice(s) ? await waveOf(voice(s)) : null;
    return w ? Math.max(0, (s.end - s.start) / S.p.fps - w.dur) : 0;
  };
  const prev = S.p.segments[i - 1];
  const next = S.p.segments[i + 1];
  const steps = [];
  if (voice(prev)) steps.push({ url: voice(prev), after: await pause(prev), name: prev.id });
  steps.push({ url: url ?? voice(seg), after: await pause(seg), name: label ?? T.aroundThis });
  if (voice(next)) steps.push({ url: voice(next), after: 0, name: next.id });
  const me = (chain = { audio: null, timer: null, stopped: false });
  say(T.aroundNow(steps.map((x) => x.name).join(" → ")));
  for (const st of steps) {
    if (me.stopped || !st.url) continue;
    await new Promise((done) => {
      me.done = done;
      me.audio = new Audio(st.url);
      me.audio.addEventListener("ended", done, { once: true });
      me.audio.addEventListener("error", done, { once: true });
      me.audio.play().catch(done);
    });
    if (me.stopped) return;
    await new Promise((done) => ((me.done = done), (me.timer = setTimeout(done, st.after * 1000))));
  }
  if (chain === me) chain = null;
}

// ---- trimming a take: two lines on the whole recording, the grey parts cut ----

function startTrim(seg, t) {
  if (playing) playRow(playing.row);
  const dur = t.full ? null : t.seconds;
  S.trim = { seg: seg.id, take: t.id, a: t.trim?.[0] ?? 0, b: t.trim?.[1] ?? dur ?? 0 };
  renderRec(seg);
}

function trimRow(seg, row) {
  const tr = S.trim;
  const c = row.canvas;
  c.classList.add("trim");
  let drag = null;
  const at = (e) => {
    const b = c.getBoundingClientRect();
    return Math.max(0, Math.min(row.wave?.dur ?? 0, ((e.clientX - b.left) / b.width) * (row.wave?.dur ?? 0)));
  };
  c.addEventListener("pointerdown", (e) => {
    if (!row.wave) return;
    const x = at(e);
    drag = Math.abs(x - tr.a) <= Math.abs(x - tr.b) ? "a" : "b";
    c.setPointerCapture(e.pointerId);
    move(e);
  });
  const move = (e) => {
    if (!drag) return;
    const x = at(e);
    if (drag === "a") tr.a = Math.min(x, tr.b - 0.1);
    else tr.b = Math.max(x, tr.a + 0.1);
    tr.a = Math.max(0, tr.a);
    drawTrim(row);
  };
  c.addEventListener("pointermove", move);
  c.addEventListener("pointerup", () => (drag = null));
  c.addEventListener("pointercancel", () => (drag = null));
  const save = async () => {
    const v = await api(`/api/recording/trim?id=${S.id}`, { segment: seg.id, take: row.take.id, start: tr.a, end: tr.b });
    S.p.recordings = v.recordings;
    S.trim = null;
    const t = v.recordings[seg.id]?.find((x) => x.id === row.take.id);
    S.rec.msg = t ? T.recTrimmed(t.seconds.toFixed(2)) : "";
    renderRec(seg);
  };
  return el("div", { class: "recrow trimming" },
    el("div", {}, el("div", {}, row.label, " ✂"), row.info),
    c,
    el("div", { class: "row", style: "gap:4px" },
      el("button", { onclick: () => playRow(row, tr.a, tr.b) }, "▶"),
      el("button", { class: "primary", onclick: save }, T.recTrimSave),
      el("button", { onclick: () => ((tr.a = 0), (tr.b = row.wave?.dur ?? tr.b), drawTrim(row)) }, T.recTrimAll),
      el("button", { onclick: () => ((S.trim = null), renderRec(seg)) }, T.recTrimCancel)),
    el("div", { class: "small dim", style: "grid-column:1 / -1" }, T.recTrimHint));
}

/** The whole recording on its own scale, the parts cut greyed, the two lines, and where it is playing. */
function drawTrim(row) {
  const tr = S.trim;
  const w = row.wave;
  if (!tr || !w) return;
  if (!tr.b) tr.b = w.dur;
  tr.b = Math.min(tr.b, w.dur);
  const c = row.canvas;
  drawWave(c, w, w.dur, row.color, playing?.row === row ? playing.audio.currentTime : null);
  const g = c.getContext("2d");
  const W = c.clientWidth || 600;
  const H = c.clientHeight || 56;
  const xa = (tr.a / w.dur) * W;
  const xb = (tr.b / w.dur) * W;
  g.fillStyle = "rgba(128,128,128,0.55)";
  g.fillRect(0, 0, xa, H);
  g.fillRect(xb, 0, W - xb, H);
  g.fillStyle = cssVar("--sel");
  for (const x of [xa, xb]) {
    g.fillRect(Math.round(x) - 1, 0, 3, H);
    g.fillRect(Math.round(x) - 5, 0, 11, 6);
    g.fillRect(Math.round(x) - 5, H - 6, 11, 6);
  }
  row.info.textContent = T.recTrimInfo(tr.a, tr.b);
}

async function recEnable(on) {
  const r = S.rec;
  if (!on) {
    r.chunks = null;
    r.stream?.getTracks().forEach((t) => t.stop());
    r.ctx?.close();
    Object.assign(r, { on: false, ctx: null, stream: null, node: null, pre: [], preLen: 0, msg: "" });
    return renderUnder();
  }
  Object.assign(r, { on: true, msg: "" });
  renderUnder();
  try {
    // Raw: no echo cancelling, noise suppression or level riding, so the take sounds like the voice.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    const ctx = new AudioContext();
    await ctx.audioWorklet.addModule("/rec-worklet.js");
    const node = new AudioWorkletNode(ctx, "tome-tap");
    const mute = ctx.createGain();
    mute.gain.value = 0;
    ctx.createMediaStreamSource(stream).connect(node);
    node.connect(mute).connect(ctx.destination);
    node.port.onmessage = (e) => onSamples(e.data);
    if (!r.on) return stream.getTracks().forEach((t) => t.stop()), ctx.close();
    Object.assign(r, { stream, ctx, node });
  } catch (e) {
    Object.assign(r, { on: true, msg: T.recNoMic + (e?.message ?? e) });
  }
  renderRec();
}

// Keeps the last 0.3 s before the button is pressed, so the first sound is not cut.
function onSamples(block) {
  const r = S.rec;
  if (r.chunks) {
    r.chunks.push(block);
    r.len += block.length;
    return;
  }
  r.pre.push(block);
  r.preLen += block.length;
  while (r.pre.length > 1 && r.preLen - r.pre[0].length > r.ctx.sampleRate * 0.3) r.preLen -= r.pre.shift().length;
}

function recStart() {
  const r = S.rec;
  if (!r.ctx || r.chunks || r.saving || S.play) return;
  r.ctx.resume();
  stopAround();
  if (playing) playRow(playing.row);
  Object.assign(r, { chunks: r.pre, len: r.preLen, pre: [], preLen: 0, seg: S.cur, msg: "" });
  renderRec();
  const live = () => {
    if (!r.chunks) return;
    drawRows({ data: joined(r.chunks, r.len), sr: r.ctx.sampleRate, dur: r.len / r.ctx.sampleRate });
    setTimeout(live, 80);
  };
  live();
}

async function recStop() {
  const r = S.rec;
  if (!r.chunks) return;
  const x = joined(r.chunks, r.len);
  const seg = r.seg;
  r.chunks = null;
  const sr = r.ctx.sampleRate;
  const cut = trimSilence(x, sr);
  if (!cut || x.length / sr > 290) {
    r.msg = T.recSilent;
    return renderRec();
  }
  Object.assign(r, { saving: true, msg: T.recSaving });
  renderRec();
  try {
    // The whole recording goes up; the quiet before and after is cut there, so a trim can take it back.
    const res = await fetch(`/api/recording?id=${S.id}&segment=${encodeURIComponent(seg)}&start=${cut[0] / sr}&end=${cut[1] / sr}`, { method: "POST", headers: { "x-tome-video": "1", "content-type": "audio/wav" }, body: toWav(x, sr) });
    const v = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(v.detail || `HTTP ${res.status}`);
    S.p.recordings = { ...S.p.recordings, [seg]: [v.take, ...(S.p.recordings?.[seg] ?? []).filter((t) => t.id !== v.take.id)] };
    r.msg = T.recSaved(v.take.seconds.toFixed(2));
  } catch (e) {
    r.msg = `HTTP: ${e.message}`;
  }
  r.saving = false;
  renderRec();
}

function joined(chunks, len) {
  const x = new Float32Array(len);
  let at = 0;
  for (const c of chunks) x.set(c, (at += c.length) - c.length);
  return x;
}

// Where the voice starts and ends, in samples (10 ms windows against the take's own noise floor); null when no voice.
function trimSilence(x, sr) {
  const w = Math.round(sr * 0.01);
  const n = Math.floor(x.length / w);
  if (n < 20) return null;
  const e = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = i * w; j < (i + 1) * w; j++) s += x[j] * x[j];
    e[i] = Math.sqrt(s / w);
  }
  const sorted = Float32Array.from(e).sort();
  const th = Math.max(0.003, sorted[Math.floor(n * 0.1)] * 3, sorted[n - 1] * 0.05);
  const a = e.findIndex((v) => v > th);
  let b = n - 1;
  while (b > 0 && e[b] <= th) b--;
  if (a < 0 || b - a < 15) return null;
  return [Math.max(0, a * w - Math.round(0.06 * sr)), Math.min(x.length, (b + 1) * w + Math.round(0.12 * sr))];
}

function toWav(x, sr) {
  const b = new DataView(new ArrayBuffer(44 + x.length * 2));
  const str = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  b.setUint32(4, 36 + x.length * 2, true);
  str(8, "WAVEfmt ");
  b.setUint32(16, 16, true);
  b.setUint16(20, 1, true);
  b.setUint16(22, 1, true);
  b.setUint32(24, sr, true);
  b.setUint32(28, sr * 2, true);
  b.setUint16(32, 2, true);
  b.setUint16(34, 16, true);
  str(36, "data");
  b.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 0x7fff, true);
  return b.buffer;
}

async function useTake(seg, t) {
  const v = await api(`/api/recording/use?id=${S.id}`, { segment: seg.id, take: t.id, frame: S.frame });
  told([sentItem({ segment: seg.id, kind: "recording", recording: { file: t.file } }, "")]);
  S.p.recordings = v.recordings;
  S.rec.msg = "";
  say(T.recSentMsg);
  loadComments();
  renderRec();
}

async function dropTake(seg, t) {
  const v = await api(`/api/recording/drop?id=${S.id}`, { segment: seg.id, take: t.id });
  S.p.recordings = v.recordings;
  S.rec.msg = "";
  if (playing?.row.take?.id === t.id) playRow(playing.row);
  renderRec();
}

// ---- versions of a segment: side by side, one looked at large, one chosen ----

function showVersion(id) {
  if (shell.on) S.held = S.cur;
  const e = versionsOf(S.cur);
  S.view = !e || id === e.chosen ? null : id;
  S.sel = null;
  renderStage();
  renderUnder();
}

function versionsRow(seg) {
  if (!S.p.versionsOn) return null;
  const e = versionsOf(seg.id);
  const cur = viewing() ?? e?.chosen;
  const cards = (e?.list ?? []).map((v) => {
    const key = v.id === e.chosen ? String(seg.frame) : `${seg.frame}~${seg.id}~${v.id}`;
    const st = S.p.stills[key];
    if ((!st || st.old) && !S.p.busy.includes(key) && !S.asked.has(`${key}:${st?.at ?? ""}`)) {
      S.asked.add(`${key}:${st?.at ?? ""}`);
      v.id === e.chosen ? ask([seg.frame]) : askVersion(seg.frame, seg.id, v.id);
    }
    return el("div", { class: "ver" + (v.id === cur ? " on" : ""), onclick: () => showVersion(v.id) },
      st?.file ? el("img", { class: st.old ? "old" : "", src: `/f/${S.id}/${S.p.stillsRel}/${st.file}?v=${st.v}`, alt: "", draggable: "false" }) : el("div", { class: "ph" }),
      el("div", { class: "vl" }, el("strong", {}, v.id), " ", v.label, v.id === e.chosen ? el("span", { class: "tag" }, T.inUse) : null),
      v.note ? el("div", { class: "small dim" }, v.note) : null,
      v.line && v.line !== seg.text ? el("div", { class: "small" }, T.verLine, v.line) : null);
  });
  const want = el("input", { placeholder: T.newVerHint, style: "flex:1;min-width:200px" });
  const send = async () => {
    const anchor = { segment: seg.id, frame: S.frame, kind: "version", version: viewing() };
    await api(`/api/comments?id=${S.id}`, { op: "new", send: true, text: want.value, anchor });
    told([sentItem(anchor, want.value)]);
    want.value = "";
    say(T.newVerSent);
    loadComments();
  };
  want.addEventListener("keydown", (ev) => ev.key === "Enter" && !ev.isComposing && send());
  const actions = el("div", { class: "row", style: "margin-top:8px" }, want, el("button", { onclick: send }, T.newVer));
  const v = viewing() ? e.list.find((x) => x.id === viewing()) : null;
  if (v?.audio) {
    const a = el("audio", { src: fileUrl(v.audio, S.p.audio[`${seg.id}~${v.id}`]), preload: "none" });
    actions.prepend(el("button", { onclick: () => (a.paused ? a.play() : (a.pause(), (a.currentTime = 0))) }, "▶ ", T.playVer), a);
  }
  if (v)
    actions.prepend(el("button", { class: "primary", onclick: async () => {
      const r = await api(`/api/version?id=${S.id}`, { segment: seg.id, chosen: v.id, frame: S.frame });
      S.p.versions = r.versions;
      S.view = null;
      say(r.sent ? T.chosenLine(v.id) : T.chosenMsg(v.id));
      if (r.sent) told([sentItem({ segment: seg.id, kind: "line", line: { from: seg.text, to: v.line ?? "" } }, "")]);
      if (r.sent) loadComments();
      renderStage();
      renderUnder();
      renderSegs();
    } }, T.useVer(v.id), el("kbd", {}, "Enter")));
  return el("div", { class: "versions" }, el("div", { class: "small dim" }, T.versions, e ? ` · ${T.verN(e.list.length)}` : "", e ? el("kbd", {}, "V") : null), cards.length ? el("div", { class: "vers" }, cards) : null, actions);
}

// ---- play: the made video, or each segment's still with its voice, the list following along ----

const lastEnd = () => S.p.segments[S.p.segments.length - 1]?.end ?? 0;
const segAt = (frame) => S.p.segments.findLast((s) => s.start <= frame) ?? S.p.segments[0];
const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
// The video when it is newer than every change, else the stills with their voices.
const playMode = () => (S.p.video && !S.p.video.old ? "video" : "stills");

/** Plays from `frame`; `only` (a segment): stops at its end. */
function startPlay(mode, frame, only = null) {
  if (S.play) stopPlay(false);
  stopAround();
  if (shell.on && S.draft) void keepDraft();
  if (mode === "video" && !S.p.video) mode = "stills";
  setCommenting(false);
  S.sel = null;
  const P = (S.play = { mode, only, paused: false, at: frame, seg: null, audios: new Map() });
  R.stage.onpointerdown = null;
  R.stage.ondblclick = null;
  if (mode === "video") {
    const v = (P.v = el("video", { src: fileUrl(S.p.video.file, S.p.video.v), controls: true, autoplay: true }));
    v.addEventListener("loadedmetadata", () => (v.currentTime = frame / S.p.fps));
    v.addEventListener("timeupdate", () => onPlayTime(v.currentTime * S.p.fps));
    v.addEventListener("play", () => ((P.paused = false), renderUnder()));
    v.addEventListener("pause", () => ((P.paused = true), renderUnder()));
    R.stage.replaceChildren(v);
  } else {
    P.img = el("img", { class: "still", alt: "", draggable: "false" });
    R.stage.replaceChildren(P.img);
    P.t0 = performance.now() - (frame / S.p.fps) * 1000;
    const tick = () => {
      if (S.play !== P) return;
      if (!P.paused) P.at = ((performance.now() - P.t0) / 1000) * S.p.fps;
      onPlayTime(P.at);
      P.raf = requestAnimationFrame(tick);
    };
    tick();
  }
  onPlayTime(frame);
}

function stopPlay(edit = true) {
  const P = S.play;
  if (!P) return;
  cancelAnimationFrame(P.raf);
  P.v?.pause();
  for (const a of P.audios.values()) a.pause();
  S.play = null;
  if (edit) {
    S.frame = segById(S.cur)?.frame ?? S.frame;
    if (shell.on) S.held = S.cur;
    renderStage();
    renderUnder();
  }
}

function seekPlay(frame) {
  const P = S.play;
  if (P.mode === "video") return (P.v.currentTime = frame / S.p.fps + 0.001);
  P.audio?.pause();
  P.seg = null; // so the segment there starts its voice again
  P.at = frame;
  P.t0 = performance.now() - (frame / S.p.fps) * 1000;
  onPlayTime(frame);
}

function togglePlay() {
  const P = S.play;
  if (P.mode === "video") return P.v.paused ? P.v.play() : P.v.pause();
  if (P.paused) {
    if (P.at >= lastEnd()) return startPlay("stills", 0);
    P.paused = false;
    P.t0 = performance.now() - (P.at / S.p.fps) * 1000;
    if (P.audio && P.audio.currentTime < (P.audio.duration || 0)) P.audio.play().catch(() => {});
  } else {
    P.paused = true;
    P.audio?.pause();
  }
  renderUnder();
}

// A segment's voice, made once per play and loaded ahead.
function voiceOf(seg) {
  const P = S.play;
  if (!seg?.audio) return null;
  if (!P.audios.has(seg.id)) P.audios.set(seg.id, Object.assign(new Audio(fileUrl(seg.audio, S.p.audio[seg.id])), { preload: "auto" }));
  return P.audios.get(seg.id);
}

function onPlayTime(frame) {
  const P = S.play;
  if (!P) return;
  const end = P.only ? P.only.end : lastEnd();
  if (frame >= end && !P.paused) {
    if (P.mode === "video") P.v.pause();
    else {
      P.paused = true;
      P.at = end;
      P.audio?.pause();
      renderUnder();
    }
  }
  const seg = segAt(Math.min(frame, end - 1));
  if (R.playTime) R.playTime.textContent = `${clock(frame / S.p.fps)} / ${clock(lastEnd() / S.p.fps)}`;
  if (R.playRange && document.activeElement !== R.playRange) R.playRange.value = Math.round(frame);
  if (P.seg?.id === seg.id) return;
  P.seg = seg;
  if (P.mode === "stills") {
    const st = stillOf(seg.frame);
    if (st?.file) P.img.src = `/f/${S.id}/${S.p.stillsRel}/${st.file}?v=${st.v}`;
    else ask([seg.frame]);
    P.audio?.pause();
    P.audio = voiceOf(seg);
    if (P.audio && !P.paused) {
      const off = (frame - seg.start) / S.p.fps;
      const go = () => ((P.audio.currentTime = off), P.audio.play().catch(() => {}));
      P.audio.readyState >= 1 ? go() : P.audio.addEventListener("loadedmetadata", go, { once: true });
    }
    const next = S.p.segments[S.p.segments.indexOf(seg) + 1];
    if (next) {
      voiceOf(next);
      const nst = stillOf(next.frame);
      if (nst?.file) new Image().src = `/f/${S.id}/${S.p.stillsRel}/${nst.file}?v=${nst.v}`;
    }
  }
  S.cur = seg.id;
  S.frame = seg.frame;
  addressOf(seg.id);
  renderSegs();
  R.segs.querySelector(`[data-id="${CSS.escape(seg.id)}"]`)?.scrollIntoView({ block: "nearest" });
  renderUnder();
  renderSide();
}

function playerUnder(seg) {
  const P = S.play;
  R.playTime = el("span", { class: "small dim" });
  R.playRange = null;
  const src = (mode, label) => el("button", { class: P.mode === mode ? "on" : null, disabled: mode === "video" && !S.p.video, title: mode === "video" && !S.p.video ? T.noVideo : null, onclick: () => P.mode !== mode && startPlay(mode, P.mode === "video" ? P.v.currentTime * S.p.fps : P.at, P.only) }, label);
  const rows = [
    el("div", { class: "row" },
      el("button", { class: "primary", onclick: togglePlay }, P.paused ? `▶ ${T.resume}` : `❚❚ ${T.pause}`, el("kbd", {}, "Space")),
      el("strong", {}, seg.id), R.playTime,
      el("span", { class: "row", style: "gap:4px" }, src("video", T.srcVideo), src("stills", T.srcStills)),
      el("span", { class: "grow" }),
      // In a shell, its “by segment” does that (and Esc).
      shell.on ? null : el("button", { onclick: () => stopPlay() }, T.stopEdit, el("kbd", {}, "Esc"))),
  ];
  if (P.mode === "stills") {
    R.playRange = el("input", { type: "range", min: 0, max: lastEnd() - 1, value: Math.round(P.at), style: "width:100%" });
    R.playRange.addEventListener("change", () => (seekPlay(Number(R.playRange.value)), R.playRange.blur()));
    rows.push(R.playRange);
  }
  rows.push(el("div", { class: "small dim" }, P.mode === "video" ? (S.p.video.old ? T.videoOld : "") : T.stillsNote));
  rows.push(el("div", { class: "playline" }, S.drafts[seg.id] ?? seg.text));
  const frame = P.mode === "video" ? (P.v?.currentTime ?? 0) * S.p.fps : P.at;
  R.playTime.textContent = `${clock(frame / S.p.fps)} / ${clock(lastEnd() / S.p.fps)}`;
  return rows;
}

function alertLine(msg) {
  R.status.className = "status err";
  R.status.textContent = msg;
}

// ---- the comments panel ----

/** The bar: where the agent is, how many are queued, and Send all with how many are pending. */
function renderReview() {
  if (!R.pill) return;
  const open = S.threads.filter((t) => !t.resolved);
  const queued = open.filter((t) => stateOf(t) === "queued").length;
  const pending = open.filter((t) => stateOf(t) === "pending").length;
  const busy = open.filter(working);
  if (busy.length) {
    // Those the agent took together, and how many of them it answered.
    const last = busy.map((t) => t.taken).sort().pop();
    const group = S.threads.filter((t) => t.taken === last);
    const done = group.filter((t) => t.resolved || stateOf(t) === "answered").length;
    R.pill.className = "agent-pill working";
    R.pill.replaceChildren(el("span", { class: "dot", "aria-hidden": "true" }), T.working, group.length > 1 ? ` · ${done}/${group.length}` : "");
  } else {
    R.pill.className = "agent-pill" + (S.listening ? " on" : queued ? " queued" : "");
    R.pill.replaceChildren(el("span", { class: "dot", "aria-hidden": "true" }), ...(S.listening ? [T.pillOn] : queued ? [el("b", {}, T.pillQueued(queued)), ` · ${T.pillOff}`] : [T.pillOff]));
  }
  tell("counts", { pending, open: open.length });
  R.sendAll.disabled = pending === 0;
  R.sendAll.replaceChildren(T.sendAll, " ", el("span", { class: "n" }, pending), ...(pending ? [el("kbd", {}, KEY.all)] : []));
}

const post = (body) => api(`/api/comments?id=${S.id}`, body);

async function sendAll() {
  if (EMBED) {
    // Embedded: what goes, read fresh (a comment just kept is in it), is what the host hears.
    try {
      const { threads } = await api(`/api/comments?id=${S.id}`);
      const pending = threads.filter((t) => !t.resolved && stateOf(t) === "pending");
      if (pending.length) {
        await post({ op: "send-all" });
        told(pending.map((t) => sentItem(t.anchor, lastOf(t).text)));
      }
    } catch (e) {
      alertLine(e.message);
    }
    return void loadComments();
  }
  if (S.threads.some((t) => !t.resolved && stateOf(t) === "pending")) await post({ op: "send-all" }).catch((e) => alertLine(e.message));
  loadComments();
}

/** A box to write in, kept by `key` while the panel is drawn again; `go(how)`: "send", "pend" or "all". */
function box(key, placeholder, rows, go) {
  const ta = el("textarea", { rows, placeholder, "data-key": key });
  ta.value = S.texts[key] ?? "";
  ta.addEventListener("input", () => (S.texts[key] = ta.value));
  ta.addEventListener("keydown", (e) => {
    const how = keyAction(e);
    if (!how) return;
    e.preventDefault();
    e.stopPropagation();
    go(how);
  });
  return ta;
}
const boxButtons = (go) => [el("button", { onclick: () => go("pend") }, T.addPending, el("kbd", {}, KEY.pend)), el("button", { class: "primary", onclick: () => go("send") }, T.send, el("kbd", {}, KEY.send))];

/** Saves what was written in a box: `make(text, send)` writes it; "all" keeps it, then sends everything pending together. */
async function submitBox(key, how, make) {
  const text = (S.texts[key] ?? "").trim();
  if (!text) return void (how === "all" && sendAll());
  S.texts[key] = "";
  try {
    await make(text, how === "send");
    if (how === "all") await (EMBED ? sendAll() : post({ op: "send-all" }));
  } catch (e) {
    S.texts[key] = text;
    alertLine(e.message);
  }
  loadComments();
}

function startEdit(t) {
  S.editing = t.id;
  S.texts[`edit:${t.id}`] = lastOf(t).text;
  renderSide();
  R.side.querySelector(`textarea[data-key="edit:${t.id}"]`)?.focus();
}
function stopEdit(t) {
  S.editing = null;
  delete S.texts[`edit:${t.id}`];
  renderSide();
}
async function saveEdit(t) {
  const text = (S.texts[`edit:${t.id}`] ?? "").trim();
  try {
    if (text) await post({ op: "edit", id: t.id, text });
    stopEdit(t);
  } catch (e) {
    alertLine(e.message);
  }
  loadComments();
}

/** What the agent did on a thread this round (comment-status), the last one going on while it works. */
function stepsView(t, all) {
  const steps = t.steps ?? [];
  if (!steps.length) return null;
  const busy = working(t);
  const shown = all ? steps : steps.slice(-4);
  return el("ul", { class: "steps" }, shown.map((x, i) => el("li", { class: busy && i === shown.length - 1 ? "now" : null }, el("span", {}, x.text), el("span", { class: "meta" }, hhmm(x.at)))));
}

/** One comment, as its state shows it: in the panel, or in the bubble (`inBubble`) beside its place. */
function threadView(t, inBubble = false) {
  const a = t.anchor;
  const busy = working(t);
  const kind = a?.kind === "recording" ? T.kindRecording : a?.kind === "version" ? T.kindVersion : a?.kind === "line" ? T.kindLine : a?.kind === "text" ? T.kindText : a?.kind === "picture" ? T.kindPicture : a ? T.kindSegment : "";
  const st = t.resolved ? null : stateOf(t);
  const editing = st === "pending" && S.editing === t.id;
  const done = (p) => p.then(loadComments).catch((e) => alertLine(e.message));
  const head = st === "pending" ? [chip("pending", T.stPending)]
    : st === "queued" ? [chip("queued", T.stQueued, CLOCK_ICON)]
    : st === "taken" ? [busy ? chip("working", T.working, DOTS) : chip("got", T.stGot, CHECK_ICON), el("span", { class: "meta" }, hhmm(t.taken))]
    : st === "answered" ? [chip("replied", T.stReplied)] : [];
  let foot;
  if (editing) {
    const key = `edit:${t.id}`;
    const ta = el("textarea", { rows: 3, "data-key": key });
    ta.value = S.texts[key] ?? lastOf(t).text;
    ta.addEventListener("input", () => (S.texts[key] = ta.value));
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Escape") return void (e.stopPropagation(), stopEdit(t));
      if (keyAction(e) !== "send") return;
      e.preventDefault();
      e.stopPropagation();
      saveEdit(t);
    });
    foot = [el("div", { style: "margin-top:6px" }, ta), el("div", { class: "row", style: "margin-top:4px" }, el("span", { class: "grow" }), el("button", { onclick: () => stopEdit(t) }, T.cancel, el("kbd", {}, "esc")), el("button", { class: "primary", onclick: () => saveEdit(t) }, T.save, el("kbd", {}, KEY.send)))];
  } else if (st === "pending") {
    foot = [el("div", { class: "row acts" }, el("button", { class: "link", onclick: () => startEdit(t) }, T.edit), el("button", { class: "link", onclick: () => done(post({ op: "drop", id: t.id })) }, T.del), el("span", { class: "grow" }), el("button", { onclick: () => done(post({ op: "send", id: t.id }).then(() => told([sentItem(t.anchor, lastOf(t).text)]))) }, T.sendOne))];
  } else if (!inBubble && bubbleOn(t.id)) {
    foot = []; // written to in the bubble beside its place
  } else if (st === "taken") {
    // Words for the agent working on it: they go at once, and it hears them at its next step.
    const key = `reply:${t.id}`;
    const go = () => submitBox(key, "send", (text) => post({ op: "say", id: t.id, text, send: true }));
    foot = [el("div", { style: "margin-top:6px" }, box(key, T.addHint, 1, go)), el("div", { class: "row", style: "margin-top:4px" }, el("span", { class: "grow" }), el("button", { class: "primary", onclick: go }, T.add, el("kbd", {}, KEY.send)))];
  } else {
    const key = `reply:${t.id}`;
    const go = (how) => submitBox(key, how, (text, send) => post({ op: "say", id: t.id, text, send }));
    foot = [el("div", { style: "margin-top:6px" }, box(key, T.reply, 1, go)),
      el("div", { class: "row", style: "margin-top:4px" },
        el("button", { class: "link", onclick: () => done(post({ op: "resolve", id: t.id, resolved: !t.resolved })) }, t.resolved ? T.reopen : T.resolve),
        st === "queued" ? el("button", { class: "link", onclick: () => done(post({ op: "unsend", id: t.id })) }, T.withdraw) : null,
        el("span", { class: "grow" }), ...boxButtons(go))];
  }
  const look = busy ? " working" : st === "pending" ? " pending" : st === "answered" ? " replied" : "";
  const said = (m) => el("div", { class: "msg " + m.from }, el("div", { class: "who" }, m.from === "agent" ? "Agent" : "You"), m.text);
  const messages = editing ? t.messages.slice(0, -1) : t.messages;
  // The agent's steps this round come before its answer.
  const words = st === "answered" && t.steps?.length ? [...messages.slice(0, -1).map(said), stepsView(t, inBubble), said(lastOf(t))] : [...messages.map(said), stepsView(t, inBubble)];
  const close = inBubble ? el("button", { class: "link close", title: `${T.close} (esc)`, onclick: closeBubble }, "×") : null;
  return el("div", { class: "thread" + (st ? " " + st : "") + (busy ? " working" : "") + (a?.segment === S.cur ? " here" : "") + (t.resolved ? " resolved" : ""), id: inBubble ? null : `t-${t.id}` },
    el("div", { class: "head" }, el("span", { class: "n" + look }, t.n), a ? el("a", { href: "#", onclick: (e) => (e.preventDefault(), pick(a.segment, true)) }, a.segment) : null, el("span", {}, kind), a?.version ? el("span", {}, `v ${a.version}`) : null, a?.element ? el("span", {}, a.element.id) : null, editing ? el("span", {}, T.editing) : null, el("span", { class: "grow" }), ...head, close),
    a?.kind === "line" ? el("div", { class: "diff" }, el("del", {}, a.line.from), el("br"), el("ins", {}, a.line.to)) : null,
    a?.kind === "text" ? el("div", { class: "diff" }, el("del", {}, a.text.from), el("br"), el("ins", {}, a.text.to)) : null,
    a?.kind === "recording" ? el("div", { class: "diff" }, "🎙 ", a.recording.file, a.recording.seconds ? ` · ${a.recording.seconds} s` : "") : null,
    words,
    ...foot);
}

function renderSide() {
  if (!R.side) return;
  tellShell();
  // What is being typed keeps its place when the panel is drawn again.
  const focused = R.side.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  const caret = focused ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  const goWhole = (how) =>
    submitBox("whole", how, async (text, send) => {
      const anchor = { segment: S.cur, frame: S.frame, kind: "segment", version: viewing() };
      await post({ op: "new", send, text, anchor });
      if (send) told([sentItem(anchor, text)]);
    });
  const open = S.threads.filter((t) => !t.resolved);
  const pending = open.filter((t) => stateOf(t) === "pending").sort(byQueue);
  const queued = open.filter((t) => stateOf(t) === "queued").sort(byQueue);
  // Sent: this segment's first, then the latest talk first.
  const here = (t) => (t.anchor?.segment === S.cur ? 1 : 0);
  const sent = open.filter((t) => ["taken", "answered"].includes(stateOf(t))).sort((a, b) => here(b) - here(a) || cmp(lastOf(b)?.at ?? "", lastOf(a)?.at ?? "") || b.n - a.n);
  const done = S.threads.filter((t) => t.resolved).slice(-5).reverse();
  // The queue in the order it goes out; those sent together in one box.
  const queue = [];
  for (let i = 0; i < queued.length; ) {
    const batch = queued[i].batch;
    let j = i + 1;
    while (batch && j < queued.length && queued[j].batch === batch) j++;
    const group = queued.slice(i, j);
    if (batch && group.length > 1) {
      const back = async () => {
        for (const t of group) await post({ op: "unsend", id: t.id }).catch(() => {});
        loadComments();
      };
      queue.push(el("div", { class: "batch" }, el("div", { class: "batch-head" }, el("span", {}, T.together(group.length, hhmm(group[0].sent))), el("span", { class: "grow" }), el("button", { class: "link", onclick: back }, T.withdrawAll)), group.map(threadView)));
    } else queue.push(...group.map(threadView));
    i = j;
  }
  const sec = (title, n, hint) => el("div", { class: "sec" }, el("b", {}, title), el("span", { class: "n" }, n), hint ? el("span", {}, `· ${hint}`) : null);
  R.side.replaceChildren(
    ...[el("div", { class: "agent-line" + (S.listening ? " on" : "") }, el("span", { class: "dot", "aria-hidden": "true" }), el("span", {}, S.listening ? T.listening : T.notListening)),
    el("div", { style: "margin:8px 0 14px" }, box("whole", T.whole, 2, goWhole), el("div", { class: "row", style: "margin-top:4px" }, el("span", { class: "grow" }), ...boxButtons(goWhole))),
    pending.length ? [sec(T.stPending, pending.length, T.pendingHint(KEY.all)), pending.map(threadView)] : null,
    queued.length ? [sec(T.stQueued, queued.length, T.queuedHint), queue] : null,
    sent.length ? [sec(T.secSent, sent.length), sent.map(threadView)] : null,
    !open.length ? el("p", { class: "dim small" }, EMBED ? T.noCommentsEmbed : T.noComments) : null,
    done.map(threadView),
  ].flat(2).filter(Boolean));
  if (focused) {
    const again = R.side.querySelector(`textarea[data-key="${CSS.escape(focused)}"]`);
    if (again) {
      again.focus();
      again.setSelectionRange(caret[0], caret[1]);
    }
  }
}

// ---- in a shell: what it is told, and what it asks for (docs/EMBED.md, sections 10 and 11) ----

/** Playing on, words are about the whole video; stopped somewhere, or one segment alone, about that segment. */
let playHeld = "";
function holdPlaying() {
  const P = S.play;
  const still = P.paused || P.only;
  const key = still ? `${S.cur}` : "-";
  if (key === playHeld && P.toldHeld) return;
  P.toldHeld = true;
  playHeld = key;
  S.held = still ? S.cur : null;
}

const moveText = (m) => `${Math.round(m?.dx ?? 0)}, ${Math.round(m?.dy ?? 0)}${(m?.s ?? 1) !== 1 ? ` · ×${m.s}` : ""}`;
/** An element is somewhere else than when the person last looked: kept with its old place, so that it can be put back. */
function noteMove(id, before, after) {
  const key = `move:${id}`;
  const was = S.changes[key]?.was ?? { dx: 0, dy: 0, s: 1, ...before };
  // Known from here on: the project read again must not find it a second time.
  if (after) S.moves[id] = { ...after };
  else delete S.moves[id];
  if (moveText(was) === moveText(after)) delete S.changes[key];
  else S.changes[key] = { kind: "move", id, was, before: moveText(was), after: moveText(after), at: new Date().toISOString() };
  tellShell();
}
/** What is another in the project than it was: moves, lines, voices, pictures drawn differently, new segments. */
function noteChanges(old, now) {
  const at = new Date().toISOString();
  for (const id of new Set([...Object.keys(S.moves), ...Object.keys(now.layout)])) if (moveText(S.moves[id]) !== moveText(now.layout[id])) noteMove(id, S.moves[id], now.layout[id]);
  const keep = (key, x) => (S.changes[key] = { at, ...x });
  for (const s of now.segments) {
    const o = old.segments.find((x) => x.id === s.id);
    if (!o) {
      keep(`new:${s.id}`, { kind: "new", id: s.id });
      continue;
    }
    if (o.text !== s.text) {
      const before = S.changes[`line:${s.id}`]?.before ?? o.text;
      if (before === s.text) delete S.changes[`line:${s.id}`];
      else keep(`line:${s.id}`, { kind: "line", id: s.id, before, after: s.text });
    }
    if (s.audio && (o.audio !== s.audio || old.audio[s.id] !== now.audio[s.id])) keep(`voice:${s.id}`, { kind: "voice", id: s.id });
    // The picture itself is another (not only drawn again), and not because an element was moved.
    const a = old.stills[String(o.frame)];
    const b = now.stills[String(s.frame)];
    const moves = (st) => JSON.stringify(Object.entries(st.drawn ?? {}).filter(([, m]) => moveText(m) !== moveText(null)).sort());
    if (a?.sum && b?.sum && a.sum !== b.sum && moves(a) === moves(b)) keep(`picture:${s.id}`, { kind: "picture", id: s.id });
  }
}

/** What is pointed at on the picture: the place in hand, else the element chosen by moving it. */
function pointed() {
  if (S.play) return null;
  if (S.draft) return S.draft;
  const b = S.sel ? curStill()?.boxes.find((x) => x.id === S.sel) : null;
  return b ? { rect: [b.x, b.y, b.w, b.h], element: { id: b.id, box: [b.x, b.y, b.w, b.h] }, segment: S.cur, frame: S.frame, version: viewing() } : null;
}

function shellSelected() {
  const d = pointed();
  const seg = segById(d?.segment ?? S.held);
  const field = (label, value, mono = false) => ({ type: "field", label, value: String(value), mono });
  const button = (id, label, more = {}) => ({ type: "button", id, label, ...more });
  const seconds = (frames) => (frames / S.p.fps).toFixed(1);
  const sections = [];
  if (d) {
    const items = [field(T.place, d.rect.slice(0, 2).join(", ")), field(T.size, d.rect.slice(2).join(" × "))];
    if (d.element) {
      const m = moveOf(d.element.id);
      const n = S.p.segments.filter((s) => (stillOf(s.frame)?.boxes ?? []).some((b) => b.id === d.element.id)).length;
      // Its own place is 0; as far each way as it needs.
      const far = (v) => Math.max(400, Math.ceil(Math.abs(v) / 400) * 400);
      const slide = (k, label) => ({ type: "slider", id: `move:${k}`, label, value: Math.round(m[k]), min: -far(m[k]), max: far(m[k]), step: 1, unit: "px" });
      items.push(slide("dx", T.moveX), slide("dy", T.moveY), { type: "slider", id: "move:s", label: T.moveS, value: m.s, min: 0.1, max: Math.max(3, Math.ceil(m.s)), step: 0.05, unit: "×" });
      if (n > 1) items.push({ type: "text", tone: "dim", text: T.shared(n) });
      items.push(button("move:reset", T.reset, { disabled: moveText(m) === moveText(null) }));
    }
    sections.push({ title: placeName(d), note: `${T.frame} ${d.frame}`, items });
  }
  if (seg) {
    const e = versionsOf(seg.id);
    const now = e?.list.find((v) => v.id === (viewing() ?? e.chosen));
    const busy = S.p.busy.includes(stillKey());
    sections.push({
      title: seg.id,
      note: `${S.p.segments.indexOf(seg) + 1} / ${S.p.segments.length}`,
      items: [
        field(T.length, T.sec(seconds(seg.end - seg.start))),
        ...(seg.group || seg.groupTitle ? [field(T.group, [seg.group, seg.groupTitle].filter(Boolean).join("  "))] : []),
        ...(now ? [field(T.versions, `${now.id} ${now.label}`)] : []),
        ...(seg.audio ? [field(T.voice, seg.audio, true)] : []),
        ...(S.play
          ? []
          : [
              button("redraw", busy ? T.rendering : T.rerender, { disabled: busy }),
              ...(seg.audio ? [button("around", T.around, { title: T.aroundTip })] : []),
              button("record", S.rec.on ? T.recClose : T.rec),
              ...(S.p.video ? [button("in-video", T.inVideo)] : []),
              { type: "text", tone: "dim", text: T.drag },
            ]),
      ],
    });
  }
  const wrong = [S.p.segmentsError && T.errSegments + S.p.segmentsError, S.p.stillsError && T.errStills + S.p.stillsError].filter(Boolean);
  sections.push({
    title: T.wholeVideo,
    items: [
      field(T.length, clock(lastEnd() / S.p.fps)),
      field(T.segCount, S.p.segments.length),
      field(T.size, `${S.p.width} × ${S.p.height}`),
      ...(S.p.video ? [field(T.srcVideo, S.p.video.file, true)] : []),
      ...(S.p.video?.old ? [{ type: "text", tone: "wait", text: T.videoOld }] : []),
      ...wrong.map((text) => ({ type: "text", tone: "bad", text })),
      button("redraw-all", T.rerenderAll, { disabled: !S.p.segments.length }),
    ],
  });
  return { name: d ? placeName(d) : (seg?.id ?? ""), board: seg?.id ?? "", sections };
}

/** A thread as the shell shows it: a changed line or text says from what to what (one still pending is the person's to edit: as it is). */
function shellThread(t) {
  const x = t.anchor?.line ?? t.anchor?.text;
  if (!x || stateOf(t) === "pending") return t;
  const [first, ...rest] = t.messages;
  return { ...t, messages: [{ ...first, text: `${first.text}\n${x.from} → ${x.to}` }, ...rest] };
}

const CHANGE_NAMES = () => ({ line: T.line, voice: T.newVoice, picture: T.kindPicture, new: T.newSeg });
let shellDue = 0;
function tellShell() {
  if (!shell.on || !S.p || shellDue) return;
  shellDue = setTimeout(() => {
    shellDue = 0;
    const p = S.p;
    shell.tell("work", { kind: "video", title: p.title, path: p.root, problems: (p.segmentsError ? 1 : 0) + (p.stillsError ? 1 : 0) });
    shell.tell("views", { items: [{ id: "segments", label: T.bySegment }, { id: "whole", label: T.wholeVideo }], now: S.play ? "whole" : "segments" });
    shell.tell("tools", { items: [{ type: "button", id: "play", label: T.playAll, title: "P", disabled: !p.segments.length }] });
    shell.tell("selected", shellSelected());
    shell.tell("threads", shell.threads(S.threads.map(shellThread), { active: S.active, listening: S.listening, nameOf: (a) => ({ board: a?.segment ?? "", where: whereOf(a) }) }));
    shell.tell("changes", {
      items: Object.entries(S.changes)
        .filter(([, c]) => c.kind === "move" || segById(c.id))
        .map(([key, c]) => ({
          id: key,
          title: c.kind === "move" ? `${T.element} ${c.id}` : `${c.id} · ${CHANGE_NAMES()[c.kind]}`,
          at: c.at,
          ...(c.before === undefined ? {} : { before: c.before, after: c.after }),
          actions: [c.kind === "move" ? { type: "button", id: `back:${c.id}`, label: T.putBack } : { type: "button", id: `see:${c.id}`, label: T.look, look: true }],
        }))
        .sort((a, b) => cmp(b.at, a.at)),
      clear: { type: "button", id: "seen", label: T.seen },
    });
  }, 30);
}

/** An element moved from the shell: it follows the slider, and is written when that is let go. */
function moveTo(k, value, done) {
  const id = pointed()?.element?.id;
  const v = Number(value);
  if (!id || !Number.isFinite(v) || !["dx", "dy", "s"].includes(k)) return;
  const m = moveOf(id);
  m[k] = k === "s" ? Math.max(0.1, Math.min(10, v)) : Math.round(v);
  S.p.layout[id] = m;
  const d = R.boxes?.find((x) => x._b.id === id);
  if (d) {
    const b = d._b;
    const was = { dx: 0, dy: 0, s: 1, ...(curStill()?.moves?.[id] ?? S.moves[id] ?? {}) };
    d.classList.add("sel");
    Object.assign(d.style, { left: `${(b.x + (m.dx - was.dx) * b.k) * scale}px`, top: `${(b.y + (m.dy - was.dy) * b.k) * scale}px`, transform: `scale(${m.s / was.s})` });
  }
  if (done) saveMove(id, m);
  else tellShell();
}
async function resetMove(id) {
  try {
    const before = S.moves[id];
    const v = await api(`/api/move?id=${S.id}`, { element: id, reset: true, frame: S.frame });
    S.p.layout = v.layout;
    noteMove(id, before, v.layout[id]);
    renderUnder();
  } catch (e) {
    alertLine(e.message);
  }
}

/** A thread opened in the shell: its segment, the frame and the version it was said on. */
function showThread(id) {
  const t = S.threads.find((x) => x.id === id);
  if (!t) return;
  if (S.draft) void keepDraft();
  const a = t.anchor;
  const seg = a ? segById(a.segment) : null;
  if (seg) {
    if (S.play) stopPlay();
    if (a.segment !== S.cur) pick(a.segment, true);
    S.held = a.segment;
    if (a.kind === "picture") {
      S.view = a.version ?? null;
      if (a.frame !== null && a.frame >= seg.start && a.frame < seg.end) S.frame = a.frame;
    }
    renderStage();
    renderUnder();
  }
  S.active = id;
  renderPins();
  renderBubble();
  renderSide();
}

const shellAsks = {
  setView: (view) => {
    if (view === "segments") return void stopPlay();
    if (!S.play && S.p.segments.length) startPlay(playMode(), segById(S.cur)?.start ?? 0);
    // The shell's button took the keys: Space and Esc are the player's.
    window.focus();
  },
  act: (name, value, { done = true } = {}) => {
    const id = String(name);
    const seg = segById(S.cur);
    if (id === "play") {
      startPlay(playMode(), 0);
      window.focus();
    } else if (id === "seen") {
      S.changes = {};
      tellShell();
    } else if (id.startsWith("see:")) {
      const to = id.slice("see:".length);
      if (!segById(to)) return;
      if (S.play) stopPlay();
      pick(to, true);
    } else if (id.startsWith("back:")) {
      const to = id.slice("back:".length);
      const was = S.changes[`move:${to}`]?.was;
      if (was) void saveMove(to, { ...was });
    } else if (id === "redraw-all") ask(S.p.segments.map((s) => s.frame));
    else if (S.play || !seg) return;
    else if (id === "move:reset") void resetMove(pointed()?.element?.id);
    else if (id.startsWith("move:")) moveTo(id.slice("move:".length), value, done);
    else if (id === "redraw") viewing() ? askVersion(S.frame, seg.id, viewing()) : ask([S.frame]);
    else if (id === "around") void playAround(seg);
    else if (id === "in-video") {
      startPlay("video", seg.start, seg);
      window.focus();
    } else if (id === "record") {
      void recEnable(!S.rec.on);
      if (S.rec.on) R.rec?.scrollIntoView({ block: "nearest" });
      window.focus();
    }
  },
  say: async (text, { send = true } = {}) => {
    const d = pointed();
    const seg = segById(S.held);
    const anchor = d ? draftAnchor(d) : seg ? { segment: seg.id, frame: S.play ? seg.frame : S.frame, kind: "segment", version: S.play ? null : viewing() } : null;
    try {
      await post({ op: "new", send, text, anchor });
    } catch (e) {
      console.error(e);
      return false;
    }
    if (send) told([sentItem(anchor, text)]);
    // The place is done with, unless words of its own are still in its box.
    if (d && S.draft === d && !(S.texts.new ?? "").trim()) Object.assign(S, { draft: null, draftKey: "" });
    renderPins();
    renderBubble();
    await loadComments();
    return true;
  },
  thread: async (id, op, text) => {
    if (op === "show") return void showThread(id);
    if (!["reply", "edit", "resolve", "send", "unsend", "drop"].includes(op)) return false;
    const t = S.threads.find((x) => x.id === id);
    try {
      await post(op === "reply" ? { op: "say", id, text, send: true } : op === "edit" ? { op, id, text } : op === "resolve" ? { op, id, resolved: true } : { op, id });
    } catch (e) {
      console.error(e);
      return false;
    }
    // Both put words in the agent's queue.
    if (t && (op === "send" || op === "reply")) told([sentItem(t.anchor, op === "reply" ? text : lastOf(t).text)]);
    await loadComments();
    return true;
  },
  unpoint: async () => {
    await closeBubble();
    Object.assign(S, { active: null, sel: null, held: null });
    for (const x of R.boxes ?? []) x.classList.remove("sel");
    renderPins();
    renderUnder();
    renderSide();
  },
};

// ---- keys ----

function onKey(e) {
  // Send all, from anywhere (a comment box sends its own words first, and does not get here).
  if (keyAction(e) === "all") {
    e.preventDefault();
    return void sendAll();
  }
  const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? "");
  if (typing) {
    if (e.key === "Escape") document.activeElement.blur();
    return;
  }
  const i = S.p.segments.findIndex((s) => s.id === S.cur);
  if (EMBED && !e.metaKey && !e.ctrlKey && !e.altKey) {
    // Embedded: Esc closes the comment box, then what the page has open (playing, a trim, a chosen element);
    // with nothing open it is the host's. No mode to comment: C does nothing.
    if (e.key === "Escape") {
      if (S.draft || bubbleSubject() || (shell.on && S.active)) closeBubble();
      else if (S.play) stopPlay();
      else if (S.trim) {
        S.trim = null;
        renderRec();
      } else if (S.sel) {
        S.sel = null;
        renderStage();
        renderUnder();
      } else tell("escapeUnhandled");
      return void e.preventDefault();
    }
    if (e.key === "c" || e.key === "C") return;
  }
  if (e.key === "p" || e.key === "P") S.play ? stopPlay() : startPlay(playMode(), 0);
  else if (S.play && e.key === " ") togglePlay();
  else if (S.play && e.key === "Escape") stopPlay();
  else if (S.play && (e.key === "c" || e.key === "C")) return;
  else if ((e.key === "l" || e.key === "L") && !e.metaKey && !e.ctrlKey && segById(S.cur)?.audio) playAround(segById(S.cur));
  else if ((e.key === "r" || e.key === "R") && S.rec.on && !e.metaKey && !e.ctrlKey) {
    if (!e.repeat) recStart();
  }
  else if (e.key === "c" || e.key === "C") setCommenting(!S.commenting);
  else if ((e.key === "v" || e.key === "V") && versionsOf(S.cur)) {
    const list = versionsOf(S.cur).list;
    const at = list.findIndex((v) => v.id === (viewing() ?? versionsOf(S.cur).chosen));
    showVersion(list[(at + (e.shiftKey ? list.length - 1 : 1)) % list.length].id);
  } else if (e.key === "Enter" && viewing()) R.under.querySelector(".versions button.primary")?.click();
  else if (e.key === "Escape" && (S.draft || bubbleSubject())) closeBubble();
  else if (e.key === "Escape" && S.trim) {
    S.trim = null;
    renderRec();
  } else if (e.key === "Escape") {
    setCommenting(false);
    S.sel = null;
    renderStage();
    renderUnder();
  } else if (e.key === "j" || (e.key === "ArrowDown" && !S.sel)) i < S.p.segments.length - 1 && pick(S.p.segments[i + 1].id, true);
  else if (e.key === "k" || (e.key === "ArrowUp" && !S.sel)) i > 0 && pick(S.p.segments[i - 1].id, true);
  else if (S.sel && e.key.startsWith("Arrow")) {
    const n = e.shiftKey ? 10 : 1;
    nudge(e.key === "ArrowLeft" ? -n : e.key === "ArrowRight" ? n : 0, e.key === "ArrowUp" ? -n : e.key === "ArrowDown" ? n : 0);
  } else if (e.key === " ") {
    if (R.audio) R.audio.paused ? R.audio.play() : (R.audio.pause(), (R.audio.currentTime = 0));
  } else return;
  e.preventDefault();
}

// ---- start ----

const m = location.pathname.match(/^\/v\/([0-9a-f]{16})/);
(m ? showProject(m[1]) : showList()).catch((e) => {
  root.replaceChildren(el("div", { class: "center" }, el("p", {}, e.message), el("a", { href: "/", target: "_top" }, T.back)));
  if (shell.on) tell("ready", { boards: 0 });
});
