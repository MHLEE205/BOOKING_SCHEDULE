@echo off
rem  B-06 PCウィジェット インストール (v1.1 2026-12-07) - 管理者権限は いりません
rem  Powered by LEENAI Automation System
rem  ※ このファイルは Shift-JIS (CP932) で保存 - 日本語の cmd で 文字化けしないように
setlocal
set "D=%LOCALAPPDATA%\LEENAI\B06Widget"
set "F=%D%\b06widget.ps1"
set "V=%D%\b06widget.vbs"
set "SRC=https://mhlee205.github.io/BOOKING_SCHEDULE/widget/"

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

echo.
echo  インストール完了
echo  B-06 の ウィジェット ボタン (□) →「PCウィジェット」を選んでください。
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
