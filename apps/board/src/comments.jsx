// Comments on a region of a drawing: the person picks elements or drags
// over an area and writes what an agent should change there, or asks. Like a
// pull-request review: one is sent alone, or kept pending and sent with the
// others at once. The server keeps the threads; what is sent while no agent
// waits is queued, and the next agent that waits takes the whole queue.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { getCommonBounds, sceneCoordsToViewportCoords, viewportCoordsToSceneCoords } from "@excalidraw/excalidraw";
import { api } from "./api.js";
import { EMBED, shell, tell } from "./embed.js";
import { lang, t } from "./i18n.js";
import { useRedraw } from "./overlay.js";
import { inRegion } from "./regions.js";

const POLL_MS = 1500;
/** In a shell as narrow as a phone there is one box to write in, the shell's. */
export const oneBox = () => shell.on && matchMedia("(max-width: 699px)").matches;
/** A drag shorter than this (px) is a click: the thing under it, or a small area around it. */
const CLICK_PX = 6;
const CLICK_AREA = 80;

// ---- what a comment waits for (the same rules as the server's, the same in every tome skill) ----

/** "pending" (kept, not sent), "queued" (sent, no agent took it yet), "taken" (an agent got it), "answered" (the agent spoke last). */
const lastOf = (x) => x.messages[x.messages.length - 1];
export const stateOf = (x) => (lastOf(x)?.from !== "user" ? "answered" : !x.sent ? "pending" : !x.taken ? "queued" : "taken");
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The order comments go to an agent: as they were sent; those sent together, as they were written. */
const byQueue = (a, b) => cmp(a.sent ?? "", b.sent ?? "") || cmp(lastOf(a)?.at ?? "", lastOf(b)?.at ?? "") || a.n - b.n;
const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
/** The keys: send one, keep it pending, send everything pending. */
export const KEY = MAC ? { send: "⌘↵", pend: "⌥↵", all: "⇧⌘↵" } : { send: "Ctrl+↵", pend: "Alt+↵", all: "Ctrl+Shift+↵" };
/** What a key press asks for: "all", "send", "pend", or null. */
export function keyAction(e) {
  if (e.key !== "Enter" || e.isComposing || e.nativeEvent?.isComposing) return null;
  if ((e.metaKey || e.ctrlKey) && e.shiftKey) return "all";
  if (e.metaKey || e.ctrlKey) return "send";
  if (e.altKey) return "pend";
  return null;
}
/** The open threads in one state. */
export const inState = (threads, st) => threads.filter((x) => !x.resolved && stateOf(x) === st);

/** A drawing's threads and whether an agent is listening, asked again every moment the tab shows. `board`: its name (what an app is told). */
export function useComments(path, board = "") {
  const [state, setState] = useState({ threads: [], listening: false });
  const seen = useRef("");
  const threadsRef = useRef(state.threads);
  threadsRef.current = state.threads;
  const load = useCallback(async () => {
    try {
      const r = await api.comments(path);
      const sig = JSON.stringify(r);
      if (sig === seen.current) return;
      seen.current = sig;
      setState({ threads: r.threads, listening: r.listening });
    } catch {
      // The server is away for a moment: what was last read stays.
    }
  }, [path]);
  useEffect(() => {
    load();
    const id = setInterval(() => document.visibilityState === "visible" && load(), POLL_MS);
    return () => clearInterval(id);
  }, [load]);
  /** Sends every pending comment of the drawing together, as one batch. */
  const sendAll = useCallback(async () => {
    // Embedded: what goes, as the app shows it.
    const items = EMBED ? inState(threadsRef.current, "pending").sort(byQueue).map((x) => sentItem(board, x)) : [];
    try {
      await api.comment(path, { op: "send-all" });
      if (items.length) tell("commentsSent", { items: items.slice(0, 20) });
    } catch (e) {
      console.error(e);
    }
    await load();
  }, [path, board, load]);
  return { ...state, reload: load, sendAll };
}

const bounds = (e) => getCommonBounds([e]);

/** What a shape is, in a person's words. */
const kindOf = (type) =>
  ({ rectangle: t("Rectangle"), ellipse: t("Ellipse"), diamond: t("Diamond"), arrow: t("Arrow"), line: t("Line"), freedraw: t("Drawing"), text: t("Text"), image: t("Image"), frame: t("Frame"), magicframe: t("Frame") })[type] ?? t("Element");
