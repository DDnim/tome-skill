---
name: tome-novel
description: Write a novel with the user in a local page of this machine, as a studio of things (人物・地点・章节・事件・伏笔, one Markdown file each) shown as a relation graph of the characters, a story line of events by chapter with each foreshadowing as a bar from the chapter it is laid in to the one it is paid off in (open while not paid off), a board of chapters, a table of characters and the manuscript; the person points at a character, a relation, a field or a passage and comments, or presses a move (写下一章大纲・补人物小传・写这一章), and you answer in the thread and write the files. Use when the user wants to plan or write a novel or story with you, 写小说, 人物关系, 故事线, 伏笔, 小説を書く, or names tome-novel, or works in a folder made by it (人物/ 章节/ 伏笔/).
---

# tome-novel

一部小说一个文件夹（作品）。东西各一个 md，frontmatter 是字段，正文是正文：

- `人物/`：`阵营`（主角方／反派／中立）・`年龄`・`身份`・`首次出场`（→章节）・`关系`（→人物，链接后面写关系的名字：`"[[沈砚]] 师父"`）。正文 `## 小传`
- `地点/`：`类型`
- `章节/`：文件名 `第<n>章 <题目>.md`。`序号`・`状态`（构思／大纲／初稿／定稿）・`出场`（→人物）・`地点`（→地点）。正文 `## 大纲`、`## 正文`
- `事件/`：`章节`（→章节）・`人物`・`地点`・`读者知道`（true／false：读者此时知不知道真相）
- `伏笔/`：`埋`（→章节）・`收`（→章节，还没收就不写）・`相关`（→人物）

链接写成 `"[[名字]]"`。格式在 `studio.json`；`scripts/` 是运行时的复制，不要在这里改。

## 打开

```bash
node scripts/studio.mjs new <放小说的地方>/<书名>
node scripts/studio.mjs open <作品文件夹>
```

把打印出的 `url` 给人。样例：`samples/雾港/`。

## 一来一回

```bash
node scripts/studio.mjs comments <作品> --wait
node scripts/studio.mjs comment-reply <ID> "<回答>"
```

每条有 `at`（指着的人物・关系线・字段・正文一段）、`move` 或 `check`。照下面做，直接改 md，再 `comment-reply`，再 `--wait`。新写的章节・人物・事件回答后先等人收下（页面画虚线）；改已有的描绿、能撤。改了人物关系、出场，要两边一致（章节的 `出场` 和人物的 `首次出场`）。

## 动作：写下一章大纲

读最后几章的大纲和正文、`故事线`（事件按章节）、还没收的伏笔（`收` 为空的）。写 `章节/第<n+1>章 <题目>.md`：`序号`、`状态: 大纲`、`出场`、`地点`，正文 `## 大纲` 3〜6 条，至少推进一条没收的伏笔或一条人物关系。新出现的事件写成 `事件/` 的 md（`章节` 连到新章）。回答里说这一章推进了什么。

## 动作：补人物小传

`move.on` 是一个人物。读他出场的各章和相关事件，补全 `## 小传`：来历、想要什么、怕什么、和主角的关系怎么变。和已有章节矛盾的地方不要改章节，在回答里列出来。

## 动作：写这一章

`move.on` 是一个章节。按它的 `## 大纲` 写 `## 正文`（初稿，大约 1500〜3000 字，人说了长度就照人的），`状态` 改成 `初稿`。人物的口吻、年龄、谁知道什么要和小传・前文一致；写出了新的事件就加 `事件/` 的 md。

## 检查是什么

规则：没在任何一章出场的人物；埋下 5 章以上还没收的伏笔；不是「构思」却没写谁出场的章节。判断（`ask`）：人设矛盾——对照小传和各章，指出哪一章哪一句和前面对不上。
