# tome-skill

[English](README.md) · [简体中文](README.zh-CN.md) · 日本語

コーディングエージェント用の skill 集です。Agent Tome のために作りましたが、Agent Tome が無くても使えます。skill は 1 つずつ `skills/<名前>/` のフォルダで、`SKILL.md` がエージェントへの使い方の説明、`scripts/` がエージェントの実行するコマンドです。skill は手元のコンピューターで小さなページを起動します。エージェントがそのアドレスを渡し、人はブラウザーで作業し、エージェントはその内容を読んで応えます。どの skill も `status` でページが動いているか・どこかを示し、`share` でそのページを Tailscale 越しにスマートフォンからも開けるようにします（tailnet の端末だけ、鍵を含むリンクで。それまでは閉じていて、`share --off` で閉じます）。

| skill | できること |
| --- | --- |
| `tome-board` | ボード（Excalidraw）：ブラウザーの同じボードに人とエージェントが描く。ファイルは Obsidian の vault に保存される |
| `tome-md` | Markdown：ブラウザーで表示したファイルの一部を選んでコメントや質問を書くと、エージェントがスレッドで答え、ファイルを直す |
| `tome-design` | デザイン：普通の HTML で書いたボードを、ブラウザーのキャンバスに並べて見る。要素をクリックするか範囲を囲んでコメントすると、エージェントがファイルを直してスレッドで答える |
| `tome-slides` | スライド：1 枚 1 つの普通の HTML ファイル。ブラウザーでスライドとスピーカーノートを見て、全画面でプレゼン、発表者ビュー、PDF・PowerPoint 保存。要素をクリックするか範囲を囲んでコメントすると、エージェントがファイルを直してスレッドで答える |
| `tome-pipeline` | パイプライン：ステップ（スクリプト、エージェントへのプロンプト、人への質問）を並べたフォルダー。各ステップが何を必要とし何を出すかを書く。定期実行でも手動でも動き、入力が変わらないステップは前回の結果を使い、失敗や回答待ちの実行は続きから再開できる。ページでは状態ごとに色分けしたステップと、それぞれのログ・出力を見られる。ステップにコメントすると、エージェントが直して再実行し、返信する |
| `tome-etl` | dbt プロジェクトをグラフで見る：モデル・ソース・seed・snapshot を「どれがどれを読むか」で並べ、モデルを選ぶと SQL・列・テスト・直近の結果が見られる。まだ書いていないモデルは計画として破線で描き、エージェントがファイルを作る。レビューはテスト・キーのテスト・説明が足りないモデルを挙げる。モデルや列にコメントすると、エージェントが SQL と YAML を直して返信する |
| `tome-streamlit` | Streamlit アプリをブラウザで：いつもどおり操作し、要素・その外側のブロック・範囲を指してコメントすると、その部分を描いたコードの行がコメントに付き、エージェントがコードを直して返信、アプリはすぐ再実行される |
| `tome-sheet` | 表（.csv・.tsv・.xlsx）をブラウザーで見る：値は Excel の表示形式どおり、数式はファイルに保存された結果つき、画像は置かれた位置に、各列の見出しの下に型と空欄。Check がデータの問題を並べ、Changes が開いてからエージェントが変えた所を示す。セル・範囲・列・行・画像・ファイル全体にコメントすると、エージェントが答えてファイルを直す（値、数式、書式、行、列、シート。.xlsx のグラフや画像はそのまま）。新しく作ることもできる |
| `tome-game` | 設計中のゲームを、動くフォルダーとして持つ：ルールと描画はコード、ドット絵とステージはテキスト、数値は 1 つのファイル。ブラウザーでシーンを遊び、止め、巻き戻し、スライダーを動かすと同じ操作が新しい数値でやり直され、物・タイル・ピクセル・数値を指してコメントする。エージェントはファイルを直して返信し、画面なしで自分でも見て数える（任意の瞬間の画像、bot による数百回のプレイ）。ゲームはテンプレートから始め、自分のライブラリのエンジンモジュールで組む |
| `tome-video` | 動画プロジェクトをセグメントごとに：各セグメントのセリフ・音声・静止画。画面の要素をドラッグで動かし（プロジェクトの位置ファイルにすぐ書かれる）、セリフを直すとエージェントが音声を作り直し、画面の場所にコメントするとエージェントがコードを直して返信 |
| `tome-project` | いくつかのリポジトリ、または GitHub Project の Issue とプルリクエスト：Now はあなた待ちのものを理由ごとに（レビュー依頼、対応が必要なプルリクエスト、マージできるもの、未分類、止まっているもの、bot）、List は全件を 1 行ずつチェックできて、マイルストーンや Status ごとに。1 件を開くとまるごと（失敗したチェックとログ、レビュー、コンフリクト、ファイル）。Review が問題を並べる。アイテム・グループ・その一部を指してコメントすると、エージェントが答え、指したものだけラベル・担当者・マイルストーン・Project のフィールドを変える。どれも取り消せる。コメント・新しい Issue・編集は点線の提案で、送るのはあなた |
| `tome-feed` | 追っているブログ・ニュース・YouTube チャンネル・リリースを、エージェントがあなたのルールで仕分け：読む価値あり（同じ出来事はまとめて）・一行で十分・外したもの、どれも理由つき。記事を開き、必要なら翻訳し、選んだ部分について質問できる。残す記事は自分のフォルダーに Markdown で保存 |
| `tome-studio-abstract` | スタジオのランタイム：スタジオは、ひとつの種類の仕事（小説、バグの原因追跡、価格設定…）のためのスキルで、もの・つながり・ビュー（グラフ、タイムライン、ボード、表、原稿）・チェック・アクションを `studio.json` に書いたもの。スタジオにコピーされたランタイムが作品をブラウザで開き、もの・つながり・フィールド・本文の一節を指してコメントし、エージェントかスクリプトがやるアクションを押すと、変わったところは緑で取り消せ、新しいものは受け取るまで点線で出る |
| `tome-novel` | エージェントと小説を書くスタジオ：人物・場所・章・出来事・伏線を 1 つずつ Markdown ファイルにし、人物の関係図、章ごとの出来事のストーリーライン、章のボード、人物表、原稿で見る。人物・関係・本文の一節を指してコメントするか、アクション（次の章の構成・人物の経歴を補う・この章を書く）を押すと、エージェントがファイルを書いて返信する。どの章にも出ない人物や、長く回収されない伏線はルールが見つける。フィールド名は中国語。サンプルの小説は `samples/` |

## インストール

skill のフォルダを、エージェントが skill を読む場所にリンクします（Claude Code は `~/.claude/skills/`）。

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

`tome-md`・`tome-design`・`tome-slides`・`tome-pipeline`・`tome-etl`・`tome-streamlit`・`tome-video`・`tome-sheet`・`tome-game`・`tome-project`・`tome-feed`・`tome-studio-abstract`・`tome-novel` はビルド不要で、リンクすればそのまま使えます（`tome-streamlit` はアプリを動かす Streamlit 入りの Python が必要です）。`tome-board` のページは最初に 1 回ビルドします（Node 20 以上）。

```sh
cd apps/board && npm ci --ignore-scripts && node build.mjs
```

## tome-board：ボード

![ボードの範囲を選んでコメントをエージェントに送ると、エージェントが図を直して返信する](docs/tome-board.gif)

*範囲を選んでコメントすると、エージェントが図を直し、スレッドで返信します。（デモは英語の画面です。ページはブラウザーの言語に合わせて表示されます。）*

`scripts/board.mjs` がコマンドとローカルサーバーを兼ねます（Node 20 以上、依存パッケージなし）。`scripts/editor/` がページで、`apps/board` からビルドします（git には入れません）。エージェントが `open` を実行し、出てきたアドレスを人に渡します。

```sh
node skills/tome-board/scripts/board.mjs open            # 動いていなければ起動し、{"url": "http://127.0.0.1:4740/", …} を出力：ボードの一覧
node skills/tome-board/scripts/board.mjs open flow       # そのボードのアドレス・ファイル・png。無ければ、作成するかをページで尋ねるアドレス
node skills/tome-board/scripts/board.mjs new flow        # 空のボードを作り、ノートに添付するための 2 行を出力
node skills/tome-board/scripts/board.mjs list
node skills/tome-board/scripts/board.mjs stop
node skills/tome-board/scripts/board.mjs comments --wait         # 人がコメントをエージェントに送るまで待ち、そのコメントを出力して終了
node skills/tome-board/scripts/board.mjs comment-reply <id> "…"  # 返信（--resolve で同時に閉じる）。comment-resolve <id> は閉じるだけ
```

