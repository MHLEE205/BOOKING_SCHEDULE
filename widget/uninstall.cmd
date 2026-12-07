@echo off
rem  B-06 PCウィジェット アンインストール (v1.0 2026-12-07)
rem  ✦ Powered by LEENAI Automation System
chcp 65001 >nul
reg delete "HKCU\Software\Classes\leenai-b06" /f >nul 2>&1
rmdir /s /q "%LOCALAPPDATA%\LEENAI\B06Widget" >nul 2>&1
echo.
echo  アンインストール完了
echo.
pause
