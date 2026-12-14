@echo off
chcp 65001 >nul
title Servidor Órbita
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao foi encontrado. Instale Node.js 20 ou superior.
  echo https://nodejs.org/
  pause
  exit /b 1
)
echo Iniciando o servidor do Orbita...
start "" http://localhost:3000
node server.mjs
echo O servidor foi encerrado.
pause
