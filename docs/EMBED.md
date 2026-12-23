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
| `GET /__tome/use` | `{inUse, open, last, pid, build, current, stale, trial, embed, shell}`. `embed` is `true` only when the skill passed `embed: true` (default `false`). `shell`: the version of sections 9–12 the page follows, `1` when the skill passed `shell: true`, else `0`. |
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

## 9. The shell: what the app draws around the work

Sections 1–8 put the work alone in the app. An app that also draws what goes
around it, the same for every skill, is a *shell*: it says so with
`tomeHost.shell` (a number, the version of sections 9–12: `1`). The page then
hands over what it would have drawn itself, as data, and draws only the work,
its pins and the box beside the place pointed at.

```
┌ title · views ······· tools · use|point · zoom ┐┌ Selected · Comments · Changes ┐
│                                                ││                               │
│                  the page                      ││     what the page told        │
│                                                ││                               │
├ what the agent does, in one line ··· Send all n┤│                               │
└ the reply box, with what is pointed at ────────┘└───────────────────────────────┘
```

The rule both sides keep: **the shell knows no skill, the page knows no app.**
A shell never asks which kind of work it shows; a page never asks who draws
the shell. What fits none of the values below stays in the work itself.

An app draws its shell only around a page whose server says `shell: 1` or more
in `/__tome/use`; any other page (a server from before that field, too) it
shows as it did. The app's shell has no bar for a newer version of the page:
`stale` says there is one, and `POST /__tome/restart` (header `x-tome-page: 1`)
changes over to it.

Two shells follow this file: the one every skill brings (`shared/shell.js`,
section 13), for a browser and a phone; and an app's own, drawn natively.

A page told of no shell (`tomeHost.shell` missing) does as sections 1–8 say.
A shell given a page that never sends `work` shows it without the right
column: that page does not follow sections 9–12 yet.

## 10. What the page tells the shell

Each message carries one value whole and replaces the last one of its type:
send it at the start and again when it changed (not when it did not:
`shell.tell` of `embed.js` sees to that). The shell ignores types, controls
and fields it does not know. Every text is plain text: the shell escapes it
and cuts what is too long. A game's or a board's own code may be behind a
value, so the shell never takes markup, an address or a style from one.

| `type` | Fields | When |
|---|---|---|
| `work` | `kind`, `title`, `path?`, `problems?: number` | Always, first. |
| `views` | `items: [{id, label}]` (at most 6), `now: id` | The ways to see the same work. One way: leave it out. |
| `tools` | `items: [Control]` (at most 3; `button`, `choice` or `text`) | What only this skill has, and only what is used all the time. |
| `mode` | `now: "use" \| "point" \| null` | The work can be used as well as pointed at (a game, a prototype, an app). Left out, or `null`: a click always points. |
| `zoom` | `now: number \| null` | 1 is 100 %. `null`, or left out: nothing to zoom. |
| `selected` | `name: string`, `board?`, `sections: [{title, note?, items: [Control]}]` | What is pointed at or chosen. `name: ""`: nothing is, and the sections are about the whole work. |
| `threads` | `items: [Thread]`, `active: id \| null`, `listening: boolean` | The comments. `active`: the one opened from its pin; the shell brings its list to it. |
| `changes` | `items: [Change]`, `clear?: Control` | What changed since the person last looked. `clear`: a button for “seen”. |
| `compose` | — | The person pointed at a place the page has no box for (presenting, or on a phone): the shell puts the caret in its reply box. |

**Thread**: `{id, n, state, board, where, messages: [{from: "user" \| "agent", text, at}], steps: [{text, at}], at, actions?: [Control]}`.
`actions`: buttons for what only this skill can do with a comment (“show that
moment”). `state` is one of six, and each has one look in every shell:

| `state` | What | Colour |
|---|---|---|
| `pending` | Kept, not sent | blue, dashed |
| `queued` | Sent, no agent has it yet | blue |
| `working` | An agent is on it now | green |
| `taken` | An agent took it and has been quiet for a while | grey |
| `answered` | The agent spoke last: the person looks | amber |
| `resolved` | Done (leave it out of `items`) | grey |

**Change**: `{id, title, where?, at?, before?, after?, actions?: [Control]}`.
Offer “put back” as an action only when the page can do it.

