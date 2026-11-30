#!/usr/bin/env sh
# Starts everything J-Hunter needs in this terminal; Ctrl+C stops all of it:
#   1. the database container (Docker, if you use one)   2. scraper-service (only if ENABLE_SCRAPERS=true)
#   3. the backend (j-hunter-be)                          4. the frontend (j-hunter-fe)
# Parts that are already running are left alone. Settings: JHUNTER_DB_CONTAINER (default jhunter-db).
cd "$(dirname "$0")" || exit 1
DB_CONTAINER="${JHUNTER_DB_CONTAINER:-jhunter-db}"
up() { curl -s -o /dev/null "$1"; }
trap 'kill 0' INT TERM

if command -v docker >/dev/null 2>&1; then
  if docker start "$DB_CONTAINER" >/dev/null 2>&1; then echo "[db]       Docker container \"$DB_CONTAINER\" is running."
  else echo "[db]       Docker container \"$DB_CONTAINER\" not started (fine if your database isn't in Docker)."; fi
fi

if grep -qi '^ENABLE_SCRAPERS=true' j-hunter-be/.env 2>/dev/null; then
  if up http://127.0.0.1:5100/health; then echo "[scraper]  Already running."
  else
    ./scraper-service/start.sh &
    echo "[scraper]  Starting..."
    i=0; while [ $i -lt 90 ] && ! up http://127.0.0.1:5100/health; do sleep 2; i=$((i + 1)); done
  fi
else
  echo "[scraper]  Skipped: ENABLE_SCRAPERS isn't true in j-hunter-be/.env."
fi

if up http://localhost:5000/health; then echo "[backend]  Already running."; else (cd j-hunter-be && npm run dev) & fi
if up http://localhost:5173; then echo "[frontend] Already running."; else (cd j-hunter-fe && npm run dev) & fi

echo "J-Hunter is starting at http://localhost:5173 (Ctrl+C stops everything started here)."
wait
