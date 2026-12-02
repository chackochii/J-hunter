@echo off
rem Stops J-Hunter's PM2 processes (the API, web app and scraper-service). start-server.cmd brings them back.
rem The database container keeps running. To remove the processes from PM2 entirely: npm run delete
cd /d "%~dp0"
node scripts\server.mjs stop
