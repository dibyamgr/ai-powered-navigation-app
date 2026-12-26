# ADR-0001: Monorepo and technology stack

- **Status:** Accepted
- **Date:** 2026-12-21

## Context

The product has a browser client and an HTTP API that must agree on request, response and trip-plan shapes. Both must build and deploy independently. The backend must be Node.js with Express and PostgreSQL. Delivery time is short, so tooling must be familiar and low-maintenance.

## Decision

- One repository using **npm workspaces**: `apps/web`, `apps/api`, `packages/contracts`.
- **Shared contracts** are Zod schemas in `@app/contracts`, consumed as TypeScript source. Vite and Vitest compile them directly; the API production build bundles them with esbuild. Types are inferred from schemas, so runtime validation and static types cannot drift.
- **Web:** React, Vite, TypeScript, Tailwind CSS, TanStack Query (server state), Motion, Google Maps JavaScript API, Three.js for the optional 3D route view (not built, so not a dependency yet).
- **API:** Node.js, Express, TypeScript strict, Drizzle ORM, PostgreSQL.
- **Tooling:** ESLint (typescript-eslint, type-aware), Prettier, Vitest, Supertest, Playwright, GitHub Actions, Docker Compose.
- **TypeScript is pinned to 6.0.x** because typescript-eslint 8 supports TypeScript below 6.1 only.

## Alternatives considered

| Option                    | Reason not chosen                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------------ |
| Separate repositories     | Contract changes would need coordinated releases or a published package; slower for a small team.      |
| pnpm, Turborepo or Nx     | Faster installs and task caching, but extra tooling to learn and configure with no need at this size.  |
| Built `contracts` package | Adds a build step and stale-output risk during development; bundling achieves the same at deploy time. |
| Prisma instead of Drizzle | Heavier runtime and generated client; Drizzle keeps SQL visible and migrations as plain SQL files.     |
| TypeScript 7              | Not yet supported by typescript-eslint; type-aware linting has more value than compiler speed here.    |

## Consequences

- One `npm install` and one `npm run check` cover the whole system.
- Contract changes break type checks in both apps immediately, which is intended.
- Each app has its own Dockerfile and deployment target; neither imports the other.
- The TypeScript pin must be revisited when typescript-eslint adds 7.x support.
