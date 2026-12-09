// =====================================================================
//  B-06 PCウィジェット  v2.1  (2026-12-10) — インストール・アンインストール (exe が 自分で)
//  ✦ Powered by LEENAI Automation System
//  管理者権限は いらない (HKCU と 自分の タスクだけ)。
//  レジストリは .NET の Registry API、タスク スケジューラは COM (Schedule.Service) を 直接 使う — ほかの プログラムは 起動しない
// =====================================================================
using System;
using System.Diagnostics;
using System.IO;
using System.Security;
using System.Security.Principal;
using System.Threading;
using System.Windows;
using Microsoft.Win32;

namespace Leenai.B06Widget
{
    static class Setup
    {
        const string CAP = "B-06 PCウィジェット";
        const string PROTO = "Software\\Classes\\leenai-b06";
        const string RUNKEY = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
        const string TASK = "LEENAI B-06 Widget2";
        const string RUNVAL = "LEENAI B-06 Widget2";
        // v1.x の 名残 (インストールの時に 片付ける)
        const string OLD_TASK = "LEENAI B-06 Widget";
        const string OLD_LNK = "LEENAI B-06 Widget.lnk";
        static readonly string OLD_DIR = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LEENAI\\B06Widget");

        public static string Self { get { return Process.GetCurrentProcess().MainModule.FileName; } }

        public static bool SamePath(string a, string b)
        {
            try { return string.Equals(Path.GetFullPath(a).TrimEnd('\\'), Path.GetFullPath(b).TrimEnd('\\'), StringComparison.OrdinalIgnoreCase); }
            catch { return false; }
        }

        public static bool IsInstalled()
        {
            if (!File.Exists(Core.EXE)) return false;
            try
            {
                using (var k = Registry.CurrentUser.OpenSubKey(PROTO + "\\shell\\open\\command"))
                {
                    var v = k == null ? null : k.GetValue("") as string;
                    return v != null && v.IndexOf("B06Widget2", StringComparison.OrdinalIgnoreCase) >= 0;
                }
            }
            catch { return false; }
        }

        // 動いている 常駐を 止める (合図 → Mutex が 空くまで 最大 5 秒)
        public static void StopResident()
        {
            try
            {
                using (var ev = new EventWaitHandle(false, EventResetMode.AutoReset, Core.QUIT_EVENT))
                {
                    using (var m = new Mutex(false, Core.MUTEX))
                    {
                        bool free = false;
                        try { free = m.WaitOne(0); } catch (AbandonedMutexException) { free = true; }
                        if (free) { m.ReleaseMutex(); ev.Reset(); return; }   // 動いていない
                        ev.Set();
                        for (int i = 0; i < 25; i++)
                        {
                            Thread.Sleep(200);
                            try { free = m.WaitOne(0); } catch (AbandonedMutexException) { free = true; }
                            if (free) { m.ReleaseMutex(); Core.Log("setup: 常駐を 止めました"); ev.Reset(); return; }
                        }
                        Core.Log("setup: 常駐が 止まりません (5 秒)");
                        ev.Reset();
                    }
                }
            }
            catch (Exception ex) { Core.Log("setup: 常駐を 止められません (" + ex.Message + ")"); }
        }

        // ── タスク スケジューラ (COM) ──
        static dynamic TaskRoot()
        {
            var t = Type.GetTypeFromProgID("Schedule.Service");
            dynamic svc = Activator.CreateInstance(t);
            svc.Connect();
            return svc.GetFolder("\\");
        }

        static bool DeleteTask(string name)
        {
            try { dynamic root = TaskRoot(); root.DeleteTask(name, 0); return true; }
            catch { return false; }
        }

