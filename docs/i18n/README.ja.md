# LousIA

[English](../../README.md) · [Português](README.pt-BR.md) · [Español](README.es.md) · **日本語** · [简体中文](README.zh-CN.md) · [Русский](README.ru.md)

Claude（Desktop または Code）にホワイトボードを与える **MCP** サーバーです。Claude と会話すると、Claude が LousIA のツールを呼び出し、ローカルのページ（[Excalidraw](https://github.com/excalidraw/excalidraw) で作成）に図がリアルタイムで描かれていきます。

![授業をリアルタイムで描く LousIA](../demo.gif)

Claude のサブスクリプションで動作し、Anthropic の API キーは不要です。元の設計メモ（ポルトガル語）は [tutor-lousa-ia.md](../tutor-lousa-ia.md) にあります。

> Claude が読むツールの説明と授業の指示はブラジル・ポルトガル語で書かれているため、授業はデフォルトでポルトガル語になります。別の言語で教えるよう Claude に頼めば、その言語で教えてくれます。

## クイックスタート

必要なもの：**Node.js 22 以上**と、Claude Desktop または Claude Code。

```bash
git clone <このリポジトリ> lousia
cd lousia
npm install
npm run build        # web/dist（ページ）と dist/server.js（MCP サーバー）をビルド
```

サーバーを Claude に追加し（下記）、**「REST API の仕組みをホワイトボードに描きながら説明して」**と頼んでから、**http://localhost:5175** を開きます。

### 推奨：サーバーをサービスとして動かす

サーバーは 1 つだけ常時起動し、すべてのチャットがそこに接続します（ポートの取り合いも、Claude Desktop の再起動も不要）：

```bash
npm run service install   # Windows（WinSW、管理者ターミナルで実行）、Linux（systemd のユーザーサービス）、macOS（launchd）
npm run mcp:config        # Claude Desktop に貼り付ける設定（mcp-remote 経由）と Claude Code のコマンドを表示
```

http://127.0.0.1:5175/health で確認できます。PM2、MCP Inspector、Uptime Kuma、Tailscale については [deploy/README.md](../../deploy/README.md) を参照してください。

### 別の方法：Claude にサーバーを起動させる

**Claude Code**

```bash
claude mcp add lousia -- node "/path/to/lousia/dist/server.js"
```

**Claude Desktop**：`claude_desktop_config.json` を開き（設定 → 開発者 → 設定を編集）、次を追加します：

```json
{
  "mcpServers": {
    "lousia": {
      "command": "node",
      "args": ["/path/to/lousia/dist/server.js"],
      "env": { "LOUSA_PORT": "5175" }
    }
  }
}
```

保存したら Claude Desktop を再起動してください。

## 設定

すべての変数は任意で、[.env.example](../../.env.example) に説明があります。Desktop 設定の `env` ブロックで指定するか、`.env.example` をプロジェクトのルートに `.env` としてコピーします。サーバーは起動時に `.env` を読み込み、Desktop 設定の値が優先されます。

| 変数 | 用途 | 既定値 |
|---|---|---|
| `LOUSA_PORT` | ホワイトボードのポート | `5175` |
| `LOUSA_MODOS` | ツールのグループ：`basic`、`languages`、`exam`、`flashcards`、`obsidian` または `all` | `basic` |
| `LOUSA_ARCHIVE` | `1` で新しい授業を始めるときに前の授業を保存し、`board_archive` を有効にする | オフ |
| `LOUSA_OBSIDIAN` | Obsidian の保管庫（vault）のパス | — |
| `LOUSA_PASTAS_IMAGENS` | ローカル画像に使えるフォルダー（`;` 区切り） | なし |
| `LOUSA_DADOS_DIR` / `LOUSA_CACHE_DIR` | データフォルダーと画像キャッシュのフォルダー | `.lousa-cache` |
| `LOUSA_ORIGENS` | ページの追加 https オリジン（例：`tailscale serve` のアドレス） | なし |

## ツール

| ツール | 入力 | 内容 |
|---|---|---|
| `board_step` | `nodes?`, `edges?`, `notes?`, `tables?`, `highlight?`, `zoom?` | **メインのツール：** 授業の 1 ステップ（1 つのアイデア）を 1 回の呼び出しでまとめて適用します。一部でも不正なら何も適用されません。`tables`：`{id, title?, columns（2〜5、先頭が空なら行ラベル）, rows（最大 12）}`。同じ `id` で置き換え |
| `board_clear` | `title` | 新しい授業を始める（`LOUSA_ARCHIVE=1` なら前の授業を保存） |
| `board_image` | `id`、`source`（URL またはローカルファイル）**または** `svg`（最大 20 KB）、`caption`、`size?: "small" \| "medium" \| "large"` | 画像、または Claude が描いた SVG を、キャプション付きで図の**ノードとして**配置 |
| `board_search_image` | `term`（英語） | Wikimedia Commons で自由に使える画像を検索し、URL とライセンス付きの候補を返す |
| `board_delete` | `ids: string[]` | 要素を削除（ノードを消すとその接続も消える）。存在しない id は警告になる |
| `board_edit` | `id`、`text?`、`size?`、`adjust?: "increase" \| "decrease"`、`color?`、`place?` \| `next_to?` \| `below?` \| `auto?` | テキスト・サイズ・色を変更、または要素を移動（`auto` で自動レイアウトに戻す） |
| `board_highlight` | `id`、`style?: "circle" \| "underline" \| "blink"`、または `place?` / `x`、`y`（0〜1）と `radius?` | 一時的な強調（約 3 秒）。`place` や `x,y` を使うと要素の**内側**の点を丸で囲む（例：地図上の州）。状態は変わらない |
| `board_zoom` | `target: id \| "all"`、`level?`（1 = 100%） | カメラを要素に寄せる、またはボード全体に戻す |
| `board_view` | — | レイアウトを Claude が確認できるよう、ボードを画像として取得 |
| `board_read` | `detail?: "summary" \| "full"` | ボードの要約：id 付きの要素、接続、メモ、表、**ユーザーの書き込み**（新しい順。それぞれが覆う・触れる・近くにある要素付き） |
| `board_correction` | `wrong`、`right`、`explanation?`、`language: "en" \| "es"`、`id?` | `languages` モード：**添削**の列に書く |
| `board_vocabulary` | `word`、`translation`、`example`、`language`、`id?` | `languages` モード：単語カード |
| `board_hide` / `board_reveal` | `ids`（reveal では `"all"` も可） | `exam` モード：レイアウトを変えずに要素を「?」で隠し、あとで表示する |
| `board_flashcards` | `extras?: {front, back}[]` | `flashcards` モード：授業を間隔反復のカードにする |
| `board_archive` | `action: "list" \| "delete"`、`file?`、`all?` | `LOUSA_ARCHIVE=1` のときのみ：保存した授業を一覧表示、または完全に削除 |
| `obsidian_search` / `obsidian_save_lesson` | `query` / `summary?` | `obsidian` モード：ノートを検索し、授業をノートとして保存 |

使える値：
- ノードの `kind`：`actor`、`process`、`data`、`concept`、`external`。
- メモの `style`：`keyword`、`list`、`formula`。
- テキストの `size`：`small`、`medium`、`large`、`title`。
- `place`：`center`、`top`、`bottom`、`left`、`right`、`top_left`、`top_right`、`bottom_left`、`bottom_right`。
- 色：決まった名前のパレット（`black`、`grey`、`blue`、`red`、`green`…）。16 進数は使わない。

Claude は**座標を渡しません**。レイアウトは自動（ELK）です。エラーは `isError` 付きで返り、何を直せばよいかを伝えます。

### ページ上で

- **フレーミング：** 変更のたびにカメラがボード全体を収めます。ズームやパンをすると 15 秒間止まります。
- **書き込み：** **あなた**が描いたものは「書き込み」としてサーバーに送られ、それぞれが覆う・触れる要素も記録されます。Claude はこれで「これは何？」に答えます（`board_read`）。
- **手での編集：** ページで授業の要素を消すとサーバーからも消え、移動（や画像のサイズ変更）は保存されます。
- **ライブラリ：** Excalidraw のライブラリパネル（右上）で `.excalidrawlib` ファイルを読み込めます。

### Obsidian

保管庫のパスを **`LOUSA_OBSIDIAN`** に設定し、`obsidian` モードを有効にします。

- **`obsidian_search`：** `.md` ノートをタイトル（重み大）と本文で検索し、Claude が `[[ノート名]]` を引用できるよう抜粋付きで上位 5 件を返します。`.obsidian/` と `.trash/` は無視します。
- **`obsidian_save_lesson`：** `LousIA/YYYY-MM-DD - <タイトル>.md` を作成し、要約、概念、関係、メモ、添削、単語、フラッシュカード（*Spaced Repetition* プラグインの `表::裏` 形式）と、`LousIA/anexos/` に**ボードの PNG** を保存します。
- **安全性：** 読み書きは**保管庫の中だけ**です。外部へのリンクは無視され、既存のノートは上書きされません。

### フラッシュカード

- デッキは `.lousa-cache/flashcards.json` にあり、カードごとに SM-2 のスケジュールを持ちます。
- **復習：** ページの **「Revisar (N)」** ボタンで今日が期限のカードを開きます。
- **Anki：** `http://localhost:5175/api/flashcards.csv` で全カード（`表;裏`）をダウンロードできます。
- **安全性：** API は LousIA 自身のページからの回答だけを受け付けます（`Origin` を確認）。

### 画像

- **ノードとして：** 画像は図のノードになり、12 ノードの上限に数えられ、`id` で接続できます。
- **ダウンロード：** **サーバー**がダウンロード・検証し、`.lousa-cache/imagens/<sha256>.<ext>` に保存します。ページは `http://localhost:5175/images/...` から読み込みます。
- **検証：** 公開された `http(s)` のみ（プライベート IP は DNS 経由も含めて拒否し、リダイレクトも再確認）。種類は中身で判定し、上限は 5 MB・10 秒です。
- **SVG：** サニタイズ済み（`script`、`foreignObject`、`on*` イベント、`<style>`、外部リンクなし）で、すべてをブロックする CSP 付きで配信します。
- **ローカルファイル：** `LOUSA_PASTAS_IMAGENS` のフォルダー内のみ（フルパスで指定）。

### ボードの保存

- 状態は `.lousa-cache/lousa.json` にあり、変更のたびに（デバウンスとアトミック書き込みで）保存され、起動時に読み込まれます。
- ファイルが壊れていた場合：ボードは空で始まり、壊れたファイルは `lousa.json.bad` として残されます。
- `LOUSA_ARCHIVE=1` なら、`board_clear` が前の授業を `.lousa-cache/historico/` に保存します。
- 古いバージョンで保存したファイル（ポルトガル語のフィールド名）は開くときに変換されます。

### トークンの節約

ツールの定義は Claude への**すべての**メッセージに含まれるため、LousIA は小さく保っています：
- 「教師用マニュアル」はサーバーの指示（[instructions.ts](../../server/src/interfaces/mcp/instructions.ts)）で 1 回だけ送られます。
- `LOUSA_MODOS` で使うグループだけを有効にできます。
- `board_step` で 1 つのアイデアを 1 回の呼び出しで適用します。
- アーカイブは既定でオフで、`board_archive` も一覧から外れます。
- ツール一覧が予算（基本モードで 2,600 トークン）を超えるとテストが失敗します。

## 教師スキル（Claude Desktop）

[skills/professor-lousia/](../../skills/professor-lousia) は、ホワイトボードでの教え方を Claude に教えます：授業の流れ、教師の口調、生徒のコマンド、題材ごとの進め方、各エラーへの対処。

1. `npm run skill` で `dist/professor-lousia.zip` を作成します。
2. Claude Desktop：設定 → 機能 → スキル → zip をアップロード。
3. フォルダーを変更したら、もう一度 `npm run skill` を実行して再アップロードします。

スキルが存在しないツールに触れると、テスト [skill.test.ts](../../tests/server/interfaces/mcp/skill.test.ts) が失敗します。

## 開発

```bash
npm run dev          # サーバー（5175、自動リロード）＋ http://localhost:5173 のホットリロード付きページ
npm run demo         # 別のターミナルで：Claude の役をして REST API の授業をする
npm run record:demo  # デモを docs/demo.gif に録画（Chrome と ffmpeg が必要）
npm run export:anki  # フラッシュカードを Anki（.apkg）に書き出す（Python と pip install -r scripts/requirements.txt が必要）
npm run stats        # 学習の記録：月ごとの授業、繰り返す間違い、フラッシュカード（Python）
npm test             # Vitest（tests/）
npm run check        # 型チェック＋lint＋フォーマット＋テスト
npm run knip         # 使われていないコードと依存関係
```

ポート 5175 がすでに別の LousIA に使われている場合（Desktop と Code を同時に開いている、または `dev` と `demo`）、2 つ目のインスタンスは**リレー**になり、自分のボードを 1 つ目に送ります。ページは 1 つで、最新の授業が表示されます。

プルリクエストを開く前に [CONTRIBUTING.ja.md](CONTRIBUTING.ja.md) をお読みください。

## アーキテクチャ

```
server/src/
  domain/          授業の純粋なルール。ディスクもネットワークも使わない（board/、layout/、flashcards/）
  application/     BoardStore：操作キュー、レイアウト、配信
  infrastructure/  ディスク（storage/）、画像、Obsidian、デッキ、ログ、.env
  interfaces/      mcp/（ツールと指示）、http/（ページ、API、WebSocket、リレー）、bridge/
  main.ts          エントリーポイント
web/src/
  app/             App.tsx（Excalidraw と接続）
  canvas/          シーンの純粋なビルダー（ノード、矢印、メモ、添削、表）とシーンの適用
  interaction/     カメラ、強調、ユーザーの変更（削除、移動、書き込み）、レイアウト報告
  sync/            WebSocket 接続
  review/          フラッシュカードの復習
shared/board.ts    サーバー ↔ ページの契約（zod）
tests/             server/ と web/ と同じ構成
```

**レイヤーのルール**（oxlint で確認）：`domain` は外部から何も import せず、`application` は `domain` だけを使い、`infrastructure` は `interfaces` を使いません。

**WebSocket：**
- サーバーは常にボード全体を、配置済みの状態で送ります（`{type: "snapshot", version, board}`）。
- 状態に含まれないコマンド：`camera`、`highlight`、`circle`、`export_png`。
- ページは手で行った書き込み（`{type: "markups"}`）、削除（`{type: "delete"}`）、移動（`{type: "move"}`）を送ります。

**ログ**は常に stderr に出ます。stdout は MCP の通信路だからです。

## ライセンス

[MIT](../../LICENSE) © PedroKeita。サードパーティのコンポーネントはそれぞれのライセンスに従います：[NOTICE.md](../NOTICE.md) を参照してください。
