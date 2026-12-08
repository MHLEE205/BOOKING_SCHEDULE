# =====================================================================
#  B-06 PCウィジェット — widget/version.json を 作り直す (自動 更新 用)
#  ✦ Powered by LEENAI Automation System
#  使い方 (リポジトリで): powershell -NoProfile -ExecutionPolicy Bypass -File widget\tools\make-version.ps1 [-NeedInstall]
#   - 版と 日付は b06widget.ps1 の 2 行目「PCウィジェット  v1.8  (2026-12-08)」から
#   - b06widget.ps1 / b06widget.vbs の sha256 を 書く (ファイルは CRLF のまま 配る — .gitattributes -text)
#   - -NeedInstall: レジストリ・タスク スケジューラ の 変更が 要る 版 (自動では 入れ替えず「install.cmd を もう一度」)
# =====================================================================
param([switch]$NeedInstall)
$ErrorActionPreference = 'Stop'
$d = Split-Path $PSScriptRoot -Parent
$ps1 = Join-Path $d 'b06widget.ps1'
$hd = (Get-Content -LiteralPath $ps1 -TotalCount 3 -Encoding UTF8) -join "`n"
if($hd -notmatch 'PCウィジェット\s+v(\d+(?:\.\d+)*)\s+\((\d{4}-\d{2}-\d{2})\)'){ throw 'b06widget.ps1 の 2 行目に「PCウィジェット  vX.Y  (YYYY-MM-DD)」が ありません' }
$ver = $Matches[1]; $date = $Matches[2]
$vl = Select-String -LiteralPath $ps1 -Pattern "^\`$VER\s*=\s*'([^']+)'" | Select-Object -First 1
if(-not $vl -or $vl.Matches[0].Groups[1].Value -ne $ver){ throw "`$VER と 頭の 版 ($ver) が 違います" }
$e = $null; [void][System.Management.Automation.Language.Parser]::ParseFile($ps1, [ref]$null, [ref]$e)
if($e -and $e.Count){ throw "b06widget.ps1 に 構文 エラー: $($e[0].Message)" }
$files = foreach($n in 'b06widget.ps1', 'b06widget.vbs'){
  [ordered]@{ name = $n; sha256 = (Get-FileHash -Algorithm SHA256 (Join-Path $d $n)).Hash.ToLower() } }
$o = [ordered]@{ version = $ver; date = $date; needInstall = [bool]$NeedInstall; files = @($files) }
$json = $o | ConvertTo-Json -Depth 4
[IO.File]::WriteAllText((Join-Path $d 'version.json'), $json + "`n", (New-Object Text.UTF8Encoding $false))
"version.json: v$ver ($date) needInstall=$([bool]$NeedInstall)"
$files | ForEach-Object { "  $($_.name) $($_.sha256)" }
