// =====================================================================
//  B-06 PCウィジェット  v2.2  (2026-12-23) — B06Widget.exe (入口)
//  ✦ Powered by LEENAI Automation System
//   v2.2: 新しく 開いた時だけ ウィジェットの ある 画面 (モニター) に 最大化
//   v2.1: 右クリックに「アンインストール」(確かめて → --uninstall --yes)
//   v2.0: v1.9 (widget/ の スクリプト版) と 同じ 動きを 1 つの exe で。スクリプトの 実行環境・コマンドの 窓は 一切 使わない
//         (v1.x は 起動の しかたが セキュリティ製品 (EDR) に 検知された — 2026-12-08)。自動 更新は なし
//
//  引数:
//   --install                  … 自分を %LOCALAPPDATA%\LEENAI\B06Widget2\ に コピー → プロトコル leenai-b06 → ログオン時の 常駐 → 常駐 開始
//   --uninstall [--yes]        … (--yes = 右クリック「アンインストール」で もう 確かめた) 常駐 終了・タスク/Run・プロトコル・フォルダを 削除
//   (なし = ダブルクリック)     … 未インストール →「インストールしますか？」/ インストール先の exe → 常駐 / ほかの exe → 入れ直すか 聞く
//   leenai-b06:resident        … 常駐だけ (ログオン時・インストールの後)
//   leenai-b06:fold:<トークン> … B-06 から: その印の 窓 1 つを たたむ (常駐が 動いていれば たたむだけで 終わる)
//   leenai-b06:fold            … 古い呼び方: 今 前にある B-06 の窓 1 つだけ
//
//  ★ 開発メモ: テストで この exe を 実行しない (EDR の 危険)。確認は コンパイル と 静的な 確認だけ。実行の 確認は 使う人が する
// =====================================================================
using System;
using System.IO;
using System.Threading;
using System.Windows;

namespace Leenai.B06Widget
{
    static class Program
    {
        [STAThread]
        static int Main(string[] args)
        {
            string a0 = args.Length > 0 ? args[0] : "";
            try
            {
                if (a0 == "--cleanup") { Setup.Cleanup(args.Length > 1 ? args[1] : "", args.Length > 2 ? args[2] : ""); return 0; }
                if (a0 == "--install") { Setup.Install(false); return 0; }
                if (a0 == "--uninstall") { Setup.Uninstall(!(args.Length > 1 && args[1] == "--yes")); return 0; }

                if (a0.StartsWith("leenai-b06:", StringComparison.OrdinalIgnoreCase)) return Resident(a0);

                // ダブルクリック
                if (!Setup.IsInstalled())
                {
                    if (MessageBox.Show("B-06 PCウィジェット v" + Core.VER + " を インストールしますか？\n（管理者権限は いりません）", "B-06 PCウィジェット",
                            MessageBoxButton.YesNo, MessageBoxImage.Question) == MessageBoxResult.Yes) Setup.Install(false);
                    return 0;
                }
                if (Setup.SamePath(Setup.Self, Core.EXE)) return Resident("leenai-b06:resident");
                if (MessageBox.Show("インストール済みです。この exe (v" + Core.VER + ") で 入れ直しますか？", "B-06 PCウィジェット",
                        MessageBoxButton.YesNo, MessageBoxImage.Question) == MessageBoxResult.Yes) Setup.Install(false);
                return 0;
            }
            catch (Exception ex)
            {
                Core.Log("error: " + ex);
                return 1;
            }
        }

        static int Resident(string arg)
        {
            bool fold = arg.IndexOf("fold", StringComparison.OrdinalIgnoreCase) >= 0;
            string tok = Core.Token(arg);
            using (var mtx = new Mutex(false, Core.MUTEX))
            {
                bool own;
                try { own = mtx.WaitOne(0); } catch (AbandonedMutexException) { own = true; }
                if (!own)
                {   // もう 常駐が 動いている → その窓 1 つを たたむだけ (戻すのは 常駐の ウィジェット)
                    if (fold) Core.Fold(tok);
                    return 0;
                }
                try
                {
                    Core.Log("start v" + Core.VER + " arg='" + arg + "' exe=" + Setup.Self);
                    try { File.Delete(Core.HWF); } catch { }   // 前回の 窓は 使わない
                    if (fold) Core.Fold(tok);
                    new Widget().Run();
                }
                catch (Exception ex) { Core.Log("error: " + ex); return 1; }
                finally { mtx.ReleaseMutex(); }
            }
            return 0;
        }
    }
}
