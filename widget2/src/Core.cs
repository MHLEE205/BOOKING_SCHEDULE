// =====================================================================
//  B-06 PCウィジェット  v2.0  (2026-12-08) — 共通: 設定・ログ・B-06 の窓・開く/たたむ
//  ✦ Powered by LEENAI Automation System
//  ※ B-06 の <title> (LEENAI B-06 …) で 窓を探す — B-06 側の title を変えないこと
//  ※ ほかの プログラム (スクリプト の 実行環境・コマンド の 窓) は 一切 起動しない。起動するのは Edge / Chrome / 既定のブラウザ と 自分 (B06Widget.exe) だけ
// =====================================================================
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using Microsoft.Win32;

namespace Leenai.B06Widget
{
    static class Core
    {
        public const string VER = "2.0";
        public const string TITLE = "LEENAI B-06";
        public const string URL = "https://mhlee205.github.io/BOOKING_SCHEDULE/?b6app=1";   // b6app=1 → B-06 が「専用の窓」と分かる
        public const string URLT = "mhlee205.github.io/BOOKING_SCHEDULE";                   // --app 窓の title (Edge は URL を 出す)
        public const string MUTEX = "Local\\LEENAI_B06Widget2";
        public const string QUIT_EVENT = "Local\\LEENAI_B06Widget2_Quit";                  // アンインストール・入れ直しの時に 常駐を 止める

        // 色 (3 段階)
        public const string C_NONE = "#8A9099";   // B-06 の窓が ない
        public const string C_FOLD = "#2563EB";   // たたんである (最小化)
        public const string C_OPEN = "#519BF3";   // 画面に 出ている

        public static readonly string DIR = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LEENAI\\B06Widget2");
        public static readonly string EXE = Path.Combine(DIR, "B06Widget.exe");
        public static readonly string POS = Path.Combine(DIR, "pos.txt");
        public static readonly string HWF = Path.Combine(DIR, "hwnd.txt");   // 最後に たたんだ 窓 (常駐の ウィジェットが 使う)
        public static readonly string LOG = Path.Combine(DIR, "widget.log");
        public static readonly int PID = Process.GetCurrentProcess().Id;

        static readonly object logLock = new object();

        // ログ (最近 200 行だけ 残す)。失敗しても 何もしない
        public static void Log(string m)
        {
            lock (logLock)
            {
                try
                {
                    Directory.CreateDirectory(DIR);
                    File.AppendAllText(LOG, string.Format("{0:yyyy-MM-dd HH:mm:ss.fff} [{1}] {2}\r\n", DateTime.Now, PID, m), Encoding.UTF8);
                    var l = File.ReadAllLines(LOG, Encoding.UTF8);
                    if (l.Length > 220)
                    {
                        var k = new string[200];
                        Array.Copy(l, l.Length - 200, k, 0, 200);
                        File.WriteAllLines(LOG, k, Encoding.UTF8);
                    }
                }
                catch { }
            }
        }

        // B-06 の窓 (title が「LEENAI B-06」で 始まる 又は --app 窓の URL を 含む。元のタブ「B-06 (別ウィンドウで使用中)」は 入らない)
        public static List<IntPtr> B06Wins()
        {
            var r = new List<IntPtr>();
            var all = Native.Find(TITLE, true);
            all.AddRange(Native.Find(URLT, false));
            foreach (var h in all)
                if (!r.Contains(h) && Native.Title(h).IndexOf("別ウィンドウで使用中", StringComparison.Ordinal) < 0) r.Add(h);
            return r;
        }

        // 引数の トークン (leenai-b06:fold:<トークン>)
        public static string Token(string arg)
        {
            var m = Regex.Match(arg ?? "", "fold:([A-Za-z0-9]{4,16})");
            return m.Success ? m.Groups[1].Value : "";
        }

        // たたむ窓を 1 つだけ 決める: トークンあり → その印の窓 (0.2 秒ごと 最大 3 秒 待つ) / なし → 前にある B-06 の窓
        static IntPtr Pick(string tok)
        {
            if (tok.Length > 0)
            {
                for (int i = 0; i < 15; i++)
                {
                    var w = Native.Find("#" + tok, false);
                    if (w.Count >= 1) return w[0];
                    if (i >= 4)
                    {   // --app 窓: 印は 窓に出ない → 前にある B-06 の窓
                        var fg0 = Native.GetForegroundWindow();
                        if (B06Wins().Contains(fg0)) return fg0;
                    }
                    Thread.Sleep(200);
                }
                var ws = B06Wins();
                return ws.Count == 1 ? ws[0] : IntPtr.Zero;
            }
            var fg = Native.GetForegroundWindow();
            return B06Wins().Contains(fg) ? fg : IntPtr.Zero;
        }

