@echo off
rem  B-06 PCウィジェット インストール (v1.0 2026-12-07) — 管理者権限は いりません
rem  ✦ Powered by LEENAI Automation System
chcp 65001 >nul
setlocal
set "D=%LOCALAPPDATA%\LEENAI\B06Widget"
set "F=%D%\b06widget.ps1"
set "SRC=https://mhlee205.github.io/BOOKING_SCHEDULE/widget/b06widget.ps1"

if not exist "%D%" mkdir "%D%" || goto :fail_dir

if exist "%~dp0b06widget.ps1" (
  copy /y "%~dp0b06widget.ps1" "%F%" >nul || goto :fail_copy
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest -UseBasicParsing '%SRC%' -OutFile '%F%'" || goto :fail_dl
)

reg add "HKCU\Software\Classes\leenai-b06" /ve /d "URL:LEENAI B-06 Widget" /f >nul || goto :fail_reg
reg add "HKCU\Software\Classes\leenai-b06" /v "URL Protocol" /d "" /f >nul || goto :fail_reg
reg add "HKCU\Software\Classes\leenai-b06\shell\open\command" /ve /d "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \"%F%\" \"%%1\"" /f >nul || goto :fail_reg

echo.
echo  インストール完了
echo  B-06 の「▣ ウィジェット」→「PCウィジェット」を選んでください。
echo  初めての時 Edge が「開きますか?」と聞いたら「常に許可」にチェックして「開く」。
echo.
pause
exit /b 0

:fail_dir
echo  失敗: フォルダを作れません (%D%)
goto :end
:fail_copy
echo  失敗: ファイルをコピーできません (%F%)
goto :end
:fail_dl
echo  失敗: プログラムをダウンロードできません (ネットワーク または 会社の設定で 止められています)
goto :end
:fail_reg
echo  失敗: レジストリに登録できません (会社の設定 (ポリシー) で 止められている 可能性があります)
goto :end
:end
echo  システム担当者に 連絡してください。
pause
exit /b 1