/**
 * What a comment is about, in a person's words (`Rectangle “Login”`, `Text “…”`, `3 elements`, `Area`), from its
 * elements ({type, text?}, a shape's own text beside it).
 */
export function placeName(elements = []) {
  if (shell.on && elements.length > 2) elements = apart(elements);
  const named = (kind, words) => {
    const w = String(words ?? "").replace(/\s+/g, " ").trim();
    if (!w) return kind;
    const short = w.length > 18 ? w.slice(0, 18) + "…" : w;
    return lang === "en" ? `${kind} “${short}”` : `${kind}「${short}」`;
  };
  if (elements.length === 0) return t("Area");
  const shapes = elements.filter((e) => e.type !== "text");
  const texts = elements.filter((e) => e.type === "text");
  if (shapes.length === 0 && texts.length === 1) return named(t("Text"), texts[0].text);
  if (shapes.length === 1 && texts.length <= 1) return named(kindOf(shapes[0].type), texts[0]?.text ?? shapes[0].name);
  return t("{n} elements", { n: elements.length });
}
/** A comment as an app is told it was sent: {board, where, text}. */
/** The drawing's elements now, for `apart`; set by the comments. */
let scene = () => [];
/** Of several elements, those a person counts: a text inside one of the others is that one's. */
const apart = (elements) => {
  if (elements.filter((e) => e.type !== "text").length < 2) return elements;
  const ids = new Set(elements.map((e) => e.id));
  const inside = new Set(scene().filter((e) => e.type === "text" && ids.has(e.containerId)).map((e) => e.id));
  return elements.filter((e) => !inside.has(e.id));
};
const sentItem = (board, x) => ({ board: String(board).slice(0, 120), where: (x.whole ? t("Whole board") : placeName(x.elements)).slice(0, 120), text: String(lastOf(x)?.text ?? "").slice(0, 2000) });
const brief = (e) => ({ id: e.id, type: e.type, ...(e.type === "text" && e.text ? { text: e.text } : {}) });
const rectOf = (elements) => {
  const [x1, y1, x2, y2] = getCommonBounds(elements);
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
};

/** What a comment would be about now: the selected elements (with the text inside them); null: nothing is selected. */
export function selectionDraft(a) {
  const selected = a.getAppState().selectedElementIds || {};
  const all = a.getSceneElements();
  const ids = new Set();
  for (const e of all) {
    if (!selected[e.id]) continue;
    ids.add(e.id);
    for (const b of e.boundElements || []) if (b.type === "text") ids.add(b.id);
  }
  const elements = all.filter((e) => ids.has(e.id));
  return elements.length ? { rect: rectOf(elements), ids: elements.map((e) => e.id) } : null;
}

/** The draft a drag (or a click) over the canvas makes, both corners in viewport px. */
function areaDraft(a, from, to) {
  const appState = a.getAppState();
  const p1 = viewportCoordsToSceneCoords({ clientX: Math.min(from.x, to.x), clientY: Math.min(from.y, to.y) }, appState);
  const p2 = viewportCoordsToSceneCoords({ clientX: Math.max(from.x, to.x), clientY: Math.max(from.y, to.y) }, appState);
  const all = a.getSceneElements();
  if (Math.hypot(to.x - from.x, to.y - from.y) < CLICK_PX) {
    const hit = inRegion(all, { x: p1.x, y: p1.y, width: 0, height: 0 }, bounds);
    if (hit.length) {
      // The smallest thing under the click.
      const area = (e) => {
        const [x1, y1, x2, y2] = bounds(e);
        return (x2 - x1) * (y2 - y1);
      };
      const one = hit.reduce((m, e) => (area(e) < area(m) ? e : m));
      return { rect: rectOf([one]), ids: [one.id] };
    }
    const half = CLICK_AREA / 2 / appState.zoom.value;
    return { rect: { x: p1.x - half, y: p1.y - half, width: half * 2, height: half * 2 }, ids: [] };
  }
  const rect = { x: p1.x, y: p1.y, width: p2.x - p1.x, height: p2.y - p1.y };
  return { rect, ids: inRegion(all, rect, bounds).map((e) => e.id) };
}

