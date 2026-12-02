#!/usr/bin/env node
/**
 * Runs J-Hunter as a server under PM2 (processes defined in ../ecosystem.config.cjs).
 *
 *   node scripts/server.mjs start     prepare everything, then start (or reload) all processes
 *   node scripts/server.mjs stop      stop them (PM2 keeps them listed; start brings them back)
 *   node scripts/server.mjs restart   restart them
 *   node scripts/server.mjs status    list them
 *   node scripts/server.mjs logs      follow their logs (Ctrl+C to leave; the processes keep running)
 *   node scripts/server.mjs delete    stop them and remove them from PM2
 *
 * start does, in order: check Node, install PM2 and any missing packages, start the database container
 * (Docker, if used), set up scraper-service's Python environment (when ENABLE_SCRAPERS=true), build the
 * frontend, check the ports are free, start the crawler first and wait for it, then the API and the web
 * app, wait until they answer, and save the process list (`pm2 resurrect` brings it back).
 * Options for start: --no-build (keep the last frontend build), --force (start even if a port is taken).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(ROOT, ...p);
const win = process.platform === 'win32';
const require = createRequire(import.meta.url);
const ECOSYSTEM = at('ecosystem.config.cjs');
const [command = 'start', ...flags] = process.argv.slice(2);
const has = (flag) => flags.includes(flag);

const say = (part, text) => console.log(`[${part.padEnd(8)}] ${text}`);
const fail = (part, text) => {
  console.error(`[${part.padEnd(8)}] ${text}`);
  process.exit(1);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Runs a command in `cwd`, showing its output (or returning it with `quiet`). Returns false when it
 * failed. No shell: paths with spaces ("New folder") pass through untouched.
 */
function run(cmd, args, { cwd = ROOT, quiet = false, shell = false } = {}) {
  const res = spawnSync(cmd, args, { cwd, stdio: quiet ? 'pipe' : 'inherit', shell, encoding: 'utf8', windowsHide: true });
  return res.status === 0 ? (quiet ? res.stdout || '' : true) : false;
}

// npm is npm.cmd on Windows, which needs a shell: given as one command line (its arguments here never
// contain spaces), and the folder as cwd, so the path with spaces never goes through the shell.
const npm = (args, cwd) => (win ? run(`npm ${args.join(' ')}`, [], { cwd, shell: true }) : run('npm', args, { cwd }));

// PM2 from this folder's node_modules (installed by `npm install` here), so nothing global is needed.
const PM2_BIN = at('node_modules', 'pm2', 'bin', 'pm2');
const pm2 = (args, opts) => run(process.execPath, [PM2_BIN, ...args], opts);

/** Our processes as PM2 sees them: { name: status }. */
function pm2Status() {
  const out = pm2(['jlist'], { quiet: true });
  try {
    return Object.fromEntries(JSON.parse(out || '[]').map((p) => [p.name, p.pm2_env?.status]));
  } catch {
    return {};
  }
}

/** Does something answer on this port (IPv4 or IPv6 localhost)? */
function portBusy(port) {
  const tryHost = (host) =>
    new Promise((resolve) => {
      const socket = net.connect({ port: Number(port), host });
      socket.setTimeout(800);
      socket.once('connect', () => (socket.destroy(), resolve(true)));
      socket.once('timeout', () => (socket.destroy(), resolve(false)));
      socket.once('error', () => resolve(false));
    });
  return Promise.all([tryHost('127.0.0.1'), tryHost('::1')]).then((r) => r.some(Boolean));
}

/** Waits until `url` answers 2xx, up to `seconds`. */
async function waitFor(url, seconds) {
  for (let i = 0; i < seconds; i += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return true;
    } catch {
      // not up yet
    }
    await sleep(1000);
  }
  return false;
}

function loadEcosystem() {
  delete require.cache[ECOSYSTEM];
  return require(ECOSYSTEM);
}

// ------------------------------------------------------------------------------------------------
// start
// ------------------------------------------------------------------------------------------------

