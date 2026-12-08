@echo off
title FitLab Meal Prep - Python Server
cd /d "%~dp0"
python server.py
if errorlevel 1 (
  echo.
  echo Khong chay duoc Python server. Kiem tra lai Python da duoc cai dat chua.
  pause
)
