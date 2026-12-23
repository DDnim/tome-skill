// The board page: `/` is the list of boards, `/b/<name>` a drawing.
//
// A drawing is Excalidraw over a file of the vault. tome-board hands the
// page the file's text and its rev; a moment after each change the page
// hands back the new text and a png of the whole drawing; and it takes the
// file again when something else wrote it (an agent's edit), marking what
// changed.
import "./asset-path.js";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  CaptureUpdateAction,
  Excalidraw,
  FONT_FAMILY,
  MainMenu,
  WelcomeScreen,
  exportToBlob,
  getCommonBounds,
  restoreElements,
  sceneCoordsToViewportCoords,
} from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { api, boardUrl } from "./api.js";
import { Comments, KEY, inState, placeName, selectionDraft, useComments } from "./comments.jsx";
import { EMBED, applyTheme, host, hostScheme, loadShell, maybeReady, shell, shown, staying, tell } from "./embed.js";
import { emptyText, parseFile, sceneSignature, sceneToSave, serializeFile } from "./format.js";
import { excalidrawLang, t } from "./i18n.js";
import { Library } from "./library.jsx";
import { overlayBus, useRedraw } from "./overlay.js";
import { changedIds } from "./regions.js";
import { changesOf, outsideEdit, selectedOf } from "./shell.js";

const SAVE_DELAY = 800;
const THEME_KEY = "tome-board-theme";

/** Excalidraw's font names by id, and the CJK hand-drawn face Excalifont falls back to. */
const FONT_NAMES = Object.fromEntries(Object.entries(FONT_FAMILY).map(([name, id]) => [id, name]));
const CJK_HAND_DRAWN = "Xiaolai";

/**
 * Loads the fonts the text is drawn with: a picture made before they are
 * (just opened, or an agent's new text) falls back to a serif. At most 3s.
 */
async function loadTextFonts(elements) {
  const loads = [];
  for (const e of elements) {
    if (e.type !== "text" || e.isDeleted || !FONT_NAMES[e.fontFamily]) continue;
    const families = [FONT_NAMES[e.fontFamily]];
    if (e.fontFamily === FONT_FAMILY.Excalifont) families.push(CJK_HAND_DRAWN);
    for (const f of families) loads.push(document.fonts.load(`${e.fontSize || 20}px "${f}"`, e.text || "a").catch(() => []));
  }
  if (loads.length === 0) return;
  await Promise.race([Promise.all(loads), new Promise((done) => setTimeout(done, 3000))]);
}

