# LousIA へのコントリビュート

[English](../../.github/CONTRIBUTING.md) · [Português](CONTRIBUTING.pt-BR.md) · [Español](CONTRIBUTING.es.md) · **日本語** · [简体中文](CONTRIBUTING.zh-CN.md) · [Русский](CONTRIBUTING.ru.md)

ご協力ありがとうございます。バグ報告、アイデア、翻訳、コード、どれも歓迎します。

## 始める前に

- **バグとアイデア：** コードを書く前に方針を相談できるよう、まず issue を作成してください。
- **セキュリティの問題：** 公開の issue は作らず、[SECURITY.md](../../.github/SECURITY.md) に従ってください。
- **小さな修正**（誤字、ドキュメント、明らかなバグ）：issue なしでプルリクエストを送ってかまいません。

## 環境の準備

**Node.js 22 以上**が必要です。

```bash
npm install
npm run dev     # 5175 のサーバー＋ http://localhost:5173 のホットリロード付きページ
npm run demo    # 別のターミナルで：台本どおりの授業。Claude なしでボードを確認できる
```

## チェック

プルリクエストを開く前に実行してください。CI でも同じものが実行されます：

```bash
npm run check   # 型チェック＋lint（oxlint）＋フォーマット確認（Prettier）＋テスト（Vitest）
npm run knip    # 使われていないファイル・export・依存関係
npm run build   # ページ＋サーバー
```

`npm run format` でフォーマットを直せます。

## コードの構成

[README](README.ja.md) の「アーキテクチャ」を参照してください。コードを変えるときに特に大事なルール：

- **レイヤー：** `server/src/domain` は純粋（ディスク・ネットワーク・時計を使わない）、`application` は `domain` だけを使い、`infrastructure` は `interfaces` を import しません。oxlint がこれを確認します。
- **ページは描くだけ。** 配置はサーバーが決めます。`web/src/canvas` は純粋関数でボードを Excalidraw の要素に変換します。
- **共有の契約：** サーバーとページの間のメッセージはすべて [shared/board.ts](../../shared/board.ts) の zod スキーマです。まずスキーマを変更してください。
- **テスト：** 新しい振る舞いには、ソースと同じパス構成で `tests/` にテストを付けてください。純粋関数のテストを優先します。
- **トークン予算：** ツールの説明はメッセージのたびに Claude に送られます。予算を超えるとテストが失敗するので、短く保ってください。

## 言語

- コード、コメント、コミットメッセージ、英語のドキュメントは**英語**で書きます。
- Claude が読むテキスト（ツールの説明、サーバーの指示、教師スキル）とページのラベルは**ブラジル・ポルトガル語**です。これは意図的で、Claude の教え方を形づくっています。
- README とこのガイドの翻訳を歓迎します。各バージョンの先頭にある言語リンクをそろえてください。

## コミットとプルリクエスト

- [Conventional Commits](https://www.conventionalcommits.org/ja/) を使ってください：`feat:`、`fix:`、`docs:`、`refactor:`、`test:`、`chore:`、`perf:`、`ci:`。
- 1 つのプルリクエストには 1 つの変更。何を変え、どうテストしたかを書き、ボードの見た目が変わる場合はスクリーンショットを付けてください。
- シークレット、`.env` ファイル、`.lousa-cache/` や `assets/` のファイルはコミットしないでください。

## ライセンス

コントリビュートすることで、あなたの貢献が [MIT ライセンス](../../LICENSE)で提供されることに同意したものとします。
