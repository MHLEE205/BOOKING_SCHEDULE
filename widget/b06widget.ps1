# =====================================================================
#  B-06 PCウィジェット  v1.9  (2026-12-08)
#  ✦ Powered by LEENAI Automation System
#  ⚠ 一時停止中 (2026-12-08 EDR 検知・セキュリティ確認中)。テストで この ps1 / vbs を 実行しない (テストモード・一時フォルダでも)。
#    確認は 構文検査 (Parser::ParseFile) と 静的な 確認だけ。
#   v1.1: b06widget.vbs から 黒い窓なしで 起動
#   v1.2: たたむのは 必ず 窓 1 つだけ (B-06 が 一時的に付ける title の 印 #<トークン> で 探す)
#   v1.3: いつも 右下に いる (Windows の ログインで 自動 起動)。B-06 の窓が ない = 灰色 / ある = 青
#         クリック: 灰色 → B-06 を 専用の窓 (Edge --app) で 開く / 青 → 出ていれば たたむ・たたんであれば 戻す
#   v1.4: Edge の --app 窓は title が URL (「mhlee205.github.io/BOOKING_SCHEDULE/…」) → それも B-06 の窓とみなす。
#         --app で 開いた窓は 出てきた hwnd を 覚えて 優先。--app 窓は document.title が 窓に出ない → 印が 見つからなければ 前にある B-06 の窓
#   v1.5: 起動を 速く — タスク スケジューラ (ログオン時・遅延なし) から 起動 / C# は DLL に キャッシュ (2 回目から コンパイルなし) /
#         アイコンを 先に 出して 窓探しは その後。Edge を 必ず 優先 (パスの 引用符・引数を 外して 確認)。ログ widget.log (最近 200 行)
#   v1.6: 色を 3 段階 — 窓なし = 灰色 / たたんである (最小化) = 濃い青 / 画面に 出ている = 薄い青 (IsIconic で 判定)
#   v1.7: 仮想デスクトップ (Ctrl+Win+← →) を 切り替えても ついて行く — 公開 API IVirtualDesktopManager で 今の デスクトップへ 移る (0.5 秒ごと)。使えない PC では 今までどおり
#   v1.8: 自動 更新 — 起動 30 秒後と 6 時間ごとに widget/version.json を 見て、新しい版なら 内容を 確かめて (sha256・構文・頭の版) 入れ替え → 新しい版で 起動し直す
#   v1.9: 自動 確認は やめた — 右クリック「更新を確認」の 時だけ。新しい版は「更新する / あとで」で 聞いてから (手順は v1.8 と 同じ)
#
#  ★ 開発メモ: この ファイル (又は b06widget.vbs) を 変えたら、上の 1 行目の 版 と $VER を 上げて、
#    widget/tools/make-version.ps1 を 実行して widget/version.json (版・sha256) も 一緒に commit すること。
#    レジストリ・タスク スケジューラ の 変更が 要る 版は make-version.ps1 -NeedInstall (入れ替えず「install.cmd を もう一度」と 出す)
#
#  引数:
#   leenai-b06:resident       … 常駐だけ (Windows の スタートアップ・install の後)
#   leenai-b06:resident:upd   … 自動 更新の後の 起動 (たたんだ 窓 hwnd.txt を 引き継ぐ)
#   leenai-b06:fold:<トークン> … B-06 から: その印の 窓 1 つを たたむ (常駐が 動いていれば そちらに 任せて 終わる)
#   leenai-b06:fold           … 古い呼び方: 今 前にある B-06 の窓 1 つだけ
#  ※ B-06 の <title> (LEENAI B-06 …) で 窓を探す — B-06 側の title を変えないこと
# =====================================================================
param([string]$Arg = '')

# 色 (3 段階)
$C_NONE = '#8A9099'   # B-06 の窓が ない
$C_FOLD = '#2563EB'   # たたんである (最小化)
$C_OPEN = '#519BF3'   # 画面に 出ている

