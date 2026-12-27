import { describe, expect, it } from 'vitest';

import { loadConfig, withVercelDefaults } from './config';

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
    [
      'SESSION_SECRET',
      { NODE_ENV: 'production', SESSION_SECRET: 'local-development-only-session-secret' },
    ],
    ['GOOGLE_MAPS_SERVER_KEY', { MAPS_PROVIDER: 'google', GOOGLE_MAPS_SERVER_KEY: '' }],
    ['OPENAI_API_KEY', { AI_PROVIDER: 'openai' }],
  ])('names %s when it is invalid', (name, env) => {
    expect(() => loadConfig({ ...valid, ...env })).toThrow(name);
  });

  it('does not reveal invalid values', () => {
    expect(() => loadConfig({ ...valid, SESSION_SECRET: 'short-secret-value' })).not.toThrow(
      /short-secret-value/,
    );
  });
});

it('allows the addresses of a Vercel deployment unless an origin is set', () => {
  const env = { ...valid, VERCEL_PROJECT_PRODUCTION_URL: 'app.test', VERCEL_URL: 'app-1.test' };
  expect(loadConfig(withVercelDefaults(env))).toMatchObject({
    webOrigins: ['https://app.test', 'https://app-1.test'],
    trustProxyHops: 1,
  });
  expect(
    loadConfig(withVercelDefaults({ ...env, WEB_ORIGIN: 'https://own.test' })).webOrigins,
  ).toEqual(['https://own.test']);
});
