@echo off
rem Invoker in Deadlock: see README.txt
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0mod\release\setup.ps1" unmount
pause
