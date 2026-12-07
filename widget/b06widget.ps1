# =====================================================================
#  B-06 PCウィジェット  v1.4  (2026-12-07)
#  ✦ Powered by LEENAI Automation System
#   v1.1: b06widget.vbs から 黒い窓なしで 起動
#   v1.2: たたむのは 必ず 窓 1 つだけ (B-06 が 一時的に付ける title の 印 #<トークン> で 探す)
#   v1.3: いつも 右下に いる (Windows の ログインで 自動 起動)。B-06 の窓が ない = 灰色 / ある = 青
#         クリック: 灰色 → B-06 を 専用の窓 (Edge --app) で 開く / 青 → 出ていれば たたむ・たたんであれば 戻す
#   v1.4: Edge の --app 窓は title が URL (「mhlee205.github.io/BOOKING_SCHEDULE/…」) → それも B-06 の窓とみなす。
#         --app で 開いた窓は 出てきた hwnd を 覚えて 優先。--app 窓は document.title が 窓に出ない → 印が 見つからなければ 前にある B-06 の窓
#
#  引数:
#   leenai-b06:resident       … 常駐だけ (Windows の スタートアップ・install の後)
#   leenai-b06:fold:<トークン> … B-06 から: その印の 窓 1 つを たたむ (常駐が 動いていれば そちらに 任せて 終わる)
#   leenai-b06:fold           … 古い呼び方: 今 前にある B-06 の窓 1 つだけ
#  ※ B-06 の <title> (LEENAI B-06 …) で 窓を探す — B-06 側の title を変えないこと
# =====================================================================
param([string]$Arg = '')

