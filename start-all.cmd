@echo off
rem Starts everything J-Hunter needs, each part in its own window:
rem   1. the database container (Docker, if you use one)   2. scraper-service (only if ENABLE_SCRAPERS=true)
rem   3. the backend (j-hunter-be)                          4. the frontend (j-hunter-fe), then opens the app
rem Parts that are already running are left alone. Close a window (or press Ctrl+C in it) to stop that part.
rem Settings: JHUNTER_DB_CONTAINER (default jhunter-db).
setlocal
cd /d "%~dp0"
if "%JHUNTER_DB_CONTAINER%"=="" set "JHUNTER_DB_CONTAINER=jhunter-db"

rem --- 1. Database --------------------------------------------------------------------------
where docker >nul 2>nul
if not errorlevel 1 (
  docker start %JHUNTER_DB_CONTAINER% >nul 2>nul
  if errorlevel 1 (
    echo [db]       Docker container "%JHUNTER_DB_CONTAINER%" not started. That's fine if your database isn't in Docker;
    echo            otherwise open Docker Desktop first and run this again.
  ) else (
    echo [db]       Docker container "%JHUNTER_DB_CONTAINER%" is running.
  )
)

rem --- 2. Crawler service (before the backend: the backend refreshes as soon as it starts) ---
findstr /r /i /c:"^ENABLE_SCRAPERS=true" j-hunter-be\.env >nul 2>nul
if errorlevel 1 (
  echo [scraper]  Skipped: ENABLE_SCRAPERS isn't true in j-hunter-be\.env.
  goto backend
)
curl -s -o nul http://127.0.0.1:5100/health
if not errorlevel 1 (
  echo [scraper]  Already running.
  goto backend
)
start "J-Hunter scraper-service" /D "%~dp0scraper-service" cmd /k ".\start.cmd"
echo [scraper]  Starting... (the first time it installs its packages, about a minute)
for /l %%i in (1,1,90) do (
  curl -s -o nul http://127.0.0.1:5100/health && goto scraper_up
  ping -n 3 127.0.0.1 >nul
)
echo [scraper]  Didn't answer within 3 minutes. Check its window; starting the rest anyway.
goto backend
:scraper_up
echo [scraper]  Running on http://127.0.0.1:5100

rem --- 3. Backend ---------------------------------------------------------------------------
:backend
curl -s -o nul http://localhost:5000/health
if not errorlevel 1 (
  echo [backend]  Already running.
) else (
  start "J-Hunter backend" /D "%~dp0j-hunter-be" cmd /k "npm run dev"
  echo [backend]  Starting on http://localhost:5000
)

rem --- 4. Frontend, then open the app ------------------------------------------------------
curl -s -o nul http://localhost:5173
if not errorlevel 1 (
  echo [frontend] Already running.
  goto open
)
start "J-Hunter frontend" /D "%~dp0j-hunter-fe" cmd /k "npm run dev"
echo [frontend] Starting on http://localhost:5173
for /l %%i in (1,1,30) do (
  curl -s -o nul http://localhost:5173 && goto open
  ping -n 2 127.0.0.1 >nul
)
:open
start "" http://localhost:5173
echo.
echo J-Hunter is starting at http://localhost:5173. Close its windows to stop it.
endlocal