/** A png (base64) of the whole drawing on a light background; "" when nothing is drawn. */
async function pngBase64(elements, appState, files) {
  const live = elements.filter((e) => !e.isDeleted);
  if (live.length === 0) return "";
  await loadTextFonts(live);
  const blob = await exportToBlob({
    elements: live,
    appState: { ...appState, exportBackground: true, exportWithDarkMode: false, viewBackgroundColor: appState.viewBackgroundColor || "#ffffff" },
    files,
    mimeType: "image/png",
    exportPadding: 24,
    getDimensions: (w, h) => {
      // Big enough to read, not a huge file: the longer side at most 2400px.
      const scale = Math.min(2, 2400 / Math.max(w, h, 1));
      return { width: w * scale, height: h * scale, scale };
    },
  });
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

function savedTheme() {
  // Embedded: the app's.
  if (EMBED && hostScheme(host?.theme)) return hostScheme(host.theme);
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // No storage (a private window): the system's.
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Embedded: the words for the app's footer (what to do on this page). */
const embedHint = () => t("Draw on the board; select shapes (click or drag a box) to write how to change them");
if (EMBED) setTimeout(() => maybeReady(embedHint()), 4000);

/**
 * Embedded: whether Excalidraw takes an Esc itself (a selection to drop, text or a line being edited, a shape being
 * drawn, a tool to put down, a menu, a popup, a dialog or a sidebar to close).
 */
function drawingTakesEscape(a) {
  if (!a) return false;
  const s = a.getAppState();
  if (Object.values(s.selectedElementIds || {}).some(Boolean)) return true;
  if (s.editingTextElement || s.editingLinearElement || s.newElement || s.multiElement || s.croppingElementId) return true;
  if (s.openMenu || s.openPopup || s.openDialog || s.openSidebar || s.contextMenu || s.showHyperlinkPopup) return true;
  if (s.activeTool && !["selection", "lasso"].includes(s.activeTool.type)) return true;
  return Boolean(document.querySelector(".excalidraw .dropdown-menu, .excalidraw .popover, .excalidraw .context-menu, .excalidraw-eye-dropper-preview, .excalidraw .Modal"));
}

/** Over the canvas: green frames around the elements changed from outside. */
function Overlay({ apiRef, changed }) {
  useRedraw();
  const a = apiRef.current;
  if (!a || changed.length === 0) return null;
  const appState = a.getAppState();
  const zoom = appState.zoom.value;
  const live = new Map(a.getSceneElements().map((e) => [e.id, e]));
  return (
    <div className="board-overlay">
      {changed.map((id) => live.get(id)).filter(Boolean).map((e) => {
        const [x1, y1, x2, y2] = getCommonBounds([e]);
        const p = sceneCoordsToViewportCoords({ sceneX: x1 - 6 / zoom, sceneY: y1 - 6 / zoom }, appState);
        return <div key={e.id} className="board-changed" style={{ left: p.x, top: p.y, width: (x2 - x1) * zoom + 12, height: (y2 - y1) * zoom + 12 }} />;
      })}
    </div>
  );
}

/** One drawing: `file` is {path, text, rev, file, png} as tome-board read it. */
function Board({ name, file }) {
  const [api_, setApi] = useState(null);
  const [changed, setChanged] = useState([]);
  const [status, setStatus] = useState({ kind: "saved" });
  const [gone, setGone] = useState(false);
  /** In a shell: the edits from outside since the person last looked: [{id, at, ids, added, edited, removed}]. */
  const [edits, setEdits] = useState([]);
  const boardName = name.split("/").pop();
  const comments = useComments(file.path, boardName);
  const [commentUi, setCommentUi] = useState({ open: false, picking: false, draft: null, active: null });
  const [theme, setTheme] = useState(savedTheme);
  // Embedded: the scheme the app asks for (Excalidraw follows it).
  const [hostTheme, setHostTheme] = useState(() => (EMBED ? savedTheme() : null));
  const uiRef = useRef(commentUi);
  uiRef.current = commentUi;
  /** Embedded: the tool a pointer went down with (a selection, or a shape being drawn). */
  const downTool = useRef(null);
  const [opened, setOpened] = useState(() => ({ parsed: parseFile(file.text, file.path), key: 1 }));
  const apiRef = useRef(null);
  apiRef.current = api_;
  const parsedRef = useRef(opened.parsed);
  const revRef = useRef(file.rev);
  /** The text last handed to tome-board: the wait's answer with it is our own save. */
  const sentRef = useRef(file.text);
  const savedSig = useRef("");
  const timer = useRef(null);
  const saving = useRef(Promise.resolve());

  /** The file as something else wrote it: its scene replaces ours, keeping the view; ⌘Z undoes it. */
  const takeOutside = useCallback((text, rev) => {
    revRef.current = rev;
    sentRef.current = text;
    clearTimeout(timer.current);
    timer.current = null;
    const a = apiRef.current;
    let parsed;
    try {
      parsed = parseFile(text, file.path);
    } catch (e) {
      setStatus({ kind: "error", message: String(e.message || e) });
      return;
    }
    parsedRef.current = parsed;
    if (!a) {
      // Still opening: open the new text instead.
      savedSig.current = "";
      setOpened((o) => ({ parsed, key: o.key + 1 }));
      return;
    }
    const before = a.getSceneElements();
    // An agent edits text without measuring it: the widths are measured again here.
    const elements = restoreElements(parsed.scene.elements || [], null, { refreshDimensions: true, repairBindings: true });
    const files = Object.values(parsed.scene.files || {});
    if (files.length) a.addFiles(files);
    a.updateScene({ elements, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    // By what they are, not their version: an agent rarely bumps it.
    const ids = changedIds(before, a.getSceneElements());
    if (shell.on) {
      // In a shell they stay until the person says they looked.
      const edit = outsideEdit(before, a.getSceneElements(), ids);
      setChanged((c) => [...new Set([...c, ...ids])]);
      if (edit.added + edit.edited + edit.removed) setEdits((x) => [...x, { id: crypto.randomUUID(), at: new Date().toISOString(), ...edit }].slice(-50));
    } else setChanged(ids);
    savedSig.current = sceneSignature(a.getSceneElementsIncludingDeleted(), a.getFiles());
    setStatus({ kind: "saved" });
    // Written again in this page's shape (the Text Elements from the scene) and with a new picture.
    savedSig.current = "";
    save();
  }, [file.path]);

  const save = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = null;
    // One save at a time, each from the rev the one before it made.
    saving.current = saving.current.then(async () => {
      const a = apiRef.current;
      if (!a) return;
      const elements = a.getSceneElementsIncludingDeleted();
      const files = a.getFiles();
      const sig = sceneSignature(elements, files);
      if (sig === savedSig.current) return;
      const appState = a.getAppState();
      const text = serializeFile(parsedRef.current, sceneToSave(elements, appState, files));
      setStatus({ kind: "saving" });
      let png = "";
      try {
        png = await pngBase64(elements, appState, files);
      } catch (e) {
        console.error("png", e);
      }
      sentRef.current = text;
      try {
        const { rev } = await api.save(file.path, text, revRef.current, png);
        revRef.current = rev;
        savedSig.current = sig;
        setStatus({ kind: "saved" });
      } catch (e) {
        if (e.code === "Conflict") {
          // Someone else wrote it first: theirs is taken (the wait hands it over).
          sentRef.current = "";
          return;
        }
        setStatus({ kind: "error", message: String(e.message || e) });
      }
    });
    return saving.current;
  }, [file.path]);

  // Waits for the file to change under the page. Embedded and out of sight (the app shows something else), no
  // request stays open: the wait is called off, and asked again (from the rev in hand) once the page shows.
  useEffect(() => {
    const stop = new AbortController();
    let waiting = null;
    const hide = () => document.hidden && waiting?.abort();
    if (EMBED) document.addEventListener("visibilitychange", hide);
    stop.signal.addEventListener("abort", () => waiting?.abort());
    (async () => {
      while (!stop.signal.aborted) {
        if (EMBED && document.hidden) await shown();
        if (stop.signal.aborted) return;
        waiting = EMBED ? new AbortController() : null;
        try {
          const r = await api.wait(file.path, revRef.current, waiting?.signal ?? stop.signal);
          if (stop.signal.aborted) return;
          if (r.rev === null) return setGone(true);
          if (r.rev === revRef.current) continue;
          if (r.text === sentRef.current) revRef.current = r.rev;
          else takeOutside(r.text, r.rev);
        } catch (e) {
          if (stop.signal.aborted) return;
          if (EMBED && e?.name === "AbortError") continue;
          await new Promise((done) => setTimeout(done, 2000));
        }
      }
    })();
    return () => {
      stop.abort();
      document.removeEventListener("visibilitychange", hide);
    };
  }, [file.path, takeOutside]);

  useEffect(() => {
    document.title = name.split("/").pop();
    document.body.classList.add("drawing");
    // Leaving with a change not yet handed over: now.
    const leave = () => timer.current && save();
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", leave);
    return () => {
      document.body.classList.remove("drawing");
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", leave);
    };
  }, [name, save]);
  useEffect(() => overlayBus.emit(), [changed, comments.threads, commentUi]);

  // ---- in an app's shell: what it is told (docs/EMBED.md, sections 9–12) ----
  const asks = useRef({});
  const stateWords = status.kind === "saving" ? t("Saving…") : status.kind === "error" ? t("Not saved") : t("Saved");
  const tellShell = useRef(() => {});
  tellShell.current = () => {
    const a = apiRef.current;
    if (!shell.on || !a) return;
    const elements = a.getSceneElements();
    shell.tell("work", { kind: "board", title: boardName, path: file.file });
    shell.tell("tools", { items: [{ type: "button", id: "area", label: t("Pick an area"), main: commentUi.picking }] });
    shell.tell("zoom", { now: Math.round(a.getAppState().zoom.value * 100) / 100 });
    shell.tell("selected", selectedOf({ chosen: commentUi.draft?.area ? commentUi.draft : selectionDraft(a), elements, nameOf: placeName, state: stateWords }));
    shell.tell("threads", shell.threads(comments.threads.map((x) => ({ ...x, anchor: x.whole ? null : x.elements })), {
      active: commentUi.active,
      listening: comments.listening,
      nameOf: (at) => ({ board: "", where: at ? placeName(at) : t("Whole board") }),
    }));
    shell.tell("changes", { items: changesOf(edits, elements, placeName), clear: { type: "button", id: "seen", label: t("Mark all as seen") } });
  };
  useEffect(() => {
    if (!shell.on) return;
    let due = 0;
    // Once for all that moves in a moment.
    const soon = () => {
      due ||= setTimeout(() => {
        due = 0;
        tellShell.current();
      }, 30);
    };
    overlayBus.listeners.add(soon);
    // A comment the agent took and says nothing of for a while no longer shows as worked on.
    const minute = setInterval(() => overlayBus.emit(), 60000);
    soon();
    return () => {
      clearTimeout(due);
      clearInterval(minute);
      overlayBus.listeners.delete(soon);
    };
  }, []);
  useEffect(() => {
    if (shell.on) overlayBus.emit();
  }, [api_, status, edits, comments.listening]);
  /** In a shell: a place is done with: the shapes selected, or the area picked (`of` null: whatever is). */
  const letGo = (of) => {
    const a = apiRef.current;
    if (!of?.area) a?.updateScene({ appState: { selectedElementIds: {}, selectedGroupIds: {} }, captureUpdate: CaptureUpdateAction.NEVER });
    setCommentUi((u) => (u.draft ? { ...u, draft: null } : u));
  };
  const seeEdit = (id) => {
    const a = apiRef.current;
    const ids = new Set(edits.find((x) => x.id === id)?.ids);
    const elements = a?.getSceneElements().filter((e) => ids.has(e.id)) ?? [];
    if (elements.length) a.scrollToContent(elements, { fitToContent: false, animate: true });
  };
  const shellAsks = {
    zoomBy: (k) => {
      const a = apiRef.current;
      if (!a) return;
      const s = a.getAppState();
      const value = Math.min(30, Math.max(0.1, s.zoom.value * k));
      // Around the middle: the point there stays.
      const shift = (px) => px / 2 / value - px / 2 / s.zoom.value;
      a.updateScene({ appState: { zoom: { value }, scrollX: s.scrollX + shift(s.width), scrollY: s.scrollY + shift(s.height) }, captureUpdate: CaptureUpdateAction.NEVER });
    },
    fit: () => {
      const a = apiRef.current;
      const elements = a?.getSceneElements() ?? [];
      if (elements.length) a.scrollToContent(elements, { fitToContent: true, animate: true });
    },
    act: (name) => {
      if (name === "area") setCommentUi((u) => ({ ...u, picking: !u.picking }));
      else if (name === "seen") {
        setChanged([]);
        setEdits([]);
      } else if (String(name).startsWith("see:")) seeEdit(name.slice("see:".length));
    },
    say: (text, how) => asks.current.say(text, how),
    thread: (id, op, text) => asks.current.thread(id, op, text),
    unpoint: () => {
      letGo(null);
      setCommentUi((u) => ({ ...u, draft: null, active: null, picking: false }));
    },
  };
  const shellAsksRef = useRef(shellAsks);
  shellAsksRef.current = shellAsks;

  // ---- embedded in an app ----
  const closeBubble = useCallback(() => setCommentUi((u) => ({ ...u, draft: null, active: null })), []);
  const bubbleOpen = Boolean(commentUi.draft) || Boolean(commentUi.open && commentUi.active);
  useEffect(() => {
    if (EMBED) tell("bubble", { open: bubbleOpen });
  }, [bubbleOpen]);
  const openCount = comments.threads.filter((x) => !x.resolved).length;
  const pendingNow = inState(comments.threads, "pending").length;
  useEffect(() => {
    if (EMBED) tell("counts", { pending: pendingNow, open: openCount });
  }, [pendingNow, openCount]);
  const sendAllRef = useRef(comments.sendAll);
  sendAllRef.current = comments.sendAll;
  const reloadRef = useRef(comments.reload);
  reloadRef.current = comments.reload;
  useEffect(() => {
    if (!EMBED) return;
    window.tomeEmbed = {
      setTheme: (theme) => {
        applyTheme(theme);
        if (hostScheme(theme)) setHostTheme(hostScheme(theme));
      },
      closeBubble,
      sendAll: () => void sendAllRef.current(),
      showPanel: (on) => setCommentUi((u) => ({ ...u, open: on ?? !u.open, active: (on ?? !u.open) ? u.active : null })),
      ...(shell.on ? Object.fromEntries(Object.keys(shellAsks).map((name) => [name, (...args) => shellAsksRef.current[name](...args)])) : {}),
    };
    // Shown again: the comments now (the drawing's wait asks again by itself).
    const back = () => !document.hidden && reloadRef.current();
    document.addEventListener("visibilitychange", back);
    // Esc, in order: the comment box (or a thread), the list of comments, what Excalidraw takes itself; else the app's.
    const key = (e) => {
      if (e.key !== "Escape" || e.isComposing) return;
      const el = e.target;
      // A box of the list being written in takes its own Esc.
      if (el?.closest?.(".board-comments") && el.closest("textarea, input")) return;
      const u = uiRef.current;
      // An area being picked takes its own Esc (in a shell; without one there is no picking here).
      if (shell.on && u.picking) return;
      if (u.draft || (u.active && (u.open || shell.on))) {
        e.preventDefault();
        e.stopPropagation();
        return closeBubble();
      }
      if (u.open && !shell.on) {
        e.preventDefault();
        e.stopPropagation();
        return setCommentUi((v) => ({ ...v, open: false }));
      }
      if (el?.closest?.("textarea, input, select, [contenteditable='true']")) return;
      if (drawingTakesEscape(apiRef.current)) return;
      tell("escapeUnhandled");
    };
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      document.removeEventListener("visibilitychange", back);
    };
  }, [closeBubble]);

  /** Embedded: a selection made with the pointer (a click, or a box dragged) takes the comment box; nothing selected, an empty box goes. */
  const selectionSettled = () => {
    const a = apiRef.current;
    const tool = downTool.current;
    downTool.current = null;
    if (!a || !tool || !["selection", "lasso"].includes(tool.type)) return;
    const s = a.getAppState();
    if (s.editingTextElement || s.editingLinearElement || s.newElement || s.multiElement) return;
    const draft = selectionDraft(a);
    if (!draft) return setCommentUi((u) => ({ ...u, draft: null }));
    const key = [...draft.ids].sort().join(",");
    setCommentUi((u) => (u.draft?.key === key ? u : { ...u, draft: { ...draft, key }, active: null }));
  };
  /** A comment on what is selected; nothing selected: on the area dragged next. */
  const startComment = () => {
    const draft = apiRef.current ? selectionDraft(apiRef.current) : null;
    setCommentUi((u) => (draft ? { ...u, open: true, picking: false, draft, active: null } : { ...u, picking: !u.picking, draft: null }));
  };
  const openComments = comments.threads.filter((x) => !x.resolved).length;
  const pendingCount = inState(comments.threads, "pending").length;
  const queuedCount = inState(comments.threads, "queued").length;

  const copy = (text) => navigator.clipboard?.writeText(text).then(() => setStatus((s) => ({ ...s, note: t("Copied") })), () => {});
  useEffect(() => {
    if (!status.note) return;
    const id = setTimeout(() => setStatus((s) => ({ ...s, note: "" })), 1500);
    return () => clearTimeout(id);
  }, [status.note]);

  if (gone) return <Missing message={t("This board's file was removed.")} />;

  const initial = {
    elements: restoreElements(opened.parsed.scene.elements || [], null, { refreshDimensions: true, repairBindings: true }),
    appState: { ...(opened.parsed.scene.appState || {}), theme: savedTheme() },
    files: opened.parsed.scene.files || {},
    scrollToContent: true,
  };

  return (
    <>
      <Excalidraw
        key={opened.key}
        initialData={initial}
        excalidrawAPI={(a) => {
          setApi(a);
          apiRef.current = a;
          // Embedded: the app hears the drawing is up (after its first paint, or a moment).
          if (EMBED) setTimeout(() => maybeReady(embedHint()), 0);
          // What was opened counts as saved.
          setTimeout(() => {
            savedSig.current = sceneSignature(a.getSceneElementsIncludingDeleted(), a.getFiles());
          }, 0);
        }}
        langCode={excalidrawLang}
        {...(EMBED ? { theme: hostTheme, onPointerDown: (tool) => void (downTool.current = tool), onPointerUp: () => void setTimeout(selectionSettled, 0) } : {})}
        onScrollChange={() => overlayBus.emit()}
        onChange={(elements, appState, files) => {
          overlayBus.emit();
          setTheme(appState.theme);
          // Embedded, the scheme is the app's: not remembered as the person's choice.
          if (!EMBED) {
            try {
              localStorage.setItem(THEME_KEY, appState.theme);
            } catch {
              // No storage: not remembered.
            }
          }
          if (sceneSignature(elements, files) === savedSig.current) return;
          clearTimeout(timer.current);
          timer.current = setTimeout(save, SAVE_DELAY);
        }}
        UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, export: false, toggleTheme: !EMBED, saveAsImage: !EMBED } }}
        renderTopRightUI={() => EMBED ? (
          // Embedded: the app has the name, the agent and the comments; only what is wrong with the file shows here.
          (status.kind === "error" || (changed.length > 0 && !shell.on)) && (
            <div className="board-status">
              {status.kind === "error" && <span className="bad" title={status.message}>{t("Not saved")}</span>}
              {changed.length > 0 && !shell.on && (
                <button onClick={() => setChanged([])} title={t("Clear")}>{t("{n} changed from outside", { n: changed.length })} ×</button>
              )}
            </div>
          )
        ) : (
          <div className="board-status">
            <b>{name.split("/").pop()}</b>
            {status.note ? <span>{status.note}</span>
              : status.kind === "saving" ? <span>{t("Saving…")}</span>
              : status.kind === "error" ? <span className="bad" title={status.message}>{t("Not saved")}</span>
              : <span>{t("Saved")}</span>}
            {changed.length > 0 && (
              <button onClick={() => setChanged([])} title={t("Clear")}>{t("{n} changed from outside", { n: changed.length })} ×</button>
            )}
            <div className={"board-agent" + (comments.listening ? " on" : queuedCount ? " queued" : "")}>
              <i className="dot" aria-hidden="true" />
              {comments.listening ? t("Agent Online") : queuedCount ? <><strong>{t("{n} queued", { n: queuedCount })}</strong> · {t("Agent Offline")}</> : t("Agent Offline")}
            </div>
            <button className="sendall" disabled={pendingCount === 0} onClick={() => comments.sendAll()}>
              {t("Send all")} <i className="n">{pendingCount}</i>{pendingCount > 0 && <kbd>{KEY.all}</kbd>}
            </button>
            <button className={"plain" + (commentUi.picking ? " on" : "")} onClick={startComment}>{t("Interact")}</button>
            <button className={"plain" + (commentUi.open ? " on" : "")} onClick={() => setCommentUi((u) => ({ ...u, open: !u.open, draft: null, active: null }))} title={t("Comments")}>
              {openComments}
            </button>
          </div>
        )}
      >
        {EMBED ? (
          // Embedded: the drawing alone (no other boards, no paths of this machine, the app's scheme).
          <MainMenu>
            <MainMenu.DefaultItems.SearchMenu />
            <MainMenu.DefaultItems.ClearCanvas />
            <MainMenu.DefaultItems.Help />
            <MainMenu.Separator />
            <MainMenu.DefaultItems.ChangeCanvasBackground />
          </MainMenu>
        ) : (
          <MainMenu>
            <MainMenu.ItemLink href="/">{t("All boards")}</MainMenu.ItemLink>
            <MainMenu.Item onSelect={() => copy(file.png)}>{t("Copy picture path")}</MainMenu.Item>
            <MainMenu.Item onSelect={() => copy(file.file)}>{t("Copy file path")}</MainMenu.Item>
            <MainMenu.Separator />
            <MainMenu.DefaultItems.SaveAsImage />
            <MainMenu.DefaultItems.SearchMenu />
            <MainMenu.DefaultItems.ClearCanvas />
            <MainMenu.DefaultItems.Help />
            <MainMenu.Separator />
            <MainMenu.DefaultItems.ToggleTheme />
            <MainMenu.DefaultItems.ChangeCanvasBackground />
          </MainMenu>
        )}
        <WelcomeScreen>
          <WelcomeScreen.Hints.ToolbarHint />
          {!EMBED && <WelcomeScreen.Hints.MenuHint />}
          {!EMBED && <WelcomeScreen.Hints.HelpHint />}
        </WelcomeScreen>
      </Excalidraw>
      <Overlay apiRef={apiRef} changed={changed} />
      <Comments
        apiRef={apiRef}
        path={file.path}
        board={boardName}
        theme={theme}
        comments={comments}
        ui={commentUi}
        setUi={setCommentUi}
        asks={asks}
        letGo={letGo}
        picture={(elements) => pngBase64(elements, apiRef.current.getAppState(), apiRef.current.getFiles())}
      />
    </>
  );
}

