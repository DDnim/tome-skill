// The page: `/` lists the opened projects, `/p/<id>` shows one. Left: the
// views (Now, Board, List, Tree, People) and filters (milestones, labels,
// repos; a Project's iterations and single-select fields). Middle: Now (what
// waits for the person, grouped by why) with the chosen item beside it, Board
// (a column a stage the facts give, or an option of a Project's field, with
// where the facts put a card that is behind), List (a line an item,
// checkable, grouped), Tree (the sub-issues as they nest), or People (a block
// a person, or an option of a Project's single-select field: what is theirs
// by stage, summed, and what was done lately). Board, Tree and People are
// worked out by the server; the page draws them. Right: Comments, Review (the project's
// troubles; one lights its items up) and Changes (what the agent proposed,
// dashed until the person checks it and presses Apply; what was sent, with
// Undo). The person points at an item, the checked ones, a group, a finding,
// a part of an item (a check, a review thread, a file) or a proposal and
// comments; an agent answers. The person marks items with keys too (L
// labels, M a milestone, A assignees, E close or reopen; in a Project S the
// Status, ⇧S another field): dashed on the rows and in Comments' "Not sent
// yet" until they send them; this page's server sends them, never an agent.
// The page writes to GitHub (through its server) only what the person
// clicks: Apply of the proposals they checked, each exactly as shown here,
// their marks, Undo, and, on this computer only, what cannot be taken back
// (a merge, a branch or an issue deleted, an issue moved, a review), each
// with its own button and a second one after its facts are read again.

import { appliesOnKeys, arrive, canSend, checked, freshness, groupHead, lookAt, problemText, proposalBody, proposalHead, reasonText, retryIn, setChecked } from "./changes.js";
import { OPEN as MARK_OPEN, confirmBody, filterOptions, markProblem, markRefused, markRequest, markWords, marksOn, methodWord, noteText, noUndoWord, ownFacts as factRows, ownOpenWord, ownSendWord, ownWhy, pendingEntries, pickerFor, sendableMarks, targetsOf, undoText, waitIn } from "./marks.js";
import { inOrder, layoutOf, railCount, shownBy } from "./saved.js";
import { draftLine, firstLines, lacksNote, loginWords, oldUpdateText, statusClass, statusText, updateLine, viewRefused, whoOf, whoText } from "./updates.js";
import { fill, tables } from "./words.js";

// ---- embedded in an app ----
// `?embed=team`, or a host object an app put in before the page's scripts
// (`window.tomeHost`: `{embed, lang, theme, post(message)}`). Then the page is
// the project alone: no top bar of its own (only its views, filters, Review,
// Changes and Comments), the host's colours and language; it tells the host
// what happens (`post`) and the host drives it (`window.tomeEmbed`). Without
// either, nothing below changes the page.
const host = window.tomeHost ?? null;
const EMBED = new URLSearchParams(location.search).get("embed") === "team" || Boolean(host?.embed);
/** Tells the host (embedded, through the `post` it put in): `ready`, `commentsSent`, `escapeUnhandled`, `bubble`, `board`, `counts`, `serverLost`, `serverBack`. */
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
  if (theme.scheme === "dark" || theme.scheme === "light") {
    style.setProperty("color-scheme", theme.scheme);
    // The page's own colours the host does not send (warnings, merged…) follow its scheme, not the browser's.
    document.documentElement.dataset.scheme = theme.scheme;
  }
}
if (EMBED) {
  document.documentElement.classList.add("embed");
  applyTheme(host?.theme);
}
const language = (EMBED && host?.lang) || navigator.language || "en";
const lang = language.startsWith("zh") ? "zh" : language.startsWith("ja") ? "ja" : "en";
function t(text, values = {}) {
  return fill(tables[lang]?.[text] ?? text, values);
}

// In an app's shell (docs/EMBED.md, sections 9-12): what goes around the project is told to it as data; here are
// the project, the pins, the box beside a place, and Changes (each proposal whole, before the person sends it).
// Asked for only in a shell: a server that still runs from before this file has no such file.
const shell = EMBED && host?.shell ? (await import("/__tome/embed.js")).shellOf(host, tell) : { on: false, tell() {} };

// Embedded: the host hears `ready` once, when the project is drawn (or after a few seconds: GitHub may be slow).
let toldReady = false;
function sayReady() {
  if (!EMBED || toldReady) return;
  toldReady = true;
  // After the next paint; a page drawn off screen paints no frame, so a timer too.
  let said = false;
  const go = () => {
    if (said) return;
    said = true;
    tell("ready", { hint: t("Choose an issue or pull request and press C to comment; click a check, a file or a review to comment on it.") });
  };
  requestAnimationFrame(() => requestAnimationFrame(go));
  setTimeout(go, 120);
}
if (EMBED) setTimeout(sayReady, 4000);

// ---- the server ----

