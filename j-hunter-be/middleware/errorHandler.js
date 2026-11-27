import logger from '../utils/logger.js';
import { httpError } from '../utils/httpError.js';

// Postgres SQLSTATE codes for errors caused by the request's data rather than
// by the server — a value that does not fit the column, a bad number/date/uuid
// literal, a NOT NULL or CHECK rule.
const CLIENT_DATA_CODES = {
  22001: 'A value is too long for its field',
  22003: 'A numeric value is out of range',
  22007: 'A date/time value is malformed',
  22008: 'A date/time value is out of range',
  '22P02': 'A value has the wrong format for its field',
  23502: 'A required field is missing',
  23514: 'A value violates a data rule',
};

// Turns Sequelize/DB failures caused by the request into client errors with a
// status; everything else is returned unchanged and treated as unexpected.
export const translateError = (err) => {
  if (!err || err.status) return err;

  if (err.name === 'SequelizeValidationError') {
    const errors = err.errors?.map((e) => ({ field: e.path, message: e.message })) ?? null;
    return httpError(400, errors?.[0]?.message ?? 'Validation failed', { errors, cause: err });
  }
  if (err.name === 'SequelizeUniqueConstraintError') {
    const errors = err.errors?.map((e) => ({ field: e.path, message: e.message })) ?? null;
    return httpError(409, errors?.[0]?.message ?? 'A record with these values already exists', { errors, cause: err });
  }
  if (err.name === 'SequelizeDatabaseError') {
    const code = err.original?.code ?? err.parent?.code;
    // A malformed id in the URL (e.g. /api/jobs/abc) is the common case here.
    if (code === '22P02' && /type uuid/.test(err.message)) return httpError(400, 'Invalid id', { cause: err });
    const message = CLIENT_DATA_CODES[code];
    if (message) {
      const field = err.original?.column ?? err.parent?.column ?? null;
      return httpError(400, field ? `${message}: ${field}` : message, {
        errors: field ? [{ field, message }] : null,
        cause: err,
      });
    }
  }
  return err;
};

// Global error middleware — the counterpart of asyncHandler. Services throw
// errors carrying .status (see utils/httpError.js); those are client-facing.
// Anything still without a .status is unexpected: it is logged server-side and
// the client gets a generic message so internals never leak.
export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  err = translateError(err);
  const expected = Boolean(err.status) && err.status < 500;
  if (!expected) logger.error(`[${req.method} ${req.originalUrl}] ${err.stack ?? err.message}`);

  return res.status(err.status ?? 500).json({
    success: false,
    message: expected ? err.message : 'Internal server error',
    ...(expected && err.errors ? { errors: err.errors } : {}),
  });
};

export default errorHandler;
