---
name: tome-studio-abstract
description: >-
  Make or change a studio: a skill whose work is a folder of things (one Markdown file each, the rows of a
  CSV table, or files with a note beside them), described by a studio.json of kinds of things, links, views
  (graph, timeline, board, table, doc), checks (rules worked out here, or questions for the agent) and moves
  (the agent's, done as the studio's SKILL.md says, or a script's, run at once), and opened by a runtime that
  is copied into the studio: a local page where the person points at a thing, a link, a field or a passage
  and comments, and the agent's or a script's changes come back green and undoable, its new things dashed
  until taken. Use when the user asks to make a studio, a tool of this kind for some work (a novel, tracing
  a bug, pricing…), to change a studio's studio.json, to copy the runtime into a studio again, 做一个
  studio, 改 studio 的语法, スタジオを作る, or names tome-studio-abstract. Not for using a studio that is
  made (its own skill, such as tome-novel), and not for a design (tome-design) or a pipeline (tome-pipeline).
---

# tome-studio-abstract

A **studio** is a skill for one kind of work. Its folder holds:

- `studio.json`: the grammar (what things there are, how they link, how they are seen, checked and changed).
- `SKILL.md`: when an agent uses the studio, and a section `## 动作：<id>` for each move the agent does.
- `scripts/`: this runtime, copied (`studio.mjs`, `model.mjs`, `expr.mjs`, `work.mjs`, `page-server.mjs`, `page/`), and the studio's own scripts for its script moves.
- `template/` (if any): what a new work starts with. `samples/`: works to look at.

A **work** is a folder anywhere (a novel, a bug, a set of prices). Nothing of the studio is in it but `.studio/` (comments, turns, old versions of files).

This is step ①: studios written by hand. Making a studio from a description is not here yet.

## The calls

All from the studio's folder, with its copy of the runtime:

```bash
node scripts/studio.mjs check                       # the grammar: {ok, problems: ["views[2] (阵营板).by: …"]}
node scripts/studio.mjs check <work>                # and a work: things by kind, links, format problems, what each rule finds
node scripts/studio.mjs new <folder>                # a new work (a folder per kind, template/), opened
node scripts/studio.mjs open [<work>]               # starts the page if needed; prints {url, …}; no work: the list of works
node scripts/studio.mjs list | close <work> | status | stop | share [--off]
node scripts/studio.mjs comments <work> --wait      # waits for the person's comment or move; prints one ({also}: the rest sent with it)
node scripts/studio.mjs comment-status <id> "…"     # while you work on one you took: what you do now, in a line; prints what the person added meanwhile (added)
node scripts/studio.mjs comment-reply <id> "…"      # answers it; prints what the turn changed and the new things that wait (--resolve also closes it)
node scripts/studio.mjs comment-resolve <id> [--reopen]
```

From this skill's folder, the runtime itself:

```bash
node skills/tome-studio-abstract/scripts/studio.mjs sync <studio folder>          # copies the runtime into <studio>/scripts/ (its own scripts stay)
node skills/tome-studio-abstract/scripts/studio.mjs sync <studio folder> --check  # only says which files differ
```

`scripts/.runtime.json` lists the files that are the runtime's; never edit them in a studio, edit them here and sync. Each studio is its own process and page: its home is `~/.tome-<name without tome->` (`$TOME_<NAME>_HOME` moves it), its port is `studio.json`'s `port` (or 4850), the next free one up if taken.

## studio.json

```json
{
  "name": "tome-bugtrace",
  "title": "bug 溯源",
  "description": "…",
  "port": 4851,
  "things": {
    "假设": { "folder": "假设", "fields": { "状态": ["待查", "否定", "确认"], "时间": "time", "解释": "→现象[]" } },
    "证据": { "folder": "证据", "fields": { "出处": "text", "支持": "→假设[]", "否定": "→假设[]" } },
    "日价格": { "table": "data/daily.csv", "key": ["sku", "date"], "fields": { "sku": "→商品", "date": "date", "price": "number" } },
    "截图": { "files": "media", "match": "*.png", "fields": { "说明": "text" } }
  },
  "links": [{ "id": "支持", "from": "证据", "field": "支持", "to": "假设", "style": "good" }],
  "views": [{ "id": "溯源链", "type": "graph", "things": ["现象", "假设", "证据"] }],
  "checks": [{ "id": "没连上的证据", "each": "证据", "rule": "empty(支持) and empty(否定)", "say": "证据「{name}」没连到任何假设" }],
  "moves": [{ "id": "提下一个假设", "say": "…" }, { "id": "跑模拟", "run": "scripts/simulate.mjs", "on": "实验" }],
  "outputs": [{ "id": "报告", "file": "报告.md" }]
}
```

**Things**: each kind has exactly one source.
- `folder`: one Markdown file per thing; frontmatter is its fields, the rest its body. Its name is the file's name; `title` names a field to show instead; `sort` a field to order by.
- `table`: the rows of a CSV file (`*` in the path: several files, as `data/sim/*.csv`); `key`: the columns that name a row. A row's id is `<file>#<key values joined by " · ">`.
- `files`: the files in a folder (`match`: which ones, `"*.png"`); a Markdown file of the same name beside one is its note (fields and body).

**Field types**: `text`, `number`, `date`, `time`, `bool`, `list`, `["a", "b"]` (one of), `"→Kind"` (a link to one), `"→Kind[]"` (to several). A link is written `"[[name]]"`, with words after it as the link's label: `"[[沈砚]] 师兄"`; in a CSV cell the bare name is enough.

**Links** (`links`): names a link field for the views and the rules: `id`, `from`, `field`, `to`, `directed` (default true), `style` (`good`, `bad`, `dashed`, `plain`), `label`. A link field not listed is still drawn.

**Views**: `id`, `type`, `things` (kinds), and by type:
- `graph`: `links` (which ones); colored by `color`, else the kind.
- `timeline`: `at` (a date, time or number field; `"章节.序号"` reads it through a link), `lanes` (`"kind"` or a field), `links`, `spans` (kinds drawn as bars below the lanes, each in a lane of its own: `{ "things": "伏笔", "from": "埋.序号", "to": "收.序号", "open": "未收" }`; a thing whose `to` is empty runs to the last time, dashed, with the `open` word).
- `board`: `by` (a field of options: its columns), `show` (fields on the cards).
- `table`: one kind, `columns`.
- `doc`: the things one after another as a manuscript (fields, then body), by the kind's `sort`.

Any view may have `color` (a field to color by), `show` (fields on a card or a box) and `columns` (a table's); `check` says when one names a field the view's kinds lack.

**Checks**: `rule` is worked out here for `each` thing of a kind, and `say` is what the page says for each it finds (`{…}` holds an expression); `level`: `warn` or `bad`. `ask` is a question handed to the agent when the person presses the button: the agent answers it in the thread.

**The rule language**: numbers, `"text"`, `true`, `false`, `null`; fields by name, through links with `.` (`sku.成本`, `实验.规则.下限毛利`); `+ - * /`, `== != < <= > >=`, `and or not`; functions:
`empty(x)`, `count(Kind[, cond])` or `count(list)`, `sum(Kind|list, expr[, cond])`, `max(…)`, `min(…)`, `incoming(Kind.field)` (the things of that kind whose field points here), `prev(field)` (on a table's row: the value on the row before it with the same first key column, by the rest of the key, as yesterday's price of the same sku; null elsewhere), `abs(x)`, `len(x)`, `days(a[, b])` (from a to b, or to now), `contains(list|text, x)`. Nothing else: no calls out, no indexing. `check` names every field a rule reads that its kind does not have.

**Moves**: `id`, `say` (the button's hint), `on` (a kind: the move is done on the thing the person points at). Without `run` it is the agent's: it goes to the comment queue, and the agent does it as `SKILL.md`'s `## 动作：<id>` says (check fails while a section is missing). With `run` (a script in the studio's folder: `.mjs`, `.js`, `.py`, `.sh` or a program; `args`, `timeout` in seconds) the runtime runs it at once in the work's folder, with `STUDIO_DIR`, `STUDIO_WORK`, `STUDIO_MOVE` and, with `on`, `STUDIO_THING`, `STUDIO_THING_KIND`, `STUDIO_THING_NAME`, `STUDIO_THING_FILE`, `STUDIO_THING_FIELDS` (JSON); what it prints is said in its thread. A script may import `./model.mjs` to read the work as the page does (`loadGrammar`, `readThings`, `readLink`).

**Outputs**: files a work makes (a report, a manuscript): the page lists them and opens them.

## Turns: what the agent or a script changed

A turn starts when the agent takes comments (`comments --wait`) or a script starts, and ends at `comment-reply` or when the script ends. Then:

- A file that changed is a change: the page draws it green (the changed passages of a body too), and ⌘Z or 撤销 puts the turn back (old versions are kept in `.studio/blobs/`). A file changed again since is left as it is.
- A new file that is a thing (in a kind's folder, a table's path) is a proposal: it moves to `.studio/proposals/<turn>/` and is drawn dashed, its rule findings marked as not taken yet, until the person takes it (收下) or drops it (不要).
- Turns that overlap (a script runs while the agent works) keep their changes apart.

So the agent writes new things as new files and changes old ones in place, and never needs to ask first: the person sees what it did and takes or undoes it.

While it works on a comment it took, the agent says what it does now with `comment-status <id> "<line>"` ("reading 人物/林雪.md", "rewriting 年龄"): one when it starts on a comment and one at each step that takes a while. The page shows the lines in the comment, the thing it is about outlined in purple, and "Agent working · done/total" at the top, so the person watches the work. It prints `added`: words the person wrote to that comment meanwhile (they stay with the work, not queued again); take them in. A `comment-reply` is refused once while there are such words not yet seen (they are in the error): take them in, then reply again. Each thread an agent reads carries `steps`, the lines said this round.

## The page

The rail: views (keys 1–9), kinds (a table of each), outputs, other works. The stage: the view. Below it, the thing in hand: its fields (a field's name points at that field), what links to it, its body (select a passage to point at it), what the rules found on it. The panel: moves (those with `on` are enabled when a thing of that kind is in hand), checks, comments, and the box: what it points at (a thing, a field, a link between two things, a passage, or the whole work). ⌥↵ keeps a comment, ⌘↵ sends it; kept ones go together with 全部发送. C writes next to what is pointed at, in a bubble beside it (when the view shows it; else in the box); pointing at the next place then keeps the words in hand pending and moves the bubble there; Esc closes it. A comment opened from the panel shows in a bubble beside its place too, with the agent's steps and a box to reply, or to add a word while the agent works.

## What is not here

- A studio made from a description (step ②), charts, embedding one view in another, moving cards on a board by dragging, editing a field in the page.
- A database or a remote source: things are files in the work.
- Running a script move on a schedule.

## Files this skill touches

The studio's folder (`studio.json`, `SKILL.md`, `scripts/` when syncing), the works the person opens (their files, and `.studio/` in each), and the studio's home (`~/.tome-<name>/`: the list of works, the running process).
