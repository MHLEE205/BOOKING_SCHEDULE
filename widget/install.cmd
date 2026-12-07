@echo off
rem  B-06 PCウィジェット インストール (v1.4 2026-12-07) - 管理者権限は いりません
rem  Powered by LEENAI Automation System
rem  ※ このファイルは Shift-JIS (CP932) で保存 - 日本語の cmd で 文字化けしないように
setlocal
set "D=%LOCALAPPDATA%\LEENAI\B06Widget"
set "F=%D%\b06widget.ps1"
set "V=%D%\b06widget.vbs"
set "SRC=https://mhlee205.github.io/BOOKING_SCHEDULE/widget/"

rem 動いている 古い ウィジェットを 止める (新しい版で 常駐し直す)
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.CommandLine -like '*B06Widget*b06widget.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }" >nul 2>&1

if not exist "%D%" mkdir "%D%"
if not exist "%D%" goto fail_dir

for %%N in (b06widget.ps1 b06widget.vbs) do (
  if exist "%~dp0%%N" (
    copy /y "%~dp0%%N" "%D%\%%N" >nul
  ) else (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest -UseBasicParsing '%SRC%%%N' -OutFile '%D%\%%N'"
  )
)
if not exist "%F%" goto fail_dl

reg add "HKCU\Software\Classes\leenai-b06" /ve /d "URL:LEENAI B-06 Widget" /f >nul
if errorlevel 1 goto fail_reg
reg add "HKCU\Software\Classes\leenai-b06" /v "URL Protocol" /d "" /f >nul
if errorlevel 1 goto fail_reg

set "MODE=vbs"
if not exist "%SystemRoot%\System32\wscript.exe" set "MODE=ps"
if not exist "%V%" set "MODE=ps"
if "%MODE%"=="vbs" (
  reg add "HKCU\Software\Classes\leenai-b06\shell\open\command" /ve /d "wscript.exe \"%V%\" \"%%1\"" /f >nul
) else (
  reg add "HKCU\Software\Classes\leenai-b06\shell\open\command" /ve /d "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \"%F%\" \"%%1\"" /f >nul
)
if errorlevel 1 goto fail_reg

rem 常駐: Windows に ログインした時に 自動で 起動 (スタートアップに ショートカット) → すぐ 起動
if "%MODE%"=="vbs" (
  set "LT=%SystemRoot%\System32\wscript.exe"
  set "LA="%V%" leenai-b06:resident"
) else (
  set "LT=powershell.exe"
  set "LA=-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%F%" leenai-b06:resident"
)
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Startup')+'\LEENAI B-06 Widget.lnk'); $s.TargetPath=$env:LT; $s.Arguments=$env:LA; $s.Save()" >nul 2>&1
if errorlevel 1 echo  ※ スタートアップに 登録できませんでした (次の ログインからは 自動で 出ません)
start "" "%LT%" %LA%

echo.
echo  インストール完了
echo  右下に B-06 アイコンが いつも 出ます (灰色 = 未接続・押すと B-06 が 開く)。
echo  B-06 の 右下の B-06 アイコン →「PCウィジェット」を選ぶと たたむ時も 使えます。
echo  初めての時 Edge が「開きますか?」と聞いたら「常に許可」にチェックして「開く」。
if "%MODE%"=="ps" echo  ※ この PC では VBScript が使えないため、起動の時に 黒い窓が 一瞬 出ます。
echo.
pause
exit /b 0

:fail_dir
echo  失敗: フォルダを作れません (%D%)
goto fail_end
:fail_dl
echo  失敗: プログラムを ダウンロードできません (ネットワーク または 会社の設定で 止められています)
goto fail_end
:fail_reg
echo  失敗: レジストリに 登録できません (会社の設定 (ポリシー) で 止められている 可能性があります)
goto fail_end
:fail_end
echo  システム担当者に 連絡してください。
pause
exit /b 1
