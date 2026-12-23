import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ApiErrorSchema, SessionSchema } from '@app/contracts';

import { SESSION_TTL_MS, SessionService } from './modules/sessions/application/session-service';
import * as schema from './platform/db/schema';
import { createTestApi, WEB_ORIGIN as ORIGIN } from './testing/test-api';

const api = createTestApi();
const { db, buildApp, startSession } = api;

const errorCode = (body: unknown) => ApiErrorSchema.parse(body).error.code;

beforeAll(api.migrate);
beforeEach(api.reset);
afterAll(api.close);

describe('sessions', () => {
  it('starts a session with a protected cookie and stores only the token hash', async () => {
    const { response, header, cookie } = await startSession();
    expect(SessionSchema.parse(response.body).expiresAt).toBe('2027-01-21T12:00:00.000Z');
    expect(header).toMatch(/HttpOnly/);
    expect(header).toMatch(/Secure/);
    expect(header).toMatch(/SameSite=Lax/);

    const [stored] = await db.select().from(schema.sessions);
    const token = cookie.split('=')[1];
    expect(token).toHaveLength(43);
    expect(stored?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(api.logs()).not.toContain(token);
  });

  it('resumes a valid session without creating another user', async () => {
    const { cookie } = await startSession();
    await request(buildApp()).post('/api/session').set('Cookie', cookie).expect(200);
    expect(await db.$count(schema.users)).toBe(1);
  });

  it('replaces an expired session', async () => {
    const { cookie } = await startSession();
    api.advance(SESSION_TTL_MS);
    await request(buildApp()).post('/api/session').set('Cookie', cookie).expect(201);
  });

  it('deletes all owned data and ends the session', async () => {
    const { cookie } = await startSession();
    await request(buildApp())
      .post('/api/trips')
      .set('Cookie', cookie)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        title: 'Trip',
        origin: { source: 'manual', location: { lat: 47.5, lng: -52.7 } },
        stops: [{ placeId: 'fake:north-clinic', category: 'other', durationMinutes: 0 }],
      })
      .expect(201);

    await request(buildApp()).delete('/api/session').set('Cookie', cookie).expect(204);

    expect(await db.$count(schema.users)).toBe(0);
    expect(await db.$count(schema.sessions)).toBe(0);
    expect(await db.$count(schema.trips)).toBe(0);
    expect(await db.$count(schema.stops)).toBe(0);
    expect(await db.$count(schema.idempotencyKeys)).toBe(0);
    const reuse = await request(buildApp()).delete('/api/session').set('Cookie', cookie);
    expect(reuse.status).toBe(401);
  });

  it.each([undefined, 'nav_session=forged'])('rejects deletion with cookie %s', async (cookie) => {
    const call = request(buildApp()).delete('/api/session');
    const response = await (cookie ? call.set('Cookie', cookie) : call);
    expect(response.status).toBe(401);
    expect(errorCode(response.body)).toBe('UNAUTHENTICATED');
  });
});

describe('request handling', () => {
  it('rejects writes from an unlisted origin', async () => {
    const response = await request(buildApp())
      .post('/api/session')
      .set('Origin', 'https://attacker.test');
    expect(response.status).toBe(403);
    expect(response.headers).not.toHaveProperty('access-control-allow-origin');
    expect(await db.$count(schema.users)).toBe(0);
  });

  it('allows credentialed requests from the web app', async () => {
    const response = await request(buildApp()).post('/api/session').set('Origin', ORIGIN);
    expect(response.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('returns the error envelope for malformed JSON and unknown routes', async () => {
    const malformed = await request(buildApp())
      .post('/api/session')
      .set('Content-Type', 'application/json')
      .send('{"broken"');
    expect(malformed.status).toBe(400);
    expect(errorCode(malformed.body)).toBe('VALIDATION_FAILED');

    const missing = await request(buildApp()).get('/api/unknown');
    expect(missing.status).toBe(404);
    expect(ApiErrorSchema.parse(missing.body).error.requestId).toBe(
      missing.headers['x-request-id'],
    );
  });

  it('limits repeated requests', async () => {
    const app = buildApp({ requestsPerMinute: 1 });
    await request(app).get('/api/unknown').expect(404);
    const limited = await request(app).get('/api/unknown');
    expect(limited.status).toBe(429);
    expect(errorCode(limited.body)).toBe('RATE_LIMITED');
  });

  it('keeps sensitive details out of logs and responses', async () => {
    const failing = {
      createWithUser: () => Promise.reject(new Error('params: 12 Private Street')),
      extend: () => Promise.resolve(undefined),
      deleteUser: () => Promise.resolve(),
    };
    const app = buildApp({ sessions: new SessionService(failing, 's'.repeat(32)) });
    const response = await request(app)
      .post('/api/session?near=47.56123')
      .set('Cookie', 'other=cookie-value');
    expect(response.status).toBe(500);
    const output = api.logs() + JSON.stringify(response.body);
    expect(output).toContain('request failed');
    expect(output).not.toMatch(/Private Street|47\.56123|cookie-value/);
  });
});

describe('health', () => {
  it('separates liveness from database readiness', async () => {
    const app = buildApp({ checkDatabase: () => Promise.reject(new Error('down')) });
    await request(app).get('/health/live').expect(200, { status: 'ok' });
    await request(app).get('/health/ready').expect(503, { status: 'unavailable' });
  });
});
