// =====================================================================
//  B-06 PCウィジェット  v2.2  (2026-12-23) — 常駐の アイコン (WPF)
//  ✦ Powered by LEENAI Automation System
//  60×60・いつも 一番上・タスクバーに 出ない・3 段階の 色 (2 秒ごと)・ドラッグで 移動 (位置を 覚える)・
//  新しく 開いた時だけ ウィジェットの ある モニターに 最大化 (v2.2。たたむ→戻すは 使う人の 大きさ・位置の まま)・
//  仮想デスクトップに ついて行く (0.5 秒ごと)・右クリック「開く / たたむ」「バージョン v2.2」「アンインストール」「終了」。自動 更新は なし
// =====================================================================
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Effects;
using System.Windows.Threading;

namespace Leenai.B06Widget
{
    class Widget
    {
        const double SIZE = 60;     // アイコンの大きさ (論理 px, 約 1.5cm)
        const double MARGIN = 12;   // 画面の端からの すき間

        Window win;
        Border bg;
        string on = null;
        DispatcherTimer tm, vd, wt;
        List<IntPtr> pre = new List<IntPtr>();
        int wn = 0, vdErr = 0;
        IntPtr fresh = IntPtr.Zero;   // 今 開いて 最大化した 窓 (0.5 秒後に 1 回だけ 確かめる)

        static Brush BrushOf(string hex) { return (Brush)new BrushConverter().ConvertFromString(hex); }

        public void Run()
        {
            var app = new Application();
            app.ShutdownMode = ShutdownMode.OnMainWindowClose;

            win = new Window();
            win.WindowStyle = WindowStyle.None;
            win.AllowsTransparency = true;
            win.Background = Brushes.Transparent;
            win.Topmost = true;
            win.ShowInTaskbar = false;
            win.ResizeMode = ResizeMode.NoResize;
            win.Width = SIZE; win.Height = SIZE;
            win.Title = "B-06 PCウィジェット";
            win.ToolTip = "B-06 ブッキングスケジュール — クリックで開く・たたむ ✦ Powered by LEENAI Automation System";

            bg = new Border();
            bg.CornerRadius = new CornerRadius(12);
            bg.Background = BrushOf(Core.C_NONE);
            bg.BorderBrush = Brushes.White;
            bg.BorderThickness = new Thickness(1.5);
            bg.Cursor = Cursors.Hand;
            bg.Effect = new DropShadowEffect { BlurRadius = 8, ShadowDepth = 1, Opacity = 0.45 };

            var sp = new StackPanel();
            sp.VerticalAlignment = VerticalAlignment.Center;
            sp.HorizontalAlignment = HorizontalAlignment.Center;
            sp.Effect = new DropShadowEffect { BlurRadius = 3, ShadowDepth = 0.6, Opacity = 0.35, Color = (Color)ColorConverter.ConvertFromString("#0B2A5C") };
            sp.Children.Add(Text("B-06", Math.Round(SIZE * 0.30), true, new Thickness(0)));
            sp.Children.Add(Text("ブッキング", Math.Round(SIZE * 0.13, 1), false, new Thickness(0, -1, 0, 0)));
            sp.Children.Add(Text("スケジュール", Math.Round(SIZE * 0.13, 1), false, new Thickness(0)));
            bg.Child = sp;
            win.Content = bg;

            // 右クリック
            var cm = new ContextMenu();
            var miAct = new MenuItem { Header = "開く / たたむ" };
            miAct.Click += (s, e) => SafeAct();
            var miVer = new MenuItem { Header = "バージョン v" + Core.VER, IsEnabled = false };
            var miUn = new MenuItem { Header = "アンインストール" };
            miUn.Click += (s, e) => AskUninstall();
            var miQuit = new MenuItem { Header = "終了" };
            miQuit.Click += (s, e) => win.Close();
            cm.Items.Add(miAct); cm.Items.Add(new Separator()); cm.Items.Add(miVer); cm.Items.Add(new Separator()); cm.Items.Add(miUn); cm.Items.Add(miQuit);
            win.ContextMenu = cm;

            // 位置: 覚えた所、なければ 右下 (作業領域 = タスクバーの上。WPF は DPI を考えた 論理 px)
            var wa = SystemParameters.WorkArea;
            double x = wa.Right - SIZE - MARGIN, y = wa.Bottom - SIZE - MARGIN;
            try
            {
                if (File.Exists(Core.POS))
                {
                    var p = File.ReadAllText(Core.POS).Trim().Split(',');
                    double px = double.Parse(p[0], System.Globalization.CultureInfo.InvariantCulture);
                    double py = double.Parse(p[1], System.Globalization.CultureInfo.InvariantCulture);
                    double vl = SystemParameters.VirtualScreenLeft, vt = SystemParameters.VirtualScreenTop;
                    double vw = SystemParameters.VirtualScreenWidth, vh = SystemParameters.VirtualScreenHeight;
                    if (px >= vl && py >= vt && px <= vl + vw - SIZE && py <= vt + vh - SIZE) { x = px; y = py; }
                }
            }
            catch { }
            win.WindowStartupLocation = WindowStartupLocation.Manual;
            win.Left = x; win.Top = y;

            // 色 (2 秒ごと)
            tm = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
            tm.Tick += (s, e) => { try { Paint(); } catch { } };
            // 仮想デスクトップ (0.5 秒ごと)
            vd = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(500) };
            vd.Tick += (s, e) => VdTick();
            // --app で 開いた窓: 出てきた 新しい B-06 の窓を 覚える (0.5 秒ごと 最大 20 秒)
            wt = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(500) };
            wt.Tick += (s, e) => WtTick();

