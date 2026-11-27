import { config } from './config/env.js';
import app from './app.js';
import { connectDB, sequelize } from './config/db.js';
import { startScheduler } from './modules/refresh/service/schedulerService.js';
import logger from './utils/logger.js';

const PORT = config.port;

// How long in-flight requests get to finish after SIGTERM/SIGINT before the
// process exits anyway.
const SHUTDOWN_GRACE_MS = Number(process.env.SHUTDOWN_GRACE_MS) || 10000;

let server;
let stopScheduler = () => {};
let shuttingDown = false;

// Stops the cron, stops taking new connections, lets running requests finish,
// then closes the database pool.
const shutdown = async (reason, exitCode = 0) => {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`Shutting down (${reason})`);

  const force = setTimeout(() => {
    logger.error(`Shutdown did not finish within ${SHUTDOWN_GRACE_MS} ms — exiting`);
    process.exit(1);
  }, SHUTDOWN_GRACE_MS);
  force.unref();

  try {
    stopScheduler();
    if (server) {
      const closed = new Promise((resolve) => server.close(resolve));
      server.closeIdleConnections?.();
      await closed;
    }
    await sequelize.close();
  } catch (err) {
    logger.error(`Error during shutdown: ${err.stack ?? err.message}`);
    exitCode = exitCode || 1;
  }
  process.exit(exitCode);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// A rejection nobody awaited is a bug, but it should not take the API down:
// log it and carry on. An uncaught exception leaves the process in an unknown
// state, so log it and exit.
process.on('unhandledRejection', (reason) => {
  logger.error(`Unhandled promise rejection: ${reason?.stack ?? reason}`);
});
process.on('uncaughtException', (err) => {
  logger.error(`Uncaught exception: ${err.stack ?? err.message}`);
  shutdown('uncaughtException', 1);
});

const start = async () => {
  if (config.systemCa !== 'on' && config.systemCa !== 'off') {
    logger.warn(
      `Could not add the operating system's trusted certificates (${config.systemCa}). On a network that ` +
        'inspects HTTPS, sources will fail with "fetch failed": use Node 22.19+ / 24.5+, or set NODE_EXTRA_CA_CERTS.',
    );
  }
  try {
    await connectDB();
  } catch (err) {
    logger.error(`Could not connect to PostgreSQL: ${err.message}`);
    logger.error('Check DB_* or DATABASE_URL in j-hunter-be/.env (see .env.example).');
    process.exit(1);
  }
  server = app.listen(PORT, () => {
    console.log(`✅ J-Hunter API is running on http://localhost:${PORT}`);
  });
  // Port already in use, no permission to bind, and the like.
  server.on('error', (err) => {
    logger.error(`Server failed to listen on port ${PORT}: ${err.message}`);
    shutdown('listen error', 1);
  });
  // Auto-refresh (REFRESH_CRON) and the refresh on boot (REFRESH_ON_START).
  stopScheduler = startScheduler();
};

start();