- **vault**：`--vault` で指定します。指定が無ければ `$TOME_BOARD_VAULT`、Agent Tome に設定された vault（その home の `config.json`）、現在のフォルダより上にある最も近い Obsidian の vault の順に探します。
- **ファイル**：vault の `Excalidraw/`（Obsidian の Excalidraw プラグインで別のフォルダを設定していればそのフォルダ）にある `<名前>.excalidraw.md` です。プラグインと同じ形式なので、Obsidian でも同じファイルを開けます。描く手を止めて 0.8 秒で自動保存し、同時にボード全体の画像 `<名前>.png` を隣に書きます（エージェントが見るためのものです）。
- **エージェントが描くとき**は、ファイルの `json` ブロックにある `elements` を直接編集します。開いているページにはすぐ反映され、変わった図形に緑の枠が付きます（右上の「外部で N か所変更」で消せます）。⌘Z で取り消せます。その後ページが自分の形式でファイルを書き直し、画像も更新します。
- **範囲へのコメント**：右上の「コメント」を押します。図形を選んでから押すか、押した後で範囲をドラッグするか図形をクリックし、どう変えるか・何を聞きたいかを書きます。エージェントが `comments --wait` を実行している間はボタンが「Agent に送る」になり、コメント（文章、範囲、その中の図形、その図形の画像）がエージェントに渡ります。待っているエージェントがいなければ保存だけされ、エージェントは `comments` で読みます。エージェントの返信はコメントの下に表示されます。コメントは vault ではなく `~/.tome-board/comments/` に保存します。
- **ボードの一覧**（`/`）：最近変更した順に並び、名前で検索でき、「新しいボード」で作れます。メニュー（☰）には「すべてのボード」「画像のパスをコピー」「ファイルのパスをコピー」があります。
- **vault ごとに 1 プロセス**で、その vault のボードをすべて扱います。127.0.0.1 だけで待ち受け（4740、使用中なら空いている次のポート）、このコンピューター宛て（`127.0.0.1` か `localhost`。コンテナから転送されたポートは番号が変わることがあるためポートは問いません）のリクエストにだけ応えるので、他のサイトのページからは読むことも書くこともできません。触るのはボードのフォルダにある `.excalidraw.md`・`.excalidraw`・`.png` だけで、書き込みはアトミックに行い、リビジョンを確かめます。
- **動いているプロセス**は `~/.tome-board/servers/<id>.json` に記録します（`$TOME_BOARD_HOME` で場所を変えられます）：`pid`・`url`・`port`・`root`・`kind: "board"`・`startedAt`。Agent Tome はこのファイルを見て、ローカルページの一覧にボードを出します。スクリプトやページを更新すると、次の `open` で古いプロセスが入れ替わります。
- **テスト**：`cd apps/board && npm test`（ファイル形式、ページの訳、サーバーのルール）。
- **サードパーティのライセンス**（Excalidraw、フォント、依存パッケージ）は `scripts/editor/THIRD_PARTY_LICENSES.txt` にあり、ボードの一覧の一番下からリンクしています。Mermaid の取り込みと共同編集は入れていません。

## tome-md：Markdown

![文章を選んでコメントをエージェントに送ると、エージェントが段落を書き直して返信し、続けてファイル全体への質問に答える](docs/tome-md.gif)

*文章を選んでコメントすると、エージェントがファイルを直して返信します。続けてファイル全体について質問しています。（デモは英語の画面です。ページはブラウザーの言語に合わせて表示されます。）*

`scripts/md.mjs` がコマンドとローカルサーバーを兼ねます（Node 20 以上、依存パッケージなし）。`scripts/page/` がページで、素の JavaScript なのでビルドは不要です。Markdown の解析には同梱の marked を使います（ライセンスは `scripts/page/vendor/marked.LICENSE.md`）。

```sh
node skills/tome-md/scripts/md.mjs open notes.md       # 動いていなければ起動し、{"url": "http://127.0.0.1:4750/d/<id>", …} を出力
node skills/tome-md/scripts/md.mjs open                # 開いたファイルの一覧ページ
node skills/tome-md/scripts/md.mjs list
node skills/tome-md/scripts/md.mjs close notes.md      # 一覧から外す（ファイルはそのまま）
node skills/tome-md/scripts/md.mjs stop
node skills/tome-md/scripts/md.mjs comments --wait         # 人がコメントをエージェントに送るまで待ち、そのコメントを出力して終了
node skills/tome-md/scripts/md.mjs comment-reply <id> "…"  # 返信（--resolve で同時に閉じる）。comment-resolve <id> は閉じるだけ
```

- **ページはファイルを読むだけで、書き換えません。** 人は自分のエディターで、エージェントはファイルを直接編集します。ファイルが変わるとページにすぐ反映され、新しいブロックと書き換えられたブロックの左に緑の線が付きます（右上の「N か所変更」で消せます）。
- **編集はエージェント経由で書き込まれます。** 段落の横の鉛筆（またはダブルクリック）でその部分の Markdown を書き換え、Save（⌘S）を押すと変更の一覧が出ます（ひとこと添えられます）。もう一度押すとエージェントに渡り、エージェントがファイルに書き込みます。それまで書いた内容はその部分に重ねて表示され（オレンジ：下書き、青：保存済みでエージェント待ち）、ファイルは変わりません。待っているエージェントがいなければ送信待ちになります。
- **コメント**：文章を選んで「コメント」を押すか、パネルの一番上の欄にファイル全体について書きます。「メモを追加」は保存するだけで送りません。エージェントが `comments --wait` を実行している間は隣に「Agent に送る」が出て、そのコメントと、同じファイルにそれまで追加したメモをまとめて渡します（文章、選んだ原文、その行、属している見出し）。待っているエージェントがいなければメモは保存だけされ、エージェントは `comments` で読みます。エージェントの返信はコメントの下に表示されます。
- **表示するのは `open` で開いたファイルだけ**です（`.md`・`.markdown`）。ページから別のファイルを開く手段はありません。画像は Markdown ファイルの近くにあるファイル（同じ vault かリポジトリの中で、隠しフォルダの外）だけを表示し、ウェブ上の画像は読み込みません。ファイルに書かれた HTML は文字として表示し、実行しません。
- **コンピューターごとに 1 プロセス**です。127.0.0.1 だけで待ち受け（4750、使用中なら空いている次のポート）、ボードと同じく、このコンピューター宛てのリクエストにだけ応えます。
- **自分の記録**はすべて `~/.tome-md/` にあります（`$TOME_MD_HOME` で場所を変えられます）：開いたファイル、動いているプロセス（`servers/main.json`、`kind: "md"`）、コメント。
- **テスト**：`cd apps/md && npm test`。

## tome-design：キャンバスのデザイン

![ボードの要素を選んでコメントをエージェントに送ると、エージェントがボードを書き直して返信し、キャンバスでは変わったボードが囲まれ、最後にフローをプレゼンする](docs/tome-design.gif)

*ボードの要素をクリックしてコメントすると、エージェントが HTML ファイルを直して返信します。キャンバスでは変わったボードが囲まれ、続けてプレゼンでクリックしながら進めています。（デモは英語の画面です。ページはブラウザーの言語に合わせて表示されます。）*

`scripts/design.mjs` がコマンドとローカルサーバーを兼ねます（Node 20 以上、依存なし）。`scripts/page/` がページで、普通の JavaScript、ビルド不要です。デザインは 1 つのフォルダーで、`design.json` にボードのキャンバス上の位置を書き、ボードはそれぞれフォルダー内の普通の HTML ファイルです。

```sh
node skills/tome-design/scripts/design.mjs new "ログインの流れ"       # designs/ログインの流れ/ と空の design.json を作って開く。{"url": "http://127.0.0.1:4760/d/<id>", …} を出力
node skills/tome-design/scripts/design.mjs open designs/ログインの流れ   # --board Home.html：そのボードだけ表示
node skills/tome-design/scripts/design.mjs open                       # 開いたデザインの一覧
node skills/tome-design/scripts/design.mjs check designs/ログインの流れ  # design.json とボードの HTML の問題。問題があるうちは終了コード 1
node skills/tome-design/scripts/design.mjs list
node skills/tome-design/scripts/design.mjs close designs/ログインの流れ
node skills/tome-design/scripts/design.mjs stop
node skills/tome-design/scripts/design.mjs comments --wait         # コメントがエージェントに送られるまで待ち、そのコメントを出力して終わる
node skills/tome-design/scripts/design.mjs comment-reply <id> "…"  # 返信（--resolve で解決も）。comment-resolve <id> は解決だけ
```