            // アイコンを 先に 出す → 出た後で 窓探し・色・タイマー
            win.ContentRendered += (s, e) =>
            {
                Core.Log("icon shown: 起動から " + Math.Round((DateTime.Now - Process.GetCurrentProcess().StartTime).TotalMilliseconds) + "ms");
                try { Paint(); } catch { }
                tm.Start();
                var err = Native.VdInit();
                if (err.Length > 0) Core.Log("vdesk: 使えません (" + err + ") — 今の デスクトップだけ");
                else vd.Start();
            };

            // クリック (動かさずに 離した) / ドラッグ (位置を 覚える)
            win.MouseLeftButtonDown += (s, e) =>
            {
                double l0 = win.Left, t0 = win.Top;
                try { win.DragMove(); } catch { }
                if (Math.Abs(win.Left - l0) + Math.Abs(win.Top - t0) < 4) SafeAct();
                else
                {
                    try
                    {
                        Directory.CreateDirectory(Core.DIR);
                        File.WriteAllText(Core.POS, Math.Round(win.Left).ToString(System.Globalization.CultureInfo.InvariantCulture) + "," + Math.Round(win.Top).ToString(System.Globalization.CultureInfo.InvariantCulture));
                    }
                    catch { }
                }
            };

            // アンインストール・入れ直しの 合図で 閉じる
            var quit = new EventWaitHandle(false, EventResetMode.AutoReset, Core.QUIT_EVENT);
            quit.Reset();
            var th = new Thread(() =>
            {
                try
                {
                    quit.WaitOne();
                    Core.Log("quit: 合図を 受けて 終了");
                    win.Dispatcher.BeginInvoke(new Action(() => win.Close()));
                }
                catch { }
            });
            th.IsBackground = true;
            th.Start();

