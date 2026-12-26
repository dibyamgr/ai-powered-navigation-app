import { z } from 'zod';

import { OPERATIONS, REQUEST_SCHEMAS, RESPONSE_SCHEMAS } from './operations';
import type { Operation } from './operations';

const ERRORS: Record<number, string> = {
  400: 'The request does not match the schema',
  401: 'No valid session',
  403: 'The request came from an unlisted origin',
  404: 'Not found, or not owned by the caller',
  409: 'Conflicts with something already saved',
  413: 'The recording is too large',
  422: 'A place or a way between the places does not exist',
  429: 'Too many requests',
  503: 'The map or speech service did not answer',
};

const reference = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (name: string, example?: object) => ({
  'application/json': { schema: reference(name), example },
});

/** OpenAPI description of the public API, built from the schemas that validate its traffic. */
export const createOpenApiDocument = () => ({
  openapi: '3.1.0',
  info: {
    title: 'Wayfinder AI API',
    version: '0.1.0',
    description:
      'Trip planning with verified places and routes. Run `POST /api/session` first: every other operation needs its cookie. Requests here are real, so with live providers the planner, speech, places and routes can cost money.',
  },
  servers: [{ url: '/', description: 'This server' }],
  tags: [...new Set(OPERATIONS.map(({ tag }) => tag))].map((name) => ({ name })),
  paths: OPERATIONS.reduce<Record<string, Record<string, object>>>((paths, operation) => {
    paths[operation.path] = {
      ...paths[operation.path],
      [operation.method]: describeOperation(operation),
    };
    return paths;
  }, {}),
  components: {
    schemas: {
      ...toComponents(RESPONSE_SCHEMAS, 'output'),
      ...toComponents(REQUEST_SCHEMAS, 'input'),
    },
    securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'nav_session' } },
  },
});

function describeOperation(operation: Operation) {
  const { body, success, errors = [], isPublic = false } = operation;
  const isWrite = operation.method !== 'get';
  const parameters = [...operation.path.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({
    name,
    in: 'path',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  }));
  const hasInput = body !== undefined || parameters.length > 0;
  const statuses = new Set([
    ...(hasInput ? [400] : []),
    ...(isPublic ? [] : [401]),
    ...(isWrite ? [403] : []),
    ...errors,
    429,
  ]);
  return {
    tags: [operation.tag],
    summary: operation.summary,
    description: operation.description,
    security: isPublic ? [] : [{ session: [] }],
    parameters: operation.needsIdempotencyKey
      ? [
          ...parameters,
          {
            name: 'Idempotency-Key',
            in: 'header',
            required: true,
            description: 'A new UUID for each trip',
            schema: { type: 'string', format: 'uuid' },
          },
        ]
      : parameters,
    requestBody: body && { required: true, content: describeBody(body) },
    responses: Object.fromEntries([
      ...Object.entries(success).map(([status, schema]) => [
        status,
        schema ? { description: 'Success', content: json(schema) } : { description: 'Done' },
      ]),
      ...[...statuses].map((status) => [
        status,
        { description: ERRORS[status], content: json('ApiError') },
      ]),
    ]) as Record<string, object>,
  };
}

function describeBody(body: NonNullable<Operation['body']>) {
  if ('schema' in body) return json(body.schema, body.example);
  const recording = { schema: { type: 'string', format: 'binary' } };
  return Object.fromEntries(body.mediaTypes.map((type) => [type, recording]));
}

function toComponents(schemas: Record<string, z.ZodType>, io: 'input' | 'output') {
  const registry = z.registry<{ id: string }>();
  for (const [id, schema] of Object.entries(schemas)) registry.add(schema, { id });
  const { schemas: components } = z.toJSONSchema(registry, {
    io,
    uri: (id) => reference(id).$ref,
    override: ({ jsonSchema }) => {
      // The format says the same as these long patterns.
      if (jsonSchema.format) delete jsonSchema.pattern;
    },
  });
  return Object.fromEntries(
    Object.entries(components).map(([id, { $schema: _schema, $id: _id, ...schema }]) => [
      id,
      schema,
    ]),
  );
}
