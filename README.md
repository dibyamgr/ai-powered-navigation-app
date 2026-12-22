# AI-Powered Navigation

A multi-stop navigation platform that turns a plain-language travel request into a verified, feasible route.

**Status:** in development. The foundation works: anonymous sessions, the database, and choosing a start point by device location or on the map. Place search, routing and AI planning are not built yet. See the [checklist](docs/checklist.md).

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

Open http://localhost:5173. Without Google Maps keys, the app shows a coordinate grid instead of streets.

To run the complete stack in containers instead, use `docker compose up --build` and open http://localhost:8080.

## Checks

| Command         | Purpose                                          |
| --------------- | ------------------------------------------------ |
| `npm run check` | Formatting, lint, types and tests                |
| `npm test`      | Tests only; they need no network, keys or Docker |
| `npm run build` | Production builds of the API and web app         |

## Documentation

[Requirements](docs/requirements.md) · [Architecture](docs/architecture.md) · [Decisions](docs/adr/) · [Contributions and AI tool usage](docs/contributions.md)
