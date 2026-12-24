@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
echo FamilyPantry V1.0.2 - GitHub update
if /i "%~1"=="--check-origin" (
  echo Read-only local origin check. Press Enter for the default directory.
) else (
  echo Press Enter for your usual repository, then type Y once.
)
set "PYTHONDONTWRITEBYTECODE=1"
py -3 -c "import sys; sys.exit(sys.version_info[:2] < (3,10))" >nul 2>nul
if not errorlevel 1 (
  py -3 -X utf8 scripts\update.py %*
  goto done
)
python -c "import sys; sys.exit(sys.version_info[:2] < (3,10))" >nul 2>nul
if not errorlevel 1 (
  python -X utf8 scripts\update.py %*
  goto done
)
echo Python 3.10 or later is required.
set "RESULT=1"
goto finish
:done
set "RESULT=%ERRORLEVEL%"
:finish
popd
pause
exit /b %RESULT%
