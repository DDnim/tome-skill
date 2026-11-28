// tome-video page: the opened projects (/), and one project (/v/<id>?s=<segment>):
// its segments on the left, the chosen segment's still (drag its elements, or
// comment on a place), voice and line in the middle, the comments on the right.

const ZH = /^zh/i.test(navigator.language);
const T = ZH
  ? {
      projects: "视频工程", none: "还没有打开的工程。让 Agent 运行 video.mjs open <工程目录>。", back: "工程列表",
      comment: "评论", move: "拖动", rendering: "渲染中…", queued: "等待渲染", old: "画面已过期（代码或位置改了）", noStill: "还没有静帧", rerender: "重画这一帧",
      rerenderAll: "重画全部", frame: "帧", play: "听这句", inVideo: "在成片里看", still: "看静帧", line: "台词", lineChanged: "台词改了，还没发给 Agent",
      sendLine: "发给 Agent：改台词、重新生成语音", lineNote: "补充说明（可不填）", revert: "还原",
      element: "元素", reset: "复位", shared: (n) => `这个元素在 ${n} 段里出现，会一起动`, drag: "拖框移动元素；Alt + 滚轮缩放；方向键微调（Shift ×10）",
      write: "写评论…", addNote: "先记下", send: "发给 Agent", cancel: "取消", reply: "回复…", resolve: "解决", reopen: "重新打开",
      comments: "评论", here: "这一段", others: "其他段", whole: "关于整个视频…", listening: "Agent 在听", notListening: "Agent 没在听（评论会先存着）",
      sent: "已发给 Agent", waiting: "Agent 处理中", note: "备注（未发送）", noComments: "还没有评论。按 C 在画面上点一下或拖一块。",
      kindLine: "改台词", kindPicture: "画面", kindSegment: "整段", errSegments: "段落命令出错：", errStills: "静帧命令出错：", segN: (n) => `${n} 段`,
    }
  : {
      projects: "Video projects", none: "No project is open. Ask the agent to run video.mjs open <folder>.", back: "Projects",
      comment: "Comment", move: "Move", rendering: "Rendering…", queued: "Queued", old: "Out of date (code or a move changed)", noStill: "No still yet", rerender: "Draw again",
      rerenderAll: "Draw all again", frame: "frame", play: "Play line", inVideo: "Watch in the video", still: "Back to still", line: "Line", lineChanged: "The line changed and is not sent yet",
      sendLine: "Send to Agent: change the line, make the voice again", lineNote: "Anything to add (optional)", revert: "Revert",
      element: "Element", reset: "Reset", shared: (n) => `This element is in ${n} segments; they move together`, drag: "Drag a box to move it; Alt + wheel to scale; arrow keys nudge (Shift ×10)",
      write: "Write a comment…", addNote: "Add note", send: "Send to Agent", cancel: "Cancel", reply: "Reply…", resolve: "Resolve", reopen: "Reopen",
      comments: "Comments", here: "This segment", others: "Other segments", whole: "About the whole video…", listening: "The agent is listening", notListening: "No agent is listening (comments are kept)",
      sent: "Sent to the agent", waiting: "The agent is on it", note: "Note (not sent)", noComments: "No comments. Press C, then click or drag on the picture.",
      kindLine: "Line", kindPicture: "Picture", kindSegment: "Segment", errSegments: "The segments command failed: ", errStills: "The stills command failed: ", segN: (n) => `${n} segments`,
    };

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
const api = async (url, body) => {
  const res = await fetch(url, body === undefined ? {} : { method: "POST", headers: H, body: JSON.stringify(body) });
  const v = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(v.detail || `HTTP ${res.status}`);
  return v;
};

// ---- the list ----