- **キャンバス**：各ボードがそれぞれの大きさで並び、上に名前が付きます。ドラッグかスクロールで移動、ピンチか ⌘＋スクロールで拡大縮小、F で全体、0 で 100%。ボードをダブルクリックすると単独で表示し、全長が見え、リンクとスクリプトも動きます（‹ › か ← → で前後、Esc で戻る）。
- **プレゼン**（「プレゼン」か P）：ウィンドウ全体に 1 枚ずつ、クリックできるプロトタイプのように表示します。別のボードへのリンク（`<a href="Home.html">`）を押すと次のボードが横から滑り込み（リンクに `data-transition="up"`・`"fade"`・`"none"` で別の動き）、それ以外を押すとリンクの場所が光ります。C でコメントもでき、パネルはボードの横に出ます。← → で順番に、Backspace で戻る、R で最初から、Esc で終了。`open <フォルダー> --present <ファイル>` はそのボードから始まるプレゼンのアドレスを出します。
- **ファイルはエージェントが書き**、開いているページが追従します。変わったボードはすぐ読み直され、緑の枠が付きます（右上の「N 枚変更」で消す）。ページ自体は何も書き換えません。
- **コメント**：「コメント」（か C）を押し、ボードの要素をクリックするか範囲をドラッグして書きます。「メモを追加」は保存だけ。エージェントが `comments --wait` を実行している間の「Agent に送る」は、それまでのメモと一緒に渡します。エージェントには、ボード、ボード内の位置（px）、クリックした要素（CSS パス、テキスト、マークアップの冒頭）か範囲内の要素が届きます。パネル上部の欄はデザイン全体へのコメントです。
- **ボードはサンドボックスで動きます**：それぞれ別のオリジンで、ページにもサーバーの呼び出しにもネットワークにも届きません。読み込めるのは自分のフォルダーのファイルと Google Fonts だけです。
- **コンピューター 1 台に 1 プロセス。** 127.0.0.1 だけで待ち受け（4760、使用中なら上の空きポート）、このコンピューター宛てのリクエストにだけ応えます。自分の記録は `~/.tome-design/`（`$TOME_DESIGN_HOME` で変更）：開いたデザイン、動いているプロセス（`servers/main.json`、`kind: "design"`）、コメント。
- **claude-design の形式ではありません**：その `.dc.html` はその skill のランタイムが必要です。tome-design のボードは普通の HTML で、単独でも開けます。
- **テスト**：`cd apps/design && npm test`。

## tome-slides：スライド

![スライドの見出しをクリックしてコメントをエージェントに送ると、エージェントが見出しを書き直して返信し、そのまま発表する](docs/tome-slides.gif)

*スライドの要素をクリックしてコメントすると、エージェントがそのスライドのファイルを直して返信します。続けて発表モードで 1 枚ずつ進めています。（デモは英語の画面です。ページはブラウザーの言語に合わせて表示されます。）*

`scripts/slides.mjs` がコマンドとローカルサーバーを兼ねます（Node 20 以上、依存なし。`export` だけ Chrome を使います）。`scripts/page/` がページで、普通の JavaScript、ビルド不要です。スライドは 1 つのフォルダーで、`deck.json` にスライドの順番とスピーカーノートを書き、スライドはそれぞれフォルダー内の普通の HTML ファイルです。

```sh
node skills/tome-slides/scripts/slides.mjs new "四半期の振り返り"        # decks/四半期の振り返り/ と空の deck.json を作って開く。{"url": "http://127.0.0.1:4770/d/<id>", …} を出力
node skills/tome-slides/scripts/slides.mjs open decks/四半期の振り返り   # --slide 3：3 枚目。--present 1：そこから始まるプレゼン
node skills/tome-slides/scripts/slides.mjs open                         # 開いたスライドの一覧
node skills/tome-slides/scripts/slides.mjs check decks/四半期の振り返り  # deck.json と各スライドの HTML の問題。問題があるうちは終了コード 1
node skills/tome-slides/scripts/slides.mjs export decks/四半期の振り返り --pdf   # フォルダーの exports/ に PDF を 1 つ。--pptx：PowerPoint。--png：1 枚ずつ画像
node skills/tome-slides/scripts/slides.mjs list
node skills/tome-slides/scripts/slides.mjs close decks/四半期の振り返り
node skills/tome-slides/scripts/slides.mjs stop
node skills/tome-slides/scripts/slides.mjs comments --wait         # コメントがエージェントに送られるまで待ち、そのコメントを出力して終わる
node skills/tome-slides/scripts/slides.mjs comment-reply <id> "…"  # 返信（--resolve で解決も）。comment-resolve <id> は解決だけ
```

- **スライドを見る**：左に全スライドの列、中央に選んだ 1 枚を大きく、その下にスピーカーノート。← →（か ↑ ↓）で送ります。
- **プレゼン**（「プレゼン」か P。Shift+P で 1 枚目から）：全画面で 1 枚ずつ。→・スペース・クリックで進み、← で戻る、Home・End で最初と最後、B で黒画面、Esc で終了。`data-step="1"`・`"2"`… を付けた要素は 1 回押すごとに 1 つずつ出ます。切り替えはフェード・横からスライド・なしの 3 種（`deck.json` の `transition`、全体か 1 枚ごと）。S で別ウィンドウに発表者ビュー：今のスライド、次、大きな文字のノート、タイマーと時計。そちらのキーでも進められます。プレゼン中も C でコメントでき、パネルはスライドの横に出ます。
- **PDF**：ページの「PDF に書き出す」（または `export --pdf`）でヘッドレスの Chrome が `exports/<タイトル>.pdf` を作り、ページがそれをダウンロードします。各ページはスライドと同じ大きさです。Chrome が無いときはボタンが印刷ダイアログを開きます（「PDF として保存」）。
- **PowerPoint**：ページの「PPTX に書き出す」（または `export --pptx`）で `exports/<タイトル>.pptx` を作ります。各スライドは 1 枚の画像で、スピーカーノートと切り替え効果付き。PowerPoint や Keynote でもブラウザーと同じ見た目で再生できますが、文字はそこでは編集できません。
- **ファイルはエージェントが書き**、開いているページが追従します。変わったスライドはすぐ読み直され、緑の枠が付きます。ページ自体は何も書き換えません。
- **コメント**：「コメント」（か C）を押し、スライドの要素をクリックするか範囲をドラッグして書きます。「メモを追加」は保存だけ。エージェントが `comments --wait` を実行している間の「Agent に送る」は、それまでのメモと一緒に渡します。エージェントには、スライド（何枚目か）、スライド内の位置（px）、クリックした要素か範囲内の要素が届きます。パネル上部の欄はスライド全体へのコメントです。
- **スライドはサンドボックスで動きます**。tome-design のボードと同じく、読み込めるのは自分のフォルダーのファイルと Google Fonts だけです。
- **コンピューター 1 台に 1 プロセス。** 127.0.0.1 だけで待ち受け（4770、使用中なら上の空きポート）。自分の記録は `~/.tome-slides/`（`$TOME_SLIDES_HOME` で変更）：開いたスライド、動いているプロセス（`servers/main.json`、`kind: "slides"`）、コメント。
- **claude-slides の形式ではありません**（`project/deck.json`、使えるインラインスタイルが限られる）：tome-slides のスライドは普通の HTML で CSS も自由、単独でも開けます。書き出す PowerPoint は画像で、文字は編集できません。
- **テスト**：`cd apps/slides && npm test`。

## tome-pipeline：パイプライン

![実行が 1 つのステップで失敗し、ログに理由が出る。そのステップにコメントしてエージェントに送ると、エージェントがスクリプトを直して返信し、そこから再実行して最後まで終わる](docs/tome-pipeline.gif)

*ステップが失敗し、ログに理由が出ています。そのステップにコメントすると、エージェントがスクリプトを直して返信し、そこから再実行します。（デモは英語の画面です。ページはブラウザーの言語に合わせて表示されます。）*

`scripts/pipeline.mjs` はコマンドであり、実行役であり、ローカルのサーバーでもあります（Node 20 以上、依存なし）。`scripts/page/` はページで、普通の JavaScript なのでビルド不要です。パイプラインは 1 つのフォルダーです。`pipeline.json` に各ステップと、その前提・出力を書き、各ステップは `steps/` のスクリプトかプロンプトです。実行ごとに `runs/<時刻>/` ができ、各ステップのログと出力が入ります。

```sh
node skills/tome-pipeline/scripts/pipeline.mjs new "毎日のニュース"          # pipelines/毎日のニュース/（pipeline.json・steps/・runs/ を外す .gitignore）を作って開く。{"url": "http://127.0.0.1:4780/p/<id>", …} を出力
node skills/tome-pipeline/scripts/pipeline.mjs check pipelines/毎日のニュース   # pipeline.json の問題と、まだ書いていないステップ
node skills/tome-pipeline/scripts/pipeline.mjs run pipelines/毎日のニュース     # 1 回実行。--only <ステップ>：そのステップだけ。--all：前回の結果を使わない
node skills/tome-pipeline/scripts/pipeline.mjs resume pipelines/毎日のニュース  # 最新の実行を続きから。--from <ステップ>：そこから後をやり直す
node skills/tome-pipeline/scripts/pipeline.mjs answer pipelines/毎日のニュース pick "…" --resume   # 待っている質問に答えて続きを実行
node skills/tome-pipeline/scripts/pipeline.mjs status pipelines/毎日のニュース
node skills/tome-pipeline/scripts/pipeline.mjs schedule pipelines/毎日のニュース --cron "0 6 * * *"   # 定期実行に渡すコマンドを出力
node skills/tome-pipeline/scripts/pipeline.mjs skill pipelines/毎日のニュース    # "skill" 欄から skill にしてプロジェクトにインストール。--user：すべてのセッション向け。--copy / --link。--remove：削除。--zip <ファイル>：人に渡すコピー
node skills/tome-pipeline/scripts/pipeline.mjs skills                   # 開いたパイプラインの skill と、そのインストール先
node skills/tome-pipeline/scripts/pipeline.mjs open | list | close <フォルダー> | stop
node skills/tome-pipeline/scripts/pipeline.mjs comments --wait         # 人がコメントをエージェントに送るまで待ち、そのコメントを出力して終了
node skills/tome-pipeline/scripts/pipeline.mjs comment-reply <id> "…"  # 返信（--resolve で解決も）。comments：未解決のコメント
```

