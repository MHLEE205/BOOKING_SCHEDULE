// =====================================================================
//  B-06 PCウィジェット  v2.2  (2026-12-23) — Windows の 窓を 探す・たたむ・戻す・仮想デスクトップ
//  ✦ Powered by LEENAI Automation System
//  v1.9 (widget/b06widget.ps1) の C# 部分と 同じ 動き
// =====================================================================
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

namespace Leenai.B06Widget
{
    static class Native
    {
        delegate bool EnumProc(IntPtr h, IntPtr p);
        [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr p);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
        [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
        [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
        [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
        [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
        [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
        [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool f);
        [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
        [DllImport("user32.dll")] static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
        [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);

        [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
        [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint f);
        [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
        [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO i);

        [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
        [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int cbSize; public RECT rcMonitor, rcWork; public uint dwFlags; }

        public const int SW_MAXIMIZE = 3;
        public const int SW_MINIMIZE = 6;
        const int SW_RESTORE = 9;

        // h が at と 同じ モニターで 最大化されているか
        public static bool IsMaxAt(IntPtr h, IntPtr at)
        {
            return IsZoomed(h) && MonitorFromWindow(h, 2) == MonitorFromWindow(at, 2);   // 2 = MONITOR_DEFAULTTONEAREST
        }

        // h を at (ウィジェット) の ある モニターの 作業領域に 移して 最大化 (v2.2)
        public static bool MaximizeAt(IntPtr h, IntPtr at)
        {
            var mi = new MONITORINFO();
            mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
            if (!GetMonitorInfo(MonitorFromWindow(at, 2), ref mi)) return false;
            if (!IsMaxAt(h, at))
            {
                if (IsZoomed(h) || IsIconic(h)) ShowWindow(h, SW_RESTORE);   // 最大化の ままでは ほかの モニターに 移せない
                RECT r;
                int ww = mi.rcWork.R - mi.rcWork.L, wh = mi.rcWork.B - mi.rcWork.T, w = ww, t = wh;
                if (GetWindowRect(h, out r)) { w = Math.Min(r.R - r.L, ww); t = Math.Min(r.B - r.T, wh); }   // 元の 大きさは 残す (最大化を 解いた時の 大きさ)
                // 0x0014 = SWP_NOZORDER | SWP_NOACTIVATE
                if (!SetWindowPos(h, IntPtr.Zero, mi.rcWork.L + (ww - w) / 2, mi.rcWork.T + (wh - t) / 2, w, t, 0x0014)) return false;
                ShowWindow(h, SW_MAXIMIZE);
            }
            return IsMaxAt(h, at);
        }

        public static string Title(IntPtr h)
        {
            var sb = new StringBuilder(512);
            GetWindowText(h, sb, 512);
            return sb.ToString();
        }

        // Edge / Chrome の 窓だけ
        static bool Browser(IntPtr h)
        {
            uint pid;
            GetWindowThreadProcessId(h, out pid);
            try
            {
                var n = System.Diagnostics.Process.GetProcessById((int)pid).ProcessName.ToLowerInvariant();
                return n == "msedge" || n == "chrome";
            }
            catch { return false; }
        }

        // part を 含む窓 (prefix = true なら part で 始まる窓)
        public static List<IntPtr> Find(string part, bool prefix)
        {
            var r = new List<IntPtr>();
            EnumProc cb = (h, p) =>
            {
                if (!IsWindowVisible(h)) return true;
                var t = Title(h);
                bool ok = prefix ? t.StartsWith(part, StringComparison.OrdinalIgnoreCase)
                                 : t.IndexOf(part, StringComparison.OrdinalIgnoreCase) >= 0;
                if (ok && Browser(h)) r.Add(h);
                return true;
            };
            EnumWindows(cb, IntPtr.Zero);
            GC.KeepAlive(cb);
            return r;
        }

        // 前に 出す (たたんであれば 戻す)
        public static void Front(IntPtr h)
        {
            ShowWindow(h, IsIconic(h) ? 9 : 5);   // SW_RESTORE / SW_SHOW
            var fg = GetForegroundWindow();
            uint d;
            uint a = GetWindowThreadProcessId(fg, out d), me = GetCurrentThreadId();
            keybd_event(0x12, 0, 0, UIntPtr.Zero); keybd_event(0x12, 0, 2, UIntPtr.Zero);   // Alt (前に出すのを 許してもらう)
            if (a != me) AttachThreadInput(me, a, true);
            BringWindowToTop(h); SetForegroundWindow(h);
            if (a != me) AttachThreadInput(me, a, false);
        }

        // ── 仮想デスクトップ (Windows の 公開 API IVirtualDesktopManager だけ) ──
        [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("a5cd92ff-29be-454c-8d04-d82879fb3f1b")]
        interface IVirtualDesktopManager
        {
            [PreserveSig] int IsWindowOnCurrentVirtualDesktop(IntPtr h, out int on);
            [PreserveSig] int GetWindowDesktopId(IntPtr h, out Guid id);
            [PreserveSig] int MoveWindowToDesktop(IntPtr h, ref Guid id);
        }
        static IVirtualDesktopManager vdm;

        public static string VdInit()
        {
            try
            {
                vdm = (IVirtualDesktopManager)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("aa509086-5ca9-4c25-8f95-589d3c07b48a")));
                return "";
            }
            catch (Exception e) { vdm = null; return e.Message; }
        }
        // 1 = 今の デスクトップ / 0 = ほかの デスクトップ / -1 = 分からない
        public static int OnCurrent(IntPtr h)
        {
            if (vdm == null) return -1;
            int on;
            return vdm.IsWindowOnCurrentVirtualDesktop(h, out on) != 0 ? -1 : (on != 0 ? 1 : 0);
        }
        public static Guid DesktopOf(IntPtr h)
        {
            Guid g;
            if (vdm == null || vdm.GetWindowDesktopId(h, out g) != 0) return Guid.Empty;
            return g;
        }
        public static int MoveTo(IntPtr h, Guid g) { return vdm == null ? -1 : vdm.MoveWindowToDesktop(h, ref g); }
        // 今の デスクトップの ID: 前にある窓 → 今の デスクトップに ある 窓 (自分以外)
        public static Guid CurrentDesktop(IntPtr self)
        {
            var fg = GetForegroundWindow();
            if (fg != IntPtr.Zero && fg != self && OnCurrent(fg) == 1)
            {
                var g0 = DesktopOf(fg);
                if (g0 != Guid.Empty) return g0;
            }
            Guid r = Guid.Empty;
            EnumProc cb = (h, p) =>
            {
                if (h == self || !IsWindowVisible(h) || OnCurrent(h) != 1) return true;
                var g = DesktopOf(h);
                if (g != Guid.Empty) { r = g; return false; }
                return true;
            };
            EnumWindows(cb, IntPtr.Zero);
            GC.KeepAlive(cb);
            return r;
        }
    }
}