**Control**, one of seven:

| `type` | Fields | `act` gets |
|---|---|---|
| `text` | `text`, `tone?: "dim" \| "wait" \| "bad"` | — |
| `field` | `label`, `value`, `mono?` | — |
| `button` | `id`, `label`, `title?`, `main?`, `disabled?`, `look?` (it goes to a place on the work: on a phone the shell's sheet closes) | nothing |
| `choice` | `id`, `label?`, `options: [{id, label}]`, `now` | the option's `id` |
| `slider` | `id`, `label`, `value`, `min`, `max`, `step?`, `unit?`, `was?`, `note?` | the number, many times while it moves |
| `list` | `id`, `items: [{id, label, note?, mark?, now?}]` | the item's `id` |
| `code` | `text` | — |

`mark` is one of `run`, `wait`, `bad`, `ok`, `idle`. A new control is added
here, for every skill, or not at all.

## 11. What the shell asks of the page

More methods of `window.tomeEmbed`, called only when they are functions:

| Method | What |
|---|---|
| `setView(id)` | Show that view. |
| `setMode("use" \| "point")` | |
| `zoomBy(k)` | Zoom around the middle; `fit()` (section 6) fits. |
| `act(id, value, {done, thread})` | A control was used. `done: false` while a slider is being dragged; `thread`: the comment whose `actions` it is in. |
| `say(text, {send})` | A comment on what `selected` names, else on the whole work; `send: false` keeps it. Gives a promise: `true` once it is saved, `false` when it was not (the shell keeps the words). |
| `thread(id, op, text)` | `op`: `show`, `reply`, `edit`, `resolve`, `send`, `unsend`, `drop`. A promise, as `say`. |
| `unpoint()` | Let go of what is pointed at. |

`sendAll`, `closeBubble`, `closeFocus`, `fit` and `setTheme` stay as they are.
`showPanel` is not called: the shell has the comments.

## 12. The page in a shell

- `html.shelled` beside `html.embed`; its CSS under `.shelled`.
- No bar, no list of comments, no thread's bubble, no panel of details, no
  “agent is online”. A click on a pin makes that thread `active`.
- The box beside the place stays the page's (it knows where the place is):
  ↵ sends, ⌥↵ keeps. Pointing at the next place keeps what was written.
  Narrower than 700 px there is none: `compose`, and the reply box is the one.
- `C` changes `mode`; ⇧⌘↵ sends all.
- Colours come from the theme (section 6). In a shell they mean:
  `--sel`/`--pin` where the person is, `--work` an agent at work,
  `--new`/`--replied-text` something to look at, `--accent` the main button.
  A page adds no colour of its own to say one of these.

`/__tome/embed.js` (`shared/embed.js`, a copy in every skill) does the parts
that are the same everywhere:

```js
// Asked for only in a shell: a server that still runs from before this file has no such file.
const shell = host?.shell ? (await import("/__tome/embed.js")).shellOf(host, tell) : { on: false, tell() {} };
// shell.on: a shell is there. shell.tell(type, value): only when it changed.
shell.tell("work", { kind: "design", title, path });
shell.tell("threads", shell.threads(state.threads, { active, listening, nameOf }));
// shell.beside(place, room, w, h): where the box goes, not over what is being talked about.
```

## 13. The shell every skill brings

`?shell=1` on a page's address (`/d/<id>?shell=1`) answers `shared/shell.js`
instead of the page. It draws the shell and shows the page in a frame of the
same origin with `embed=team&host=shell` added; the server then puts
`/__tome/host.js` before the page's scripts, which gives it the
`window.tomeHost` the shell made. So a skill used without any app looks and
works the same, and a page can be tried against this file without one. Only a
page with `embed: true` has it.

The colours are WTome's (`apps/shared/tokens.json` of agent-tome), copied into
`shared/shell.css`.

A skill is ready for a shell when, at `?shell=1`:

1. the title, the views and the right column are there, and nothing of the
   page's own is there twice;
2. a comment can be written, kept, sent, answered to, and resolved, from the
   box on the work and from the reply box;
3. every control in the right column does what it says, and the work follows;
4. it reads well in light and dark, and at the width of a phone;
5. without `?shell=1` and `?embed=team`, the page is as it was.
