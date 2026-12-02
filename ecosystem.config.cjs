/**
 * PM2 processes for running J-Hunter as a server. Start everything with start-server.cmd (Windows) or
 * ./start-server.sh (macOS / Linux), which prepares what's needed and then uses this file. See README →
 * "Running as a server (PM2)".
 *
 *   jhunter-scraper  scraper-service (Python), only when ENABLE_SCRAPERS=true in j-hunter-be/.env
 *   jhunter-api      j-hunter-be, the API + scheduled refreshes      http://localhost:5000
 *   jhunter-web      j-hunter-fe's production build (vite preview)    http://localhost:4173
 *                    It forwards /api to the API, like the dev server does.
 *
 * Settings (environment variables when starting): JHUNTER_WEB_PORT (4173), JHUNTER_API_PORT (PORT in
 * j-hunter-be/.env, else 5000), JHUNTER_WEB_HOST (localhost only;
 * set 0.0.0.0 to reach it from a phone on your Wi-Fi: there is no login yet, so only on a network you
 * trust), SCRAPER_PORT (5100). The API's own settings stay in j-hunter-be/.env.
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const at = (...p) => path.join(ROOT, ...p);
const win = process.platform === 'win32';

/** j-hunter-be/.env as an object (only to decide which processes to run). */
function readEnv(file) {
  try {
    return Object.fromEntries(
      fs
        .readFileSync(file, 'utf8')
        .split(/\r?\n/)
        .map((line) => /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line))
        .filter(Boolean)
        .map(([, k, v]) => [k, v.replace(/^["']|["']$/g, '')]),
    );
  } catch {
    return {};
  }
}

const apiEnv = readEnv(at('j-hunter-be', '.env'));
const scrapers = /^(1|true|yes|on)$/i.test(apiEnv.ENABLE_SCRAPERS || '');
const WEB_PORT = String(process.env.JHUNTER_WEB_PORT || 4173);
const WEB_HOST = process.env.JHUNTER_WEB_HOST || '';
const SCRAPER_PORT = String(process.env.SCRAPER_PORT || 5100);
const API_PORT = String(process.env.JHUNTER_API_PORT || apiEnv.PORT || 5000);

// Shared: restart on crash with growing pauses, logs with timestamps in ./logs, rotate by restarting.
const common = {
  autorestart: true,
  exp_backoff_restart_delay: 2000,
  max_restarts: 50,
  min_uptime: '20s',
  time: true,
  merge_logs: true,
  windowsHide: true,
};
const logs = (name) => ({ out_file: at('logs', `${name}.out.log`), error_file: at('logs', `${name}.err.log`) });

const apps = [
  scrapers && {
    ...common,
    ...logs('scraper'),
    name: 'jhunter-scraper',
    cwd: at('scraper-service'),
    script: at('scraper-service', '.venv', win ? 'Scripts/python.exe' : 'bin/python'),
    args: ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', SCRAPER_PORT],
    interpreter: 'none',
    max_memory_restart: '800M',
  },
  {
    ...common,
    ...logs('api'),
    name: 'jhunter-api',
    cwd: at('j-hunter-be'),
    script: 'server.js',
    interpreter: 'node',
    // PORT here wins over j-hunter-be/.env (dotenv never overrides a variable that is already set).
    env: { NODE_ENV: 'production', PORT: API_PORT },
    // server.js finishes running requests and closes the database within 10 s of being asked to stop.
    kill_timeout: 12000,
    max_memory_restart: '700M',
  },
  {
    ...common,
    ...logs('web'),
    name: 'jhunter-web',
    cwd: at('j-hunter-fe'),
    script: 'node_modules/vite/bin/vite.js',
    args: ['preview', '--port', WEB_PORT, '--strictPort', ...(WEB_HOST ? ['--host', WEB_HOST] : [])],
    interpreter: 'node',
    // vite preview forwards /api here (vite.config.js); keep it pointing at the API's port.
    env: { VITE_API_PROXY: `http://localhost:${API_PORT}` },
    max_memory_restart: '300M',
  },
].filter(Boolean);

module.exports = { apps, meta: { WEB_PORT, WEB_HOST, SCRAPER_PORT, API_PORT, scrapers } };
