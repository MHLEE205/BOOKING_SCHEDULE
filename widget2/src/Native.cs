// =====================================================================
//  B-06 PCウィジェット  v2.0  (2026-12-08) — Windows の 窓を 探す・たたむ・戻す・仮想デスクトップ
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

        public const int SW_MINIMIZE = 6;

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
