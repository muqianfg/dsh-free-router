@echo off
setlocal
pushd "%~dp0" || exit /b 1
node install.mjs %*
set "code=%errorlevel%"
popd
pause
exit /b %code%
