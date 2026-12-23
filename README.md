# AI-Powered Navigation

A multi-stop navigation platform that turns a plain-language travel request into a verified, feasible route.

**Status:** in development. You can describe a trip in your own words or build it by hand, see a multi-stop route with arrival times, and save, reopen and delete trips. It checks an arrival deadline and, if you would be late, shows by how much and which changes would help. A preview flies along the planned route. Live navigation shows the next turn, follows your position, finds a new route when you leave the planned one, and includes a simulated drive. It runs on live Google Maps and OpenAI, or on built-in sample places and a simple rule-based planner without any keys. Voice, photos, and travel other than by car are not built yet. See the [checklist](docs/checklist.md).

## Stack

React, Vite, TypeScript, Tailwind CSS, Motion and TanStack Query · Node.js, Express, Drizzle ORM and PostgreSQL · Zod contracts shared by both · Vitest, Supertest, Docker Compose and GitHub Actions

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

To use the AI planner, set `AI_PROVIDER=openai` and `OPENAI_API_KEY`. Messages and place names are then sent to OpenAI.

To run the complete stack in containers instead, use `docker compose up --build` and open http://localhost:8080.

## Checks

| Command            | Purpose                                                                                |
| ------------------ | -------------------------------------------------------------------------------------- |
| `npm run check`    | Formatting, lint, types and tests                                                      |
| `npm test`         | Tests only; they need no network, keys or Docker                                       |
| `npm run test:e2e` | Browser journeys and accessibility checks; first run `npx playwright install chromium` |
| `npm run eval`     | Planner evaluation with the live model, about $0.15; see [results](docs/evaluation.md) |
| `npm run build`    | Production builds of the API and web app                                               |

## Documentation

[Requirements](docs/requirements.md) · [Architecture](docs/architecture.md) · [Decisions](docs/adr/) · [Contributions and AI tool usage](docs/contributions.md)
