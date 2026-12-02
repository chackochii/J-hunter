@echo off
rem Runs J-Hunter as a server under PM2: the database container, scraper-service (when ENABLE_SCRAPERS=true),
rem the API on http://localhost:5000 and the web app on http://localhost:4173. They keep running after this
rem window closes, and PM2 restarts any part that crashes. Run it again after updating the code.
rem   start-server.cmd --no-build   keep the last frontend build      start-server.cmd --force   ignore busy ports
rem Stop with stop-server.cmd. Logs: npm run logs. Status: npm run status. (README: "Running as a server".)
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js isn't installed or isn't on PATH: install Node 22.19+ or 24.5+ from nodejs.org. & exit /b 1)
node scripts\server.mjs start %*