async function start() {
  // 1. Node
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 20) fail('node', `Node ${process.versions.node} is too old: J-Hunter needs Node 20+ (22.19+ or 24.5+ on a work network).`);
  say('node', `Node ${process.versions.node}${major === 22 && minor < 19 ? ' (on a network that inspects HTTPS, use 22.19+ or 24.5+)' : ''}`);

  // 2. Packages: PM2 here, then the backend's and frontend's when missing.
  if (!fs.existsSync(PM2_BIN)) {
    say('pm2', 'Installing PM2 into this folder (once)…');
    if (!npm(['install', '--no-audit', '--no-fund'], ROOT)) fail('pm2', 'npm install failed in the J-hunter folder.');
  }
  for (const app of ['j-hunter-be', 'j-hunter-fe']) {
    if (!fs.existsSync(at(app, 'node_modules'))) {
      say('install', `Installing ${app} packages (once)…`);
      if (!npm(['install', '--no-audit', '--no-fund'], at(app))) fail('install', `npm install failed in ${app}.`);
    }
  }
  if (!fs.existsSync(at('j-hunter-be', '.env'))) {
    fail('api', 'j-hunter-be/.env is missing. Copy j-hunter-be/.env.example to .env and set the database settings first.');
  }

  // 3. Database container (only when Docker is installed and the container exists).
  const container = process.env.JHUNTER_DB_CONTAINER || 'jhunter-db';
  if (run('docker', ['--version'], { quiet: true }) !== false) {
    if (run('docker', ['start', container], { quiet: true }) !== false) say('db', `Docker container "${container}" is running.`);
    else say('db', `Docker container "${container}" not started (fine if your database isn't in Docker; otherwise start Docker Desktop and run this again).`);
  }

  const { apps, meta } = loadEcosystem();
  const names = apps.map((a) => a.name);

  // 4. scraper-service's Python environment, when the crawlers are on.
  if (meta.scrapers) {
    const python = apps.find((a) => a.name === 'jhunter-scraper').script;
    if (!fs.existsSync(python)) {
      say('scraper', 'Creating its Python environment and installing packages (once, about a minute)…');
      const py = win ? 'python' : 'python3';
      if (!run(py, ['-m', 'venv', '.venv'], { cwd: at('scraper-service') })) fail('scraper', `"${py} -m venv" failed. Install Python 3.11+ (tick "Add python.exe to PATH" on Windows).`);
      if (!run(python, ['-m', 'pip', 'install', '-r', 'requirements.txt'], { cwd: at('scraper-service') })) fail('scraper', 'pip install failed. See the output above.');
    }
  } else {
    say('scraper', 'Skipped: ENABLE_SCRAPERS isn\'t true in j-hunter-be/.env.');
  }

  // 5. Frontend build.
  if (has('--no-build') && fs.existsSync(at('j-hunter-fe', 'dist', 'index.html'))) {
    say('web', 'Keeping the last build (--no-build).');
  } else {
    say('web', 'Building the frontend…');
    if (!npm(['run', 'build'], at('j-hunter-fe'))) fail('web', 'The frontend build failed. See the output above.');
  }

  // 6. Ports: anything not started by PM2 that already listens would make our process crash-loop.
  const status = pm2Status();
  const ports = { 'jhunter-scraper': meta.SCRAPER_PORT, 'jhunter-api': meta.API_PORT, 'jhunter-web': meta.WEB_PORT };
  const taken = [];
  for (const name of names) {
    if (status[name] === 'online') continue;
    if (await portBusy(ports[name])) taken.push(`${name} → port ${ports[name]}`);
  }
  if (taken.length && !has('--force')) {
    fail(
      'ports',
      `Already in use by something else: ${taken.join(', ')}.\n` +
        '           Stop it first (for example the J-Hunter windows opened by start-all.cmd, or `npm run dev`), or choose\n' +
        '           another port: JHUNTER_API_PORT / JHUNTER_WEB_PORT / SCRAPER_PORT when starting.\n' +
        '           --force starts anyway.',
    );
  }

  // 7. Start: the crawler first (the API refreshes as soon as it starts), then the API and the web app.
  // --update-env: settings given now (JHUNTER_*_PORT…) replace the ones from the last start.
  const startOnly = (list) => pm2(['startOrReload', ECOSYSTEM, '--only', list.join(','), '--update-env'], { quiet: true }) !== false;
  if (meta.scrapers) {
    if (!startOnly(['jhunter-scraper'])) fail('pm2', 'PM2 could not start jhunter-scraper.');
    say('scraper', (await waitFor(`http://127.0.0.1:${meta.SCRAPER_PORT}/health`, 60)) ? `Running on http://127.0.0.1:${meta.SCRAPER_PORT}` : 'Not answering yet: see `npm run logs` in this folder. Starting the rest anyway.');
  }
  if (!startOnly(['jhunter-api', 'jhunter-web'])) fail('pm2', 'PM2 could not start the API and web app. Run `npm run logs` in this folder.');

  const apiUp = await waitFor(`http://localhost:${meta.API_PORT}/health`, 60);
  say('api', apiUp ? `Running on http://localhost:${meta.API_PORT}` : 'Not answering after 60 s: check the database, then `npm run logs` in this folder.');
  const webUrl = `http://localhost:${meta.WEB_PORT}`;
  const webUp = await waitFor(webUrl, 30);
  say('web', webUp ? `Running on ${webUrl}${meta.WEB_HOST ? ` (also on your network: host ${meta.WEB_HOST})` : ''}` : 'Not answering after 30 s: see `npm run logs`.');

  // 8. Remember the list, so `pm2 resurrect` (or a boot task) brings it back.
  pm2(['save'], { quiet: true });
  console.log('');
  pm2(['ls']);
  console.log(`\nJ-Hunter is ${apiUp && webUp ? 'running' : 'starting'} at ${webUrl}`);
  console.log('Logs: npm run logs · Status: npm run status · Stop: stop-server.cmd (or npm run stop) · all from the J-hunter folder.');
  if (!(apiUp && webUp)) process.exitCode = 1;
}

// ------------------------------------------------------------------------------------------------

if (!['start', 'stop', 'restart', 'status', 'logs', 'delete'].includes(command)) {
  fail('usage', 'node scripts/server.mjs start|stop|restart|status|logs|delete  (start: --no-build, --force)');
}
if (command !== 'start' && !fs.existsSync(PM2_BIN)) fail('pm2', 'PM2 isn\'t installed here yet: run start-server.cmd (or npm install in the J-hunter folder) first.');

if (command === 'start') await start();
else if (command === 'status') pm2(['ls']);
else if (command === 'logs') pm2(['logs', '/^jhunter-/', '--lines', '50']);
else {
  // stop | restart | delete the J-Hunter processes PM2 knows, by name, so a restart keeps the settings they
  // were started with (ports etc.). To change settings, run start-server again with the new ones.
  const known = Object.keys(pm2Status()).filter((n) => n.startsWith('jhunter-'));
  if (!known.length) fail('pm2', 'PM2 has no J-Hunter processes: start them with start-server.cmd (or npm start).');
  if (!pm2([command, ...known], { quiet: true })) process.exitCode = 1;
  pm2(['save', '--force'], { quiet: true });
  pm2(['ls']);
}