function Missing({ message, onCreate }) {
  return (
    <div className="missing">
      <div>{message}</div>
      <div className="missing-actions">
        {onCreate && <button className="primary" onClick={onCreate}>{t("Create it")}</button>}
        <a href={staying("/")}>{t("All boards")}</a>
      </div>
    </div>
  );
}

/** `/b/<name>`: the drawing of that name, or the offer to make it. */
function BoardRoute({ name }) {
  const [state, setState] = useState({ kind: "loading" });
  useEffect(() => {
    api.board(name).then(
      (file) => setState({ kind: "open", file }),
      (e) => setState(e.code === "NotFound" ? { kind: "missing" } : { kind: "error", message: String(e.message || e) }),
    );
  }, [name]);
  if (state.kind === "loading") return null;
  if (state.kind !== "open" && EMBED) maybeReady(embedHint());
  if (state.kind === "open") return <Board name={name} file={state.file} />;
  if (state.kind === "error") return <Missing message={`${t("The board could not be opened.")} ${state.message}`} />;
  const create = async () => {
    try {
      const made = await api.create(name.split("/").pop(), emptyText());
      location.replace(staying(boardUrl(made.name)));
    } catch (e) {
      setState({ kind: "error", message: String(e.message || e) });
    }
  };
  return <Missing message={t("There is no board named “{name}”.", { name })} onCreate={create} />;
}

function nameFromPath(pathname) {
  if (!pathname.startsWith("/b/")) return null;
  try {
    return pathname.slice(3).split("/").map(decodeURIComponent).filter(Boolean).join("/") || null;
  } catch {
    return null;
  }
}

const name = nameFromPath(location.pathname);
// Embedded on the list of boards (or a drawing that is not there): ready at once.
if (EMBED && !name) maybeReady(embedHint());
const start = () => createRoot(document.getElementById("root")).render(name ? <BoardRoute name={name} /> : <Library />);
if (EMBED && host?.shell) loadShell().then(start);
else start();
