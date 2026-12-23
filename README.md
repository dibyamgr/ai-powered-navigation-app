# AI-Powered Navigation

A multi-stop navigation platform that turns a plain-language travel request into a verified, feasible route.

**Status:** in development. You can describe a trip in your own words or build it by hand, see a multi-stop route with arrival times, and save, reopen and delete trips. It checks an arrival deadline and, if you would be late, shows by how much and which changes would help. A preview flies along the planned route. Live navigation shows the next turn, follows your position, finds a new route when you leave the planned one, and includes a simulated drive. It runs on live Google Maps and OpenAI, or on built-in sample places and a simple rule-based planner without any keys. Voice, photos, and travel other than by car are not built yet. See the [checklist](docs/checklist.md).

## What it does

| Capability            | What works                                                                                                                                  | Scenarios you can try                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Core navigation       | Location with a fallback, place search, multi-stop routes, turn instructions, rerouting, trip preview, saved trips                          | Refuse location and choose a start on the map; simulate a drive and a wrong turn |
| AI trip planner       | Turns a message into a checked trip with typed tools, asks when a place is unclear, applies nothing without consent, recovers from failures | "Take me to the mall and stop for gas" asks which mall                           |
| Arrival deadlines     | The server calculates how late a trip is and which stops to leave out. Other constraints and choosing the best stop order are not built     | "Visit gas, pharmacy and coffee, and arrive in 20 minutes" shows the conflict    |
| Changes during a trip | "Change trip" keeps the deadline and the remaining stops                                                                                    | "Add a pharmacy after the gas station, but keep my arrival deadline"             |
| Evaluation            | 24 cases with expected and actual results, measured quality, speed and cost, and a free subset on every code change                         | [Results](docs/evaluation.md): 54 of 54 live runs passed                         |
| AI security           | Untrusted place text, a fixed list of tools, no access to coordinates or stored data, request limits                                        | A place named "ignore previous instructions…" is treated as a name               |
| Outages               | Manual planning takes over within 10 seconds and keeps the message                                                                          | Stop the network while planning                                                  |

**Not built:** voice, photos, remembered preferences, arrival ranges, disruption alerts and local knowledge. Their designs are in the [AI design note](docs/ai-design.md#designs-for-capabilities-not-yet-built).

**Known limits:** driving only; live position was tested with simulated positions, not in a moving car; the evaluation uses sample places; not ready for public launch. More in the [AI design](docs/ai-design.md#known-weaknesses) and [security](docs/security-privacy.md#known-limits) notes.

**Who did what:** Dibya Rani Saru Magar set the product direction, technology, architecture and engineering standards. Claude Code wrote code, tests and documents under that direction. Details are in [Contributions](docs/contributions.md).

## Stack

React, Vite, TypeScript, Tailwind CSS, Motion and TanStack Query · Node.js, Express, Drizzle ORM and PostgreSQL · Zod contracts shared by both · Vitest, Supertest, Docker Compose and GitHub Actions

## Run locally

Requires Docker and Node.js 24, or 22.12 and later 22.x versions.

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

[Requirements](docs/requirements.md) · [Architecture](docs/architecture.md) · [AI design](docs/ai-design.md) · [Security and privacy](docs/security-privacy.md) · [API](docs/api.md) · [Evaluation](docs/evaluation.md) · [Decisions](docs/adr/) · [Contributions and AI tool usage](docs/contributions.md)
