# Code & Context

実践研究のための質的分析ツール。ログインは不要です。作業中の分析を1件、このブラウザに自動保存します。研究データはネットワークに送信せず、端末間の引き継ぎは .coc ファイルで行います。

- .coc は分析名、原文、カテゴリ、コード、抜粋、メモを含むバックアップです。内部の形式はバージョン付きJSONです。
- 旧形式の分析単体 .json、および旧版で保存した一括 .json（ファイル内から1件を選択）を読み込めます。
- Excelは閲覧・共有用です。バックアップもExcelも原文を含むため、安全な場所に保存してください。
- ブラウザのサイトデータを消去すると、自動保存した分析は失われます。別ブラウザや別端末には自動で引き継がれません。
- 旧版のブラウザ内データやクラウドデータは自動移行・消去されません。この公開版は旧認証・同期サービスに接続しません。

GitHub Pagesのmainブランチで `index.html` と `icon.svg` を公開します。

## 開発・メンテナンス

公開版は、ブラウザだけで動く自己完結型の `index.html` です。実装の編集は
`src/` で行い、`index.html` はビルドで再生成します。外部ライブラリの追加や
ネットワーク通信は必要ありません。保存データ形式・ローカルストレージのキーも
従来と同じです。

### ソースの構成

| 場所 | 担当機能 |
| --- | --- |
| `src/head.html` / `src/app.html` / `src/tail.html` | HTML構造 |
| `src/styles.css` | 画面のスタイル |
| `src/js/01-language.js` | 日本語・英語の表示 |
| `src/js/02-local-state.js` | データ定義、検証、自動保存、Undo/Redo |
| `src/js/03-workspace.js` | データ・コード一覧、本文表示、画面切替 |
| `src/js/04-analysis.js` | コード別・データ別・マトリックス分析 |
| `src/js/05-coding.js` | コード付与、範囲選択、ドラッグ、メニュー |
| `src/js/06-dialogs.js` | データ・コード・カテゴリの編集ダイアログ |
| `src/js/07-office-readers.js` | Excel・Word・RTFの読み取り処理 |
| `src/js/08-import.js` | ファイル取込画面、列選択、読込処理 |
| `src/js/09-excel-export.js` | Excelの出力処理 |
| `src/js/10-backup-and-startup.js` | .cocバックアップ、旧JSON互換、分析切替・初期化 |

各JSファイルは、既存の初期化順序を守って、ビルド時に1つのclassic scriptに連結されます。
個別のES moduleとして実行するものではありません。

### 生成と動作確認

Node.js（追加のnpm依存関係なし）で実行：

```sh
node scripts/build.mjs
node scripts/build.mjs --check
```

テスト（Python、Playwright、openpyxl、python-docxが必要）：

```sh
python -m pip install -r tests/requirements.txt
python -m playwright install chromium
python tests/regression.py
```

すでにインストールされたChromiumを使う場合は
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` 環境変数で実行ファイルを指定できます。
テストは架空のデータだけを一時フォルダーに生成し、専用のブラウザコンテキストで実行します。
実際の利用者の分析データ、ブラウザ保存データ、アカウントにはアクセスしません。

修正時は、ソースを編集 → ビルド → テスト → `index.html` とソースを同じコミットに含める、
の順に進めてください。公開ページへ反映する前に、.cocの読み込み・保存、分析結果、
Excel取込・出力が引き続き動作することを確認します。
