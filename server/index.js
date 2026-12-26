// server/index.js — entry point: creates http server, attaches ws, listens.
'use strict';

const config = require('./config');
const log = require('./log');
const db = require('./db');
const { createHttpServer } = require('./http');
const { attachWs, getWss } = require('./protocol');

const server = createHttpServer();
attachWs(server);

// ---- Graceful shutdown + process error guards -----------------------------------
function gracefulShutdown(signal) {
  log.info('Shutting down…', { signal });
  const wss = getWss();
  wss.close(() => server.close(() => {
    db.close().then(() => process.exit(0), () => process.exit(0));
  }));
  setTimeout(() => process.exit(1), 5000).unref(); // force-kill if stuck
}
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT',  () => gracefulShutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  log.error('unhandledRejection', { reason: String(reason) });
  if (config.Sentry) config.Sentry.captureException(reason instanceof Error ? reason : new Error(String(reason)));
});
process.on('uncaughtException', (err) => {
  log.error('uncaughtException', { err: String(err) });
  if (config.Sentry) { config.Sentry.captureException(err); config.Sentry.close(2000).finally(() => process.exit(1)); }
  else process.exit(1);
});

server.listen(config.PORT, '0.0.0.0', () => {
  const nets = require('os').networkInterfaces();
  const lan = Object.values(nets).flat().find((n) => n && n.family === 'IPv4' && !n.internal);
  log.info('LED Matrix Maze server started', {
    port: config.PORT,
    solo:  `http://localhost:${config.PORT}/`,
    mp:    `http://${lan ? lan.address : 'localhost'}:${config.PORT}/mp.html`,
    spectator: `http://${lan ? lan.address : 'localhost'}:${config.PORT}/spectator.html`,
  });
});
