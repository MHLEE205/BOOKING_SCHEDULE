' B-06 PC widget launcher v1.2 (2026-12-07) - runs b06widget.ps1 with no console window
' Powered by LEENAI Automation System
Option Explicit
Dim sh, fso, d, a
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
d = fso.GetParentFolderName(WScript.ScriptFullName)
a = ""
If WScript.Arguments.Count > 0 Then a = WScript.Arguments(0)
a = Replace(a, """", "")
sh.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & d & "\b06widget.ps1"" """ & a & """", 0, False
