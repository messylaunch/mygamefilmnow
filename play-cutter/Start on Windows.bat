@echo off
rem Double-click me. The first start takes a few minutes: it downloads what Play Cutter needs. After that it is quick.
title GameFilmNow Play Cutter
cd /d "%~dp0"
set "PATH=%USERPROFILE%\.local\bin;%PATH%"
where uv >nul 2>nul
if errorlevel 1 (
  echo First start: getting set up. This happens once.
  powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://astral.sh/uv/install.ps1 | iex"
)
where uv >nul 2>nul
if errorlevel 1 (
  echo.
  echo Could not download the setup. Check your internet and open this file again.
  pause
  exit /b 1
)
echo Checking for updates...
uv sync --quiet --upgrade --script play_cutter.py
if errorlevel 1 echo Could not check for updates. Starting with what is already here.
uv run --quiet --script play_cutter.py
if errorlevel 1 pause
