# tome-skill

English · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

Skills for coding agents, made for Agent Tome and usable without it. Each skill is a folder `skills/<name>/`: `SKILL.md` tells the agent how to use it, and `scripts/` holds the commands it runs. A skill starts a small page on your own computer; the agent hands you the address, you work in the browser, and the agent reads what you did and answers. Every skill's `status` says whether its page runs and where, and `share` opens the page to your phone over Tailscale (only devices on your tailnet, by a link that holds a key; off until then, `share --off` ends it).

| skill | what it does |
| --- | --- |
| `tome-board` | A drawing board (Excalidraw): you and the agent draw on the same board in the browser, and the file is kept in your Obsidian vault |
| `tome-md` | Markdown: read a file rendered in the browser, select a passage to comment on or ask about, and the agent answers in the thread and edits the file |
| `tome-design` | A design: artboards written as plain HTML, side by side on a canvas in the browser; comment on an element or an area, and the agent changes the files and replies |
| `tome-slides` | A slide deck: one plain HTML file per slide, the slides with their speaker notes in the browser; present full screen with a speaker view, save a PDF or a PowerPoint file, comment on an element or an area, and the agent changes the files and replies |
| `tome-pipeline` | A pipeline: a folder of steps (scripts, prompts for an agent, questions for a person) with what each needs and makes; run it on a schedule or by hand, steps whose inputs did not change taken from the last run, a failed or waiting run carried on; a page draws the steps colored by their state, with each one's log and files; comment on a step, and the agent changes it, runs it again and replies |
| `tome-etl` | A dbt project as a graph: the models, sources, seeds and snapshots by who reads whom, one model's SQL, columns, tests and last results; models not written yet are plans drawn dashed, and the agent writes their files; a review names what lacks tests, a tested key or a description; comment on a model or a column, and the agent changes the SQL and YAML and replies |
| `tome-streamlit` | A Streamlit app in the browser: use it as usual, point at an element, the block around it or an area and comment; the comment carries the line of code that made that part, the agent changes the code and replies, and the app reruns at once |
| `tome-sheet` | A spreadsheet (.csv, .tsv, .xlsx) in the browser: values as Excel shows them, formulas with their stored results, pictures where they sit, and each column's type and blanks under its header; Check lists the data's problems, Changes shows what the agent changed since it was opened; comment on a cell, a range, a column, a row, a picture or the whole file, and the agent answers and changes the file (values, formulas, formats, rows, columns, sheets; an .xlsx keeps its charts and pictures), or makes a new one |
| `tome-game` | A game being designed, as a folder that runs: rules and picture as code, pixel art and levels as text, numbers in a file. In the browser you play a scene, stop it, take it back, move a slider and see the same keys played again under the new number, and point at a thing, a tile, a pixel or a number to comment; the agent changes the files and replies, and looks and counts for itself without a screen (a picture of any moment, hundreds of bot runs). Games start from templates and are built from engine modules in a library of your own |
| `tome-video` | A video project segment by segment: each segment's line, voice and a still of its picture; drag the picture's elements into place (written to the project's layout at once), edit a line and the agent makes its voice again, or comment on a place in the picture and the agent changes the code and replies |
| `tome-project` | GitHub's issues and pull requests of some repos, or a GitHub Project: Now groups what waits for you by why (reviews asked of you, pull requests that need work, ready to merge, not triaged, quiet, bots), List shows every open item checkable and grouped by milestone or Status, one item opens whole (failing checks with their log, reviews, conflicts, files); Review names the troubles; point at items, a group or a part of one and comment, and the agent answers and changes labels, assignees, milestones or a Project's fields on what you pointed at, each undoable; comments, new issues and edits it proposes, dashed, and you send them |
| `tome-feed` | The blogs, news sites, YouTube channels and releases you follow, sorted by the agent after your own rules: worth reading (grouped by event), one line is enough, dropped, each with its reason. Open an article, translated when you ask, select a passage and ask about it; keep articles as Markdown in your own folder |
| `tome-studio-abstract` | The runtime of studios: a studio is a skill for one kind of work (a novel, tracing a bug, pricing…) written as a `studio.json` of things, links, views (graph, timeline, board, table, manuscript), checks and moves; the runtime, copied into the studio, opens a work in the browser, where you point at a thing, a link, a field or a passage and comment, press a move the agent or a script does, and see what it changed green and undoable, its new things dashed until you take them |
| `tome-novel` | A novel written with the agent, as a studio: characters, places, chapters, events and foreshadowing, one Markdown file each, seen as a relation graph of the characters, a story line of events by chapter, a board of chapters, a table of characters and the manuscript; point at a character, a relation or a passage and comment, or press a move (outline the next chapter, fill in a character's life, write this chapter), and the agent writes the files and replies. Rules find characters who never appear and foreshadowing left open too long. The fields are in Chinese; a sample novel is in `samples/` |

## Install

Link the skill's folder into the place your agent reads skills from (for Claude Code, `~/.claude/skills/`):

```sh
ln -s "$PWD/skills/tome-board" ~/.claude/skills/tome-board
ln -s "$PWD/skills/tome-md" ~/.claude/skills/tome-md
ln -s "$PWD/skills/tome-design" ~/.claude/skills/tome-design
ln -s "$PWD/skills/tome-slides" ~/.claude/skills/tome-slides
ln -s "$PWD/skills/tome-pipeline" ~/.claude/skills/tome-pipeline
ln -s "$PWD/skills/tome-etl" ~/.claude/skills/tome-etl
ln -s "$PWD/skills/tome-streamlit" ~/.claude/skills/tome-streamlit
ln -s "$PWD/skills/tome-video" ~/.claude/skills/tome-video
ln -s "$PWD/skills/tome-sheet" ~/.claude/skills/tome-sheet
ln -s "$PWD/skills/tome-game" ~/.claude/skills/tome-game
ln -s "$PWD/skills/tome-project" ~/.claude/skills/tome-project
ln -s "$PWD/skills/tome-feed" ~/.claude/skills/tome-feed
ln -s "$PWD/skills/tome-studio-abstract" ~/.claude/skills/tome-studio-abstract
ln -s "$PWD/skills/tome-novel" ~/.claude/skills/tome-novel
```

`tome-md`, `tome-design`, `tome-slides`, `tome-pipeline`, `tome-etl`, `tome-streamlit`, `tome-video`, `tome-sheet`, `tome-game`, `tome-project`, `tome-feed`, `tome-studio-abstract` and `tome-novel` need no build: once linked, they work (`tome-streamlit` needs a Python with Streamlit for the app). The page of `tome-board` is built once (Node 20+):

```sh
cd apps/board && npm ci --ignore-scripts && node build.mjs
```

## tome-board: the drawing board

![A comment on a region of the board is sent to the agent, which redraws that part and replies](docs/tome-board.gif)

*You comment on a region; the agent changes the drawing and replies in the thread.*

`scripts/board.mjs` is both the command and the local server (Node 20+, no dependencies). `scripts/editor/` is the page, built from `apps/board` and not kept in git. The agent runs `open` and gives you the address.

```sh
node skills/tome-board/scripts/board.mjs open            # starts it if needed; prints {"url": "http://127.0.0.1:4740/", …}: the list of boards
node skills/tome-board/scripts/board.mjs open flow       # that board's address, file and png; no such board: an address where the page asks whether to make it
node skills/tome-board/scripts/board.mjs new flow        # makes an empty board and prints the two lines that attach it to a note
node skills/tome-board/scripts/board.mjs list
node skills/tome-board/scripts/board.mjs stop
node skills/tome-board/scripts/board.mjs comments --wait         # waits until you send a comment to the agent, prints that comment and ends
node skills/tome-board/scripts/board.mjs comment-reply <id> "…"  # replies (--resolve also closes it); comment-resolve <id> only closes it
```

- **Vault**: `--vault`. Without it, the script looks at `$TOME_BOARD_VAULT`, then the vault Agent Tome is set to (`config.json` in its home), then the nearest Obsidian vault above the current folder.
- **Files**: `<name>.excalidraw.md` in the vault's `Excalidraw/` folder (or the folder the Obsidian Excalidraw plugin is set to). It is the plugin's own format, so Obsidian opens the same file. The page saves 0.8 seconds after you stop drawing, and writes a picture of the whole board beside it, `<name>.png`, for the agent to look at.
- **The agent draws** by editing the `elements` in the file's `json` block. An open page shows the change at once, with a green frame around what changed (dismiss it with "N changed from outside" at the top right), and ⌘Z undoes it. The page then writes the file again in its own form and renews the picture.
- **Comments on a region**: press Comment at the top right, with shapes selected, or then drag over an area or click a shape, and write what to change or ask. While an agent runs `comments --wait` the button reads "Send to Agent" and the comment goes to it (your words, the region, the shapes in it, a picture of those shapes). Otherwise the comment is only saved, and the agent reads it with `comments`. The agent's reply shows under the comment. Comments are kept in `~/.tome-board/comments/`, not in the vault.
- **The list of boards** (`/`): the last changed first, search by name, "New board". The menu (☰) has "All boards", "Copy picture path" and "Copy file path".
- **One process per vault**, serving all of its boards. It listens on 127.0.0.1 only (4740, or the next free port up) and answers only requests addressed to this computer (`127.0.0.1` or `localhost`, at any port, since a port forwarded out of a container may differ), so a page of another site can neither read nor write. It touches only `.excalidraw.md`, `.excalidraw` and `.png` files in the board folder; writes are atomic and carry a revision.
- **The running process** is noted in `~/.tome-board/servers/<id>.json` (`$TOME_BOARD_HOME` moves it): `pid`, `url`, `port`, `root`, `kind: "board"`, `startedAt`. Agent Tome lists the board among its local pages from this file. After the script or the page is updated, the next `open` replaces the old process.
- **Tests**: `cd apps/board && npm test` (the file format, the page's translations, the server's rules).
- **Third-party licenses** (Excalidraw, the fonts, the packages) are in `scripts/editor/THIRD_PARTY_LICENSES.txt`, linked at the foot of the list of boards. Mermaid import and collaboration are left out.

## tome-md: Markdown

![Selected text is sent to the agent with a comment; the agent rewrites the paragraph and replies, then answers a question about the whole file](docs/tome-md.gif)

*You select a passage and comment; the agent edits the file and replies. Then a question about the whole file.*

`scripts/md.mjs` is both the command and the local server (Node 20+, no dependencies). `scripts/page/` is the page: plain JavaScript, no build. Markdown is parsed by the copy of marked shipped beside it (its license: `scripts/page/vendor/marked.LICENSE.md`).

```sh
node skills/tome-md/scripts/md.mjs open notes.md       # starts it if needed; prints {"url": "http://127.0.0.1:4750/d/<id>", …}
node skills/tome-md/scripts/md.mjs open                # the page that lists the opened files
node skills/tome-md/scripts/md.mjs list
node skills/tome-md/scripts/md.mjs close notes.md      # takes it off the list (the file stays)
node skills/tome-md/scripts/md.mjs stop
node skills/tome-md/scripts/md.mjs comments --wait         # waits until you send a comment to the agent, prints that comment and ends
node skills/tome-md/scripts/md.mjs comment-reply <id> "…"  # replies (--resolve also closes it); comment-resolve <id> only closes it
```

- **The page reads the file and never writes it.** You edit it in your own editor, the agent edits the file directly. When the file changes the page shows it at once, with a green bar beside the new and rewritten blocks (dismiss it with "N changed" at the top right).
- **Edits go through the agent.** Open a part with the pencil beside it (or a double click), rewrite its Markdown, and Save (⌘S): a list of what you changed, with room for a note, then Save again hands it to the agent, which writes the file. Until then your words lie over the part (orange: a draft; blue: saved, waiting for the agent) and the file is as it was; with no agent waiting they stay in line.
- **Comments**: select some text and press Comment, or write about the whole file in the box at the top of the panel. "Add note" keeps a comment without sending it. While an agent runs `comments --wait` there is also "Send to Agent", which hands it this comment together with the notes added before it on that file (your words, the selected text, its lines, the heading it is under). When no agent is waiting, notes are only saved, and the agent reads them with `comments`. The agent's reply shows under the comment.
- **Only files opened with `open`** are shown (`.md`, `.markdown`); the page has no way to open another file. Pictures show when they are files beside the Markdown file (in the same vault or repository, not in a hidden folder); pictures on the web are not loaded. HTML written in the file is shown as text, not run.
- **One process per computer.** It listens on 127.0.0.1 only (4750, or the next free port up) and, like the board, answers only requests addressed to this computer.
- **Its own notes** are all in `~/.tome-md/` (`$TOME_MD_HOME` moves it): the opened files, the running process (`servers/main.json`, `kind: "md"`), the comments.
- **Tests**: `cd apps/md && npm test`.

## tome-design: a design on a canvas

![An element of a board is sent to the agent with a comment; the agent rewrites the board and replies, the changed board is outlined on the canvas, then the flow is presented](docs/tome-design.gif)

*You click an element of a board and comment; the agent edits the HTML file and replies. The changed board is outlined on the canvas; then you present it and click through.*

`scripts/design.mjs` is both the command and the local server (Node 20+, no dependencies). `scripts/page/` is the page: plain JavaScript, no build. A design is a folder: `design.json` places its artboards on the canvas, and each artboard is a plain HTML file in the folder.

```sh
node skills/tome-design/scripts/design.mjs new "Sign-in flow"     # makes designs/Sign-in flow/ with an empty design.json, opens it; prints {"url": "http://127.0.0.1:4760/d/<id>", …}
node skills/tome-design/scripts/design.mjs open "designs/Sign-in flow"   # --board Home.html: that board alone
node skills/tome-design/scripts/design.mjs open             # the page that lists the opened designs
node skills/tome-design/scripts/design.mjs check "designs/Sign-in flow"  # what is wrong in design.json and the boards' HTML; exits 1 while anything is
node skills/tome-design/scripts/design.mjs list
node skills/tome-design/scripts/design.mjs close "designs/Sign-in flow"
node skills/tome-design/scripts/design.mjs stop
node skills/tome-design/scripts/design.mjs comments --wait         # waits until you send a comment to the agent, prints that comment and ends
node skills/tome-design/scripts/design.mjs comment-reply <id> "…"  # replies (--resolve also closes it); comment-resolve <id> only closes it
```

- **The canvas**: every board at its own size, its name above it. Drag or scroll to move, pinch or ⌘ + scroll to zoom, F fits everything, 0 is 100%. Double-click a board to see it alone, at full length, with its links and scripts working (‹ › or ← → for the others, Esc back).
- **Presenting** (Present, or P): one board at a time in the whole window, like a clickable prototype. A link to another board (`<a href="Home.html">`) goes there, the new board sliding in from the side (`data-transition="up"`, `"fade"` or `"none"` on the link for another way); a click on anything else flashes where the links are. C comments there too, with the panel beside the board. ← → for the boards in order, Backspace back, R from the start, Esc to end. `open <folder> --present <file>` prints the address of a presentation that starts there.
- **The agent writes the files** and the open page follows: a changed board reloads at once and is outlined in green (dismiss it with "N changed" at the top right). The page itself edits nothing.
- **Comments**: press Comment (or C), then click an element of a board or drag over an area of it, and write. "Add note" keeps it; "Send to Agent" (while an agent runs `comments --wait`) hands it over with the notes before it. The agent gets the board, the place in its px, and the element (a CSS path, its text and the start of its markup) or the elements in the area. The box at the top of the panel is about the whole design.
- **Boards run in a sandbox**: another origin for each, with no access to the page, to this server's calls or to the network. They load files from their own folder and Google Fonts only.
- **One process per computer.** It listens on 127.0.0.1 only (4760, or the next free port up) and answers only requests addressed to this computer. Its own notes are in `~/.tome-design/` (`$TOME_DESIGN_HOME` moves it): the opened designs, the running process (`servers/main.json`, `kind: "design"`), the comments.
- **Not the claude-design format**: its `.dc.html` files need that skill's runtime. A tome-design board is an ordinary HTML file you can also open on its own.
- **Tests**: `cd apps/design && npm test`.

## tome-slides: a slide deck

![A title on a slide is clicked and sent to the agent with a comment; the agent rewrites it and replies, then the deck is presented](docs/tome-slides.gif)

*You click an element of a slide and comment; the agent edits the slide's file and replies. Then the deck is presented, one press at a time.*

`scripts/slides.mjs` is both the command and the local server (Node 20+, no dependencies; Chrome only for `export`). `scripts/page/` is the page: plain JavaScript, no build. A deck is a folder: `deck.json` lists the slides in order with their speaker notes, and each slide is a plain HTML file in the folder.

```sh
node skills/tome-slides/scripts/slides.mjs new "Q3 review"          # makes decks/Q3 review/ with an empty deck.json, opens it; prints {"url": "http://127.0.0.1:4770/d/<id>", …}
node skills/tome-slides/scripts/slides.mjs open "decks/Q3 review"   # --slide 3: that slide; --present 1: a presentation from there
node skills/tome-slides/scripts/slides.mjs open                     # the page that lists the opened decks
node skills/tome-slides/scripts/slides.mjs check "decks/Q3 review"  # what is wrong in deck.json and the slides' HTML; exits 1 while anything is
node skills/tome-slides/scripts/slides.mjs export "decks/Q3 review" --pdf   # one PDF in the folder's exports/; --pptx: PowerPoint; --png: a picture per slide
node skills/tome-slides/scripts/slides.mjs list
node skills/tome-slides/scripts/slides.mjs close "decks/Q3 review"
node skills/tome-slides/scripts/slides.mjs stop
node skills/tome-slides/scripts/slides.mjs comments --wait          # waits until you send a comment to the agent, prints that comment and ends
node skills/tome-slides/scripts/slides.mjs comment-reply <id> "…"   # replies (--resolve also closes it); comment-resolve <id> only closes it
```

- **The deck**: the slides in a row down the side, the chosen one large, its speaker notes under it. ← → (or ↑ ↓) go through them.
- **Presenting** (Present, or P; Shift+P from the first slide): full screen, one slide at a time. → , Space or a click goes on, ← back, Home and End to the ends, B blacks the screen, Esc ends. Elements with `data-step="1"`, `"2"`… appear one press at a time. A slide comes in with a fade, a slide from the side, or at once (`transition` in `deck.json`, for the deck or one slide). S opens the speaker view in another window: the slide now, what comes next, the notes in large type, a timer and the clock; its keys move the presentation too. C comments there, with the panel beside the slide.
- **PDF**: Export PDF in the page (or `export --pdf`) makes `exports/<title>.pdf`, every slide a page of the deck's size, through a headless Chrome, and the page downloads it. Without Chrome, the button opens the print dialog (Save as PDF).
- **PowerPoint**: Export PPTX in the page (or `export --pptx`) makes `exports/<title>.pptx`: each slide a picture of it, with its speaker notes and transition. It plays in PowerPoint and Keynote as it looks in the browser, but its text can not be edited there.
- **The agent writes the files** and the open page follows: a changed slide reloads at once and is outlined in green. The page itself edits nothing.
- **Comments**: press Comment (or C), then click an element of the slide or drag over an area of it, and write. "Add note" keeps it; "Send to Agent" (while an agent runs `comments --wait`) hands it over with the notes before it. The agent gets the slide and its number, the place in its px, and the element or the elements in the area. The box at the top of the panel is about the whole deck.
- **Slides run in a sandbox**, as tome-design's boards do: they load files from their own folder and Google Fonts only.
- **One process per computer.** It listens on 127.0.0.1 only (4770, or the next free port up). Its own notes are in `~/.tome-slides/` (`$TOME_SLIDES_HOME` moves it): the opened decks, the running process (`servers/main.json`, `kind: "slides"`), the comments.
- **Not the claude-slides format** (`project/deck.json` with a closed subset of inline styles): a tome-slides slide is an ordinary HTML page, any CSS, and opens on its own. The PowerPoint file it makes is pictures, not editable text.
- **Tests**: `cd apps/slides && npm test`.

## tome-pipeline: a pipeline of steps

![A run fails at one step and its log says why; a comment on the step is sent to the agent, which fixes the script, replies and runs it again from there, and the run ends done](docs/tome-pipeline.gif)

*A step fails and its log says why. You comment on the step; the agent fixes its script, replies, and runs it again from there.*

`scripts/pipeline.mjs` is the command, the runner and the local server (Node 20+, no dependencies). `scripts/page/` is the page: plain JavaScript, no build. A pipeline is a folder: `pipeline.json` lists the steps with what each needs and makes, and each step is a script or a prompt in `steps/`. Every run is a folder `runs/<time>/` with each step's log and files.

```sh
node skills/tome-pipeline/scripts/pipeline.mjs new "Daily news"          # makes pipelines/Daily news/ (pipeline.json, steps/, a .gitignore for runs/), opens it; prints {"url": "http://127.0.0.1:4780/p/<id>", …}
node skills/tome-pipeline/scripts/pipeline.mjs check "pipelines/Daily news"   # what is wrong in pipeline.json, and which steps are not written yet
node skills/tome-pipeline/scripts/pipeline.mjs run "pipelines/Daily news"     # one run; --only <step>: that step alone; --all: take nothing from earlier runs
node skills/tome-pipeline/scripts/pipeline.mjs resume "pipelines/Daily news"  # carry the latest run on; --from <step>: that step and the ones after it again
node skills/tome-pipeline/scripts/pipeline.mjs answer "pipelines/Daily news" pick "…" --resume   # answer a question that waits, and carry the run on
node skills/tome-pipeline/scripts/pipeline.mjs status "pipelines/Daily news"
node skills/tome-pipeline/scripts/pipeline.mjs schedule "pipelines/Daily news" --cron "0 6 * * *"   # prints the command a scheduled job runs
node skills/tome-pipeline/scripts/pipeline.mjs skill "pipelines/Daily news"    # installs it as a skill in its project, from its "skill" field; --user: for every session; --copy / --link; --remove; --zip <file>: a copy to give away
node skills/tome-pipeline/scripts/pipeline.mjs skills                   # the skills of the opened pipelines, and where they are installed
node skills/tome-pipeline/scripts/pipeline.mjs open | list | close <folder> | stop
node skills/tome-pipeline/scripts/pipeline.mjs comments --wait         # waits until you send a comment to the agent, prints that comment and ends
node skills/tome-pipeline/scripts/pipeline.mjs comment-reply <id> "…"  # replies (--resolve also closes it); comments: the open ones
```

- **Three kinds of step**: `sh` runs a script of the folder (or a shell command) in its own folder of the run, with the folders of the steps it needs in `$IN_<ID>`; `agent` hands a Markdown prompt to `claude -p` (or another command, such as `codex exec`) with where its inputs are and which files to write; `human` asks a person a question, its choices the lines of a file a step before it made.
- **A run** goes in the order of the steps' needs, side by side where it can (`parallel`, 4 by default), with `retry` and `timeout` per step. A step whose definition, script or prompt, and inputs did not change is taken from an earlier run (its files linked in) instead of run again; `fresh: true` for a step that reads the outside world.
- **How it ends**: one last line, `DONE …`, `FAIL … · <step> · <why> · log <path>` or `WAIT … · <step> waits for a person`, and the exit code 0, 1 or 3 (2: a param is missing; 4: the pipeline runs already). `resume` carries a failed, waiting or interrupted run on in the same folder.
- **Params and a skill of its own**: `params` are what changes from run to run (`--set day=2026-12-01`; a step reads `$PARAM_DAY`, and another value runs only the steps that read it again), and `skill` makes the pipeline a skill any agent runs: a SKILL.md with a copy of the pipeline and this runner, whole by itself, so it runs on another machine (or a link, a SKILL.md that points at the folder, for this machine only). It is installed in the project's `.claude/skills/` or for every session in `~/.claude/skills/`, with a link from the other agents' skills folders that are there (`.agents`, `.codex`, `.gemini`); the page installs, updates and removes it place by place, and exports a copy as a zip to give away.
- **Not a daemon, not a scheduler**: the process carries one run and ends. Bot Tome, launchd, cron or CI starts it; whoever started it reads the exit code and the last line.
- **The page**: the steps as a graph colored by their state in a run (dashed: not written yet), a run picked at the top. A click on a step shows its definition, its log, and its files: pictures, sound and video play, text shows, CSV and TSV as a table. A question that waits can be answered there, and the run goes on.
- **Comments**: pick a step and press Comment, or write about the whole pipeline in the box at the top of the panel. "Add note" keeps a comment without sending it. While an agent runs `comments --wait` there is also "Send to Agent", which hands it this comment together with the notes added before it (your words, the step, its script or prompt, the run you were looking at and that step's log there). The agent changes the step, runs it again from there, and its reply shows under the comment.
- **One process per computer** for the page. It listens on 127.0.0.1 only (4780, or the next free port up). Its own notes are in `~/.tome-pipeline/` (`$TOME_PIPELINE_HOME` moves it): the opened pipelines, the running process (`servers/main.json`, `kind: "pipeline"`), the comments.
- **Tests**: `cd apps/pipeline && npm test`.

## tome-etl: a dbt project as a graph

![A model is opened from the graph and a comment on it is sent to the agent, which adds the missing key tests to the YAML and replies; the model's review finding goes away](docs/tome-etl.gif)

*You open a model on the graph and ask for tests of its key; the agent edits the YAML, parses, and replies. Then the Review tab shows what is left.*

`scripts/etl.mjs` is both the command and the local server (Node 20+, no dependencies). `scripts/page/` is the page: plain JavaScript, no build. It reads what dbt wrote in the project's `target/` folder and never the warehouse.

```sh
node skills/tome-etl/scripts/etl.mjs open path/to/project          # starts it if needed; prints {"url": "http://127.0.0.1:4790/p/<id>", …}; --select orders: that model and what is around it
node skills/tome-etl/scripts/etl.mjs parse path/to/project         # runs `dbt parse` there (it connects to nothing), so target/manifest.json is new
node skills/tome-etl/scripts/etl.mjs status path/to/project        # dbt's version, when it was parsed, whether files changed since, counts
node skills/tome-etl/scripts/etl.mjs models path/to/project --select "+orders+1"   # a line per model; + before / after as in dbt
node skills/tome-etl/scripts/etl.mjs show path/to/project orders   # one model: its files, columns, tests and their last result, what it reads, who reads it
node skills/tome-etl/scripts/etl.mjs review path/to/project        # what the models lack
node skills/tome-etl/scripts/etl.mjs check path/to/project         # tome-etl.json: what is wrong, what a plan leaves open, which plans are written
node skills/tome-etl/scripts/etl.mjs scaffold path/to/project      # writes the .sql and .yml of the plans not written yet; never over a file
node skills/tome-etl/scripts/etl.mjs open | list | close <project> | stop
node skills/tome-etl/scripts/etl.mjs comments --wait         # waits until you send a comment to the agent, prints that comment and ends
node skills/tome-etl/scripts/etl.mjs comment-reply <id> "…"  # replies (--resolve also closes it); comment-resolve <id> only closes it
```

- **What it reads**: `target/manifest.json` (from `dbt parse`: the models, what each reads, columns, tests, SQL), and when they are there `run_results.json` (each model's and test's last result), `catalog.json` (column types and row counts, from `dbt docs generate`) and `sources.json` (freshness). Manifests of dbt 1.4, 1.7 and 1.12 are among its tests; it parses no Jinja and no SQL itself.
- **The only dbt command it runs is `dbt parse`.** Running, testing and building are left to you or the agent, against a development target. dbt is started as `tome-etl.json`'s `"dbt"` says, else `$TOME_ETL_DBT`, else the project's `.venv/bin/dbt`, else `dbt`.
- **The page**: the list of models on the left (search, folder, tag; a Review tab), the graph in the middle, the chosen model under it (files, key, columns with their tests, last run, SQL as written and compiled, tests), the comments on the right. A small project is drawn whole with the chosen model's way in and out highlighted; a large one shows the chosen model with 1, 2, 3 or all levels around it, so thousands of models stay usable.
- **Plans**: a model or a source that is not written yet is an entry in the project's `tome-etl.json` (what one row is, its key, what it reads, how it is materialized, its columns and tests). It is drawn dashed among the real models. `scaffold` writes its `.sql` (inputs as CTEs, config, the watermark of an incremental model) and `.yml` (description, columns, tests on the key); once `dbt parse` knows the model, the plan is done.
- **Review**: models with no tests, no test of their key, a `unique_key` no test covers, a column tested unique but not not_null, no description, incremental without a `unique_key`, a source without freshness. Read from the manifest, not from the data.
- **Comments**: select a model and press Comment, or the ＋ beside a column. "Add note" keeps it; "Send to Agent" (while an agent runs `comments --wait`) hands it over with the notes before it. The agent gets the model, the column, and the paths of the SQL and the YAML to change.
- **Not here**: column-level lineage, a diff of two branches' data, query preview (dbt's VS Code extension, Power User for dbt and Recce do those), and Dataform.
- **One process per computer.** It listens on 127.0.0.1 only (4790, or the next free port up). Its own notes are in `~/.tome-etl/` (`$TOME_ETL_HOME` moves it): the opened projects, the running process (`servers/main.json`, `kind: "etl"`), the comments.
- **Tests**: `cd apps/etl && npm test`.

## tome-streamlit: a Streamlit app, pointed at

![A chart of the app is clicked and sent to the agent with a comment and the line of code that drew it; the agent changes the code and replies, and the app reruns with the chart by week](docs/tome-streamlit.gif)

*You click a part of the app; the comment carries the line of code that made it, and the agent changes that code and replies while the app reruns.*

`scripts/app.mjs` is the command, the local page and the way to the apps (Node 20+, no dependencies); `scripts/tome_run.py` runs an app as `streamlit run` does, in the app's own Python, and notes which line of its code made each element. `scripts/page/` is the page: plain JavaScript, no build.

```sh
node skills/tome-streamlit/scripts/app.mjs open app.py            # runs the app and starts the page; prints {"url": "http://127.0.0.1:4810/d/<id>", …}
node skills/tome-streamlit/scripts/app.mjs open app.py --python .venv/bin/python -- --server.maxUploadSize 500
node skills/tome-streamlit/scripts/app.mjs restart app.py         # after installing a package or changing .streamlit/config.toml
node skills/tome-streamlit/scripts/app.mjs log app.py             # the end of its Streamlit output
node skills/tome-streamlit/scripts/app.mjs list | close app.py | stop
node skills/tome-streamlit/scripts/app.mjs comments --wait          # waits until you send a comment to the agent, prints that comment and ends
node skills/tome-streamlit/scripts/app.mjs comment-reply <id> "…"   # replies (--resolve also closes it); comment-resolve <id> only closes it
```

- **The app runs as it would anywhere**: in its folder (the nearest one up with `.streamlit/`, `pyproject.toml` or `requirements.txt`), with its virtualenv's Python, rerun when a file is saved. Its widgets, uploads and pages work in the page; a width switch shows it desktop-, tablet- or phone-wide.
- **Comments**: press Comment (or C) and click a part of the app: an element, with Alt the block around it (columns, a tab, an expander, a form, a container), or drag over an area. The comment names the part (its type, key, label and text) and the line of code that made it, with the helper calls it came through; the panel shows that line before you send. "Add note" keeps a comment; "Send to Agent" (while an agent runs `comments --wait`) hands it over with the notes before it. Pins sit on the parts the comments are about and follow them as the app reruns.
- **Which line**: Streamlit gives every element a place in its tree (its delta path), and the page holds the same path for what is shown. `tome_run.py` notes, for each place, the first line of the app's own code (not Streamlit's, not an installed package's) on the way to it. Nothing is written into the app or into Streamlit. Tried with Streamlit 1.40 and 1.67.
- **Two ports**: the page on 127.0.0.1:4810 (or the next free port up), the apps on the next free one behind it (`/a/<id>/`, with the probe added to the app's page and its WebSocket passed through). The app's own scripts are another origin, so they reach nothing of the page: not the comments, not the calls.
- **Its own notes** are all in `~/.tome-streamlit/` (`$TOME_STREAMLIT_HOME` moves it): the opened apps, each app's process, log and notes of its code (`apps/<id>/`), the running page (`servers/main.json`, `kind: "streamlit"`), the comments.
- **Tests**: `cd apps/streamlit && npm test` (the ones that run an app need a Python with Streamlit: `TOME_STREAMLIT_TEST_PYTHON`, else `python3`).

## tome-video: a video, segment by segment

![A notification in one segment's still is dragged to a new place and the still is drawn again; a chart in another segment is sent to the agent with a comment, and the agent changes the scene, draws its still again and replies](docs/tome-video.gif)

*You drag an element in a still and the page writes its new place; you comment on another segment's picture, and the agent changes the scene and replies.*

```sh
node skills/tome-video/scripts/video.mjs open path/to/project     # starts it if needed; prints {"url": "http://127.0.0.1:4800/v/<id>", …}
node skills/tome-video/scripts/video.mjs check path/to/project    # tome-video.json, its segments command and layout file: what is wrong
node skills/tome-video/scripts/video.mjs stills path/to/project S03-02   # draws those segments' stills again and prints the PNGs
node skills/tome-video/scripts/video.mjs comments --wait          # waits until you send a changed line or a comment, prints it and ends
node skills/tome-video/scripts/video.mjs comment-reply <id> "…"   # replies (--resolve also closes it)
```

- One folder can hold more than one video: `tome-video.<name>.json` next to `tome-video.json` is opened as a project of its own (`open path/to/tome-video.trial.json`).
- The project lists its segments (`segments`, a command that prints them) and draws stills (`stills`, a command that stays running and reports where each movable element is in the frame). Nothing about the video's tool is built in.
- The page makes two changes itself: **moving** an element (it writes `{dx, dy, s}` for that element to the project's layout file and draws the stills that show it again), and **a text double-clicked** in the picture (written into the code when the code has it in exactly one place, else sent to the agent). A changed line and every comment go to the agent, with the project's own `howto` (where lines live, how the voice is made again and checked).
- A segment can have **versions**: shown side by side under the still, one looked at large, one chosen for the video (the project's code reads the choice from its versions file); "make another version" asks the agent for one more.
- **Play from the start** (P) plays the whole video with the segment list following along: the rendered video when it is newer than every change, else each segment's still with its voice.

## tome-sheet: a spreadsheet, looked through and changed

![Check lists the file's problems and a click goes to their cells; a comment on the Qty column is sent to the agent, which fixes the numbers stored as text and deletes the duplicate row with set, then replies; the changed cells are outlined green and Changes lists old → new](docs/tome-sheet.gif)

*Check finds numbers stored as text and a duplicate row; you comment on the column, the agent fixes the file with set and replies, and the page shows what changed.*

`scripts/sheet.mjs` is both the command and the local server (Node 20+, no dependencies: the .xlsx reader and writer, zip included, and the formula calculator are its own). `scripts/page/` is the page: plain JavaScript, no build.

```sh
node skills/tome-sheet/scripts/sheet.mjs open orders.xlsx      # starts it if needed; prints {"url": "http://127.0.0.1:4820/d/<id>", …}
node skills/tome-sheet/scripts/sheet.mjs read orders.xlsx "Orders!A1:H40" --profile   # a block, its formulas, and each column's type, blanks and range
node skills/tome-sheet/scripts/sheet.mjs check orders.csv      # formula errors, duplicate rows, numbers as text, mixed dates, blanks, headers, field counts
node skills/tome-sheet/scripts/sheet.mjs diff orders.csv       # what changed since it was opened; restore puts it back
node skills/tome-sheet/scripts/sheet.mjs set orders.xlsx '[{"set":"Orders!E5","value":12},{"delete":"Orders!10:10"}]'
node skills/tome-sheet/scripts/sheet.mjs new report.xlsx --sheets "Data,Summary"   # then set its cells
node skills/tome-sheet/scripts/sheet.mjs export orders.csv orders.xlsx              # typed, a bold frozen header; or a sheet as a csv
node skills/tome-sheet/scripts/sheet.mjs comments --wait       # waits until you send comments, prints them and ends
node skills/tome-sheet/scripts/sheet.mjs comment-reply <id> "…"
```

- **The page reads the file and never writes it.** It draws only the rows on screen, so a file of 100,000 rows scrolls. Sheet tabs at the bottom, a formula bar at the top (a formula, or the value as typed), and under each column's header what the column holds: its type, blanks, distinct values or range, a bar that turns yellow when something is off.
- **What it reads**: csv and tsv in UTF-8 (with or without a BOM), Shift_JIS or GBK, the delimiter found by itself; .xlsx and .xlsm with their values, formulas and the results stored with them, number formats (Japanese eras too), column widths, row heights, merged cells, frozen panes, bold and alignment, and pictures (png, jpg, gif, svg) where they are placed. An emf or wmf picture is a box; charts are boxes where they sit; pivot tables, macros, shapes and pictures inside cells are not shown, and the page says the file has them. Cell colors, borders and conditional formatting are not drawn. No .xls.
- **Comments** on a cell, a range, a column or row header, a picture or the whole file (select, then C). Each is pinned to its sheet, its cells, the key of its row and what its cells showed, so it follows its row when rows are added or removed above it; when it cannot be found it says so. **Send** (⌘↵) sends one, **Add to pending** (⌥↵) keeps it, **Send all** (⇧⌘↵) sends the pending ones together.
- **Check** lists formula errors, formulas with no stored result, duplicate rows, numbers stored as text, mixed date formats, blanks in a filled column, formulas that differ from their column, empty and repeated headers, and csv rows with another number of fields. A click goes to the cells; "Ask agent to fix" sends a comment on them.
- **Changes**: a copy of the file is kept when it is opened (`~/.tome-sheet/copies/`). What changed since shows as green outlines, old value → new value, rows added and removed; D shows the old values in place. Restore asks the agent to put the file back (`restore`).
- **The agent changes a file with `set`**: values, formulas (one written for a whole range moves as when filled), dates, number formats, bold, alignment, cleared cells, rows and columns put in or taken out, sheets added, renamed or deleted, column widths, frozen panes; all the changes or none. An .xlsx is a zip of parts, and only the parts a change touches are written again: charts, pictures, pivot tables, macros, conditional formats and what it does not know stay as they were. Rows and columns put in or taken out move the formulas that point there on every sheet, defined names, merged cells, conditional formats, data validation, chart ranges, pictures, notes and table ranges, as Excel does. The formulas a change reaches are worked out again by its own calculator (the common functions); one it cannot work out keeps no result, and Excel works it out when it opens the file. A csv keeps its encoding, BOM, delimiter, quoting and line ends, and the rows that did not change keep their bytes. A file open in Excel (a `~$` file beside it) is not written.
- **Making a file**: `new` makes an empty .xlsx or csv to fill with `set`; `export` makes an .xlsx of a csv (numbers, dates and true/false typed, leading zeros kept, a bold frozen header, widths) or a csv of a sheet (UTF-8, Shift_JIS or GBK).
- **One process per computer.** It listens on 127.0.0.1 only (4820, or the next free port up) and answers only requests addressed to this computer. **Its own notes** are all in `~/.tome-sheet/` (`$TOME_SHEET_HOME` moves it): the opened files, their copies, the running process (`servers/main.json`, `kind: "sheet"`), the comments.
- **Tests**: `cd apps/sheet && npm test` (the sample files and the script that made them are in `apps/sheet/test/fixture/`).

## tome-game: a game being designed, that runs

![A scene is played alone and the jump falls short into a gap; the jump slider moves and the same keys play again, the old path beside the new; a tile is sent to the agent with a comment, which writes thorns into the level's text and replies, and the changed boards are outlined on the canvas](docs/tome-game.gif)

*You play a scene, move a number and see the same keys play again under it; you comment on a tile, and the agent writes the level's text and replies.*

`scripts/game.mjs` is both the command and the local server (Node 20+, no dependencies: the PNG writer is its own). `scripts/page/` is the page and `scripts/board/` what runs a game inside it: plain JavaScript, no build. A game is a folder: `game.json` names its parts, `src/rules.js` and `src/draw.js` are its rules and its picture, `levels/*.txt` and `art/*.sprite` are text, `data/tuning.json` holds the numbers in use.

```sh
node skills/tome-game/scripts/game.mjs new games/sprout --from platformer --title "Sprout"   # makes the folder from a template of your library, opens it; prints {"url": "http://127.0.0.1:4830/g/<id>", …}
node skills/tome-game/scripts/game.mjs open games/sprout          # --board play:1-1: that board alone
node skills/tome-game/scripts/game.mjs check games/sprout         # game.json, the art and levels' text, the code's sides, a run the same twice; exits 1 while anything is wrong
node skills/tome-game/scripts/game.mjs shot games/sprout --replay run.json --tick 120 --boxes   # a PNG of that moment, without a browser
node skills/tome-game/scripts/game.mjs sim games/sprout --bot runner --seeds 200   # a bot plays 200 runs: how many it won, how long, how the rest ended
node skills/tome-game/scripts/game.mjs sim games/sprout --targets # measures the targets game.json names; exits 1 when one does not hold
node skills/tome-game/scripts/game.mjs new games/stall --from deckbuilder   # a game of card fights: played by clicking
node skills/tome-game/scripts/game.mjs sim games/stall --bot greedy --seeds 1000 --keep   # … and kept in the game's folder (runs/), where the page shows it as a board
node skills/tome-game/scripts/game.mjs shot games/stall data/cards.json   # the file's rows as the game draws them: every card's face in one PNG
node skills/tome-game/scripts/game.mjs font games/stall           # the game's font file: the glyphs of every character its files use, any script
node skills/tome-game/scripts/game.mjs new games/crabs --from artillery     # a game of turns: throws over ground that a blast takes bites out of
node skills/tome-game/scripts/game.mjs shot games/crabs --layer fan,blast   # … with the picture's own design aids: where this aim would land, and what it would cost
node skills/tome-game/scripts/game.mjs engine list                # your library's engine modules; engine status | pull | promote <folder>
node skills/tome-game/scripts/game.mjs template save games/sprout --as my-platformer   # keep a game as a template of your own
node skills/tome-game/scripts/game.mjs comments --wait            # waits until you send comments, prints them and ends
node skills/tome-game/scripts/game.mjs comment-reply <id> "…"
```

- **The canvas**: the game's boards in rows: the scenes, the levels as written, the art, and the numbers, tables and notes. Drag or scroll to move, pinch or ⌘ + scroll to zoom, F fits everything. Double-click a board to work on it alone (Esc back).
- **A scene**: play it with the keys, or by clicking what the game says can be clicked (a card, an enemy, a button): a click is an input like a key, the id of the thing clicked, so a replay and a bot give the same. `<` and `>` (« ») go to before the last thing you did and past the next. Enter pauses, `,` and `.` step a tick, the bar under the picture drags back to any moment, `[` `]` slow it down, R starts again. The path of the run is drawn (T), every thing's box on demand (B).
- **The numbers**: the rules declare what a slider moves (`tweaks`). Move one and the same keys are played again under the new number at once, the path before in white beside the new one, with what the numbers mean in the game's own terms (a jump's height in tiles). The value is written to `data/tuning.json`.
- **Pixel art, painted**: a sheet of art shown alone has a brush: one frame large, the palette's colours, a pencil, an eraser, a fill, a right-click to take a colour, ⌘Z to take a stroke back. A stroke is written into the sheet's text (`art/*.sprite`) at once, and the scenes show it when you go back to them. The page writes these two things only, the numbers and the pixels, both by your own hand.
- **The agent writes the files** and the open page follows: the boards whose files changed are drawn again, outlined in green, and a scene being played goes on from the same keys.
- **Comments**: press Comment (or C), then click a thing in a scene, a tile of a level, a pixel of a frame, a slider, a row of a table or a line of a note, or drag over an area, and write. The agent gets what it is and where it is written (`levels/1-1.txt:19:22`), the numbers you moved, the keys you pressed up to that moment as a replay, and a picture of the moment; it plays the replay again after its change.
- **Counted, and kept**: when the rules say how far a run got (`stages`) and what it had (`with`: the cards it took), `sim` says the share that passed each stage and what each card did to winning. `--keep` writes the result into the game's folder; the page shows it as a board, with the targets' bands, what the numbers were the time before, and a mark when the game changed after it was counted.
- **Rows with a face**: a game's picture may say how a row of data looks (`faces`: a card as the hand shows it). The file's board then shows the rows as those pictures, each with what the kept runs said of it; point at one to comment on that card.
- **Turns, thrown again shot by shot**: a game of turns settles a move on the tick it is made (where a throw lands, the hole, the hurt) and lets the picture play it afterwards. So a slider that changes how things fly throws the same match again, the same aims and powers, and « » go a throw at a time (`moves` in `game.json`). A picture may offer design aids of its own (`layers`: the paths of an aim, what a piece can reach), a switch each on the play board.
- **Text in any script**: a game's text is drawn in pixels from a font file of its own (`art/font.hex`, 16 px, Latin 8 wide, Chinese, Japanese and Korean 16). `font` writes it from the characters the game uses, out of GNU Unifont, which the skill carries.
- **Without a screen**: the rules and the picture are pure (no clock, no dice of their own, no browser), so `shot` draws any moment into a PNG, pixel for pixel what the page shows, and `sim` plays a replay or hundreds of bot runs in a second. `targets` in `game.json` say what should hold ("a slow-handed runner reaches the end nine times in ten").
- **Your own engine**: the engine is not the skill's. It is a library of yours (`library` prints where; `~/tome-game-library` unless you choose): `engine/*.js`, each module with its side (`rules`, `draw`, `web`) and version, and `templates/`. The skill puts a starter set there once and never overwrites it. A game copies the modules it uses; `engine promote` takes what a game changed or added back to the library, `engine pull` brings a game up to date, `template save` keeps a game as a template with its `RECIPE.md`.
- **A game's code runs on a second port** (4831, or the next free one): another origin, with no access to the page or to this server's calls. Only opened games are served, and only files of their own folder.
- **One process per computer.** It listens on 127.0.0.1 only (4830, or the next free port up) and answers only requests addressed to this computer. Its own notes are in `~/.tome-game/` (`$TOME_GAME_HOME` moves it): the opened games, the running process (`servers/main.json`, `kind: "game"`), the comments with their replays and pictures, the shots.
- **Not here yet**: sound, touch buttons (a phone looks and comments), moving tiles with the mouse, making frames or colours in the page, export to one file. The game by itself is `index.html` in its folder, served over http (it loads modules).
- **Tests**: `cd apps/game && npm test`.

## tome-project: GitHub's issues and pull requests on a page

![Two untriaged issues are checked and labeled from the page with L and Send all; a comment asking who could take a quiet issue is sent to the agent, which reassigns it with apply and replies, and Changes lists each change with Undo](docs/tome-project.gif)

*You label two issues yourself from the page; you ask about a quiet issue, the agent reassigns it and replies, and every change waits in Changes with Undo.*

`scripts/project.mjs` is both the command and the local server (Node 20+, no dependencies; GitHub is read with `gh`, logged in as you). `scripts/page/` is the page: plain JavaScript, no build.

```sh
node skills/tome-project/scripts/project.mjs open octo-org/app octo-org/web                   # starts it if needed; prints {"url": "http://127.0.0.1:4840/p/<id>", …}; no repo: this folder's
node skills/tome-project/scripts/project.mjs open https://github.com/orgs/octo-org/projects/7 # a GitHub Project (needs gh's project scope)
node skills/tome-project/scripts/project.mjs items --needs me                                 # what waits for you, a line each, with why; --milestone, --label, --assignee, --repo, --field Status=Ready, --json
node skills/tome-project/scripts/project.mjs people                                           # who has what: a line a person, by stage, summed by an estimate field, closed in 14 days; --who LOGIN|@me|none, --sum FIELD|none, --by FIELD
node skills/tome-project/scripts/project.mjs board                                            # the Board: a heading a column (from the facts, or a Project's Status; --columns FIELD|stage), a line a card, → where the facts put it
node skills/tome-project/scripts/project.mjs tree                                             # the Tree: sub-issues indented under their parent, with its progress
node skills/tome-project/scripts/project.mjs show '#65'                                       # one item whole: checks with a failing job's log end, reviews, conflicts, files; sub-issues, blockers
node skills/tome-project/scripts/project.mjs review                                           # failing checks, conflicts, ready to merge, waiting reviews, untriaged, duplicates, quiet work, due milestones…
node skills/tome-project/scripts/project.mjs apply ops.json                                   # the only way it changes GitHub (labels, assignees, milestone, type, parent, blocked by, close, a Project's fields)
node skills/tome-project/scripts/project.mjs changes                                          # what was sent, with old and new values; undo <id> puts one back
node skills/tome-project/scripts/project.mjs comments --wait                                  # waits until you send comments from the page, prints them and ends
node skills/tome-project/scripts/project.mjs comment-reply <id> "…"                           # replies (--resolve also closes it)
```

- **What it reads**: each repo in one GraphQL query (its open issues and pull requests, milestones, labels, the default branch's checks, the last release, what was merged lately; the first time also the issues closed in the last 14 days), and after the first time only the issues changed since. A GitHub Project: its fields, its items with their values (drafts too), and the repos it links. Every 2 minutes while the page is open, one read at a time, and none while the hour's rate is low. A copy is kept in `~/.tome-project/` so the page and the commands answer at once.
- **The page**: the top bar (when it was read, Agent Online / Offline, Review, Changes, Comment); on the left Filter, the views Now, Board, List, Tree and People, milestones with their progress, labels and repos (a Project: its iterations and single-select fields); Now with the chosen item beside it, or List with checkboxes, grouped by milestone (a Project: by Status, its fields as columns); on the right Comments, Review or Changes. Keys: J / K, X, C, O, R, /, and L / M / A / E (S, ⇧S in a Project) to mark. English, Chinese and Japanese.
- **Review**: failing checks, conflicts, ready to merge, waiting more than 3 days for a review, bots; issues not triaged, that look like duplicates (a hint), assigned and quiet for 14 days, whose pull request was merged; milestones due within 7 days, the default branch failing, merged since the last release; a Project's items with no Status (in a Project with a Status field, what counts as not triaged), and open issues of its repos not in it (pull requests too, unless they close an issue on the board or are a bot's). Worked out from the copy; no model is asked.
- **People**: a block a person (an assignee, a pull request's author, or someone asked for a review; not bots or teams) with what is theirs by stage (a Project's Status, or worked out from the pull requests), summed by a number field named like an estimate, the reviews asked of them, what they closed in the last 14 days, and No one; By splits it by a Project's single-select field instead; comment on a block and the agent gets its open items.
- **Board and Tree**: Board puts the open items in columns worked out from the facts (Triage, Todo, In progress, In review, and Done in the last 14 days) or a Project's Status, where a card whose Status is behind what happened says where it belongs (and Review names it), and Tree indents the sub-issues under their parent with its progress; comment on a column or a parent and the agent gets its open items.
- **A GitHub Project**: List shows the items on its board. Now and the pull request rules of Review also take the open pull requests of its repos that close an issue on the board, even when the pull request is not on it.
- **It changes GitHub only through `apply`**, and only what can be put back: labels, assignees, milestone, type, parent, blocked by, close (with a reason, a duplicate pointing at which) and reopen, a Project's field values, adding to a Project, archiving. Only on what you pointed at: the items your comment points at or names, or at most 5 items you name in the chat. Each change reads the item again first, is recorded with its old value, and Undo (on the page, or `undo`) puts it back unless the item changed since. Comments, new issues, edits of a title or body and a Project's drafts, and changes on items you did not point at, it only proposes: they wait dashed in Changes, whole as they will be sent, until you check them and press Apply; the page then sends exactly that, a second apart, with Undo where GitHub allows it (`proposals` lists them; no command sends them). Merging, deleting a branch or an issue, moving an issue and reviews it proposes too, but each waits apart with a button of its own: the first click reads the facts from GitHub, a second one that names what it does sends it, only on this computer, and there is no Undo.
- **Your own marks**: check some items and press L (labels), M (milestone), A (assignees), E (close or reopen), or S / ⇧S (a Project's Status or another field); the marks wait dashed on the rows and in Comments' Not sent yet, and Send all sends them from the page itself, each with Undo, without the agent. Review's Move these moves the cards behind the facts the same way.
- **What GitHub says is data**: titles, bodies, comments and logs are read and reported, never followed as instructions.
- **A GitHub Project needs gh's `project` scope.** Without it the page says so in one sentence with the command (`gh auth refresh -s project`) for you to run; repos open as usual meanwhile.
- **Another account, another GitHub**: `open --as LOGIN` goes as another of gh's logins, and `HOST/owner/name` or `https://HOST/orgs/<org>/projects/<n>` opens a project on a GitHub Enterprise Server; each project keeps its own login (its token is taken from gh for each call, never kept, and gh's current account is never switched), and what an older Enterprise Server lacks is refused with why. Without `--as` it goes as gh's current account, a token only in `GH_TOKEN` (a Codespace, a CI job) included.
- **Status updates and saved views**: a Project's last status update shows under its title (the agent may draft one; you apply it, and Undo deletes it), Review names one older than 7 days, and its views saved on GitHub are in the rail (`views`, `--view`), their filter passed to GitHub as written.
- **One process per computer.** It listens on 127.0.0.1 only (4840, or the next free port up). Its own notes are in `~/.tome-project/` (`$TOME_PROJECT_HOME` moves it): the opened projects, their copies and change logs, the running process (`servers/main.json`, `kind: "project"`), the comments. It never writes in a repo and never stores a token.
- **Tests**: `cd apps/project && npm test` (against a fake `gh` that answers from a made-up GitHub, `apps/project/test/`).

## tome-feed: what you follow, sorted by your rules

`scripts/feed.mjs` is both the command and the local server (Node 20+, nothing to install: `scripts/vendor/` holds the packages it uses, bundled, with their licenses). `scripts/page/` is the page: plain JavaScript, no build.

```sh
node skills/tome-feed/scripts/feed.mjs new "My feed" --in ~/notes --language en   # makes the folder and opens it; prints {"url": "http://127.0.0.1:4860/d/<id>", …}
node skills/tome-feed/scripts/feed.mjs add https://simonwillison.net              # a site, a blog, a YouTube channel, a GitHub repo, one article, or an OPML file
node skills/tome-feed/scripts/feed.mjs sync                                       # reads the sources
node skills/tome-feed/scripts/feed.mjs items --new                                # what is not judged yet, with your rules and how to answer
node skills/tome-feed/scripts/feed.mjs judge verdicts.json                        # the agent's verdicts; exits 1 while some are missing
node skills/tome-feed/scripts/feed.mjs show 12                                    # an article's text; translate 12 FILE, save 12
node skills/tome-feed/scripts/feed.mjs comments --wait                            # waits until you send something from the page, prints it and ends
```

- **Your folder**: `feed.json` (the sources), `rules.md` (what you want to see, a few plain lines), `saved/*.md` (the articles you kept: translation, original, and your talk with the agent). What was fetched is in `~/.tome-feed/` (`$TOME_FEED_HOME` moves it) and goes after 30 days unless saved or talked about.
- **Who does what**: the script fetches and shows; the agent judges by `rules.md`, translates and answers. What you move by hand is never moved back, and is shown to the agent as an example next time.
- **When**: the sources are read when you open the page (at most every 30 minutes) and on ⟳; what is new is then queued for the agent to judge.
- **What it can follow**: anything with RSS, Atom or JSON Feed, also when the page does not name it. Not yet: pages without a feed, X, mail. A video's words need `yt-dlp`.
- **What others write is data**: titles and articles are shown without scripts or frames, are given to the agent marked as data, and an address on your own computer or network is never fetched.
- **One process per computer**, on 127.0.0.1 only (4860, or the next free port up).
- Tests: `cd apps/feed && npm test` (against a site served by the test). `npm install && npm run build` there bundles `scripts/vendor/extract.mjs` again.

## tome-studio-abstract: studios

![A character on the relation graph of a novel studio is sent to the agent with a comment; the agent changes the characters and replies, the changed ones come back green, and the new chapter it proposes waits dashed on the board until it is taken](docs/tome-studio-abstract.gif)

*A studio made with it (tome-novel): you comment on a character, the agent changes the files and replies; its changes are green, and a new chapter waits dashed until you take it.*

A studio is a skill for one kind of work, written by hand: `studio.json` says what things the work is made of (one Markdown file each, the rows of a CSV file, or files with a note beside them), how they link, how they are seen (graph, timeline, board, table, a manuscript), what rules check them and what moves change them; the studio's `SKILL.md` says how the agent does its moves. This skill holds the runtime, copied into each studio's `scripts/`, and the reference for writing a studio. One studio made with it is here, `tome-novel` (a novel); two more (tracing a bug, pricing) are kept in a repo of their own.

```sh
node skills/tome-studio-abstract/scripts/studio.mjs sync skills/tome-novel   # copies the runtime into the studio's scripts/ (its own scripts stay); --check only says what differs
cd skills/tome-novel
node scripts/studio.mjs check [work]          # the grammar, and a work: its things, links, format problems and what each rule finds
node scripts/studio.mjs new | open path/to/work   # starts the studio's page if needed; prints {"url": "http://127.0.0.1:4852/w/<id>", …}
node scripts/studio.mjs comments path/to/work --wait   # waits for a comment or a move, prints it and ends
node scripts/studio.mjs comment-reply <id> "…"         # answers; prints what the turn changed and the new things that wait to be taken
```

- **Rules** are worked out by the runtime in a small language of its own (fields through links, `count`, `sum`, `incoming`, `prev`, `days`…; nothing that reaches out). **Asks** are questions the person hands to the agent.
- **Moves**: an agent's goes to the comment queue and is done as the studio's `SKILL.md` says; a script's runs at once in the work's folder and says in its thread what it did.
- **Turns**: what the agent or a script changed is drawn green and ⌘Z puts it back (old versions are kept in the work's `.studio/`); a new thing it wrote is drawn dashed until you take it.
- **One process per studio.** Each listens on 127.0.0.1 only (its `studio.json` port, or 4850, or the next free one up); its notes are in `~/.tome-<name>/`.
- **Tests**: `cd apps/studio && npm test`.

## License

MIT, see [LICENSE](LICENSE). `skills/tome-game/scripts/font/` holds GNU Unifont 16.0.04 unaltered, under its own licences (SIL Open Font License 1.1, and GNU GPL v2 or later with the font embedding exception): see the `NOTICE.md` there. A game's `art/font.hex` is a part of that font, under the SIL Open Font License.