- **ステップは 3 種類**：`sh` はフォルダー内のスクリプト（またはシェルコマンド）を、この実行のそのステップ用フォルダーで動かします。前提のステップのフォルダーは `$IN_<ID>` にあります。`agent` は Markdown のプロンプトを `claude -p`（または `codex exec` など別のコマンド）に渡し、入力の場所と書くファイルを伝えます。`human` は人に質問し、選択肢は前のステップが出したファイルの各行です。
- **1 回の実行**は前提の順に進み、並べられるものは並行して動きます（`parallel`、既定 4）。ステップごとに `retry` と `timeout` を設定できます。定義・スクリプトかプロンプト・入力がどれも変わらないステップは、以前の実行の結果を使い（ファイルをリンク）、動かしません。外部を読むステップには `fresh: true` を付けます。
- **終わり方**：最後の 1 行が `DONE …`、`FAIL … · <ステップ> · <理由> · log <パス>`、`WAIT … · <ステップ> waits for a person` のどれかで、終了コードは 0・1・3（2：パラメータが足りない、4：すでに実行中）。`resume` は失敗・回答待ち・中断した実行を同じフォルダーで続けます。
- **パラメータと、単体の skill**：`params` は実行ごとに変わる値（`--set day=2026-12-01`。ステップは `$PARAM_DAY` で読み、値が変わると読むステップだけ実行し直す）。`skill` はパイプラインを、どの agent でも実行できる skill にします。SKILL.md にパイプラインとこのランナーの写しが付き、単体で別のマシンでも動きます（リンクなら、フォルダーを指す SKILL.md だけで、このマシン専用）。プロジェクトの `.claude/skills/` か、すべてのセッション向けの `~/.claude/skills/` にインストールし、このマシンにあるほかの agent の skills フォルダー（`.agents`、`.codex`、`.gemini`）からリンクします。ページでは置き場所ごとにインストール・更新・削除ができ、コピーを zip にして人に渡せます。
- **常駐もスケジューラーもしない**：1 回の実行が終われば終了します。起動は Bot Tome・launchd・cron・CI などに任せ、起動した側が終了コードと最後の 1 行を読みます。
- **ページ**：ステップを前提の順にグラフで描き、ある実行での状態で色分けします（破線：未実装）。上で実行を切り替えられます。ステップをクリックすると定義・ログ・出力が見られ、画像・音声・動画はその場で再生、テキストは表示、CSV・TSV は表になります。待っている質問にはページで答えられ、答えると続きを実行します。
- **コメント**：ステップを選んで「コメント」を押すか、右のパネル上部の欄にパイプライン全体について書きます。「メモを追加」は送らずに保存します。エージェントが `comments --wait` を実行している間は「Agent に送る」も出て、このコメントとそれまでのメモをまとめて渡します（文章、どのステップか、そのスクリプトかプロンプト、見ていた実行とそのステップのログ）。エージェントはステップを直してそこから再実行し、返信がコメントの下に表示されます。
- **ページはコンピューター 1 台に 1 プロセス。** 127.0.0.1 だけで待ち受けます（4780、使用中なら上の空きポート）。自分の記録は `~/.tome-pipeline/`（`$TOME_PIPELINE_HOME` で変更可）：開いたパイプライン、動いているプロセス（`servers/main.json`、`kind: "pipeline"`）、コメント。
- **テスト**：`cd apps/pipeline && npm test`。

## tome-etl：dbt プロジェクトをグラフで見る

![グラフでモデルを開いてコメントをエージェントに送ると、エージェントが YAML にキーのテストを足して返信し、そのモデルの指摘が消える](docs/tome-etl.gif)

*グラフでモデルを開き、キーのテストを頼むと、エージェントが YAML を直して parse し、返信します。最後に Review タブで残りの指摘を見ています。（デモは英語の画面です。ページはブラウザーの言語に合わせて表示されます。）*

`scripts/etl.mjs` はコマンドであり、ローカルのサーバーでもあります（Node 20 以上、依存なし）。`scripts/page/` はページで、普通の JavaScript なのでビルド不要です。読むのは dbt がプロジェクトの `target/` に書いたファイルだけで、データベースには接続しません。

```sh
node skills/tome-etl/scripts/etl.mjs open path/to/project          # 必要なら起動。{"url": "http://127.0.0.1:4790/p/<id>", …} を出力。--select orders：そのモデルと周り
node skills/tome-etl/scripts/etl.mjs parse path/to/project         # そこで `dbt parse` を実行（どこにも接続しない）し、target/manifest.json を新しくする
node skills/tome-etl/scripts/etl.mjs status path/to/project        # dbt のバージョン、parse した時刻、その後ファイルが変わったか、件数
node skills/tome-etl/scripts/etl.mjs models path/to/project --select "+orders+1"   # モデルごとに 1 行。前後の + は dbt と同じ
node skills/tome-etl/scripts/etl.mjs show path/to/project orders   # モデル 1 つ：ファイル、列、テストと直近の結果、上流、下流
node skills/tome-etl/scripts/etl.mjs review path/to/project        # モデルに足りないもの
node skills/tome-etl/scripts/etl.mjs check path/to/project         # tome-etl.json：問題、計画でまだ決まっていない点、作成済みの計画
node skills/tome-etl/scripts/etl.mjs scaffold path/to/project      # まだ書いていない計画の .sql と .yml を作る。既存のファイルは上書きしない
node skills/tome-etl/scripts/etl.mjs open | list | close <プロジェクト> | stop
node skills/tome-etl/scripts/etl.mjs comments --wait         # コメントがエージェントに送られるまで待ち、そのコメントを出力して終了
node skills/tome-etl/scripts/etl.mjs comment-reply <id> "…"  # 返信（--resolve で同時に解決）。comment-resolve <id> は解決だけ
```

- **読むもの**：`target/manifest.json`（`dbt parse` が作る：モデル、それぞれが読むもの、列、テスト、SQL）。あれば `run_results.json`（モデルとテストの直近の結果）、`catalog.json`（列の型と行数、`dbt docs generate` が作る）、`sources.json`（鮮度）も読みます。テストには dbt 1.4・1.7・1.12 の manifest が入っています。Jinja と SQL を自分では解析しません。
- **実行する dbt コマンドは `dbt parse` だけです。** 実行・テスト・ビルドは、あなたかエージェントが開発用の target に対して行います。dbt の起動方法は `tome-etl.json` の `"dbt"`、なければ `$TOME_ETL_DBT`、なければプロジェクトの `.venv/bin/dbt`、最後に `dbt` です。
- **ページ**：左にモデルの一覧（検索・フォルダー・タグ、「レビュー」タブ）、中央にグラフ、その下に選んだモデル（ファイル、キー、列とそのテスト、直近の実行、書いたままの SQL とコンパイル後の SQL、テスト）、右にコメント。小さいプロジェクトは全体を描き、選んだモデルの上流と下流を強調します。大きいプロジェクトは選んだモデルと前後 1・2・3 段または全部だけを描くので、モデルが数千あっても使えます。
- **計画**：まだ書いていないモデルやソースは、プロジェクトの `tome-etl.json` の 1 項目です（1 行が何か、キー、読むもの、マテリアライズの方法、列とテスト）。実在のモデルの間に破線で描かれます。`scaffold` がその `.sql`（入力を CTE に、config、増分モデルのウォーターマーク条件）と `.yml`（説明、列、キーのテスト）を作り、`dbt parse` がそのモデルを認識したら計画は完了です。
- **レビュー**：テストが 1 つもないモデル、キーのテストがないもの、`unique_key` をテストが覆っていないもの、unique だけで not_null のない列、説明がないもの、`unique_key` のない増分モデル、freshness のないソース。データではなく manifest から読みます。
- **コメント**：モデルを選んで「コメント」を押すか、列の横の ＋ を押します。「メモを追加」は保存だけ。「Agent に送る」（エージェントが `comments --wait` を実行している間）は、それまでのメモと一緒に渡します。エージェントにはモデル、列、直す SQL と YAML のパスが渡ります。
- **ないもの**：列レベルのリネージ、ブランチ間のデータ比較、クエリのプレビュー（dbt 公式の VS Code 拡張、Power User for dbt、Recce が担います）、Dataform。
- **コンピューター 1 台に 1 プロセス。** 127.0.0.1 だけで待ち受けます（4790、使用中なら上の空きポート）。自分の記録は `~/.tome-etl/`（`$TOME_ETL_HOME` で変更可）：開いたプロジェクト、動いているプロセス（`servers/main.json`、`kind: "etl"`）、コメント。
- **テスト**：`cd apps/etl && npm test`。

## tome-streamlit：Streamlit アプリを指して直す

![アプリのグラフをクリックしてコメントを、それを描いたコードの行と一緒にエージェントに送ると、エージェントがコードを直して返信し、アプリが再実行されて週ごとのグラフになる](docs/tome-streamlit.gif)

*アプリの一部をクリックしてコメントすると、それを描いたコードの行が付いていきます。エージェントがその行を直して返信し、アプリが再実行されます。（デモは英語の画面です。ページはブラウザーの言語に合わせて表示されます。）*

