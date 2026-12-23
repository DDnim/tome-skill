---
name: tome-video
description: >-
  Open a video project (a Remotion project, or any project that can list its segments and draw a still of a
  frame) in a local page in the browser, segment by segment: each segment's line, its voice, and a still of its
  picture whose elements the user drags into place; the user edits a line or comments on a place in the
  picture, and you change the line, make the voice again, or change the picture's code, and answer in the
  thread. Use when the user wants to edit or review a video by its segments, move things in a video's frames,
  change a narration line and have its voice made again, 改视频的某一段 / 台词 / 配音 / 画面元素位置, 動画の
  セリフや画面を直す, names tome-video, or works in a folder that holds tome-video.json. Not for making a video
  from nothing, slides (tome-slides) or screen designs (tome-design).
---

# Video: segment by segment

A video project says in `tome-video.json` how to list its segments and how to draw a still of a frame. This
skill's script starts a small page on this machine: the segments on the left (each with a small still), the
chosen segment in the middle (its still, a frame slider, its voice, its line), and comments on the right.

On the still, each **movable element** has a box. The user drags a box to move it, Alt + wheel scales it,
arrow keys nudge it; the move is written to the project's layout file at once and the stills that show that
element are drawn again (an element is one id, so it moves in every segment it is in). Everything else comes to
you: a changed **line** (the page sends the old and the new line, and you make the voice again), and
**comments** on a place in the still, on a segment, or on the whole video.

A comment goes out like a pull-request review: **Send** (⌘↵) sends that one alone, **Add to pending** (⌥↵)
keeps it, and **Send all** (⇧⌘↵, the count in the bar) sends every pending one on that project together, as one
batch. What is sent while no agent waits stays queued until one does. A pending comment is the user's draft: not
yours until it is sent. A changed line, a text in the picture, another version and a recording are sent alone
at once.

A **text in the picture** is changed by double-clicking it on the still: when the project's code has that exact
text in one place, the page writes it there itself and the stills are drawn again; otherwise it comes to you as a
`text` thread. Double-clicking the subtitle takes the user to the line instead (a line needs its voice made again).

A segment can have **versions**: the page shows them side by side under the still, one is looked at large
(V steps through them), and "use this version" (Enter) makes it the one the video draws. A version whose line
differs from the segment's goes to you as a `line` thread when chosen. "Make another version" sends you a
`version` thread.

**Recording** the voice: "🎙 Record" under the still opens the microphone; the user holds the button (or holds R),
says the line and lets go. The take is kept (quiet before and after cut) and drawn as a waveform under the current
voice, on one time scale, so lengths and pauses compare at a glance; a click on a waveform plays from there.
A take can be trimmed (✂): two lines on the whole recording set its start and end; the whole recording is kept,
so a trim can be changed again (the quiet cut when it was recorded can be taken back too). "Use this as the voice"
sends you a `recording` thread (trimming a take sent already lets it be sent again); a take can also be deleted
(put aside, not erased).

**With its neighbours** (⇆, L): plays the segment before, this one (its voice, or a take from the recording panel)
and the one after, with the pauses the video has between them.

**Play from the start** (P) plays the whole video with the segment list following along: the rendered video when
it is newer than every change, else each segment's still with its voice (no motion, but every change is in it).
Clicking a segment while playing jumps there; Esc stops on the segment playing, to edit it.

Tell the user what happens on the page, never the mechanism.

## The calls

`node <this skill's folder>/scripts/video.mjs <command>` (Node 20+), `video.mjs` below. Each prints JSON.

`<project>` is a folder with `tome-video.json`, or a `tome-video.<name>.json` file in a folder: another video
made from the same code (a trial cut, another composition), with its own segments, stills folder (`stillsDir`),
layout file and comments. Pass that file wherever a project is asked for.

- `open "<project>"` → starts the page in the background (once; later calls reuse it), puts the project on its
  list and prints `{url, …}`: `http://127.0.0.1:4800/v/<id>` (the next free port when 4800 is taken).
  `--segment <id>`: the address of that segment. Give the user the `url` once. It opens on this computer only,
  and on the tailnet while shared (`share`).
- `check "<project>"` → `{problems, issues}`: what is wrong with `tome-video.json`, its segments command and
  its layout file. Exits 1 while there are problems.