/** Over the canvas while an area is picked: a drag draws it. */
function Picker({ apiRef, onPick, onCancel }) {
  const [drag, setDrag] = useState(null);
  useEffect(() => {
    const key = (e) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [onCancel]);
  const at = (e) => ({ x: e.clientX, y: e.clientY });
  return (
    <div
      className="board-picker"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag({ from: at(e), to: at(e) });
      }}
      onPointerMove={(e) => drag && setDrag({ from: drag.from, to: at(e) })}
      onPointerUp={(e) => {
        if (!drag || !apiRef.current) return;
        onPick(areaDraft(apiRef.current, drag.from, at(e)));
        setDrag(null);
      }}
    >
      <div className="board-picker-hint">{t("Drag over an area, or click something. Esc cancels.")}</div>
      {drag && (
        <div className="board-region" style={{ left: Math.min(drag.from.x, drag.to.x), top: Math.min(drag.from.y, drag.to.y), width: Math.abs(drag.to.x - drag.from.x), height: Math.abs(drag.to.y - drag.from.y) }} />
      )}
    </div>
  );
}

/** A region of the drawing, where it shows now. */
function place(rect, appState) {
  const zoom = appState.zoom.value;
  const p = sceneCoordsToViewportCoords({ sceneX: rect.x, sceneY: rect.y }, appState);
  return { left: p.x, top: p.y, width: rect.width * zoom, height: rect.height * zoom };
}

