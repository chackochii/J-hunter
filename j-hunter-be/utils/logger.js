// Small console logger with a timestamp and level. Same call shape as a
// winston logger (logger.info / warn / error), so it can be swapped for one
// later without touching the callers.
const stamp = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

const write = (level, out) => (message) => {
  const text = message instanceof Error ? (message.stack ?? message.message) : message;
  out(`[${stamp()}] ${level}: ${text}`);
};

const logger = {
  info: write('info', console.log),
  warn: write('warn', console.warn),
  error: write('error', console.error),
};

export default logger;