const WRITE = { "content-type": "application/json", "x-tome-project": "1" };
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
    e.fix = body?.fix ?? null;
    // What this GitHub lacks, when that is why (an older GitHub Enterprise Server).
    e.lacks = body?.lacks ?? null;
    throw e;
  }
  return body;
}
const q = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v !== null && v !== undefined)).toString();
const api = {
  projects: () => call("/api/projects"),
  // Embedded, the polling is aborted while the page is out of sight (`signal`).
  project: (id, rev, signal) => call("/api/project?" + q({ id, rev }), signal ? { signal } : undefined),
  item: (id, key, fresh) => call("/api/item?" + q({ id, key, fresh: fresh ? 1 : null })),
  people: (id, params) => call("/api/people?" + q({ id, ...params })),
  board: (id, params) => call("/api/board?" + q({ id, ...params })),
  tree: (id, params) => call("/api/tree?" + q({ id, ...params })),
  // A saved view picked: the items GitHub says it picks (asked once per view and sync).
  view: (id, view) => call("/api/view?" + q({ id, view })),
  sync: (id) => call("/api/sync?" + q({ id }), { method: "POST", headers: WRITE, body: "{}" }),
  undo: (id, change) => call("/api/undo?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify({ change }) }),
  comments: (id, signal) => call("/api/comments?" + q({ id }), signal ? { signal } : undefined),
  comment: (id, body) => call("/api/comments?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
  // The proposals the person checked, with the rev of what they saw: sent by the server's process, one by one.
  apply: (id, picks) => call("/api/proposals/send?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify({ picks }) }),
  leave: (id, proposal) => call("/api/proposals/leave?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify({ proposal }) }),
  // The person's own marks: kept on the server until they send them; this page's server sends them.
  markSet: (id, body) => call("/api/marks/set?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
  markDrop: (id, mark) => call("/api/marks/drop?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify({ mark }) }),
  markSend: (id, picks) => call("/api/marks/send?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify({ picks }) }),
  markMove: (id, moves) => call("/api/marks/move?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify({ moves }) }),
  assignable: (id, repo, text) => call("/api/assignable?" + q({ id, repo, q: text })),
  // What cannot be taken back (this computer only): its facts read now, a merge asked from a pull request, the second click.
  facts: (id, proposal) => call("/api/proposals/facts?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify({ proposal }) }),
  own: (id, body) => call("/api/proposals/own?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
  confirm: (id, body) => call("/api/proposals/confirm?" + q({ id }), { method: "POST", headers: WRITE, body: JSON.stringify(body) }),
};

// ---- small things ----

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const root = document.getElementById("root");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const gone = (text) => {
  root.innerHTML = `<div class="center"><div>${esc(text)}</div><a href="/">${esc(t("All projects"))}</a></div>`;
  sayReady();
};
/** The Board's name; in a shell another word for it in 中文 and 日本語 where the app has its own use for this one. */
const boardName = () => (shell.on && lang !== "en" ? t("Board columns") : t("Board"));
const pad = (n) => String(n).padStart(2, "0");
const clock = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const day = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(lang === "en" ? "en-US" : lang, { month: "short", day: "numeric" });
};
const ago = (iso) => {
  if (!iso) return "";
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 60 ? `${m}m` : m < 48 * 60 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};
const initials = (login) => String(login ?? "?").replace(/\[bot\]$/, "").replace(/[^A-Za-z0-9]/g, "").slice(0, 2) || "?";
const hue = (s) => [...String(s)].reduce((n, c) => n + c.charCodeAt(0), 0) % 4 + 1;
const avatar = (login) => `<span class="av c${hue(login)}" title="${esc(login)}">${esc(initials(login))}</span>`;
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
/** The page opened on this computer (not shared over Tailscale): only here is what cannot be taken back sent. */
const LOCAL = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
/** The keys: send one, keep it pending, send everything pending. */
const KEY = MAC ? { send: "⌘↵", pend: "⌥↵", all: "⇧⌘↵" } : { send: "Ctrl+↵", pend: "Alt+↵", all: "Ctrl+Shift+↵" };
function keyAction(e) {
  if (e.key !== "Enter" || e.isComposing) return null;
  if ((e.metaKey || e.ctrlKey) && e.shiftKey) return "all";
  if (e.metaKey || e.ctrlKey) return "send";
  if (e.altKey) return "pend";
  return null;
}

// What a comment waits for (the same rules as the server's, the same in every tome skill).
const lastOf = (x) => x.messages[x.messages.length - 1];
const commentState = (x) => (lastOf(x)?.from !== "user" ? "answered" : !x.sent ? "pending" : !x.taken ? "queued" : "taken");
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const byQueue = (a, b) => cmp(a.sent ?? "", b.sent ?? "") || cmp(lastOf(a)?.at ?? "", lastOf(b)?.at ?? "") || a.n - b.n;

// ---- an item's facts in words ----

const failing = (i) => ["failure", "error"].includes(i.checks);
const STATE_WORD = { open: () => t("Open"), closed: () => t("Closed"), merged: () => t("Merged"), draft: () => t("Draft") };

/** The icon of an item, colored by its state. */
function iconOf(i) {
  if (i.kind === "draft") return `<i class="ic draft" aria-label="${esc(t("Draft item"))}"></i>`;
  if (i.kind === "pr") {
    const cls = i.state === "merged" ? "violet" : i.state === "closed" ? "bad" : i.draft ? "gray" : failing(i) ? "bad" : i.mergeable === "CONFLICTING" ? "amber" : i.bot ? "gray" : "";
    return `<i class="ic pr ${cls}" aria-label="${esc(t("Pull request"))}"></i>`;
  }
  if (i.state === "open") return `<i class="ic issue" aria-label="${esc(t("Issue"))}"></i>`;
  return `<i class="ic done${["not_planned", "duplicate"].includes(i.reason) ? " gray" : ""}" aria-label="${esc(t("Closed"))}"></i>`;
}

const CHECK_WORD = { failure: () => t("Failed"), pending: () => t("Running"), success: () => t("Passed"), skipped: () => t("Skipped"), neutral: () => t("Skipped"), cancelled: () => t("Skipped") };
const MERGE_WORD = {
  BEHIND: (base) => t("behind {base}", { base }),
  BLOCKED: () => t("blocked by the branch's rules"),
  UNSTABLE: () => t("checks not passing"),
  CLEAN: () => t("can be merged"),
  HAS_HOOKS: () => t("can be merged"),
  DRAFT: () => t("draft"),
  DIRTY: () => t("conflicts"),
};
const mergeWord = (state, base) => (state ? MERGE_WORD[state]?.(base) ?? state.toLowerCase() : "");
const REVIEW_WORD = { APPROVED: () => t("approved"), CHANGES_REQUESTED: () => t("changes requested"), REVIEW_REQUIRED: () => t("review required") };

/** A pull request's checks in a few words, colored. */
function checksText(i) {
  if (failing(i)) return `<span class="st bad">${esc(i.checkCounts ? t("{a} of {b} checks failing", { a: i.checkCounts.failing, b: i.checkCounts.total }) : t("checks failing"))}</span>`;
  if (i.checks === "pending") return `<span class="st warn">${esc(t("checks running"))}</span>`;
  if (i.checks === "success") return `<span class="st ok">${esc(t("checks passed"))}</span>`;
  return "";
}

/** Now's group of new items: in a GitHub Project with a Status field, those on its board with no Status. */
const notTriaged = (p) => (p?.project?.status ? t("New, no {field}", { field: p.project.status }) : t("New, not triaged"));
const NOW_LABEL = {
  me: {
    "review-requested": () => t("Review requested from you"),
    "needs-work": () => t("Your pull requests need work"),
    "ready-to-merge": () => t("Ready to merge"),
    "not-triaged": (p) => notTriaged(p),
    "assigned-quiet": () => t("Assigned to you, quiet for 14 days"),
    "from-bots": () => t("From bots"),
  },
  everyone: {
    "review-requested": () => t("Review requested"),
    "needs-work": () => t("Pull requests that need work"),
    "ready-to-merge": () => t("Ready to merge"),
    "not-triaged": (p) => notTriaged(p),
    "assigned-quiet": () => t("Assigned, quiet for 14 days"),
    "from-bots": () => t("From bots"),
  },
};
const RULE_LABEL = {
  "checks-failing": () => t("Checks failing"),
  conflicts: () => t("Conflicts with the base branch"),
  "ready-to-merge": () => t("Ready to merge"),
  "review-waiting": () => t("Waiting for a review for 3 days"),
  "from-bot": () => t("From bots"),
  "not-triaged": () => t("Not triaged"),
  "looks-duplicate": () => t("Looks like a duplicate"),
  "assigned-quiet": () => t("Assigned, quiet for 14 days"),
  "merged-still-open": () => t("Pull request merged, issue still open"),
  "milestone-due": () => t("Milestone due soon"),
  "main-failing": () => t("Default branch checks failing"),
  unreleased: () => t("Merged since the last release"),
  "column-behind": () => t("Column is behind the facts"),
  "no-status": () => t("No Status"),
  "not-on-board": () => t("Open in the repos, not in this project"),
  "status-update-old": (f) => t("The last status update is {n} days old", { n: f?.days ?? 7 }),
};
const RULE_GROUP = { pr: () => t("Pull requests"), issue: () => t("Issues"), repo: () => t("Repo"), project: () => t("Project") };

// ---- the list of projects ----

/** The login a project goes as, and its host when it is not github.com. */
const acctOf = (x) => {
  const w = whoOf({ name: x.host, login: x.login, via: x.via, source: x.source }, null);
  return w.login ? `<span class="acct">gh · ${esc(whoText(w, t))}${w.host ? ` <small>${esc(w.host)}</small>` : ""}</span>` : "";
};

async function showList() {
  document.title = t("Projects");
  let list;
  try {
    list = (await api.projects()).projects;
  } catch {
    return gone(t("The page could not be read."));
  }
  root.innerHTML = `<div class="projects"><h1>${esc(t("Projects"))}</h1>${
    list.length
      ? list
          .map(
            (p) =>
              `<a class="pr-row" href="/p/${p.id}"><b>${esc(p.title)}</b><span class="n">${esc(t("{n} open", { n: p.open }))}${p.now ? ` · ${esc(t("{n} wait for you", { n: p.now }))}` : ""}${p.comments ? ` · ${esc(t("{n} open comments", { n: p.comments }))}` : ""}${p.error ? ` · <span class="st warn">${esc(t("could not be read"))}</span>` : ""}</span><span class="mono">${esc(p.kind === "project" ? p.project.url : p.repos.join(" · "))}</span>${acctOf(p)}</a>`,
          )
          .join("")
      : `<p class="dim">${esc(t("No project is open. An agent opens one with the tome-project skill."))}</p>`
  }</div>`;
  sayReady();
}

// ---- one project ----

async function showProject(id) {
  let p;
  try {
    p = await api.project(id, null);
  } catch (e) {
    return gone(e.code === "NotFound" ? t("This project was closed.") : t("The page could not be read."));
  }
  const asked = new URLSearchParams(location.search).get("item");
  const state = {
    view: "now",
    who: "me",
    side: "comments",
    sel: null, // the chosen item's key
    open: null, // in List: the item shown whole
    checked: new Set(),
    group: null, // the chosen group: {group, label, items}
    finding: null, // the chosen Review finding's index
    lit: new Set(), // the items it lights up
    part: null, // the part of the item the pointer is on: {key, kind, name}
    filter: { text: "", milestone: undefined, label: undefined, repo: undefined, field: null },
    groupBy: null,
    show: "all",
    detail: null, // {key, data, error, loading}
    threads: [],
    listening: false,
    seen: "",
    active: null,
    draft: null, // the place of the comment being written, or null (the whole project)
    moved: null, // the item the person chose since that comment was started
    touched: false, // the person changed the checks or the chosen group since
    kept: new Map(), // the words written and not sent, by the place they were written for
    editing: null,
    texts: {},
    undoSaid: {},
    order: [],
    unfolded: new Set(), // the items whose long description is shown whole
    sum: null, // People: the number field summed ("none": count only; null: the project's own choice)
    by: null, // People: the single-select field it is split by (null: the assignee)
    people: null, // People as the server gave it for a filter, split and sum: {sig, data, error}
    peopleShow: new Map(), // People: how many rows a block shows (by the block's key)
    peopleDone: new Set(), // People: the blocks whose rows done lately are shown
    columns: null, // Board: what its columns are ("stage", or a Project's single-select field; null: the project's own choice)
    board: null, // Board as the server gave it for a filter and columns: {sig, data, error}
    colFold: new Map(), // Board: a column folded (true) or unfolded (false) by the person, by the column's key
    colMore: new Set(), // Board: the columns that show every card
    tree: null, // Tree as the server gave it for a filter: {sig, data, error}
    treeFold: new Set(), // Tree: the parents folded
    treeClosed: new Set(), // Tree: the parents whose closed sub-issues are shown
    sideOpen: false, // narrower than 1100px: the side panel is shown over the page
    railOpen: false, // narrower than 900px: the rail too
    propCheck: new Map(), // Changes: a proposal checked (true) or left out (false) by the person; else one that waits is checked
    propSeen: new Map(), // Changes: the rev of each proposal the person has seen (kept in this browser): only that rev is checked
    propCur: null, // Changes: the proposal the keys are on
    propFocus: false, // the keys move through the proposals (J / K, Space, C), not the items
    propOrder: [], // Changes: the proposals as they are shown
    propSaid: {}, // what the server said of a proposal it did not send, by its id ("_": of the whole Apply)
    applying: false,
    picker: null, // a key's picker: {kind, field, keys, filter, cur, extra, looking, said}
    markSaid: {}, // why the server did not send an item's marks, by the item's key
    ownOpen: null, // Changes: the one that cannot be taken back whose facts are open
    ownFacts: {}, // its facts as GitHub had them when it was opened, by the proposal: {loading, data, error, method, sending}
    ownSaid: {}, // why it was not sent, by the proposal
    saved: null, // the saved view picked: its facts and the items GitHub said it picks at that sync {…view, asked, keys, total, unknown}
    savedKept: {}, // each view's count once picked, by its number: {asked, n}
    savedBusy: null, // the view being asked
    savedBefore: null, // Board's columns and List's grouping before a view was picked
    updOpen: false, // the status update shown whole, with the earlier ones
    hand: null, // in a shell: what the person has in hand: "item", "checked", "group", "finding", "part", "proposal", or null
    held: null, // the part in hand: {key, kind, name}
    pointer: null, // the place in hand, as a comment's: {items, part?, group?, label?, proposal?}
    writing: false, // the box is beside it
    seenChange: null, // the newest change on GitHub the person said they saw
  };
  // People's split and sum are remembered for this project in this browser (none when it keeps nothing).
  const KEPT = `tome-project:people:${id}`;
  try {
    const kept = JSON.parse(localStorage.getItem(KEPT) ?? "null");
    if (typeof kept?.by === "string") state.by = kept.by;
    if (typeof kept?.sum === "string") state.sum = kept.sum;
  } catch {
    // Nothing kept, or the browser keeps nothing here.
  }
  const keepPeople = () => {
    try {
      localStorage.setItem(KEPT, JSON.stringify({ by: state.by, sum: state.sum }));
    } catch {
      // The browser keeps nothing here: the choice lasts until the page is left.
    }
  };
  // The Board's columns too.
  const KEPT_BOARD = `tome-project:board:${id}`;
  try {
    const kept = JSON.parse(localStorage.getItem(KEPT_BOARD) ?? "null");
    if (typeof kept?.columns === "string") state.columns = kept.columns;
  } catch {
    // Nothing kept.
  }
  const keepBoard = () => {
    try {
      localStorage.setItem(KEPT_BOARD, JSON.stringify({ columns: state.columns }));
    } catch {
      // Kept until the page is left.
    }
  };
  const byKey = () => new Map(p.items.map((i) => [i.key, i]));
  let items = byKey();
  const many = () => new Set(p.items.filter((i) => i.repo).map((i) => i.repo)).size > 1 || (p.repos?.length ?? 0) > 1;
  const ref = (i) => (i.kind === "draft" ? t("Draft") : many() ? `${i.repo.split("/")[1]}#${i.number}` : `#${i.number}`);
  const refOfKey = (k) => (!k ? t("Project") : items.get(k) ? ref(items.get(k)) : k.startsWith("draft:") ? t("Draft") : `#${k.split("#")[1]}`);
  const inView = (i) => (p.kind === "project" ? i.inProject === true && !i.archived : true);
  // An archived repo's issues and pull requests: GitHub lets nothing change them (a Project's fields of them still can).
  const readOnly = (i) => Boolean(i.repo && p.repoFacts?.[i.repo]?.archived);
  const roTag = (i) => (readOnly(i) ? `<span class="ro" title="${esc(t("The repo is archived: GitHub lets nothing change its issues and pull requests."))}">${esc(t("read-only"))}</span>` : "");
  const fieldDefs = () => (p.project?.fields ?? []).filter((f) => ["single", "iteration"].includes(f.type));
  /** A GitHub Project's Status field, or null (repos, or a Project without one). */
  const statusField = () => (p.kind === "project" ? p.project?.status ?? null : null);
  state.groupBy = p.kind === "project" ? (p.project?.status ? `field:${p.project.status}` : "repo") : "milestone";
  if (asked && items.has(asked)) {
    state.sel = asked;
    state.view = "list";
    state.open = asked;
  }

  root.innerHTML = `<div class="app"><header class="top"></header><nav class="rail" aria-label="${esc(t("Views and filters"))}"></nav><main class="main"></main><aside class="side" aria-label="${esc(t("Comments"))}"></aside></div>`;
  const $ = (s) => root.querySelector(s);
  const top = $(".top");
  const rail = $(".rail");
  const main = $(".main");
  const side = $(".side");
  // In a shell: the filter's box, where the view's name is without one; the box beside a place.
  const finder = document.createElement("label");
  const bubble = document.createElement("div");
  if (shell.on) {
    finder.className = "finder";
    finder.innerHTML = `<i class="ic search" aria-hidden="true"></i><input type="search" placeholder="${esc(t("Filter"))}" aria-label="${esc(t("Filter"))}">`;
    bubble.className = "pin-bubble";
    bubble.hidden = true;
    $(".app").append(finder, bubble);
  }
  const openThreads = () => state.threads.filter((x) => !x.resolved);
  const NARROW = matchMedia("(max-width: 899px)");
  const MID = matchMedia("(max-width: 1100px)");
  const app = $(".app");
  // Embedded and wider than 1100px: the side panel put away until the host asks for it or a comment starts.
  let sideOff = EMBED;
  // Embedded: the host asked for the panel (its Comments): a comment's box that closes leaves it.
  let hostPanel = false;
  const panelShown = () => (MID.matches ? state.sideOpen : !sideOff);
  let bubbleTold = false;
  /** Embedded: whether a comment is being written on a place, in the Comments shown. */
  const bubbleOpen = () => (shell.on ? state.writing : Boolean(state.draft) && state.side === "comments" && panelShown());
  function tellBubble() {
    if (!EMBED || bubbleOpen() === bubbleTold) return;
    bubbleTold = !bubbleTold;
    tell("bubble", { open: bubbleTold });
  }
  function layout() {
    app.classList.toggle("side-open", state.sideOpen);
    app.classList.toggle("rail-open", state.railOpen);
    if (EMBED) {
      if (state.sideOpen) sideOff = false;
      app.classList.toggle("side-off", sideOff);
      if (shell.on) app.classList.toggle("deciding", changesShown());
      tellBubble();
    }
  }
  /** The views whose rows open an item whole in the middle (Now shows it beside its rows). */
  const opensWhole = () => shell.on || ["board", "list", "tree", "people"].includes(state.view);
  /** Whether an item fills the middle (the open item of Board, List, Tree and People; on a narrow page, Now's too). */
  const whole = () => Boolean(state.open) && items.has(state.open) && (opensWhole() || NARROW.matches);
  for (const m of [NARROW, MID])
    m.addEventListener("change", () => {
      if (!shell.on && !NARROW.matches && state.view === "now") state.open = null;
      renderMain();
    });
  const inState = (st) => openThreads().filter((x) => commentState(x) === st);

  // -- what the filters keep --

  function passes(i) {
    const f = state.filter;
    // A saved view picked: only what GitHub said it picks (with the rest of the filter on top).
    if (state.saved && !state.saved.keys.has(i.key)) return false;
    if (f.milestone !== undefined && (i.milestone ?? null) !== f.milestone) return false;
    if (f.label !== undefined && !(f.label === null ? !i.labels?.length : (i.labels ?? []).includes(f.label))) return false;
    if (f.repo !== undefined && (i.repo ?? null) !== f.repo) return false;
    if (f.field && (i.fields?.[f.field.name] ?? null) !== f.field.value) return false;
    if (f.text) {
      const hay = `${i.title} #${i.number ?? ""} ${i.repo ?? ""} ${(i.labels ?? []).join(" ")} ${i.author} ${(i.assignees ?? []).join(" ")}`.toLowerCase();
      if (!hay.includes(f.text.toLowerCase())) return false;
    }
    return true;
  }
  /** The filter as the server reads it, for a List group's comment. */
  const serverFilter = () => {
    const f = state.filter;
    const out = {};
    if (f.milestone !== undefined) out.milestone = f.milestone ?? "none";
    if (f.label !== undefined) out.label = f.label ?? "none";
    if (f.repo !== undefined && f.repo) out.repo = f.repo;
    if (f.field) out.field = `${f.field.name}=${f.field.value ?? ""}`;
    if (f.text) out.text = f.text;
    // A saved view: its number and the sync it was asked at (the server takes that batch's items); its name for a comment.
    if (state.saved) Object.assign(out, { view: state.saved.number, asked: state.saved.asked, viewName: state.saved.name });
    return out;
  };
  const openItems = () => p.items.filter((i) => i.state === "open" && inView(i));
  const nowGroups = () =>
    (p.now?.[state.who] ?? [])
      .map((g) => ({ ...g, items: g.items.filter((k) => items.has(k) && passes(items.get(k))) }))
      .filter((g) => g.items.length);
  const pinsOf = () => {
    const pins = new Map();
    // In a shell a comment on a group has its pin on the group's head, when that is in sight.
    for (const x of openThreads()) if (!(shell.on && x.anchor?.group?.view === state.view)) for (const i of x.anchor?.items ?? []) pinned(pins, i.key, x);
    return pins;
  };
  const pinned = (pins, key, x) => pins.set(key, [...(pins.get(key) ?? []), x]);
  const PIN_LOOK = { pending: " pending", working: " working", taken: " taken", answered: " replied" };
  /** The pin of the comments at one place: the last one's number; in a shell each its own, looking as it does in the shell's list, and it opens it there. */
  const pinTag = (xs) => {
    if (!shell.on) return `<span class="pin">${xs[xs.length - 1].n}</span>`;
    const { items: told } = shell.threads(xs, { nameOf: () => ({}) });
    return told.map((x) => `<button type="button" class="pin${PIN_LOOK[x.state] ?? ""}${x.id === state.active ? " on" : ""}" data-pin="${esc(x.id)}" aria-label="${esc(`${t("Comments")} ${x.n}`)}">${x.n}</button>`).join("");
  };
  /** In a shell: the pins of the comments on a group of Now or List, on its head. */
  const groupPins = (is) => {
    const xs = shell.on ? openThreads().filter((x) => x.anchor?.group?.view === state.view && is(x.anchor.group)) : [];
    return xs.length ? pinTag(xs) : "";
  };

  // -- what the agent proposed: nothing of it is on GitHub until the person applies it in Changes --

  const proposals = () => p.proposals?.list ?? [];
  const OPEN_STATES = ["waiting", "queued", "sending", "failed", "unsure"];
  const SENDABLE = ["waiting", "failed", "unsure"];
  // What cannot be taken back is not among them: each has its own button, never Apply.
  const waitingProps = () => proposals().filter((x) => OPEN_STATES.includes(x.state) && !x.own);
  const ownProps = () => proposals().filter((x) => OPEN_STATES.includes(x.state) && x.own);
  // Checked only at the rev the person saw: one that came while Changes was open, or that the agent changed since, waits for their check.
  const isChecked = (x) => checked(x, { check: state.propCheck, seen: state.propSeen });
  const SEEN = `tome-project:seen:${id}`;
  try {
    for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(SEEN) ?? "{}"))) state.propSeen.set(k, v);
  } catch {
    // Nothing kept: every proposal is seen when Changes opens.
  }
  function keepSeen() {
    const open = new Set(waitingProps().map((x) => x.id));
    for (const k of [...state.propSeen.keys()]) if (!open.has(k)) state.propSeen.delete(k);
    try {
      localStorage.setItem(SEEN, JSON.stringify(Object.fromEntries(state.propSeen)));
    } catch {
      // A browser that keeps nothing: seen for this visit only.
    }
  }
  /** Changes opens: what waits is seen now (and checked), except what the agent changed since the person saw it. */
  function openChanges() {
    lookAt(waitingProps(), state.propSeen);
    keepSeen();
  }
  const checkedProps = () => waitingProps().filter(isChecked);
  const busy = () => proposals().some((x) => ["queued", "sending"].includes(x.state));
  const changesShown = () => state.side === "changes" && (MID.matches ? state.sideOpen : !sideOff);
  const PROPOSED_WORD = {
    comment: () => t("reply proposed"),
    edit: () => t("edit proposed"),
    "draft-edit": () => t("edit proposed"),
    "draft-to-issue": () => t("to an issue, proposed"),
    // What cannot be taken back: proposed, and only its own button sends it.
    merge: () => t("merge proposed"),
    "delete-branch": () => t("branch deletion proposed"),
    transfer: () => t("move proposed"),
    "delete-issue": () => t("deletion proposed"),
    review: () => t("review proposed"),
  };
  // The rest say it as the server does: "label + docs", "close · duplicate of #41".
  const markText = (m) => PROPOSED_WORD[m.do]?.() ?? (m.what.split(" · ").slice(1).join(" · ") || m.what);
  /** The proposals on an item, as a dashed tag of its row or card. */
  function propTags(key) {
    const marks = p.proposals?.marks?.[key] ?? [];
    let out = marks.length ? `<span class="chip ghost prop-tag" data-prop="${esc(marks[0].id)}" title="${esc(marks.map((m) => m.what).join("\n"))}">${esc(markText(marks[0]))}${marks.length > 1 ? ` +${marks.length - 1}` : ""}</span>` : "";
    // The person's own marks, not sent yet: "+ bug", "→ v0.3", "close · duplicate of #41".
    const mine = marksOn(p.marks, key).flatMap((m) => markWords(m, { t, refOf: refOfKey }).map((w) => ({ w, bad: Boolean(m.warn || m.problem) })));
    if (mine.length) {
      const tip = esc(t("Your marks, not sent yet"));
      out += mine.slice(0, 3).map((x) => `<span class="chip mark-tag${x.bad ? " warn" : ""}" data-mark-item="${esc(key)}" title="${tip}">${esc(x.w)}</span>`).join("");
      if (mine.length > 3) out += `<span class="chip mark-tag" data-mark-item="${esc(key)}" title="${tip}">+${mine.length - 3}</span>`;
    }
    return out;
  }
  /** Changes, with the keys on one proposal (a dashed tag, a Tree's new row). */
  function focusProposal(pid) {
    if (!changesShown()) openChanges();
    state.side = "changes";
    state.sideOpen = true;
    state.railOpen = false;
    if (proposals().find((y) => y.id === pid)?.own) {
      // One that cannot be taken back: its own button, not the keys of Apply.
      state.propFocus = false;
      layout();
      renderTop();
      renderChanges();
      return void side.querySelector(`[data-own="${CSS.escape(pid)}"]`)?.scrollIntoView({ block: "nearest" });
    }
    state.propCur = pid;
    state.propFocus = true;
    if (shell.on) inHand("proposal");
    lightProposal();
    layout();
    renderTop();
    renderChanges();
    side.querySelector(`.op[data-prop="${CSS.escape(pid)}"]`)?.scrollIntoView({ block: "nearest" });
  }
  /** The item the chosen proposal is on, lit up in the middle. */
  function lightProposal() {
    const x = proposals().find((y) => y.id === state.propCur);
    const key = x?.target?.key;
    state.lit = new Set(key && items.has(key) ? [key] : []);
    renderMain();
  }

  // -- the top bar --

  function renderTop() {
    document.title = p.title;
    const path = p.kind === "project" ? [t("GitHub Project #{n}", { n: p.project?.number ?? "" }), ...(p.repos ?? [])].join(" · ") : p.repos.join(" · ");
    const syncWord = p.syncing ? t("Syncing…") : p.syncedAt ? t("Synced {time}", { time: clock(p.syncedAt) }) : t("Not read yet");
    const rate = p.rate ? t("GitHub's rate: {n} of {m} left this hour", { n: p.rate.remaining, m: p.rate.limit }) : "";
    const queued = inState("queued").length;
    const pending = inState("pending").length + (p.marks ?? []).filter((m) => MARK_OPEN.includes(m.state)).length;
    const pill = state.listening ? `<span class="agentpill on" title="${esc(t("Agent Online"))}"><i></i><span class="w">${esc(t("Agent Online"))}</span></span>` : `<span class="agentpill${queued ? " queued" : ""}" title="${esc(t("Agent Offline"))}"><i></i>${queued ? `<b>${esc(t("{n} queued", { n: queued }))}</b><span class="w"> · </span>` : ""}<span class="w">${esc(t("Agent Offline"))}</span></span>`;
    const findings = p.review?.length ?? 0;
    const shown = (x) => state.side === x && (MID.matches ? state.sideOpen : !sideOff);
    // Changes counts what waits for the person: the agent's proposals, not yet on GitHub.
    const waiting = p.proposals?.waiting ?? 0;
    top.innerHTML =
      `<button class="menu" aria-label="${esc(t("Views and filters"))}">☰</button><a class="back" href="/" aria-label="${esc(t("All projects"))}">‹</a><span class="name">${esc(p.title)}</span><span class="path">${esc(path)}</span>` +
      `<button class="sync${p.rateLow ? " low" : ""}" title="${esc([t("Read GitHub again (R)"), rate].filter(Boolean).join(" · "))}"><i class="ic refresh${p.syncing ? " spin" : ""}" aria-hidden="true"></i><span class="w">${esc(syncWord)}</span></button><span class="sp"></span>${pill}` +
      // Each button's word, and an icon that stands for it on a phone's width.
      `<button class="btn${shown("review") ? " on" : ""}" data-side="review"><i class="ic warn" aria-hidden="true"></i><span class="w">${esc(t("Review"))}</span> <span class="n${findings ? " bad" : ""}">${findings}</span></button>` +
      `<button class="btn${shown("changes") ? " on" : ""}" data-side="changes"><i class="ic undo" aria-hidden="true"></i><span class="w">${esc(t("Changes"))}</span>${waiting ? ` <span class="n pend">${waiting}</span>` : ""}</button>` +
      `<button class="btn${shown("comments") ? " on" : ""}" data-side="comments"><i class="ic chat" aria-hidden="true"></i><span class="w">${esc(t("Interact"))}</span>${pending ? ` <span class="n pend">${pending}</span>` : ""} <kbd>C</kbd></button>`;
    tellCounts();
  }
  /** Embedded: what Send all would send (pending comments and marks), and the open comments, when they change. */
  let countsTold = "";
  function tellCounts() {
    if (!EMBED) return;
    const now = { pending: inState("pending").length + sendableMarks(p.marks).length, open: openThreads().length };
    if (JSON.stringify(now) === countsTold) return;
    countsTold = JSON.stringify(now);
    tell("counts", now);
  }
  top.addEventListener("click", (e) => {
    if (e.target.closest(".sync")) return void syncNow();
    if (e.target.closest(".menu")) {
      state.railOpen = !state.railOpen;
      state.sideOpen = false;
      return void layout();
    }
    const b = e.target.closest("[data-side]");
    if (b) {
      if (b.dataset.side === "changes" && !changesShown()) openChanges();
      // Embedded, the panel showing that side goes again (it is closed at first, and on a wide page too).
      const again = EMBED && state.side === b.dataset.side && panelShown();
      state.sideOpen = EMBED ? !again : MID.matches && state.side === b.dataset.side ? !state.sideOpen : true;
      if (again) sideOff = true;
      state.railOpen = false;
      state.side = b.dataset.side;
      // Changes with proposals waiting: the keys go through them.
      const first = waitingProps()[0];
      state.propFocus = state.side === "changes" && Boolean(first);
      if (state.propFocus && !waitingProps().some((x) => x.id === state.propCur)) state.propCur = first.id;
      layout();
      renderTop();
      renderSide();
    }
  });
  async function syncNow() {
    try {
      await api.sync(id);
      p.syncing = true;
      renderTop();
    } catch (e) {
      console.error(e);
    }
  }

  // -- the rail --

  function counts(list, f) {
    const m = new Map();
    for (const i of list) for (const v of f(i)) m.set(v, (m.get(v) ?? 0) + 1);
    return m;
  }
  function renderRail() {
    const all = openItems();
    const f = state.filter;
    const nowN = (p.now?.[state.who] ?? []).reduce((n, g) => n + g.items.length, 0);
    let html =
      `<label class="find"><i class="ic search" aria-hidden="true"></i><input type="search" placeholder="${esc(t("Filter"))}" value="${esc(f.text)}" aria-label="${esc(t("Filter"))}"><kbd>/</kbd></label>` +
      `<div class="scroll"><h4>${esc(t("Views"))}</h4>` +
      `<button class="v${state.view === "now" ? " on" : ""}" data-view="now"><span class="l">${esc(t("Now"))}</span><span class="n">${nowN}</span></button>` +
      `<button class="v${state.view === "board" ? " on" : ""}" data-view="board"><span class="l">${esc(t("Board"))}</span></button>` +
      `<button class="v${state.view === "list" ? " on" : ""}" data-view="list"><span class="l">${esc(t("List"))}</span><span class="n">${all.length}</span></button>` +
      `<button class="v${state.view === "tree" ? " on" : ""}" data-view="tree"><span class="l">${esc(t("Tree"))}</span></button>` +
      `<button class="v${state.view === "people" ? " on" : ""}" data-view="people"><span class="l">${esc(t("People"))}</span><span class="n">${p.people ?? 0}</span></button>`;
    // The Project's saved views, as GitHub keeps them: a count only once picked (GitHub is asked then).
    const views = p.kind === "project" ? p.project?.views ?? [] : [];
    if (views.length) {
      const LAY = { board: t("board"), table: t("table"), roadmap: t("roadmap") };
      html += `<h4>${esc(t("Saved on GitHub"))}</h4>` + views.map((v) => {
        const n = railCount(state.savedKept, v, p.syncedAt);
        return `<button class="v sv${state.saved?.number === v.number ? " on" : ""}" data-saved="${esc(v.number)}" title="${esc(v.filter ? t("Filter on GitHub: {filter}", { filter: v.filter }) : t("No filter: every item on the board"))}"><span class="l">${esc(v.name)}<span class="lay">${esc(LAY[v.layout] ?? v.layout)}</span></span><span class="n">${state.savedBusy === v.number ? '<i class="ic refresh spin" aria-hidden="true"></i>' : n === null ? "" : esc(n)}</span></button>`;
      }).join("");
    }
    if (p.kind === "project") {
      for (const fd of fieldDefs().slice(0, 4)) {
        const n = counts(all, (i) => [i.fields?.[fd.name] ?? null]);
        const values = fd.type === "iteration" ? (fd.iterations ?? []).filter((x) => !x.done || n.has(x.title)).map((x) => ({ v: x.title, sub: x.startDate ? `${day(x.startDate)} – ${day(new Date(Date.parse(x.startDate) + (x.duration - 1) * 864e5).toISOString())}` : "" })) : (fd.options ?? []).map((o) => ({ v: o.name }));
        html += `<h4>${esc(fd.name)}</h4>` + values.map((x) => `<button class="v${f.field?.name === fd.name && f.field.value === x.v ? " on" : ""}" data-field="${esc(fd.name)}" data-value="${esc(x.v)}"><span class="l">${esc(x.v)}${x.sub ? ` <small class="dim">${esc(x.sub)}</small>` : ""}</span><span class="n">${n.get(x.v) ?? 0}</span></button>`).join("");
      }
    } else {
      const ms = new Map();
      for (const r of Object.values(p.repoFacts ?? {})) for (const m of r.milestones ?? []) {
        const o = ms.get(m.title) ?? { title: m.title, open: 0, closed: 0, dueOn: m.dueOn };
        o.open += m.open;
        o.closed += m.closed;
        ms.set(m.title, o);
      }
      if (ms.size) {
        html += `<h4>${esc(t("Milestones"))}</h4>`;
        for (const m of [...ms.values()].sort((a, b) => cmp(a.dueOn ?? "9", b.dueOn ?? "9"))) {
          const total = m.open + m.closed;
          const soon = m.dueOn && Date.parse(m.dueOn) - Date.now() < 7 * 864e5;
          html += `<button class="ms${f.milestone === m.title ? " on" : ""}" data-milestone="${esc(m.title)}"><div class="l">${esc(m.title)} <small>${m.closed} / ${total}</small></div><div class="bar"><i style="width:${total ? Math.round((m.closed / total) * 100) : 0}%"></i></div><div class="due${soon ? " soon" : ""}">${esc(m.dueOn ? t("due {date}", { date: day(m.dueOn) }) : t("no date"))} · ${esc(t("{n} open", { n: m.open }))}</div></button>`;
        }
      }
      const colors = new Map();
      for (const r of Object.values(p.repoFacts ?? {})) for (const l of r.labels ?? []) colors.set(l.name, l.color);
      const labels = [...counts(all, (i) => i.labels ?? []).entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);
      if (labels.length) html += `<h4>${esc(t("Labels"))}</h4>` + labels.map(([l, n]) => `<button class="v${f.label === l ? " on" : ""}" data-label="${esc(l)}"><i class="d" style="background:#${esc(colors.get(l) ?? "8a8780")}"></i><span class="l">${esc(l)}</span><span class="n">${n}</span></button>`).join("");
    }
    const repos = counts(all, (i) => [i.repo ?? null]);
    if (repos.size > 1 || p.kind === "project") html += `<h4>${esc(t("Repos"))}</h4>` + [...repos.entries()].sort((a, b) => b[1] - a[1]).map(([r, n]) => `<button class="v${f.repo === r ? " on" : ""}" data-repo="${esc(r ?? "")}"><span class="l">${esc(r ? r.split("/")[1] : t("Draft, no repo yet"))}</span><span class="n">${n}</span></button>`).join("");
    // Who its calls go as; the host too when it is not github.com.
    const w = whoOf(p.host, p.viewer);
    html += `</div><div class="who">${avatar(w.login ?? "?")}<span>gh · ${esc(whoText(w, t))}${w.host ? `<small>${esc(w.host)}</small>` : ""}</span></div>`;
    rail.innerHTML = html;
  }
  rail.addEventListener("input", (e) => {
    if (!e.target.matches("input")) return;
    state.filter.text = e.target.value;
    renderMain();
  });
  rail.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const f = state.filter;
    if (b.dataset.saved !== undefined) return void pickSaved(Number(b.dataset.saved));
    if (b.dataset.view) {
      state.view = b.dataset.view;
      state.open = null;
      state.group = null;
    } else if (b.dataset.milestone !== undefined) f.milestone = f.milestone === b.dataset.milestone ? undefined : b.dataset.milestone;
    else if (b.dataset.label !== undefined) f.label = f.label === b.dataset.label ? undefined : b.dataset.label;
    else if (b.dataset.repo !== undefined) {
      const r = b.dataset.repo || null;
      f.repo = f.repo === r ? undefined : r;
    } else if (b.dataset.field !== undefined) f.field = f.field?.name === b.dataset.field && f.field.value === b.dataset.value ? null : { name: b.dataset.field, value: b.dataset.value };
    state.railOpen = false;
    layout();
    renderRail();
    renderMain();
  });

  // -- the middle --

  function banner() {
    const out = [];
    if (p.error) {
      const scope = p.error.kind === "scope" || p.error.kind === "auth";
      out.push(
        `<div class="banner${scope ? "" : " bad"}"><span>${esc(scope ? loginWords(p.error, t) : t("GitHub could not be read: {why}", { why: p.error.message }))}</span>${p.error.fix ? `<code>${esc(p.error.fix)}</code><button class="sbtn copy" data-copy="${esc(p.error.fix)}">${esc(t("Copy"))}</button>` : ""}${scope ? `<span class="dim">${esc(p.error.kind === "auth" && p.error.who?.source ? t("The page keeps the variables it was started with: after changing one, stop the page and open the project again from that shell.") : t("Then press R. Repos open as usual meanwhile."))}</span>` : ""}</div>`,
      );
    }
    if (p.rateLow) out.push(`<div class="banner">${esc(t("GitHub's rate for this hour is low: reading again after {time}.", { time: clock(p.rateLow.resetAt) }))}</div>`);
    for (const [r, f] of Object.entries(p.repoFacts ?? {})) if (f.error) out.push(`<div class="banner bad">${esc(r)}: ${esc(f.error)}</div>`);
    return out.join("") + updatesBox() + viewBar();
  }

  // -- a Project's status updates, under its title: the last one (the earlier ones and its whole text on a click), and the one the agent proposed, dashed --

  function updatesBox() {
    if (p.kind !== "project") return "";
    const ups = p.project?.updates ?? [];
    const drafts = waitingProps().filter((x) => x.do === "status-update");
    let html = "";
    for (const x of drafts) {
      const c = x.content ?? {};
      html += `<div class="upd draft" data-prop="${esc(x.id)}"><div class="uh"><span class="stat ${statusClass(c.status)}">${esc(statusText(c.status, t))}</span><b>${esc(t("Proposed update"))}</b><span class="dim">${esc(draftLine(x, { t, day }))}</span><span class="sp"></span><button class="sbtn open-changes" data-prop="${esc(x.id)}">${esc(t("Open in Changes"))}</button></div><div class="ub">${esc(firstLines(c.body, 3).text)}</div></div>`;
    }
    if (!ups.length) return html;
    const [last, ...earlier] = ups;
    const one = (u, whole) => {
      const body = whole ? { text: u.body, more: false } : firstLines(u.body, 3);
      return `<div class="uh"><span class="stat ${statusClass(u.status)}">${esc(statusText(u.status, t))}</span><b>${esc(t("Status update"))}</b><span class="dim">${esc(updateLine(u, { t, day }))}</span></div>${body.text ? `<div class="ub${whole ? " whole" : ""}">${esc(body.text)}${body.more ? "…" : ""}</div>` : ""}`;
    };
    const more = earlier.length || firstLines(last.body, 3).more;
    const total = Math.max(p.project.updatesTotal ?? ups.length, ups.length);
    html += `<div class="upd${state.updOpen ? " open" : ""}">${one(last, state.updOpen)}${more ? `<button class="more upd-more">${esc(state.updOpen ? t("Less") : earlier.length ? t("{n} earlier", { n: total - 1 }) : t("Whole text"))} <span aria-hidden="true">${state.updOpen ? "⌃" : "⌄"}</span></button>` : ""}${state.updOpen ? earlier.map((u) => `<div class="uearlier">${one(u, true)}</div>`).join("") + (total > ups.length ? `<a class="dim" href="${esc(p.project.url)}" target="_blank" rel="noopener">${esc(t("The rest on GitHub ↗"))}</a>` : "") : ""}</div>`;
    return html;
  }

  // -- a saved view picked: what it is, GitHub's filter as written there, and how many GitHub picked --

  function viewBar() {
    const v = state.saved;
    if (!v) return "";
    const how = shownBy(v);
    const shown = how.by === "columns" ? t("saved on GitHub · columns by {field}", { field: how.field }) : how.by === "group" ? t("saved on GitHub · grouped by {field}", { field: how.field }) : t("saved on GitHub");
    const url = `${p.project?.url ?? ""}/views/${v.number}`;
    return (
      `<div class="viewbar"><b>${esc(v.name)}</b><span class="dim">${esc(shown)}</span>${v.filter ? `<code>${esc(v.filter)}</code>` : `<span class="dim">${esc(t("no filter"))}</span>`}` +
      `<span class="dim">${esc(v.filter ? t("{n}, picked by GitHub", { n: v.total }) : t("{n}, every item on the board", { n: v.total }))}${v.unknown ? ` · ${esc(t("{n} not read here", { n: v.unknown }))}` : ""}</span><span class="sp"></span>` +
      `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(v.layout === "roadmap" ? t("Its timeline on GitHub ↗") : t("Open on GitHub ↗"))}</a><button class="x vb-clear" aria-label="${esc(t("Leave the saved view"))}">×</button></div>`
    );
  }

  /** The person picks a saved view (again: lets it go): GitHub is asked which items it picks, and it opens in its layout. */
  async function pickSaved(number) {
    if (state.saved?.number === number) return void leaveSaved();
    const v = (p.project?.views ?? []).find((x) => x.number === number);
    if (!v) return;
    const no = viewRefused(p.host, t);
    if (no) return void say(no);
    state.savedBusy = number;
    renderRail();
    try {
      const r = await api.view(id, number);
      state.saved = { ...r.view, asked: r.batch.asked, keys: new Set(r.batch.keys), order: r.batch.order ?? r.batch.keys, total: r.batch.total, unknown: r.batch.unknown };
      state.savedKept[number] = { asked: r.batch.asked, n: r.batch.total };
      const how = layoutOf(r.view, p.project?.fields ?? []);
      // How Board and List were before the first view was picked: put back when it is left.
      if (!state.saved) state.savedBefore = { columns: state.columns, groupBy: state.groupBy };
      state.view = how.view;
      if (how.view === "board" && how.columns) state.columns = how.columns;
      if (how.view === "list" && how.groupBy !== undefined) state.groupBy = how.groupBy;
      state.open = null;
      state.group = null;
    } catch (e) {
      say(e.lacks ? viewRefused({ ...p.host, lacks: ["itemsQuery"] }, t) : t("GitHub could not be read: {why}", { why: e.message }));
    }
    state.savedBusy = null;
    state.railOpen = false;
    layout();
    renderRail();
    renderMain();
  }
  function leaveSaved() {
    state.saved = null;
    if (state.savedBefore) Object.assign(state, state.savedBefore);
    state.savedBefore = null;
    renderRail();
    renderMain();
  }
  /** After a sync: the view picked is asked again (its items as of this sync), quietly; it stays as it was if GitHub cannot be read. */
  async function savedAgain() {
    const v = state.saved;
    if (!v || v.asked === p.syncedAt || state.savedBusy !== null) return;
    state.savedBusy = v.number;
    try {
      const r = await api.view(id, v.number);
      if (state.saved?.number === v.number) state.saved = { ...r.view, asked: r.batch.asked, keys: new Set(r.batch.keys), order: r.batch.order ?? r.batch.keys, total: r.batch.total, unknown: r.batch.unknown };
      state.savedKept[v.number] = { asked: r.batch.asked, n: r.batch.total };
    } catch {
      // Kept as it was asked: the bar still says when.
    }
    state.savedBusy = null;
    renderRail();
    renderMain();
  }
  const filterChips = () => {
    const f = state.filter;
    const chips = [];
    if (f.milestone !== undefined) chips.push(`<span class="chip x" data-clear="milestone">${esc(f.milestone ?? t("No milestone"))}</span>`);
    if (f.label !== undefined) chips.push(`<span class="chip x" data-clear="label">${esc(f.label ?? t("No label"))}</span>`);
    if (f.repo !== undefined) chips.push(`<span class="chip x" data-clear="repo">${esc(f.repo ? f.repo.split("/")[1] : t("Draft, no repo yet"))}</span>`);
    if (f.field) chips.push(`<span class="chip x" data-clear="field">${esc(f.field.name)}: ${esc(f.field.value ?? t("none"))}</span>`);
    return chips.length ? `<span class="filters">${chips.join("")}</span>` : "";
  };

  function metaOf(i) {
    const parts = [`<code>${esc(ref(i))}</code>`, esc(i.author)];
    if (i.kind === "pr") {
      if (i.draft) parts.push(esc(t("draft")));
      const c = checksText(i);
      if (c) parts.push(c);
      if (i.mergeable === "CONFLICTING") parts.push(`<span class="st warn">${esc(t("conflicts"))}</span>`);
      if (i.review && REVIEW_WORD[i.review]) parts.push(`<span class="${i.review === "APPROVED" ? "st ok" : i.review === "CHANGES_REQUESTED" ? "st bad" : ""}">${esc(REVIEW_WORD[i.review]())}</span>`);
      parts.push(`<span class="add">+${i.additions ?? 0}</span> <span class="del">−${i.deletions ?? 0}</span>`);
      if (i.closes?.length) parts.push(esc(t("closes {refs}", { refs: i.closes.map(refOfKey).join(" ") })));
    } else if (i.kind === "issue") {
      // In a Project with a Status field, the Status says whether it was triaged (below), not the labels.
      if (!statusField() && !i.labels?.length && !i.milestone && !i.assignees?.length && !i.type) parts.push(esc(t("no label, milestone or assignee")));
      else {
        if (i.labels?.length) parts.push(esc(i.labels.join(", ")));
        if (i.type) parts.push(esc(i.type));
      }
      const prs = i.linkedPrs ?? [];
      if (prs.length) parts.push(esc(prs.map((x) => `${refOfKey(x.key)} ${x.state}`).join(", ")));
      else if (i.assignees?.length) parts.push(esc(t("no pull request")));
      if (i.comments) parts.push(esc(t("{n} comments", { n: i.comments })));
    }
    if (i.milestone) parts.push(esc(i.milestone));
    for (const [k, v] of Object.entries(i.fields ?? {})) parts.push(`${esc(k)} ${esc(v)}`);
    const status = statusField();
    if (status && i.inProject === true && !i.archived && (i.fields?.[status] ?? null) === null) parts.push(esc(t("no {field}", { field: status })));
    return parts.join(" · ");
  }

  function renderNow() {
    if (whole()) {
      main.className = "main";
      main.innerHTML = `<article class="read" aria-label="${esc(t("The chosen item"))}"></article>`;
      return renderDetail(main.querySelector(".read"), true);
    }
    const groups = nowGroups();
    const pins = pinsOf();
    const total = groups.reduce((n, g) => n + g.items.length, 0);
    state.order = groups.flatMap((g) => g.items);
    if (state.sel && !state.order.includes(state.sel) && !items.has(state.sel)) state.sel = null;
    // In a shell nothing is in hand until the person points at it.
    if (!state.sel && state.order.length && !shell.on) state.sel = state.order[0];
    const rows = groups
      .map((g) => {
        const sel = state.group?.group.view === "now" && state.group.group.id === g.id;
        return (
          `<h3 class="grp${sel ? " sel" : ""}" data-group="${esc(g.id)}">${esc(NOW_LABEL[state.who][g.id](p))} <span class="n">${g.items.length}</span>${groupPins((x) => x.id === g.id && x.who === state.who)}${sel ? `<span class="sp"></span><span class="hint-c">${esc(t("C · comment on this group"))}</span>` : ""}</h3>` +
          g.items
            .map((k) => {
              const i = items.get(k);
              return `<div class="row${k === state.sel ? " sel" : ""}${state.lit.has(k) ? " lit" : ""}" data-key="${esc(k)}">${iconOf(i)}<span class="t"><span class="tt">${esc(i.title)}</span>${roTag(i)}${propTags(k)}</span><span class="age">${pins.has(k) ? `${pinTag(pins.get(k))}` : ""}${esc(ago(i.updatedAt))}</span><span class="m">${metaOf(i)}</span></div>`;
            })
            .join("")
        );
      })
      .join("");
    main.className = shell.on ? "main" : "main split";
    main.innerHTML =
      `<section class="list" aria-label="${esc(t("Now"))}"><div class="lhead"><b class="h">${esc(t("Now"))}</b><span class="dim">${esc(t("{n} wait for you", { n: total }))}</span>${filterChips()}<span class="sp"></span><span class="seg"><button class="${state.who === "me" ? "on" : ""}" data-who="me">${esc(t("Me"))}</button><button class="${state.who === "everyone" ? "on" : ""}" data-who="everyone">${esc(t("Everyone"))}</button></span></div>` +
      banner() +
      `<div class="rows">${rows || `<div class="empty">${esc(p.syncedAt ? t("Nothing waits for you.") : p.error ? "" : t("Reading GitHub…"))}</div>`}</div></section>` +
      (shell.on ? "" : `<article class="read" aria-label="${esc(t("The chosen item"))}"></article>`);
    if (!shell.on) renderDetail(main.querySelector(".read"));
  }

  // List: one line an item, grouped.
  function listGroups(list) {
    const by = state.groupBy;
    const out = [];
    const add = (value, label, extra = {}) => out.push({ value, label, items: [], ...extra });
    if (by === "milestone") {
      const ms = new Map();
      for (const r of Object.values(p.repoFacts ?? {})) for (const m of r.milestones ?? []) if (!ms.has(m.title)) ms.set(m.title, m);
      add(null, t("No milestone"));
      for (const m of [...ms.values()].sort((a, b) => cmp(a.dueOn ?? "9", b.dueOn ?? "9"))) add(m.title, m.title, { ms: m });
      for (const i of list) {
        if (i.milestone && !out.some((g) => g.value === i.milestone)) add(i.milestone, i.milestone);
        out.find((g) => g.value === (i.milestone ?? null)).items.push(i);
      }
    } else if (by === "label" || by === "assignee") {
      const field = by === "label" ? "labels" : "assignees";
      add(null, by === "label" ? t("No label") : t("No assignee"));
      for (const i of list) {
        const vs = i[field] ?? [];
        if (!vs.length) out[0].items.push(i);
        for (const v of vs) {
          if (!out.some((g) => g.value === v)) add(v, v);
          out.find((g) => g.value === v).items.push(i);
        }
      }
    } else if (by === "repo") {
      for (const i of list) {
        if (!out.some((g) => g.value === (i.repo ?? null))) add(i.repo ?? null, i.repo ? i.repo.split("/")[1] : t("Draft, no repo yet"));
        out.find((g) => g.value === (i.repo ?? null)).items.push(i);
      }
    } else if (by?.startsWith("field:")) {
      const name = by.slice(6);
      const fd = (p.project?.fields ?? []).find((f) => f.name === name);
      const values = fd?.type === "iteration" ? (fd.iterations ?? []).map((x) => x.title) : (fd?.options ?? []).map((o) => o.name);
      for (const v of values) add(v, v);
      add(null, t("No {field}", { field: name }));
      for (const i of list) {
        const v = i.fields?.[name] ?? null;
        if (!out.some((g) => g.value === v)) add(v, String(v));
        out.find((g) => g.value === v).items.push(i);
      }
    } else add(undefined, t("All"));
    if (by === null || by === "none") for (const i of list) out[0].items.push(i);
    return out.filter((g) => g.items.length);
  }
  /** List's (and People's) pull request column: an issue's pull requests, a pull request's checks. */
  const prCell = (i) => (i.kind === "issue" && i.linkedPrs?.length ? i.linkedPrs.map((x) => `<span class="lk${items.get(x.key) && failing(items.get(x.key)) ? " st bad" : ""}">${iconOf(items.get(x.key) ?? { kind: "pr", state: x.state })}${esc(refOfKey(x.key))} · ${esc(x.state)}</span>`).join(" ") : i.kind === "pr" ? checksText(i) : "");

  function renderList() {
    if (whole()) {
      main.className = "main";
      main.innerHTML = `<article class="read" aria-label="${esc(t("The chosen item"))}"></article>`;
      return renderDetail(main.querySelector(".read"), true);
    }
    // In a saved view, its order as the server gave it (its one sort field, else as on the board); else the latest changed first.
    const list = openItems()
      .filter(passes)
      .filter((i) => state.show === "all" || i.kind === state.show)
      .sort(state.saved ? inOrder(state.saved.order) : (a, b) => cmp(b.updatedAt ?? "", a.updatedAt ?? ""));
    const groups = listGroups(list);
    const pins = pinsOf();
    const fields = p.kind === "project" ? fieldDefs().filter((f) => `field:${f.name}` !== state.groupBy).slice(0, 3) : [];
    const cols = p.kind === "project" ? `${fields.map(() => "110px").join(" ")} 22px 120px` : "200px 22px 120px";
    state.order = [...new Set(groups.flatMap((g) => g.items.map((i) => i.key)))];
    if (state.sel && !state.order.includes(state.sel)) state.sel = null;
    const options = [
      ...(p.kind === "project" ? fieldDefs().map((f) => [`field:${f.name}`, f.name]) : []),
      ["milestone", t("Milestone")],
      ["label", t("Label")],
      ["assignee", t("Assignee")],
      ["repo", t("Repo")],
      ["none", t("None")],
    ];
    const head = p.kind === "project" ? fields.map((f) => `<span class="cs">${esc(f.name)}</span>`).join("") + `<span class="who"></span><span class="prc">${esc(t("Pull request"))}</span>` : `<span class="cs">${esc(t("Labels"))}</span><span class="who"></span><span class="prc">${esc(t("Pull request"))}</span>`;
    const row = (i) => {
      const prc = prCell(i);
      const mid = p.kind === "project" ? fields.map((f) => `<span class="cs">${esc(i.fields?.[f.name] ?? "")}</span>`).join("") : `<span class="cs">${(i.labels ?? []).map((l) => `<span class="chip">${esc(l)}</span>`).join("")}</span>`;
      return `<div class="tr${i.key === state.sel ? " sel" : ""}${state.checked.has(i.key) ? " checked" : ""}${state.lit.has(i.key) ? " lit" : ""}" data-key="${esc(i.key)}"><button class="cb${state.checked.has(i.key) ? " on" : ""}" aria-label="${esc(t("Select"))}"></button>${iconOf(i)}<span class="no">${esc(i.kind === "draft" ? "—" : ref(i))}</span><span class="t"><span>${esc(i.title)}</span>${roTag(i)}${propTags(i.key)}${pins.has(i.key) ? `${pinTag(pins.get(i.key))}` : ""}</span>${mid}<span class="who">${i.assignees?.[0] ? avatar(i.assignees[0]) : ""}</span><span class="prc">${prc}</span><span class="age">${esc(ago(i.updatedAt))}</span></div>`;
    };
    const ghead = (g) => {
      const sel = state.group?.group.view === "list" && state.group.group.by === state.groupBy && state.group.group.value === (g.value ?? null);
      let extra = "";
      if (g.ms) {
        const total = g.ms.open + g.ms.closed;
        extra = `${g.ms.dueOn ? `<small>${esc(t("due {date}", { date: day(g.ms.dueOn) }))}</small>` : `<small>${esc(t("no date"))}</small>`}<div class="bar"><i style="width:${total ? Math.round((g.ms.closed / total) * 100) : 0}%"></i></div><small>${esc(t("{a} open · {b} closed", { a: g.ms.open, b: g.ms.closed }))}</small>`;
      }
      return `<div class="gh${sel ? " sel" : ""}" data-gvalue="${esc(JSON.stringify(g.value ?? null))}"><b>${esc(g.label)}</b>${extra}<small>${esc(t("{n} here", { n: g.items.length }))}</small>${groupPins((x) => (x.by ?? null) === (state.groupBy === "none" ? null : state.groupBy) && (x.value ?? null) === (g.value ?? null))}<span class="sp"></span>${sel ? `<small class="hint-c">${esc(t("C · comment on this group"))}</small>` : ""}</div>`;
    };
    main.className = "main";
    main.innerHTML =
      `<div class="lhead"><b class="h">${esc(t("List"))}</b><label class="pick"><small>${esc(t("Group by"))}</small><select class="groupby">${options.map(([v, l]) => `<option value="${esc(v)}"${v === state.groupBy ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>` +
      `<label class="pick"><small>${esc(t("Show"))}</small><select class="show">${[["all", t("All")], ["issue", t("Issues")], ["pr", t("Pull requests")], ...(p.kind === "project" ? [["draft", t("Drafts")]] : [])].map(([v, l]) => `<option value="${v}"${v === state.show ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>${filterChips()}<span class="sp"></span><span class="dim">${esc(t("{n} open", { n: list.length }))}</span></div>` +
      banner() +
      `<div class="tbl" style="--cols:${cols};--no:${many() ? "minmax(64px, 13ch)" : "46px"}"><div class="tr hd"><span></span><span></span><span>#</span><span>${esc(t("Title"))}</span>${head}<span style="text-align:right">${esc(t("Age"))}</span></div>${groups.map((g) => ghead(g) + g.items.map(row).join("")).join("") || `<div class="empty">${esc(p.syncedAt ? t("Nothing here.") : t("Reading GitHub…"))}</div>`}</div>` +
      selbar();
  }

  // People: a block a person. What is theirs, its stage and the sums are the server's (views.mjs's people),
  // asked again when the filter, the sum or the project changes; the page only draws them.
  const STAGE_WORD = { "in review": () => t("In review"), "in work": () => t("In work"), "not started": () => t("Not started") };
  const stageWord = (s, d) => (s === null ? t("No {field}", { field: d.status ?? "Status" }) : d.status ? s : STAGE_WORD[s]?.() ?? s);
  // A stage's color is its place among all the project's stages, counted from the least far along (gray), so it
  // stays the same whatever the filter leaves; no Status is hatched.
  const stageClass = (s, d) => {
    if (s === null) return "s0";
    const all = (d.order ?? d.stages).filter((x) => x !== null);
    const at = all.indexOf(s);
    if (at < 0) return "s1";
    const from = all.length - 1 - at;
    return from < 6 ? `s${from + 1}` : `s${2 + ((from - 1) % 5)}`;
  };
  const num = (n) => String(Math.round(n * 100) / 100);
  const peopleSig = () => JSON.stringify([p.rev, serverFilter(), state.sum, state.by]);
  let peopleTimer = null;
  function askPeople() {
    const sig = peopleSig();
    if (state.people?.sig === sig) return;
    const had = state.people?.data ?? null;
    state.people = { sig, data: had, error: null };
    clearTimeout(peopleTimer);
    // While the filter is being typed, asked once it stops.
    peopleTimer = setTimeout(async () => {
      try {
        const data = await api.people(id, { ...serverFilter(), sum: state.sum, by: state.by });
        if (state.people?.sig !== sig) return;
        state.people = { sig, data, error: null };
      } catch (e) {
        if (state.people?.sig !== sig) return;
        // The field it split by or summed is gone from the Project: back to the project's own choice.
        if ((state.sum !== null || state.by !== null) && e.code === "Invalid") {
          state.sum = null;
          state.by = null;
          state.people = null;
          keepPeople();
        } else state.people = { sig, data: null, error: e.message };
      }
      if (state.view === "people") renderMain();
    }, had ? 150 : 0);
  }
  /** A block's key in People: what it is split by and who (a login or an option; null: no one, not set). */
  const blockKey = (d, x) => JSON.stringify([d.by.field ?? null, x.who ?? null]);
  const groupKey = (g) => JSON.stringify([g.by ?? null, g.who ?? null]);
  /** The words for a block: a login, an option, no one or not set. */
  const blockName = (d, x) => (x.who !== null ? x.who : d.by.kind === "field" ? t("Not set") : t("No one"));
  const OPTION_COLORS = ["GRAY", "BLUE", "GREEN", "YELLOW", "ORANGE", "RED", "PINK", "PURPLE"];
  function renderPeople() {
    if (whole()) {
      main.className = "main";
      main.innerHTML = `<article class="read" aria-label="${esc(t("The chosen item"))}"></article>`;
      return renderDetail(main.querySelector(".read"), true);
    }
    askPeople();
    const d = state.people?.data;
    main.className = "main";
    if (!d) {
      state.order = [];
      main.innerHTML = `<div class="lhead"><b class="h">${esc(t("People"))}</b>${filterChips()}</div>` + banner() + `<div class="empty">${esc(state.people?.error ? t("GitHub could not be read: {why}", { why: state.people.error }) : t("Reading GitHub…"))}</div>`;
      return;
    }
    const byField = d.by.kind === "field";
    const pins = pinsOf();
    const blockPins = new Map();
    for (const x of openThreads()) if (x.anchor?.group?.view === "people") pinned(blockPins, groupKey(x.anchor.group), x);
    const it = p.kind === "project" ? (p.project?.fields ?? []).find((f) => f.type === "iteration")?.name ?? null : null;
    const cols = [d.field ? "112px 34px" : "112px", it ? "84px" : "", "150px"].filter(Boolean).join(" ");
    // A bar is full for the block with the largest sum (with no field summed: the most open).
    const scale = Math.max(1e-9, ...d.people.map((x) => (d.field ? x.sum : x.open)));
    const order = [];
    const cells = (i) => `<button class="cb${state.checked.has(i.key) ? " on" : ""}" aria-label="${esc(t("Select"))}"></button>${iconOf(i)}<span class="no">${esc(i.kind === "draft" ? "—" : ref(i))}</span><span class="t"><span>${esc(i.title)}</span>${roTag(i)}${pins.has(i.key) ? `${pinTag(pins.get(i.key))}` : ""}</span>`;
    const trClass = (k, more = "") => `tr p${more}${k === state.sel ? " sel" : ""}${state.checked.has(k) ? " checked" : ""}${state.lit.has(k) ? " lit" : ""}`;
    const estCell = (r, i) => (!d.field ? "" : r.estimate === null ? `<span class="est${i.kind !== "pr" ? " none" : " dim"}">–</span>` : `<span class="est">${esc(num(r.estimate))}</span>`);
    const rowOf = (r) => {
      const i = items.get(r.key);
      if (!i) return "";
      order.push(r.key);
      const prc = prCell(i) || (r.quiet ? `<span class="st warn">${esc(t("quiet"))}</span>` : "");
      return `<div class="${trClass(r.key)}" data-key="${esc(r.key)}">${cells(i)}<span class="stg"><i class="${stageClass(r.stage, d)}"></i><span class="w">${esc(stageWord(r.stage, d))}</span></span>${estCell(r, i)}${it ? `<span class="it">${esc(i.fields?.[it] ?? "")}</span>` : ""}<span class="prc">${prc}</span><span class="age${r.quiet ? " quiet" : ""}"${r.quiet ? ` title="${esc(t("quiet for 14 days"))}"` : ""}>${esc(ago(i.updatedAt))}</span></div>`;
    };
    // A row done lately: when it was closed or merged instead of its stage, and how long ago.
    const doneOf = (r) => {
      const i = items.get(r.key);
      if (!i) return "";
      order.push(r.key);
      return `<div class="${trClass(r.key, " shut")}" data-key="${esc(r.key)}">${cells(i)}<span class="stg dim"><span class="w">${esc(STATE_WORD[i.state]?.() ?? i.state)}</span></span>${estCell(r, i)}${it ? `<span class="it">${esc(i.fields?.[it] ?? "")}</span>` : ""}<span class="prc">${prCell(i)}</span><span class="age">${esc(ago(r.at))}</span></div>`;
    };
    const askedOf = (r) => {
      const i = items.get(r.key);
      if (!i) return "";
      order.push(r.key);
      return `<div class="${trClass(r.key)}" data-key="${esc(r.key)}">${cells(i)}<span class="stg dim"><span class="w">${esc(t("by {who}", { who: r.author }))}</span></span>${d.field ? `<span class="est"></span>` : ""}${it ? `<span class="it"></span>` : ""}<span class="prc${r.long ? " st warn" : ""}">${esc(t("waiting {ago}", { ago: ago(r.since) }))}</span><span class="age">${esc(ago(i.updatedAt))}</span></div>`;
    };
    const doneWords = (c) => `${c.count}${d.field ? ` · ${c.sum ? num(c.sum) : "–"}` : ""}`;
    const block = (x) => {
      const key = blockKey(d, x);
      const none = x.who === null;
      const limit = state.peopleShow.get(key) ?? (none ? 0 : 12);
      const sel = state.group?.group.view === "people" && groupKey(state.group.group) === JSON.stringify([d.by.field ?? null, x.who]);
      const flags = [...(d.field && x.noEstimate ? [t("{n} without an estimate", { n: x.noEstimate })] : []), ...(x.quiet ? [t("{n} quiet", { n: x.quiet })] : [])];
      const stages = x.stages.map((s) => `<span><i class="${stageClass(s.stage, d)}"></i><b>${esc(stageWord(s.stage, d))}</b> ${s.count}${d.field ? ` · ${s.sum ? esc(num(s.sum)) : "–"}` : ""}</span>`).join("");
      const asked = x.reviews.length ? `<span class="ask"><b>${esc(t("Review asked of them"))}</b> ${x.reviews.length}</span>` : "";
      const done = x.closed.count ? `<span class="done"><b>${esc(t("Closed in {n} days", { n: d.closedDays }))}</b> ${esc(doneWords(x.closed))}</span>` : "";
      const bar = none
        ? x.open
          ? `<button class="unfold" data-more="${esc(key)}" data-to="${limit ? 0 : 12}">${esc(limit ? t("Show less") : t("Show {n}", { n: x.open }))}</button>`
          : ""
        : `<div class="lb">${x.stages.map((s) => ((d.field ? s.sum : s.count) > 0 ? `<i class="${stageClass(s.stage, d)}" style="width:${(((d.field ? s.sum : s.count) / scale) * 100).toFixed(2)}%"></i>` : "")).join("")}</div>`;
      const pin = blockPins.has(key) ? `${pinTag(blockPins.get(key))}` : "";
      const color = OPTION_COLORS.includes(x.color) ? x.color.toLowerCase() : "gray";
      const face = none ? `<span class="av">–</span>` : byField ? `<span class="av opt o-${color}"></span>` : avatar(x.who);
      let html =
        `<section class="pp" aria-label="${esc(blockName(d, x))}"><div class="ph${sel ? " sel" : ""}${pin ? " pinned" : ""}${none ? " none" : ""}" data-block="${esc(JSON.stringify(x.who))}">` +
        `${face}<div class="who"><b>${esc(blockName(d, x))}</b>${x.you ? `<span class="you">${esc(t("you"))}</span>` : ""}<span class="tot">${esc(t("{n} open", { n: x.open }))}${d.field ? ` · ${esc(num(x.sum))} ${esc(d.field)}` : ""}</span>${flags.map((f) => `<span class="flag">${esc(f)}</span>`).join("")}${pin}</div>` +
        `<div class="load">${bar}</div><div class="st">${stages}${asked}${done}${sel ? `<span class="hint-c">${esc(t("C · comment on this group"))}</span>` : ""}</div></div>`;
      html += x.rows.slice(0, limit).map(rowOf).join("");
      if (limit > 0 && x.rows.length > 12) html += `<button class="more" data-more="${esc(key)}" data-to="${limit < x.rows.length ? "all" : 12}">${esc(limit < x.rows.length ? t("Show {n} more", { n: x.rows.length - limit }) : t("Show less"))}</button>`;
      if (x.reviews.length) html += `<div class="sub">${esc(t("Review asked of them"))}</div>` + x.reviews.map(askedOf).join("");
      // Done lately: a line with the numbers (folded with no one's block while it has open rows to show), its rows when unfolded.
      if (x.closed.count && (!none || limit > 0 || !x.open)) {
        const shown = state.peopleDone.has(key);
        html += `<div class="sub done"><span>${esc(t("Closed in the last {n} days", { n: d.closedDays }))} · ${esc(doneWords(x.closed))}</span><button class="show" data-done="${esc(key)}">${esc(shown ? t("Show less") : t("Show {n}", { n: x.closed.count }))}</button></div>`;
        if (shown) html += x.closed.rows.map(doneOf).join("");
      }
      return html + `</section>`;
    };
    const fields = d.bys.filter((b) => b.kind === "field").map((b) => b.field);
    // A board where no one is assigned: say so, and offer its single-select fields to split by.
    const nobody = !byField && d.total.people === 0 && fields.length ? `<div class="nobody">${esc(t("Nobody is assigned here. By a field:"))} ${fields.map((f) => `<button data-by="${esc(f)}">${esc(f)}</button>`).join(" · ")}</div>` : "";
    const blocks = [...d.people, ...(d.none.open || d.none.closed.count ? [d.none] : [])].map(block).join("");
    state.order = [...new Set(order)];
    if (state.sel && !state.order.includes(state.sel)) state.sel = null;
    const by = fields.length ? `<label class="pick"><small>${esc(t("By"))}</small><select class="by">${[["", t("Assignee")], ...fields.map((f) => [f, f])].map(([v, l]) => `<option value="${esc(v)}"${(d.by.field ?? "") === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>` : "";
    const sum = d.fields.length ? `<label class="pick"><small>${esc(t("Sum"))}</small><select class="sum">${[...d.fields.map((f) => [f, f]), ["none", t("Count only")]].map(([v, l]) => `<option value="${esc(v)}"${(d.field ?? "none") === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>` : "";
    const legend = d.stages.map((s) => `<span class="lg"><i class="${stageClass(s, d)}"></i>${esc(stageWord(s, d))}</span>`).join("");
    const closed = t("{n} closed in {d} days", { n: d.total.closed.count, d: d.closedDays }) + (d.field && d.total.closed.count ? ` (${num(d.total.closed.sum)} ${d.field})` : "");
    const totals = [...(byField ? [] : [d.total.people === 1 ? t("1 person") : t("{n} people", { n: d.total.people })]), t("{n} open", { n: d.total.open }), ...(d.field ? [`${num(d.total.sum)} ${d.field}`] : []), closed].join(" · ");
    main.innerHTML =
      `<div class="lhead tall"><b class="h">${esc(t("People"))}</b>${by}${sum}${filterChips()}<span class="sp"></span>${legend}<span class="tot2">${esc(totals)}</span></div>` +
      banner() +
      `<div class="ppl" style="--pcols:${cols};--pnarrow:${d.field ? "10px 28px" : "10px"};--no:${many() ? "minmax(64px, 13ch)" : "46px"}">${nobody}${blocks || `<div class="empty">${esc(p.syncedAt ? t("Nobody has anything open here.") : t("Reading GitHub…"))}</div>`}</div>` +
      selbar();
  }
  /** Asks the server for a view it works out (Board, Tree) when what it depends on changed; drawn again when it comes. */
  const viewTimers = {};
  function askView(name, sig, fetch, invalid) {
    if (state[name]?.sig === sig) return;
    const had = state[name]?.data ?? null;
    state[name] = { sig, data: had, error: null };
    clearTimeout(viewTimers[name]);
    // While the filter is being typed, asked once it stops.
    viewTimers[name] = setTimeout(async () => {
      try {
        const data = await fetch();
        if (state[name]?.sig !== sig) return;
        state[name] = { sig, data, error: null };
      } catch (e) {
        if (state[name]?.sig !== sig) return;
        if (e.code === "Invalid" && invalid?.()) state[name] = null;
        else state[name] = { sig, data: null, error: e.message };
      }
      if (state.view === name) renderMain();
    }, had ? 150 : 0);
  }
  /** The head of a view the server works out while it is not here yet. */
  const waiting = (title, v) => {
    state.order = [];
    main.className = "main";
    main.innerHTML = `<div class="lhead"><b class="h">${esc(title)}</b>${filterChips()}</div>` + banner() + `<div class="empty">${esc(v?.error ? t("GitHub could not be read: {why}", { why: v.error }) : t("Reading GitHub…"))}</div>`;
  };
  const readWhole = () => {
    main.className = "main";
    main.innerHTML = `<article class="read" aria-label="${esc(t("The chosen item"))}"></article>`;
    renderDetail(main.querySelector(".read"), true);
  };

  // Board: a column a stage the facts give (repos, a Project without Status), or an option of a Project's single-select
  // field (its Status by default). The columns and the cards are the server's (views.mjs's board); the page draws them.
  const BOARD_WORD = { triage: () => t("Triage"), todo: () => t("Todo"), "in progress": () => t("In progress"), "in review": () => t("In review"), done: () => t("Done") };
  const BOARD_HINT = { triage: () => t("no label, milestone, assignee or type"), todo: () => t("triaged, nobody on it yet"), "in progress": () => t("assigned, or only a draft pull request"), "in review": () => t("an open pull request closes it"), done: (d) => t("done in the last {n} days", { n: d.closedDays }) };
  const BOARD_SHOWS = 12;
  const colName = (d, c) => (d.by.kind === "stage" ? BOARD_WORD[c.value]?.() ?? c.value : c.value === null ? t("No {field}", { field: d.by.field }) : c.value);
  const colKey = (d, c) => JSON.stringify([d.by.field ?? "stage", c.value]);
  const colBy = (d) => (d.by.kind === "stage" ? "stage" : d.by.field);
  const colFolded = (d, c) => state.colFold.get(colKey(d, c)) ?? c.folded;
  const boardSig = () => JSON.stringify([p.rev, serverFilter(), state.columns]);
  const askBoard = () =>
    askView("board", boardSig(), () => api.board(id, { ...serverFilter(), columns: state.columns }), () => {
      // The field it was split by is gone from the Project: back to the project's own columns.
      if (state.columns === null) return false;
      state.columns = null;
      keepBoard();
      return true;
    });
  /** A pull request's facts in a few words: its checks, conflicts, the review it waits for. */
  const prFacts = (pr) => {
    const out = [];
    const c = checksText(pr);
    if (c) out.push(c);
    if (pr.mergeable === "CONFLICTING") out.push(`<span class="st warn">${esc(t("conflicts"))}</span>`);
    if (pr.review && REVIEW_WORD[pr.review]) out.push(`<span class="${pr.review === "APPROVED" ? "st ok" : pr.review === "CHANGES_REQUESTED" ? "st bad" : ""}">${esc(REVIEW_WORD[pr.review]())}</span>`);
    if (pr.state === "open" && !pr.draft && pr.reviewRequests?.length) out.push(esc(t("waits for {who}", { who: pr.reviewRequests.join(", ") })));
    return out;
  };
  function renderBoard() {
    if (whole()) return readWhole();
    askBoard();
    const d = state.board?.data;
    if (!d) return waiting(t("Board"), state.board);
    const pins = pinsOf();
    const colPins = new Map();
    for (const x of openThreads()) if (x.anchor?.group?.view === "board") pinned(colPins, JSON.stringify([x.anchor.group.by === "stage" ? "stage" : x.anchor.group.by, x.anchor.group.value ?? null]), x);
    // Looks like a duplicate (Review's hint): the other one, on the card.
    const dups = new Map();
    for (const f of p.review ?? []) if (f.rule === "looks-duplicate" && f.items.length === 2) for (const [a, b] of [f.items, [...f.items].reverse()]) dups.set(a, b);
    // A Project's first fields on a card (not the one the columns are), else the labels.
    const shownFields = p.kind === "project" ? fieldDefs().filter((f) => f.name !== d.by.field).slice(0, 2) : [];
    const card = (c) => {
      const i = items.get(c.key);
      if (!i) return "";
      const st = i.kind === "pr" && i.state === "open" && i.draft ? "draft" : i.state;
      const chips = [
        ...(shownFields.length ? shownFields.filter((f) => i.fields?.[f.name] !== undefined && i.fields?.[f.name] !== null).map((f) => `<span class="chip" title="${esc(f.name)}">${esc(i.fields[f.name])}</span>`) : (i.labels ?? []).slice(0, 3).map((l) => `<span class="chip">${esc(l)}</span>`)),
        ...(i.milestone ? [`<span class="chip"><i class="ic flag" aria-hidden="true"></i>${esc(i.milestone)}</span>`] : []),
      ];
      const facts = [];
      if (i.kind === "issue") {
        // Its pull requests: those on this card, and the others that close it.
        const prs = [...new Set([...c.prs, ...(i.linkedPrs ?? []).filter((x) => x.state === "open" || i.state === "open").map((x) => x.key)])];
        for (const k of prs) {
          const pr = items.get(k);
          const x = (i.linkedPrs ?? []).find((y) => y.key === k);
          const words = pr ? [pr.state === "open" ? (pr.draft ? esc(t("draft")) : "") : esc(STATE_WORD[pr.state]?.() ?? pr.state), ...(pr.state === "open" ? prFacts(pr) : [])].filter(Boolean) : [esc(x?.state ?? "")];
          facts.push(`<span class="lk">${iconOf(pr ?? { kind: "pr", state: x?.state ?? "open" })}${esc(refOfKey(k))}${words.length ? ` · ${words.join(" · ")}` : ""}</span>`);
        }
      } else if (i.kind === "pr" && i.state === "open") facts.push(...prFacts(i));
      if (st !== "open" && st !== "draft") facts.push(`<span>${esc(t("{state} {ago} ago", { state: (STATE_WORD[st]?.() ?? st).toLowerCase(), ago: ago(i.mergedAt ?? i.closedAt) }))}</span>`);
      else {
        const quiet = Date.now() - Date.parse(i.updatedAt) > 14 * 864e5;
        facts.push(`<span class="${quiet ? "st warn" : ""}">${esc(quiet ? t("quiet for {ago}", { ago: ago(i.updatedAt) }) : ago(i.updatedAt))}</span>`);
      }
      if (dups.has(c.key)) facts.push(`<span class="chip ghost" title="${esc(t("Looks like a duplicate"))}">≈ ${esc(refOfKey(dups.get(c.key)))}</span>`);
      if (c.behind) facts.push(`<span class="chip ghost" title="${esc(t("{from} → {to}: {why}", { from: c.behind.from, to: c.behind.to, why: c.behind.why }))}">→ ${esc(c.behind.to)}</span>`);
      const tags = propTags(c.key);
      if (tags) facts.push(tags);
      const who = (i.assignees ?? []).slice(0, 3).map(avatar).join("");
      return (
        `<div class="card${c.key === state.sel ? " sel" : ""}${state.checked.has(c.key) ? " checked" : ""}${state.lit.has(c.key) ? " lit" : ""}${c.behind ? " behind" : ""}${st !== "open" && st !== "draft" ? " shut" : ""}" data-key="${esc(c.key)}">` +
        `<div class="h"><button class="cb${state.checked.has(c.key) ? " on" : ""}" aria-label="${esc(t("Select"))}"></button>${iconOf(i)}<span class="no">${esc(i.kind === "draft" ? t("Draft") : ref(i))}</span>${pins.has(c.key) ? `${pinTag(pins.get(c.key))}` : ""}<span class="avs">${who}</span></div>` +
        `<div class="t">${esc(i.title)}${roTag(i)}</div>` +
        (chips.length ? `<div class="f">${chips.join("")}</div>` : "") +
        `<div class="x">${facts.join(" ")}</div></div>`
      );
    };
    const cols = [];
    const html = d.columns
      .map((c, n) => {
        const key = colKey(d, c);
        const folded = colFolded(d, c);
        const sel = state.group?.group.view === "board" && JSON.stringify([state.group.group.by, state.group.group.value ?? null]) === key;
        const pin = colPins.has(key) ? `${pinTag(colPins.get(key))}` : "";
        const name = colName(d, c);
        const hint = d.by.kind === "stage" ? BOARD_HINT[c.value]?.(d) ?? "" : "";
        const fold = `<button class="cf" data-colfold="${n}" aria-label="${esc(folded ? t("Unfold") : t("Fold"))}" aria-expanded="${folded ? "false" : "true"}"><i class="ic chev${folded ? " r" : ""}" aria-hidden="true"></i></button>`;
        if (folded) {
          cols.push([]);
          return `<section class="col folded" aria-label="${esc(name)}"><header class="colh" data-col="${n}">${fold}<b>${esc(name)}</b><span class="n">${c.cards.length}</span>${pin}</header></section>`;
        }
        const all = state.colMore.has(key);
        const shown = all ? c.cards : c.cards.slice(0, BOARD_SHOWS);
        cols.push(shown.map((x) => x.key).filter((k) => items.has(k)));
        return (
          `<section class="col${sel ? " sel" : ""}" aria-label="${esc(name)}"><header class="colh${sel ? " sel" : ""}${pin ? " pinned" : ""}" data-col="${n}">${fold}<b>${esc(name)}</b><span class="n">${c.cards.length}</span>${pin}${hint ? `<small>${esc(hint)}</small>` : ""}${sel ? `<small class="hint-c">${esc(t("C · comment on this group"))}</small>` : ""}</header>` +
          `<div class="cards">${shown.map(card).join("")}${c.cards.length > BOARD_SHOWS ? `<button class="cmore" data-colmore="${n}">${esc(all ? t("Show less") : t("{n} more", { n: c.cards.length - BOARD_SHOWS }))}</button>` : ""}${c.cards.length ? "" : `<div class="none">${esc(t("Nothing here."))}</div>`}</div></section>`
        );
      })
      .join("");
    state.boardCols = cols;
    state.order = cols.flat();
    if (state.sel && !state.order.includes(state.sel)) state.sel = null;
    const choices = d.bys.length > 1 ? `<label class="pick"><small>${esc(t("Columns"))}</small><select class="columns">${d.bys.map((b) => [b.kind === "stage" ? "stage" : b.field, b.kind === "stage" ? t("Stage") : b.field]).map(([v, l]) => `<option value="${esc(v)}"${colBy(d) === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>` : "";
    const say = d.by.kind === "stage" ? t("A column is worked out from the facts. Nobody drags a card.") : d.by.field === d.status ? t("Columns are the project's {field}. Dashed: where the facts put a card.", { field: d.by.field }) : t("Columns are the project's {field}.", { field: d.by.field });
    main.className = "main";
    main.innerHTML =
      `<div class="lhead"><b class="h">${esc(t("Board"))}</b>${choices}${filterChips()}<span class="sp"></span><span class="dim say">${esc(say)}</span><span class="dim">${esc(t("{n} open", { n: d.total.open }))}</span></div>` +
      banner() +
      `<div class="cols">${html}</div>` +
      selbar();
  }
  /** The next card on the Board: down (dy) a column, or over (dx) to the next column with cards, about as far down. */
  function boardStep(dx, dy) {
    const cols = state.boardCols ?? [];
    let ci = cols.findIndex((c) => c.includes(state.sel));
    let ri = ci < 0 ? 0 : cols[ci].indexOf(state.sel);
    if (ci < 0) {
      ci = cols.findIndex((c) => c.length);
      return ci < 0 ? null : cols[ci][0];
    }
    if (dy) return cols[ci][Math.max(0, Math.min(cols[ci].length - 1, ri + dy))];
    for (let n = ci + dx; n >= 0 && n < cols.length; n += dx) if (cols[n].length) return cols[n][Math.min(ri, cols[n].length - 1)];
    return state.sel;
  }

  // Tree: the sub-issues as they nest, worked out by the server (views.mjs's tree); the page draws it, folds parents,
  // and shows a parent's closed sub-issues when asked.
  const treeSig = () => JSON.stringify([p.rev, serverFilter()]);
  const askTree = () => askView("tree", treeSig(), () => api.tree(id, serverFilter()));
  function renderTree() {
    if (whole()) return readWhole();
    askTree();
    const d = state.tree?.data;
    if (!d) return waiting(t("Tree"), state.tree);
    const pins = pinsOf();
    const parentPins = new Map();
    for (const x of openThreads()) if (x.anchor?.group?.view === "tree") pinned(parentPins, x.anchor.group.parent, x);
    const chosen = state.group?.group.view === "tree" ? new Set(state.group.items) : new Set();
    const kids = new Map();
    for (const r of d.rows) if (r.parent) (kids.get(r.parent) ?? kids.set(r.parent, []).get(r.parent)).push(r);
    const order = [];
    const line = (r, depth, shut = false) => {
      const ind = `style="--d:${depth}"`;
      if (r.proposed) {
        // A new issue the agent proposed: dashed, not on GitHub until the person applies it.
        const x = r.proposed;
        const word = x.state === "waiting" ? "" : PROP_STATE[x.state]?.() ?? x.state;
        return `<div class="tr tn proposed${state.propCur === x.id && changesShown() ? " sel" : ""}" data-prop="${esc(x.id)}" ${ind} title="${esc(t("Proposed: not on GitHub until you apply it in Changes"))}"><span></span><span class="tw"><span class="car"></span><span class="new">${esc(t("NEW"))}</span><span class="t"><span>${esc(x.title)}</span>${word ? `<span class="chip ghost">${esc(word)}</span>` : ""}</span></span><span class="prog"><span class="cs">${esc(x.milestone ?? (x.labels ?? []).join(", "))}</span></span><span class="who"></span><span class="age">${esc(x.id)}</span></div>`;
      }
      if (r.external) {
        const title = r.title ?? "";
        return `<div class="tr tn ext" data-ext="${esc(r.url)}" ${ind} title="${esc(t("Not in this project: opens on GitHub"))}"><span></span><span class="tw"><span class="car"></span><i class="ic issue gray" aria-hidden="true"></i><span class="no" title="${esc(`${r.repo}#${r.number}`)}">${esc(!many() && (p.repos ?? []).includes(r.repo) ? `#${r.number}` : `${r.repo.split("/")[1]}#${r.number}`)}</span><span class="t">${esc(title)}</span><i class="ic out" aria-hidden="true"></i></span><span class="prog"></span><span class="who"></span><span class="age"></span></div>`;
      }
      const i = items.get(r.key);
      if (!i) return "";
      order.push(r.key);
      const parent = r.kids > 0 || r.closed?.length > 0 || r.proposedKids > 0;
      const folded = state.treeFold.has(r.key);
      const car = parent ? `<button class="car" data-car="${esc(r.key)}" aria-label="${esc(folded ? t("Unfold") : t("Fold"))}" aria-expanded="${folded ? "false" : "true"}"><i class="ic chev${folded ? " r" : ""}" aria-hidden="true"></i></button>` : `<span class="car"></span>`;
      const pr = r.progress;
      const gp = parentPins.has(r.key) ? `${pinTag(parentPins.get(r.key))}` : "";
      const prog = pr ? `<span class="prog${r.items ? " can" : ""}"${r.items ? ` data-prog="${esc(r.key)}" title="${esc(t("Shift-click: this and the open items under it"))}"` : ""}><span class="bar"><i style="width:${pr.total ? Math.round((pr.completed / pr.total) * 100) : 0}%"></i></span><span>${esc(t("{a} of {b}", { a: pr.completed, b: pr.total }))}</span>${gp}</span>` : `<span class="prog">${gp}</span>`;
      return (
        `<div class="tr tn${r.key === state.sel ? " sel" : ""}${state.checked.has(r.key) ? " checked" : ""}${state.lit.has(r.key) || chosen.has(r.key) ? " lit" : ""}${r.context ? " ctx" : ""}${shut || i.state !== "open" ? " shut" : ""}" data-key="${esc(r.key)}" ${ind}>` +
        `<button class="cb${state.checked.has(r.key) ? " on" : ""}" aria-label="${esc(t("Select"))}"></button><span class="tw">${car}${iconOf(i)}<span class="no">${esc(i.kind === "draft" ? t("Draft") : ref(i))}</span><span class="t"><span>${esc(i.title)}</span>${roTag(i)}${propTags(r.key)}${pins.has(r.key) ? `${pinTag(pins.get(r.key))}` : ""}</span></span>` +
        `${prog}<span class="who">${i.assignees?.[0] ? avatar(i.assignees[0]) : ""}</span><span class="age">${esc(ago(i.updatedAt))}</span></div>`
      );
    };
    const draw = (r, depth) => {
      let html = line(r, depth);
      if (state.treeFold.has(r.key)) return html;
      for (const k of kids.get(r.key) ?? []) html += draw(k, depth + 1);
      if (r.closed?.length) {
        const open = state.treeClosed.has(r.key);
        html += `<button class="tclosed" data-tclosed="${esc(r.key)}" style="--d:${depth + 1}">${esc(open ? t("Hide the {n} closed", { n: r.closed.length }) : t("{n} closed", { n: r.closed.length }))}</button>`;
        if (open) html += r.closed.map((k) => line({ key: k, kids: 0, closed: [], progress: null }, depth + 1, true)).join("");
      }
      return html;
    };
    const html = d.rows.filter((r) => !r.parent).map((r) => draw(r, 0)).join("");
    state.order = order;
    if (state.sel && !state.order.includes(state.sel)) state.sel = null;
    main.className = "main";
    main.innerHTML =
      `<div class="lhead"><b class="h">${esc(t("Tree"))}</b>${filterChips()}<span class="sp"></span><span class="dim say">${esc(t("Shift-click a parent's progress to comment on it and what is under it."))}</span><span class="dim">${esc(t("{n} open · {m} parents", { n: d.total.open, m: d.total.parents }))}${d.total.proposed ? ` · ${esc(t("{n} new proposed", { n: d.total.proposed }))}` : ""}</span></div>` +
      banner() +
      `<div class="tbl tree">${html || `<div class="empty">${esc(p.syncedAt ? t("Nothing here.") : t("Reading GitHub…"))}</div>`}</div>` +
      selbar();
  }

  /** The bar under Board, List, Tree and People while items are checked: comment on them, or clear. */
  const markKeys = () =>
    [["L", "label", t("Label")], ["M", "milestone", t("Milestone")], ["A", "assignee", t("Assignee")], ["E", "close", t("Close or reopen")], ...(statusField() ? [["S", "status", statusField()]] : [])]
      .map(([k, kind, w]) => `<button data-mk="${kind}"><kbd>${k}</kbd><span class="w">${esc(w)}</span></button>`)
      .join("");
  const selbar = () => (state.checked.size ? `<div class="selbar"><b>${esc(t("{n} selected", { n: state.checked.size }))}</b><span class="sepr"></span><button class="comment-these"><kbd>C</kbd><span class="w">${esc(t("Comment on these"))}</span></button>${markKeys()}<span class="sp"></span><button class="clear"><kbd>Esc</kbd><span class="w">${esc(t("Clear"))}</span></button></div>` : "");

  function renderMain() {
    const keep = [...main.querySelectorAll(".rows, .tbl, .read, .ppl, .cols")].map((el) => [el.className, el.scrollTop, el.scrollLeft]);
    if (state.view === "now") renderNow();
    else if (state.view === "people") renderPeople();
    else if (state.view === "board") renderBoard();
    else if (state.view === "tree") renderTree();
    else renderList();
    for (const [cls, top, left] of keep) {
      const el = main.querySelector(`.${cls.split(" ")[0]}`);
      if (el) {
        el.scrollTop = top;
        el.scrollLeft = left;
      }
    }
    if (shell.on) {
      repoint();
      markPlace();
    }
    if (EMBED) {
      // One item shown whole: Esc closes it before the host's own.
      const alone = whole();
      if (alone !== boardTold) {
        boardTold = alone;
        tell("board", { open: alone });
      }
      // Ready once GitHub was read (or could not be) and the view has what the server works out for it.
      const asked = { board: state.board, tree: state.tree, people: state.people }[state.view];
      if ((p.syncedAt || p.error) && (!asked || asked.data || asked.error)) sayReady();
    }
  }
  let boardTold = false;
  /** Embedded: the side panel goes (over the page, and beside it on a wide page). */
  function hidePanel() {
    state.sideOpen = false;
    sideOff = true;
  }
  /** Embedded: the item shown whole goes (the host's Esc, or its own). */
  function closeFocus() {
    if (!state.open) return;
    state.open = null;
    renderMain();
  }
  /** Embedded: the comment being written on a place goes (its words stay with that place), and the side panel shown over the page. */
  function closeBubble() {
    if (state.draft) pointAt(null);
    if (!hostPanel) hidePanel();
    layout();
    if (state.side === "comments") renderComments();
  }

  main.addEventListener("click", (e) => {
    const pin = e.target.closest("[data-pin]");
    if (pin) return void showThread(pin.dataset.pin);
    const proposed = e.target.closest(".prop-tag, .tn.proposed, .prop-ln");
    if (proposed) return void focusProposal(proposed.dataset.prop);
    const marked = e.target.closest(".mark-tag[data-mark-item]");
    if (marked) return void showMarks(marked.dataset.markItem);
    const mk = e.target.closest("[data-mk]");
    if (mk) return void openPicker(mk.dataset.mk === "status" ? "field" : mk.dataset.mk, mk.dataset.mk === "status" ? statusField() : null);
    const merge = e.target.closest("[data-own-merge]");
    if (merge) return void ownFromItem(merge.dataset.ownMerge);
    const copy = e.target.closest(".copy");
    if (copy) return void navigator.clipboard?.writeText(copy.dataset.copy).catch(() => {});
    if (e.target.closest(".upd-more")) {
      state.updOpen = !state.updOpen;
      return void renderMain();
    }
    const opens = e.target.closest(".open-changes");
    if (opens) return void focusProposal(opens.dataset.prop);
    if (e.target.closest(".vb-clear")) return void leaveSaved();
    const clear = e.target.closest("[data-clear]");
    if (clear) {
      if (clear.dataset.clear === "field") state.filter.field = null;
      else state.filter[clear.dataset.clear] = undefined;
      renderRail();
      return void renderMain();
    }
    const who = e.target.closest("[data-who]");
    if (who) {
      state.who = who.dataset.who;
      state.group = null;
      renderRail();
      return void renderMain();
    }
    if (e.target.closest(".fold")) {
      const k = state.open ?? state.sel;
      if (state.unfolded.has(k)) state.unfolded.delete(k);
      else state.unfolded.add(k);
      return void paintDetail();
    }
    if (e.target.closest(".back-to-list")) {
      state.open = null;
      return void renderMain();
    }
    if (e.target.closest(".comment-these")) return void startComment();
    const commentItem = e.target.closest("[data-comment]");
    if (commentItem) return void startComment(commentItem.dataset.comment);
    if (e.target.closest(".selbar .clear")) {
      state.checked.clear();
      return void renderMain();
    }
    const part = e.target.closest("[data-part]");
    if (part) {
      state.part = { key: part.dataset.key, kind: part.dataset.part, name: part.dataset.name };
      return void startComment();
    }
    const more = e.target.closest("[data-more]");
    if (more) {
      state.peopleShow.set(more.dataset.more, more.dataset.to === "all" ? Infinity : Number(more.dataset.to));
      return void renderMain();
    }
    const done = e.target.closest("[data-done]");
    if (done) {
      if (state.peopleDone.has(done.dataset.done)) state.peopleDone.delete(done.dataset.done);
      else state.peopleDone.add(done.dataset.done);
      return void renderMain();
    }
    const byf = e.target.closest("[data-by]");
    if (byf) {
      state.by = byf.dataset.by || null;
      state.group = null;
      keepPeople();
      return void renderMain();
    }
    const colfold = e.target.closest("[data-colfold]");
    if (colfold) {
      const d = state.board?.data;
      const c = d?.columns[Number(colfold.dataset.colfold)];
      if (c) state.colFold.set(colKey(d, c), !colFolded(d, c));
      return void renderMain();
    }
    const colmore = e.target.closest("[data-colmore]");
    if (colmore) {
      const d = state.board?.data;
      const c = d?.columns[Number(colmore.dataset.colmore)];
      if (c) {
        const key = colKey(d, c);
        if (state.colMore.has(key)) state.colMore.delete(key);
        else state.colMore.add(key);
      }
      return void renderMain();
    }
    const colh = e.target.closest(".colh[data-col]");
    if (colh) {
      // A column: its open items, as the server counts them, become the comment's when it is sent. A folded one unfolds.
      const d = state.board?.data;
      const c = d?.columns[Number(colh.dataset.col)];
      if (!c) return;
      if (colFolded(d, c)) {
        state.colFold.set(colKey(d, c), false);
        return void renderMain();
      }
      const same = state.group?.group.view === "board" && JSON.stringify([state.group.group.by, state.group.group.value ?? null]) === colKey(d, c);
      state.touched = true;
      state.group = same || !c.items.length ? null : { group: { view: "board", by: colBy(d), value: c.value, filter: serverFilter() }, label: `${colName(d, c)} · ${t("{n} open", { n: c.items.length })}`, items: c.items };
      return void renderMain();
    }
    const car = e.target.closest("[data-car]");
    if (car) {
      const k = car.dataset.car;
      if (state.treeFold.has(k)) state.treeFold.delete(k);
      else state.treeFold.add(k);
      return void renderMain();
    }
    const tclosed = e.target.closest("[data-tclosed]");
    if (tclosed) {
      const k = tclosed.dataset.tclosed;
      if (state.treeClosed.has(k)) state.treeClosed.delete(k);
      else state.treeClosed.add(k);
      return void renderMain();
    }
    const ext = e.target.closest("[data-ext]");
    if (ext) return void window.open(ext.dataset.ext, "_blank", "noopener,noreferrer");
    const prog = e.target.closest("[data-prog]");
    if (prog && e.shiftKey) {
      // A parent and the open items under it, as the server counts them, become the comment's when it is sent.
      const r = state.tree?.data?.rows.find((x) => x.key === prog.dataset.prog);
      if (!r?.items) return;
      const same = state.group?.group.view === "tree" && state.group.group.parent === r.key;
      state.touched = true;
      const open = r.items.filter((k) => items.get(k)?.state === "open").length;
      state.group = same ? null : { group: { view: "tree", parent: r.key, filter: serverFilter() }, label: `${t("{ref} and under it", { ref: refOfKey(r.key) })} · ${t("{n} open", { n: open })}`, items: r.items };
      return void renderMain();
    }
    const ph = e.target.closest(".ph[data-block]");
    if (ph) {
      // A block: its open items, as the server counts them, become the comment's when it is sent.
      const who = JSON.parse(ph.dataset.block);
      const d = state.people?.data;
      if (!d) return;
      const x = who === null ? d.none : d.people.find((y) => y.who === who);
      const by = d.by.field ?? null;
      const same = state.group?.group.view === "people" && groupKey(state.group.group) === JSON.stringify([by, who]);
      state.touched = true;
      const name = `${by ? `${by}: ` : ""}${blockName(d, { who })}`;
      state.group = same || !x ? null : { group: { view: "people", ...(by ? { by } : {}), who, filter: serverFilter() }, label: `${name} · ${t("{n} open", { n: x.open })}`, items: x.items };
      return void renderMain();
    }
    const grp = e.target.closest(".grp[data-group]");
    if (grp) {
      const g = nowGroups().find((x) => x.id === grp.dataset.group);
      state.touched = true;
      state.group = state.group?.group.id === g.id ? null : { group: { view: "now", who: state.who, id: g.id }, label: NOW_LABEL[state.who][g.id](p), items: g.items };
      return void renderMain();
    }
    const gh = e.target.closest(".gh");
    if (gh) {
      const value = JSON.parse(gh.dataset.gvalue);
      const g = listGroups(openItems().filter(passes).filter((i) => state.show === "all" || i.kind === state.show)).find((x) => (x.value ?? null) === value);
      const same = state.group?.group.view === "list" && state.group.group.value === value && state.group.group.by === state.groupBy;
      state.touched = true;
      state.group = same || !g ? null : { group: { view: "list", by: state.groupBy === "none" ? null : state.groupBy, value, show: state.show, filter: serverFilter() }, label: `${g.label} · ${t("{n} open", { n: g.items.length })}`, items: g.items.map((i) => i.key) };
      return void renderMain();
    }
    const cb = e.target.closest(".cb");
    const tr = e.target.closest(".tr[data-key], .row[data-key], .card[data-key]");
    if (cb && tr) {
      toggle(tr.dataset.key);
      return void renderMain();
    }
    if (tr) {
      state.part = null;
      // In a shell the box beside a place takes the keys: a click on a row begins a comment there, on its name (or again) opens it.
      if (opensWhole() ? state.sel === tr.dataset.key || onName(e.target) || (shell.on && SLIM.matches) : NARROW.matches) state.open = tr.dataset.key;
      choose(tr.dataset.key);
    }
  });
  main.addEventListener("change", (e) => {
    if (e.target.matches(".columns")) {
      state.columns = e.target.value;
      keepBoard();
    }
    if (e.target.matches(".groupby")) state.groupBy = e.target.value;
    if (e.target.matches(".show")) state.show = e.target.value;
    if (e.target.matches(".sum")) state.sum = e.target.value;
    if (e.target.matches(".by")) state.by = e.target.value || null;
    if (e.target.matches(".sum, .by")) keepPeople();
    state.group = null;
    renderMain();
  });
  main.addEventListener("mouseover", (e) => {
    const part = e.target.closest("[data-part]");
    state.part = part ? { key: part.dataset.key, kind: part.dataset.part, name: part.dataset.name } : null;
  });

  /** On an item's name; in a shell the room beside a row's name is the row's. */
  const onName = (el) => Boolean(el.closest(".t")) && !(shell.on && el.matches(".tr .t, .row .t"));
  function toggle(key) {
    state.touched = true;
    if (shell.on) inHand("checked");
    if (state.checked.has(key)) state.checked.delete(key);
    else state.checked.add(key);
  }
  function choose(key) {
    state.moved = key;
    state.sel = key;
    if (shell.on) inHand("item");
    state.propFocus = false;
    renderMain();
    loadDetail(key);
  }

  // -- one item, whole --

  async function loadDetail(key, fresh = false) {
    if (!key || !items.has(key)) return;
    const was = state.detail;
    if (was?.key === key && was.data && !fresh) return;
    state.detail = { key, data: was?.key === key ? was.data : null, error: null, loading: true };
    paintDetail();
    try {
      const data = await api.item(id, key, fresh);
      if (state.detail?.key !== key) return;
      state.detail = { key, data, error: null, loading: false };
    } catch (e) {
      if (state.detail?.key !== key) return;
      state.detail = { key, data: null, error: e.message, loading: false };
    }
    paintDetail();
  }
  function paintDetail() {
    const el = main.querySelector(".read");
    if (el) renderDetail(el, whole());
  }
  /** In a shell: the pins of the comments on the item itself, on its head. */
  const itemPins = (key) => {
    const xs = openThreads().filter((x) => !x.anchor?.part && !x.anchor?.group && x.anchor?.items?.some((i) => i.key === key));
    return xs.length ? pinTag(xs) : "";
  };
  const anchorPins = (key) => {
    const out = new Map();
    for (const x of openThreads()) if (x.anchor?.part && x.anchor.items?.[0]?.key === key) pinned(out, `${x.anchor.part.kind}:${x.anchor.part.name}`, x);
    return out;
  };
  function renderDetail(el, inList = false) {
    const key = inList ? state.open : state.sel;
    const i = key ? items.get(key) : null;
    if (!i) {
      el.innerHTML = `<div class="empty">${esc(t("Choose an item."))}</div>`;
      return;
    }
    if (state.detail?.key !== key) {
      queueMicrotask(() => loadDetail(key));
    }
    const d = state.detail?.key === key ? state.detail : null;
    const x = d?.data ?? i;
    const det = d?.data?.detail ?? null;
    const pins = anchorPins(key);
    const st = x.kind === "pr" && x.state === "open" && x.draft ? "draft" : x.state;
    const partLine = (kind, name, inner, extra = "") => {
      const k = `${kind}:${name}`;
      return `<div class="ln${pins.has(k) ? " pinned" : ""}" data-part="${esc(kind)}" data-name="${esc(name)}" data-key="${esc(key)}"${extra}>${inner}<span class="hint">${esc(t("C · comment on this"))}</span>${pins.has(k) ? `${pinTag(pins.get(k))}` : ""}</div>`;
    };
    const refLine = (r) => `<div class="ln">${iconOf({ kind: r.key?.includes("#") && items.get(r.key)?.kind === "pr" ? "pr" : "issue", state: r.state })}<span>${esc(refOfKey(r.key))} ${esc(r.title ?? "")}</span><span class="r">${esc(r.state ?? "")}</span></div>`;
    const back = { now: () => t("Now"), board: () => boardName(), tree: () => t("Tree"), people: () => t("People") }[state.view]?.() ?? t("List");
    let html = inList ? `<div class="backline"><button class="back-to-list">‹ ${esc(back)}</button><span>${esc(t("Esc"))}</span></div>` : "";
    // Merge… on an open pull request that can merge: a proposal of the person's, sent by its own button in Changes (this computer only).
    const canMerge = x.kind === "pr" && x.state === "open" && !x.draft && x.mergeable !== "CONFLICTING" && !readOnly(i);
    const mergeBtn = !canMerge ? "" : LOCAL ? `<button class="sbtn own-merge" data-own-merge="${esc(key)}">${esc(t("Merge…"))}</button>` : `<button class="sbtn own-merge" disabled title="${esc(t("Only on this computer: what cannot be taken back is not sent from a shared page."))}">${esc(t("Merge… only on this computer"))}</button>`;
    html += `<div class="kind"><span class="state ${esc(st)}">${iconOf(x)}${esc((STATE_WORD[st] ?? (() => st))())}</span><code>${esc(x.kind === "draft" ? t("Draft item") : `${x.repo.split("/")[1]} #${x.number}`)}</code>${shell.on ? itemPins(key) : ""}<span class="sp"></span>${mergeBtn}${EMBED ? `<button class="sbtn comment-item" data-comment="${esc(key)}">${esc(t("Comment"))}</button>` : ""}${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">GitHub <i class="ic out" aria-hidden="true"></i></a>` : ""}</div>`;
    html += `<h1>${esc(x.title)}</h1>`;
    html += `<div class="by">${x.kind === "pr" ? esc(t("{who} · {head} → {base} · updated {ago} ago", { who: x.author, head: x.head ?? "", base: x.base ?? "", ago: ago(x.updatedAt) })) : esc(t("{who} · opened {ago} ago · updated {ago2} ago", { who: x.author, ago: ago(x.createdAt), ago2: ago(x.updatedAt) }))}</div>`;
    const facts = [];
    for (const l of x.labels ?? []) facts.push(`<span class="chip">${esc(l)}</span>`);
    if (x.milestone) facts.push(`<span class="chip"><i class="ic flag" aria-hidden="true"></i>${esc(x.milestone)}</span>`);
    if (x.type) facts.push(`<span class="chip">${esc(x.type)}</span>`);
    for (const a of x.assignees ?? []) facts.push(`<span class="chip">${avatar(a)}${esc(a)}</span>`);
    for (const [k, v] of Object.entries(x.fields ?? {})) facts.push(`<span class="chip"><span class="dim">${esc(k)}</span> ${esc(v)}</span>`);
    if (x.kind === "pr") {
      for (const c of x.closes ?? []) facts.push(`<span class="chip">${esc(t("closes {refs}", { refs: refOfKey(c) }))}</span>`);
      facts.push(`<span class="dim"><span class="add">+${x.additions ?? 0}</span> <span class="del">−${x.deletions ?? 0}</span> · ${esc(t("{n} files", { n: x.files ?? 0 }))}</span>`);
    }
    if (p.kind === "project" && i.inProject === false) facts.push(`<span class="chip st warn">${esc(t("not in this project"))}</span>`);
    if (readOnly(i)) facts.push(`<span class="chip st">${esc(t("read-only: the repo is archived"))}</span>`);
    const tags = propTags(key);
    if (tags) facts.push(tags);
    html += `<div class="facts">${facts.join("")}</div>`;
    if (d?.error) html += `<div class="banner bad">${esc(t("GitHub could not be read: {why}", { why: d.error }))}</div>`;
    if (!det) {
      el.innerHTML = html + (d?.loading || !d ? `<div class="loading">${esc(t("Reading it from GitHub…"))}</div>` : "");
      return;
    }
    const sec = (title, small, body) => `<div class="sec"><h2>${esc(title)}${small ? `<small>${small}</small>` : ""}</h2><div class="box">${body}</div></div>`;
    if (x.kind === "pr") {
      const checks = det.checks ?? [];
      const bad = checks.filter((c) => c.state === "failure").length;
      const ok = checks.filter((c) => c.state === "success").length;
      const skipped = checks.filter((c) => ["neutral", "skipped", "cancelled", "stale"].includes(c.state)).length;
      const running = checks.filter((c) => c.state === "pending").length;
      if (checks.length)
        html += sec(
          t("Checks"),
          [bad ? `<span class="st bad">${esc(t("{n} failing", { n: bad }))}</span>` : "", running ? `<span class="st warn">${esc(t("{n} running", { n: running }))}</span>` : "", esc(t("{n} passed", { n: ok })), skipped ? esc(t("{n} skipped", { n: skipped })) : ""].filter(Boolean).join(" · "),
          checks
            .map((c) => {
              const icon = c.state === "failure" ? `<i class="ic x" aria-label="${esc(t("Failed"))}"></i>` : c.state === "pending" ? `<i class="ic clock" aria-label="${esc(t("Running"))}"></i>` : c.state === "success" ? `<i class="ic check" aria-label="${esc(t("Passed"))}"></i>` : `<i class="ic block gray" aria-label="${esc(t("Skipped"))}"></i>`;
              return partLine("check", c.name, `${icon}<span>${esc(c.name)}${c.summary && c.state === "failure" ? `<span class="sub">${esc(c.summary)}</span>` : ""}${c.log?.length ? `<pre class="log">${esc(c.log.join("\n"))}</pre>` : ""}</span><span class="r">${c.seconds !== null && c.seconds !== undefined ? esc(`${Math.floor(c.seconds / 60)}m ${pad(c.seconds % 60)}s`) : esc(CHECK_WORD[c.state]?.() ?? c.state ?? "")}</span>`);
            })
            .join(""),
        );
      const reviews = det.reviews ?? [];
      const threads = det.threads ?? [];
      const asked = x.reviewRequests?.length ? `<div class="ln dim">${esc(t("Review asked of {who}", { who: x.reviewRequests.join(", ") }))}</div>` : "";
      if (!reviews.length && !threads.length) html += sec(t("Reviews"), "", asked || `<div class="ln dim">${esc(t("No reviews yet."))}</div>`);
      else
        html += sec(
          t("Reviews"),
          threads.length ? esc(t("{n} threads open", { n: threads.length })) : "",
          asked +
          reviews.map((r) => `<div class="ln">${avatar(r.by)}<span>${esc(r.by)} · ${esc(REVIEW_WORD[r.state]?.() ?? r.state.toLowerCase().replace(/_/g, " "))}${r.text ? `<span class="said">${esc(r.text)}</span>` : ""}</span><span class="r">${esc(ago(r.at))}</span></div>`).join("") +
            threads.map((th) => partLine("review", th.line ? `${th.path}:${th.line}` : th.path, `${avatar(th.comments[0]?.by ?? "?")}<span>${esc(th.comments[0]?.by ?? "")}${th.outdated ? ` · ${esc(t("outdated"))}` : ""}<span class="said">${esc(th.comments[0]?.text ?? "")}</span><span class="sub">${esc(th.line ? `${th.path}:${th.line}` : th.path)}${th.comments.length > 1 ? ` · ${esc(t("{n} replies", { n: th.comments.length - 1 }))}` : ""}</span></span>`)).join(""),
        );
      const conflict = x.mergeable === "CONFLICTING";
      html += sec(t("Merge"), "", `<div class="ln">${conflict ? `<i class="ic warn" aria-hidden="true"></i>${esc(t("Conflicts with {base}", { base: x.base }))}` : x.mergeable === "MERGEABLE" ? `<i class="ic check" aria-hidden="true"></i>${esc(t("No conflicts with {base}", { base: x.base }))}` : `<i class="ic clock" aria-hidden="true"></i>${esc(t("GitHub is still working out whether it merges"))}`}<span class="r">${esc(mergeWord(det.mergeState, x.base))}</span></div>`);
      if (det.files?.length) html += sec(t("Files"), esc(String(x.files ?? det.files.length)), det.files.map((f) => partLine("file", f.path, `<i class="ic file" aria-hidden="true"></i><code>${esc(f.path)}</code><span class="r"><span class="add">+${f.additions}</span> <span class="del">−${f.deletions}</span></span>`)).join(""));
    }
    if (x.kind === "issue") {
      if (det.parent) html += sec(t("Parent"), "", refLine(det.parent));
      if (det.subIssues?.length) html += sec(t("Sub-issues"), x.subIssues ? esc(t("{a} of {b} done", { a: x.subIssues.completed, b: x.subIssues.total })) : "", det.subIssues.map(refLine).join(""));
      if (det.blockedBy?.length) html += sec(t("Blocked by"), "", det.blockedBy.map(refLine).join(""));
      if (det.blocking?.length) html += sec(t("Blocking"), "", det.blocking.map(refLine).join(""));
      if (det.pullRequests?.length) html += sec(t("Pull requests"), "", det.pullRequests.map(refLine).join(""));
    }
    const long = (det.body ?? "").length > 700 || (det.body ?? "").split("\n").length > 14;
    const folded = long && !state.unfolded.has(key);
    html += sec(t("Description"), long ? `<button class="link fold">${esc(folded ? t("Show all") : t("Show less"))}</button>` : "", det.body ? `<div class="text${folded ? " folded" : ""}">${esc(det.body)}</div>` : `<div class="ln dim">${esc(t("No description."))}</div>`);
    if (det.comments?.length) html += sec(t("Comments"), det.commentsTotal > det.comments.length ? esc(t("the last {n} of {m}", { n: det.comments.length, m: det.commentsTotal })) : "", det.comments.map((c) => `<div class="ln">${avatar(c.by)}<span>${esc(c.by)} · ${esc(ago(c.at))}<span class="said">${esc(c.text)}</span></span></div>`).join(""));
    // What the agent proposed on it: dashed, after the comments; nothing of it is on GitHub yet.
    const mine = [...waitingProps(), ...ownProps()].filter((y) => y.target?.key === key);
    if (mine.length)
      html += sec(
        t("Proposed, not on GitHub yet"),
        "",
        mine.map((y) => `<div class="ln prop-ln" data-prop="${esc(y.id)}">${y.do === "comment" ? `${avatar(p.viewer)}<span>${esc(t("Your reply, proposed"))} · ${esc(y.id)}<span class="said">${esc(y.content?.body ?? "")}</span></span>` : `<span>${esc(y.what)} · ${esc(y.id)}</span>`}</div>`).join(""),
      );
    el.innerHTML = html;
    if (shell.on) markPlace();
    // A failing job's log says why at its end (its last error): each log box starts there.
    for (const log of el.querySelectorAll(".log")) log.scrollTop = log.scrollHeight;
  }

  // -- the side panel --

  function renderSide() {
    if (shell.on && state.side !== "changes") return tellShell();
    if (state.side === "review") return renderReview();
    if (state.side === "changes") return renderChanges();
    renderComments();
  }

  function renderReview() {
    const list = p.review ?? [];
    let html = `<h2>${esc(t("Review"))} <small>${esc(t("{n} findings", { n: list.length }))}</small><span class="sp"></span><button class="close" aria-label="${esc(t("Close"))}">×</button></h2><div class="scroll">`;
    if (!list.length) html += `<p class="empty">${esc(p.syncedAt ? t("Nothing to review.") : t("Reading GitHub…"))}</p>`;
    let group = null;
    list.forEach((f, idx) => {
      if (f.group !== group) {
        group = f.group;
        html += `<div class="cap">${esc(RULE_GROUP[group]?.() ?? group)}</div>`;
      }
      const cur = state.finding === idx;
      const refs = f.items.slice(0, 8).map(refOfKey).join(" ") + (f.items.length > 8 ? ` +${f.items.length - 8}` : "");
      const where = f.repo ? `${f.repo.split("/")[1]}${f.milestone ? ` · ${f.milestone}` : ""}` : "";
      html += `<button class="fr${cur ? " cur" : ""}" data-finding="${idx}"><span class="sym">${f.rule === "looks-duplicate" ? "≈" : "·"}</span><span>${esc(RULE_LABEL[f.rule]?.(f) ?? f.rule)}</span><span class="c">${f.items.length || ""}</span><span class="refs">${esc([where, refs].filter(Boolean).join(" · "))}</span></button>`;
      // The cards whose Status is behind the facts move with one click: each sent from here, in Changes, with Undo.
      const move = f.rule === "column-behind" && f.moves?.length ? `<button class="sbtn primary move-these">${esc(t("Move these {n}", { n: f.moves.length }))}</button>` : "";
      // An old status update: its facts in the page's words, and a draft asked of the agent (a proposal, sent only when applied).
      if (cur && f.rule === "status-update-old") html += `<div class="fnote">${esc(oldUpdateText(f, { t, day }))} ${esc(t("A status update is said in your name: the agent can draft one from these facts, and it goes to GitHub only when you apply it. It can be deleted afterwards."))}<div class="act"><button class="sbtn comment-finding">${esc(t("Ask for a draft"))} <kbd>C</kbd></button><a class="sbtn" href="${esc(p.project?.url ?? "")}" target="_blank" rel="noopener">${esc(t("Open the updates on GitHub ↗"))}</a></div></div>`;
      else if (cur) html += `<div class="fnote">${f.detail ? esc(f.detail) : ""}${f.items.length ? `<div class="act">${move}<button class="sbtn comment-finding">${esc(t("Comment on them"))} <kbd>C</kbd></button></div>` : ""}</div>`;
    });
    // What this GitHub lacks (an older GitHub Enterprise Server): what needs it is refused here, with why.
    const lacks = lacksNote(p.host, t);
    if (lacks) html += `<div class="cap">${esc(t("This GitHub"))}</div><div class="gnote">${esc(lacks)}</div>`;
    html += `</div><div class="keys"><span><kbd>↵</kbd> ${esc(t("Show them"))}</span><span><kbd>C</kbd> ${esc(t("Comment on them"))}</span></div>`;
    side.innerHTML = html;
  }
  /** Cards behind the facts, moved now: sent by this page's server, each in Changes with Undo. */
  async function moveThem(f) {
    try {
      const r = await api.markMove(id, f.moves.map(({ item, from, to }) => ({ item, from, to })));
      say([r.started?.length ? t("Moving {n}: each is in Changes, with Undo.", { n: r.started.length }) : "", ...(r.refused ?? []).map((x) => `${refOfKey(x.item ?? "")}: ${markRefused(x.code, t)}`)].filter(Boolean).join(" · "));
    } catch (err) {
      say(err.message);
    }
    return refresh();
  }
  function findingGroup(f) {
    return { group: { view: "review", rule: f.rule, ...(f.repo ? { repo: f.repo } : {}), ...(f.milestone ? { milestone: f.milestone } : {}), ...(f.rule === "looks-duplicate" ? { items: f.items } : {}) }, label: `${t("Review")}: ${RULE_LABEL[f.rule]?.(f) ?? f.rule}${f.milestone ? ` · ${f.milestone}` : ""}`, items: f.items };
  }

  // Changes: on top what the agent proposed and waits for the person (dashed, not on GitHub yet), by the comment it
  // answers; each checked unless left out, shown whole as it will be sent. Below, what was sent, with Undo.
  const PROP_STATE = { queued: () => t("Waiting to send"), sending: () => t("Sending…"), failed: () => t("Not sent"), unsure: () => t("No clear answer"), sent: () => t("Sent"), left: () => t("Left out"), withdrawn: () => t("Withdrawn") };
  const shows = () => ({ esc, t, refOf: refOfKey });
  function propOp(x) {
    // An unclear one is not checked until its last try can no longer land (it counts down).
    const can = canSend(x) && retryIn(x) === 0;
    const on = isChecked(x);
    const head = proposalHead(x, shows());
    // New (came while Changes was open) or revised (the agent changed it since you saw it): not checked until you check it.
    const fresh = freshness(x, state.propSeen);
    const tags = [
      x.public ? `<span class="tag pub" title="${esc(t("Anyone can read what is written there."))}">${esc(t("public"))}</span>` : "",
      fresh === "new" ? `<span class="tag fresh" title="${esc(t("It came while Changes was open: check it to send it."))}">${esc(t("new"))}</span>` : "",
      fresh === "revised" ? `<span class="tag fresh" title="${esc(t("The agent changed it after you saw it: read it, and check it to send it."))}">${esc(t("revised"))}</span>` : "",
      x.state !== "waiting" ? `<span class="tag st-${esc(x.state)}">${esc(PROP_STATE[x.state]?.() ?? x.state)}</span>` : "",
    ].join("");
    const lines = [];
    const why = reasonText(x, t);
    if (why) lines.push(`<div class="pwhy">${esc(why)}</div>`);
    if (x.mentions?.length) lines.push(`<div class="notify">${esc(t("Will notify: {who}", { who: x.mentions.map((m) => `@${m}`).join(" ") }))}</div>`);
    const problem = problemText(x, t);
    if (problem) lines.push(`<div class="${problem.kind === "github" ? "perr" : "pwarn"}"${problem.retry ? ` data-retry="${esc(x.id)}"` : ""}>${esc(problem.text)}</div>`);
    if (state.propSaid[x.id]) lines.push(`<div class="perr">${esc(state.propSaid[x.id])}</div>`);
    const spin = ["queued", "sending"].includes(x.state) ? `<i class="ic refresh spin" aria-hidden="true"></i>` : "";
    return (
      `<div class="op${on ? " on" : ""}${state.propCur === x.id ? " cur" : ""}${can ? "" : " off"}" data-prop="${esc(x.id)}">` +
      (can ? `<button class="cb${on ? " on" : ""}" data-pcheck="${esc(x.id)}" aria-label="${esc(t("Check or leave out"))}" aria-pressed="${on}"></button>` : `<span class="cbs">${spin}</span>`) +
      `<div class="pb"><div class="phd">${head}${tags}<span class="sp"></span><span class="pe"><span class="pid">${esc(x.id)}</span>${SENDABLE.includes(x.state) ? `<button class="px" data-leave="${esc(x.id)}" title="${esc(t("Leave it out: it is not sent"))}" aria-label="${esc(t("Leave it out: it is not sent"))}">×</button>` : ""}</span></div>${proposalBody(x, shows())}${lines.join("")}</div></div>`
    );
  }
  // What cannot be taken back: apart from Apply, no checkbox. Its own button reads its facts from GitHub now; a
  // second one, which says what it sends, sends it (read again right before, and a merge only of the head shown).
  const OWN_HEAD = { merge: () => t("Merge"), "delete-branch": () => t("Delete the branch"), transfer: () => t("Move to another repo"), "delete-issue": () => t("Delete the issue"), review: () => t("Review the pull request") };
  function ownProblem(x) {
    const pr = x.problem;
    if (x.state === "unsure" || pr?.by === "lost") return retryIn(x) > 0 ? t("No clear answer came from GitHub, and it may still be answering: its button opens again in {n} s, and looks for it first.", { n: retryIn(x) }) : t("No clear answer came from GitHub. Its button looks for it there first, and never sends it twice.");
    if (pr?.by === "check") return ownWhy(pr.code, t, x.do);
    if (pr?.by === "github" || (x.state === "failed" && x.error)) return t("GitHub turned it down: {words}", { words: x.error ?? "" });
    if (pr?.by === "changed") return t("It changed after its facts were read: open it again.");
    return null;
  }
  function ownOp(x) {
    const item = x.content?.item ?? x.target?.key ?? "";
    const going = ["queued", "sending"].includes(x.state);
    const f = state.ownOpen === x.id ? state.ownFacts[x.id] : null;
    const lines = [];
    // Its facts open: the words and kind are the facts' (read with the rev that is sent), not the list's.
    const read = Boolean(f?.data);
    if (!read && x.do === "review" && x.content?.body) lines.push(`<blockquote>${esc(x.content.body)}</blockquote>`);
    if (!read && x.do === "review" && x.content?.event) lines.push(`<div class="pwhy">${esc(ownSendWord(x, { event: x.content.event }, { t, refOf: refOfKey }))}</div>`);
    const problem = ownProblem(x);
    if (problem) lines.push(`<div class="${x.state === "unsure" ? "pwarn" : "perr"}">${esc(problem)}</div>`);
    if (state.ownSaid[x.id]) lines.push(`<div class="perr">${esc(state.ownSaid[x.id])}</div>`);
    let act = "";
    if (going) act = `<span class="dim"><i class="ic refresh spin" aria-hidden="true"></i> ${esc(PROP_STATE[x.state]())}</span>`;
    else if (!LOCAL) act = `<button class="sbtn" disabled title="${esc(t("Only on this computer: what cannot be taken back is not sent from a shared page."))}">${esc(t("Only on this computer"))}</button>`;
    else if (retryIn(x) > 0) act = `<button class="sbtn" disabled>${esc(ownOpenWord(x, { t, refOf: refOfKey }))}</button>`;
    else if (!f) act = `<button class="sbtn own-open" data-own-open="${esc(x.id)}">${esc(ownOpenWord(x, { t, refOf: refOfKey }))}</button>`;
    else if (f.loading) act = `<span class="dim">${esc(t("Reading it from GitHub…"))}</span>`;
    else if (f.error) act = `<div class="perr">${esc(f.error)}</div><button class="sbtn" data-own-cancel="${esc(x.id)}">${esc(t("Cancel"))}</button>`;
    else {
      // A transfer: the labels lost there are made there instead, if the person checks it.
      const all = [...(f.data.facts.lost ?? []), ...(f.data.facts.made ?? [])];
      const facts = x.do === "transfer" && typeof f.create === "boolean" ? { ...f.data.facts, lost: f.create ? [] : all, made: f.create ? all : [] } : f.data.facts;
      act = `<dl class="ofacts"><dt class="ohead">${esc(t("On GitHub now"))}</dt><dd class="ohead">${esc(clock(new Date().toISOString()))}</dd>${factRows(x, facts, { t }).map((r) => `<dt>${esc(r.k)}</dt><dd${r.bad || r.long ? ` class="${[r.bad ? "bad" : "", r.long ? "long" : ""].filter(Boolean).join(" ")}"` : ""}>${esc(r.v)}</dd>`).join("")}</dl>`;
      if (x.do === "merge" && (facts.methods?.length ?? 0) > 1) act += `<div class="omethod"><small>${esc(t("How"))}</small><span class="seg">${facts.methods.map((m) => `<button class="${m === f.method ? "on" : ""}" data-own-method="${esc(m)}" data-own="${esc(x.id)}">${esc(methodWord(m, t))}</button>`).join("")}</span></div>`;
      if (x.do === "transfer" && all.length) act += `<label class="omake"><input type="checkbox" data-own-make="${esc(x.id)}"${facts.made?.length ? " checked" : ""}> ${esc(t("Make the missing labels there"))}</label>`;
      // Changed since its facts were read (the agent proposed it again): read again, never sent as it was read.
      if (x.rev && f.data.rev !== x.rev) act += `<div class="perr">${esc(t("It changed after its facts were read: open it again."))}</div><div class="oact"><button class="sbtn" data-own-cancel="${esc(x.id)}">${esc(t("Cancel"))}</button><button class="sbtn" data-own-open="${esc(x.id)}">${esc(t("Read again"))}</button></div>`;
      else if (!facts.can) act += `<div class="perr">${esc(ownWhy(facts.why, t, x.do))}</div><div class="oact"><button class="sbtn" data-own-cancel="${esc(x.id)}">${esc(t("Cancel"))}</button><button class="sbtn" data-own-open="${esc(x.id)}">${esc(t("Read again"))}</button></div>`;
      else act += `<div class="oact"><button class="sbtn" data-own-cancel="${esc(x.id)}">${esc(t("Cancel"))}</button><button class="sbtn danger own-send" data-own-send="${esc(x.id)}"${f.sending ? " disabled" : ""}>${esc(ownSendWord(x, facts, { t, refOf: refOfKey, method: f.method }))}</button></div><div class="onote">${esc(t("It cannot be taken back: there is no Undo."))}</div>`;
    }
    return (
      `<div class="prop own" data-own="${esc(x.id)}"><div class="op"><span class="cbs"><i class="ic warn" aria-hidden="true"></i></span><div class="pb">` +
      `<div class="phd"><b>${esc(OWN_HEAD[x.do]?.() ?? x.do)}</b>${item ? `<code>${esc(refOfKey(item))}</code>` : ""}${x.target?.title ? `<span class="pt">${esc(x.target.title)}</span>` : ""}${x.state !== "waiting" ? `<span class="tag st-${esc(x.state)}">${esc(PROP_STATE[x.state]?.() ?? x.state)}</span>` : ""}<span class="sp"></span><span class="pe"><span class="pid">${esc(x.id)}</span>${SENDABLE.includes(x.state) ? `<button class="px" data-leave="${esc(x.id)}" title="${esc(t("Leave it out: it is not sent"))}" aria-label="${esc(t("Leave it out: it is not sent"))}">×</button>` : ""}</span></div>` +
      `${x.do === "transfer" ? `<div class="pwhy">${esc(t("To {repo}", { repo: x.content?.to ?? "" }))}</div>` : ""}${lines.join("")}<div class="oacts">${act}</div></div></div></div>`
    );
  }
  /** Its own button: the facts as GitHub has them now (nothing is sent). */
  async function openOwn(pid) {
    state.ownOpen = pid;
    state.ownFacts[pid] = { loading: true };
    delete state.ownSaid[pid];
    renderChanges();
    try {
      const data = await api.facts(id, pid);
      state.ownFacts[pid] = { data, method: data.facts?.method ?? null };
    } catch (err) {
      state.ownFacts[pid] = { error: err.message };
    }
    if (state.side === "changes") renderChanges();
  }
  /** The second button: sent by this page's server alone, as its facts were read (its rev, and what they showed: confirmBody). */
  async function sendOwn(pid) {
    const f = state.ownFacts[pid];
    const x = proposals().find((y) => y.id === pid);
    if (!f?.data || !x || f.sending) return;
    f.sending = true;
    renderChanges();
    try {
      const body = confirmBody(x, f.data, { method: f.method, create: f.create });
      const r = await api.confirm(id, body);
      const no = (r.refused ?? [])[0];
      if (no) state.ownSaid[pid] = no.changed ? t("It changed after its facts were read: open it again.") : no.wait ? t("Not sent: GitHub may still be answering its last try. Open it again in {n} s.", { n: no.wait }) : t("Not sent now: it is being sent already, or it no longer waits.");
      else {
        state.ownOpen = null;
        delete state.ownFacts[pid];
      }
    } catch (err) {
      state.ownSaid[pid] = err.message;
    }
    if (state.ownFacts[pid]) state.ownFacts[pid].sending = false;
    await refresh();
    renderChanges();
  }
  /** Merge… on a pull request: the person's own proposal (the one that waits, if there is one), opened in Changes. */
  async function ownFromItem(key) {
    try {
      const r = await api.own(id, { do: "merge", item: key });
      await refresh();
      if (!changesShown()) openChanges();
      state.side = "changes";
      state.sideOpen = true;
      state.railOpen = false;
      state.propFocus = false;
      layout();
      renderTop();
      await openOwn(r.proposal.id);
      side.querySelector(`[data-own="${CSS.escape(r.proposal.id)}"]`)?.scrollIntoView({ block: "nearest" });
    } catch (err) {
      say(err.message);
    }
  }
  /** The countdown of an unclear one, each second the page looks; when it ends, it can be checked again. */
  function tickRetry() {
    if (shell.on) tellShell();
    if (state.side === "comments") return void tickMarks();
    if (state.side !== "changes") return;
    if (ownProps().some((x) => x.retryAt && Date.parse(x.retryAt) > Date.now() - 3000) && !state.ownOpen) return void renderChanges();
    let ended = false;
    for (const el of side.querySelectorAll("[data-retry]")) {
      const x = proposals().find((y) => y.id === el.dataset.retry);
      const now = x && problemText(x, t);
      if (now?.retry) el.textContent = now.text;
      else ended = true;
    }
    if (ended) renderChanges();
  }
  function renderChanges() {
    const list = p.changes ?? [];
    // Drawn again as the agent and GitHub change: where the person had scrolled to stays.
    const was = state.side === "changes" ? side.querySelector(".scroll")?.scrollTop ?? 0 : 0;
    const wait = waitingProps();
    const own = ownProps();
    const n = checkedProps().length;
    let html = `<h2>${esc(t("Changes"))} <small>${esc(wait.length + own.length ? t("{n} wait for you", { n: wait.length + own.length }) : t("sent to GitHub"))}</small><span class="sp"></span>${wait.length ? `<button class="sbtn primary apply"${n && !state.applying ? "" : " disabled"}>${esc(t("Apply {n} checked", { n }))} <kbd>${esc(KEY.all)}</kbd></button>` : ""}<button class="close" aria-label="${esc(t("Close"))}">×</button></h2><div class="scroll">`;
    if (state.propSaid._) html += `<p class="perr-top">${esc(state.propSaid._)}</p>`;
    state.propOrder = [];
    if (wait.length) {
      html += `<div class="cap">${esc(t("Proposed · not on GitHub yet"))} <small>${esc(t("nothing goes until you apply it"))}</small></div>`;
      // By the comment each answers, in its order; what was said in the chat last.
      const groups = new Map();
      for (const x of wait) {
        const k = x.for === "chat" || !x.for?.thread ? "chat" : x.for.thread;
        (groups.get(k) ?? groups.set(k, []).get(k)).push(x);
      }
      const keys = [...groups.keys()].sort((a, b) => (a === "chat") - (b === "chat") || (groups.get(a)[0].for?.n ?? 0) - (groups.get(b)[0].for?.n ?? 0));
      for (const k of keys) {
        const g = groups.get(k);
        state.propOrder.push(...g.map((x) => x.id));
        html += `<div class="prop"><div class="from">${groupHead(g, { esc, t })}</div>${g.map(propOp).join("")}</div>`;
      }
    }
    if (own.length) html += `<div class="cap never">${esc(t("Cannot be undone"))} <small>${esc(t("each has its own button, never Apply"))}</small></div>` + own.map(ownOp).join("");
    if (wait.length || own.length) html += `<div class="cap">${esc(t("Sent · on GitHub"))}</div>`;
    if (!list.length) html += `<p class="empty">${esc(t("Nothing was sent from here yet. What an agent sends with apply shows here, with its old value, and Undo."))}</p>`;
    for (const c of list) {
      const why = c.for === "chat" ? t("said in the chat") : c.for === "review" ? t("Move these, from Review") : c.for?.undo ? t("undo of {id}", { id: c.for.undo }) : c.for?.n ? t("from comment {n}", { n: c.for.n }) : "";
      const back = c.undone || c.undoOf ? `<span class="dim">${esc(c.undone ? t("undone") : "")}</span>` : c.noUndo ? `<span class="${c.noUndoCode === "own" ? "never" : "dim"}" title="${esc(undoText({ refused: c.noUndo, code: c.noUndoCode ?? "no-undo" }, t))}">${esc(noUndoWord(c, t))}</span>` : `<button class="u" data-undo="${esc(c.id)}"><i class="ic undo" aria-hidden="true"></i>${esc(t("Undo"))}</button>`;
      // What Undo could not do (red), or what stays on GitHub after it (an edit's history, a closed issue), in the page's words.
      const notes = (c.notes ?? []).map((x) => noteText(x, t)).filter(Boolean);
      const said = state.undoSaid[c.id] ? `<span class="said">${esc(state.undoSaid[c.id])}</span>` : notes.length ? `<span class="also">${esc(notes.join(" "))}</span>` : c.also?.length ? `<span class="also">${esc(c.also.join(" "))}</span>` : "";
      html +=
        `<div class="logln${c.undone ? " undone" : ""}"><time>${esc(clock(c.at))}</time><span class="what"><code>${esc(refOfKey(c.item))}</code>${esc(c.what)}</span>${back}` +
        `<span class="why">${esc([c.id, c.proposal ? t("proposal {id}", { id: c.proposal }) : "", c.mark ? t("your mark {id}", { id: c.mark }) : "", why, c.by === "page" ? t("by you, on the page") : ""].filter(Boolean).join(" · "))}</span>${said}</div>`;
    }
    html += `</div>`;
    if (wait.length) html += `<div class="keys"><span><kbd>Space</kbd> ${esc(t("Check or leave out"))}</span><span><kbd>J</kbd> <kbd>K</kbd> ${esc(t("Next"))}</span><span><kbd>C</kbd> ${esc(t("Comment on a proposal"))}</span><span><kbd>${esc(KEY.all)}</kbd> ${esc(t("Apply"))}</span></div>`;
    side.innerHTML = html;
    const scroll = side.querySelector(".scroll");
    if (scroll && was) scroll.scrollTop = was;
    if (shell.on) {
      repoint();
      tellShell();
    }
  }
  /** Sends the checked proposals: the server's process sends them one by one, exactly as shown (their rev). */
  async function applyChecked() {
    const picks = checkedProps().map((x) => ({ id: x.id, rev: x.rev }));
    if (!picks.length || state.applying) return;
    state.applying = true;
    delete state.propSaid._;
    renderChanges();
    try {
      const r = await api.apply(id, picks);
      // Why one was not started, in the page's words.
      for (const x of r.refused ?? [])
        state.propSaid[x.id] = x.changed
          ? t("It changed after you looked at it: read it again, then apply.")
          : x.stale
            ? t("Not sent: it was edited on GitHub after this was proposed. Ask the agent to propose it again from the text it has now (C on it).")
            : x.wait
              ? t("Not sent: GitHub may still be answering its last try. Apply it again in {n} s.", { n: x.wait })
            : x.waits
              ? t("Not sent: it waits for {id}. Check that one too, or apply it first.", { id: x.waits })
              : t("Not sent now: it is being sent already, or it no longer waits.");
      for (const x of r.started ?? []) {
        delete state.propSaid[x];
        state.propCheck.delete(x);
      }
    } catch (err) {
      state.propSaid._ = err.message;
    } finally {
      state.applying = false;
    }
    await refresh();
    renderChanges();
  }
  function toggleProposal(pid) {
    const x = proposals().find((y) => y.id === pid);
    if (!x || !canSend(x) || retryIn(x) > 0) return;
    // What the person sees now is what they check (or leave out).
    setChecked(x, !isChecked(x), { check: state.propCheck, seen: state.propSeen });
    keepSeen();
    renderChanges();
  }
  function stepProposal(d) {
    const order = state.propOrder;
    if (!order.length) return;
    const at = order.indexOf(state.propCur);
    state.propCur = order[Math.max(0, Math.min(order.length - 1, at < 0 ? 0 : at + d))];
    if (shell.on) inHand("proposal");
    lightProposal();
    renderChanges();
    side.querySelector(`.op[data-prop="${CSS.escape(state.propCur)}"]`)?.scrollIntoView({ block: "nearest" });
  }

  // Comments.
  const whereOf = (a) => {
    if (!a) return t("Whole project");
    if (a.proposal) return `${t("Proposal {id}", { id: a.proposal.id })} · ${a.proposal.what ?? ""}`;
    const one = a.items?.[0];
    if (a.part) return `${refOfKey(one.key)} › ${partWord(a.part.kind)} · ${a.part.name}`;
    if (a.group) return a.label ?? t("A group");
    if (a.items.length === 1) return `${refOfKey(one.key)} ${one.title}`;
    return a.items.map((x) => refOfKey(x.key)).join(" ");
  };
  const partWord = (kind) => ({ check: t("check"), review: t("review"), file: t("file"), comment: t("comment") })[kind] ?? kind;
  const composer = (key, placeholder, to = "") => `
    <div class="composer" data-key="${esc(key)}">${to}
      <textarea rows="3" placeholder="${esc(placeholder)}">${esc(state.texts[key] ?? "")}</textarea>
      <div class="act"><button class="sbtn pend">${esc(t("Add to pending"))} <kbd>${esc(KEY.pend)}</kbd></button><button class="sbtn primary submit">${esc(t("Send"))} <kbd>${esc(KEY.send)}</kbd></button></div>
    </div>`;
  const changedLine = (a) => {
    const out = [];
    for (const x of a?.items ?? []) {
      const cur = items.get(x.key);
      if (!cur) continue;
      const st = cur.kind === "pr" && cur.state === "open" && cur.draft ? "draft" : cur.state;
      if (st !== x.state) out.push(t("{ref} is {state} now", { ref: refOfKey(x.key), state: (STATE_WORD[st] ?? (() => st))().toLowerCase() }));
      else if (cur.title !== x.title) out.push(t("{ref} was renamed", { ref: refOfKey(x.key) }));
    }
    return out.length ? `<div class="changed">${esc(out.join(" · "))}</div>` : "";
  };
  function card(x) {
    const st = commentState(x);
    const editing = st === "pending" && state.editing === x.id;
    const word = { pending: t("Pending"), queued: t("Queued"), taken: t("Agent got it"), answered: t("Agent replied") }[st];
    const msgs = editing ? x.messages.slice(0, -1) : x.messages;
    return (
      `<div class="thread ${st}${x.id === state.active ? " cur" : ""}" data-thread="${esc(x.id)}">` +
      `<div class="at"><span class="pin${st === "answered" ? " done" : ""}">${x.n}</span><span class="where">${esc(whereOf(x.anchor))}</span><span class="stt ${st}">${esc(word)}</span></div>` +
      changedLine(x.anchor) +
      msgs.map((m) => `<p class="msg ${esc(m.from)}"><b>${esc(m.from === "agent" ? t("Agent") : t("You"))}</b>${esc(m.text)}</p>`).join("") +
      (editing
        ? `<div class="composer" data-key="edit:${esc(x.id)}"><textarea rows="3">${esc(state.texts["edit:" + x.id] ?? lastOf(x).text)}</textarea><div class="act"><button class="sbtn cancel">${esc(t("Cancel"))}</button><button class="sbtn primary save">${esc(t("Save"))} <kbd>${esc(KEY.send)}</kbd></button></div></div>`
        : st === "pending"
          ? `<div class="acts"><button class="link edit">${esc(t("Edit"))}</button><button class="link drop-it">${esc(t("Delete"))}</button><span class="sp"></span><button class="sbtn send">${esc(t("Send this one"))}</button></div>`
          : st === "queued"
            ? `<div class="acts"><span class="sp"></span><button class="link unsend">${esc(t("Withdraw"))}</button></div>`
            : x.id === state.active
              ? composer("reply:" + x.id, t("Reply"))
              : `<div class="acts"><span class="sp"></span><button class="link resolve">${esc(t("Resolve"))}</button></div>`) +
      `</div>`
    );
  }
  function draftTo() {
    const d = state.draft;
    if (!d) return "";
    const keys = d.items ?? [];
    if (d.proposal) return `<div class="to"><span class="chip ghost">${esc(t("Proposal {id}", { id: d.proposal.id }))}</span><span>${esc(d.proposal.what ?? "")}</span><button class="drop" title="${esc(t("Not about this: the whole project"))}">×</button></div>`;
    const chips = d.part ? `<span class="chip">${esc(refOfKey(keys[0]))} › ${esc(partWord(d.part.kind))} · ${esc(d.part.name)}</span>` : d.group ? `<span class="chip">${esc(d.label)}</span>` : keys.slice(0, 6).map((k) => `<span class="chip">${esc(refOfKey(k))}</span>`).join("") + (keys.length > 6 ? `<span>+${keys.length - 6}</span>` : "");
    const what = d.part || d.group ? "" : keys.length === 1 ? esc(items.get(keys[0])?.title ?? "") : esc(t("{n} items", { n: keys.length }));
    return `<div class="to">${chips}<span>${what}</span><button class="drop" title="${esc(t("Not about this: the whole project"))}">×</button></div>`;
  }
  /** An item's marks, with what the person wrote on it alone: one entry of "Not sent yet". */
  function markEntry(en) {
    const i = items.get(en.key);
    const rows = en.marks.map((m) => {
      const going = ["queued", "sending"].includes(m.state);
      const problem = markProblem(m, t);
      return (
        `<div class="mk" data-mark="${esc(m.id)}">${markWords(m, { t, refOf: refOfKey }).map((w) => `<span class="chip mark-tag${problem ? " warn" : ""}">${esc(w)}</span>`).join("")}<span class="sp"></span>` +
        (going ? `<span class="dim"><i class="ic refresh spin" aria-hidden="true"></i> ${esc(PROP_STATE[m.state]())}</span>` : `<button class="px" data-mark-drop="${esc(m.id)}" title="${esc(t("Take the mark back"))}" aria-label="${esc(t("Take the mark back"))}">×</button>`) +
        (problem ? `<div class="mprob"${m.state === "unsure" && waitIn(m) > 0 ? ` data-mretry="${esc(m.id)}"` : ""}>${esc(problem)}</div>` : "") +
        `</div>`
      );
    });
    const can = sendableMarks(en.marks).length + en.threads.length;
    return (
      `<div class="thread pending mark-entry" data-mark-item="${esc(en.key)}"><div class="at"><span class="where">${esc(i ? `${refOfKey(en.key)} ${i.title}` : refOfKey(en.key))}</span><span class="stt pending">${esc(t("Pending"))}</span></div>` +
      `<div class="mks">${rows.join("")}</div>` +
      (state.markSaid[en.key] ? `<div class="mprob">${esc(state.markSaid[en.key])}</div>` : "") +
      en.threads.map(card).join("") +
      `<div class="acts"><span class="dim">${esc(t("Marks are sent by this page, not by the agent"))}</span><span class="sp"></span><button class="sbtn mark-send" data-mark-send="${esc(en.key)}"${can ? "" : " disabled"}>${esc(t("Send this one"))}</button></div></div>`
    );
  }
  /** An unclear mark's countdown in Comments; when it ends it can be sent again. */
  function tickMarks() {
    let ended = false;
    for (const el of side.querySelectorAll("[data-mretry]")) {
      const m = (p.marks ?? []).find((y) => y.id === el.dataset.mretry);
      if (m && waitIn(m) > 0) el.textContent = markProblem(m, t);
      else ended = true;
    }
    if (ended) renderComments();
  }
  /** Comments, with the keys on an item's marks. */
  function showMarks(key) {
    state.side = "comments";
    state.sideOpen = true;
    state.railOpen = false;
    layout();
    renderTop();
    renderComments();
    side.querySelector(`.mark-entry[data-mark-item="${CSS.escape(key)}"]`)?.scrollIntoView({ block: "nearest" });
  }
  function renderComments() {
    if (shell.on) return tellShell();
    const focused = document.activeElement?.closest?.(".composer")?.dataset.key;
    const caret = focused ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    const pending = inState("pending").sort(byQueue);
    const entries = pendingEntries(pending, p.marks);
    const all = pending.length + sendableMarks(p.marks).length;
    const queued = inState("queued").sort(byQueue);
    const sent = openThreads()
      .filter((x) => ["taken", "answered"].includes(commentState(x)))
      .sort((a, b) => cmp(lastOf(b)?.at ?? "", lastOf(a)?.at ?? "") || b.n - a.n);
    let queue = "";
    for (let i = 0; i < queued.length; ) {
      const batch = queued[i].batch;
      let j = i + 1;
      while (batch && j < queued.length && queued[j].batch === batch) j++;
      const group = queued.slice(i, j);
      queue += batch && group.length > 1 ? `<div class="batch" data-batch="${esc(batch)}"><div class="head"><span>${esc(t("Sent together: {n} · {time}", { n: group.length, time: clock(group[0].sent) }))}</span><span class="sp"></span><button class="link unsend-all">${esc(t("Withdraw all"))}</button></div>${group.map(card).join("")}</div>` : group.map(card).join("");
      i = j;
    }
    side.innerHTML =
      `<h2>${esc(t("Comments"))} <small>${esc(t("{n} open", { n: openThreads().length }))}</small><span class="sp"></span>${all ? `<button class="sbtn primary sendall">${esc(t("Send all {n}", { n: all }))} <kbd>${esc(KEY.all)}</kbd></button>` : ""}<button class="close" aria-label="${esc(t("Close"))}">×</button></h2>` +
      `<div class="scroll"><div class="agentline${state.listening ? " on" : ""}">${esc(state.listening ? t("An agent is listening. What you send goes to it now.") : t("No agent is listening. What you send waits in line, and it takes them in order next time."))}</div>` +
      composer("new", state.draft ? t("What about it? Ask, or say what to do.") : t("Write about the whole project…"), draftTo()) +
      (openThreads().length === 0 && !entries.length ? `<p class="empty">${esc(t("No comments yet. Choose an item, a group or a part of one and press C."))}</p>` : "") +
      (entries.length ? `<div class="cap">${esc(t("Not sent yet"))} <small>${esc(t("only you see these; {key} sends them together", { key: KEY.all }))}</small></div>` + entries.map((en) => (en.thread ? card(en.thread) : markEntry(en))).join("") : "") +
      (queued.length ? `<div class="cap">${esc(t("Queued"))} <small>${esc(t("the agent takes them in order next time it checks"))}</small></div>` + queue : "") +
      (sent.length ? `<div class="cap">${esc(t("Sent"))}</div>` + sent.map(card).join("") : "") +
      `</div><div class="keys"><span><kbd>J</kbd> <kbd>K</kbd> ${esc(t("Next"))}</span><span><kbd>←</kbd> <kbd>→</kbd> ${esc(t("Next column"))}</span><span><kbd>X</kbd> ${esc(t("Select"))}</span><span><kbd>C</kbd> ${esc(t("Interact"))}</span><span><kbd>L</kbd> <kbd>M</kbd> <kbd>A</kbd> <kbd>E</kbd>${statusField() ? " <kbd>S</kbd>" : ""} ${esc(t("Mark"))}</span><span><kbd>O</kbd> ${esc(t("Open on GitHub"))}</span><span><kbd>R</kbd> ${esc(t("Sync"))}</span><span><kbd>/</kbd> ${esc(t("Filter"))}</span></div>`;
    if (focused) {
      const again = side.querySelector(`.composer[data-key="${CSS.escape(focused)}"] textarea`);
      if (again) {
        again.focus();
        again.setSelectionRange(caret[0], caret[1]);
      }
    }
    tellBubble();
  }

  const sameKeys = (a, b) => a.length === b.size && a.every((k) => b.has(k));
  const placeOf = (d) => (!d ? "project" : d.proposal ? `proposal:${d.proposal.id}` : d.group ? `group:${JSON.stringify(d.group)}` : `${d.part ? `part:${d.part.kind}:${d.part.name}:` : "items:"}${[...(d.items ?? [])].sort().join(" ")}`);
  /** Points the comment being written at another place. Words written and not sent stay with the place they were written for, and come back with it. */
  function pointAt(d) {
    const from = placeOf(state.draft);
    const to = placeOf(d);
    if (from !== to) {
      if ((state.texts.new ?? "").trim()) state.kept.set(from, state.texts.new);
      else state.kept.delete(from);
      state.texts.new = state.kept.get(to) ?? "";
      state.kept.delete(to);
    }
    state.draft = d;
    state.moved = null;
    state.touched = false;
  }
  /** Starts a comment on what is chosen: a part of an item, the checked items, a group, a finding, or the chosen item (embedded: `only`, that item). */
  function startComment(only = null) {
    if (shell.on) return void writeHere(only);
    // A comment that was started and not sent, and the person went on to an item it is not about: the checks or the
    // group it was started from are let go (unless they changed them since), so this one is about what is chosen now.
    const old = state.draft;
    let letGo = false;
    if (!only && old && state.moved && !state.touched && !(old.items ?? []).includes(state.moved) && !state.part) {
      if (!old.group && !old.part && state.checked.size && sameKeys(old.items ?? [], state.checked)) {
        state.checked.clear();
        letGo = true;
      }
      if (old.group && state.group && JSON.stringify(old.group) === JSON.stringify(state.group.group)) {
        state.group = null;
        letGo = true;
      }
    }
    let d = null;
    const f = state.finding !== null && state.side === "review" ? p.review?.[state.finding] : null;
    // A proposal the keys are on in Changes: the comment is about it (the agent answers with replaces or withdraw).
    const prop = state.side === "changes" && state.propFocus ? waitingProps().find((x) => x.id === state.propCur) : null;
    if (only && items.has(only)) d = { items: [only] };
    else if (prop) d = { items: prop.target?.key && items.has(prop.target.key) ? [prop.target.key] : [], proposal: { id: prop.id, do: prop.do, what: prop.what, title: prop.target?.title ?? null } };
    else if (state.part && items.has(state.part.key)) d = { items: [state.part.key], part: { kind: state.part.kind, name: state.part.name } };
    else if (state.checked.size) d = { items: [...state.checked] };
    else if (f && (f.items.length || f.rule === "status-update-old")) d = findingGroup(f);
    else if (state.group) d = { ...state.group };
    else if (items.has(state.open ?? state.sel)) d = { items: [state.open ?? state.sel] };
    pointAt(d);
    // Asking for a status update's draft: the words to the agent are there to send or change.
    if (f?.rule === "status-update-old" && d?.group?.rule === "status-update-old" && !(state.texts.new ?? "").trim()) state.texts.new = t("Draft a status update from these facts: what was closed since the last one, what lags behind, how the milestones and iterations stand.");
    state.part = null;
    state.propFocus = false;
    state.side = "comments";
    state.sideOpen = true;
    state.railOpen = false;
    layout();
    renderTop();
    if (letGo) renderMain();
    renderComments();
    side.querySelector('.composer[data-key="new"] textarea')?.focus();
  }

  async function act(body) {
    const r = await api.comment(id, body);
    await loadComments(true);
    return r;
  }
  // Embedded: what was sent to the agent's queue, as the host shows it: which part of the project (the repo, or
  // the view a group is of) and where (the item in words, its part, the group, the proposal).
  const VIEW_NAME = { now: () => t("Now"), list: () => t("List"), board: () => boardName(), tree: () => t("Tree"), people: () => t("People"), review: () => t("Review") };
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  function sentItem(x) {
    const a = x.anchor;
    const pins = a?.items ?? [];
    const named = (y) => `${y.key.startsWith("draft:") ? t("Draft") : y.key} ${y.title ?? items.get(y.key)?.title ?? ""}`.trim();
    const repos = [...new Set(pins.map((y) => (y.key.startsWith("draft:") ? "" : y.key.split("#")[0])))];
    const board = !a ? p.title : a.group ? VIEW_NAME[a.group.view]?.() ?? p.title : repos.length === 1 && repos[0] ? repos[0] : VIEW_NAME[state.view]?.() ?? p.title;
    const where = !a ? t("Whole project") : a.proposal ? `${t("Proposal {id}", { id: a.proposal.id })} · ${a.proposal.what ?? ""}` : a.part && pins[0] ? `${named(pins[0])} › ${partWord(a.part.kind)} · ${a.part.name}` : a.group ? a.label ?? t("A group") : pins.length === 1 ? named(pins[0]) : pins.map((y) => y.key).join(", ");
    return { board: cut(String(board ?? ""), 120), where: cut(where, 120), text: cut(lastOf(x)?.text ?? "", 2000) };
  }
  /** Embedded: tells the host the comments that went to the agent's queue. */
  function tellSent(threads) {
    if (!EMBED) return;
    const sent = threads.filter((x) => x?.sent).slice(0, 20);
    if (sent.length) tell("commentsSent", { items: sent.map(sentItem) });
  }
  /** The place of a comment being written, as the server takes it (null: the whole project). */
  const anchorOf = (draft) => (draft ? { items: draft.items, ...(draft.part ? { part: draft.part } : {}), ...(draft.group ? { group: draft.group, label: draft.label } : {}), ...(draft.proposal ? { proposal: draft.proposal } : {}) } : null);
  async function submit(key, how) {
    const text = (state.texts[key] ?? "").trim();
    if (!text) return void (how === "all" && sendAll());
    state.texts[key] = "";
    const send = how === "send";
    const draft = state.draft;
    try {
      if (key === "new") {
        state.draft = null;
        const r = await act({ op: "new", anchor: anchorOf(draft), text, send });
        if (send) tellSent([r?.thread]);
        if (EMBED && !hostPanel) {
          hidePanel();
          layout();
          renderTop();
        }
        state.checked.clear();
        state.group = null;
        renderMain();
      } else {
        const r = await act({ op: "say", id: key.slice("reply:".length), text, send });
        if (send) tellSent([r?.thread]);
      }
      if (how === "all") await sendAll();
    } catch (e) {
      state.texts[key] = text;
      if (key === "new") state.draft = draft;
      console.error(e);
      renderComments();
    }
  }
  /** Everything not sent yet: the person's marks (this page's server sends them) and their pending comments (to the agent). */
  async function sendAll() {
    if (shell.on) return void (await sendKept());
    const picks = sendableMarks(p.marks);
    if (picks.length) await sendMarks(picks);
    if (inState("pending").length) tellSent((await act({ op: "send-all" }))?.threads ?? []);
  }
  /** Sends marks as the person saw them (their revs); why one was not started, in the page's words. */
  async function sendMarks(picks) {
    try {
      const r = await api.markSend(id, picks);
      const itemOf = (mid) => (p.marks ?? []).find((y) => y.id === mid)?.item;
      for (const mid of r.started ?? []) delete state.markSaid[itemOf(mid)];
      for (const x of r.refused ?? []) {
        const key = itemOf(x.id);
        if (key) state.markSaid[key] = x.changed ? t("It changed after you looked at it: read it again, then send it.") : x.wait ? t("Not sent: GitHub may still be answering its last try. Send it again in {n} s.", { n: x.wait }) : t("Not sent now: it is being sent already, or it no longer waits.");
      }
    } catch (err) {
      say(err.message);
    }
    await refresh();
    if (state.side === "comments") renderComments();
  }
  async function saveEdit(threadId) {
    const key = "edit:" + threadId;
    const text = (state.texts[key] ?? "").trim();
    try {
      if (text) await act({ op: "edit", id: threadId, text });
      delete state.texts[key];
      state.editing = null;
      renderComments();
    } catch (e) {
      console.error(e);
    }
  }

  side.addEventListener("input", (e) => {
    const k = e.target.closest(".composer")?.dataset.key;
    if (k) state.texts[k] = e.target.value;
  });
  side.addEventListener("keydown", (e) => {
    const key = e.target.closest(".composer")?.dataset.key;
    if (!key) return;
    if (e.key === "Escape") {
      e.preventDefault();
      if (key.startsWith("edit:")) {
        state.editing = null;
        delete state.texts[key];
        return void renderComments();
      }
      return void e.target.blur();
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
  side.addEventListener("click", async (e) => {
    if (e.target.closest(".close")) {
      state.sideOpen = false;
      // Embedded, the side panel can be put away on a wide page too.
      if (EMBED) {
        hidePanel();
        hostPanel = false;
      }
      if (shell.on) return void closeChanges();
      layout();
      return void (EMBED && renderTop());
    }
    const finding = e.target.closest("[data-finding]");
    if (finding) {
      const idx = Number(finding.dataset.finding);
      state.finding = state.finding === idx ? null : idx;
      state.lit = new Set(state.finding === null ? [] : p.review[idx].items);
      if (state.lit.size && state.view !== "now") state.open = null;
      renderReview();
      return void renderMain();
    }
    if (e.target.closest(".comment-finding")) return void startComment();
    const moveThese = e.target.closest(".move-these");
    if (moveThese) {
      const f = p.review?.[state.finding];
      if (!f?.moves?.length) return;
      moveThese.disabled = true;
      return void moveThem(f);
    }
    const ownOpen = e.target.closest("[data-own-open]");
    if (ownOpen) return void openOwn(ownOpen.dataset.ownOpen);
    const ownCancel = e.target.closest("[data-own-cancel]");
    if (ownCancel) {
      state.ownOpen = null;
      delete state.ownFacts[ownCancel.dataset.ownCancel];
      return void renderChanges();
    }
    const ownMethod = e.target.closest("[data-own-method]");
    if (ownMethod) {
      const f = state.ownFacts[ownMethod.dataset.own];
      if (f?.data) f.method = ownMethod.dataset.ownMethod;
      return void renderChanges();
    }
    const make = e.target.closest("[data-own-make]");
    if (make) {
      const f = state.ownFacts[make.dataset.ownMake];
      if (f?.data) f.create = make.checked;
      return void renderChanges();
    }
    const ownSend = e.target.closest("[data-own-send]");
    if (ownSend) return void sendOwn(ownSend.dataset.ownSend);
    const dropMark = e.target.closest("[data-mark-drop]");
    if (dropMark) {
      dropMark.disabled = true;
      try {
        await api.markDrop(id, dropMark.dataset.markDrop);
      } catch (err) {
        say(err.message);
      }
      await refresh();
      return void renderComments();
    }
    const sendEntry = e.target.closest("[data-mark-send]");
    if (sendEntry) {
      const en = pendingEntries(inState("pending"), p.marks).find((x) => x.key === sendEntry.dataset.markSend);
      if (!en) return;
      sendEntry.disabled = true;
      const picks = sendableMarks(en.marks);
      if (picks.length) await sendMarks(picks);
      const went = [];
      for (const x of en.threads) went.push((await api.comment(id, { op: "send", id: x.id }).catch(() => null))?.thread);
      tellSent(went);
      return void loadComments(true);
    }
    if (e.target.closest(".apply")) return void applyChecked();
    const check = e.target.closest("[data-pcheck]");
    if (check) {
      state.propCur = check.dataset.pcheck;
      state.propFocus = true;
      return void toggleProposal(check.dataset.pcheck);
    }
    const leaveIt = e.target.closest("[data-leave]");
    if (leaveIt) {
      leaveIt.disabled = true;
      try {
        await api.leave(id, leaveIt.dataset.leave);
        state.propCheck.delete(leaveIt.dataset.leave);
      } catch (err) {
        state.propSaid[leaveIt.dataset.leave] = err.message;
      }
      await refresh();
      return void renderChanges();
    }
    const op = e.target.closest(".op[data-prop]");
    if (op && !e.target.closest("a, button, textarea")) {
      state.propCur = op.dataset.prop;
      state.propFocus = true;
      if (shell.on) inHand("proposal");
      lightProposal();
      return void renderChanges();
    }
    const u = e.target.closest("[data-undo]");
    if (u) {
      u.disabled = true;
      try {
        const r = await api.undo(id, u.dataset.undo);
        state.undoSaid[u.dataset.undo] = r.refused ? undoText(r, t) : "";
      } catch (err) {
        state.undoSaid[u.dataset.undo] = err.message;
      }
      await refresh();
      return void renderChanges();
    }
    const thread = e.target.closest(".thread")?.dataset.thread;
    if (e.target.closest(".sendall")) return void sendAll();
    if (e.target.closest(".submit")) return void submit(e.target.closest(".composer").dataset.key, "send");
    if (e.target.closest(".pend")) return void submit(e.target.closest(".composer").dataset.key, "pend");
    if (e.target.closest(".drop")) {
      pointAt(null);
      return void renderComments();
    }
    if (e.target.closest(".resolve")) return void act({ op: "resolve", id: thread });
    if (e.target.closest(".send")) return void act({ op: "send", id: thread }).then((r) => tellSent([r?.thread]));
    if (e.target.closest(".unsend")) return void act({ op: "unsend", id: thread });
    if (e.target.closest(".unsend-all")) {
      const batch = e.target.closest(".batch").dataset.batch;
      for (const x of inState("queued").filter((y) => y.batch === batch)) await api.comment(id, { op: "unsend", id: x.id }).catch(() => {});
      return void loadComments(true);
    }
    if (e.target.closest(".drop-it")) return void act({ op: "drop", id: thread });
    if (e.target.closest(".edit")) {
      state.editing = thread;
      state.texts["edit:" + thread] = lastOf(state.threads.find((x) => x.id === thread)).text;
      renderComments();
      return void side.querySelector(`.composer[data-key="edit:${CSS.escape(thread)}"] textarea`)?.focus();
    }
    if (e.target.closest(".cancel")) {
      state.editing = null;
      delete state.texts["edit:" + thread];
      return void renderComments();
    }
    if (e.target.closest(".save")) return void saveEdit(thread);
    if (e.target.closest("textarea, button")) return;
    const entry = e.target.closest(".mark-entry");
    if (entry && !thread && items.has(entry.dataset.markItem)) {
      const key = entry.dataset.markItem;
      if (opensWhole() || NARROW.matches) state.open = key;
      else if (!state.order.includes(key)) {
        state.view = "list";
        state.open = key;
        renderRail();
      }
      return void choose(key);
    }
    if (thread && thread !== state.active) {
      state.active = thread;
      const a = state.threads.find((x) => x.id === thread)?.anchor;
      renderComments();
      const keys = (a?.items ?? []).map((x) => x.key).filter((k) => items.has(k));
      state.lit = new Set(keys.length > 1 ? keys : []);
      if (NARROW.matches) {
        state.sideOpen = false;
        layout();
      }
      if (keys.length === 1) {
        if (opensWhole() || NARROW.matches) state.open = keys[0];
        else if (!state.order.includes(keys[0])) {
          state.view = "list";
          state.open = keys[0];
          renderRail();
        }
        choose(keys[0]);
      } else renderMain();
    }
  });

  // -- the person's marks: a key's picker on the checked items (else the chosen one); nothing is sent until they send it --

  const MARK_KEY = { l: "label", m: "milestone", a: "assignee", e: "close", s: "field" };
  const pickerEl = document.createElement("div");
  pickerEl.className = "picker";
  pickerEl.hidden = true;
  const toastEl = document.createElement("div");
  toastEl.className = "toast";
  toastEl.hidden = true;
  toastEl.setAttribute("role", "status");
  app.append(pickerEl, toastEl);
  let toastTimer = null;
  /** A line at the bottom for a few seconds: what a key or a button did not do, and why. */
  function say(text) {
    toastEl.textContent = text ?? "";
    toastEl.hidden = !text;
    clearTimeout(toastTimer);
    if (text) toastTimer = setTimeout(() => (toastEl.hidden = true), 7000);
  }
  /** Opens a key's picker on the checked items, else the chosen one; false when there is none. */
  function openPicker(kind, field = null) {
    // In a shell, what is in hand: the checked ones only while they are.
    const keys = targetsOf(shell.on && state.hand !== "checked" ? new Set() : state.checked, state.open ?? state.sel).filter((k) => items.has(k));
    if (!keys.length) return false;
    if (kind === "field" && p.kind !== "project") {
      say(t("S and ⇧S set a GitHub Project's fields; these are repos."));
      return true;
    }
    state.picker = { kind, field, keys, filter: "", cur: 0, extra: [], looking: false, said: null };
    renderPicker(true);
    pickerEl.querySelector(".pf")?.focus();
    return true;
  }
  function closePicker() {
    state.picker = null;
    pickerEl.hidden = true;
    pickerEl.innerHTML = "";
  }
  /** What the picker offers now: from the project as read, with what the person marked. */
  function pickerNow() {
    const pk = state.picker;
    const list = pk.keys.map((k) => items.get(k)).filter(Boolean);
    const data = pickerFor(pk.kind, { items: list, p, marks: p.marks, t, refOf: refOfKey, field: pk.field, extra: pk.extra });
    let options = filterOptions(data.options, pk.filter);
    // A name no one here has: who GitHub lets be assigned in those repos.
    const name = pk.filter.trim().replace(/^@/, "");
    if (data.kind === "assignee" && name && !data.options.some((o) => o.value.toLowerCase() === name.toLowerCase())) options = [...options, { lookup: name, label: pk.looking ? t("Looking on GitHub…") : t("Look for {name} on GitHub", { name }) }];
    return { data, options };
  }
  function renderPicker(fresh = false) {
    const pk = state.picker;
    if (!pk) return closePicker();
    const { data, options } = pickerNow();
    pk.cur = Math.max(0, Math.min(options.length - 1, pk.cur));
    if (fresh || !pickerEl.querySelector(".pf")) pickerEl.innerHTML = `<div class="ph"></div><input class="pf" autocomplete="off" spellcheck="false"><div class="pl" role="listbox"></div><div class="psaid"></div><div class="pk"></div>`;
    pickerEl.hidden = false;
    pickerEl.setAttribute("role", "dialog");
    pickerEl.setAttribute("aria-label", data.title);
    const onWhat = pk.keys.length === 1 ? `${refOfKey(pk.keys[0])} ${items.get(pk.keys[0])?.title ?? ""}` : t("{n} items", { n: pk.keys.length });
    pickerEl.querySelector(".ph").innerHTML = `<b>${esc(data.title)}</b><span class="dim">${esc(onWhat)}</span>`;
    const input = pickerEl.querySelector(".pf");
    input.placeholder = t("Type to filter");
    input.setAttribute("aria-label", t("Type to filter"));
    if (input.value !== pk.filter) input.value = pk.filter;
    const tick = (o) => (o.now === "on" ? "✓" : o.now === "mixed" ? "–" : "");
    const dot = (o) => (/^[0-9a-f]{6}$/i.test(o.color ?? "") ? `<i class="d" style="background:#${o.color}"></i>` : "");
    pickerEl.querySelector(".pl").innerHTML = options.length
      ? options.map((o, i) => `<button class="po${i === pk.cur ? " cur" : ""}${o.lookup ? " look" : ""}" data-i="${i}" role="option" aria-selected="${i === pk.cur}" tabindex="-1"><span class="pc">${tick(o)}</span>${dot(o)}<span class="l">${esc(o.label)}</span>${o.sub ? `<small>${esc(o.sub)}</small>` : ""}${o.next ? `<span class="nx">›</span>` : ""}</button>`).join("")
      : `<div class="pe">${esc(t("Nothing matches."))}</div>`;
    pickerEl.querySelector(".psaid").textContent = pk.said ?? "";
    pickerEl.querySelector(".pk").innerHTML = `<span><kbd>↑</kbd> <kbd>↓</kbd></span><span><kbd>↵</kbd> ${esc(data.multi ? t("Mark or take back") : t("Mark"))}</span><span><kbd>Esc</kbd> ${esc(t("Close"))}</span><span class="sp"></span><span>${esc(t("Not sent until you send it"))}</span>`;
    pickerEl.querySelector(".po.cur")?.scrollIntoView({ block: "nearest" });
  }
  /** An option chosen: the mark is kept on the server (not sent); a duplicate's issue or a field's values come next. */
  async function pickOption(i) {
    const pk = state.picker;
    if (!pk) return;
    const { data, options } = pickerNow();
    const o = options[i];
    if (!o) return;
    if (o.lookup) return void lookUp(o.lookup);
    const r = markRequest(data, o, pk.keys);
    if (!r) return;
    if (r.next) {
      Object.assign(pk, { kind: r.next.kind, field: r.next.field ?? pk.field, filter: "", cur: 0, said: null });
      renderPicker(true);
      return void pickerEl.querySelector(".pf")?.focus();
    }
    let said = null;
    try {
      const res = await api.markSet(id, r);
      const no = res.refused ?? [];
      if (no.length) said = no.map((x) => `${refOfKey(x.item)}: ${markRefused(x.code, t)}`).join(" · ");
    } catch (err) {
      said = err.message;
    }
    await refresh();
    if (state.picker !== pk) return;
    if (!data.multi) {
      closePicker();
      if (said) say(said);
      return;
    }
    pk.said = said;
    renderPicker();
  }
  async function lookUp(name) {
    const pk = state.picker;
    const repos = [...new Set(pk.keys.map((k) => items.get(k)?.repo).filter(Boolean))];
    pk.looking = true;
    renderPicker();
    try {
      const found = (await Promise.all(repos.map((r) => api.assignable(id, r, name)))).flatMap((x) => x.users.map((u) => u.login));
      pk.extra = [...new Set([...pk.extra, ...found])];
      pk.said = found.length ? null : t("GitHub has no one by that name who can be assigned there.");
    } catch (err) {
      pk.said = err.message;
    }
    pk.looking = false;
    if (state.picker === pk) renderPicker();
  }
  pickerEl.addEventListener("input", (e) => {
    if (!state.picker || !e.target.matches(".pf")) return;
    state.picker.filter = e.target.value;
    state.picker.cur = 0;
    renderPicker();
  });
  pickerEl.addEventListener("keydown", (e) => {
    const pk = state.picker;
    if (!pk || e.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      return void closePicker();
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      pk.cur += e.key === "ArrowDown" ? 1 : -1;
      return void renderPicker();
    }
    if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      pickOption(pk.cur);
    }
  });
  // A click on an option keeps the keys in the filter.
  pickerEl.addEventListener("mousedown", (e) => {
    if (e.target.closest(".po")) e.preventDefault();
  });
  pickerEl.addEventListener("click", (e) => {
    const o = e.target.closest(".po");
    if (o) pickOption(Number(o.dataset.i));
  });
  document.addEventListener("mousedown", (e) => {
    if (state.picker && !pickerEl.contains(e.target)) closePicker();
  });

  // -- in a shell: what the person has in hand, the box beside it, what the shell is told and what it asks for (docs/EMBED.md, sections 10-12) --

  const SLIM = matchMedia("(max-width: 699px)");
  /** One thing is in hand at a time; the checked items stay checked. */
  function inHand(what) {
    state.hand = what;
    if (what !== "group") state.group = null;
    if (what !== "part") state.held = null;
    if (what !== "finding") state.finding = null;
    state.lit = new Set();
  }
  /** A Review finding by what it is: its place in the list changes as GitHub is read again. */
  const findKey = (f) => JSON.stringify([f.rule, f.repo ?? "", f.milestone ?? "", ...(f.rule === "looks-duplicate" ? f.items : [])]).slice(0, 380);
  const findingNow = () => (state.hand === "finding" ? (p.review ?? []).find((f) => findKey(f) === state.finding) ?? null : null);
  function handPlace() {
    if (state.hand === "part" && state.held && items.has(state.held.key)) return { items: [state.held.key], part: { kind: state.held.kind, name: state.held.name } };
    if (state.hand === "proposal") {
      const x = waitingProps().find((y) => y.id === state.propCur);
      return x ? { items: x.target?.key && items.has(x.target.key) ? [x.target.key] : [], proposal: { id: x.id, do: x.do, what: x.what, title: x.target?.title ?? null } } : null;
    }
    if (state.hand === "checked") return state.checked.size ? { items: [...state.checked].filter((k) => items.has(k)) } : null;
    const f = findingNow();
    if (f) return findingGroup(f);
    if (state.hand === "group" && state.group) return { ...state.group };
    const key = state.open ?? state.sel;
    return state.hand === "item" && items.has(key) ? { items: [key] } : null;
  }
  /** After anything the person chose: the place in hand is that; words written at the one before are kept pending there. */
  function repoint() {
    const before = state.pointer;
    state.pointer = handPlace();
    const [from, to] = [placeOf(before), placeOf(state.pointer)];
    if (from !== to) {
      if (state.writing) void keepWords(before);
      state.writing = false;
      state.texts.new = state.kept.get(to) ?? "";
      state.kept.delete(to);
    }
    renderBox();
    tellShell();
  }
  /** The element in the project a place is at now (in Changes, for a proposal shown there). */
  function placeEl(a) {
    if (!a) return null;
    const at = (el, s) => el.querySelector(s);
    if (a.proposal) return (changesShown() && at(side, `.op[data-prop="${CSS.escape(a.proposal.id)}"]`)) || at(main, `[data-prop="${CSS.escape(a.proposal.id)}"]`);
    if (a.part) return [...main.querySelectorAll(".ln[data-part]")].find((el) => el.dataset.key === a.items[0] && el.dataset.part === a.part.kind && el.dataset.name === a.part.name) ?? null;
    if (whole()) return at(main, ".read .facts:not(:empty)") ?? at(main, ".read .by");
    if (a.group && a.group.view !== "review") return at(main, ".grp.sel, .gh.sel, .ph.sel, .colh.sel") ?? (a.group.parent ? at(main, `[data-prog="${CSS.escape(a.group.parent)}"]`) : null);
    const has = new Set(a.items);
    return [...main.querySelectorAll(".row[data-key], .tr[data-key], .card[data-key]")].find((el) => has.has(el.dataset.key)) ?? (a.group ? at(main, ".lhead") : null);
  }
  function markPlace() {
    if (state.pointer?.part) placeEl(state.pointer)?.classList.add("pointed");
    // The item chosen before, when something else is in hand now.
    if (!["item", "part"].includes(state.hand)) for (const el of main.querySelectorAll("[data-key].sel")) el.classList.remove("sel");
  }

  // The box beside the place: one line that grows, the same as the other tome skills'.
  const X_ICON = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  const UP_ICON = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V3.5M3.8 7.5L8 3.3l4.2 4.2"/></svg>';
  /** A comment begins at what is in hand; with nothing in hand, or on a phone, in the shell's own box. */
  function openBox() {
    if (!state.pointer || SLIM.matches) return void tell("compose");
    state.writing = true;
    renderBox();
    bubble.querySelector("textarea")?.focus();
  }
  function renderBox() {
    const a = state.writing && !SLIM.matches ? state.pointer : null;
    tellBubble();
    const at = a ? placeOf(a) : "";
    if (bubble.dataset.at !== at) {
      bubble.dataset.at = at;
      const icon = (cls, title, svg) => `<button type="button" class="${cls}" title="${esc(title)}" aria-label="${esc(title)}">${svg}</button>`;
      bubble.innerHTML = a
        ? `<form class="pin-form"><label title="${esc(nameOfPlace(a))}">${esc(shortName(a))}</label><textarea rows="1" placeholder="${esc(t("Ask, or say what to do"))}" aria-label="${esc(nameOfPlace(a))}">${esc(state.texts.new ?? "")}</textarea>` +
          `${icon("x", t("Close comment"), X_ICON)}<button type="button" class="keep">${esc(t("Add to pending"))} <kbd>${esc(KEY.pend)}</kbd></button>${icon("up", t("Send comment"), UP_ICON)}</form>`
        : "";
    }
    placeBox();
    growBox();
  }
  function growBox() {
    const box = bubble.querySelector("textarea");
    if (!box || bubble.hidden) return;
    box.style.height = "auto";
    box.style.height = Math.min(box.scrollHeight, 120) + "px";
  }
  /** Under its place, over it when there is no room; hidden while its place is out of sight. */
  function placeBox() {
    const el = bubble.firstChild ? placeEl(state.pointer) : null;
    const seen = (el && side.contains(el) ? side : main).getBoundingClientRect();
    const r = el?.getBoundingClientRect();
    if (!r || !(r.width || r.height) || r.bottom < seen.top + 8 || r.top > seen.bottom - 8) return void (bubble.hidden = true);
    bubble.hidden = false;
    const [w, h] = [bubble.offsetWidth, bubble.offsetHeight];
    const under = Math.min(r.bottom, seen.bottom) + 6;
    const y = under + h <= seen.bottom - 8 ? under : Math.max(r.top, seen.top) - h - 6;
    bubble.style.left = Math.max(8, Math.min(r.left + 8, innerWidth - w - 8)) + "px";
    bubble.style.top = Math.max(seen.top + 8, Math.min(y, seen.bottom - h - 8)) + "px";
  }

  // -- comments from the box, and from the shell's --

  async function commentOn(a, text, send) {
    try {
      const r = await act({ op: "new", anchor: anchorOf(a), text, send });
      if (send) tellSent([r?.thread]);
      return true;
    } catch {
      return false;
    }
  }
  /** The person went on to another place, or closed the box: the words are kept pending where they were written. */
  async function keepWords(a) {
    const text = (state.texts.new ?? "").trim();
    state.texts.new = "";
    if (!text || state.sending || (await commentOn(a, text, false))) return;
    if (placeOf(a) === placeOf(state.pointer) && !state.texts.new) {
      state.texts.new = text;
      bubble.dataset.at = "";
      if (a) openBox();
    } else state.kept.set(placeOf(a), text);
    say(t("It was not saved. Your words are still where you wrote them."));
  }
  function closeBox() {
    if (!state.writing) return;
    state.writing = false;
    void keepWords(state.pointer);
    renderBox();
  }
  async function fromBox(how) {
    const text = (state.texts.new ?? "").trim();
    if (!text) return void (how === "all" && sendAll().catch(() => {}));
    if (state.sending) return;
    const a = state.pointer;
    state.sending = true;
    const done = await commentOn(a, text, how === "send");
    state.sending = false;
    if (!done) {
      say(t("It was not saved. Your words are still where you wrote them."));
      if (placeOf(a) !== placeOf(state.pointer)) state.kept.set(placeOf(a), text);
      return;
    }
    if (placeOf(a) === placeOf(state.pointer)) {
      state.texts.new = "";
      state.writing = false;
      placeDone();
    }
    if (how === "all") await sendAll().catch(() => {});
  }
  /** What was in hand was commented on: the checks and the group are let go, a part gives way to its item. */
  function placeDone() {
    if (state.hand === "checked") {
      state.checked.clear();
      inHand(null);
    } else if (state.hand === "group") inHand(null);
    else if (state.hand === "part") inHand("item");
    renderMain();
  }
  /** Send all, as the shell counts it: the comments. The person's marks go to GitHub, so they have their own button, in the shell's changes. */
  async function sendKept() {
    if (inState("pending").length) tellSent((await act({ op: "send-all" }))?.threads ?? []);
  }
  /** C, a part clicked, an item's Comment. */
  function writeHere(only) {
    if (only && items.has(only)) {
      state.sel = only;
      inHand("item");
    } else if (state.part && items.has(state.part.key)) {
      const held = state.part;
      state.sel = held.key;
      inHand("part");
      state.held = held;
    } else if (!handPlace() && items.has(state.open ?? state.sel)) inHand("item");
    state.part = null;
    renderMain();
    openBox();
  }

  // -- going to a place, and stepping back --

  function goItem(key) {
    if (!items.has(key)) return;
    state.sel = key;
    inHand("item");
    // In the view when it has a row there, else whole.
    if (state.open || !state.order.includes(key)) state.open = key;
    renderMain();
    loadDetail(key);
    placeEl({ items: [key] })?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function goFinding(name) {
    const f = (p.review ?? []).find((x) => findKey(x) === name);
    if (!f) return;
    inHand("finding");
    state.finding = name;
    state.lit = new Set(f.items);
    state.open = null;
    renderMain();
    placeEl(state.pointer)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  /** Opens a comment: its place in sight, its thread the active one. Opened again: told again, the shell may show something else by now. */
  function showThread(tid) {
    const x = openThreads().find((y) => y.id === tid);
    if (!x) return;
    if (state.active === tid) {
      state.active = null;
      shell.tell("threads", shellThreads());
    }
    state.active = tid;
    const a = x.anchor;
    const keys = (a?.items ?? []).map((y) => y.key).filter((k) => items.has(k));
    if (a?.proposal && waitingProps().some((y) => y.id === a.proposal.id)) focusProposal(a.proposal.id);
    else if (a?.part && keys.length) {
      state.sel = state.open = keys[0];
      inHand("part");
      state.held = { key: keys[0], kind: a.part.kind, name: a.part.name };
      const seen = () => placeEl(state.pointer)?.scrollIntoView({ block: "nearest" });
      loadDetail(keys[0]).then(seen);
      renderMain();
      seen();
    } else if (a?.group?.view === "review") {
      const f = (p.review ?? []).find((y) => y.rule === a.group.rule && (y.repo ?? null) === (a.group.repo ?? null) && (y.milestone ?? null) === (a.group.milestone ?? null) && (!a.group.items || JSON.stringify(a.group.items) === JSON.stringify(y.items)));
      if (f) goFinding(findKey(f));
      else lightUp(keys);
    } else if (a?.group) {
      const g = a.group;
      Object.assign(state, { view: g.view, open: null });
      if (g.view === "now") state.who = g.who ?? state.who;
      if (g.view === "list") Object.assign(state, { groupBy: g.by ?? "none", show: g.show ?? "all" });
      if (g.view === "board") state.columns = g.by;
      if (g.view === "people") state.by = g.by ?? null;
      inHand("group");
      state.group = { group: { ...g, ...(g.filter ? { filter: serverFilter() } : {}) }, label: a.label ?? t("A group"), items: keys };
      renderMain();
      placeEl(state.pointer)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    } else if (keys.length === 1) goItem(keys[0]);
    else lightUp(keys);
  }
  function lightUp(keys) {
    inHand(null);
    state.lit = new Set(keys);
    if (keys.length) state.open = null;
    renderMain();
    main.querySelector(".lit")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function letGo() {
    if (state.hand === "checked") state.checked.clear();
    Object.assign(state, { sel: null, active: null, propFocus: false, part: null });
    inHand(null);
    renderMain();
  }
  function closeChanges() {
    hidePanel();
    Object.assign(state, { side: "comments", propFocus: false, ownOpen: null });
    if (state.hand === "proposal") inHand(items.has(state.open ?? state.sel) ? "item" : null);
    layout();
    renderMain();
  }
  /** Changes beside the project: every proposal whole, Apply, what has its own button, and what was sent. */
  function showChanges() {
    if (!changesShown()) openChanges();
    Object.assign(state, { side: "changes", sideOpen: true });
    layout();
    renderChanges();
  }
  /** Esc, one step at a time; false: nothing of the page's to close. */
  function stepBack() {
    if (state.picker) closePicker();
    else if (state.writing) closeBox();
    else if (changesShown()) closeChanges();
    else if (state.open) {
      state.open = null;
      renderMain();
    } else if (state.hand || state.sel || state.lit.size) letGo();
    else if (state.checked.size) {
      state.checked.clear();
      renderMain();
    } else return false;
    return true;
  }

  // -- what the shell is told --

  const plain = (html) => new DOMParser().parseFromString(html, "text/html").body.textContent;
  const press = (name, label, more = {}) => ({ type: "button", id: name, label, ...more });
  const words = (text, tone) => ({ type: "text", text, ...(tone ? { tone } : {}) });
  const fact = (label, value) => ({ type: "field", label, value: String(value) });
  const factOr = (label, list) => fact(label, list?.length ? list.join(", ") : t("none"));
  const part = (title, list, note) => (list.length ? [{ title, ...(note ? { note } : {}), items: list }] : []);
  /** A comment's place in words; a proposal's in the page's, while it is known here. */
  const placeWords = (a) => {
    const x = a?.proposal && proposals().find((y) => y.id === a.proposal.id);
    return x ? `${t("Proposal {id}", { id: x.id })} · ${headOf(x)}` : whereOf(a);
  };
  const nameOfPlace = (a) => (a.proposal || a.group || a.part ? placeWords({ ...a, items: a.items.map((key) => ({ key })) }) : a.items.length === 1 ? `${refOfKey(a.items[0])} ${items.get(a.items[0])?.title ?? ""}` : t("{n} items", { n: a.items.length }));
  const shortName = (a) => (a.proposal ? t("Proposal {id}", { id: a.proposal.id }) : a.part ? a.part.name : a.group ? a.label : a.items.length === 1 ? refOfKey(a.items[0]) : t("{n} items", { n: a.items.length }));
  const stateWord = (i) => (STATE_WORD[i.kind === "pr" && i.state === "open" && i.draft ? "draft" : i.state] ?? (() => i.state))();
  const goList = (keys) => [{ type: "list", id: "go", items: keys.filter((k) => items.has(k)).slice(0, 200).map((k) => ({ id: k, label: `${refOfKey(k)} ${items.get(k).title}`, note: items.get(k).state === "open" ? ago(items.get(k).updatedAt) : stateWord(items.get(k)) })) }].filter((c) => c.items.length);

  /** The keys' picker, as buttons: what is chosen there is a mark, not sent. */
  const markButtons = () => [
    ...[["label", t("Label")], ["milestone", t("Milestone")], ["assignee", t("Assignee")], ["close", t("Close or reopen")]].map(([kind, label]) => press(`mark:${kind}`, `${label}…`)),
    ...(statusField() ? [press("mark:status", `${statusField()}…`)] : []),
    ...(fieldDefs().length > 1 ? [press("mark:field", `${t("Which field")}…`)] : []),
  ];
  const openMarks = () => pendingEntries([], p.marks);
  const markLines = (en) => en.marks.map((m) => ({ m, text: markWords(m, { t, refOf: refOfKey }).join(", "), going: ["queued", "sending"].includes(m.state), problem: markProblem(m, t) }));
  const markDeeds = (en) => [press(`marks-send:${en.key}`, t("Send to GitHub"), { main: true, disabled: !sendableMarks(en.marks).length }), press(`marks-drop:${en.key}`, t("Take back"))];
  const markTold = (en) => [
    ...markLines(en).flatMap((x) => [words(x.going ? `${x.text} · ${t("Sending…")}` : x.text), ...(x.problem ? [words(x.problem, "bad")] : [])]),
    ...(state.markSaid[en.key] ? [words(state.markSaid[en.key], "bad")] : []),
    ...markDeeds(en),
  ];

  function itemTold(key) {
    const i = items.get(key);
    const det = state.detail?.key === key ? state.detail.data?.detail : null;
    const pr = i.kind === "pr";
    const facts = [
      fact(t("State"), stateWord(i)),
      ...(many() && i.repo ? [fact(t("Repo"), i.repo)] : []),
      ...(pr
        ? [
            ...(i.checks ? [fact(t("Checks"), plain(checksText(i)))] : []),
            ...(i.review && REVIEW_WORD[i.review] ? [fact(t("Reviews"), REVIEW_WORD[i.review]())] : []),
            ...(i.mergeable === "CONFLICTING" ? [fact(t("Merge"), t("conflicts"))] : []),
            fact(t("Branch"), `${i.head ?? ""} → ${i.base ?? ""}`),
            fact(t("Files"), `${i.files ?? 0} · +${i.additions ?? 0} −${i.deletions ?? 0}`),
          ]
        : []),
      ...(i.kind === "draft" ? [] : [factOr(t("Labels"), i.labels), fact(t("Milestone"), i.milestone ?? t("none"))]),
      factOr(t("Assignee"), i.assignees),
      ...(p.kind === "project" ? fieldDefs().map((f) => fact(f.name, i.fields?.[f.name] ?? t("none"))) : []),
      ...(i.type ? [fact(t("Type"), i.type)] : []),
      fact(t("Opened"), `${i.author} · ${ago(i.createdAt)}`),
      fact(t("Updated"), ago(i.updatedAt)),
      ...(readOnly(i) ? [words(t("read-only: the repo is archived"), "wait")] : []),
      press(state.open === key ? "back" : "open", state.open === key ? t("Back to the view") : t("Open it here")),
      ...(i.url ? [press("github", t("Open on GitHub"))] : []),
    ];
    const mine = openMarks().find((en) => en.key === key);
    const waits = [...waitingProps(), ...ownProps()].filter((x) => x.target?.key === key);
    const near = [...new Set([...(i.closes ?? []), ...(i.linkedPrs ?? []).map((x) => x.key), ...[det?.parent, ...(det?.subIssues ?? []), ...(det?.blockedBy ?? []), ...(det?.blocking ?? [])].map((x) => x?.key)])].filter((k) => k && k !== key);
    return [
      { title: "", items: facts },
      ...part(t("Proposed, not on GitHub yet"), waits.length ? [{ type: "list", id: "decide", items: waits.map((x) => ({ id: x.id, label: headOf(x), note: x.id, mark: "wait" })) }] : []),
      ...part(t("Your marks, not sent yet"), mine ? markTold(mine) : []),
      ...(readOnly(i) && p.kind !== "project" ? [] : part(t("Mark"), markButtons(), t("Not sent until you send it"))),
      ...part(t("Linked"), goList(near)),
    ];
  }
  function partTold(a) {
    const det = state.detail?.key === a.items[0] ? state.detail.data?.detail : null;
    const { kind, name } = a.part;
    if (kind === "check") {
      const c = det?.checks?.find((x) => x.name === name);
      if (!c) return [];
      return [fact(t("State"), CHECK_WORD[c.state]?.() ?? c.state ?? ""), ...(c.seconds !== null && c.seconds !== undefined ? [fact(t("Took"), `${Math.floor(c.seconds / 60)}m ${pad(c.seconds % 60)}s`)] : []), ...(c.summary ? [words(c.summary, c.state === "failure" ? "bad" : "dim")] : []), ...(c.log?.length ? [{ type: "code", text: c.log.join("\n").slice(-3900) }] : [])];
    }
    if (kind === "file") {
      const f = det?.files?.find((x) => x.path === name);
      return f ? [fact(t("Lines"), `+${f.additions} −${f.deletions}`)] : [];
    }
    const th = det?.threads?.find((x) => (x.line ? `${x.path}:${x.line}` : x.path) === name);
    return (th?.comments ?? []).flatMap((c) => [words(`${c.by}: ${c.text}`)]);
  }
  /** The filters: the same lists the rail has. */
  function filtersTold() {
    const all = openItems();
    const f = state.filter;
    const list = (name, title, rows) => part(title, rows.length ? [{ type: "list", id: name, items: rows }] : []);
    const row = (value, label, note, now, mark) => ({ id: String(value ?? ""), label, note: String(note ?? ""), ...(now ? { now: true } : {}), ...(mark ? { mark } : {}) });
    const out = [];
    if (p.kind === "project") {
      out.push(...list("saved", t("Saved on GitHub"), (p.project?.views ?? []).map((v) => row(v.number, v.name, state.savedBusy === v.number ? "…" : railCount(state.savedKept, v, p.syncedAt) ?? "", state.saved?.number === v.number))));
      for (const fd of fieldDefs().slice(0, 4)) {
        const n = counts(all, (i) => [i.fields?.[fd.name] ?? null]);
        const values = fd.type === "iteration" ? (fd.iterations ?? []).filter((x) => !x.done || n.has(x.title)).map((x) => x.title) : (fd.options ?? []).map((o) => o.name);
        out.push(...list(`field:${fd.name}`, fd.name, values.map((v) => row(v, v, n.get(v) ?? 0, f.field?.name === fd.name && f.field.value === v))));
      }
    } else {
      const ms = new Map();
      for (const r of Object.values(p.repoFacts ?? {})) for (const m of r.milestones ?? []) {
        const o = ms.get(m.title) ?? ms.set(m.title, { title: m.title, open: 0, closed: 0, dueOn: m.dueOn }).get(m.title);
        o.open += m.open;
        o.closed += m.closed;
      }
      out.push(...list("milestone", t("Milestones"), [...ms.values()].sort((a, b) => cmp(a.dueOn ?? "9", b.dueOn ?? "9")).map((m) => row(m.title, m.title, `${m.closed} / ${m.open + m.closed} · ${m.dueOn ? t("due {date}", { date: day(m.dueOn) }) : t("no date")}`, f.milestone === m.title, m.dueOn && Date.parse(m.dueOn) - Date.now() < 7 * 864e5 && m.open ? "wait" : null))));
      out.push(...list("label", t("Labels"), [...counts(all, (i) => i.labels ?? []).entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([l, n]) => row(l, l, n, f.label === l))));
    }
    const repos = counts(all, (i) => [i.repo ?? null]);
    if (repos.size > 1 || p.kind === "project") out.push(...list("repo", t("Repos"), [...repos.entries()].sort((a, b) => b[1] - a[1]).map(([r, n]) => row(r, r ? r.split("/")[1] : t("Draft, no repo yet"), n, f.repo === r))));
    return out;
  }
  function shellSelected() {
    const a = state.pointer;
    // The checked ones, when something else is in hand.
    const checks = state.checked.size && state.hand !== "checked" ? [{ title: "", items: [press("checked", t("{n} selected", { n: state.checked.size })), press("uncheck", t("Clear"))] }] : [];
    if (a?.proposal) {
      const x = waitingProps().find((y) => y.id === a.proposal.id);
      return { name: nameOfPlace(a), sections: [...checks, { title: "", items: [words(t("Nothing goes to GitHub until you apply it in the list beside the project."), "wait"), ...(x && !changesShown() ? [press(`decide:${x.id}`, t("Look at it"), { main: true, look: true })] : [])] }, ...(a.items.length ? itemTold(a.items[0]).slice(0, 1).map((s) => ({ ...s, title: refOfKey(a.items[0]) })) : [])] };
    }
    if (a?.part) return { name: nameOfPlace(a), board: items.get(a.items[0])?.title ?? "", sections: [...checks, ...part("", partTold(a)), ...part(t("Item"), goList(a.items))] };
    const f = findingNow();
    if (f) {
      const old = f.rule === "status-update-old";
      return {
        name: RULE_LABEL[f.rule]?.(f) ?? f.rule,
        board: t("Review"),
        sections: [
          ...checks,
          ...part("", [
            ...(f.repo ? [fact(t("Repo"), f.repo)] : []),
            ...(f.milestone ? [fact(t("Milestone"), f.milestone)] : []),
            ...(f.detail ? [words(f.detail)] : []),
            ...(old ? [words(oldUpdateText(f, { t, day })), words(t("A status update is said in your name: the agent can draft one from these facts, and it goes to GitHub only when you apply it. It can be deleted afterwards."), "dim"), press("draft", t("Ask for a draft"), { main: true }), press("updates", t("Open the updates on GitHub ↗"))] : []),
            ...(f.rule === "column-behind" && f.moves?.length ? [press("move", t("Move these {n}", { n: f.moves.length }), { main: true, title: t("Sent to GitHub now, each with Undo") })] : []),
          ]),
          ...part(t("{n} items", { n: f.items.length }), goList(f.items)),
        ],
      };
    }
    if (a?.group) return { name: a.label, sections: [...checks, ...part("", goList(a.items))] };
    if (a && state.hand === "checked") return { name: nameOfPlace(a), sections: [...part("", [...goList(a.items), press("uncheck", t("Clear"))]), ...part(t("Mark"), markButtons(), t("Not sent until you send it"))] };
    if (a) return { name: nameOfPlace(a), board: items.get(a.items[0])?.repo ?? "", sections: [...checks, ...itemTold(a.items[0])] };
    const review = p.review ?? [];
    const fl = state.filter;
    const filtered = fl.text || fl.milestone !== undefined || fl.label !== undefined || fl.repo !== undefined || fl.field || state.saved;
    const w = whoOf(p.host, p.viewer);
    const lacks = lacksNote(p.host, t);
    return {
      name: "",
      sections: [
        ...checks,
        ...(filtered ? [{ title: "", items: [press("unfilter", t("Clear the filters"))] }] : []),
        ...part(t("Review"), review.length ? [{ type: "list", id: "finding", items: review.slice(0, 200).map((x) => ({ id: findKey(x), label: [RULE_LABEL[x.rule]?.(x) ?? x.rule, x.milestone ?? (x.repo && !x.items.length ? x.repo.split("/")[1] : "")].filter(Boolean).join(" · "), note: x.items.length === 1 ? refOfKey(x.items[0]) : String(x.items.length || "") })) }] : [words(p.syncedAt ? t("Nothing to review.") : t("Reading GitHub…"), "dim")]),
        ...filtersTold(),
        { title: "GitHub", items: [fact("gh", whoText(w, t)), ...(w.host ? [fact(t("Host"), w.host)] : []), ...(lacks ? [words(lacks, "wait")] : []), ...(p.changes?.length ? [press("log", t("What was sent, with Undo"))] : [])] },
      ],
    };
  }

  function shellThreads() {
    return shell.threads(
      state.threads.map((x) => ({ ...x, anchor: { x } })),
      {
        active: state.active,
        listening: state.listening,
        nameOf: ({ x }) => {
          const a = x.anchor;
          const repo = a?.items?.length === 1 && many() && !a.group && !a.proposal ? "" : null;
          const waits = [...waitingProps(), ...ownProps()].filter((y) => y.for?.thread === x.id);
          return {
            board: a?.group ? VIEW_NAME[a.group.view]?.() ?? "" : repo ?? "",
            where: [cut(placeWords(a), 160), plain(changedLine(a))].filter(Boolean).join(" · "),
            ...(waits.length ? { actions: [press(`decide:${waits[0].id}`, t("{n} proposed: look and decide", { n: waits.length }), { main: true })] } : {}),
          };
        },
      },
    );
  }

  const undoing = new Set();
  /** What was sent since the person said they saw it (first opened: from then on). */
  const newChanges = () => {
    const list = p.changes ?? [];
    const at = list.findIndex((c) => c.id === state.seenChange);
    return at < 0 ? list : list.slice(0, at);
  };
  const whyOf = (c) => (c.for === "chat" ? t("said in the chat") : c.for === "review" ? t("Move these, from Review") : c.for?.undo ? t("undo of {id}", { id: c.for.undo }) : c.for?.n ? t("from comment {n}", { n: c.for.n }) : "");
  /** What a proposal does and on what, in the page's words. */
  const headOf = (x) => (x.own ? `${OWN_HEAD[x.do]?.() ?? x.do} ${refOfKey(x.content?.item ?? x.target?.key ?? "")}` : [plain(proposalHead(x, { esc: (s) => esc(` ${s}`), t, refOf: refOfKey })).trim().replace(/\s+/g, " "), x.do === "new-issue" || x.do === "draft" ? x.content?.title : ""].filter(Boolean).join(" · "));
  /** A proposal in short: its words, or the title it changes. The whole of it, and its Apply, are in Changes beside the project. */
  const inShort = (x) => {
    const c = x.content ?? {};
    if (x.do === "edit" || x.do === "draft-edit") return "title" in c ? { before: c.before?.title ?? "", after: c.title } : {};
    const text = [c.title, c.body].filter(Boolean).join("\n");
    return text ? { after: cut(text, 300) } : {};
  };
  function shellChanges() {
    const marks = openMarks();
    const all = sendableMarks(p.marks).length;
    const mine = [
      ...(marks.length > 1 && all > 1 ? [{ id: "marks", title: t("Your marks, not sent yet"), actions: [press("marks-send", t("Send all {n} to GitHub", { n: all }), { main: true })] }] : []),
      ...marks.map((en) => ({ id: `m:${en.key}`, title: `${refOfKey(en.key)} ${items.get(en.key)?.title ?? ""}`, where: t("Your marks, not sent yet"), at: en.at, actions: markTold(en) })),
    ];
    const waits = [...waitingProps(), ...ownProps()].map((x) => {
      const problem = x.own ? ownProblem(x) : problemText(x, t)?.text;
      return {
        id: `p:${x.id}`,
        title: headOf(x),
        where: [x.own ? t("Cannot be undone") : t("Proposed, not on GitHub yet"), x.id, x.state !== "waiting" ? PROP_STATE[x.state]?.() ?? "" : ""].filter(Boolean).join(" · "),
        at: x.at ?? null,
        ...inShort(x),
        actions: [...(problem ? [words(problem, "bad")] : []), press(`decide:${x.id}`, t("Look at it"), { main: true, look: true }), ...(SENDABLE.includes(x.state) ? [press(`leave:${x.id}`, t("Leave it out"), { title: t("Leave it out: it is not sent") })] : [])],
      };
    });
    const unseen = newChanges();
    const sent = unseen.map((c) => {
      const notes = (c.notes ?? []).map((x) => noteText(x, t)).filter(Boolean);
      const said = state.undoSaid[c.id] || notes.join(" ") || (c.also ?? []).join(" ");
      return {
        id: `c:${c.id}`,
        title: c.what.includes(refOfKey(c.item)) ? c.what : `${refOfKey(c.item)} ${c.what}`,
        where: [t("Sent · on GitHub"), c.id, whyOf(c), c.undone ? t("undone") : ""].filter(Boolean).join(" · "),
        at: c.at,
        actions: [...(said ? [words(said, state.undoSaid[c.id] ? "bad" : "dim")] : []), ...(c.undone || c.undoOf ? [] : c.noUndo ? [words(noUndoWord(c, t), "dim")] : [press(`undo:${c.id}`, t("Undo"), { disabled: undoing.has(c.id) })])],
      };
    });
    return { items: [...mine, ...waits, ...sent], ...(unseen.length ? { clear: press("seen", t("Mark what was sent as seen")) } : {}) };
  }

  let shellDue = 0;
  let pinsDrawn = "";
  function tellShell() {
    if (!shell.on || shellDue) return;
    shellDue = setTimeout(() => {
      shellDue = 0;
      const syncing = Boolean(p.syncing);
      shell.tell("work", { kind: "project", title: p.title, path: p.kind === "project" ? p.project?.url ?? "" : (p.repos ?? []).join(" · ") });
      shell.tell("views", { items: ["now", "board", "list", "tree", "people"].map((v) => ({ id: v, label: VIEW_NAME[v]() })), now: state.view });
      shell.tell("tools", { items: [words(syncing ? t("Syncing…") : p.syncedAt ? t("Synced {time}", { time: clock(p.syncedAt) }) : t("Not read yet"), p.rateLow || p.error ? "wait" : "dim"), press("sync", t("Read again"), { disabled: syncing, title: p.rate ? t("GitHub's rate: {n} of {m} left this hour", { n: p.rate.remaining, m: p.rate.limit }) : "" })] });
      shell.tell("selected", shellSelected());
      const threads = shellThreads();
      shell.tell("threads", threads);
      shell.tell("changes", shellChanges());
      // An agent quiet for a while: its pins look so too.
      const now = JSON.stringify(threads.items.map((x) => [x.id, x.state, x.id === threads.active]));
      if (now !== pinsDrawn) {
        pinsDrawn = now;
        renderMain();
      }
    }, 30);
  }

  // -- what the shell asks for --

  function filterBy(kind, value, name = null) {
    const f = state.filter;
    if (kind === "field") f.field = f.field?.name === name && f.field.value === value ? null : { name, value };
    else {
      const v = kind === "repo" ? value || null : value;
      f[kind] = f[kind] === v ? undefined : v;
    }
    state.open = null;
    renderRail();
    renderMain();
  }
  const doing = {
    go: (key) => goItem(key),
    finding: (name) => goFinding(name),
    saved: (n) => pickSaved(Number(n)),
    milestone: (v) => filterBy("milestone", v),
    label: (v) => filterBy("label", v),
    repo: (v) => filterBy("repo", v),
    unfilter: () => {
      state.filter = { text: "", milestone: undefined, label: undefined, repo: undefined, field: null };
      finder.querySelector("input").value = "";
      if (state.saved) leaveSaved();
      renderRail();
      renderMain();
    },
    sync: () => syncNow(),
    open: () => {
      state.open = state.sel;
      renderMain();
    },
    back: () => {
      state.open = null;
      renderMain();
    },
    github: () => {
      const i = items.get(state.open ?? state.sel);
      if (i?.url) window.open(i.url, "_blank", "noopener,noreferrer");
    },
    updates: () => void (p.project?.url && window.open(p.project.url, "_blank", "noopener,noreferrer")),
    mark: (kind) => {
      // The box with nothing written in it gives way to the picker.
      if (state.writing && !(state.texts.new ?? "").trim()) closeBox();
      openPicker(kind === "status" ? "field" : kind, kind === "status" ? statusField() : null);
    },
    checked: () => {
      inHand("checked");
      state.open = null;
      renderMain();
    },
    uncheck: () => {
      state.checked.clear();
      renderMain();
    },
    "marks-send": async (key) => {
      const picks = sendableMarks(key ? openMarks().find((en) => en.key === key)?.marks : p.marks);
      if (picks.length) await sendMarks(picks);
      tellShell();
    },
    "marks-drop": async (key) => {
      for (const m of openMarks().find((en) => en.key === key)?.marks ?? []) if (!["queued", "sending"].includes(m.state)) await api.markDrop(id, m.id).catch((err) => say(err.message));
      await refresh();
    },
    decide: (pid) => focusProposal(pid),
    leave: async (pid) => {
      await api.leave(id, pid).then(() => state.propCheck.delete(pid)).catch((err) => say(err.message));
      await refresh();
    },
    undo: async (cid) => {
      if (undoing.has(cid)) return;
      undoing.add(cid);
      tellShell();
      try {
        const r = await api.undo(id, cid);
        state.undoSaid[cid] = r.refused ? undoText(r, t) : "";
      } catch (err) {
        state.undoSaid[cid] = err.message;
      }
      await refresh();
      undoing.delete(cid);
      if (changesShown()) renderChanges();
      tellShell();
    },
    log: () => showChanges(),
    seen: () => {
      state.seenChange = p.changes?.[0]?.id ?? null;
      try {
        localStorage.setItem(SEEN_CHANGE, state.seenChange ?? "");
      } catch {
        // A browser that keeps nothing: seen for this visit only.
      }
      tellShell();
    },
    move: async () => {
      const f = findingNow();
      if (f?.moves?.length) await moveThem(f);
    },
    // The words to the agent are there to send or change; on a phone, where there is no box, they are sent.
    draft: async () => {
      const a = state.pointer;
      const text = t("Draft a status update from these facts: what was closed since the last one, what lags behind, how the milestones and iterations stand.");
      if (SLIM.matches) return void ((await commentOn(a, text, true)) || say(t("It was not saved. Try again.")));
      if (!(state.texts.new ?? "").trim()) state.texts.new = text;
      bubble.dataset.at = "";
      openBox();
    },
  };
  const shellAsks = {
    setView: (v) => {
      if (!VIEW_NAME[v] || v === "review") return;
      Object.assign(state, { view: v, open: null });
      if (state.hand === "group") inHand(null);
      renderRail();
      renderMain();
    },
    act: (name, value) => {
      if (state.picker) closePicker();
      const at = String(name).indexOf(":");
      const [what, arg] = at < 0 ? [String(name), value] : [String(name).slice(0, at), String(name).slice(at + 1)];
      if (what === "field") return void filterBy("field", value, arg);
      if (Object.hasOwn(doing, what)) void doing[what](arg);
    },
    say: async (text, { send = true } = {}) => {
      const a = state.pointer;
      const done = await commentOn(a, text, send);
      if (done && placeOf(a) === placeOf(state.pointer) && !(state.texts.new ?? "").trim()) {
        state.writing = false;
        placeDone();
      }
      return done;
    },
    thread: async (tid, op, text) => {
      if (op === "show") return void showThread(tid);
      if (!state.threads.some((x) => x.id === tid)) return false;
      const body = { reply: { op: "say", id: tid, text, send: true }, edit: { op, id: tid, text }, resolve: { op, id: tid }, send: { op, id: tid }, unsend: { op, id: tid }, drop: { op, id: tid } }[op];
      if (!body) return false;
      try {
        const r = await act(body);
        if (op === "send" || op === "reply") tellSent([r?.thread]);
        return true;
      } catch {
        return false;
      }
    },
    unpoint: () => letGo(),
    closeBubble: () => closeBox(),
    closeFocus: () => void stepBack(),
  };

  const SEEN_CHANGE = `tome-project:seen-change:${id}`;
  function startShell() {
    state.side = "comments";
    try {
      state.seenChange = localStorage.getItem(SEEN_CHANGE) || null;
      if (!state.seenChange && p.changes?.length) localStorage.setItem(SEEN_CHANGE, (state.seenChange = p.changes[0].id));
    } catch {
      state.seenChange = p.changes?.[0]?.id ?? null;
    }
    if (state.sel) {
      inHand("item");
      repoint();
    }
    finder.addEventListener("input", (e) => {
      state.filter.text = e.target.value;
      renderMain();
    });
    bubble.addEventListener("input", (e) => {
      state.texts.new = e.target.value;
      growBox();
    });
    bubble.addEventListener("submit", (e) => e.preventDefault());
    bubble.addEventListener("click", (e) => {
      if (e.target.closest(".x")) closeBox();
      else if (e.target.closest(".keep")) void fromBox("pend");
      else if (e.target.closest(".up")) void fromBox("send");
    });
    bubble.addEventListener("keydown", (e) => {
      e.stopPropagation();
      // Nothing while a word is being composed (an input method).
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape") {
        e.preventDefault();
        return closeBox();
      }
      if (e.key !== "Enter" || (e.shiftKey && !e.metaKey && !e.ctrlKey)) return;
      e.preventDefault();
      void fromBox(keyAction(e) ?? "send");
    });
    // What a click in the project took in hand: the box opens beside it.
    let was = null;
    main.addEventListener("click", () => (was = { group: state.group, sel: state.sel, open: state.open, view: main.firstChild }), true);
    main.addEventListener("click", (e) => {
      if (e.target.closest("a, input, select, label, [data-pin], [data-prop], [data-mark-item], [data-part], [data-comment]")) return;
      if (state.group !== was.group) {
        const group = state.group;
        inHand(group ? "group" : null);
        state.group = group;
        renderMain();
        return void (group && openBox());
      }
      const row = e.target.closest(".tr[data-key], .row[data-key], .card[data-key]");
      if (e.target.closest("button")) return;
      // Its name (or a second click) opened it whole: to read, no box.
      if (row) return void (state.sel === row.dataset.key && !state.open && openBox());
      if (e.target.closest(".read .kind, .read h1, .read .by, .read .facts")) return void writeHere(state.open);
      if (e.target.matches(".rows, .tbl, .cols, .col, .cards, .ppl, .pp, .empty")) return void (state.writing ? closeBox() : letGo());
    });
    SLIM.addEventListener("change", () => renderBox());
    (function follow() {
      if (bubble.firstChild) placeBox();
      requestAnimationFrame(follow);
    })();
  }

  // -- keys --

  document.addEventListener("keydown", (e) => {
    if (keyAction(e) === "all" && !e.target.closest?.(".composer")) {
      e.preventDefault();
      // With Changes open and no text box taking the keys, the same keys apply the checked proposals; else they send the pending comments.
      // In a shell these keys send the comments, as its own button says; the proposals go by Apply alone.
      if (!shell.on && appliesOnKeys({ inField: Boolean(e.target.closest?.("input, textarea, select, [contenteditable]")), changesOpen: changesShown(), waiting: waitingProps().length })) return void applyChecked();
      return void sendAll();
    }
    if (state.picker) {
      // The picker takes the keys; a key outside it goes back to its filter.
      if (!pickerEl.contains(e.target)) {
        if (e.key === "Escape") closePicker();
        else pickerEl.querySelector(".pf")?.focus();
      }
      return;
    }
    if (e.target.closest?.("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) {
      if (e.key === "Escape" && e.target.matches?.("input")) e.target.blur();
      return;
    }
    const k = e.key.toLowerCase();
    const go = (next) => {
      if (!next) return;
      if (state.open) state.open = next;
      state.part = null;
      choose(next);
      main.querySelector(`[data-key="${CSS.escape(next)}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    const move = (d) => {
      if (!state.order.length) return;
      // On the Board, down and up a column.
      if (state.view === "board") return go(boardStep(0, d));
      const at = state.order.indexOf(state.sel);
      go(state.order[Math.max(0, Math.min(state.order.length - 1, at < 0 ? 0 : at + d))]);
    };
    // In Changes, the keys are on the proposals: J / K, Space checks or leaves one out, Esc lets go.
    const space = e.key === " " || e.code === "Space";
    if (changesShown() && state.propFocus && waitingProps().length && (space || ["j", "k", "escape"].includes(k))) {
      e.preventDefault();
      if (k === "j" || k === "k") return void stepProposal(k === "j" ? 1 : -1);
      if (space) return void toggleProposal(state.propCur);
      if (shell.on) return void stepBack();
      state.propFocus = false;
      state.lit = new Set();
      renderMain();
      return void renderChanges();
    }
    // The person's marks: L labels, M a milestone, A assignees, E close or reopen; S a Project's Status, ⇧S another field.
    if (MARK_KEY[k] && (!e.shiftKey || k === "s")) {
      if (openPicker(MARK_KEY[k], k === "s" && !e.shiftKey ? statusField() : null)) e.preventDefault();
      return;
    }
    if (k === "j") move(1);
    else if (k === "k") move(-1);
    else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && state.view === "board") go(boardStep(e.key === "ArrowRight" ? 1 : -1, 0));
    else if (k === "x" && state.sel) {
      toggle(state.sel);
      renderMain();
    } else if (k === "c") startComment();
    else if (k === "o") {
      const i = items.get(state.open ?? state.sel);
      if (i?.url) window.open(i.url, "_blank", "noopener,noreferrer");
    } else if (k === "r") syncNow();
    else if (k === "/") (shell.on ? finder : rail).querySelector("input")?.focus();
    else if (k === "enter" && opensWhole() && state.sel) {
      state.open = state.sel;
      renderMain();
    } else if (k === "escape") {
      if (shell.on) {
        e.preventDefault();
        if (!stepBack() && EMBED) tell("escapeUnhandled");
        return;
      }
      // Embedded: the comment being written first, then the item shown alone, else the host's (escapeUnhandled).
      if (EMBED && bubbleOpen()) {
        e.preventDefault();
        return void closeBubble();
      }
      if (state.railOpen || (state.sideOpen && MID.matches)) {
        if (EMBED && state.sideOpen) hostPanel = false;
        state.railOpen = false;
        state.sideOpen = false;
        return void layout();
      }
      if (state.open) state.open = null;
      else if (state.checked.size || state.group || state.lit.size) {
        state.checked.clear();
        state.group = null;
        state.lit = new Set();
        state.finding = null;
        if (state.side === "review") renderReview();
      } else {
        if (EMBED) {
          e.preventDefault();
          tell("escapeUnhandled");
        }
        return;
      }
      renderMain();
    } else return;
    e.preventDefault();
  });

  // -- keeping up --

  async function loadComments(force = false, signal = undefined) {
    try {
      const r = await api.comments(id, signal);
      const sig = JSON.stringify(r);
      if (sig === state.seen && !force) return;
      state.seen = sig;
      state.threads = r.threads;
      state.listening = r.listening;
      if (state.active && !openThreads().some((x) => x.id === state.active)) state.active = null;
      if (state.editing && !inState("pending").some((x) => x.id === state.editing)) state.editing = null;
      renderTop();
      if (shell.on) renderMain();
      if (state.side === "comments") renderComments();
    } catch {
      // The server is away for a moment: what was last read stays.
    }
  }
  async function refresh(signal = undefined) {
    try {
      const next = await api.project(id, p.rev, signal);
      if (next.same) return;
      const before = items.get(state.detail?.key ?? "")?.updatedAt;
      const marksBefore = JSON.stringify(p.marks ?? []);
      p = next;
      items = byKey();
      // What comes while Changes is open is new: not checked until the person checks it, also after Changes is closed and opened again.
      if (changesShown()) {
        arrive(waitingProps(), state.propSeen);
        keepSeen();
      }
      renderTop();
      renderRail();
      renderMain();
      if (state.side !== "comments") renderSide();
      else if (JSON.stringify(p.marks ?? []) !== marksBefore) renderComments();
      if (state.picker) renderPicker();
      if (state.detail && items.get(state.detail.key)?.updatedAt !== before) loadDetail(state.detail.key, true);
      if (state.saved && state.saved.asked !== p.syncedAt) savedAgain();
    } catch (e) {
      if (e.code === "NotFound") gone(t("This project was closed."));
    }
  }

  renderTop();
  renderRail();
  renderMain();
  if (changesShown()) openChanges();
  renderSide();
  if (EMBED) {
    // The side panel closed until the host asks for it or a comment starts.
    if (shell.on) startShell();
    layout();
    window.tomeEmbed = {
      setTheme: (theme) => void applyTheme(theme),
      closeBubble: () => void closeBubble(),
      closeFocus: () => void closeFocus(),
      sendAll: () => void sendAll().catch((e) => console.error(e)),
      // Comments in the side panel; no argument: shown if it is not, else put away.
      showPanel: (on) => {
        const shownNow = state.side === "comments" && panelShown();
        hostPanel = on ?? !shownNow;
        if (hostPanel) {
          state.side = "comments";
          state.propFocus = false;
          state.sideOpen = true;
          state.railOpen = false;
        } else hidePanel();
        layout();
        renderTop();
        renderSide();
      },
      ...(shell.on ? shellAsks : {}),
    };
  }
  await loadComments(true);
  if (state.sel) loadDetail(state.sel);
  // Embedded and out of sight (the host shows something else): no request stays open and none starts; read again when shown.
  let reading = null;
  if (EMBED) {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) reading?.abort();
      else refresh().then(() => loadComments());
    });
  }
  const inSight = () =>
    new Promise((go) => {
      const on = () => {
        if (document.hidden) return;
        document.removeEventListener("visibilitychange", on);
        go();
      };
      document.addEventListener("visibilitychange", on);
    });
  for (;;) {
    await sleep(document.hidden ? 6000 : busy() ? 700 : 2000);
    if (EMBED && document.hidden) await inSight();
    // An aborted read is not an error: the loop goes on.
    reading = EMBED ? new AbortController() : null;
    await refresh(reading?.signal);
    await loadComments(false, reading?.signal);
    tickRetry();
  }
}

const m = location.pathname.match(/^\/p\/([0-9a-f]{16})\/?$/);
if (m) showProject(m[1]);
else showList();
