# B-06 PCウィジェット v2.0 (B06Widget.exe) — 試験中

> **試験中 — 指定の PC 1 台だけ。** exe は GitHub に 置きません (`widget2/bin/` は .gitignore)。

v1.9 (widget/ の スクリプト版) と 同じ 動きを 1 つの exe で。スクリプトの 実行環境・コマンドの 窓は 一切 使いません。
.NET Framework 4.8 (Windows 10/11 に 最初から 入っている) の C# (WPF)。外部ライブラリ・インストーラーは なし。管理者権限は いりません。

## 使い方
- `B06Widget.exe --install` (又は ダブルクリック →「インストールしますか？」→ はい)
  - 自分を `%LOCALAPPDATA%\LEENAI\B06Widget2\` に コピー → プロトコル `leenai-b06:` → ログオン時の 常駐 (タスク スケジューラ「LEENAI B-06 Widget2」、だめなら HKCU の Run) → 常駐 開始 →「インストール完了」
  - v1.x の 名残 (B06Widget フォルダ・タスク「LEENAI B-06 Widget」・スタートアップの ショートカット) が あれば 片付ける
- `B06Widget.exe --uninstall` : 常駐 終了・タスク/Run・プロトコル・フォルダを 削除
- 右クリック:「開く / たたむ」「バージョン v2.0」「終了」。自動 更新は なし
- ログ: `%LOCALAPPDATA%\LEENAI\B06Widget2\widget.log` (最近 200 行)

## B-06 側 (試験 PC だけ)
B-06 全体では PCウィジェットは 止めたまま (`WDG_PC_ENABLED = false`)。試験 PC で 一度 `https://mhlee205.github.io/BOOKING_SCHEDULE/?wdgtrial=1` を 開くと その PC だけ 有効 (localStorage `b6.wdgTrial`)。`?wdgtrial=0` で 解除。

## 開発メモ
- ビルド: `widget2\build.cmd` (Windows の csc.exe だけ) → `widget2\bin\B06Widget.exe`
- ★ テストで exe を 実行しない (EDR の 危険)。確認は コンパイル (警告 0) と 静的な 確認 (exe・ソースに powershell / wscript / cscript / cmd の 文字列 0) だけ。実行の 確認は 使う人が する
- 版を 上げる時: `src\Core.cs` の `VER`・`src\AssemblyInfo.cs`・各ファイル 頭の 版

✦ Powered by LEENAI Automation System