$ErrorActionPreference = 'Stop'
$SIZE   = 60     # アイコンの大きさ (論理 px, 約 1.5cm)
$MARGIN = 12     # 画面の端からの すき間
$TITLE  = 'LEENAI B-06'
$URL    = 'https://mhlee205.github.io/BOOKING_SCHEDULE/?b6app=1'   # b6app=1 → B-06 が「専用の窓」と分かる (右下の ページ内アイコンを 出さない)
$URLT   = 'mhlee205.github.io/BOOKING_SCHEDULE'                   # --app 窓の title (Edge は URL を 出す)
$DIR    = Join-Path $env:LOCALAPPDATA 'LEENAI\B06Widget'
$POS    = Join-Path $DIR 'pos.json'
$HWF    = Join-Path $DIR 'hwnd.txt'    # 最後に たたんだ 窓 (常駐の ウィジェットに 渡す)
$TOK    = if($Arg -match 'fold:([A-Za-z0-9]{4,16})'){ $Matches[1] } else { '' }
$FOLD   = $Arg -match 'fold'
$LOG    = Join-Path $DIR 'widget.log'
$T0     = try { (Get-Process -Id $PID).StartTime } catch { Get-Date }   # powershell が 起動した 時刻
$VER    = '1.9'
$UPDURL = if($env:B06W_UPD_URL){ $env:B06W_UPD_URL } else { 'https://mhlee205.github.io/BOOKING_SCHEDULE/widget/' }   # version.json と ファイルの 置き場所 (テストは 環境変数で)
$HERE   = $PSScriptRoot   # 入れ替える ファイルの 場所 (インストール先)

# ログ (最近 200 行だけ 残す)。失敗しても 何もしない
function Log([string]$m){
  try { New-Item -ItemType Directory -Force $DIR | Out-Null
    Add-Content -Path $LOG -Encoding UTF8 -Value ("{0:yyyy-MM-dd HH:mm:ss.fff} [{1}] {2}" -f (Get-Date), $PID, $m)
    $l = @(Get-Content $LOG -Encoding UTF8); if($l.Count -gt 220){ Set-Content -Path $LOG -Encoding UTF8 -Value $l[-200..-1] } } catch {}
}

