import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import routes from './routes/index.js';
import errorHandler from './middleware/errorHandler.js';
import { limits } from './middleware/rateLimiter.js';
import { errorResponse } from './utils/apiResponse.js';
import { sequelize } from './config/db.js';
import { config } from './config/env.js';
import logger from './utils/logger.js';

const app = express();
// Behind a reverse proxy (TRUST_PROXY), req.ip is the real client, which the rate limits count.
app.set('trust proxy', config.trustProxy);

// Security headers (helmet also removes X-Powered-By). The API serves JSON
// only; the frontend (j-hunter-fe) is a separate app on another origin.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
// Only the frontend origin(s) in CORS_ORIGIN may call the API from a browser.
app.use(cors({ origin: config.corsOrigin.split(',').map((s) => s.trim()) }));
app.use(express.json({ limit: '1mb' }));

// Request log. The header polls /api/stats and /api/refresh/status every few
// seconds during a refresh, and a load balancer polls /health, so those are skipped.
const QUIET_PATHS = new Set(['/health', '/api/stats', '/api/refresh/status']);
if (config.env !== 'test') app.use(morgan('dev', { skip: (req) => QUIET_PATHS.has(req.path) }));

// Health check: 200 only when the database answers a SELECT 1 within
// HEALTH_DB_TIMEOUT_MS, 503 otherwise. The reason is logged, never returned.
const HEALTH_DB_TIMEOUT_MS = Number(process.env.HEALTH_DB_TIMEOUT_MS) || 3000;
app.get('/health', async (req, res) => {
  let timer;
  try {
    await Promise.race([
      sequelize.query('SELECT 1'),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`no answer within ${HEALTH_DB_TIMEOUT_MS} ms`)), HEALTH_DB_TIMEOUT_MS);
      }),
    ]);
    res.json({ status: 'ok' });
  } catch (err) {
    logger.error(`Health check failed — database: ${err.message}`);
    res.status(503).json({ status: 'unavailable' });
  } finally {
    clearTimeout(timer);
  }
});

// Every API request counts towards the per-client limit; costly endpoints have their own, lower ones
// in their routers (middleware/rateLimiter.js).
app.use('/api', limits.api, routes);

app.use((req, res) => errorResponse(res, 'Route not found', 404));
app.use(errorHandler);

export default app;
