#!/usr/bin/env sh
# Stops J-Hunter's PM2 processes (the API, web app and scraper-service). ./start-server.sh brings them back.
# The database container keeps running. To remove the processes from PM2 entirely: npm run delete
cd "$(dirname "$0")" || exit 1
exec node scripts/server.mjs stop
