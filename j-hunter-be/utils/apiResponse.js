// Success responses sent by controllers:
//   { success: true, data?, message?, ...meta }
// The payload is spread as-is, so list endpoints can add pagination and
// extra totals (total, page, pageSize, pages, counts) next to `data`.
export const successResponse = (res, payload = {}, statusCode = 200) =>
  res.status(statusCode).json({ success: true, ...payload });

// Error responses sent directly by controllers or middleware. Same shape as
// the global errorHandler:
//   { success: false, message, errors? }
export const errorResponse = (res, message, statusCode = 500, errors = null) =>
  res.status(statusCode).json({
    success: false,
    message: message || 'Internal server error',
    ...(errors ? { errors } : {}),
  });