        static void RegisterTask(string exe)
        {
            var u = SecurityElement.Escape(WindowsIdentity.GetCurrent().Name);
            var x = "<?xml version=\"1.0\" encoding=\"UTF-16\"?>"
                + "<Task version=\"1.2\" xmlns=\"http://schemas.microsoft.com/windows/2004/02/mit/task\">"
                + "<RegistrationInfo><Description>B-06 PCウィジェット v" + Core.VER + " — ログオン時に 常駐 ✦ Powered by LEENAI Automation System</Description></RegistrationInfo>"
                + "<Triggers><LogonTrigger><Enabled>true</Enabled><UserId>" + u + "</UserId></LogonTrigger></Triggers>"
                + "<Principals><Principal id=\"Author\"><UserId>" + u + "</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>"
                + "<Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>"
                + "<StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><AllowHardTerminate>true</AllowHardTerminate><StartWhenAvailable>false</StartWhenAvailable>"
                + "<RunOnlyIfNetworkAvailable>false</RunOnlyIfNetworkAvailable><AllowStartOnDemand>true</AllowStartOnDemand><Enabled>true</Enabled><Hidden>false</Hidden>"
                + "<RunOnlyIfIdle>false</RunOnlyIfIdle><WakeToRun>false</WakeToRun><ExecutionTimeLimit>PT0S</ExecutionTimeLimit><Priority>4</Priority></Settings>"
                + "<Actions Context=\"Author\"><Exec><Command>" + SecurityElement.Escape(exe) + "</Command><Arguments>leenai-b06:resident</Arguments></Exec></Actions>"
                + "</Task>";
            dynamic root = TaskRoot();
            root.RegisterTask(TASK, x, 6, null, null, 3, null);   // 6 = 作成 又は 更新 / 3 = ログオン中の ユーザー (パスワード 不要)
        }

        static void DeleteRunValue()
        {
            try { using (var k = Registry.CurrentUser.OpenSubKey(RUNKEY, true)) { if (k != null && k.GetValue(RUNVAL) != null) k.DeleteValue(RUNVAL, false); } } catch { }
        }

        static bool TryDeleteDir(string d)
        {
            for (int i = 0; i < 10; i++)
            {
                try { if (Directory.Exists(d)) Directory.Delete(d, true); return true; }
                catch { Thread.Sleep(300); }
            }
            return !Directory.Exists(d);
        }