$CS = @'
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
  // 仮想デスクトップ (Windows の 公開 API IVirtualDesktopManager だけ — 非公開 API は 使わない)
  [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("a5cd92ff-29be-454c-8d04-d82879fb3f1b")]
  interface IVirtualDesktopManager {
    [PreserveSig] int IsWindowOnCurrentVirtualDesktop(IntPtr h, out int on);
    [PreserveSig] int GetWindowDesktopId(IntPtr h, out Guid id);
    [PreserveSig] int MoveWindowToDesktop(IntPtr h, ref Guid id);
  }
  static IVirtualDesktopManager vdm;
  public static string VdInit(){
    try { vdm = (IVirtualDesktopManager)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("aa509086-5ca9-4c25-8f95-589d3c07b48a"))); return ""; }
    catch(Exception e){ vdm = null; return e.Message; }
  }
  // 1 = 今の デスクトップ / 0 = ほかの デスクトップ / -1 = 分からない
  public static int OnCurrent(IntPtr h){ if(vdm == null) return -1; int on; return vdm.IsWindowOnCurrentVirtualDesktop(h, out on) != 0 ? -1 : (on != 0 ? 1 : 0); }
  public static Guid DesktopOf(IntPtr h){ Guid g; if(vdm == null || vdm.GetWindowDesktopId(h, out g) != 0) return Guid.Empty; return g; }
  public static int MoveTo(IntPtr h, Guid g){ return vdm == null ? -1 : vdm.MoveWindowToDesktop(h, ref g); }
  // 今の デスクトップの ID: 前にある窓 → 今の デスクトップに ある 窓 (自分以外)
  public static Guid CurrentDesktop(IntPtr self){
    var fg = GetForegroundWindow();
    if(fg != IntPtr.Zero && fg != self && OnCurrent(fg) == 1){ var g = DesktopOf(fg); if(g != Guid.Empty) return g; }
    Guid r = Guid.Empty;
    EnumWindows((h, p) => {
      if(h == self || !IsWindowVisible(h) || OnCurrent(h) != 1) return true;
      var g = DesktopOf(h); if(g != Guid.Empty){ r = g; return false; }
      return true; }, IntPtr.Zero);
    return r;
  }
}
'@
# C# は DLL に キャッシュ (名前に ソースの ハッシュ — 中身が 変われば 作り直す)。だめなら いつもどおり メモリで コンパイル
$tc = Get-Date; $how = 'cache'
try {
  $hx = -join ([Security.Cryptography.SHA1]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($CS))[0..5] | ForEach-Object { $_.ToString('x2') })
  $dll = Join-Path $DIR "B06W_$hx.dll"
  if(-not (Test-Path $dll)){
    $how = 'compile'
    New-Item -ItemType Directory -Force $DIR | Out-Null
    $tmp = "$dll.$PID.tmp.dll"
    Add-Type -TypeDefinition $CS -OutputAssembly $tmp -OutputType Library
    try { Move-Item -Force $tmp $dll } catch { $dll = $tmp }   # 同時に 2 つ 起動した時は 自分の tmp を使う
    Get-ChildItem $DIR -Filter 'B06W_*.dll' -ErrorAction SilentlyContinue | Where-Object { $_.FullName -ne $dll } | ForEach-Object { try { Remove-Item $_.FullName -ErrorAction Stop } catch {} }
  }
  Add-Type -Path $dll
} catch {
  $how = "memory ($($_.Exception.Message))"
  if(-not ('B06W' -as [type])){ Add-Type -TypeDefinition $CS }
}
$CMS = [math]::Round(((Get-Date) - $tc).TotalMilliseconds)
$TEST =$env:B06W_TEST_ANYPROC -eq '1'   # テスト用: どの窓でも・別の Mutex・別のフォルダ・80px 左
if($TEST){ [B06W]::AnyProc = $true; $TITLE = 'LEENAI B-06 dummy'; $URLT = 'b06-dummy-app/BOOKING_SCHEDULE'; $DIR = Join-Path $env:TEMP 'B06WidgetTest'; $POS = Join-Path $DIR 'pos.json'; $HWF = Join-Path $DIR 'hwnd.txt'; $LOG = Join-Path $DIR 'widget.log' }
$UPD = Join-Path $DIR 'update'   # 自動 更新の 一時 フォルダ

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
# レジストリの パス値を きれいに: 環境変数を 展開・引用符と 後ろの 引数を 外す ("C:\..\msedge.exe" --x → C:\..\msedge.exe)
function CleanPath([string]$v){
  if(-not $v){ return '' }
  $v = [Environment]::ExpandEnvironmentVariables($v).Trim()
  if($v.StartsWith('"')){ $i = $v.IndexOf('"', 1); if($i -gt 0){ $v = $v.Substring(1, $i - 1) } else { $v = $v.Trim('"') } }
  elseif($v -match '^(.+?\.exe)\b'){ $v = $Matches[1] }
  return $v.Trim()
}
# exe の 候補 (App Paths HKCU/HKLM/WOW6432Node → よくある場所)。見つかった 最初の 1 つ
function FindExe([string]$n, [string[]]$more){
  $c = @()
  foreach($k in "HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\$n", "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\$n", "HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths\$n"){
    try { $c += (Get-ItemProperty $k -ErrorAction Stop).'(default)' } catch {} }
  foreach($e in @($c + $more)){ $p = CleanPath $e; if($p -and (Test-Path -LiteralPath $p -PathType Leaf)){ return $p } }
  return ''
}
# B-06 を 専用の窓で 開く: Edge が あれば 必ず Edge --app。Chrome は Edge が 本当に ない時だけ → それも なければ 既定のブラウザ
function OpenApp {
  $e = FindExe 'msedge.exe' @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe", "$env:LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe")
  if(-not $e){ $e = FindExe 'chrome.exe' @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") }
  if($e){ Log "open: $e --app=$URL"; Start-Process -FilePath $e -ArgumentList "--app=$URL"; return }
  Log "open: (Edge/Chrome なし) 既定のブラウザ $URL"
  Start-Process $URL
}

# もう 常駐が 動いている → その窓 1 つを たたむだけ (戻すのは 常駐の ウィジェット)
$MN = if($TEST){ 'Local\LEENAI_B06Widget_TEST' } else { 'Local\LEENAI_B06Widget' }
$mtx = New-Object System.Threading.Mutex($false, $MN)
if(-not $mtx.WaitOne(0)){ if($FOLD){ [void](Fold) }; exit }

try {
  $up = try { [math]::Round(((Get-Date) - (Get-Process explorer -ErrorAction Stop | Sort-Object StartTime | Select-Object -First 1).StartTime).TotalSeconds) } catch { '?' }
  Log "start v$VER arg='$Arg' ps起動から $([math]::Round(((Get-Date) - $T0).TotalMilliseconds))ms (C# $how $($CMS)ms) / ログオン(explorer)から $($up)s"
  if($Arg -notmatch ':upd'){ try { Remove-Item $HWF -ErrorAction SilentlyContinue } catch {} }   # 前回の 窓は 使わない (自動 更新の 後は 引き継ぐ)
  if($FOLD){ [void](Fold) }

  Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase
  [xml]$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        WindowStyle="None" AllowsTransparency="True" Background="Transparent" Topmost="True"
        ShowInTaskbar="False" ResizeMode="NoResize" Width="$SIZE" Height="$SIZE"
        ToolTip="B-06 ブッキングスケジュール — クリックで開く・たたむ ✦ Powered by LEENAI Automation System">
  <Border Name="bg" CornerRadius="12" Background="$C_NONE" BorderBrush="#FFFFFF" BorderThickness="1.5" Cursor="Hand">
    <Border.Effect><DropShadowEffect BlurRadius="8" ShadowDepth="1" Opacity="0.45"/></Border.Effect>
    <StackPanel VerticalAlignment="Center" HorizontalAlignment="Center">
      <StackPanel.Effect><DropShadowEffect BlurRadius="3" ShadowDepth="0.6" Opacity="0.35" Color="#0B2A5C"/></StackPanel.Effect>
      <TextBlock Text="B-06" Foreground="White" FontWeight="Bold" FontSize="$([math]::Round($SIZE*0.30))" HorizontalAlignment="Center" FontFamily="Segoe UI"/>
      <TextBlock Text="ブッキング" Foreground="White" FontSize="$([math]::Round($SIZE*0.13,1))" HorizontalAlignment="Center" Margin="0,-1,0,0"/>
      <TextBlock Text="スケジュール" Foreground="White" FontSize="$([math]::Round($SIZE*0.13,1))" HorizontalAlignment="Center"/>
    </StackPanel>
  </Border>
  <Window.ContextMenu>
    <ContextMenu>
      <MenuItem Header="開く / たたむ" Tag="act"/>
      <Separator/>
      <MenuItem Header="バージョン v$VER" Tag="ver" IsEnabled="False"/>
      <MenuItem Header="更新を確認" Tag="chk"/>
      <MenuItem Header="更新があります — install.cmd を もう一度" Tag="inst" Visibility="Collapsed" IsEnabled="False"/>
      <Separator/>
      <MenuItem Header="終了" Tag="quit"/>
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

  # 色: 窓なし = 灰色 / たたんである = 濃い青 / 出ている = 薄い青 (2 秒ごと・クリック直後)
  $script:on = $null
  $paint = { $h = Target
    $c = if($h -eq [IntPtr]::Zero){ $C_NONE } elseif([B06W]::IsIconic($h)){ $C_FOLD } else { $C_OPEN }
    if($c -ne $script:on){ $script:on = $c; $bg.Background = $bc.ConvertFromString($c); Log "color $c" } }
  $tm = New-Object System.Windows.Threading.DispatcherTimer
  $tm.Interval = [TimeSpan]::FromSeconds(2)
  $tm.Add_Tick({ try { & $paint } catch {} })
  # 仮想デスクトップ (Ctrl+Win+← →) を 切り替えても ついて行く (v1.7): 0.5 秒ごと、今の デスクトップに いなければ 移る
  # 今の デスクトップの ID が 分からない (窓が 1 つもない デスクトップ) 時は 小さな 見えない窓を 一瞬 作って その ID を 使う
  $script:vdOk = $false; $script:vdErr = 0
  $vd = New-Object System.Windows.Threading.DispatcherTimer
  $vd.Interval = [TimeSpan]::FromMilliseconds(500)
  $probeId = {
    $pw = New-Object System.Windows.Window
    $pw.WindowStyle = 'None'; $pw.AllowsTransparency = $true; $pw.Background = [System.Windows.Media.Brushes]::Transparent
    $pw.ShowInTaskbar = $false; $pw.ShowActivated = $false; $pw.Width = 1; $pw.Height = 1; $pw.Left = -32000; $pw.Top = -32000
    $pw.Show(); $g = [B06W]::DesktopOf((New-Object System.Windows.Interop.WindowInteropHelper $pw).Handle); $pw.Close(); $g }
  $vd.Add_Tick({ try {
      $me = (New-Object System.Windows.Interop.WindowInteropHelper $win).Handle
      if([B06W]::OnCurrent($me) -ne 0){ return }
      $g = [B06W]::CurrentDesktop($me)
      if($g -eq [Guid]::Empty){ $g = & $probeId }
      if($g -eq [Guid]::Empty){ return }
      $hr = [B06W]::MoveTo($me, $g)
      if($hr -eq 0){ $win.Topmost = $false; $win.Topmost = $true }
      elseif($script:vdErr -lt 3){ $script:vdErr++; Log ("vdesk: 移動できません hr=0x{0:X8}" -f $hr) }
    } catch { $vd.Stop(); Log "vdesk: 止めます ($($_.Exception.Message))" } })
  # アイコンを 先に 出す → 出た後で 窓探し・色・タイマー
  $win.Add_ContentRendered({
    Log "icon shown: ps起動から $([math]::Round(((Get-Date) - $T0).TotalMilliseconds))ms"
    try { & $paint } catch {}
    $tm.Start()
    try { $e = [B06W]::VdInit(); if($e){ Log "vdesk: 使えません ($e) — 今の デスクトップだけ" } else { $script:vdOk = $true; $vd.Start() } } catch { Log "vdesk: 使えません ($($_.Exception.Message))" } })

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
    if([math]::Abs($win.Left-$l0) + [math]::Abs($win.Top-$t0) -lt 4){ try { & $act } catch { Log "click error: $($_.Exception.Message)" } }
    else { try { New-Item -ItemType Directory -Force $DIR | Out-Null
        @{x=[math]::Round($win.Left); y=[math]::Round($win.Top)} | ConvertTo-Json | Set-Content -Encoding UTF8 $POS } catch {} }
  })
  $mi = @{}; foreach($it in $win.ContextMenu.Items){ if($it.Tag){ $mi[[string]$it.Tag] = $it } }
  $mi['act'].Add_Click({ try { & $act } catch { Log "click error: $($_.Exception.Message)" } })
  $mi['quit'].Add_Click({ $win.Close() })

  # ── 更新 (v1.9: 手動だけ) ── 右クリック「更新を確認」の 時だけ version.json を 見る (自分から ネットに つながない)
  # 新しい版 → 「更新する / あとで」→ 更新する 時だけ v1.8 と 同じ 安全な 手順 (sha256・構文・頭の 版 → 入れ替え → 起動し直し)
  # ダウンロード・確認は 別の runspace で (アイコンが 止まらないように)。入れ替えと 起動し直しは ここ (UI の スレッド)
  $script:updTo = ''; $script:updPs = $null; $script:updAr = $null; $script:updMode = ''
  $updJob = {
    param($mode, $base, $cur, $upd)
    $ErrorActionPreference = 'Stop'
    $vn = { param($v) @(([string]$v) -split '\.' | ForEach-Object { [int]$_ }) }
    $newer = { param($a, $b) $x = & $vn $a; $y = & $vn $b
      for($i = 0; $i -lt [math]::Max($x.Count, $y.Count); $i++){ $p = if($i -lt $x.Count){ $x[$i] } else { 0 }; $q = if($i -lt $y.Count){ $y[$i] } else { 0 }; if($p -ne $q){ return $p -gt $q } }
      return $false }
    $clean = { try { if(Test-Path $upd){ Remove-Item -Recurse -Force $upd } } catch {} }
    try {
      try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072 } catch {}
      $q = if($base -match '^https?:'){ '?t=' + [DateTime]::UtcNow.Ticks } else { '' }   # Pages の キャッシュを 避ける
      $wc = New-Object Net.WebClient; $wc.Encoding = [Text.Encoding]::UTF8; $wc.Headers['Cache-Control'] = 'no-cache'
      $v = $wc.DownloadString($base + 'version.json' + $q) | ConvertFrom-Json
      if(-not $v.version){ return @{st='fail'; msg='version.json に version が ない'} }
      if(-not (& $newer $v.version $cur)){ return @{st='same'; ver=[string]$v.version} }
      if($v.needInstall){ return @{st='needInstall'; ver=[string]$v.version} }
      if($mode -eq 'check'){ return @{st='newer'; ver=[string]$v.version} }
      & $clean; New-Item -ItemType Directory -Force $upd | Out-Null
      $names = @()
      foreach($f in @($v.files)){
        $n = [string]$f.name
        if($n -notin @('b06widget.ps1', 'b06widget.vbs')){ & $clean; return @{st='bad'; msg="知らない ファイル $n"} }
        $to = Join-Path $upd $n
        $wc.DownloadFile($base + $n + $q, $to)
        $h = (Get-FileHash -Algorithm SHA256 $to).Hash
        if($h -ne ([string]$f.sha256).ToUpper()){ & $clean; return @{st='bad'; msg="sha256 が 違う $n"} }
        if($n -eq 'b06widget.ps1'){
          $e = $null; [void][System.Management.Automation.Language.Parser]::ParseFile($to, [ref]$null, [ref]$e)
          if($e -and $e.Count){ & $clean; return @{st='bad'; msg="構文 エラー $($e.Count) 個 ($($e[0].Message))"} }
          $hd = (Get-Content -LiteralPath $to -TotalCount 3 -Encoding UTF8) -join "`n"
          if($hd -notmatch 'PCウィジェット\s+v(\d+(?:\.\d+)*)' -or $Matches[1] -ne [string]$v.version){ & $clean; return @{st='bad'; msg="頭の 版が 違う ($($Matches[1]) / $($v.version))"} }
        }
        $names += $n
      }
      if($names -notcontains 'b06widget.ps1'){ & $clean; return @{st='bad'; msg='b06widget.ps1 が ない'} }
      return @{st='ready'; ver=[string]$v.version; files=$names}
    } catch { & $clean; return @{st='fail'; msg=$_.Exception.Message} }
  }
  # お知らせ (テスト モードで B06W_TEST_ANSWER が ある時は ログだけ)
  $say = { param([string]$m) Log "update: $m"; if(-not ($TEST -and $env:B06W_TEST_ANSWER)){ [void][System.Windows.MessageBox]::Show($m, 'B-06 ウィジェット') } }
  # 「新しい版 vX があります。更新しますか？ [更新する] [あとで]」
  $ask = { param([string]$ver)
    if($TEST -and $env:B06W_TEST_ANSWER){ return $env:B06W_TEST_ANSWER -eq 'yes' }
    $d = New-Object System.Windows.Window
    $d.Title = 'B-06 ウィジェット'; $d.SizeToContent = 'WidthAndHeight'; $d.ResizeMode = 'NoResize'; $d.WindowStartupLocation = 'CenterScreen'; $d.Topmost = $true
    $sp = New-Object System.Windows.Controls.StackPanel; $sp.Margin = '18,16,18,14'
    $tx = New-Object System.Windows.Controls.TextBlock; $tx.Text = "新しい版 v$ver が あります。更新しますか？`n（いまは v$VER）"; $tx.FontSize = 14; $tx.Margin = '0,0,0,14'
    $bp = New-Object System.Windows.Controls.StackPanel; $bp.Orientation = 'Horizontal'; $bp.HorizontalAlignment = 'Right'
    $b1 = New-Object System.Windows.Controls.Button; $b1.Content = '更新する'; $b1.Padding = '14,4'; $b1.Margin = '0,0,8,0'; $b1.IsDefault = $true
    $b2 = New-Object System.Windows.Controls.Button; $b2.Content = 'あとで'; $b2.Padding = '14,4'; $b2.IsCancel = $true
    $script:ansYes = $false
    $b1.Add_Click({ $script:ansYes = $true; $d.Close() }); $b2.Add_Click({ $d.Close() })
    [void]$bp.Children.Add($b1); [void]$bp.Children.Add($b2); [void]$sp.Children.Add($tx); [void]$sp.Children.Add($bp); $d.Content = $sp
    [void]$d.ShowDialog(); return $script:ansYes }
  $updStart = { param([string]$mode)
    if($script:updPs){ return }
    $script:updMode = $mode
    $mi['ver'].Header = "バージョン v$VER — 確認中…"
    $ps = [PowerShell]::Create(); [void]$ps.AddScript($updJob.ToString()).AddArgument($mode).AddArgument($UPDURL).AddArgument($VER).AddArgument($UPD)
    $script:updPs = $ps; $script:updAr = $ps.BeginInvoke(); $upoll.Start() }
  $upoll = New-Object System.Windows.Threading.DispatcherTimer
  $upoll.Interval = [TimeSpan]::FromSeconds(1)
  $upoll.Add_Tick({
    if(-not $script:updAr -or -not $script:updAr.IsCompleted){ return }
    $upoll.Stop(); $r = $null
    try { $o = $script:updPs.EndInvoke($script:updAr); if($o.Count){ $r = $o[0] } } catch { $r = @{st='fail'; msg=$_.Exception.Message} }
    try { $script:updPs.Dispose() } catch {}; $script:updPs = $null; $script:updAr = $null
    if(-not $r){ $r = @{st='fail'; msg='結果なし'} }
    $mi['ver'].Header = "バージョン v$VER"
    switch($r.st){
      'same'        { $mi['ver'].Header = "バージョン v$VER — 最新です"; & $say "最新です (v$VER)" }
      'needInstall' { $mi['inst'].Header = "更新があります (v$($r.ver)) — install.cmd を もう一度"; $mi['inst'].Visibility = 'Visible'
                      & $say "新しい版 v$($r.ver) は install.cmd を もう一度 実行してください" }
      'fail'        { & $say "確認できませんでした ($($r.msg))" }
      'bad'         { & $say "更新できませんでした — 入れ替えません ($($r.msg))" }
      'newer'       { if(& $ask $r.ver){ Log "update: v$($r.ver) に 更新する"; & $updStart 'get' } else { Log "update: v$($r.ver) は あとで" } }
      'ready'       { try {
                        foreach($n in @('b06widget.vbs', 'b06widget.ps1')){ if($r.files -contains $n){ Copy-Item -Force (Join-Path $UPD $n) (Join-Path $HERE $n) } }
                        try { Remove-Item -Recurse -Force $UPD } catch {}
                        Log "update: v$VER → v$($r.ver) に 入れ替えました — 起動し直します"
                        $script:updTo = [string]$r.ver; $win.Close()
                      } catch { & $say "更新できませんでした — 入れ替えに 失敗 ($($_.Exception.Message))" } }
    } })
  $mi['chk'].Add_Click({ try { & $updStart 'check' } catch { Log "update error: $($_.Exception.Message)" } })
  if($TEST -and $env:B06W_TEST_CHECK){   # テスト: N 秒後に「更新を確認」を 押したのと 同じ
    $tc = New-Object System.Windows.Threading.DispatcherTimer; $tc.Interval = [TimeSpan]::FromSeconds([int]$env:B06W_TEST_CHECK)
    $tc.Add_Tick({ $tc.Stop(); & $updStart 'check' }); $tc.Start() }
  [void]$win.ShowDialog()
  Log 'exit (終了)'
}
catch { Log "error: $($_.Exception.Message) @ $($_.InvocationInfo.ScriptLineNumber)"; throw }
finally { $mtx.ReleaseMutex(); $mtx.Dispose() }

# 自動 更新の 後: Mutex を 放した 後で 新しい 版を 起動 → 60 秒 以内に「start v<新>」が ログに 出るか 確かめる (確かめて 書くだけ)
if($script:updTo){
  $vbs = Join-Path $HERE 'b06widget.vbs'; $ps1 = Join-Path $HERE 'b06widget.ps1'
  if(Test-Path $vbs){ Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\wscript.exe') -ArgumentList "`"$vbs`" leenai-b06:resident:upd" }
  else { Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$ps1`" leenai-b06:resident:upd" }
  $ok = $false; $t1 = Get-Date
  while(((Get-Date) - $t1).TotalSeconds -lt 60){
    Start-Sleep -Seconds 2
    try { if(@(Get-Content $LOG -Encoding UTF8 -Tail 30) | Where-Object { $_ -match "start v$([regex]::Escape($script:updTo)) " -and $_ -notmatch "\[$PID\]" }){ $ok = $true; break } } catch {}
  }
  Log $(if($ok){ "update: v$($script:updTo) の 起動を 確認" } else { "update: v$($script:updTo) が 60 秒 以内に 起動しません — install.cmd を もう一度 実行してください" })
}
