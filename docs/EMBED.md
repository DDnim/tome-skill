# Embedding a tome skill's page in an app

A tome skill's page can be shown inside an app (WTome Team) as a canvas: the
page alone, in the app's colours and language, telling the app what happens
on it and driven by it. This file is the contract. tome-design is the
reference (`skills/tome-design/scripts/page/page.js`, the section
"embedded in an app"); every other skill's page follows the same.

Embedding is on only when the page is opened with `?embed=team` or finds the
app's host object (`window.tomeHost`). Opened in a browser without either,
nothing of this changes the page.

## 1. The page server: `embed: true` and `works()`

Every skill serves its page with `shared/page-server.mjs` (copied into each
skill by `scripts/sync-shared.mjs`). Two options of `new PageServer({…})`
tell the app what it needs:

```js
const shell = new PageServer({
  name: "tome-design",
  kind: "design",
  script: path.join(here, "design.mjs"),
  home: homeDir,
  build: ownBuild,
  // The page takes the embed mode below.
  embed: true,
  // The works it has open: where each is on disk, and its address on the page.
  works: (ctx) => (ctx.designs ??= new Designs()).list().map((d) => ({ id: d.id, root: d.root, url: `/d/${d.id}`, title: d.title })),
});
```

| Request | Answer |
|---|---|
| `GET /__tome/use` | `{inUse, open, last, pid, build, current, stale, trial, embed}`. `embed` is `true` only when the skill passed `embed: true` (default `false`). |
| `GET /__tome/works` | With `works`: `{works: [{id, root, url, title?}]}`. `root` is the work's folder or file (an absolute path), `url` a path of the page (`/d/<id>`, never another origin or `//…`). Entries that are not so are left out. Without `works`: `404 {works: null}`. |

Both answer only this machine by name (or the Tailscale address while
shared), like the rest of `/__tome/`, and asking them does not count as the
page being in use. `works(ctx)` may be async; `ctx` is the same object the
skill's `handle` gets.

Set `embed: true` only once the page does what sections 3–7 say. A skill
without its own work list (one page for everything) may leave `works` out:
the app then shows the page's root address.

The bar that offers a newer version of the page (`/__tome/newer.js`) stays
out of an embedded page by itself: the app has its own.

## 2. How the app finds the page

The daemon (`tomed`) decides, for each deliverable of a card:

