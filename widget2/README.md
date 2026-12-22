# B-06 PCウィジェット v2.2 (B06Widget.exe)

右下に いつも出る B-06 アイコン。押すと B-06 を開く・たたむ。
.NET Framework 4.8 (Windows 10/11 に 最初から 入っている) の C# (WPF) 1 つの exe。スクリプトの 実行環境・コマンドの 窓は 一切 使いません。管理者権限は いりません。

## ダウンロード
- https://mhlee205.github.io/BOOKING_SCHEDULE/widget2/B06Widget.exe (B-06 の ℹ INFO → 3. 🖥 B-06 ウィジェット からも)
- v2.2.0 SHA-256: `b1d70ba0f749268b8bcbcad6f5e476189c6507bf4173831e7451aeb99ecc59b3`

## インストール
1. ダウンロード一覧で「ファイルを開く」（「一般的にダウンロードされていません」→「…」→「保存」→「保存」）
2. 青い画面「PC が保護されました」→「詳細情報」→「実行」（初回のみ）
3. 「インストールしますか？」→「はい」→ 右下に 灰色の B-06 アイコン
4. これからは アイコンで B-06 を開く（灰色 = 未接続・薄い青 = 表示中・濃い青 = たたんでいる）

インストール先: `%LOCALAPPDATA%\LEENAI\B06Widget2\` (ログオン時に 自動で 起動。ログ: 同じ フォルダの `widget.log`)

## 動き (v2.2)
- アイコンで **新しく 開いた時**: アイコンの ある 画面 (モニター) に 最大化
- たたむ → 戻す: 使っていた 大きさ・位置の まま (最大化なら 最大化で 戻る)

## 削除
アイコンを 右クリック →「アンインストール」→「B-06 ウィジェットを削除しますか？」→ はい
(`B06Widget.exe --uninstall` と 同じ: 常駐 終了・タスク/Run・プロトコル・フォルダを 削除)

古い版 (v1.x PowerShell) が 入っている方は 先に `widget/uninstall.cmd` で 削除。

## 更新
新しい版を ダウンロードして もう一度 実行 →「インストール済みです。この exe で 入れ直しますか？」→ はい

## 右クリック メニュー
開く / たたむ · バージョン v2.2 · アンインストール · 終了 (自動 更新は なし)

## 開発メモ
- ビルド: `widget2\build.cmd` (Windows の csc.exe だけ) → `widget2\bin\B06Widget.exe` (bin/ は .gitignore)。配布用は `widget2\B06Widget.exe` に コピーして コミット・SHA-256 を ここに 書く
- ★ テストで exe を 実行しない (EDR の 危険)。確認は コンパイル (警告 0) と 静的な 確認 (exe・ソースに powershell / wscript / cscript / cmd の 文字列 0) だけ。実行の 確認は 使う人が する
- 版を 上げる時: `src\Core.cs` の `VER`・`src\AssemblyInfo.cs`・各ファイル 頭の 版・この README・`version.json` (版・更新日・SHA-256 — B-06 の INFO 3 は ここを 読んで 表示)

✦ Powered by LEENAI Automation System
