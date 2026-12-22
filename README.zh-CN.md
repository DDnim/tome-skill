# tome-skill

[English](README.md) · 简体中文 · [日本語](README.ja.md)

Agent Tome 的 skill。每个 skill 是 `skills/<名字>/`：`SKILL.md` 告诉 agent 怎么用，`scripts/` 是它跑的命令。skill 不在 Agent Tome 的应用里，也不在 `tomed` 里，不装 Agent Tome 也能单独用。每个 skill 的 `status` 说页面在不在跑、在哪里；`share` 让手机也能通过 Tailscale 打开页面（只有 tailnet 里的设备，用带钥匙的链接；在那之前不开，`share --off` 关掉）。

| skill | 做什么 |
| --- | --- |
| `tome-board` | 画板（Excalidraw）：在浏览器里和 agent 一起画，文件存在 Obsidian 卡片库里 |
| `tome-md` | Markdown：在浏览器里看渲染好的文档，选中一段评论或提问，agent 在评论下面回答、改文件 |
| `tome-design` | 设计稿：画板写成普通的 HTML，在浏览器里的画布上并排看；点一个元素或框一块区域评论，agent 改文件、在评论下面回答 |
| `tome-slides` | 幻灯片：一页一个普通的 HTML 文件，在浏览器里看幻灯片和演讲备注；全屏演示、演讲者视图、存成 PDF 或 PowerPoint；点一个元素或框一块区域评论，agent 改文件、在评论下面回答 |
| `tome-pipeline` | 流水线：一个文件夹里的几步（脚本、给 agent 的提示词、问人的问题），每步写明需要什么、产出什么；定时或手动跑，输入没变的步骤直接用上次的结果，失败或等人的那次运行能接着跑；页面上按状态给每一步上色，看每步的日志和产出；对一步写评论，agent 改好重跑并回复 |
| `tome-etl` | 把 dbt 项目看成一张图：模型、来源、seed、snapshot 按谁读谁排开，点一个模型看它的 SQL、列、测试和最近的结果；还没写的模型是计划，画成虚线，由 agent 生成文件；检视会指出缺测试、缺主键测试、缺说明的模型；对模型或某一列评论，agent 改 SQL 和 YAML 并回复 |
| `tome-streamlit` | 在浏览器里用 Streamlit 应用：照常操作，指着一个元素、它外面那一块或拖出一块区域评论；评论带着画出那部分的代码行，agent 改代码并回复，应用马上重跑 |
| `tome-sheet` | 在浏览器里看表格（.csv・.tsv・.xlsx）：数值按 Excel 的格式显示，公式带着文件里存的结果，图片在原来的位置，每列表头下面显示类型和空格；Check 列出数据的问题，Changes 显示打开以后 agent 改了什么；对格子、范围、列、行、图片或整个文件评论，agent 回答并改文件（值、公式、格式、行、列、sheet；.xlsx 的图表和图片都留着），或者新做一份 |
| `tome-game` | 设计中的游戏，一个能跑的文件夹：规则和画面是代码，像素图和关卡是文字，数值在一个文件里。在浏览器里玩一个场景、暂停、往回拖，拖滑块就用同样的操作在新数值下重跑一遍，指着一个东西、一格、一个像素或一个数值评论；agent 改文件并回复，自己也能不开画面去看、去数（任意一刻的图、bot 跑几百局）。游戏从模板开始，用你自己库里的引擎模块搭 |
| `tome-video` | 按段落看一个视频工程：每段的台词、配音和画面静帧；直接拖动画面里的元素（马上写进工程的位置文件），改台词后由 agent 重新生成配音，或者在画面上评论、agent 改代码并回复 |
| `tome-project` | 几个 repo 或一个 GitHub Project 的 issue 和 PR：Now 按原因列出等你处理的（请你 review 的、要处理的 PR、可以合并的、没分类的、没动静的、bot 的），List 一行一条、可勾选、按里程碑或 Status 分组，点开一条看全部（失败的检查带日志、review、冲突、文件）；Review 列出项目的问题；指着条目、一组或其中一部分评论，agent 回答，并只在你指的条目上改标签、负责人、里程碑或 Project 的字段，每一处都能撤销；评论、新 issue 和改写它只以虚线提案，由你来发 |
| `tome-feed` | 你关注的博客、新闻站、YouTube 频道和 release，由 agent 按你写的规则分好：值得读（同一件事并在一起）、看一句就够、丢掉的，每条都有理由。点开一篇，需要时翻译，选中一段就能问；要留的文章存成你自己文件夹里的 Markdown |
| `tome-studio-abstract` | studio 的运行时：一个 studio 是为一类工作（写小说、bug 溯源、定价…）做的 skill，在 `studio.json` 里写有哪些东西、怎么连、怎么看（关系图、时间线、看板、表、稿子）、怎么检查、有哪些动作；复制进 studio 的运行时在浏览器里打开一个作品，指着东西、连线、字段或一段正文评论，按一下由 agent 或脚本来做的动作，改了的地方描绿、能撤，新写的东西画虚线、等你收下 |
| `tome-novel` | 和 agent 一起写小说的 studio：人物・地点・章节・事件・伏笔各一个 Markdown 文件，看成人物关系图、按章节排的故事线、章节板、人物表和稿子；指着一个人物、一条关系或一段正文评论，或按一个动作（写下一章大纲・补人物小传・写这一章），agent 写文件并回复。规则会找出没出场的人物和埋了太久没收的伏笔。样例小说在 `samples/` |

## 安装

把 skill 的文件夹链接到 agent 放 skill 的地方（Claude Code 是 `~/.claude/skills/`）：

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

`tome-md`、`tome-design`、`tome-slides`、`tome-pipeline`、`tome-etl`、`tome-streamlit`、`tome-video`、`tome-sheet`、`tome-game`、`tome-project`、`tome-feed`、`tome-studio-abstract` 和 `tome-novel` 不用构建，链接上就能用（`tome-streamlit` 需要装了 Streamlit 的 Python 来跑应用）。`tome-board` 的页面要先构建一次（Node 20+）：

```sh
cd apps/board && npm ci --ignore-scripts && node build.mjs
```

## tome-board：画板

![在画板上框选一块区域写评论发给 agent，agent 改图并回复](docs/tome-board.gif)

*框选一块区域写评论，agent 改图并在评论下面回复。（演示画面是英文界面，页面会跟随浏览器的语言。）*

和 claude slides・claude design 同一种做法：`scripts/board.mjs` 是命令和本机服务（Node 20+，没有依赖），`scripts/editor/` 是页面（从 `apps/board` 构建，不进 git）。agent 跑 `open` 拿到地址交给人。

```sh
node skills/tome-board/scripts/board.mjs open          # 没在跑就启动，打印 {"url": "http://127.0.0.1:4740/", …}：画板库
node skills/tome-board/scripts/board.mjs open 流程图    # 这张画板的地址、文件、png；没有这张就给出页面上问要不要创建的地址
node skills/tome-board/scripts/board.mjs new 流程图     # 新建一张空的，并给出挂到卡片上的两行
node skills/tome-board/scripts/board.mjs list
node skills/tome-board/scripts/board.mjs stop
node skills/tome-board/scripts/board.mjs comments --wait        # 等人在页面上把评论发给 agent，打印那条评论后结束
node skills/tome-board/scripts/board.mjs comment-reply <id> "…"  # 回复（--resolve 同时关掉）；comment-resolve <id> 只关掉
```

