@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
node tools\build.mjs
if errorlevel 1 (
  echo.
  echo Сборка не завершена. Проверьте сообщение выше.
  if /i not "%~1"=="--check" pause
  exit /b 1
)
if /i not "%~1"=="--check" start "" "photos.html"
