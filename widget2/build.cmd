@echo off
rem  B-06 PC widget v2.0 build - Windows built-in csc.exe (.NET Framework 4.8) only. Output: bin\B06Widget.exe (not committed)
rem  Powered by LEENAI Automation System
rem  Do NOT run the built exe in tests (EDR risk) - compile and static checks only.
setlocal
set "FW=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319"
if not exist "%FW%\csc.exe" set "FW=%WINDIR%\Microsoft.NET\Framework\v4.0.30319"
set "WPF=%FW%\WPF"
if not exist "%~dp0bin" mkdir "%~dp0bin"
"%FW%\csc.exe" /nologo /target:winexe /platform:anycpu /optimize+ /warn:4 /codepage:65001 /out:"%~dp0bin\B06Widget.exe" /r:"%WPF%\PresentationFramework.dll" /r:"%WPF%\PresentationCore.dll" /r:"%WPF%\WindowsBase.dll" /r:"%FW%\System.Xaml.dll" /r:"%FW%\Microsoft.CSharp.dll" /r:System.Core.dll "%~dp0src\*.cs"
exit /b %errorlevel%