- `stills "<project>" [S03-02,S07-05] [--version b]` → draws the stills of those segments again (none: every segment; `--version`: that version of them), waits,
  and prints each one's `file` (a PNG you can look at), `error` and the movable `elements` in it. Run it after
  you change the picture's code or the voice (the timing moves), then look at the PNG before you reply.
- `list`, `close "<project>"`, `stop`.
- `status` → whether the page runs, its `port` and `url`, and what it has open (`opened`).
- `share` → the page also opens from the user's phone, over Tailscale: prints `tailscale`, a link that only
  devices on their tailnet can open, and only with the key it holds (not the home Wi-Fi, not the internet).
  Off until `share`, then on (across restarts) until `share --off`, which also forgets the key. While
  shared, `open` prints that page's `tailscale` link beside `url`: give the user both. Keep the link to them.

## Setting a project up

`tome-video.json` at the project's root:

```json
{
  "title": "Bedside sentry promo",
  "segments": "node scripts/tome/segments.mjs",
  "stills": "node scripts/tome/stills.mjs",
  "layout": "src/data/layout.json",
  "video": "out/promo-1080p.mp4",
  "watch": ["src/data/timeline.json", "src/data/script.json"],
  "code": ["src", "public/img"],
  "fps": 30, "width": 1920, "height": 1080,
  "howto": ["how a line is changed and its voice made again in this project", "…"]
}
```