async function showList() {
  document.title = T.projects;
  const { projects } = await api("/api/projects");
  root.replaceChildren(
    el("div", { class: "list" }, el("h1", {}, T.projects), projects.length ? projects.map((p) => el("a", { class: "item", href: `/v/${p.id}` }, el("div", {}, p.title), el("div", { class: "dim small" }, p.root), p.open ? el("div", { class: "small", style: "color:var(--pin)" }, `${T.comments} ${p.open}`) : null)) : el("p", { class: "dim" }, T.none)),
  );
}

// ---- one project ----

const S = {
  id: null, p: null, rev: null, cur: null, frame: null, commenting: false, sel: null, threads: [], listening: false,
  drafts: {}, // segment → edited line
  asked: new Set(), // frames already asked to render while the still is missing / old
};
const segById = (id) => S.p?.segments.find((s) => s.id === id);
const fileUrl = (rel, v) => `/f/${S.id}/${rel.split("/").map(encodeURIComponent).join("/")}${v ? `?v=${v}` : ""}`;
const stillOf = (frame) => S.p?.stills[String(frame)] ?? null;

async function showProject(id) {
  S.id = id;
  const q = new URLSearchParams(location.search);
  const v = await api(`/api/project?id=${id}`);
  take(v);
  S.cur = segById(q.get("s"))?.id ?? S.p.segments[0]?.id ?? null;
  S.frame = segById(S.cur)?.frame ?? null;
  build();
  render();
  loadComments();
  watch();
  setInterval(loadComments, 2500);
  // Every segment's still, so the list has pictures: the missing ones first.
  ask(S.p.segments.map((s) => s.frame).filter((f) => !stillOf(f)));
}

function take(v) {
  S.p = v;
  S.rev = v.rev;
  // The stills folder relative to the project, from any still's absolute dir: the server gives files by name only.
  document.title = v.title;
}

async function watch() {
  for (;;) {
    try {
      const v = await api(`/api/project?id=${S.id}&rev=${S.rev}`);
      if (v.rev && v.rev !== S.rev && v.segments) {
        take(v);
        if (!segById(S.cur)) S.cur = S.p.segments[0]?.id ?? null;
        render();
      }
    } catch {
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

async function loadComments() {
  try {
    const v = await api(`/api/comments?id=${S.id}`);
    const sig = JSON.stringify(v);
    if (sig === S.cSig) return;
    S.cSig = sig;
    S.threads = v.threads;
    S.listening = v.listening;
    renderSide();
    renderPins();
    renderSegs();
  } catch {
    // try again later
  }
}

function ask(frames) {
  const want = frames.filter((f) => f !== null && !S.p.busy.includes(f));
  if (!want.length) return;
  for (const f of want) S.asked.add(f);
  api(`/api/stills?id=${S.id}`, { frames: want }).catch(() => {});
}

// The fixed frame of the page; render() fills it.
const R = {};
function build() {
  R.status = el("span", { class: "status" });
  R.commentBtn = el("button", { onclick: () => setCommenting(!S.commenting), title: "C" }, T.comment, el("kbd", {}, "C"));
  R.segs = el("div", { class: "segs" });
  R.stage = el("div", { class: "stage" });
  R.under = el("div", { class: "under" });
  R.side = el("div", { class: "side" });
  R.main = el("div", { class: "main" }, R.stage, R.under);
  root.replaceChildren(
    el("div", { class: "app" },
      el("div", { class: "bar" }, el("a", { href: "/" }, "←"), el("span", { class: "title" }, S.p.title), el("span", { class: "dim small" }, T.segN(S.p.segments.length)), el("span", { class: "grow" }), R.status, el("button", { onclick: () => ask(S.p.segments.map((s) => s.frame)) }, T.rerenderAll), R.commentBtn),
      R.segs, R.main, R.side),
  );
  new ResizeObserver(() => layoutStage()).observe(R.main);
  document.addEventListener("keydown", onKey);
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
  R.status.className = "status" + (err ? " err" : busy ? " busy" : "");
  R.status.textContent = err ? err.slice(0, 120) : busy ? `${T.rendering} ${busy}` : "";
  R.status.title = err;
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
        el("div", {}, el("div", { class: "t" }, S.drafts[s.id] ?? s.text), el("div", { class: "meta" }, `${s.id} · ${dur}s`, S.drafts[s.id] !== undefined ? " · ✎" : "", open[s.id] ? el("span", { class: "c" }, ` · ●${open[s.id]}`) : null)),
      ),
    );
  }
  const top = R.segs.scrollTop;
  R.segs.replaceChildren(...kids);
  R.segs.scrollTop = top;
}

