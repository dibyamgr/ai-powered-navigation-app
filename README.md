# Wayfinder AI

[![CI](https://github.com/dibyamgr/ai-powered-navigation-app/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/dibyamgr/ai-powered-navigation-app/actions/workflows/ci.yml)

**Say where you need to go. Get a real route with every stop, checked before you leave.**

> "Coffee, then a pharmacy, then take me to Signal Hill National Historic Site."

![The trip timeline beside a map of St. John's with a route through three stops](docs/images/plan.jpg)

That sentence produced the trip above: real places, real roads and an arrival time for each stop. The AI works out what you mean. It never makes up a place, a distance or a time, because those come from Google Maps and ordinary, tested code.

## A trip in four steps

<table>
  <tr>
    <td width="50%"><img src="docs/images/proposal.jpg" alt="The assistant suggests a trip with three stops and asks whether to use it" /><br /><b>1. Ask.</b> Describe the trip. If a place is unclear, you get a question instead of a guess.</td>
    <td width="50%"><img src="docs/images/plan.jpg" alt="The accepted trip as a timeline with arrival times" /><br /><b>2. Plan.</b> Nothing changes until you accept. Reorder stops, change visits or set a deadline.</td>
  </tr>
  <tr>
    <td><img src="docs/images/preview.jpg" alt="A tilted map with a small car moving along the route" /><br /><b>3. Preview.</b> Watch your car, bus or avatar travel the route before you leave.</td>
    <td><img src="docs/images/navigate.jpg" alt="Navigation with the next instruction, time left and progress through the stops" /><br /><b>4. Navigate.</b> See the next turn and time left. Miss a turn and it finds a new route.</td>
  </tr>
</table>

<img src="docs/images/phone.jpg" alt="The start screen on a phone: Pip the puffin asks where to go today" width="260" align="right" />

## What makes it different

- **It feels like company.** Pip the puffin greets you, helps you plan and celebrates when you arrive. You pick an avatar.
- **It goes your way.** Car, walk or bus, with real bus lines and departure times.
- **The map is part of the plan.** Tap a shop or landmark to see its details and add it.
- **It knows when to leave.** Say "be there by 8" and it works out the latest time to go.
- **It knows home.** Save home, work and other places once, then just say "take me home".
- **It reads your notes.** Upload a booking or directions, ask about them, and see which note the answer came from.
- **It asks before it guesses.** Two clinics nearby? You choose.
- **It tells you when a plan cannot work.** Miss a deadline and it shows by how much, and which stops to leave out.
- **You stay in charge.** The AI can only suggest. It cannot save, delete or change a trip.
- **It keeps working without AI.** After 10 seconds or an outage, you carry on by hand and your message is kept.
- **It is hard to trick.** A place named "ignore previous instructions" is just an odd name.
- **It forgets.** Journeys are not recorded, and one button deletes all your data.

The pictures show live Google data. The drive is simulated.

<br clear="right" />

## Does the AI work?

| Measured with the live model            | Result                                      |
| --------------------------------------- | ------------------------------------------- |
| Test runs that met the expected outcome | **117 of 117** (39 cases, three times each) |
| Broken on purpose, recovered safely     | **7 of 7** cases                            |
| Typical answer time                     | **2.9 seconds**, without Google's time      |
| Model cost per message                  | **About $0.004**, without Google's charges  |

Every case, with expected and actual results and the limits of the test, is in the [evaluation](docs/evaluation.md).

## How it works

```mermaid
flowchart LR
  you([You]) -->|a sentence| api[API]
  api -->|request and place names| ai[AI model]
  ai -->|search, ask or suggest| check{Checked<br/>by code}
  check -->|places and routes| maps[Google Maps]
  maps --> trip[Suggested trip]
  check -->|unclear| question[Question]
  question --> you
  trip -->|accept or decline| you
```

The model has six tools: search for places, search notes, answer from those notes, ask a question, suggest a trip and offer to save a place. Code checks every call and does all the arithmetic. More in the [AI design note](docs/ai-design.md).

## Features and scenarios to try

| Capability            | What works                                                                                                                                                                                                 | Scenarios you can try                                                                                                                      |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Core navigation       | Location with a fallback, place search, places tapped on the map, multi-stop routes by car, on foot or by bus, turn instructions, rerouting, trip preview, saved trips                                     | Refuse location and choose a start on the map; tap a place on the map to add it; switch from car to bus; simulate a drive and a wrong turn |
| AI trip planner       | Turns a message into a checked trip with typed tools, asks when a place is unclear, applies nothing without consent, recovers from failures                                                                | "Take me to the mall and stop for gas" asks which mall                                                                                     |
| Local knowledge       | Answers questions about parking and access in St. John's from reviewed notes, and about the traveller's own uploaded notes. Shows the source, and declines when it has none or the note is too old         | "Is street parking free on Sunday?", then "Is there accessible parking at Signal Hill?", which it declines                                 |
| Voice                 | Speak a request, hear a short reply, then choose or confirm by voice or touch                                                                                                                              | Press the microphone and say "Get gas, then take me to the clinic", then "the second one", then "yes"                                      |
| Departure and arrival | Leave now, at a chosen time, or as late as an arrival time allows. The server calculates how late a trip is and which stops to leave out. Other constraints and choosing the best stop order are not built | "Visit gas, pharmacy and coffee, and arrive in 20 minutes" shows the conflict                                                              |
| Changes during a trip | "Change trip" keeps the deadline and the remaining stops                                                                                                                                                   | "Add a pharmacy after the gas station, but keep my arrival deadline"                                                                       |
| Evaluation            | 46 cases with expected and actual results, measured quality, speed and cost, and a free subset on every code change                                                                                        | [Results](docs/evaluation.md): 117 of 117 live runs passed                                                                                 |
| AI security           | Untrusted place text, a fixed list of tools, no access to coordinates or stored data, request limits                                                                                                       | A place named "ignore previous instructions…" is treated as a name                                                                         |
| Outages               | Manual planning takes over within 10 seconds and keeps the message                                                                                                                                         | Stop the network while planning                                                                                                            |

**Not built:** photos, remembered preferences, arrival ranges and disruption alerts. Their designs are in the [AI design note](docs/ai-design.md#designs-for-capabilities-not-yet-built).

**Known limits:** one way of travelling per trip; bus times are planned times without delays, and at night many bus trips are walks; live position was tested with simulated positions, not in a moving car; the evaluation uses sample places; not ready for public launch. More in the [AI design](docs/ai-design.md#known-weaknesses) and [security](docs/security-privacy.md#known-limits) notes.

**Who did what:** Dibya Rani Saru Magar set the product direction, technology, architecture and engineering standards. Claude Code wrote code, tests and documents under that direction. Details are in [Contributions](docs/contributions.md).

## Stack

| Part    | Built with                                                                 |
| ------- | -------------------------------------------------------------------------- |
| Web     | React, TypeScript, Vite, Tailwind CSS, Motion, TanStack Query, Google Maps |
| API     | Node.js, Express, Drizzle ORM, PostgreSQL, OpenAI                          |
| Shared  | Zod schemas that check data on both sides                                  |
| Quality | Vitest, Supertest, Playwright, Docker Compose, GitHub Actions              |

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
| `GOOGLE_MAPS_SERVER_KEY`       | Server key limited to Places API (New), Routes API and Geocoding API   |
| `VITE_GOOGLE_MAPS_BROWSER_KEY` | Browser key limited to the Maps JavaScript API and your site's address |
| `VITE_GOOGLE_MAP_ID`           | Map ID from the Google Cloud console                                   |

To use the AI planner, set `AI_PROVIDER=openai` and `OPENAI_API_KEY`. Messages and place names are then sent to OpenAI.

To run the complete stack in containers instead, use `docker compose up --build` and open http://localhost:8080.

To try the API itself, open `/api/docs/` under either address. The [API reference](docs/api.md) has examples.

## Checks

| Command            | Purpose                                                                                |
| ------------------ | -------------------------------------------------------------------------------------- |
| `npm run check`    | Formatting, lint, types and tests                                                      |
| `npm test`         | Tests only; they need no network, keys or Docker                                       |
| `npm run test:e2e` | Browser journeys and accessibility checks; first run `npx playwright install chromium` |
| `npm run eval`     | Planner evaluation with the live model, about $0.56; see [results](docs/evaluation.md) |
| `npm run build`    | Production builds of the API and web app                                               |

## Documentation

[Requirements](docs/requirements.md) · [Architecture](docs/architecture.md) · [AI design](docs/ai-design.md) · [Security and privacy](docs/security-privacy.md) · [API](docs/api.md) · [Evaluation](docs/evaluation.md) · [Deployment](docs/deployment.md) · [Decisions](docs/adr/) · [Contributions and AI tool usage](docs/contributions.md)
