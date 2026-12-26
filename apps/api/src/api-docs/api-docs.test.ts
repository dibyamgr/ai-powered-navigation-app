import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { createTestApi, WEB_ORIGIN } from '../testing/test-api';
import { createOpenApiDocument } from './openapi-document';
import { OPERATIONS, REQUEST_SCHEMAS, RESPONSE_SCHEMAS } from './operations';
import type { Operation } from './operations';

const api = createTestApi();
beforeAll(api.migrate);
beforeEach(api.reset);
afterAll(api.close);

const document = createOpenApiDocument();

interface Layer {
  handle: { stack?: Layer[] };
  route?: { path: string; methods: Record<string, boolean> };
}

/** Method and last part of every address that the application's own routers serve. */
function servedRoutes(app: Express): string[] {
  const { stack } = app.router as unknown as { stack: Layer[] };
  return stack
    .flatMap(({ handle }) => handle.stack ?? [])
    .flatMap(({ route }) =>
      route ? Object.keys(route.methods).map((method) => `${method} ${route.path}`) : [],
    )
    .filter((route) => !/live|ready|openapi/.test(route))
    .sort();
}

function send(app: Express, operation: Operation, cookie: string) {
  const { method, path, body, needsIdempotencyKey } = operation;
  const call = request(app)
    [method](path.replace(/\{\w+\}/, crypto.randomUUID()))
    .set('Origin', WEB_ORIGIN)
    .set('Cookie', cookie);
  if (needsIdempotencyKey) call.set('Idempotency-Key', crypto.randomUUID());
  if (!body) return call;
  return 'schema' in body
    ? call.send(body.example)
    : call.set('Content-Type', body.mediaTypes[0] ?? '').send(Buffer.from('audio'));
}

it('describes every route of the application', () => {
  const described = OPERATIONS.map(({ method, path }) => {
    const [, , , ...rest] = path.split('/');
    return `${method} /${rest.join('/').replace(/\{(\w+)\}/, ':$1')}`;
  });
  expect(described.sort()).toEqual(servedRoutes(api.buildApp()));
});

it.each(OPERATIONS)('describes how $method $path really answers', async (operation) => {
  const { cookie } = await api.startSession();
  const response = await send(api.buildApp(), operation, cookie);
  // Nothing is saved yet, so only an address with an ID may fail.
  if (operation.path.includes('{')) {
    expect(response.status).toBe(404);
    expect(operation.errors).toContain(404);
    return;
  }
  const schema = operation.success[response.status];
  expect(schema, `undocumented status ${response.status}`).toBeDefined();
  if (schema) expect(RESPONSE_SCHEMAS[schema].safeParse(response.body).error).toBeUndefined();
});

it('refers only to schemas that it contains', () => {
  const names = [...JSON.stringify(document).matchAll(/"#\/components\/schemas\/(\w+)"/g)];
  expect(names.length).toBeGreaterThan(20);
  const known = new Set(Object.keys({ ...REQUEST_SCHEMAS, ...RESPONSE_SCHEMAS }));
  expect(names.filter(([, name]) => !known.has(name ?? ''))).toEqual([]);
});

it('serves the page and the document without a session', async () => {
  const app = api.buildApp();
  const page = await request(app).get('/api/docs/').expect(200);
  expect(page.text).toContain('Wayfinder AI API');
  expect(page.get('Content-Security-Policy')).not.toContain('upgrade-insecure-requests');
  const served = await request(app).get('/api/openapi.json').expect(200);
  expect(served.body).toMatchObject({ openapi: '3.1.0', info: { title: 'Wayfinder AI API' } });
});