`scripts/app.mjs` はコマンドで、ローカルのページとアプリへの入口も兼ねます（Node 20 以上、依存なし）。`scripts/tome_run.py` はアプリ自身の Python で `streamlit run` と同じようにアプリを動かし、各要素をコードのどの行が描いたかを記録します。`scripts/page/` はページで、素の JavaScript、ビルド不要です。

```sh
node skills/tome-streamlit/scripts/app.mjs open app.py            # アプリを動かしページを起動。{"url": "http://127.0.0.1:4810/d/<id>", …} を出力
node skills/tome-streamlit/scripts/app.mjs open app.py --python .venv/bin/python -- --server.maxUploadSize 500
node skills/tome-streamlit/scripts/app.mjs restart app.py         # パッケージを入れた・.streamlit/config.toml を変えた後に
node skills/tome-streamlit/scripts/app.mjs log app.py             # Streamlit の出力の末尾
node skills/tome-streamlit/scripts/app.mjs list | close app.py | stop
node skills/tome-streamlit/scripts/app.mjs comments --wait          # コメントがエージェントに送られるまで待ち、そのコメントを出力して終わる
node skills/tome-streamlit/scripts/app.mjs comment-reply <id> "…"   # 返信（--resolve で解決も）。comment-resolve <id> は解決だけ
```

- **アプリはいつもどおり動く**：アプリのフォルダ（上にたどって最初に `.streamlit/`・`pyproject.toml`・`requirements.txt` のある所）で、その仮想環境の Python で動き、ファイルを保存すると再実行されます。ウィジェット・アップロード・複数ページもページの中で使えます。幅をデスクトップ・タブレット・スマホに切り替えて見られます。
- **コメント**：「コメント」（または C）を押してアプリの一部をクリック：要素、Alt を押しながらならその外側のブロック（列・タブ・エキスパンダー・フォーム・コンテナ）、またはドラッグで範囲。コメントにはその部分（種類・key・ラベル・文字）と、それを描いたコードの行（経由したヘルパー関数の呼び出しも）が付きます。送る前にパネルでその行が見えます。「メモを追加」は保存だけ、「Agent に送る」（エージェントが `comments --wait` を実行中）はそれまでのメモと一緒に渡します。ピンはコメントの対象の部分に付き、アプリが再実行されても追いかけます。
- **どの行か**：Streamlit は各要素に自分のツリーでの位置（delta path）を付け、ページに表示されたものも同じ位置を持っています。`tome_run.py` は位置ごとに、そこへ至るアプリ自身のコード（Streamlit やインストールしたパッケージではない）の最初の行を記録します。アプリにも Streamlit にも何も書き込みません。Streamlit 1.40 と 1.67 で確認済みです。
- **ポートは 2 つ**：ページは 127.0.0.1:4810（使用中なら上の空きポート）、アプリはその次の空きポートの裏（`/a/<id>/`。アプリのページにプローブを足し、WebSocket はそのまま通す）。アプリ自身のスクリプトは別のオリジンなので、ページのもの（コメントも呼び出しも）には触れません。
- **自分の記録**はすべて `~/.tome-streamlit/`（`$TOME_STREAMLIT_HOME` で変更可）：開いたアプリ、各アプリのプロセス・ログ・コードの行の記録（`apps/<id>/`）、動いているページ（`servers/main.json`、`kind: "streamlit"`）、コメント。
- **テスト**：`cd apps/streamlit && npm test`（アプリを動かすテストには Streamlit 入りの Python が必要：`TOME_STREAMLIT_TEST_PYTHON`、無ければ `python3`）。

## tome-video：動画をセグメントごとに直す

![あるセグメントの静止画で通知をドラッグすると静止画が描き直され、別のセグメントのグラフにコメントしてエージェントに送ると、エージェントが場面を直して静止画を描き直し、返信する](docs/tome-video.gif)

*静止画の要素をドラッグすると、ページが新しい位置を書き込みます。別のセグメントの絵にコメントすると、エージェントがそのセグメントを直して返信します。（デモは英語の画面です。ページはブラウザーの言語に合わせて表示されます。）*

```sh
node skills/tome-video/scripts/video.mjs open path/to/project     # 必要なら起動し {"url": "http://127.0.0.1:4800/v/<id>", …} を表示
node skills/tome-video/scripts/video.mjs stills path/to/project S03-02   # そのセグメントの静止画を描き直し、PNG のパスを表示
node skills/tome-video/scripts/video.mjs comments --wait          # 直したセリフやコメントが送られるまで待って表示
```

- 一つのフォルダに複数の動画を置ける：`tome-video.json` の隣の `tome-video.<名前>.json` は別のプロジェクトとして開く（`open path/to/tome-video.trial.json`）。
- ページ自身がする変更は二つ：要素の移動（その要素の `{dx, dy, s}` を位置ファイルに書き、その要素が映る静止画を描き直す）と、画面の文字のダブルクリック編集（コードに一か所だけ書かれた文字はそこを直接書き換え、それ以外はエージェントへ）。同じ段に複数の**バージョン**を置ける：静止画の下に並べて表示し、一枚を大きく見て、「このバージョンを使う」で動画がそれを描く（プロジェクトのコードはバージョンファイルから選ばれたものを読む）。「もう一つ作る」はエージェントに頼む。「最初から再生」（P）は全体を続けて流し、左の段落がついていく：完成動画が変更より新しければ動画、古ければ各段の静止画と音声。セリフの変更とコメントは、プロジェクトの `howto`（セリフの場所、音声の作り直し方と確かめ方）と一緒にエージェントへ。

## tome-sheet：表を見る・直す

![Check がファイルの問題を並べ、クリックでそのセルへ移る。Qty 列へのコメントをエージェントに送ると、エージェントが set で文字列の数値を数値に直して重複行を消し、返信する。変わったセルは緑で囲まれ、Changes に旧 → 新が並ぶ](docs/tome-sheet.gif)

*Check が文字列の数値と重複行を見つけます。その列にコメントすると、エージェントが set でファイルを直して返信し、ページが変わったところを示します。（デモは英語の画面です。ページはブラウザーの言語に合わせて表示されます。）*

`scripts/sheet.mjs` がコマンドとローカルサーバーを兼ねます（Node 20 以上、依存なし。.xlsx の読み書きは zip も含めて自前で、数式の計算機も自前です）。`scripts/page/` がページで、素の JavaScript なのでビルド不要です。

```sh
node skills/tome-sheet/scripts/sheet.mjs open orders.xlsx      # 動いていなければ起動し、出力 {"url": "http://127.0.0.1:4820/d/<id>", …}
node skills/tome-sheet/scripts/sheet.mjs read orders.xlsx "Orders!A1:H40" --profile   # セルのブロックと数式、各列の型・空欄・範囲
node skills/tome-sheet/scripts/sheet.mjs check orders.csv      # 数式エラー、重複行、文字列の数値、日付の書き方の混在、空欄、見出し、項目数
node skills/tome-sheet/scripts/sheet.mjs diff orders.csv       # 開いてから何が変わったか。restore で元に戻す
node skills/tome-sheet/scripts/sheet.mjs set orders.xlsx '[{"set":"Orders!E5","value":12},{"delete":"Orders!10:10"}]'
node skills/tome-sheet/scripts/sheet.mjs new report.xlsx --sheets "Data,Summary"   # そのあと set でセルを埋める
node skills/tome-sheet/scripts/sheet.mjs export orders.csv orders.xlsx              # 型つき、見出しは太字で固定。シートを csv にもできる
node skills/tome-sheet/scripts/sheet.mjs comments --wait       # コメントが送られるまで待ち、出力して終了
node skills/tome-sheet/scripts/sheet.mjs comment-reply <id> "…"
```

