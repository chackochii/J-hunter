#!/usr/bin/env sh
# Starts the J-Hunter scraper service on http://127.0.0.1:5100 (macOS / Linux).
# The first run creates .venv and installs the requirements. Set SCRAPER_PORT to use another port.
set -e
cd "$(dirname "$0")"
if [ ! -x .venv/bin/python ]; then
  echo "Creating virtual environment..."
  python3 -m venv .venv
  .venv/bin/python -m pip install --upgrade pip
  .venv/bin/python -m pip install -r requirements.txt
fi
exec .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port "${SCRAPER_PORT:-5100}"