- 卡片库：`--vault`，没给就按 `$TOME_BOARD_VAULT`、Agent Tome 设的卡片库（home 的 `config.json`）、当前文件夹往上找到的 Obsidian 库的顺序找。
- 文件：卡片库的 `Excalidraw/`（Obsidian 的 Excalidraw 插件设了别的文件夹就跟它走）里的 `<名字>.excalidraw.md`，和插件同一种格式，两边都能开。停笔 0.8 秒自动保存，同时在旁边写一张整张图的 `<名字>.png`（给 agent 看的）。
- agent 直接改 `.excalidraw.md` 里 ```json 的 elements，开着的页面马上换新，改过的元素描绿框（右上角「外部改了 N 处」点掉），⌘Z 能撤回；页面随后按自己的格式重写一遍并更新 png。
- 区域评论：页面右上角「评论」。先选中图形再点，或者点了之后拖一块区域・点一个图形，写要怎么改或提问。有 agent 在跑 `comments --wait` 时按钮是「发给 Agent」，那条评论（文字、区域、里面的图形、图形的截图）交给它；没有就只保存，agent 用 `comments` 读。agent 的回复显示在评论下面。评论不放在卡片库里，在 `~/.tome-board/comments/`。
- 画板库（`/`）：最近改过的在前，按名字搜，「新画板」。菜单（☰）里有「全部画板」「复制图片路径」「复制文件路径」。
- 一个卡片库一个进程，管这个库的全部画板。只听 127.0.0.1（默认 4740，被占就往上找）。只接受发给这台机器（`127.0.0.1`・`localhost`，端口不限：容器转发出来的端口可能不一样）的请求，别的网站的页面读不到也写不了；只碰画板文件夹里的 `.excalidraw.md`・`.excalidraw`・`.png`，写入是原子的、带 rev。
- 在跑的进程记在 `~/.tome-board/servers/<id>.json`（`$TOME_BOARD_HOME` 可以换地方）：`pid`・`url`・`port`・`root`・`kind: "board"`・`startedAt`，和 claude slides・design 写在各自文件夹里的 `.artifact-server.json` 同样的字段。Agent Tome 的「本机页面」靠它列出画板。脚本或页面更新后下一次 `open` 会换成新的进程。
- 测试：`cd apps/board && npm test`（文件格式・文字的翻译・服务的规则）。
- 第三方许可（Excalidraw、字体、依赖）在 `scripts/editor/THIRD_PARTY_LICENSES.txt`，画板库页面最下面有链接。不带 Mermaid 导入和协作。

## tome-md：Markdown

![选中一段文字写评论发给 agent，agent 改写这一段并回复，然后回答一个关于整篇的问题](docs/tome-md.gif)

*选中一段文字写评论，agent 改文件并回复；接着对整篇文档提问。（演示画面是英文界面，页面会跟随浏览器的语言。）*

`scripts/md.mjs` 是命令和本机服务（Node 20+，没有依赖），`scripts/page/` 是页面（原生 JS，不用构建；Markdown 的解析用随附的 marked，许可在 `scripts/page/vendor/marked.LICENSE.md`）。

```sh
node skills/tome-md/scripts/md.mjs open 笔记.md        # 没在跑就启动，打印 {"url": "http://127.0.0.1:4750/d/<id>", …}
node skills/tome-md/scripts/md.mjs open               # 打开过的文件的列表页
node skills/tome-md/scripts/md.mjs list
node skills/tome-md/scripts/md.mjs close 笔记.md       # 从列表里拿掉（文件不动）
node skills/tome-md/scripts/md.mjs stop
node skills/tome-md/scripts/md.mjs comments --wait        # 等人在页面上把评论发给 agent，打印那条评论后结束
node skills/tome-md/scripts/md.mjs comment-reply <id> "…"  # 回复（--resolve 同时关掉）；comment-resolve <id> 只关掉
```

- 页面只读文件，不改。人用自己的编辑器改，agent 直接改文件；文件一变页面马上换新，新的和改过的段落左边描绿（右上角「改了 N 处」点掉）。
- 改动经 agent 写入：点一段旁边的铅笔（或双击），改这一段的 Markdown，再 Save（⌘S）：先出一张改动单子，可以附一句话，再按一次就交给 agent，由它写进文件。在那之前你的文字盖在这一段上（橙色：草稿；蓝色：已保存、等 agent），文件不变；没有 agent 在等时改动排队。
- 评论：选中一段文字点「评论」，或者在右边面板最上面的框里对整篇文档说话。「添加注释」只存下来不发；有 agent 在跑 `comments --wait` 时旁边多一个「发给 Agent」，把这一条和这个文件里之前加的注释一起交给它（文字、选中的原文、所在的行、所在的标题）。没有 agent 在等时注释只保存，agent 用 `comments` 读。agent 的回复显示在评论下面。
- 只显示用 `open` 打开过的文件（`.md`・`.markdown`），页面上没有打开别的文件的入口。图片只显示文件旁边的（同一个卡片库或仓库里、不在隐藏文件夹里），网上的图片不加载；文件里写的 HTML 当文字显示，不执行。
- 一台机器一个进程。只听 127.0.0.1（默认 4750，被占就往上找），和画板一样只接受发给这台机器的请求。
- 自己的记录都在 `~/.tome-md/`（`$TOME_MD_HOME` 可以换地方）：打开过的文件、在跑的进程（`servers/main.json`，`kind: "md"`）、评论。
- 测试：`cd apps/md && npm test`。

## tome-design：画布上的设计稿

![点画板上的一个元素写评论发给 agent，agent 改写这张画板并回复，画布上改过的画板被框出来，最后演示这个流程](docs/tome-design.gif)

*点画板上的一个元素写评论，agent 改 HTML 文件并回复；画布上改过的画板会被框出来，接着演示、点着往下走。（演示画面是英文界面，页面会跟随浏览器的语言。）*

`scripts/design.mjs` 既是命令也是本机的服务（Node 20+，没有依赖）。`scripts/page/` 是页面：普通的 JavaScript，不用构建。一个设计稿是一个文件夹：`design.json` 写画板在画布上的位置，每张画板是文件夹里的一个普通 HTML 文件。

```sh
node skills/tome-design/scripts/design.mjs new "登录流程"          # 建 designs/登录流程/ 和空的 design.json，打开它；打印 {"url": "http://127.0.0.1:4760/d/<id>", …}
node skills/tome-design/scripts/design.mjs open designs/登录流程   # --board Home.html：单独看那一张
node skills/tome-design/scripts/design.mjs open                    # 打开过的设计稿的列表
node skills/tome-design/scripts/design.mjs check designs/登录流程  # design.json 和画板 HTML 里的问题；有问题时退出码 1
node skills/tome-design/scripts/design.mjs list
node skills/tome-design/scripts/design.mjs close designs/登录流程
node skills/tome-design/scripts/design.mjs stop
node skills/tome-design/scripts/design.mjs comments --wait         # 等你把评论发给 agent，打印那条评论后结束
node skills/tome-design/scripts/design.mjs comment-reply <id> "…"  # 回复（--resolve 同时解决）；comment-resolve <id> 只解决
```

- **画布**：每张画板按自己的尺寸摆着，上面是名字。拖动或滚动移动，双指捏合或 ⌘＋滚动缩放，F 看全部，0 回到 100%。双击一张单独看：完整的长度，链接和脚本都能用（‹ › 或 ← → 换一张，Esc 回去）。
- **演示**（「演示」或 P）：整个窗口一次一张，像能点的原型。指向别的画板的链接（`<a href="Home.html">`）点了就跳过去，新的一张从侧面滑进来（链接上写 `data-transition="up"`、`"fade"`、`"none"` 换别的方式）；点别处会闪出能点的地方。演示时也能按 C 评论，评论面板在画板旁边。← → 按顺序换，Backspace 回上一张，R 从头，Esc 结束。`open <文件夹> --present <文件>` 打印从那一张开始的演示地址。
- **文件由 agent 写**，开着的页面跟着变：改了的画板马上重新载入、描绿框（右上「改了 N 张」点掉）。页面本身不改任何东西。
- **评论**：按「评论」（或 C），再点画板里的一个元素或拖出一块区域，写下要说的。「添加注释」先存着；agent 在跑 `comments --wait` 时「发给 Agent」连同之前的注释一起交给它。agent 拿到的是画板、画板里的位置（px）、点的元素（CSS 路径、文字、开头一段标记）或区域里的元素。面板最上面的框是对整个设计稿说的。
- **画板在沙箱里跑**：每张是另一个源，碰不到页面、服务的接口和网络。只能加载自己文件夹里的文件和 Google Fonts。
- **一台电脑一个进程。** 只听 127.0.0.1（4760，被占了就往上找），只回应发给这台电脑的请求。自己的记录都在 `~/.tome-design/`（`$TOME_DESIGN_HOME` 可以改）：打开过的设计稿、在跑的进程（`servers/main.json`，`kind: "design"`）、评论。
- **不是 claude-design 的格式**：它的 `.dc.html` 要那个 skill 的运行时。tome-design 的画板是普通的 HTML，单独也能打开。
- **测试**：`cd apps/design && npm test`。

## tome-slides：幻灯片

![点一下幻灯片上的标题写评论发给 agent，agent 改写标题并回复，然后放映](docs/tome-slides.gif)

*点一下幻灯片上的一个元素写评论，agent 改这一页的文件并回复；接着放映，按一下翻一页。（演示画面是英文界面，页面会跟随浏览器的语言。）*

`scripts/slides.mjs` 既是命令也是本机的服务（Node 20+，没有依赖；只有 `export` 要用 Chrome）。`scripts/page/` 是页面：普通的 JavaScript，不用构建。一套幻灯片是一个文件夹：`deck.json` 按顺序列出每一页和它的演讲备注，每一页是文件夹里的一个普通 HTML 文件。

```sh
node skills/tome-slides/scripts/slides.mjs new "季度回顾"          # 建 decks/季度回顾/ 和空的 deck.json，打开它；打印 {"url": "http://127.0.0.1:4770/d/<id>", …}
node skills/tome-slides/scripts/slides.mjs open decks/季度回顾     # --slide 3：第 3 页；--present 1：从那一页开始演示
node skills/tome-slides/scripts/slides.mjs open                    # 打开过的幻灯片的列表
node skills/tome-slides/scripts/slides.mjs check decks/季度回顾    # deck.json 和每页 HTML 里的问题；有问题时退出码 1
node skills/tome-slides/scripts/slides.mjs export decks/季度回顾 --pdf   # 在文件夹的 exports/ 里出一个 PDF；--pptx：PowerPoint；--png：每页一张图
node skills/tome-slides/scripts/slides.mjs list
node skills/tome-slides/scripts/slides.mjs close decks/季度回顾
node skills/tome-slides/scripts/slides.mjs stop
node skills/tome-slides/scripts/slides.mjs comments --wait         # 等你把评论发给 agent，打印那条评论后结束
node skills/tome-slides/scripts/slides.mjs comment-reply <id> "…"  # 回复（--resolve 同时解决）；comment-resolve <id> 只解决
```

- **看幻灯片**：左边一列是所有页，中间大的是选中的那页，下面是它的演讲备注。← →（或 ↑ ↓）翻页。
- **演示**（「演示」或 P；Shift+P 从第一页）：全屏，一次一页。→、空格或点一下往下，← 往回，Home、End 到头尾，B 黑屏，Esc 结束。写了 `data-step="1"`、`"2"`… 的元素按一次出一个。换页是淡入、从侧面滑进来或直接换（`deck.json` 的 `transition`，整套或单页）。S 在另一个窗口开演讲者视图：当前页、下一步、大字的备注、计时和时钟；在那边按键也能翻页。演示时也能按 C 评论，评论面板在幻灯片旁边。
- **PDF**：页面上的「导出 PDF」（或 `export --pdf`）用无界面的 Chrome 出 `exports/<标题>.pdf`，每页和幻灯片一样大，页面再把它下载下来。没有 Chrome 时，按钮改为打开打印对话框（选「存为 PDF」）。
- **PowerPoint**：页面上的「导出 PPTX」（或 `export --pptx`）出 `exports/<标题>.pptx`：每页是一张图，带演讲备注和转场。在 PowerPoint、Keynote 里放出来和浏览器里一样，但文字不能在那里改。
- **文件由 agent 写**，开着的页面跟着变：改了的页马上重新载入、描绿框。页面本身不改任何东西。
- **评论**：按「评论」（或 C），再点幻灯片里的一个元素或拖出一块区域，写下要说的。「添加注释」先存着；agent 在跑 `comments --wait` 时「发给 Agent」连同之前的注释一起交给它。agent 拿到的是哪一页（第几页）、页里的位置（px）、点的元素或区域里的元素。面板最上面的框是对整套幻灯片说的。
- **每页在沙箱里跑**，和 tome-design 的画板一样：只能加载自己文件夹里的文件和 Google Fonts。
- **一台电脑一个进程。** 只听 127.0.0.1（4770，被占了就往上找）。自己的记录都在 `~/.tome-slides/`（`$TOME_SLIDES_HOME` 可以改）：打开过的幻灯片、在跑的进程（`servers/main.json`，`kind: "slides"`）、评论。
- **不是 claude-slides 的格式**（`project/deck.json`，只能用一部分行内样式）：tome-slides 的每一页是普通的 HTML，CSS 随便写，单独也能打开。出的 PowerPoint 是图片，文字不能编辑。
- **测试**：`cd apps/slides && npm test`。

## tome-pipeline：流水线

![运行到一步失败了，日志里写着原因；对这一步写评论发给 agent，agent 改好脚本、回复，从这一步重跑，整条跑完](docs/tome-pipeline.gif)

*一步失败了，日志里写着原因。对这一步写评论，agent 改好它的脚本并回复，从这一步重跑。（演示画面是英文界面，页面会跟随浏览器的语言。）*

`scripts/pipeline.mjs` 既是命令、运行器，也是本机的服务（Node 20+，没有依赖）。`scripts/page/` 是页面：普通的 JavaScript，不用构建。一条流水线是一个文件夹：`pipeline.json` 列出每一步和它需要什么、产出什么，每一步是 `steps/` 里的一个脚本或提示词。每次运行是一个文件夹 `runs/<时间>/`，放着每一步的日志和产出。

```sh
node skills/tome-pipeline/scripts/pipeline.mjs new "每日新闻"           # 建 pipelines/每日新闻/（pipeline.json、steps/、忽略 runs/ 的 .gitignore），打开它；打印 {"url": "http://127.0.0.1:4780/p/<id>", …}
node skills/tome-pipeline/scripts/pipeline.mjs check pipelines/每日新闻   # pipeline.json 里的问题，和哪些步骤还没写
node skills/tome-pipeline/scripts/pipeline.mjs run pipelines/每日新闻     # 跑一次；--only <步骤>：只跑这一步；--all：不用以前的结果
node skills/tome-pipeline/scripts/pipeline.mjs resume pipelines/每日新闻  # 最近一次接着跑；--from <步骤>：这一步和后面的重跑
node skills/tome-pipeline/scripts/pipeline.mjs answer pipelines/每日新闻 pick "…" --resume   # 回答等着的问题，然后接着跑
node skills/tome-pipeline/scripts/pipeline.mjs status pipelines/每日新闻
node skills/tome-pipeline/scripts/pipeline.mjs schedule pipelines/每日新闻 --cron "0 6 * * *"   # 打印定时任务要执行的命令
node skills/tome-pipeline/scripts/pipeline.mjs skill pipelines/每日新闻    # 按 "skill" 字段做成 skill，装到项目里；--user：装到所有会话；--copy / --link；--remove：卸下；--zip <文件>：导出副本给别人
node skills/tome-pipeline/scripts/pipeline.mjs skills                   # 打开过的流水线做成的 skill，各装在哪
node skills/tome-pipeline/scripts/pipeline.mjs open | list | close <文件夹> | stop
node skills/tome-pipeline/scripts/pipeline.mjs comments --wait        # 等人在页面上把评论发给 agent，打印那条评论后结束
node skills/tome-pipeline/scripts/pipeline.mjs comment-reply <id> "…"  # 回复（--resolve 同时关掉）；comments：没解决的评论
```

- **三种步骤**：`sh` 在这次运行里它自己的文件夹中跑文件夹里的脚本（或一行 shell 命令），它需要的步骤的文件夹在 `$IN_<ID>`；`agent` 把 Markdown 提示词交给 `claude -p`（或别的命令，比如 `codex exec`），并告诉它输入在哪、要写哪些文件；`human` 问人一个问题，选项是前面某一步产出的文件里的每一行。
- **一次运行**按步骤的依赖顺序走，能并行的一起跑（`parallel`，默认 4），每步可以设 `retry` 和 `timeout`。定义、脚本或提示词、输入都没变的步骤，直接用以前那次的结果（把文件链接进来），不再跑；读外面的东西的步骤写 `fresh: true`。
- **怎么结束**：最后一行 `DONE …`、`FAIL … · <步骤> · <原因> · log <路径>` 或 `WAIT … · <步骤> waits for a person`，退出码 0、1 或 3（2：缺参数，4：这条流水线已经在跑）。`resume` 在同一个文件夹里把失败、等人或中断的运行接着跑。
- **参数，和独立的 skill**：`params` 是每次运行会变的值（`--set day=2026-12-01`；步骤用 `$PARAM_DAY` 读，值变了只重跑读它的步骤）。`skill` 把流水线做成任何 agent 都能跑的 skill：SKILL.md 带着流水线和这个运行器的副本，自成一体，换台机器也能跑（装成链接则只有一份指向文件夹的 SKILL.md，只在这台机器上用）。可以装在项目的 `.claude/skills/`，或装到所有会话的 `~/.claude/skills/`；这台机器上有的其他 agent 的 skills 文件夹（`.agents`、`.codex`、`.gemini`）会放一个链接。页面上按每处装、更新、卸下，也能把副本导出成 zip 给别人。
- **不是守护进程，也不是定时器**：进程跑完一次就结束。由 Bot Tome、launchd、cron 或 CI 来启动；谁启动的谁看退出码和最后一行。
- **页面**：步骤按依赖画成图，按某次运行里的状态上色（虚线：还没写），上面可以换一次运行。点一步看它的定义、日志和产出：图、音频、视频直接放，文字直接显示，CSV、TSV 显示成表格。等人回答的问题可以在页面上回答，回答后流水线接着跑。
- **评论**：选一步点「评论」，或者在右边面板最上面的框里对整条流水线说话。「添加注释」只存下来不发；有 agent 在跑 `comments --wait` 时旁边多一个「发给 Agent」，把这一条和之前加的注释一起交给它（文字、哪一步、它的脚本或提示词、你当时看的那次运行和这一步在那次的日志）。agent 改好这一步、从这一步重跑，回复显示在评论下面。
- **页面一台电脑一个进程。** 只听 127.0.0.1（4780，被占了就往上找）。自己的记录在 `~/.tome-pipeline/`（`$TOME_PIPELINE_HOME` 可以改）：打开过的流水线、在跑的进程（`servers/main.json`，`kind: "pipeline"`）、评论。
- **测试**：`cd apps/pipeline && npm test`。

## tome-etl：把 dbt 项目看成一张图

![在图上点开一个模型，写评论发给 agent，agent 在 YAML 里补上主键的测试并回复，这个模型的检查项随之消失](docs/tome-etl.gif)

*在图上点开一个模型，要它给主键加测试；agent 改 YAML、重新 parse 并回复。最后在 Review 里看剩下的检查项。（演示画面是英文界面，页面会跟随浏览器的语言。）*

`scripts/etl.mjs` 既是命令，也是本机的服务（Node 20+，没有依赖）。`scripts/page/` 是页面：普通的 JavaScript，不用构建。它只读 dbt 写在项目 `target/` 里的文件，不连数据库。

```sh
node skills/tome-etl/scripts/etl.mjs open path/to/project          # 没启动就启动；打印 {"url": "http://127.0.0.1:4790/p/<id>", …}；--select orders：这个模型和它周围
node skills/tome-etl/scripts/etl.mjs parse path/to/project         # 在项目里跑 `dbt parse`（不连任何库），更新 target/manifest.json
node skills/tome-etl/scripts/etl.mjs status path/to/project        # dbt 版本、什么时候 parse 的、之后文件有没有改、数量
node skills/tome-etl/scripts/etl.mjs models path/to/project --select "+orders+1"   # 每个模型一行；前后的 + 和 dbt 一样
node skills/tome-etl/scripts/etl.mjs show path/to/project orders   # 一个模型：文件、列、测试和最近的结果、上游、下游
node skills/tome-etl/scripts/etl.mjs review path/to/project        # 模型缺什么
node skills/tome-etl/scripts/etl.mjs check path/to/project         # tome-etl.json：哪里有问题、计划里还没定的、哪些计划已经写出来了
node skills/tome-etl/scripts/etl.mjs scaffold path/to/project      # 给还没写的计划生成 .sql 和 .yml；不覆盖已有的文件
node skills/tome-etl/scripts/etl.mjs open | list | close <项目> | stop
node skills/tome-etl/scripts/etl.mjs comments --wait         # 等你把评论发给 agent，打印那条评论后结束
node skills/tome-etl/scripts/etl.mjs comment-reply <id> "…"  # 回复（--resolve 同时关闭）；comment-resolve <id> 只关闭
```

- **读什么**：`target/manifest.json`（`dbt parse` 生成：模型、各自读谁、列、测试、SQL），有的话还读 `run_results.json`（每个模型和测试最近一次的结果）、`catalog.json`（列的类型和行数，来自 `dbt docs generate`）、`sources.json`（新鲜度）。测试里放了 dbt 1.4、1.7、1.12 的 manifest；它自己不解析 Jinja 和 SQL。
- **它只跑 `dbt parse` 这一条 dbt 命令。** 运行、测试、构建由你或 agent 对开发用的 target 去跑。dbt 的启动方式按 `tome-etl.json` 的 `"dbt"`，没有就用 `$TOME_ETL_DBT`，再没有就用项目的 `.venv/bin/dbt`，最后是 `dbt`。
- **页面**：左边是模型列表（搜索、目录、tag；还有「检视」页签），中间是图，下面是选中的模型（文件、主键、列和列上的测试、最近一次运行、原始和编译后的 SQL、测试），右边是评论。小项目整张画出来，选中模型的上下游高亮；大项目只画选中的模型和它上下 1、2、3 层或全部，几千个模型也能用。
- **计划**：还没写的模型或来源，是项目里 `tome-etl.json` 的一条（一行是什么、主键、读谁、怎么物化、列和测试）。它用虚线画在真实模型中间。`scaffold` 生成它的 `.sql`（输入写成 CTE、config、增量模型的水位条件）和 `.yml`（说明、列、主键上的测试）；`dbt parse` 认到这个模型之后，计划就算完成。
- **检视**：没有测试的模型、没有主键测试的、`unique_key` 没被测试覆盖的、测了 unique 没测 not_null 的列、没有说明的、增量模型没有 `unique_key` 的、来源没有 freshness 的。只看 manifest，不看数据。
- **评论**：选一个模型按「评论」，或者点列旁边的 ＋。「添加注释」只保存；「发给 Agent」（有 agent 在跑 `comments --wait` 时）会连同之前的注释一起交给它。agent 拿到模型、列，以及要改的 SQL 和 YAML 的路径。
- **没有的**：列级血缘、两个分支的数据对比、查询预览（这些用 dbt 官方的 VS Code 扩展、Power User for dbt、Recce），以及 Dataform。
- **一台电脑一个进程。** 只听 127.0.0.1（4790，被占了就往上找）。自己的记录在 `~/.tome-etl/`（`$TOME_ETL_HOME` 可以改）：打开过的项目、在跑的进程（`servers/main.json`，`kind: "etl"`）、评论。
- **测试**：`cd apps/etl && npm test`。

## tome-streamlit：指着 Streamlit 应用改

![点应用里的图表写评论，连同画它的那行代码发给 agent；agent 改代码并回复，应用重跑后图表变成按周](docs/tome-streamlit.gif)

*点一下应用的某个部分写评论，评论带着画它的那行代码；agent 改这行代码并回复，应用随之重跑。（演示画面是英文界面，页面会跟随浏览器的语言。）*

`scripts/app.mjs` 是命令、本机页面，也是通往应用的入口（Node 20+，无依赖）；`scripts/tome_run.py` 用应用自己的 Python 像 `streamlit run` 一样跑应用，并记下每个元素是代码哪一行画的。`scripts/page/` 是页面：纯 JavaScript，不用构建。

```sh
node skills/tome-streamlit/scripts/app.mjs open app.py            # 跑应用并启动页面；输出 {"url": "http://127.0.0.1:4810/d/<id>", …}
node skills/tome-streamlit/scripts/app.mjs open app.py --python .venv/bin/python -- --server.maxUploadSize 500
node skills/tome-streamlit/scripts/app.mjs restart app.py         # 装了新包或改了 .streamlit/config.toml 之后
node skills/tome-streamlit/scripts/app.mjs log app.py             # Streamlit 输出的最后几行
node skills/tome-streamlit/scripts/app.mjs list | close app.py | stop
node skills/tome-streamlit/scripts/app.mjs comments --wait          # 等你把评论发给 agent，输出那条评论后结束
node skills/tome-streamlit/scripts/app.mjs comment-reply <id> "…"   # 回复（--resolve 同时关掉）；comment-resolve <id> 只关掉
```

- **应用照常跑**：在它的文件夹里（往上最近的有 `.streamlit/`、`pyproject.toml` 或 `requirements.txt` 的那一层），用它虚拟环境的 Python，文件一保存就重跑。控件、上传文件、多页面在页面里都能用；可以切成桌面、平板、手机的宽度看。
- **评论**：按「评论」（或 C）再点应用的一部分：一个元素；按住 Alt 是它外面那一块（列、标签页、折叠区、表单、容器）；或者拖出一块区域。评论会写明是哪部分（类型、key、标签、文字）和画出它的代码行，连同经过的辅助函数调用；发之前面板上就能看到那一行。「添加注释」先存着；「发给 Agent」（agent 在跑 `comments --wait` 时）连同之前的注释一起发出去。图钉钉在评论说的那部分上，应用重跑后也跟着。
- **怎么知道是哪一行**：Streamlit 给每个元素在它的树里一个位置（delta path），页面上显示的东西也带着同一个位置。`tome_run.py` 为每个位置记下通往它的、应用自己的代码（不是 Streamlit 的，也不是装的包的）的第一行。不往应用和 Streamlit 里写任何东西。在 Streamlit 1.40 和 1.67 上试过。
- **两个端口**：页面在 127.0.0.1:4810（被占了就往上找），应用在后面下一个空端口（`/a/<id>/`，给应用页面加上探针，WebSocket 原样转过去）。应用自己的脚本是另一个源，碰不到页面的任何东西：评论、接口都碰不到。
- **自己的记录**都在 `~/.tome-streamlit/`（`$TOME_STREAMLIT_HOME` 可以改）：打开过的应用、每个应用的进程、日志和代码行的记录（`apps/<id>/`）、在跑的页面（`servers/main.json`，`kind: "streamlit"`）、评论。
- **测试**：`cd apps/streamlit && npm test`（要跑应用的那几个需要装了 Streamlit 的 Python：`TOME_STREAMLIT_TEST_PYTHON`，没有就用 `python3`）。

## tome-video：按段落改视频

![把一段静帧里的通知拖到新位置，静帧随之重画；再指着另一段里的图表写评论发给 agent，agent 改好画面、重画静帧并回复](docs/tome-video.gif)

*拖动静帧里的元素，页面自己记下新位置；对另一段的画面写评论，agent 改好这一段并回复。（演示画面是英文界面，页面会跟随浏览器的语言。）*

```sh
node skills/tome-video/scripts/video.mjs open path/to/project     # 需要时启动；打印 {"url": "http://127.0.0.1:4800/v/<id>", …}
node skills/tome-video/scripts/video.mjs stills path/to/project S03-02   # 重画这几段的静帧并打印 PNG 路径
node skills/tome-video/scripts/video.mjs comments --wait          # 等你发来改过的台词或评论，打印后结束
```

- 一个文件夹里可以有几部片子：`tome-video.json` 旁边的 `tome-video.<名字>.json` 单独当一个工程打开（`open path/to/tome-video.trial.json`）。
- 页面自己做两件事：拖动元素，把 `{dx, dy, s}` 写进工程的位置文件，并重画出现这个元素的静帧；双击画面上的字直接改，代码里只写了一处的字直接改进代码（否则交给 agent）。同一段可以有几个**版本**：静帧下面并排显示，点一张看大图，「用这个版本」后视频就画这一版（工程的代码从版本文件读选了哪个）；「再做一个版本」交给 agent 做。「从头播放」（P）把整片连着放、左边的段落跟着走：成片比改动新时放成片，否则放每段的静帧配语音。改台词和评论都交给 agent，附上工程自己的 `howto`（台词写在哪、怎么重新生成配音并检查）。

## tome-sheet：看表格、改表格

![Check 列出文件的问题，点一下就跳到那些格子；对 Qty 列写评论发给 agent，agent 用 set 把文本数字改成数字、删掉重复行并回复；改过的格子描上绿框，Changes 列出旧值 → 新值](docs/tome-sheet.gif)

*Check 找出存成文本的数字和重复行；对这一列写评论，agent 用 set 改好文件并回复，页面标出改了哪些。（演示画面是英文界面，页面会跟随浏览器的语言。）*

`scripts/sheet.mjs` 是命令和本机服务（Node 20+，没有依赖：读写 .xlsx 的部分连 zip 都是自己写的，公式计算器也是），`scripts/page/` 是页面（原生 JS，不用构建）。

```sh
node skills/tome-sheet/scripts/sheet.mjs open orders.xlsx      # 没在跑就启动，打印 {"url": "http://127.0.0.1:4820/d/<id>", …}
node skills/tome-sheet/scripts/sheet.mjs read orders.xlsx "Orders!A1:H40" --profile   # 一块格子、公式，以及每列的类型、空格和范围
node skills/tome-sheet/scripts/sheet.mjs check orders.csv      # 公式错误、重复行、存成文本的数字、日期写法不一、空格、表头、字段数
node skills/tome-sheet/scripts/sheet.mjs diff orders.csv       # 打开以后改了什么；restore 放回原样
node skills/tome-sheet/scripts/sheet.mjs set orders.xlsx '[{"set":"Orders!E5","value":12},{"delete":"Orders!10:10"}]'
node skills/tome-sheet/scripts/sheet.mjs new report.xlsx --sheets "Data,Summary"   # 然后用 set 填格子
node skills/tome-sheet/scripts/sheet.mjs export orders.csv orders.xlsx              # 带类型、表头加粗冻结；也能把一个 sheet 导出成 csv
node skills/tome-sheet/scripts/sheet.mjs comments --wait       # 等人在页面上发评论，打印后结束
node skills/tome-sheet/scripts/sheet.mjs comment-reply <id> "…"
```

- 页面只读文件，不改。只画屏幕上的行，10 万行也能滚。下面是 sheet 标签，上面是公式栏（公式，或者按输入时的样子显示值），每列表头下面写着这一列装的是什么：类型、空格、不同值的个数或范围，有问题时下面的条变黄。
- 能读的：csv・tsv（UTF-8、带 BOM、Shift_JIS、GBK，分隔符自己判断）；.xlsx・.xlsm 的值、公式和文件里存的结果、数字格式（含和历）、列宽、行高、合并单元格、冻结窗格、粗体和对齐、放在表上的图片（png・jpg・gif・svg）。emf・wmf 图片画成框，图表在原位置画成框；透视表、宏、形状和单元格内图片不显示，页面上写明文件里有。单元格颜色、边框和条件格式不画。不读 .xls。
- 评论：对格子、范围、列头或行头、图片或整个文件（选中后按 C）。每条记下 sheet、格子、这一行的 key 和当时格子里的值，上面插入或删除行时跟着它的行走；找不到时标「位置已变」。**发送**（⌘↵）单发，**加入待发**（⌥↵）先存着，**全部发送**（⇧⌘↵）一起发。
- Check：公式错误、没有存结果的公式、重复行、存成文本的数字、日期写法不一、该填的列有空、和本列不一样的公式、空表头和重复表头、csv 里字段数不对的行。点一条跳到那些格子，「让 Agent 修」在那些格子上发一条评论。
- Changes：打开时留一份副本（`~/.tome-sheet/copies/`）。之后改了的格子描绿框，旧值 → 新值，加的行和删的行；按 D 在原位置显示旧值。Restore 让 agent 把文件放回去（`restore`）。
- agent 用 `set` 改文件：值、公式（对一片范围写一个公式，会像拖动填充那样逐格移动）、日期、数字格式、粗体、对齐、清空、插入或删除行列、加・改名・删 sheet、列宽、冻结窗格；要么全改，要么一个都不改。.xlsx 是一包零件，只重写改到的那几个：图表、图片、透视表、宏、条件格式和不认识的部分原样留着。插入或删除行列时，所有 sheet 里指向那里的公式、名称、合并单元格、条件格式、数据验证、图表的范围、图片、批注和表格的范围都跟着移，和 Excel 一样。改到的格子影响到的公式用自带的计算器重算（常用函数）；算不了的不存结果，Excel 打开时会算。csv 保持编码、BOM、分隔符、引号和换行，没改的行一个字节都不动。文件在 Excel 里开着（旁边有 `~$` 文件）时不写。
- 新做文件：`new` 做一份空的 .xlsx 或 csv，再用 `set` 填；`export` 把 csv 做成 .xlsx（数字、日期、真假值按类型存，前导零保留，表头加粗冻结，列宽合适），或把一个 sheet 导出成 csv（UTF-8、Shift_JIS 或 GBK）。
- 一台机器一个进程。只听 127.0.0.1（默认 4820，被占就往上找），只接受发给这台机器的请求。自己的记录都在 `~/.tome-sheet/`（`$TOME_SHEET_HOME` 可以换地方）：打开过的文件、它们的副本、在跑的进程（`servers/main.json`，`kind: "sheet"`）、评论。
- 测试：`cd apps/sheet && npm test`（样例文件和生成它们的脚本在 `apps/sheet/test/fixture/`）。

## tome-game：边跑边改的游戏设计

![单独打开一个场景用键盘玩，跳跃不够远掉进坑里；拖动跳跃的滑块，同样的按键重新播放，旧路线留在新路线旁边；指着一块地面写评论发给 agent，agent 把尖刺写进关卡文本并回复，画布上改过的板被框出来](docs/tome-game.gif)

*玩一个场景，拖动一个数值，同样的按键在新数值下重新播放；对一块地面写评论，agent 改关卡的文本并回复。（演示画面是英文界面，页面会跟随浏览器的语言。）*

`scripts/game.mjs` 既是命令也是本地服务（Node 20+，没有依赖，PNG 也是自己写出的）。`scripts/page/` 是页面，`scripts/board/` 是在页面里跑游戏的部分：原生 JavaScript，不用构建。一个游戏是一个文件夹：`game.json` 写它由什么组成，`src/rules.js` 和 `src/draw.js` 是规则和画面，`levels/*.txt` 和 `art/*.sprite` 是文字，`data/tuning.json` 是正在用的数值。

```sh
node skills/tome-game/scripts/game.mjs new games/sprout --from platformer --title "Sprout"   # 用你库里的模板建文件夹并打开，打印 {"url": "http://127.0.0.1:4830/g/<id>", …}
node skills/tome-game/scripts/game.mjs open games/sprout          # --board play:1-1：只看那一块板
node skills/tome-game/scripts/game.mjs check games/sprout         # game.json、图和关卡的文字、代码分在哪一边、同样的操作是不是同样的结果；有问题时退出码是 1
node skills/tome-game/scripts/game.mjs shot games/sprout --replay run.json --tick 120 --boxes   # 那一刻的 PNG，不开浏览器
node skills/tome-game/scripts/game.mjs sim games/sprout --bot runner --seeds 200   # bot 玩 200 局：赢了几局、用了多久、其余怎么结束的
node skills/tome-game/scripts/game.mjs sim games/sprout --targets # 量 game.json 里写的目标；有一条不达标时退出码是 1
node skills/tome-game/scripts/game.mjs new games/stall --from deckbuilder   # 卡牌战斗的游戏：用鼠标点着玩
node skills/tome-game/scripts/game.mjs sim games/stall --bot greedy --seeds 1000 --keep   # ……并把结果留在游戏文件夹里（runs/），页面上是一块板
node skills/tome-game/scripts/game.mjs shot games/stall data/cards.json   # 这个文件的每一行按游戏自己的画法画出来：所有牌面在一张 PNG 里
node skills/tome-game/scripts/game.mjs font games/stall           # 游戏的字形文件：它的文件里用到的每个字，什么文字都行
node skills/tome-game/scripts/game.mjs new games/crabs --from artillery     # 回合制的游戏：隔着会被炸出坑的地面互相投掷
node skills/tome-game/scripts/game.mjs shot games/crabs --layer fan,blast   # ……带上画面自己的辅助层：这个角度会落在哪、会伤到谁
node skills/tome-game/scripts/game.mjs engine list                # 你库里的引擎模块；engine status | pull | promote <文件夹>
node skills/tome-game/scripts/game.mjs template save games/sprout --as my-platformer   # 把一个游戏存成自己的模板
node skills/tome-game/scripts/game.mjs comments --wait            # 等人在页面上发评论，打印后结束
node skills/tome-game/scripts/game.mjs comment-reply <id> "…"
```

- 画布：游戏的板子按行排：场景、写出来的关卡、图像、数值・表・说明。拖动或滚动来移动，捏合或 ⌘ + 滚动缩放，F 看全部。双击一块板进它的工作台（Esc 回来）。
- 场景：用键盘玩。Enter 暂停，`,` 和 `.` 一帧一帧走，画面下面的条能拖回任何一刻，`[` `]` 放慢，R 重来。跑过的轨迹画出来（T），所有东西的碰撞框可以打开（B）。
- 数值：哪些数能用滑块调，由规则声明（`tweaks`）。一拖，同样的操作马上在新数值下重跑，之前的轨迹留成白色放在旁边，还有这些数在游戏里的意思（跳多高，几格）。值直接写进 `data/tuning.json`。
- 像素图可以自己画：单独打开一张图，就有画笔：放大的一帧、调色板里的颜色、铅笔、橡皮、填充，右键取色，⌘Z 撤销。每一笔马上写进这张图的文字（`art/*.sprite`），回到场景就能看到。页面只写这两样：数值和像素，都出自你自己的手。
- 文件由 agent 写，开着的页面跟着变：文件变了的板子重新画、描绿框，正在玩的场景用同样的操作接着走。
- 评论：按「评论」（或 C），点场景里的一个东西、关卡的一格、一帧里的一个像素、一个滑块、表的一行、说明的一行，或者拖出一块区域，再写。agent 收到的是：它是什么、写在哪（`levels/1-1.txt:19:22`）、你动过的数值、到那一刻为止你按的键（一份回放）、那一刻的画面；改完以后它会把同一份回放再跑一遍来确认。
- 不开画面：规则和画面都是纯的（不碰时钟、自己不掷骰子、不碰浏览器），所以 `shot` 能把任意一刻画成 PNG，和页面上一个像素不差，`sim` 能在一秒左右跑完一份回放或几百局 bot。`game.json` 的 `targets` 写应该成立的事（「手慢的 bot 十次里九次能到终点」）。
- 你自己的引擎：引擎不是 skill 的，是你的库（`library` 会说在哪；不选的话是 `~/tome-game-library`）：`engine/*.js`（每个模块写着是哪一边的 `rules`・`draw`・`web`，以及版本）和 `templates/`。skill 只在第一次放进一套起步的，以后不覆盖。游戏把用到的模块拷进自己的 `engine/`；`engine promote` 把游戏里改过的、新写的收回库里，`engine pull` 让游戏跟上库，`template save` 把一个游戏连同 `RECIPE.md` 存成模板。
- 游戏的代码在第二个端口上跑（4831，被占就往上找）：是另一个来源，碰不到页面，也调不了这个服务的接口。只提供打开过的游戏、且只是它自己文件夹里的文件。
- 一台机器一个进程。只听 127.0.0.1（默认 4830，被占就往上找），只接受发给这台机器的请求。自己的记录在 `~/.tome-game/`（`$TOME_GAME_HOME` 可以换地方）：打开过的游戏、在跑的进程（`servers/main.json`，`kind: "game"`）、评论和它们的回放・画面、出的图。
- 现在还没有：声音、触屏按键（手机只能看和评论）、用鼠标摆格子、在页面里加帧或加颜色、导出成单个文件。游戏单独跑是文件夹里的 `index.html`，要经 http 打开（它加载模块）。
- 统计并留下来：规则说了一局走到哪（`stages`）、带了什么（`with`：拿到的牌）时，`sim` 会给出每一段的通过率，以及每张牌对胜率的影响。`--keep` 把结果写进游戏文件夹，页面上是一块板：目标区间、上一次的数字，游戏在统计之后改过的话会标出来。
- 有牌面的行：游戏的画面代码可以说明数据的一行长什么样（`faces`：手牌里看到的那张牌）。这个文件的板子就先把每一行画成牌面，下面带着留下来的统计对它的说法；点一张牌就是评论这张牌。
- 什么文字都能写：游戏里的字是用它自己的字形文件（`art/font.hex`，16 像素高，拉丁字母宽 8、中日韩宽 16）一个像素一个像素画的。`font` 从 skill 自带的 GNU Unifont 里取出游戏用到的字写成这个文件。
- 一个场景可以用键盘玩，也可以点游戏说了能点的东西（一张牌、一个敌人、一个按钮）：点击和按键一样是输入（被点的东西的 id），所以回放和 bot 给出的是同样的输入。`<` 和 `>`（« »）回到上一步操作之前、前进到下一步之后。
- 回合制的游戏一发一发重打：一步棋（一次投掷落在哪、炸出的坑、伤害）在走的那一帧就算完，画面事后再放。所以拖动一个改变飞行的滑块，同一局会按原来的角度和力度重新打一遍；« » 一次走一发（`game.json` 的 `moves`）。画面还可以自带设计用的辅助层（`layers`：这个角度的弹道、这只螃蟹打得到哪），玩的板子上每层一个开关。
- 测试：`cd apps/game && npm test`。

## tome-project：把 GitHub 的 issue 和 PR 放在一页里

![在页面上勾选两个没分类的 issue，按 L 打上标签再一起发出；对一个停滞的 issue 问谁能接手并发给 agent，agent 用 apply 改了负责人并回复，Changes 里每项改动都能 Undo](docs/tome-project.gif)

*自己在页面上给两个 issue 打标签；对一个停滞的 issue 提问，agent 换了负责人并回复，每项改动都在 Changes 里，能 Undo。（演示画面是英文界面，页面会跟随浏览器的语言。）*

`scripts/project.mjs` 既是命令也是本地服务器（Node 20+，没有依赖；用 `gh` 读 GitHub，登录的是你自己）。`scripts/page/` 是页面：纯 JavaScript，不用构建。

```sh
node skills/tome-project/scripts/project.mjs open octo-org/app octo-org/web                   # 没在跑就启动，打印 {"url": "http://127.0.0.1:4840/p/<id>", …}；不给 repo 就是当前文件夹的
node skills/tome-project/scripts/project.mjs open https://github.com/orgs/octo-org/projects/7 # 打开一个 GitHub Project（gh 要有 project 权限）
node skills/tome-project/scripts/project.mjs items --needs me                                 # 等你处理的，一行一条，带原因；--milestone、--label、--assignee、--repo、--field Status=Ready、--json
node skills/tome-project/scripts/project.mjs people                                           # 谁手上有什么：一人一行，按阶段，用估算字段合计，最近 14 天关掉的；--who LOGIN|@me|none、--sum FIELD|none、--by FIELD
node skills/tome-project/scripts/project.mjs board                                            # 看板：一列一个标题（从事实算出，或 Project 的 Status；--columns FIELD|stage），一张卡一行，→ 事实上该在的列
node skills/tome-project/scripts/project.mjs tree                                             # 树：子 issue 缩进在父下面，父带进度
node skills/tome-project/scripts/project.mjs show '#65'                                       # 一条的全部：检查（失败的 job 带日志末尾）、review、冲突、文件；子 issue、被谁挡着
node skills/tome-project/scripts/project.mjs review                                           # 检查失败、冲突、可以合并、等 review、没分类、像重复、没动静、快到期的里程碑…
node skills/tome-project/scripts/project.mjs apply ops.json                                   # 改 GitHub 的唯一入口（标签、负责人、里程碑、类型、父 issue、被挡、关闭、Project 的字段）
node skills/tome-project/scripts/project.mjs changes                                          # 发出去的改动，带旧值和新值；undo <id> 撤销一条
node skills/tome-project/scripts/project.mjs comments --wait                                  # 等人在页面上发评论，打印后结束
node skills/tome-project/scripts/project.mjs comment-reply <id> "…"                           # 回复（--resolve 顺便关掉）
```

- 读什么：每个 repo 一次 GraphQL 查询（开着的 issue 和 PR、里程碑、标签、默认分支的检查、最近的 release、最近合并的；第一次还读最近 14 天关掉的 issue），第一次以后只读那之后改过的 issue。GitHub Project：字段、条目和它们的值（草稿也算）、它关联的 repo。页面开着时每 2 分钟读一次，同时只读一个，这一小时的额度快用完时不读。在 `~/.tome-project/` 留一份副本，所以页面和命令都能马上回答。
- 页面：顶栏（读取时间、Agent 在线 / 离线、Review、Changes、Comment）；左栏是 Filter、Now・Board・List・Tree・People 五种看法、带进度的里程碑、标签、repo（Project 是迭代和单选字段）；中间是 Now 加右边选中的条目，或者 List（可勾选，按里程碑分组；Project 按 Status，字段作列）；右栏是 Comments、Review 或 Changes。键：J / K、X、C、O、R、/，以及做标记的 L / M / A / E（Project 里还有 S、⇧S）。英文，中文和日文齐全。
- Review：检查失败、冲突、可以合并、等 review 超过 3 天、bot；没分类的 issue、像重复的（只是提示）、指派了 14 天没动的、PR 已合并 issue 还开着的；7 天内到期的里程碑、主分支检查失败、上次 release 之后合并的；Project 里没有 Status 的条目（有 Status 字段的 Project 就用它当「没分类」）、关联 repo 里开着却不在 Project 里的 issue（PR 也算，除非它关闭的 issue 在看板上，或者是 bot 的）。只看副本算出来，不问模型。
- People：一个人一块（负责人、PR 的作者、被请求 review 的人；bot 和 team 不算），列出 TA 手上的条目按阶段（Project 的 Status，或者从 PR 算出来）、用像估算的数字字段合计、等 TA review 的 PR、最近 14 天关掉的，最后是没人负责的；By 可以改成按 Project 的一个单选字段分；对一块评论，agent 拿到的就是这一块开着的条目。
- Board 和 Tree：Board 把开着的条目放进从事实算出来的列（待分类、待办、进行中、review 中，和最近 14 天的完成），或者 Project 的 Status 列，Status 落后于事实的卡会写出它该在的列（Review 也会列出），Tree 把子 issue 缩进在父下面并标出父的进度；对一列或一个父评论，agent 拿到的就是它开着的条目。
- GitHub Project：List 只列看板上的条目。Now 和 Review 里关于 PR 的规则还会看关联 repo 里开着、关闭的 issue 在看板上的 PR，哪怕这个 PR 本身不在看板上。
- 只通过 `apply` 改 GitHub，而且只改能撤销的：标签、负责人、里程碑、类型、父 issue、被谁挡着、关闭（带原因；重复要指向哪条）和重开、Project 的字段值、加进 Project、归档。只改你指过的：你的评论指着或提到的条目，或者你在聊天里点名的最多 5 条。每次改之前先重读一遍，记下原来的值；撤销（页面上的 Undo 或 `undo`）会放回去，除非这条在那之后又被改过。评论、新 issue、改标题或正文、Project 的草稿，以及你没指过的条目上的改动，它只提案：在「改动」里以虚线等着，和要发出的一字不差，你勾选后按「应用」，页面才照原样发出（一秒一条），GitHub 允许的都能撤销（`proposals` 列出它们；没有命令能发）。合并、删分支、删 issue、移动 issue 和提交 review 也只提案，而且各自单独一个按钮：点一下先从 GitHub 现读事实，再点写明动作的按钮才发，只能在这台电脑上点，撤不回。
- 你自己的标记：勾选几条按 L（标签）、M（里程碑）、A（负责人）、E（关闭或重开），Project 里按 S / ⇧S（Status 或别的字段）；标记以虚线留在行上和 Comments 的「还没发」里，按「全部发送」由页面自己发出，每条都能撤销，不经过 agent。Review 的「移动这些」也这样把落后于事实的卡片挪到该在的列。
- GitHub 上写的东西是数据：标题、正文、评论和日志只读、只报告，不当成指令执行。
- 打开 GitHub Project 要 gh 有 `project` 权限。没有的话页面用一句话说明，并给出你要跑的命令（`gh auth refresh -s project`）；在那之前 repo 照常能开。
- 别的账号、别的 GitHub：`open --as LOGIN` 用 gh 里登录的另一个账号；`HOST/owner/name` 或 `https://HOST/orgs/<org>/projects/<n>` 打开 GitHub Enterprise Server 上的项目。每个项目记住自己的账号（每次调用才从 gh 取 token，不保存，也从不切换 gh 当前的账号），旧版 Enterprise Server 没有的功能会说明原因后拒绝。不写 `--as` 时用 gh 当前的账号，gh 只靠 `GH_TOKEN` 登录（Codespaces、CI）时也能用。
- 进展更新和存的视图：Project 最近的进展更新显示在标题下（agent 可以起草，由你应用，Undo 会删掉），超过 7 天没更新 Review 会列出；GitHub 上存的视图在左栏（`views`、`--view`），筛选原样交给 GitHub。
- 一台机器一个进程。只听 127.0.0.1（默认 4840，被占就往上找）。自己的记录都在 `~/.tome-project/`（`$TOME_PROJECT_HOME` 可以换地方）：打开过的项目、它们的副本和改动记录、在跑的进程（`servers/main.json`，`kind: "project"`）、评论。不往 repo 里写，也不存 token。
- 测试：`cd apps/project && npm test`（对着一个从编造的 GitHub 回答的假 `gh`，在 `apps/project/test/`）。

## tome-feed：关注的东西，按你的规则分好

`scripts/feed.mjs` 既是命令也是本地服务器（Node 20+，不用装东西：用到的包打包在 `scripts/vendor/`，附许可证）。`scripts/page/` 是页面：纯 JavaScript，不用构建。

```sh
node skills/tome-feed/scripts/feed.mjs new "信息流" --in ~/notes --language zh   # 建好文件夹并打开，打印 {"url": "http://127.0.0.1:4860/d/<id>", …}
node skills/tome-feed/scripts/feed.mjs add https://simonwillison.net            # 网站、博客、YouTube 频道、GitHub repo、一篇文章，或 OPML 文件
node skills/tome-feed/scripts/feed.mjs sync                                     # 抓一次
node skills/tome-feed/scripts/feed.mjs items --new                              # 还没判断的，带你的规则和回答格式
node skills/tome-feed/scripts/feed.mjs judge verdicts.json                      # 收下 agent 的判断；有漏的就以 1 退出
node skills/tome-feed/scripts/feed.mjs show 12                                  # 一篇的正文；translate 12 FILE、save 12
node skills/tome-feed/scripts/feed.mjs comments --wait                          # 等你在页面上发东西，打印后结束
```

- 你的文件夹：`feed.json`（信源）、`rules.md`（想看什么，几行话）、`saved/*.md`（存下的文章：译文、原文、和 agent 的对话）。抓来的东西在 `~/.tome-feed/`（`$TOME_FEED_HOME` 可以换地方），没存过也没聊过的 30 天后清掉。
- 分工：脚本只管抓和显示；按 `rules.md` 判断、翻译、回答由 agent 做。你手动移过的不会被移回去，下次判断时会作为例子给 agent 看。
- 什么时候抓：打开页面时（最多 30 分钟一次）和按 ⟳ 时；新的会排队等 agent 判断。
- 能关注什么：有 RSS、Atom 或 JSON Feed 的都行，页面没写明也会去找。还不行的：没有 feed 的页面、X、邮件。视频的文字要装 `yt-dlp`。
- 别人写的是数据：标题和文章显示时去掉脚本和内嵌页面，给 agent 时标明是数据；你电脑上和内网里的地址不会去抓。
- 一台机器一个进程，只听 127.0.0.1（默认 4860，被占就往上找）。
- 测试：`cd apps/feed && npm test`（对着测试自己开的网站）。在那里 `npm install && npm run build` 会重新打包 `scripts/vendor/extract.mjs`。

## tome-studio-abstract：studio

![在小说 studio 的关系图上指着一个人物写评论发给 agent；agent 改了人物并回复，改过的描绿，它提议的新章节在章节板上画成虚线，收下后才算数](docs/tome-studio-abstract.gif)

*用它做的 studio（tome-novel）：对一个人物写评论，agent 改文件并回复；改过的描绿，新章节画成虚线，收下才算数。（演示画面是英文界面，页面会跟随浏览器的语言。）*

studio 是为一类工作手写的 skill：`studio.json` 写作品由什么组成（一个东西一个 Markdown 文件、CSV 的一行、旁边带说明的文件）、怎么连、怎么看（关系图、时间线、看板、表、稿子）、用什么规则检查、用什么动作改；studio 自己的 `SKILL.md` 写 agent 怎么做它的动作。这个 skill 里是运行时（复制进每个 studio 的 `scripts/`）和写 studio 的说明。用它做的 studio 里，写小说的 `tome-novel` 就在这个 repo；另外两个（bug 溯源、定价）放在另一个 repo 里。

```sh
node skills/tome-studio-abstract/scripts/studio.mjs sync skills/tome-novel   # 把运行时复制进 studio 的 scripts/（studio 自己的脚本留着）；--check 只说哪些不一样
cd skills/tome-novel
node scripts/studio.mjs check [work]          # 语法，以及一个作品：东西、连线、格式问题、每条规则找到了什么
node scripts/studio.mjs new | open path/to/work   # 没在跑就启动页面，打印 {"url": "http://127.0.0.1:4852/w/<id>", …}
node scripts/studio.mjs comments path/to/work --wait   # 等人发评论或按动作，打印后结束
node scripts/studio.mjs comment-reply <id> "…"         # 回答；打印这一轮改了什么、哪些新东西等着收下
```

- **规则**由运行时用自己的小语言算（顺着链接读字段，`count`、`sum`、`incoming`、`prev`、`days` 等，碰不到外面）。**ask** 是人交给 agent 判断的问题。
- **动作**：agent 的进评论队列，照 studio 的 `SKILL.md` 做；脚本的马上在作品文件夹里跑，在线程里说做了什么。
- **一轮（turn）**：agent 或脚本改了的地方描绿，⌘Z 能撤（旧版本留在作品的 `.studio/`）；新写的东西画虚线，等你收下。
- 一个 studio 一个进程。只听 127.0.0.1（`studio.json` 的 port，没有就 4850，被占就往上找）；记录在 `~/.tome-<名字>/`。
- **测试**：`cd apps/studio && npm test`。

## 许可

MIT，见 [LICENSE](LICENSE)。`skills/tome-game/scripts/font/` 里是原样的 GNU Unifont 16.0.04，按它自己的许可（SIL Open Font License 1.1，以及带字体嵌入例外的 GNU GPL v2 或更高版本），见那里的 `NOTICE.md`。游戏里的 `art/font.hex` 是这套字体的一部分，按 SIL Open Font License。
