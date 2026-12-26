# Deployment on Vercel

One Vercel project serves the web app and, under `/api`, the API. Sharing one address keeps the session cookie first-party ([ADR-0003](adr/0003-anonymous-session-authentication.md)). The settings are in [vercel.json](../vercel.json), and the API starts in [vercel.ts](../apps/api/src/vercel.ts). The Docker images remain the way to host both parts separately.

## Database

Any hosted PostgreSQL works. With Neon:

1. Create a project and copy its connection string with connection pooling **off**. The API keeps its own pool and sets a `statement_timeout`, which does not fit a shared pooler.
2. Run [hosted-roles.sql](../infra/postgres/hosted-roles.sql) in the SQL editor, with a password from `openssl rand -hex 24`. Do not create `nav_app` in the console, which would give it far more rights.
3. Create the tables as the owner. Repeat this after every new migration:

   ```bash
   DATABASE_MIGRATION_URL='<owner connection string>' npm run db:migrate
   ```

The API uses the same connection string with the user `nav_app` and its password. Do not give the owner's connection string to Vercel.

## Project settings

Import the repository with the **Root Directory** left empty. Build settings come from `vercel.json`. Add these environment variables:

| Variable                       | Value                                      |
| ------------------------------ | ------------------------------------------ |
| `DATABASE_URL`                 | Connection string of `nav_app`             |
| `SESSION_SECRET`               | A new value from `openssl rand -base64 48` |
| `MAPS_PROVIDER`                | `google`                                   |
| `GOOGLE_MAPS_SERVER_KEY`       | Server key                                 |
| `AI_PROVIDER`                  | `openai`                                   |
| `OPENAI_API_KEY`               | Project key with a hard spend limit        |
| `VITE_GOOGLE_MAPS_BROWSER_KEY` | Browser key; it becomes public             |
| `VITE_GOOGLE_MAP_ID`           | Map ID                                     |

`WEB_ORIGIN` and `TRUST_PROXY_HOPS` are filled in automatically. Set `WEB_ORIGIN` only for a custom domain. Variables that start with `VITE_` are read during the build, so changing one needs a new deployment.

Add `https://<project>.vercel.app/*` to the allowed websites of the browser key in Google Cloud.

## Check

1. The start page shows the Google map.
2. `/api/docs/` opens, and `POST /api/session` returns 201 from there.
3. A trip can be planned, saved, and opened again after a reload.

## Limits

- Vercel can run several instances. Conversations and request limits are held in the memory of each one, so the assistant may forget an open question, and the limits are looser than documented. The trip on screen and saved data are not affected.
- The site is public, and each visitor uses the owner's OpenAI and Google credit. Set spend limits and quotas first.
- Expired data is removed when an instance starts, not at a fixed time.