function pick(id, scroll = false) {
  S.cur = id;
  S.frame = segById(id).frame;
  S.sel = null;
  history.replaceState(null, "", `/v/${S.id}?s=${encodeURIComponent(id)}`);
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
}

function renderStage() {
  const seg = segById(S.cur);
  if (!seg) return R.stage.replaceChildren(el("div", { class: "note" }, "—"));
  if (S.watching) return;
  const st = stillOf(S.frame);
  const busy = S.p.busy.includes(S.frame);
  if ((!st || st.old) && !busy && !S.asked.has(`${S.frame}:${st?.at ?? ""}`)) {
    S.asked.add(`${S.frame}:${st?.at ?? ""}`);
    ask([S.frame]);
  }
  const kids = [];
  if (st?.file) kids.push(el("img", { class: "still" + (st.old ? " old" : ""), src: `/f/${S.id}/${S.p.stillsRel}/${st.file}?v=${st.v}`, alt: "", draggable: "false" }));
  const note = busy ? T.rendering : st?.error ? st.error : !st?.file ? T.noStill : st.old ? T.old : "";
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
  const st = stillOf(S.frame);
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
  d.style.transform = `scale(${m.s / (stillOf(S.frame).moves?.[b.id]?.s ?? 1)})`;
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
  d.style.left = `${(b.x + (m.dx - (stillOf(S.frame).moves?.[id]?.dx ?? 0)) * b.k) * scale}px`;
  d.style.top = `${(b.y + (m.dy - (stillOf(S.frame).moves?.[id]?.dy ?? 0)) * b.k) * scale}px`;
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

function stageDown(e) {
  if (e.button !== 0) return;
  if (!S.commenting) {
    if (e.target === R.stage || e.target.classList.contains("still")) {
      S.sel = null;
      for (const x of R.boxes ?? []) x.classList.remove("sel");
      renderUnder();
    }
    return;
  }
  if (e.target.closest(".popover") || e.target.closest(".pin")) return;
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
      const hits = (stillOf(S.frame)?.boxes ?? []).filter((b) => x0 >= b.x && x0 <= b.x + b.w && y0 >= b.y && y0 <= b.y + b.h).sort((a, b) => a.w * a.h - b.w * b.h);
      if (hits[0]) element = { id: hits[0].id, box: [hits[0].x, hits[0].y, hits[0].w, hits[0].h] };
      rect = element ? element.box : [x0 - 20, y0 - 20, 40, 40];
      Object.assign(area.style, { left: `${rect[0] * scale}px`, top: `${rect[1] * scale}px`, width: `${rect[2] * scale}px`, height: `${rect[3] * scale}px` });
    }
    popover(rect, element, area);
  };
  window.addEventListener("pointermove", mv);
  window.addEventListener("pointerup", up);
}

