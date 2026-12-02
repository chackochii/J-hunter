#!/usr/bin/env sh
# Runs J-Hunter as a server under PM2: the database container, scraper-service (when ENABLE_SCRAPERS=true),
# the API on http://localhost:5000 and the web app on http://localhost:4173. They keep running after this
# terminal closes, and PM2 restarts any part that crashes. Run it again after updating the code.
#   ./start-server.sh --no-build   keep the last frontend build      ./start-server.sh --force   ignore busy ports
# Stop with ./stop-server.sh. Logs: npm run logs. Status: npm run status. (README: "Running as a server".)
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null 2>&1 || { echo "Node.js isn't installed: install Node 22.19+ or 24.5+."; exit 1; }
exec node scripts/server.mjs start "$@"
