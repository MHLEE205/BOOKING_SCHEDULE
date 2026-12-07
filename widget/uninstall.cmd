@echo off
rem  B-06 PCウィジェット アンインストール (v1.5 2026-12-07)
rem  Powered by LEENAI Automation System
rem  ※ このファイルは Shift-JIS (CP932) で保存
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.CommandLine -like '*B06Widget*b06widget.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }" >nul 2>&1
schtasks /delete /tn "LEENAI B-06 Widget" /f >nul 2>&1
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\LEENAI B-06 Widget.lnk" >nul 2>&1
reg delete "HKCU\Software\Classes\leenai-b06" /f >nul 2>&1
rmdir /s /q "%LOCALAPPDATA%\LEENAI\B06Widget" >nul 2>&1
echo.
echo  アンインストール完了
echo.
pause
