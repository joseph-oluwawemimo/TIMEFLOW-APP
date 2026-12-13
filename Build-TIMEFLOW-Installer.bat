@echo off
title TIMEFLOW - Desktop Installer Builder
echo ====================================================
echo   Building TIMEFLOW Windows Desktop Setup.exe
echo ====================================================
cd /d "%~dp0"

echo Step 1: Building production assets...
call npm run build

if %ERRORLEVEL% NEQ 0 (
  echo Build failed! Please review errors above.
  pause
  exit /b %ERRORLEVEL%
)

echo.
echo Step 2: Packaging Windows Desktop Application (TIMEFLOW Setup.exe)...
call npm run electron:build

if %ERRORLEVEL% EQU 0 (
  echo.
  echo ====================================================
  echo   SUCCESS! TIMEFLOW Setup.exe is generated in:
  echo   "%~dp0dist-electron\TIMEFLOW Setup.exe"
  echo ====================================================
) else (
  echo.
  echo Packaging encountered an issue. See log above.
)
pause