function popover(rect, element, area) {
  const ta = el("textarea", { rows: 3, placeholder: T.write });
  const close = () => {
    pop.remove();
    area.remove();
  };
  const go = async (send) => {
    if (!ta.value.trim()) return ta.focus();
    await api(`/api/comments?id=${S.id}`, { op: "new", send, text: ta.value, anchor: { segment: S.cur, frame: S.frame, kind: "picture", rect: rect.map(Math.round), element } });
    close();
    loadComments();
  };
  const pop = el("div", { class: "popover", onpointerdown: (e) => e.stopPropagation() },
    element ? el("div", { class: "small dim" }, `${T.element}: ${element.id}`) : null, ta,
    el("div", { class: "row", style: "margin-top:6px" }, el("button", { onclick: close }, T.cancel), el("span", { class: "grow" }), el("button", { onclick: () => go(false) }, T.addNote), el("button", { class: "primary", onclick: () => go(true) }, T.send)));
  const left = Math.min((rect[0] + rect[2]) * scale + 8, R.stage.clientWidth - 310);
  const top = Math.min(rect[1] * scale, R.stage.clientHeight - 150);
  Object.assign(pop.style, { left: `${Math.max(4, left)}px`, top: `${Math.max(4, top)}px` });
  R.stage.append(pop);
  ta.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) go(true);
  });
  ta.focus();
}