1. The page: the running skill page of the work's kind whose `/__tome/works`
   lists the work's folder or file (compared by real path), or whose root
   holds it. The kind comes from the file the work holds (`design.json`,
   `deck.json`, `game.json`, `pipeline.json`, `tome-etl.json`,
   `tome-video.json`, a `studio.json`'s studio, a `.excalidraw(.md)` drawing)
   or the card's `studio:`.
2. Its address: the page's address plus the work's `url`.
3. Whether to embed it: `/__tome/use`'s `embed`. A page server older than
   that field: whether the page's `/page.js` sets `window.tomeEmbed`. It is
   asked once per run of the page, and only kept once the page answered.
4. A work no running page shows is opened by the skill's own
   `<script> open <work>` (`scripts/<kind>.mjs`; tome-streamlit
   `scripts/app.mjs`; a studio `scripts/studio.mjs`).

The app then loads the address with `embed=team` added, in a web view that
stays on the page's origin: a link elsewhere opens in the browser, nothing
is downloaded, and only the page's main frame is heard.

## 3. Knowing it is embedded

```js
const host = window.tomeHost ?? null;
const EMBED = new URLSearchParams(location.search).get("embed") === "team" || Boolean(host?.embed);
if (EMBED) document.documentElement.classList.add("embed");
```

`window.tomeHost` is put in by the app before the page's own scripts run,
frozen:

| Field | What |
|---|---|
| `embed` | `"team"` |
| `lang` | The app's language: `"zh"`, `"ja"` or `"en"`. Use it over `navigator.language`. |
| `theme` | `{scheme: "dark" \| "light", vars: {"--bg": "#…", …}}` (section 6). |
| `post(message)` | Tells the app something (section 4). |

`?embed=team` without a host (a browser) is a valid state: the page looks
embedded and `post` is simply not there. Tell through one function that
checks it:

```js
function tell(type, more = {}) {
  if (!EMBED || typeof host?.post !== "function") return;
  try { host.post({ type, ...more }); } catch { /* the host is gone */ }
}
```

## 4. What the page tells the app (`tomeHost.post`)

Every message is `{type, …}`. The app ignores types it does not know.

| `type` | Fields | Required | When |
|---|---|---|---|
| `ready` | `boards?: number`, `hint?: string` | yes | Once, when the work is drawn (section 5). Until then the app shows its own waiting over the page. `hint`: what to do on this page, one line of plain words, at most 120 characters (the app cuts and flattens it); the app's footer shows it instead of its own words for the kind. |
| `commentsSent` | `items: [{board, where, text}]` | yes, for a page that takes comments | Comments the person sent to the agent's queue. `board`: which part of the work (a board, a slide, a chapter); `where`: the place on it in words; `text`: the comment. At most 20 items; `text` up to 2000 characters, `board` and `where` up to 120. The app goes back to the conversation and wakes the agent at once. |
| `escapeUnhandled` | — | yes | Esc that closed nothing on the page: the app closes its enlarged canvas. |
| `bubble` | `open: boolean` | no | The page's comment box (or a thread) opened or closed: Esc closes it first. |
| `board` | `open: boolean` | no | One part of the work is shown alone: Esc closes it before the app's own. |
| `counts` | `pending: number`, `open: number` | no | Comments kept unsent, and all open ones: the app's toolbar shows `Send all n` and `Comments n`. |
| `serverLost` | — | no | A request to the page's server failed (not an abort): told once, until one succeeds. The app says so over the page and offers to start it again. |
| `serverBack` | — | no | A request succeeded after `serverLost`. |

## 5. `ready`, also off screen

The app may load the page in a view that is not on screen yet; such a page
paints no frame, so `requestAnimationFrame` alone never fires. Say `ready`
after the next paint or a short timer, whichever comes first, and once
anyway after a few seconds:

```js
let toldReady = false;
function maybeReady(late = false) {
  if (!EMBED || toldReady) return;
  if (!late && !everythingDrawn()) return;
  toldReady = true;
  let said = false;
  const go = () => { if (!said) { said = true; tell("ready", { boards: count }); } };
  requestAnimationFrame(() => requestAnimationFrame(go));
  setTimeout(go, 120);
}
if (EMBED) setTimeout(() => maybeReady(true), 4000);
```

## 6. What the app does to the page (`window.tomeEmbed`)

The page sets `window.tomeEmbed` once it can be driven. The app calls a
method only when it is a function, so a page leaves out what it has no use
for.

| Method | Required | What |
|---|---|---|
| `setTheme(theme)` | yes | The app's colours changed (dark, light), and once after `ready`: apply `theme` as below. |
| `closeBubble()` | yes, with `bubble` | Close the comment box (keep what was typed with its place). |
| `sendAll()` | no | Send every kept comment (the toolbar's `Send all n`; then `commentsSent`). |
| `showPanel(on?)` | no | Show or hide the page's list of comments (`Comments n`); no argument: toggle. |
| `fit()` | no | The view changed size: fit the work again, unless the person moved or zoomed it. |
| `closeFocus()` | no | Close the part shown alone. |
| `focusBoard(id)` | no | Show one part of the work. |

The theme, applied only to custom properties and the scheme:

```js
function applyTheme(theme) {
  if (!EMBED || !theme) return;
  const style = document.documentElement.style;
  for (const [k, v] of Object.entries(theme.vars ?? {})) if (k.startsWith("--")) style.setProperty(k, String(v));
  if (theme.scheme === "dark" || theme.scheme === "light") style.setProperty("color-scheme", theme.scheme);
}
if (EMBED) applyTheme(host?.theme);
```

The variables the app sends (use the ones the page needs; give each a
default under `html.embed` so the page also looks right with `?embed=team`
in a browser):

| Variable | What |
|---|---|
| `--bg`, `--canvas` | The page's ground and the canvas behind the work. |
| `--dot` | The canvas's dots. |
| `--panel` | Boxes over the work (the comment box, a panel). |
| `--line`, `--inner-line`, `--frame` | Borders: of boxes, inside a frame, of a frame. |
| `--text`, `--dim`, `--strip` | Text, secondary text, a part's caption. |
| `--wash`, `--hover` | A light fill; a fill under the pointer. |
| `--accent`, `--accent-text`, `--accent-hover` | The send button and what is on it. |
| `--sel`, `--sel-line`, `--sel-wash` | What is selected: its colour, its outline, its fill. |
| `--hover-line` | The outline of what is under the pointer. |
| `--pin`, `--pin-text`, `--pin-wash` | A comment's mark. |
| `--new`, `--new-wash` | Something new or changed. |
| `--queue`, `--queue-text`, `--queue-wash` | Comments waiting for the agent. |
| `--work`, `--work-text`, `--work-wash` | A comment the agent is working on. |
| `--replied-text`, `--pending-line` | An answered comment; a kept, unsent one. |
| `--shadow`, `--shadow-pop` | A frame's shadow; a box's shadow. |
| `--radius-frame`, `--radius-box`, `--radius-button` | Corners, in `px`. |
| `--font`, `--mono` | The app's fonts. |

## 7. The page when embedded

- Only the work: no top bar, no hint line, no "open in browser", no bar of
  its own for a newer version. The app draws its own toolbar and footer.
- Always ready to take a comment: clicking or dragging on the work starts
  one, no mode to switch on first.
- The app's language (`host.lang`) for every word.
- Esc, in order: close the comment box, else close the part shown alone,
  else `escapeUnhandled`. Do not take keys the app needs around it.
- Out of sight, no request stays open: the app keeps a few pages loaded
  and hides the others, and an open request keeps a page's server in use.
  Abort the long poll (`/api/wait`, `comments --wait`'s page side) when
  `document.hidden`, start none while hidden, and read again when shown:

```js
let waiting = null;
if (EMBED) document.addEventListener("visibilitychange", () => {
  if (document.hidden) waiting?.abort();
  else reload();
});
// in the wait loop:
if (EMBED && document.hidden) await shown();
waiting = EMBED ? new AbortController() : null;
// fetch(`/api/wait?…`, { signal: waiting?.signal }); an AbortError: loop again, no error shown.
```

- Fetch failures (not aborts) become `serverLost`, the next success
  `serverBack` (section 4).

## 8. Checklist for a skill's page

1. `?embed=team` / `window.tomeHost` detected; `html.embed` set; nothing
   changes without them.
2. `tell` through `tomeHost.post`, guarded.
3. `ready` (with the off-screen fallback and an optional `hint`),
   `commentsSent`, `escapeUnhandled`; the others when the page has them.
4. `window.tomeEmbed` with `setTheme` and `closeBubble`; others as the page has them.
5. Theme variables applied, with defaults under `html.embed`.
6. The long poll aborted when hidden.
7. `embed: true` and `works(ctx)` passed to `new PageServer`; then
   `node scripts/sync-shared.mjs --check` and the skill's tests.
