@echo off
rem Starts the J-Hunter scraper service on http://127.0.0.1:5100 (Windows).
rem The first run creates .venv and installs the requirements. Set SCRAPER_PORT to use another port.
cd /d "%~dp0"
if "%SCRAPER_PORT%"=="" set SCRAPER_PORT=5100
if not exist ".venv\Scripts\python.exe" (
  echo Creating virtual environment...
  python -m venv .venv || exit /b 1
  ".venv\Scripts\python.exe" -m pip install --upgrade pip
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt || exit /b 1
)
".venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port %SCRAPER_PORT%
