# =====================================================================
#  B-06 PCウィジェット  v1.1  (2026-12-07)  — v1.1: b06widget.vbs から 黒い窓なしで 起動
#  ✦ Powered by LEENAI Automation System
#
#  B-06 の「▣ ウィジェット → PCウィジェット」から leenai-b06:fold で起動。
#   1) タイトルに「LEENAI B-06」がある Edge / Chrome の窓を 最小化
#   2) 画面の右下に いつも一番上の 小さなアイコン (クリック → B-06 の窓を戻す)
#  ※ B-06 の <title> (LEENAI B-06) で 窓を探す — B-06 側の title を変えないこと
# =====================================================================
param([string]$Arg = '')

$ErrorActionPreference = 'Stop'
$SIZE   = 60     # アイコンの大きさ (論理 px, 約 1.5cm)
$MARGIN = 12     # 画面の端からの すき間
$TITLE  = 'LEENAI B-06'
$URL    = 'https://mhlee205.github.io/BOOKING_SCHEDULE/'
$DIR    = Join-Path $env:LOCALAPPDATA 'LEENAI\B06Widget'
$POS    = Join-Path $DIR 'pos.json'

Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class B06W {
  delegate bool EnumProc(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr p);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool f);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  public static List<IntPtr> Find(string title){
    var r = new List<IntPtr>();
    EnumWindows((h, p) => {
      if(!IsWindowVisible(h)) return true;
      var sb = new StringBuilder(512); GetWindowText(h, sb, 512); var t = sb.ToString();
      if(t.IndexOf(title, StringComparison.OrdinalIgnoreCase) < 0) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      try{ var n = System.Diagnostics.Process.GetProcessById((int)pid).ProcessName.ToLower();
        if(n == "msedge" || n == "chrome") r.Add(h); }catch{}
      return true; }, IntPtr.Zero);
    return r;
  }
  public static void Front(IntPtr h){
    ShowWindow(h, IsIconic(h) ? 9 : 5);              // SW_RESTORE / SW_SHOW
    var fg = GetForegroundWindow(); uint d;
    uint a = GetWindowThreadProcessId(fg, out d), me = GetCurrentThreadId();
    keybd_event(0x12, 0, 0, UIntPtr.Zero); keybd_event(0x12, 0, 2, UIntPtr.Zero);   // Alt (前に出すのを 許してもらう)
    if(a != me) AttachThreadInput(me, a, true);
    BringWindowToTop(h); SetForegroundWindow(h);
    if(a != me) AttachThreadInput(me, a, false);
  }
}
'@

function Fold { $w = [B06W]::Find($TITLE); foreach($h in $w){ [void][B06W]::ShowWindow($h, 6) }; return $w }   # SW_MINIMIZE

# もう動いている → 最小化だけ
$mtx = New-Object System.Threading.Mutex($false, 'Local\LEENAI_B06Widget')
if(-not $mtx.WaitOne(0)){ [void](Fold); exit }

try {
  $script:hw = @(Fold)

  Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase
  [xml]$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        WindowStyle="None" AllowsTransparency="True" Background="Transparent" Topmost="True"
        ShowInTaskbar="False" ResizeMode="NoResize" Width="$SIZE" Height="$SIZE"
        ToolTip="B-06 ブッキングスケジュール — クリックで開く ✦ Powered by LEENAI Automation System">
  <Border CornerRadius="12" Background="#2563EB" BorderBrush="#FFFFFF" BorderThickness="1.5" Cursor="Hand">
    <Border.Effect><DropShadowEffect BlurRadius="8" ShadowDepth="1" Opacity="0.45"/></Border.Effect>
    <StackPanel VerticalAlignment="Center" HorizontalAlignment="Center">
      <TextBlock Text="B-06" Foreground="White" FontWeight="Bold" FontSize="$([math]::Round($SIZE*0.30))" HorizontalAlignment="Center" FontFamily="Segoe UI"/>
      <TextBlock Text="ブッキング" Foreground="White" FontSize="$([math]::Round($SIZE*0.13,1))" HorizontalAlignment="Center" Margin="0,-1,0,0"/>
      <TextBlock Text="スケジュール" Foreground="White" FontSize="$([math]::Round($SIZE*0.13,1))" HorizontalAlignment="Center"/>
    </StackPanel>
  </Border>
  <Window.ContextMenu>
    <ContextMenu>
      <MenuItem Header="開く" Name="mOpen"/>
      <MenuItem Header="閉じる" Name="mClose"/>
    </ContextMenu>
  </Window.ContextMenu>
</Window>
"@
  $win = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $xaml))

  # 位置: 覚えた所、なければ 右下 (作業領域 = タスクバーの上。WPF は DPI を考えた 論理 px)
  $wa = [System.Windows.SystemParameters]::WorkArea
  $x = $wa.Right - $SIZE - $MARGIN; $y = $wa.Bottom - $SIZE - $MARGIN
  try { if(Test-Path $POS){ $p = Get-Content $POS -Raw | ConvertFrom-Json
      $vl = [System.Windows.SystemParameters]::VirtualScreenLeft; $vt = [System.Windows.SystemParameters]::VirtualScreenTop
      $vw = [System.Windows.SystemParameters]::VirtualScreenWidth; $vh = [System.Windows.SystemParameters]::VirtualScreenHeight
      if($p.x -ge $vl -and $p.y -ge $vt -and $p.x -le $vl+$vw-$SIZE -and $p.y -le $vt+$vh-$SIZE){ $x = $p.x; $y = $p.y } } } catch {}
  $win.WindowStartupLocation = 'Manual'; $win.Left = $x; $win.Top = $y

  $open = {
    $h = $script:hw | Where-Object { [B06W]::IsWindow($_) } | Select-Object -First 1
    if(-not $h){ $h = [B06W]::Find($TITLE) | Select-Object -First 1 }
    if($h){ [B06W]::Front($h) } else { Start-Process $URL }
    $win.Close()
  }
  $win.Add_MouseLeftButtonDown({
    $l0 = $win.Left; $t0 = $win.Top
    try { $win.DragMove() } catch {}
    if([math]::Abs($win.Left-$l0) + [math]::Abs($win.Top-$t0) -lt 4){ & $open }
    else { try { New-Item -ItemType Directory -Force $DIR | Out-Null
        @{x=[math]::Round($win.Left); y=[math]::Round($win.Top)} | ConvertTo-Json | Set-Content -Encoding UTF8 $POS } catch {} }
  })
  $win.ContextMenu.Items[0].Add_Click({ & $open })
  $win.ContextMenu.Items[1].Add_Click({ $win.Close() })

  [void]$win.ShowDialog()
}
finally { $mtx.ReleaseMutex(); $mtx.Dispose() }