            app.Run(win);
            Core.Log("exit (終了)");
        }

        static TextBlock Text(string t, double size, bool bold, Thickness m)
        {
            var b = new TextBlock();
            b.Text = t;
            b.Foreground = Brushes.White;
            b.FontSize = size;
            if (bold) { b.FontWeight = FontWeights.Bold; b.FontFamily = new FontFamily("Segoe UI"); }
            b.HorizontalAlignment = HorizontalAlignment.Center;
            b.Margin = m;
            return b;
        }

        // 色: 窓なし = 灰色 / たたんである = 濃い青 / 出ている = 薄い青
        void Paint()
        {
            var h = Core.Target();
            string c = h == IntPtr.Zero ? Core.C_NONE : (Native.IsIconic(h) ? Core.C_FOLD : Core.C_OPEN);
            if (c != on) { on = c; bg.Background = BrushOf(c); Core.Log("color " + c); }
        }

        void SafeAct()
        {
            try { Act(); } catch (Exception ex) { Core.Log("click error: " + ex.Message); }
        }

        // クリック: 窓がない → 開く / 出ている → たたむ / たたんである → 戻す
        void Act()
        {
            var h = Core.Target();
            if (h == IntPtr.Zero) { pre = Core.B06Wins(); wn = 0; fresh = IntPtr.Zero; Core.OpenApp(); wt.Start(); }
            else if (Native.IsIconic(h)) Native.Front(h);
            else { Native.ShowWindow(h, Native.SW_MINIMIZE); Core.Remember(h); }
            Paint();
        }

        void WtTick()
        {
            try
            {
                wn++;
                var me = new WindowInteropHelper(win).Handle;
                if (fresh != IntPtr.Zero)
                {   // ブラウザが 開いた 直後に 自分で 位置を 戻すことが ある → 1 回だけ 確かめる (もう たたんでいれば 触らない)
                    wt.Stop();
                    if (Native.IsWindow(fresh) && !Native.IsIconic(fresh) && !Native.IsMaxAt(fresh, me))
                        Core.Log("maximize (2 回目): " + (Native.MaximizeAt(fresh, me) ? "OK" : "できません"));
                    return;
                }
                foreach (var h in Core.B06Wins())
                    if (!pre.Contains(h))
                    {
                        Core.Remember(h);
                        fresh = h;
                        Core.Log("maximize: 0x" + h.ToInt64().ToString("X") + " " + (Native.MaximizeAt(h, me) ? "OK" : "できません"));
                        Paint();
                        return;
                    }
                if (wn >= 40) wt.Stop();
            }
            catch { wt.Stop(); }
        }

        // 仮想デスクトップ (Ctrl+Win+← →) を 切り替えても ついて行く: 今の デスクトップに いなければ 移る
        // 今の デスクトップの ID が 分からない (窓が 1 つもない デスクトップ) 時は 小さな 見えない窓を 一瞬 作って その ID を 使う
        void VdTick()
        {
            try
            {
                var me = new WindowInteropHelper(win).Handle;
                if (Native.OnCurrent(me) != 0) return;
                var g = Native.CurrentDesktop(me);
                if (g == Guid.Empty) g = ProbeId();
                if (g == Guid.Empty) return;
                int hr = Native.MoveTo(me, g);
                if (hr == 0) { win.Topmost = false; win.Topmost = true; }
                else if (vdErr < 3) { vdErr++; Core.Log(string.Format("vdesk: 移動できません hr=0x{0:X8}", hr)); }
            }
            catch (Exception ex) { vd.Stop(); Core.Log("vdesk: 止めます (" + ex.Message + ")"); }
        }

        Guid ProbeId()
        {
            var pw = new Window();
            pw.WindowStyle = WindowStyle.None; pw.AllowsTransparency = true; pw.Background = Brushes.Transparent;
            pw.ShowInTaskbar = false; pw.ShowActivated = false; pw.Width = 1; pw.Height = 1; pw.Left = -32000; pw.Top = -32000;
            pw.Show();
            var g = Native.DesktopOf(new WindowInteropHelper(pw).Handle);
            pw.Close();
            return g;
        }

        // 右クリック「アンインストール」(v2.1): 確かめて → 別の プロセスで --uninstall と 同じ 処理 (常駐 = 自分は その中で 止められる)
        void AskUninstall()
        {
            if (MessageBox.Show("B-06 ウィジェットを削除しますか？", "B-06 PCウィジェット", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return;
            try
            {
                var si = new System.Diagnostics.ProcessStartInfo(Setup.Self, "--uninstall --yes");
                si.UseShellExecute = false;
                si.WorkingDirectory = System.IO.Path.GetTempPath();
                System.Diagnostics.Process.Start(si);
                Core.Log("menu: uninstall");
            }
            catch (Exception ex)
            {
                Core.Log("menu: uninstall 失敗 " + ex.Message);
                MessageBox.Show("削除 失敗: " + ex.Message, "B-06 PCウィジェット", MessageBoxButton.OK, MessageBoxImage.Error);
            }
        }
    }
}