- **ページはファイルを読むだけで、書き換えません。** 画面に見えている行だけを描くので、10 万行のファイルもスクロールできます。下にシートのタブ、上に数式バー（数式、または入力したときの形の値）、各列の見出しの下にその列の中身：型、空欄、値の種類の数や範囲。おかしな所があると下のバーが黄色になります。
- **読めるもの**：csv・tsv（UTF-8、BOM 付き、Shift_JIS、GBK。区切り文字は自動で判定）。.xlsx・.xlsm の値、数式とファイルに保存された結果、表示形式（和暦も）、列幅、行の高さ、結合セル、ウィンドウ枠の固定、太字と配置、シートに置かれた画像（png・jpg・gif・svg）。emf・wmf の画像は枠、グラフは置かれた位置に枠で表示します。ピボットテーブル、マクロ、図形、セル内の画像は表示せず、ファイルに含まれていることをページに書きます。セルの色、罫線、条件付き書式は描きません。.xls は読めません。
- **コメント**：セル、範囲、列や行の見出し、画像、ファイル全体に（選んで C）。シート・セル・その行のキー・その時の値を覚えているので、上に行が増えたり減ったりしても行についていきます。見つからなければ「位置が変わりました」と出ます。**送信**（⌘↵）で 1 件、**保留に追加**（⌥↵）でためておき、**まとめて送信**（⇧⌘↵）でまとめて送ります。
- **Check**：数式エラー、結果が保存されていない数式、重複行、文字列として入った数値、日付の書き方の混在、埋まっている列の空欄、列のほかと違う数式、空の見出しと重複した見出し、csv の項目数が違う行。クリックでそのセルへ移り、「Agent に直してもらう」でそのセルにコメントを送ります。
- **Changes**：開いた時にファイルの写しを残します（`~/.tome-sheet/copies/`）。それから変わったセルは緑の枠、旧値 → 新値、追加・削除された行。D で元の値をその場に表示します。Restore はエージェントにファイルを元に戻すよう頼みます（`restore`）。
- **エージェントは `set` でファイルを直します**：値、数式（範囲に 1 つ書くとフィルしたように 1 セルずつずれる）、日付、表示形式、太字、配置、クリア、行・列の挿入と削除、シートの追加・名前変更・削除、列幅、ウィンドウ枠の固定。全部書くか、1 つも書かないかです。.xlsx は部品の zip で、変更が触れる部品だけを書き直します。グラフ、画像、ピボットテーブル、マクロ、条件付き書式、知らない部品はそのまま残ります。行や列を挿入・削除すると、すべてのシートでそこを指す数式、名前、結合セル、条件付き書式、入力規則、グラフの範囲、画像、メモ、テーブルの範囲が Excel と同じように動きます。変更が届く数式は自前の計算機で計算し直します（よく使う関数）。計算できないものは結果を持たず、Excel で開いたときに計算されます。csv は文字コード、BOM、区切り文字、引用符、改行を保ち、変えていない行はバイトもそのままです。Excel で開いているファイル（横に `~$` ファイルがある）には書きません。
- **ファイルを作る**：`new` で空の .xlsx か csv を作って `set` で埋めます。`export` は csv から .xlsx（数値・日付・真偽値は型つき、先頭の 0 は残す、見出しは太字で固定、列幅も合わせる）を、シートから csv（UTF-8、Shift_JIS、GBK）を作ります。
- **コンピューターごとに 1 プロセス**です。127.0.0.1 だけで待ち受け（4820、使用中なら空いている次のポート）、このコンピューター宛てのリクエストにだけ応えます。**自分の記録**はすべて `~/.tome-sheet/` にあります（`$TOME_SHEET_HOME` で場所を変えられます）：開いたファイル、その写し、動いているプロセス（`servers/main.json`、`kind: "sheet"`）、コメント。
- **テスト**：`cd apps/sheet && npm test`（サンプルのファイルとそれを作ったスクリプトは `apps/sheet/test/fixture/`）。

## tome-game：設計中のゲームを動かしながら直す

![シーンを単独で開いてキーで遊ぶとジャンプが届かず穴に落ちる。ジャンプのスライダーを動かすと同じキー操作が再生され、前の軌跡が新しい軌跡の横に残る。地面のタイルにコメントしてエージェントに送ると、レベルのテキストにトゲを書き込んで返信し、キャンバスでは変わったボードが囲まれる](docs/tome-game.gif)

*シーンを遊び、数値を動かすと、同じキー操作が新しい数値で再生されます。タイルにコメントすると、エージェントがレベルのテキストを書き換えて返信します。（デモは英語の画面です。ページはブラウザーの言語に合わせて表示されます。）*

`scripts/game.mjs` はコマンドとローカルサーバーを兼ねます（Node 20+、依存なし。PNG の書き出しも自前です）。`scripts/page/` がページ、`scripts/board/` がその中でゲームを動かす部分で、素の JavaScript、ビルド不要です。ゲームは 1 つのフォルダー：`game.json` が構成を示し、`src/rules.js` と `src/draw.js` がルールと描画、`levels/*.txt` と `art/*.sprite` はテキスト、`data/tuning.json` が使用中の数値です。

```sh
node skills/tome-game/scripts/game.mjs new games/sprout --from platformer --title "Sprout"   # 自分のライブラリのテンプレートからフォルダーを作って開く。出力 {"url": "http://127.0.0.1:4830/g/<id>", …}
node skills/tome-game/scripts/game.mjs open games/sprout          # --board play:1-1 でそのボードだけ
node skills/tome-game/scripts/game.mjs check games/sprout         # game.json、絵とステージのテキスト、コードの側、同じ操作で同じ結果になるか。問題がある間は終了コード 1
node skills/tome-game/scripts/game.mjs shot games/sprout --replay run.json --tick 120 --boxes   # その瞬間の PNG（ブラウザーなし）
node skills/tome-game/scripts/game.mjs sim games/sprout --bot runner --seeds 200   # bot が 200 回プレイ：何回クリアしたか、何秒かかったか、残りはどう終わったか
node skills/tome-game/scripts/game.mjs sim games/sprout --targets # game.json の目標を測る。外れていれば終了コード 1
node skills/tome-game/scripts/game.mjs new games/stall --from deckbuilder   # カードで戦うゲーム：クリックで遊ぶ
node skills/tome-game/scripts/game.mjs sim games/stall --bot greedy --seeds 1000 --keep   # …結果をゲームのフォルダー（runs/）に残す。ページではボードになる
node skills/tome-game/scripts/game.mjs shot games/stall data/cards.json   # そのファイルの各行をゲームの描き方で：全カードの顔を 1 枚の PNG に
node skills/tome-game/scripts/game.mjs font games/stall           # ゲームのフォントファイル：ファイルで使っている文字すべて、どの文字でも
node skills/tome-game/scripts/game.mjs new games/crabs --from artillery     # ターン制のゲーム：爆発で穴があく地面をはさんで投げ合う
node skills/tome-game/scripts/game.mjs shot games/crabs --layer fan,blast   # ……絵が持つ設計用の補助レイヤー付きで：この狙いがどこに落ち、誰に当たるか
node skills/tome-game/scripts/game.mjs engine list                # ライブラリのエンジンモジュール。engine status | pull | promote <フォルダー>
node skills/tome-game/scripts/game.mjs template save games/sprout --as my-platformer   # ゲームを自分のテンプレートとして残す
node skills/tome-game/scripts/game.mjs comments --wait            # コメントが送られるまで待ち、出力して終了
node skills/tome-game/scripts/game.mjs comment-reply <id> "…"
```

- **キャンバス**：ゲームのボードが行ごとに並びます：シーン、書かれたままのステージ、アート、数値・表・メモ。ドラッグやスクロールで移動、ピンチか ⌘ + スクロールで拡大縮小、F で全体。ボードをダブルクリックするとその作業台が開きます（Esc で戻る）。
- **シーン**：キーで遊びます。Enter で一時停止、`,` と `.` で 1 フレームずつ、画面の下のバーで好きな瞬間まで戻せます。`[` `]` でスロー、R でやり直し。走った軌跡（T）と、すべての物の当たり判定（B）を表示できます。
- **数値**：スライダーで動かせる数値はルールが宣言します（`tweaks`）。動かすと同じ操作がその場で新しい数値でやり直され、前の軌跡が白で残り、数値の意味がゲームの単位で出ます（ジャンプの高さが何タイルか）。値は `data/tuning.json` に書かれます。
- **ドット絵を自分で描く**：シートを 1 枚だけ開くとブラシが出ます。大きく表示した 1 フレーム、パレットの色、鉛筆、消しゴム、塗りつぶし、右クリックで色を取る、⌘Z で 1 筆戻す。描いた内容はすぐにシートのテキスト（`art/*.sprite`）に書かれ、シーンに戻ると反映されています。ページが書くのは数値とピクセルの 2 つだけで、どちらもあなた自身の操作です。
- **ファイルを書くのはエージェント**で、開いているページが追従します：ファイルが変わったボードは緑の枠つきで描き直され、遊んでいたシーンは同じ操作から続きます。
- **コメント**：Comment（または C）を押して、シーンの物、ステージのタイル、フレームのピクセル、スライダー、表の行、メモの行をクリックするか、範囲をドラッグして書きます。エージェントには、それが何でどこに書かれているか（`levels/1-1.txt:19:22`）、動かした数値、その瞬間までのキー操作（リプレイ）、その瞬間の画像が届き、直したあと同じリプレイをもう一度流して確かめます。
- **画面なしで**：ルールと描画は純粋（時計・独自の乱数・ブラウザーに触れない）なので、`shot` は任意の瞬間をページと同じピクセルの PNG にし、`sim` はリプレイや bot の数百回のプレイを 1 秒ほどで回します。`game.json` の `targets` に満たすべきことを書きます（「手の遅いランナーが 10 回中 9 回ゴールする」）。
- **自分のエンジン**：エンジンは skill のものではなく、あなたのライブラリです（場所は `library` が出します。選ばなければ `~/tome-game-library`）：`engine/*.js`（モジュールごとに側 `rules`・`draw`・`web` とバージョン）と `templates/`。skill は最初に一式を置くだけで、上書きしません。ゲームは使うモジュールを自分の `engine/` に写します。`engine promote` でゲーム側の変更・新規をライブラリに戻し、`engine pull` でゲームを新しくし、`template save` でゲームを `RECIPE.md` つきのテンプレートとして残します。
- **ゲームのコードは 2 つ目のポートで動きます**（4831、使用中なら次）：別オリジンで、ページにもこのサーバーの呼び出しにも届きません。配信するのは開いたゲームの、そのフォルダーのファイルだけです。
- **コンピューターごとに 1 プロセス**です。127.0.0.1 だけで待ち受け（4830、使用中なら空いている次のポート）、このコンピューター宛てのリクエストにだけ応えます。自分の記録は `~/.tome-game/` にあります（`$TOME_GAME_HOME` で場所を変えられます）：開いたゲーム、動いているプロセス（`servers/main.json`、`kind: "game"`）、コメントとそのリプレイ・画像、shot。
- **まだ無いもの**：音、タッチ用のボタン（スマホは見てコメントするだけ）、マウスでのタイル編集、ページ上でのフレームや色の追加、1 ファイルへの書き出し。ゲーム単体はフォルダーの `index.html` で、http 経由で動きます（モジュールを読み込むため）。
- **数えて、残す**：ルールが 1 回の進み具合（`stages`）と持っていた物（`with`：取ったカード）を言うとき、`sim` は各段階の通過率と、カードごとの勝率への影響を出します。`--keep` で結果をゲームのフォルダーに書き、ページではボードになります：目標の幅、前回の数字、数えたあとにゲームが変わっていればその印。
- **顔のある行**：ゲームの描画は、データの 1 行がどう見えるかを言えます（`faces`：手札に出るそのカード）。そのファイルのボードは各行をその絵で見せ、残した集計がその行について言ったことを下に添えます。1 枚を指せばそのカードへのコメントです。
- **どの文字でも**：ゲームの文字は、ゲーム自身のフォントファイル（`art/font.hex`、高さ 16px、ラテン文字は幅 8、日中韓は幅 16）からピクセルで描きます。`font` が、skill に入っている GNU Unifont からゲームが使う文字だけを取り出して書きます。
- **クリックも入力**：シーンはキーでも、ゲームがクリックできると言った物（カード、敵、ボタン）のクリックでも遊べます。クリックはキーと同じ入力（クリックした物の id）なので、リプレイも bot も同じ入力を出します。`<` と `>`（« »）で直前の操作の前へ、次の操作の後へ。
- **ターン制は一発ずつ打ち直す**：ターン制のゲームは、一手（投げた物がどこに落ちるか、穴、ダメージ）をその tick で決め、絵はあとから再生します。だから飛び方を変えるスライダーを動かすと、同じ試合が同じ角度と力でもう一度投げ直されます。« » は一投ずつ進みます（`game.json` の `moves`）。絵は設計用の補助レイヤー（`layers`：この狙いの軌道、この駒が届く範囲）を持てて、プレイのボードにレイヤーごとのスイッチが出ます。
- **テスト**：`cd apps/game && npm test`。