/** Over the canvas: a numbered pin at each open thread, and the region of the one in hand. */
function Pins({ apiRef, threads, active, draft, onOpen }) {
  useRedraw();
  const a = apiRef.current;
  if (!a) return null;
  const appState = a.getAppState();
  const shown = active ? threads.find((x) => x.id === active) : null;
  const region = draft?.rect ?? (shown?.whole ? null : shown?.rect);
  const at = [];
  /** In a shell pins at one corner stand side by side, the first at the corner. */
  const aside = (x, y) => {
    if (!shell.on) return x;
    while (at.some((q) => Math.abs(q.x - x) < 24 && Math.abs(q.y - y) < 20)) x -= 25;
    at.push({ x, y });
    return x;
  };
  return (
    <div className="board-overlay">
      {region && <div className="board-region" style={place(region, appState)} />}
      {threads.filter((x) => !x.whole).map((x) => {
        const p = place(x.rect, appState);
        // In a shell a pin has the look of its state in the shell's list.
        const look = { pending: " pending", answered: " replied", ...(shell.on ? { working: " working", taken: " taken" } : {}) }[shell.on ? shell.stateOf(x) : stateOf(x)] ?? "";
        return (
          <button key={x.id} className={"board-pin" + look + (x.id === active ? " on" : "")} style={{ left: aside(p.left + p.width, p.top), top: p.top }} onClick={() => onOpen(x.id)}>
            {x.n}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A box to write in. `onSubmit(text, how)`: "send" (alone, now), "pend" (kept pending) or "all" (kept, then everything
 * pending sent together). `edit`: a pending comment's words, rewritten (Save / Cancel).
 */
function Composer({ placeholder, initial = "", edit = false, onSubmit, onSendAll, onCancel, autoFocus }) {
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const submit = async (how) => {
    if (busy) return;
    if (!text.trim()) return void (how === "all" && onSendAll?.());
    setBusy(true);
    try {
      await onSubmit(text, how);
      if (!edit) setText("");
    } finally {
      setBusy(false);
    }
  };
  const empty = !text.trim() || busy;
  return (
    <div className="board-composer">
      <textarea
        autoFocus={autoFocus}
        rows={3}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && onCancel) {
            e.preventDefault();
            return onCancel();
          }
          const how = keyAction(e);
          if (!how) return;
          e.preventDefault();
          e.stopPropagation();
          if (!edit) submit(how);
          else if (how === "send") submit("send");
        }}
      />
      <div className="board-composer-actions">
        {edit ? (
          <>
            <button onClick={onCancel}>{t("Cancel")} <kbd>esc</kbd></button>
            <button className="primary" disabled={empty} onClick={() => submit("send")}>{t("Save")} <kbd>{KEY.send}</kbd></button>
          </>
        ) : (
          <>
            {onCancel && <button onClick={onCancel}>{t("Cancel")}</button>}
            <button disabled={empty} onClick={() => submit("pend")}>{t("Add to pending")} <kbd>{KEY.pend}</kbd></button>
            <button className="primary" disabled={empty} onClick={() => submit("send")}>{t("Send")} <kbd>{KEY.send}</kbd></button>
          </>
        )}
      </div>
    </div>
  );
}

const X_ICON = (
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
);
const UP_ICON = (
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M3.8 7.6L8 3.4l4.2 4.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
/** A box as tall as what it holds (up to its limit). */
function growBox(box) {
  if (!box) return;
  box.style.height = "auto";
  box.style.height = Math.min(box.scrollHeight, 120) + "px";
}

/**
 * Embedded: the comment box beside what is selected, in the app's colours: what it is about, the words, close and
 * send (in a shell also keep, ⌥↵). Not focused until clicked (the keys stay the drawing's); Enter sends, Shift+Enter
 * is a new line.
 */
function EmbedBox({ apiRef, draft, text, need, onText, onSend, onKeep, onAll, onClose }) {
  useRedraw();
  const area = useRef(null);
  useEffect(() => growBox(area.current), [text]);
  useEffect(() => {
    if (need) area.current?.focus();
  }, [need]);
  const a = apiRef.current;
  if (!a) return null;
  const appState = a.getAppState();
  const live = new Map(a.getSceneElements().map((e) => [e.id, e]));
  const elements = draft.ids.map((id) => live.get(id)).filter(Boolean);
  // Where the selection is now (it may have been moved).
  const p = place(elements.length ? rectOf(elements) : draft.rect, appState);
  const w = Math.min(shell.on ? 460 : 440, innerWidth - 32);
  const h = shell.on ? 40 : 60;
  const left = Math.max(16, Math.min(p.left + p.width / 2 - w / 2, innerWidth - w - 16));
  let top = p.top + p.height + 14;
  if (top + h > innerHeight - 16) top = p.top - h - 14;
  top = Math.max(16, Math.min(top, innerHeight - h - 16));
  const name = placeName(elements.map(brief));
  return (
    <div className="board-embed-box" style={{ left, top, width: w }}>
      <form className="board-pin-form" onSubmit={(e) => e.preventDefault()}>
        <label>{name}</label>
        <textarea
          ref={area}
          rows={1}
          value={text}
          placeholder={t("Say how to change it…")}
          aria-label={name}
          onChange={(e) => onText(e.target.value)}
          onKeyDown={(e) => {
            const how = shell.on ? keyAction(e) : null;
            if (how === "pend" || how === "all" || how === "send") {
              e.preventDefault();
              e.stopPropagation();
              return void (how === "pend" ? onKeep() : how === "all" ? onAll() : onSend());
            }
            // Enter sends, Shift+Enter is a new line; nothing while a word is being composed (an input method).
            if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
              e.preventDefault();
              onSend();
            }
          }}
        />
        <button type="button" className="x" title={t("Close comment")} aria-label={t("Close comment")} onClick={onClose}>{X_ICON}</button>
        {shell.on && <button type="button" className="keep" onClick={onKeep}>{t("Add to pending")} <kbd>{KEY.pend}</kbd></button>}
        <button type="button" className="up" title={t("Send comment")} aria-label={t("Send comment")} onClick={onSend}>{UP_ICON}</button>
      </form>
      {need && <div className="need" role="alert">{t("Write how to change it first.")}</div>}
    </div>
  );
}

const CLOCK_ICON = (
  <svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M6 3.4V6l1.8 1.1" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
);
const CHECK_ICON = (
  <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.4 6.3l2.3 2.3 4.9-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

/** What a comment's state shows on it. */
function Chip({ x }) {
  const st = stateOf(x);
  if (st === "pending") return <span className="board-chip pending">{t("Pending")}</span>;
  if (st === "queued") return <span className="board-chip queued">{CLOCK_ICON}{t("Queued")}</span>;
  if (st === "taken") return <><span className="board-chip got">{CHECK_ICON}{t("Agent got it")}</span><span className="dim">{clock(x.taken)}</span></>;
  return <span className="board-chip replied">{t("Agent replied")}</span>;
}

/**
 * The comments of one drawing: the pins, the picker, and the panel (embedded: the box beside what is selected).
 * `ui`: {open, picking, draft, active}; `picture(elements)`: a png (base64) of them; `board`: the drawing's name.
 * `asks`: a ref that gets what a shell asks of the comments ({say, thread}); `letGo()`: nothing is selected any more.
 */
export function Comments({ apiRef, path, board = "", theme, comments, ui, setUi, picture, asks, letGo }) {
  const { threads, listening, reload, sendAll } = comments;
  const [editing, setEditing] = useState(null);
  // Embedded: the words in the box and the selection they are for (another selection starts empty).
  const [typed, setTyped] = useState({ key: "", text: "", need: false });
  const boxText = ui.draft && typed.key === ui.draft.key ? typed.text : "";
  const open = threads.filter((x) => !x.resolved);
  const act = async (body) => {
    try {
      await api.comment(path, body);
    } catch (e) {
      console.error(e);
    }
    await reload();
  };

  // Send all, from anywhere on the page but a box being written in (Excalidraw's text too).
  const sendAllRef = useRef(sendAll);
  sendAllRef.current = sendAll;
  useEffect(() => {
    const key = (e) => {
      if (keyAction(e) !== "all") return;
      const el = e.target;
      if (el?.closest?.("textarea, input, select, [contenteditable='true']")) return;
      e.preventDefault();
      e.stopPropagation();
      sendAllRef.current();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);
  useEffect(() => {
    if (editing && !inState(threads, "pending").some((x) => x.id === editing)) setEditing(null);
  }, [threads, editing]);

  const create = async (text, how) => {
    const a = apiRef.current;
    const live = new Map(a.getSceneElements().map((e) => [e.id, e]));
    const elements = ui.draft.ids.map((id) => live.get(id)).filter(Boolean);
    let png = "";
    try {
      png = elements.length ? await picture(elements) : "";
    } catch (e) {
      console.error("region png", e);
    }
    await act({ op: "new", rect: ui.draft.rect, elements: elements.map(brief), text, png, send: how === "send" });
    setUi((u) => ({ ...u, draft: null, open: true }));
    if (how === "all") await sendAll();
  };
  scene = () => apiRef.current?.getSceneElements() ?? [];
  /** Embedded: a new comment (`anchor` null: on the whole board); the app hears what was sent. Throws when it was not saved. */
  const post = async (anchor, text, send) => {
    const live = new Map(apiRef.current.getSceneElements().map((e) => [e.id, e]));
    const elements = (anchor?.ids ?? []).map((id) => live.get(id)).filter(Boolean);
    let png = "";
    try {
      png = elements.length ? await picture(elements) : "";
    } catch (e) {
      console.error("region png", e);
    }
    // An area picked keeps its own edges; shapes chosen are where they are now.
    const rect = !anchor ? null : elements.length && !anchor.area ? rectOf(elements) : anchor.rect;
    await api.comment(path, { op: "new", ...(anchor ? { rect, elements: elements.map(brief), png } : { whole: true }), text, send });
    if (send) tell("commentsSent", { items: [{ board: board.slice(0, 120), where: (anchor ? placeName(elements.map(brief)) : t("Whole board")).slice(0, 120), text: text.slice(0, 2000) }] });
  };
  /** In a shell: the box as last drawn, {draft, text}: words left in it for another place are kept pending. */
  const box = useRef(null);
  /** Embedded: the box's words go to the agent's queue at once (`send` false: kept pending). */
  const sendBox = async (send = true) => {
    const anchor = ui.draft;
    if (!anchor) return;
    const text = boxText.trim();
    if (!text) return void setTyped({ key: anchor.key, text: boxText, need: true });
    // At once: the box goes; taken back if the server says no.
    box.current = null;
    setUi((u) => ({ ...u, draft: null }));
    setTyped({ key: "", text: "", need: false });
    try {
      await post(anchor, text, send);
      if (shell.on) letGo(anchor);
    } catch (e) {
      console.error(e);
      setUi((u) => ({ ...u, draft: u.draft ?? anchor }));
      setTyped({ key: anchor.key, text, need: false });
    }
    await reload();
  };
  useEffect(() => {
    if (!shell.on) return;
    const was = box.current;
    box.current = ui.draft ? { draft: ui.draft, text: boxText } : null;
    if (!was || !was.text.trim() || was.draft.key === ui.draft?.key) return;
    post(was.draft, was.text.trim(), false).then(reload, (e) => {
      console.error(e);
      setUi((u) => ({ ...u, draft: was.draft }));
      setTyped({ key: was.draft.key, text: was.text, need: false });
    });
  }, [ui.draft, boxText]);
  /** A pending comment sent alone (embedded, the app hears it). */
  const sendOne = async (x) => {
    try {
      await api.comment(path, { op: "send", id: x.id });
      tell("commentsSent", { items: [sentItem(board, x)] });
    } catch (e) {
      console.error(e);
    }
    await reload();
  };
  /** In a shell: an area picked takes the box, in place of what was selected. */
  const onArea = (draft) => {
    letGo(null);
    const { x, y, width, height } = draft.rect;
    setUi((u) => ({ ...u, picking: false, draft: { ...draft, area: true, key: `area:${[x, y, width, height].map(Math.round)}` }, active: null }));
    // No box beside the place on a phone: the shell's is the one.
    if (oneBox()) tell("compose");
  };
  const reply = (id) => async (text, how) => {
    await act({ op: "say", id, text, send: how === "send" });
    if (how === "all") await sendAll();
  };

  /** Shows a thread, and brings what it is about into view. */
  const show = (id) => {
    setUi((u) => ({ ...u, open: true, draft: null, active: id }));
    const thread = threads.find((x) => x.id === id);
    const a = apiRef.current;
    if (!thread || !a) return;
    const ids = new Set(thread.elements.map((e) => e.id));
    const elements = a.getSceneElements().filter((e) => ids.has(e.id));
    if (elements.length) a.scrollToContent(elements, { fitToContent: false, animate: true });
  };
  // What a shell asks of the comments (docs/EMBED.md, section 11): true once saved, false when it was not.
  if (asks) {
    asks.current = {
      say: async (text, { send = true } = {}) => {
        const anchor = ui.draft?.area ? ui.draft : selectionDraft(apiRef.current);
        try {
          await post(anchor, text, send);
        } catch (e) {
          console.error(e);
          return false;
        }
        // The place is done with, unless words of its own are still in its box.
        if (!boxText.trim()) letGo(anchor);
        await reload();
        return true;
      },
      thread: async (id, op, text) => {
        if (op === "show") return void show(id);
        const x = threads.find((y) => y.id === id);
        if (!x || !["reply", "edit", "resolve", "send", "unsend", "drop"].includes(op)) return false;
        try {
          await api.comment(path, op === "reply" ? { op: "say", id, text, send: true } : op === "edit" ? { op, id, text } : { op, id });
        } catch (e) {
          console.error(e);
          return false;
        }
        if (op === "send" || op === "reply") tell("commentsSent", { items: [op === "send" ? sentItem(board, x) : { ...sentItem(board, x), text: text.slice(0, 2000) }] });
        await reload();
        return true;
      },
    };
  }
  const stop = (fn) => (e) => {
    e.stopPropagation();
    fn();
  };

  const card = (x) => {
    const st = stateOf(x);
    const on = x.id === ui.active;
    const isEditing = st === "pending" && editing === x.id;
    const shown = isEditing ? x.messages.slice(0, -1) : x.messages;
    return (
      <div key={x.id} className={"board-thread " + st + (on ? " on" : "")} onClick={() => !on && show(x.id)}>
        <div className="board-thread-head">
          <span className={"board-pin static" + ({ pending: " pending", answered: " replied" }[st] ?? "")}>{x.n}</span>
          <Chip x={x} />
          {x.whole && <span className="dim">{t("Whole board")}</span>}
          {isEditing && <span className="dim">{t("Editing")}</span>}
          <span className="right">
            {st === "queued" && <button className="link" onClick={stop(() => act({ op: "unsend", id: x.id }))}>{t("Withdraw")}</button>}
            {(st === "taken" || st === "answered") && <button className="link" onClick={stop(() => act({ op: "resolve", id: x.id }))}>{t("Resolve")}</button>}
          </span>
        </div>
        {shown.map((m, i) => (
          <div key={i} className={"board-message " + m.from}>
            <i>{m.from === "agent" ? t("Agent") : t("You")}</i>
            <div>{m.text}</div>
          </div>
        ))}
        {isEditing ? (
          <Composer
            edit
            autoFocus
            initial={lastOf(x).text}
            onCancel={() => setEditing(null)}
            onSubmit={async (text) => {
              await act({ op: "edit", id: x.id, text });
              setEditing(null);
            }}
          />
        ) : st === "pending" ? (
          <div className="board-acts">
            <button className="link" onClick={stop(() => setEditing(x.id))}>{t("Edit")}</button>
            <button className="link" onClick={stop(() => act({ op: "drop", id: x.id }))}>{t("Delete")}</button>
            <span className="grow" />
            <button className="small" onClick={stop(() => sendOne(x))}>{t("Send this one")}</button>
          </div>
        ) : on ? (
          <Composer key={"reply:" + x.id} placeholder={t("Reply")} onSubmit={reply(x.id)} onSendAll={sendAll} />
        ) : null}
      </div>
    );
  };

  const pending = inState(threads, "pending").sort(byQueue);
  const queued = inState(threads, "queued").sort(byQueue);
  const sent = open.filter((x) => ["taken", "answered"].includes(stateOf(x))).sort((a, b) => cmp(lastOf(b)?.at ?? "", lastOf(a)?.at ?? "") || b.n - a.n);
  // The queue in the order it goes out; those sent together in one box.
  const queue = [];
  for (let i = 0; i < queued.length; ) {
    const batch = queued[i].batch;
    let j = i + 1;
    while (batch && j < queued.length && queued[j].batch === batch) j++;
    const group = queued.slice(i, j);
    if (batch && group.length > 1) {
      queue.push(
        <div key={"batch:" + batch} className="board-batch">
          <div className="board-batch-head">
            <span>{t("Sent together: {n} · {time}", { n: group.length, time: clock(group[0].sent) })}</span>
            <span className="grow" />
            <button
              className="link"
              onClick={async () => {
                for (const y of group) await api.comment(path, { op: "unsend", id: y.id }).catch(() => {});
                await reload();
              }}
            >
              {t("Withdraw all")}
            </button>
          </div>
          {group.map(card)}
        </div>,
      );
    } else queue.push(...group.map(card));
    i = j;
  }

  return (
    <>
      {/* Embedded, Excalidraw's own selection shows what the box is about. */}
      <Pins apiRef={apiRef} threads={open} active={ui.active} draft={EMBED && !(shell.on && ui.draft?.area) ? null : ui.draft} onOpen={show} />
      {EMBED && ui.draft && !oneBox() && (
        <EmbedBox
          apiRef={apiRef}
          draft={ui.draft}
          text={boxText}
          need={typed.need && typed.key === ui.draft.key}
          onText={(text) => setTyped({ key: ui.draft.key, text, need: false })}
          onSend={() => sendBox()}
          onKeep={() => sendBox(false)}
          onAll={async () => {
            if (boxText.trim()) await sendBox(false);
            await sendAll();
          }}
          onClose={() => setUi((u) => ({ ...u, draft: null }))}
        />
      )}
      {ui.picking && (
        <Picker apiRef={apiRef} onCancel={() => setUi((u) => ({ ...u, picking: false }))} onPick={(draft) => {
          if (shell.on) return onArea(draft);
          setUi((u) => ({ ...u, picking: false, draft, open: true, active: null }));
        }} />
      )}
      {/* In a shell the list is the shell's. */}
      {ui.open && !shell.on && (
        <div className={"board-comments " + theme}>
          <div className="board-comments-head">
            <b>{t("Comments")}</b>
            <button onClick={() => setUi((u) => ({ ...u, open: false, draft: null, active: null }))} title={t("Close")}>×</button>
          </div>
          <div className={"board-agent-line" + (listening ? " on" : "")}>
            <span className="dot" aria-hidden="true" />
            <span>{listening ? t("An agent is listening. What you send goes to it now.") : t("No agent is listening. What you send waits in line, and it takes them in order next time.")}</span>
          </div>
          {ui.draft && !EMBED && (
            <div className="board-thread on">
              <div className="board-thread-head">{t("New comment")}{ui.draft.ids.length > 0 && <span className="dim"> · {t("{n} elements", { n: ui.draft.ids.length })}</span>}</div>
              <Composer autoFocus placeholder={t("What should change here? Or ask.")} onSubmit={create} onSendAll={sendAll} onCancel={() => setUi((u) => ({ ...u, draft: null }))} />
            </div>
          )}
          {open.length === 0 && (!ui.draft || EMBED) && <div className="board-comments-empty">{t("No comments yet.")}</div>}
          {pending.length > 0 && (
            <>
              <div className="board-sec"><b>{t("Pending")}</b><span className="n">{pending.length}</span><span>· {t("only you can see these; {key} sends them together", { key: KEY.all })}</span></div>
              {pending.map(card)}
            </>
          )}
          {queued.length > 0 && (
            <>
              <div className="board-sec"><b>{t("Queued")}</b><span className="n">{queued.length}</span><span>· {t("the agent takes them in order next time it checks")}</span></div>
              {queue}
            </>
          )}
          {sent.length > 0 && (
            <>
              <div className="board-sec"><b>{t("Sent")}</b><span className="n">{sent.length}</span></div>
              {sent.map(card)}
            </>
          )}
        </div>
      )}
    </>
  );
}
