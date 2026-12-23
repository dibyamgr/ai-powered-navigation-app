import { compose } from './composition-root';
import { loadConfig } from './platform/config/config';
import { createLogger } from './platform/logging/logger';

const config = loadConfig(process.env);
const logger = createLogger('info');
const { app, retention, close } = compose(config, logger);

let stopRetention: (() => void) | undefined;
const server = app.listen(config.port, (error) => {
  if (error) {
    logger.fatal({ err: error }, 'server failed to start');
    process.exitCode = 1;
    void close();
    return;
  }
  logger.info({ port: config.port }, 'server listening');
  stopRetention = retention.start();
});

const shutdown = (signal: string) => {
  logger.info({ signal }, 'shutting down');
  stopRetention?.();
  // Force exit if open connections do not drain in time.
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(() => {
    void close();
  });
};
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