function renderPins() {
  if (!R.pins) return;
  R.pins.replaceChildren(
    ...S.threads
      .filter((t) => t.anchor?.kind === "picture" && t.anchor.segment === S.cur && t.anchor.rect)
      .map((t) => {
        const [x, y, w] = t.anchor.rect;
        return el("div", { class: "pin" + (t.resolved ? " done" : ""), style: `left:${(x + w) * scale}px;top:${y * scale}px`, title: t.messages[0]?.text ?? "", onclick: () => document.getElementById(`t-${t.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }) }, t.n);
      }),
  );
}

// ---- under the stage: frame, voice, element, line ----

function renderUnder() {
  const seg = segById(S.cur);
  if (!seg) return R.under.replaceChildren();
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
    el("div", { class: "row scrub" }, el("strong", {}, seg.id), range, label, el("button", { onclick: () => ask([S.frame]) }, T.rerender)),
    el("div", { class: "row" },
      audio ? el("button", { onclick: () => (audio.paused ? audio.play() : (audio.pause(), (audio.currentTime = 0))) }, "▶ ", T.play, el("kbd", {}, "Space")) : null, audio,
      S.p.video ? el("button", { onclick: () => watchVideo(seg) }, S.watching ? T.still : T.inVideo) : null,
      el("span", { class: "small dim" }, T.drag)),
  ];
  if (S.sel) {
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
    await api(`/api/comments?id=${S.id}`, { op: "new", send: true, text: note.value, anchor: { segment: seg.id, frame: S.frame, kind: "line", line: { from: seg.text, to: ta.value } } });
    delete S.drafts[seg.id];
    renderUnder();
    renderSegs();
    loadComments();
  };
  box.append(el("div", { class: "small dim" }, T.line, draft !== undefined ? ` · ${T.lineChanged}` : ""), ta, el("div", { class: "row", style: "margin-top:6px" }, note, revert, sendBtn));
  kids.push(box);
  R.under.replaceChildren(...kids);
  R.audio = audio;
}

function watchVideo(seg) {
  if (S.watching) {
    S.watching = false;
    renderStage();
    renderUnder();
    return;
  }
  S.watching = true;
  const v = el("video", { src: fileUrl(S.p.video.file, S.p.video.v), controls: true, autoplay: true });
  v.addEventListener("loadedmetadata", () => (v.currentTime = seg.start / S.p.fps));
  v.addEventListener("timeupdate", () => {
    if (v.currentTime >= seg.end / S.p.fps) v.pause();
  });
  R.stage.replaceChildren(v);
  renderUnder();
}

function alertLine(msg) {
  R.status.className = "status err";
  R.status.textContent = msg;
}

// ---- the comments panel ----

function threadView(t) {
  const a = t.anchor;
  const kind = a?.kind === "line" ? T.kindLine : a?.kind === "picture" ? T.kindPicture : a ? T.kindSegment : "";
  const last = t.messages[t.messages.length - 1];
  const state = t.resolved ? "" : last.from === "agent" ? "" : t.taken ? T.waiting : t.sent ? T.sent : T.note;
  const reply = el("textarea", { rows: 1, placeholder: T.reply });
  const say = async (send) => {
    if (!reply.value.trim()) return;
    await api(`/api/comments?id=${S.id}`, { op: "say", id: t.id, text: reply.value, send });
    loadComments();
  };
  reply.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) say(true);
  });
  return el("div", { class: "thread" + (a?.segment === S.cur ? " here" : "") + (t.resolved ? " resolved" : ""), id: `t-${t.id}` },
    el("div", { class: "head" }, el("span", { class: "n" }, t.n), a ? el("a", { href: "#", onclick: (e) => (e.preventDefault(), pick(a.segment, true)) }, a.segment) : null, el("span", {}, kind), a?.element ? el("span", {}, a.element.id) : null, el("span", { class: "grow" }), el("span", {}, state)),
    a?.kind === "line" ? el("div", { class: "diff" }, el("del", {}, a.line.from), el("br"), el("ins", {}, a.line.to)) : null,
    t.messages.map((m) => el("div", { class: "msg " + m.from }, el("div", { class: "who" }, m.from === "agent" ? "Agent" : "You"), m.text)),
    el("div", { style: "margin-top:6px" }, reply),
    el("div", { class: "row", style: "margin-top:4px" }, el("span", { class: "grow" }),
      el("button", { onclick: () => api(`/api/comments?id=${S.id}`, { op: "resolve", id: t.id, resolved: !t.resolved }).then(loadComments) }, t.resolved ? T.reopen : T.resolve),
      !t.resolved && !t.sent && last.from === "user" ? el("button", { onclick: () => api(`/api/comments?id=${S.id}`, { op: "send", id: t.id }).then(loadComments) }, T.send) : null,
      el("button", { class: "primary", onclick: () => say(true) }, T.send)));
}

function renderSide() {
  if (!R.side) return;
  const whole = el("textarea", { rows: 2, placeholder: T.whole });
  const sendWhole = async (send) => {
    if (!whole.value.trim()) return;
    await api(`/api/comments?id=${S.id}`, { op: "new", send, text: whole.value, anchor: { segment: S.cur, frame: S.frame, kind: "segment" } });
    loadComments();
  };
  const open = S.threads.filter((t) => !t.resolved);
  const here = open.filter((t) => t.anchor?.segment === S.cur);
  const rest = open.filter((t) => t.anchor?.segment !== S.cur).reverse();
  const done = S.threads.filter((t) => t.resolved).slice(-5).reverse();
  R.side.replaceChildren(
    ...[el("div", { class: "listen" + (S.listening ? " on" : "") }, S.listening ? `● ${T.listening}` : `○ ${T.notListening}`),
    el("div", { style: "margin:8px 0 14px" }, whole, el("div", { class: "row", style: "margin-top:4px" }, el("span", { class: "grow" }), el("button", { onclick: () => sendWhole(false) }, T.addNote), el("button", { class: "primary", onclick: () => sendWhole(true) }, T.send))),
    here.length ? el("h2", {}, `${T.here} · ${S.cur}`) : null, here.map(threadView),
    rest.length ? el("h2", {}, T.others) : null, rest.map(threadView),
    !open.length ? el("p", { class: "dim small" }, T.noComments) : null,
    done.map(threadView),
  ].flat().filter(Boolean));
}

// ---- keys ----

function onKey(e) {
  const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? "");
  if (typing) {
    if (e.key === "Escape") document.activeElement.blur();
    return;
  }
  const i = S.p.segments.findIndex((s) => s.id === S.cur);
  if (e.key === "c" || e.key === "C") setCommenting(!S.commenting);
  else if (e.key === "Escape") {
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
(m ? showProject(m[1]) : showList()).catch((e) => root.replaceChildren(el("div", { class: "center" }, el("p", {}, e.message), el("a", { href: "/" }, T.back))));