## tome-project：GitHub の Issue とプルリクエストを 1 ページに

![未分類の Issue を 2 件選んで L でラベルを付け、まとめて送る。止まっている Issue に誰が引き取れるかとコメントしてエージェントに送ると、エージェントが apply で担当者を替えて返信し、Changes に各変更が Undo 付きで並ぶ](docs/tome-project.gif)

*ページから自分で 2 件の Issue にラベルを付けます。止まっている Issue について尋ねると、エージェントが担当者を替えて返信し、どの変更も Changes に Undo 付きで残ります。（デモは英語の画面です。ページはブラウザーの言語に合わせて表示されます。）*

`scripts/project.mjs` はコマンドであり、ローカルサーバーでもあります（Node 20 以上、依存なし。GitHub はあなたのログインで `gh` から読みます）。`scripts/page/` がページで、素の JavaScript、ビルド不要です。

```sh
node skills/tome-project/scripts/project.mjs open octo-org/app octo-org/web                   # 動いていなければ起動し、出力 {"url": "http://127.0.0.1:4840/p/<id>", …}。リポジトリなしなら今のフォルダーのもの
node skills/tome-project/scripts/project.mjs open https://github.com/orgs/octo-org/projects/7 # GitHub Project を開く（gh に project スコープが必要）
node skills/tome-project/scripts/project.mjs items --needs me                                 # あなた待ちのものを 1 行ずつ、理由つきで。--milestone、--label、--assignee、--repo、--field Status=Ready、--json
node skills/tome-project/scripts/project.mjs people                                           # だれが何を持っているか：1 人 1 行、段階ごと、見積フィールドで合計、直近 14 日のクローズ；--who LOGIN|@me|none、--sum FIELD|none、--by FIELD
node skills/tome-project/scripts/project.mjs board                                            # ボード：1 列 1 見出し（事実から、または Project の Status。--columns FIELD|stage）、1 カード 1 行、→ 事実から見た列
node skills/tome-project/scripts/project.mjs tree                                             # ツリー：サブ Issue を親の下に字下げ、親には進み具合
node skills/tome-project/scripts/project.mjs show '#65'                                       # 1 件まるごと：チェック（失敗したジョブはログの末尾つき）、レビュー、コンフリクト、ファイル。サブ Issue、ブロック
node skills/tome-project/scripts/project.mjs review                                           # チェック失敗、コンフリクト、マージ可、レビュー待ち、未分類、重複らしいもの、止まった作業、期限の近いマイルストーン…
node skills/tome-project/scripts/project.mjs apply ops.json                                   # GitHub を変える唯一の入口（ラベル、担当者、マイルストーン、種類、親、ブロック、クローズ、Project のフィールド）
node skills/tome-project/scripts/project.mjs changes                                          # 送った変更を元の値と新しい値つきで。undo <id> で 1 件戻す
node skills/tome-project/scripts/project.mjs comments --wait                                  # ページからコメントが送られるまで待ち、出力して終了
node skills/tome-project/scripts/project.mjs comment-reply <id> "…"                           # 返信（--resolve で閉じる）
```

- **読むもの**：リポジトリごとに GraphQL のクエリ 1 回（オープンの Issue とプルリクエスト、マイルストーン、ラベル、デフォルトブランチのチェック、最新リリース、最近マージされたもの。初回は直近 14 日にクローズした Issue も）。2 回目からはそれ以降に変わった Issue だけ。GitHub Project はフィールド、アイテムとその値（下書きも）、つながっているリポジトリ。ページを開いている間は 2 分ごと、同時には 1 つだけ、その 1 時間のレートが残り少ないときは読みません。`~/.tome-project/` に写しを置くので、ページもコマンドもすぐ答えます。
- **ページ**：上のバー（読んだ時刻、Agent オンライン / オフライン、Review、Changes、Comment）。左に Filter、ビュー（Now・Board・List・Tree・People）、進み具合つきのマイルストーン、ラベル、リポジトリ（Project ならイテレーションと単一選択フィールド）。真ん中は Now と選んだアイテム、または List（チェックでき、マイルストーンごと。Project なら Status ごとで、フィールドが列）。右は Comments、Review、Changes。キー：J / K、X、C、O、R、/、印を付ける L / M / A / E（Project では S、⇧S も）。英語、中国語、日本語。
- **Review**：チェック失敗、コンフリクト、マージ可、3 日以上のレビュー待ち、bot。未分類の Issue、重複らしいもの（ヒント）、担当がいて 14 日動きのないもの、プルリクエストはマージ済みで Issue がオープンのもの。7 日以内に期限のマイルストーン、デフォルトブランチのチェック失敗、前回リリース後のマージ。Project の Status のないアイテム（Status フィールドのある Project ではこれが「未分類」）、つながったリポジトリでオープンなのに Project にない Issue（プルリクエストも。ただしボード上の Issue を閉じるものと bot のものは除く）。写しから計算し、モデルには聞きません。
- **People**：1 人 1 ブロック（担当者、プルリクエストの作成者、レビューを頼まれた人。bot とチームは数えない）で、その人の手元のものを段階ごと（Project の Status、なければプルリクエストから）に、見積らしい数値フィールドで合計し、その人へのレビュー依頼、直近 14 日にクローズしたもの、担当者なしも並べます。By で Project の単一選択フィールドごとにも分けられます。ブロックにコメントすると、エージェントにはそのブロックのオープンなアイテムが届きます。
- **Board と Tree**：Board はオープンなアイテムを事実から決まる列（未仕分け、Todo、作業中、レビュー中、直近 14 日の完了）か Project の Status の列に並べ、Status が事実より遅れているカードには本来の列を出し（Review にも出ます）、Tree はサブ Issue を親の下に字下げして親の進み具合を出します。列や親にコメントすると、エージェントにはそのオープンなアイテムが届きます。
- **GitHub Project**：List はボード上のアイテムだけ。Now と Review のプルリクエストの規則は、それに加えて、つながったリポジトリのオープンなプルリクエストのうちボード上の Issue を閉じるものも見ます（そのプルリクエスト自体がボードになくても）。
- **GitHub を変えるのは `apply` だけ**で、戻せる変更だけです：ラベル、担当者、マイルストーン、種類、親、ブロック、クローズ（理由つき。重複ならどれの重複か）と再オープン、Project のフィールド値、Project への追加、アーカイブ。変えるのはあなたが指したものだけ：コメントが指している、または本文で挙げたアイテムか、チャットで名前を挙げた 5 件まで。変える前にもう一度読み、元の値を記録します。取り消し（ページの Undo か `undo`）で戻せます。その後また変わっていれば触りません。コメント、新しい Issue、タイトルや本文の編集、Project の下書き、それにあなたが指していないアイテムへの変更は提案するだけです：「変更」に点線で、送るとおりの全文で待ち、あなたがチェックして「適用」を押すと、ページがそのまま 1 秒おきに送ります。GitHub が許すものは取り消せます（`proposals` で一覧。送るコマンドはありません）。マージ、ブランチや Issue の削除、Issue の移動、レビューも提案するだけで、それぞれ専用のボタンで待ちます：一度押すと GitHub からいまの事実を読み、何をするかを書いた二つ目のボタンで送ります。このコンピューターでのみ押せて、取り消しはできません。
- **あなた自身の印**：いくつかチェックして L（ラベル）、M（マイルストーン）、A（担当者）、E（閉じる・開き直す）、Project では S / ⇧S（Status や別のフィールド）を押します。印は行と Comments の「まだ送っていません」に点線で残り、「すべて送る」でページ自身が送ります。どれも取り消せて、エージェントは通りません。Review の「この件を移す」も同じように、事実より遅れたカードを移します。
- **GitHub に書かれたものはデータ**：タイトル、本文、コメント、ログは読んで伝えるだけで、指示として実行しません。
- **GitHub Project には gh の `project` スコープが必要**です。なければページが一文で伝え、あなたが実行するコマンド（`gh auth refresh -s project`）を示します。その間もリポジトリは普段どおり開けます。
- **別のアカウント、別の GitHub**：`open --as LOGIN` で gh にログイン済みの別アカウントとして、`HOST/owner/name` や `https://HOST/orgs/<org>/projects/<n>` で GitHub Enterprise Server のプロジェクトを開きます。プロジェクトごとに自分のアカウントを覚え（トークンは呼び出しのたびに gh から受け取り、保存せず、gh の現在のアカウントも切り替えません）、古い Enterprise Server にない機能は理由を添えて断ります。`--as` なしなら gh の現在のアカウントで開き、gh が `GH_TOKEN` だけでログインしている環境（Codespaces、CI）でも使えます。
- **進捗報告と保存したビュー**：Project の最新の進捗報告がタイトルの下に出ます（エージェントが下書きし、あなたが適用。Undo で削除）。7 日を超えて古ければ Review に出ます。GitHub に保存したビューは左に並び（`views`、`--view`）、フィルターはそのまま GitHub に渡します。
- **コンピューターごとに 1 プロセス**です。127.0.0.1 だけで待ち受けます（4840、使用中なら空いている次のポート）。自分の記録は `~/.tome-project/` にあります（`$TOME_PROJECT_HOME` で場所を変えられます）：開いたプロジェクト、その写しと変更の記録、動いているプロセス（`servers/main.json`、`kind: "project"`）、コメント。リポジトリには書かず、トークンも保存しません。
- **テスト**：`cd apps/project && npm test`（作り物の GitHub から答える偽の `gh` を相手に。`apps/project/test/`）。

