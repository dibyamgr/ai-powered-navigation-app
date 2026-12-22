# AI-Powered Navigation

A multi-stop navigation platform that turns a plain-language travel request into a verified, feasible route.

**Status:** in development. You can search for places, plan a multi-stop route with arrival times, and save, reopen and delete trips. This has been tested with built-in sample places; the Google Maps integration has not yet been run against the live service. AI planning and live navigation are not built yet. See the [checklist](docs/checklist.md).

## Stack

React, Vite, TypeScript, Tailwind CSS and TanStack Query · Node.js, Express, Drizzle ORM and PostgreSQL · Zod contracts shared by both · Vitest, Supertest, Docker Compose and GitHub Actions

## Run locally

Requires Node.js 22.12 or later and Docker.

```bash
npm install
cp .env.example .env   # then set SESSION_SECRET, e.g. with: openssl rand -base64 48
docker compose up --detach --wait postgres
npm run db:migrate
npm run dev
```

Open http://localhost:5173. Without Google Maps keys, the app uses invented sample places around St. John's and shows a coordinate grid instead of streets. After opening the app once, `npm run db:seed` adds two sample trips to it.

To use Google Maps, set these in `.env` and restart:

| Variable                       | Value                                                                  |
| ------------------------------ | ---------------------------------------------------------------------- |
| `MAPS_PROVIDER`                | `google`                                                               |
| `GOOGLE_MAPS_SERVER_KEY`       | Server key limited to Places API (New) and Routes API                  |
| `VITE_GOOGLE_MAPS_BROWSER_KEY` | Browser key limited to the Maps JavaScript API and your site's address |
| `VITE_GOOGLE_MAP_ID`           | Map ID from the Google Cloud console                                   |

To run the complete stack in containers instead, use `docker compose up --build` and open http://localhost:8080.

## Checks

| Command         | Purpose                                          |
| --------------- | ------------------------------------------------ |
| `npm run check` | Formatting, lint, types and tests                |
| `npm test`      | Tests only; they need no network, keys or Docker |
| `npm run build` | Production builds of the API and web app         |

## Documentation

[Requirements](docs/requirements.md) · [Architecture](docs/architecture.md) · [Decisions](docs/adr/) · [Contributions and AI tool usage](docs/contributions.md)