        public static void Remember(IntPtr h)
        {
            try { Directory.CreateDirectory(DIR); File.WriteAllText(HWF, h.ToInt64().ToString()); } catch { }
        }

        // 1 つだけ 最小化して 覚える (ファイルにも — 常駐の ウィジェットが 使う)
        public static IntPtr Fold(string tok)
        {
            var h = Pick(tok);
            if (h != IntPtr.Zero) { Native.ShowWindow(h, Native.SW_MINIMIZE); Remember(h); }
            Log("fold tok='" + tok + "' → " + (h == IntPtr.Zero ? "見つからない" : "0x" + h.ToInt64().ToString("X")));
            return h;
        }

        // 戻す・たたむ 相手: 最後に たたんだ窓 (まだ B-06 なら) → なければ 見つかった B-06 の窓
        public static IntPtr Target()
        {
            var ws = B06Wins();
            var h = IntPtr.Zero;
            try { if (File.Exists(HWF)) h = new IntPtr(long.Parse(File.ReadAllText(HWF).Trim())); } catch { }
            if (h != IntPtr.Zero && ws.Contains(h)) return h;
            return ws.Count > 0 ? ws[0] : IntPtr.Zero;
        }

        // レジストリの パス値を きれいに: 環境変数を 展開・引用符と 後ろの 引数を 外す
        static string CleanPath(string v)
        {
            if (string.IsNullOrEmpty(v)) return "";
            v = Environment.ExpandEnvironmentVariables(v).Trim();
            if (v.StartsWith("\""))
            {
                int i = v.IndexOf('"', 1);
                v = i > 0 ? v.Substring(1, i - 1) : v.Trim('"');
            }
            else
            {
                var m = Regex.Match(v, @"^(.+?\.exe)\b", RegexOptions.IgnoreCase);
                if (m.Success) v = m.Groups[1].Value;
            }
            return v.Trim();
        }

        // exe の 候補 (App Paths HKCU/HKLM/WOW6432Node → よくある場所)。見つかった 最初の 1 つ
        static string FindExe(string n, string[] more)
        {
            var c = new List<string>();
            var keys = new[] {
                new KeyValuePair<RegistryKey, string>(Registry.CurrentUser, "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\" + n),
                new KeyValuePair<RegistryKey, string>(Registry.LocalMachine, "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\" + n),
                new KeyValuePair<RegistryKey, string>(Registry.LocalMachine, "SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\App Paths\\" + n) };
            foreach (var k in keys)
            {
                try { using (var r = k.Key.OpenSubKey(k.Value)) { if (r != null) { var v = r.GetValue("") as string; if (v != null) c.Add(v); } } } catch { }
            }
            c.AddRange(more);
            foreach (var e in c)
            {
                var p = CleanPath(e);
                if (p.Length > 0 && File.Exists(p)) return p;
            }
            return "";
        }

        static string Env(string n) { return Environment.GetEnvironmentVariable(n) ?? ""; }

        // B-06 を 専用の窓で 開く: Edge が あれば 必ず Edge --app。Chrome は Edge が 本当に ない時だけ → それも なければ 既定のブラウザ
        public static void OpenApp()
        {
            string pf = Env("ProgramFiles"), pf86 = Env("ProgramFiles(x86)"), la = Env("LOCALAPPDATA");
            var e = FindExe("msedge.exe", new[] {
                pf86 + "\\Microsoft\\Edge\\Application\\msedge.exe", pf + "\\Microsoft\\Edge\\Application\\msedge.exe", la + "\\Microsoft\\Edge\\Application\\msedge.exe" });
            if (e.Length == 0) e = FindExe("chrome.exe", new[] {
                pf + "\\Google\\Chrome\\Application\\chrome.exe", pf86 + "\\Google\\Chrome\\Application\\chrome.exe", la + "\\Google\\Chrome\\Application\\chrome.exe" });
            if (e.Length > 0)
            {
                Log("open: " + e + " --app=" + URL);
                var si = new ProcessStartInfo(e, "--app=" + URL);
                si.UseShellExecute = false;
                Process.Start(si);
                return;
            }
            Log("open: (Edge/Chrome なし) 既定のブラウザ " + URL);
            Process.Start(URL);
        }
    }
}