        // v1.x の 名残を 片付ける (フォルダ・タスク・スタートアップの ショートカット)
        static void CleanOld()
        {
            if (DeleteTask(OLD_TASK)) Core.Log("setup: v1.x の タスク「" + OLD_TASK + "」を 削除");
            try
            {
                var lnk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup), OLD_LNK);
                if (File.Exists(lnk)) { File.Delete(lnk); Core.Log("setup: v1.x の スタートアップ ショートカットを 削除"); }
            }
            catch (Exception ex) { Core.Log("setup: v1.x の ショートカットを 消せません (" + ex.Message + ")"); }
            if (Directory.Exists(OLD_DIR))
                Core.Log(TryDeleteDir(OLD_DIR) ? "setup: v1.x の フォルダを 削除" : "setup: v1.x の フォルダを 消せません (使用中?) " + OLD_DIR);
        }

        public static void Install(bool quiet)
        {
            try
            {
                Core.Log("install: v" + Core.VER + " from " + Self);
                StopResident();
                CleanOld();

                // 1) 自分を コピー
                Directory.CreateDirectory(Core.DIR);
                if (!SamePath(Self, Core.EXE)) File.Copy(Self, Core.EXE, true);

                // 2) プロトコル leenai-b06: → "<exe>" "%1"
                using (var k = Registry.CurrentUser.CreateSubKey(PROTO))
                {
                    k.SetValue("", "URL:LEENAI B-06 Widget");
                    k.SetValue("URL Protocol", "");
                    using (var ic = k.CreateSubKey("DefaultIcon")) ic.SetValue("", "\"" + Core.EXE + "\",0");
                }
                Registry.CurrentUser.DeleteSubKeyTree(PROTO + "\\shell", false);   // v1.x の 起動の 書き方を 残さない
                using (var c = Registry.CurrentUser.CreateSubKey(PROTO + "\\shell\\open\\command"))
                    c.SetValue("", "\"" + Core.EXE + "\" \"%1\"");

                // 3) ログオン時に 常駐: タスク スケジューラ (遅延なし)。だめなら HKCU の Run
                string how;
                try { RegisterTask(Core.EXE); DeleteRunValue(); how = "タスク スケジューラ (ログイン後 すぐ)"; }
                catch (Exception ex)
                {
                    Core.Log("install: タスク登録 失敗 (" + ex.Message + ") → Run");
                    using (var r = Registry.CurrentUser.CreateSubKey(RUNKEY)) r.SetValue(RUNVAL, "\"" + Core.EXE + "\" leenai-b06:resident");
                    how = "スタートアップ (Run)";
                }
                Core.Log("install: 完了 — 起動: " + how);

                // 4) 常駐 開始
                var si = new ProcessStartInfo(Core.EXE, "leenai-b06:resident");
                si.UseShellExecute = false;
                si.WorkingDirectory = Core.DIR;
                Process.Start(si);

                if (!quiet)
                    MessageBox.Show("インストール完了 (v" + Core.VER + ")\n\n"
                        + "右下に B-06 アイコンが いつも 出ます (灰色 = 未接続・押すと B-06 が 開く)。\n"
                        + "起動: " + how + "\n\n"
                        + "初めての時 Edge が「開きますか?」と聞いたら「常に許可」に チェックして「開く」。\n"
                        + "削除: アイコンを右クリック →「アンインストール」", CAP, MessageBoxButton.OK, MessageBoxImage.Information);
            }
            catch (Exception ex)
            {
                Core.Log("install: 失敗 " + ex.Message);
                MessageBox.Show("インストール 失敗: " + ex.Message, CAP, MessageBoxButton.OK, MessageBoxImage.Error);
            }
        }

        public static void Uninstall(bool ask = true)
        {
            if (ask && MessageBox.Show("B-06 ウィジェットを削除しますか？", CAP, MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return;
            try
            {
                Core.Log("uninstall: from " + Self);
                StopResident();
                DeleteTask(TASK);
                DeleteRunValue();
                try { Registry.CurrentUser.DeleteSubKeyTree(PROTO, false); } catch { }

                // フォルダ: 自分が その中で 動いている時は 一時フォルダの コピーに 任せる (自分が 終わった 後で 消す)
                if (Self.StartsWith(Core.DIR + "\\", StringComparison.OrdinalIgnoreCase))
                {
                    var tmp = Path.Combine(Path.GetTempPath(), "B06Widget_uninst_" + Core.PID + ".exe");
                    File.Copy(Self, tmp, true);
                    var si = new ProcessStartInfo(tmp, "--cleanup \"" + Core.DIR + "\" " + Core.PID);
                    si.UseShellExecute = false;
                    si.WorkingDirectory = Path.GetTempPath();
                    Process.Start(si);
                    return;   // 完了の お知らせは コピーが 出す
                }
                bool ok = TryDeleteDir(Core.DIR);
                MessageBox.Show(ok ? "削除しました" : "削除しました (フォルダの 一部が 残りました: " + Core.DIR + ")", CAP, MessageBoxButton.OK, MessageBoxImage.Information);
            }
            catch (Exception ex)
            {
                MessageBox.Show("削除 失敗: " + ex.Message, CAP, MessageBoxButton.OK, MessageBoxImage.Error);
            }
        }

        // アンインストールの 後片付け (一時フォルダの コピーで 動く): 元の exe が 終わるのを 待って フォルダを 消す
        public static void Cleanup(string dir, string pid)
        {
            try { int p; if (int.TryParse(pid, out p)) { var pr = Process.GetProcessById(p); pr.WaitForExit(10000); } } catch { }
            bool ok = false;
            if (dir.EndsWith("\\LEENAI\\B06Widget2", StringComparison.OrdinalIgnoreCase)) ok = TryDeleteDir(dir);   // 念のため 決まった フォルダだけ
            MessageBox.Show(ok ? "削除しました" : "削除しました (フォルダの 一部が 残りました: " + dir + ")", CAP, MessageBoxButton.OK, MessageBoxImage.Information);
        }
    }
}
