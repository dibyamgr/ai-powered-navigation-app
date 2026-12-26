import { compose } from './composition-root';
import { loadConfig, withVercelDefaults } from './platform/config/config';
import { createLogger } from './platform/logging/logger';

/** Entry point for Vercel, which calls the application itself instead of a listening port. */
const { app, retention } = compose(
  loadConfig(withVercelDefaults(process.env)),
  createLogger('info'),
);
// An instance rarely lives for a day, so expired data is mostly removed when one starts.
retention.start();

export default app;
