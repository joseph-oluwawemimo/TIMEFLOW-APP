@echo off
title TIMEFLOW - Control The Flow Of Time
echo ====================================================
echo   Starting TIMEFLOW - Control The Flow Of Time
echo ====================================================
cd /d "%~dp0"
echo Opening in browser at http://localhost:5173 ...
start http://localhost:5173
npm run dev
pause
