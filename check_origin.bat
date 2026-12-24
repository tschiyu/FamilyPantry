@echo off
setlocal
call "%~dp0update.bat" --check-origin %*
exit /b %errorlevel%
