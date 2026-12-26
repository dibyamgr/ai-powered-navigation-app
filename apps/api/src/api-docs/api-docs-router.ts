import { Router } from 'express';
import helmet from 'helmet';
import { serve, setup } from 'swagger-ui-express';

import { createOpenApiDocument } from './openapi-document';

/** Interactive API reference, and the document behind it for other tools. */
export function createApiDocsRouter(): Router {
  const router = Router();
  const document = createOpenApiDocument();
  router.get('/openapi.json', (_req, res) => {
    res.json(document);
  });
  router.use(
    '/docs',
    // Safari applies the upgrade to localhost as well, where there is no HTTPS.
    helmet.contentSecurityPolicy({ directives: { upgradeInsecureRequests: null } }),
    serve,
    setup(document, {
      customSiteTitle: 'Wayfinder AI API',
      // Otherwise the page sends its address to an online validator.
      swaggerOptions: { validatorUrl: null },
    }),
  );
  return router;
}