$ErrorActionPreference = 'Stop'
$SIZE   = 60     # アイコンの大きさ (論理 px, 約 1.5cm)
$MARGIN = 12     # 画面の端からの すき間
$TITLE  = 'LEENAI B-06'
$URL    = 'https://mhlee205.github.io/BOOKING_SCHEDULE/?b6app=1'   # b6app=1 → B-06 が「専用の窓」と分かる (右下の ページ内アイコンを 出さない)
$URLT   = 'mhlee205.github.io/BOOKING_SCHEDULE'                   # --app 窓の title (Edge は URL を 出す)
$BLUE   = '#2563EB'
$GRAY   = '#8A9099'
$DIR    = Join-Path $env:LOCALAPPDATA 'LEENAI\B06Widget'
$POS    = Join-Path $DIR 'pos.json'
$HWF    = Join-Path $DIR 'hwnd.txt'    # 最後に たたんだ 窓 (常駐の ウィジェットに 渡す)
$TOK    = if($Arg -match 'fold:([A-Za-z0-9]{4,16})'){ $Matches[1] } else { '' }
$FOLD   = $Arg -match 'fold'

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
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool f);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  public static bool AnyProc = false;   // テスト用 (メモ帳などの 窓でも)
  public static string Title(IntPtr h){ var sb = new StringBuilder(512); GetWindowText(h, sb, 512); return sb.ToString(); }
  static bool Browser(IntPtr h){
    if(AnyProc) return true;
    uint pid; GetWindowThreadProcessId(h, out pid);
    try{ var n = System.Diagnostics.Process.GetProcessById((int)pid).ProcessName.ToLower(); return n == "msedge" || n == "chrome"; }catch{ return false; }
  }
  // part を 含む窓 (prefix=true なら part で 始まる窓)
  public static List<IntPtr> Find(string part, bool prefix){
    var r = new List<IntPtr>();
    EnumWindows((h, p) => {
      if(!IsWindowVisible(h)) return true;
      var t = Title(h);
      bool ok = prefix ? t.StartsWith(part, StringComparison.OrdinalIgnoreCase) : t.IndexOf(part, StringComparison.OrdinalIgnoreCase) >= 0;
      if(ok && Browser(h)) r.Add(h);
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
$TEST = $env:B06W_TEST_ANYPROC -eq '1'   # テスト用: どの窓でも・別の Mutex・別のフォルダ・80px 左
if($TEST){ [B06W]::AnyProc = $true; $TITLE = 'LEENAI B-06 dummy'; $URLT = 'b06-dummy-app/BOOKING_SCHEDULE'; $DIR = Join-Path $env:TEMP 'B06WidgetTest'; $POS = Join-Path $DIR 'pos.json'; $HWF = Join-Path $DIR 'hwnd.txt' }

# B-06 の窓 (title が「LEENAI B-06」で 始まる 又は --app 窓の URL を 含む。元のタブ「B-06 (別ウィンドウで使用中)」は 入らない)
function B06Wins {
  $r = New-Object System.Collections.Generic.List[IntPtr]
  foreach($h in @([B06W]::Find($TITLE, $true)) + @([B06W]::Find($URLT, $false))){
    if(-not $r.Contains($h) -and ([B06W]::Title($h)).IndexOf('別ウィンドウで使用中') -lt 0){ $r.Add($h) } }
  return @($r)
}

# たたむ窓を 1 つだけ 決める: トークンあり → その印の窓 (0.2 秒ごと 最大 3 秒 待つ) / なし → 前にある B-06 の窓
function Pick {
  if($TOK){
    for($i = 0; $i -lt 15; $i++){
      $w = @([B06W]::Find('#'+$TOK, $false)); if($w.Count -ge 1){ return $w[0] }
      if($i -ge 4){ $fg = [B06W]::GetForegroundWindow(); if((B06Wins) -contains $fg){ return $fg } }   # --app 窓: 印は 窓に出ない → 前にある B-06 の窓
      Start-Sleep -Milliseconds 200 }
    $ws = B06Wins; if($ws.Count -eq 1){ return $ws[0] }
    return [IntPtr]::Zero
  }
  $fg = [B06W]::GetForegroundWindow()
  if((B06Wins) -contains $fg){ return $fg }
  return [IntPtr]::Zero
}
function Remember($h){ try { New-Item -ItemType Directory -Force $DIR | Out-Null; Set-Content -Path $HWF -Value ([string]$h.ToInt64()) } catch {} }
# 1 つだけ 最小化して 覚える (ファイルにも — 常駐の ウィジェットが 使う)
function Fold {
  $h = Pick
  if($h -ne [IntPtr]::Zero){ [void][B06W]::ShowWindow($h, 6); Remember $h }   # SW_MINIMIZE
  return $h
}
# 戻す・たたむ 相手: 最後に たたんだ窓 (まだ B-06 なら) → なければ 見つかった B-06 の窓
function Target {
  $ws = B06Wins
  $h = [IntPtr]::Zero
  try { if(Test-Path $HWF){ $h = [IntPtr][int64]([string](Get-Content $HWF -Raw)).Trim() } } catch {}
  if($h -ne [IntPtr]::Zero -and ($ws -contains $h)){ return $h }
  if($ws.Count){ return $ws[0] }
  return [IntPtr]::Zero
}
# B-06 を 専用の窓で 開く (Edge → Chrome → 既定のブラウザ)
function OpenApp {
  $c = @()
  foreach($n in 'msedge.exe', 'chrome.exe'){
    foreach($root in 'HKCU:', 'HKLM:'){
      try { $v = (Get-ItemProperty "$root\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\$n" -ErrorAction Stop).'(default)'; if($v){ $c += $v } } catch {} }
    if($n -eq 'msedge.exe'){ $c += "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe" }
    else { $c += "$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe" }
  }
  foreach($e in $c){ if($e -and (Test-Path $e)){ Start-Process -FilePath $e -ArgumentList "--app=$URL"; return } }
  Start-Process $URL
}

# もう 常駐が 動いている → その窓 1 つを たたむだけ (戻すのは 常駐の ウィジェット)
$MN = if($TEST){ 'Local\LEENAI_B06Widget_TEST' } else { 'Local\LEENAI_B06Widget' }
$mtx = New-Object System.Threading.Mutex($false, $MN)
if(-not $mtx.WaitOne(0)){ if($FOLD){ [void](Fold) }; exit }

try {
  try { Remove-Item $HWF -ErrorAction SilentlyContinue } catch {}   # 前回の 窓は 使わない
  if($FOLD){ [void](Fold) }

  Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase
  [xml]$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        WindowStyle="None" AllowsTransparency="True" Background="Transparent" Topmost="True"
        ShowInTaskbar="False" ResizeMode="NoResize" Width="$SIZE" Height="$SIZE"
        ToolTip="B-06 ブッキングスケジュール — クリックで開く・たたむ ✦ Powered by LEENAI Automation System">
  <Border Name="bg" CornerRadius="12" Background="$GRAY" BorderBrush="#FFFFFF" BorderThickness="1.5" Cursor="Hand">
    <Border.Effect><DropShadowEffect BlurRadius="8" ShadowDepth="1" Opacity="0.45"/></Border.Effect>
    <StackPanel VerticalAlignment="Center" HorizontalAlignment="Center">
      <TextBlock Text="B-06" Foreground="White" FontWeight="Bold" FontSize="$([math]::Round($SIZE*0.30))" HorizontalAlignment="Center" FontFamily="Segoe UI"/>
      <TextBlock Text="ブッキング" Foreground="White" FontSize="$([math]::Round($SIZE*0.13,1))" HorizontalAlignment="Center" Margin="0,-1,0,0"/>
      <TextBlock Text="スケジュール" Foreground="White" FontSize="$([math]::Round($SIZE*0.13,1))" HorizontalAlignment="Center"/>
    </StackPanel>
  </Border>
  <Window.ContextMenu>
    <ContextMenu>
      <MenuItem Header="開く / たたむ"/>
      <MenuItem Header="終了"/>
    </ContextMenu>
  </Window.ContextMenu>
</Window>
"@
  $win = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $xaml))
  $bg = $win.FindName('bg')
  $bc = New-Object System.Windows.Media.BrushConverter

  # 位置: 覚えた所、なければ 右下 (作業領域 = タスクバーの上。WPF は DPI を考えた 論理 px)
  $wa = [System.Windows.SystemParameters]::WorkArea
  $x = $wa.Right - $SIZE - $MARGIN; $y = $wa.Bottom - $SIZE - $MARGIN
  try { if(Test-Path $POS){ $p = Get-Content $POS -Raw | ConvertFrom-Json
      $vl = [System.Windows.SystemParameters]::VirtualScreenLeft; $vt = [System.Windows.SystemParameters]::VirtualScreenTop
      $vw = [System.Windows.SystemParameters]::VirtualScreenWidth; $vh = [System.Windows.SystemParameters]::VirtualScreenHeight
      if($p.x -ge $vl -and $p.y -ge $vt -and $p.x -le $vl+$vw-$SIZE -and $p.y -le $vt+$vh-$SIZE){ $x = $p.x; $y = $p.y } } } catch {}
  if($TEST){ $x -= 80 }
  $win.WindowStartupLocation = 'Manual'; $win.Left = $x; $win.Top = $y

  # 色: B-06 の窓が ある = 青 / ない = 灰色 (2 秒ごと)
  $script:on = $null
  $paint = { $c = (B06Wins).Count -gt 0
    if($c -ne $script:on){ $script:on = $c; $bg.Background = $bc.ConvertFromString($(if($c){ $BLUE } else { $GRAY })) } }
  $tm = New-Object System.Windows.Threading.DispatcherTimer
  $tm.Interval = [TimeSpan]::FromSeconds(2)
  $tm.Add_Tick({ try { & $paint } catch {} })
  $tm.Start()
  & $paint

  # クリック: 窓がない → 開く / 出ている → たたむ / たたんである → 戻す
  # --app で 開いた窓: 出てきた 新しい B-06 の窓 (hwnd) を 覚えて 優先 (0.5 秒ごと 最大 20 秒)
  $script:pre = @(); $script:wn = 0
  $wt = New-Object System.Windows.Threading.DispatcherTimer
  $wt.Interval = [TimeSpan]::FromMilliseconds(500)
  $wt.Add_Tick({ try { $script:wn++
      $nw = @(B06Wins | Where-Object { $script:pre -notcontains $_ })
      if($nw.Count){ Remember $nw[0]; $wt.Stop(); & $paint } elseif($script:wn -ge 40){ $wt.Stop() } } catch { $wt.Stop() } })
  $act = {
    $h = Target
    if($h -eq [IntPtr]::Zero){ $script:pre = @(B06Wins); $script:wn = 0; OpenApp; $wt.Start() }
    elseif([B06W]::IsIconic($h)){ [B06W]::Front($h) }
    else { [void][B06W]::ShowWindow($h, 6); Remember $h }
    & $paint
  }
  $win.Add_MouseLeftButtonDown({
    $l0 = $win.Left; $t0 = $win.Top
    try { $win.DragMove() } catch {}
    if([math]::Abs($win.Left-$l0) + [math]::Abs($win.Top-$t0) -lt 4){ try { & $act } catch {} }
    else { try { New-Item -ItemType Directory -Force $DIR | Out-Null
        @{x=[math]::Round($win.Left); y=[math]::Round($win.Top)} | ConvertTo-Json | Set-Content -Encoding UTF8 $POS } catch {} }
  })
  $win.ContextMenu.Items[0].Add_Click({ try { & $act } catch {} })
  $win.ContextMenu.Items[1].Add_Click({ $win.Close() })

  [void]$win.ShowDialog()
}
finally { $mtx.ReleaseMutex(); $mtx.Dispose() }
