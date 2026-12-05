@echo off
setlocal
title Wanxiang Tavern - Sync Worldbook
set "SYNC_SCRIPT="
for /d %%D in ("%~dp0*-Demo") do (
    if exist "%%~fD\tools\sync-worldbook.mjs" set "SYNC_SCRIPT=%%~fD\tools\sync-worldbook.mjs"
)
if not defined SYNC_SCRIPT (
    echo Cannot find sync-worldbook.mjs.
    pause
    exit /b 1
)
set "NODE_EXE="
for %%N in (node.exe) do set "NODE_EXE=%%~$PATH:N"
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_EXE if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" set "NODE_EXE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not defined NODE_EXE if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node.exe" set "NODE_EXE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node.exe"
if not defined NODE_EXE (
    echo Node.js not found.
    pause
    exit /b 1
)
"%NODE_EXE%" "%SYNC_SCRIPT%" %*
set "SYNC_RESULT=%ERRORLEVEL%"
pause
exit /b %SYNC_RESULT%