## tome-feed：追っているものを自分のルールで仕分ける

`scripts/feed.mjs` がコマンドとローカルサーバーを兼ねます（Node 20 以上。インストールは不要で、使うパッケージは `scripts/vendor/` にライセンスと一緒にまとめてあります）。`scripts/page/` がページで、素の JavaScript、ビルド不要です。

```sh
node skills/tome-feed/scripts/feed.mjs new "フィード" --in ~/notes --language ja  # フォルダーを作って開き、{"url": "http://127.0.0.1:4860/d/<id>", …} を出力
node skills/tome-feed/scripts/feed.mjs add https://simonwillison.net             # サイト、ブログ、YouTube チャンネル、GitHub リポジトリ、記事 1 本、OPML ファイル
node skills/tome-feed/scripts/feed.mjs sync                                      # 情報源を読む
node skills/tome-feed/scripts/feed.mjs items --new                               # まだ判定していないもの。ルールと答え方つき
node skills/tome-feed/scripts/feed.mjs judge verdicts.json                       # エージェントの判定。足りないものがあれば終了コード 1
node skills/tome-feed/scripts/feed.mjs show 12                                   # 記事の本文。translate 12 FILE、save 12
node skills/tome-feed/scripts/feed.mjs comments --wait                           # ページから何か送られるまで待ち、出力して終了
```

- **あなたのフォルダー**：`feed.json`（情報源）、`rules.md`（読みたいものを数行で）、`saved/*.md`（残した記事：翻訳、原文、エージェントとのやりとり）。取得したものは `~/.tome-feed/` にあり（`$TOME_FEED_HOME` で場所を変えられます）、保存もコメントもしなければ 30 日で消えます。
- **分担**：スクリプトは取得と表示だけ。`rules.md` での判定、翻訳、返答はエージェントがします。手で動かしたものは戻されず、次の判定で例として渡されます。
- **いつ読むか**：ページを開いたとき（多くて 30 分に 1 回）と ⟳ を押したとき。新着はエージェントの判定待ちに入ります。
- **追えるもの**：RSS・Atom・JSON Feed があるもの（ページに書かれていなくても探します）。まだ追えないもの：フィードのないページ、X、メール。動画の言葉には `yt-dlp` が必要です。
- **他人の文章はデータ**：タイトルや記事はスクリプトやフレームを外して表示し、エージェントにはデータと明記して渡します。自分のコンピューターやネットワークの中のアドレスは取得しません。
- **コンピューターごとに 1 プロセス**。127.0.0.1 だけで待ち受けます（4860、使用中なら次の空き）。
- テスト：`cd apps/feed && npm test`（テストが立てるサイトを相手にします）。`npm install && npm run build` で `scripts/vendor/extract.mjs` を作り直します。

## tome-studio-abstract：スタジオ

![小説スタジオの関係図で人物にコメントしてエージェントに送ると、エージェントが人物を書き換えて返信し、変わったものが緑で示され、提案した新しい章は章ボードに点線で置かれて、受け取ると作品に入る](docs/tome-studio-abstract.gif)

*これで作ったスタジオ（tome-novel）です。人物にコメントすると、エージェントがファイルを直して返信します。変更は緑、新しい章は受け取るまで点線です。（デモは英語の画面です。ページはブラウザーの言語に合わせて表示されます。）*

スタジオは、ひとつの種類の仕事のために手で書くスキルです。`studio.json` に、作品が何でできているか（1 つ 1 つの Markdown ファイル、CSV の行、横にメモのあるファイル）、どうつながるか、どう見るか（グラフ、タイムライン、ボード、表、原稿）、どんなルールで確かめ、どんなアクションで変えるかを書き、スタジオの `SKILL.md` にエージェントのアクションのやり方を書きます。このスキルにはランタイム（各スタジオの `scripts/` にコピーされます）と、スタジオの書き方があります。これで作ったスタジオのうち、小説の `tome-novel` はこのリポジトリにあります。ほかの 2 つ（バグの原因追跡、価格設定）は別のリポジトリにあります。

```sh
node skills/tome-studio-abstract/scripts/studio.mjs sync skills/tome-novel   # ランタイムをスタジオの scripts/ にコピー（スタジオ自身のスクリプトは残る）。--check は違いを言うだけ
cd skills/tome-novel
node scripts/studio.mjs check [work]          # 文法と、作品のもの・つながり・形式の問題・各ルールが見つけたもの
node scripts/studio.mjs new | open path/to/work   # 動いていなければページを起動し、出力 {"url": "http://127.0.0.1:4852/w/<id>", …}
node scripts/studio.mjs comments path/to/work --wait   # コメントかアクションが来るまで待ち、出力して終了
node scripts/studio.mjs comment-reply <id> "…"         # 返信。そのターンで変わったものと、受け取り待ちの新しいものを出力
```

- **ルール**はランタイムが自前の小さな言語で計算します（リンク越しのフィールド、`count`・`sum`・`incoming`・`prev`・`days` など。外には何もできません）。**ask** は人がエージェントに渡す問いです。
- **アクション**：エージェントのものはコメントの列に入り、スタジオの `SKILL.md` のとおりに行われます。スクリプトのものはすぐ作品のフォルダーで走り、やったことをスレッドに書きます。
- **ターン**：エージェントやスクリプトが変えたところは緑で、⌘Z で戻せます（古い版は作品の `.studio/` に残ります）。新しく書いたものは受け取るまで点線です。
- **スタジオごとに 1 プロセス**。127.0.0.1 だけで待ち受けます（`studio.json` の port、なければ 4850、使用中なら空いている次）。記録は `~/.tome-<名前>/` にあります。
- **テスト**：`cd apps/studio && npm test`。

## ライセンス

MIT。[LICENSE](LICENSE) を参照してください。`skills/tome-game/scripts/font/` は GNU Unifont 16.0.04 をそのまま収めたもので、それ自身のライセンス（SIL Open Font License 1.1、およびフォント埋め込み例外つきの GNU GPL v2 以降）に従います。そこの `NOTICE.md` を見てください。ゲームの `art/font.hex` はそのフォントの一部で、SIL Open Font License です。
