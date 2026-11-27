// Client-facing error thrown by services. The global errorHandler sends
// `message` (and `errors`, when given) with this status instead of a 500.
export const httpError = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra });

export default httpError;