- `segments`: a command (run in the project's folder) that prints `{"segments": [{id, group, groupTitle, text,
  start, end, frame, audio}]}`: frames, `end` not included; `frame` the one drawn by default; `audio` the
  segment's voice file, relative to the project.
- `stills`: a command that **stays running**. It reads one JSON line per batch on stdin, `{"jobs": [{key, frame,
  out}], "layout": {…}}`, draws each frame to the PNG `out` with that layout, writes one JSON line per still,
  `{key, out, boxes: [{id, x, y, w, h, k}], texts: [{text, x, y, w, h, line?}]}` (`{key, error}` when it
  failed), then `{"done": true}`. A box is a movable element as it shows in the frame, in video px; `k` is video
  px per unit of the element's own coordinates (a camera zoom makes it more than 1). `texts` (optional) are the
  texts drawn in the frame, for double-click editing; `line: true` marks the subtitle.
- `versions` (optional): the file of versions, `{"<segment>": {"chosen": "a", "list": [{id, label, note?, line?,
  audio?}]}}`, that the project's code reads (`useVersion("<segment>")` returns the chosen id, or the one in
  `inputProps.tomeVersions` while a still of another version is drawn). `line`: that version's line, when it is
  not the segment's; `audio`: a voice of it to listen to before choosing. The page writes `chosen` only.
- `layout`: the file of moves, `{"<element id>": {"dx": 0, "dy": 0, "s": 1}}`, that the project's code reads.
  Write `{}` there to start.
- `watch`: files whose change means the segments changed (else the command runs every 3 s). `code`: folders
  whose change makes every still out of date. `video`: the rendered video, for "watch in the video".
- `howto`: what you (or another agent) need to know to answer a thread in this project: where a line is
  written, the command that makes the voice again and how its result is checked, where the picture's code is.
  Every thread you take carries it.

For a Remotion project: `segments` reads the project's timeline; `stills` bundles once (again only when
`code` changed), keeps a browser open and calls `renderStill` with `inputProps: {tomeProbe: true, tomeLayout}`
and `onBrowserLog`; a `<Move id>` component wraps each movable element, applies its move from
`getInputProps().tomeLayout` (falling back to the layout file, so the real render reads the file), and in
probe mode `console.log`s `TOME_BOX {id, x, y, w, h, k}`, measured against the outermost `<svg>` (the page
itself sits far off screen while rendering). The project's text component logs `TOME_TEXT {text, x, y, w, h}`
the same way (its `textContent`), and the subtitle adds `line: true`. Read `getInputProps()` inside the
component, not at module level. A working set is in the chinese-explainer-video template (`scripts/tome/`,
`src/components/Move.tsx`, `Text` in `Primitives.tsx`, `Subtitle.tsx`).

## Threads

- `comments ["<project>"]` → the open threads: `id`, `n`, `kind`, `segment` ({id, text, start, end, frame,
  audio}), `frame`, and by kind:
  - `version`: the user wants another version of the segment (the text says how; `version` is the one they
    were looking at, null for the chosen one; `versions` has the file and the segment's list). Add an entry to
    the list (the next letter; a label that says how it differs; while there is none, write the current one as
    `a` first), draw it in the code behind `useVersion`, leave `chosen` alone, run
    `stills "<project>" <segment> --version <id>`, look at it, reply.
  - `text`: `text: {from, to, places}`, `rect`: the user changed a text in the picture, and the code does not
    have it in exactly one place (`places`: `file:line (×n)`, empty when it is computed). Change it where it
    belongs (a shared label may be meant to change everywhere, or only here: ask in the reply when unclear),
    draw the stills again, reply.
  - `line`: `line: {from, to}`: the user changed the segment's line. Write the new line where `howto` says,
    keeping the project's rules for lines; make its voice again; check what the check says; reply.
  - `picture`: `rect` [x, y, w, h] in video px on the still of `frame`, `element` (the movable element clicked:
    `{id, box}`) or null for an area. Look at `still` (the PNG) to see the place. On the page, pointing at the
    picture stays on until Esc: the user picks one place after another, writing in a bubble beside each (the
    words of one left for the next are kept pending).
  - `recording`: `recording: {file, seconds, path}`: the user recorded the segment's voice (a mono 16-bit WAV
    at the microphone's rate, quiet trimmed) and wants it used instead of the made one. Make it the segment's voice
    the way `howto` says (the timing follows its length), keep the line as it is (what was said may differ from
    it; do not rewrite the line or check the words unless asked), draw the stills again, reply with its length
    against the old one.
  - `segment`: about the segment as a whole.
  - `project` (`segment` null): about the whole video.
  Also `still`, `layout` (the file), `howto`, `messages`, `steps` (what you said you did on it this round, by
  `comment-status`), `state` and `batch`. `state`: `pending` (kept by the
  user, not sent: leave it), `queued` (sent, no agent has taken it yet), `taken` (an agent got it), `answered`
  (you spoke last). `batch`: the same id on the threads sent together; null for one sent alone.
- `comment-status <id> "<line>"`: while you work on a thread you took, what you do now, in a short line ("making
  S03's voice again", "moving title 40px up"). The page shows it at the thread's pin, in its bubble and in the
  panel as you go, so the user watches the work. Say one when you start on a thread and one at each step that
  takes a while. It prints `added`: words the user wrote to that thread while you worked; take them in. A reply
  is refused once while there are such words you have not seen (they are in the error): take them in, then
  reply again.
- `comment-reply <id> "<text>"` (or `-` for stdin): your answer, shown on the page at once. Reply after the change
  is made and looked at, in a sentence or two: what changed, the check's numbers when there are any. `--resolve`
  closes it too; otherwise the user resolves it.
- `comment-resolve <id>` (`--reopen`).
- Live: run `comments "<project>" --wait` as a background command. While it waits the page shows the agent
  listening; when the user sends, it prints everything sent that no agent has taken yet, in the order sent, and
  ends: the first thread, and `also` the rest. Threads that share a `batch` were sent together as one review:
  read the whole batch before you change anything (one may change what another means), then make the changes
  and reply to each, in order. Then start the wait again (its `next`). No background commands? What the user
  sends then stays queued, and you read it with `comments` (`state: "queued"`) when asked or before you change
  the project.

Making a voice again takes minutes: start it detached when the project says so, reply "making the voice" in the
thread at once, start the wait again, and reply again when it is done and checked.

## What is not here

- It does not render the video; the project's own commands do, when the user asks.
- Moving is the only change the page makes itself. A move changes an element's place in every segment; to
  move it in one segment only, the user asks you (a comment) and you change the code.
- It listens on this computer only, and on the tailnet while shared (`share`).

## Files this skill touches

In a project: the layout file (moves) and the stills folder (`out/tome-video/`, or `stillsDir`); recorded takes
are in its `recordings/<segment>/` (`<take>.wav`, the part kept, + `<take>.json`), each whole recording in
`recordings-full/<segment>/`, deleted ones in `recordings/.deleted/`. Its own notes are
in `~/.tome-video/` (`$TOME_VIDEO_HOME` moves it): the opened projects, the running process, the comments.
