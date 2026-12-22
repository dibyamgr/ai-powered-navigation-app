import { describe, expect, it } from 'vitest';

import { loadConfig } from './config';

const valid = { DATABASE_URL: 'postgres://localhost/test', SESSION_SECRET: 's'.repeat(32) };

describe('loadConfig', () => {
  it('applies defaults and splits allowed origins', () => {
    const config = loadConfig({ ...valid, WEB_ORIGIN: 'https://a.test, https://b.test' });
    expect(config).toMatchObject({
      port: 3000,
      isProduction: false,
      webOrigins: ['https://a.test', 'https://b.test'],
    });
  });

  it.each([
    ['SESSION_SECRET', { SESSION_SECRET: 'short-secret-value' }],
    ['GOOGLE_MAPS_SERVER_KEY', { MAPS_PROVIDER: 'google', GOOGLE_MAPS_SERVER_KEY: '' }],
    ['ANTHROPIC_API_KEY', { AI_PROVIDER: 'anthropic' }],
  ])('names %s when it is invalid', (name, env) => {
    expect(() => loadConfig({ ...valid, ...env })).toThrow(name);
  });

  it('does not reveal invalid values', () => {
    expect(() => loadConfig({ ...valid, SESSION_SECRET: 'short-secret-value' })).not.toThrow(
      /short-secret-value/,
    );
  });
});
