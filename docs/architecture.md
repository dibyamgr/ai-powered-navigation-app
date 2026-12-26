# Architecture

Decisions are recorded in [adr/](adr/).

## System context

```mermaid
flowchart LR
  user([Traveller])
  app[Navigation platform]
  gmaps[Google Maps Platform]
  openai[OpenAI API]

  user -->|HTTPS| app
  app -->|Maps JavaScript API, browser| gmaps
  app -->|Places and Routes, server, when configured| gmaps
  app -->|Responses API, server, when configured| openai
```

## Containers

```mermaid
flowchart TB
  subgraph browser[Browser: untrusted]
    web[Web app<br/>React, Vite, TanStack Query]
    geo[Geolocation API]
  end
  subgraph server[Server: trusted]
    proxy[Same-origin proxy<br/>nginx or hosting rewrite]
    api[API<br/>Express, TypeScript]
    ai[AI layer<br/>orchestrator, tools]
    db[(PostgreSQL)]
  end
  maps[Google Maps Platform]
  model[OpenAI API]

  geo -->|position, after permission| web
  web -->|REST and JSON, session cookie| proxy --> api
  api -->|SQL as nav_app, DML only| db
  web -->|referrer-restricted key| maps
  api --> ai
  ai -->|validated tool calls| api
  api -->|server key, or offline sample provider| maps
  ai -->|server key, or offline rule-based planner| model
```

`@app/contracts` is compiled into both the web app and the API, so each side validates the same shapes.

When Google Maps is not configured or fails to load, the web app shows an offline map of St. John's. It is a stored extract of OpenStreetMap streets, water and parks, rebuilt with `npm run map:build` and loaded only when needed. Sample routes on it are straight lines, not roads. Google's terms allow neither storing its map nor showing its places on another one, so Google results never appear there.

## Planning a route

```mermaid
sequenceDiagram
  participant W as Web app
  participant A as API
  participant M as Mapping provider
  participant D as PostgreSQL
  W->>A: POST /api/places/search
  A->>M: Text search
  A-->>W: Places with IDs
  W->>A: POST /api/routes with place IDs
  A->>M: Look up each place
  A->>M: Compute route
  A-->>W: Legs, arrival times and path
  W->>A: POST /api/trips with Idempotency-Key
  A->>D: Save key, trip and stops in one transaction
  A-->>W: Trip summary
```

| Endpoint                                  | Purpose                                            |
| ----------------------------------------- | -------------------------------------------------- |
| `POST`, `DELETE /api/session`             | Start or resume a session; delete all data         |
| `POST /api/places/search`                 | Search by name, address or category                |
| `POST /api/places/lookup`                 | Details of a place tapped on the map               |
| `POST /api/places/address`                | Address of the current location or a tapped point  |
| `POST /api/planner`                       | Turn a message into a question or a suggested trip |
| `POST /api/routes`                        | Route and arrival times for ordered stops          |
| `GET`, `POST`, `DELETE /api/trips`        | List, save or delete all trips                     |
| `GET`, `DELETE /api/trips/:tripId`        | Read or delete one trip                            |
| `GET`, `POST`, `DELETE /api/saved-places` | List, save or delete home, work and other places   |
| `GET`, `POST`, `DELETE /api/notes`        | List, add or delete the user's travel notes        |

Saved trips and saved places hold place IDs only; see [ADR-0004](adr/0004-store-place-references.md).

A trip is made by car, on foot or by bus. The mapping provider receives all stops of a drive or walk in one request. A bus trip is planned leg by leg, each starting when the visit before it ends; see [ADR-0009](adr/0009-travel-modes.md).

A tap on the map gives the browser only a place ID or a point. The API looks up the ID, so a tapped place carries the same checked details as a searched one.

## AI layer

The AI layer follows ports and adapters. The application defines the interfaces it needs, and OpenAI, the notes and the database are plugged in from outside.

```mermaid
flowchart LR
  subgraph ai[apps/api/src/ai]
    index[index.ts<br/>public interface]
    presentation[presentation<br/>HTTP routes]
    application[application<br/>orchestration, tools,<br/>retrieval, speech]
    rules[prompts, schemas]
    ports[ports<br/>interfaces]
    infrastructure[infrastructure<br/>OpenAI, notes, telemetry]
    testing[testing<br/>fakes]
  end
  root[composition-root.ts]
  app[app.ts] --> index
  root --> index
  root -->|chooses adapters| infrastructure
  root -->|when no key is set| testing
  index --> presentation --> application
  application --> rules --> ports
  application --> ports
  infrastructure -->|implements| ports
  testing -->|implements| ports
```

| Folder            | Holds                                                                                      | May depend on                                     |
| ----------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| `presentation/`   | Planner and speech routes                                                                  | `application/`                                    |
| `application/`    | Planner turn, conversation, note search, speech service, checks on tool calls              | `ports/`, `prompts/`, `schemas/`, feature modules |
| `ports/`          | `ModelProvider`, `TextEmbedder`, `TranscriptionProvider`, `PlannerLog`, `LocalNote`        | Nothing else in the API                           |
| `prompts/`        | Versioned instructions                                                                     | `ports/`                                          |
| `schemas/`        | Tool definitions and the validation of their arguments                                     | `ports/`                                          |
| `infrastructure/` | `providers/openai/`, `knowledge/` and `telemetry/`                                         | `ports/`, `platform/`                             |
| `testing/`        | Fakes and the scripted model. The fakes also run the application when no OpenAI key is set | `ports/`, `prompts/`                              |

Lint rules in [eslint.config.js](../eslint.config.js) enforce these directions, and imports from outside must use `index.ts`. Only the composition root, the evaluation and the test setup may import adapters and fakes directly. The reasons are in [ADR-0008](adr/0008-ports-and-adapters-in-the-ai-layer.md).

## Planning with the assistant

```mermaid
sequenceDiagram
  participant W as Web app
  participant O as Orchestrator
  participant L as Model provider
  participant M as Mapping provider
  W->>O: POST /api/planner: message, start, current stops
  loop At most 5 model calls within 10 seconds
    O->>L: Instructions, conversation, allowed tools
    L-->>O: Tool calls
    O->>O: Validate name and arguments
    O->>M: Search places
    M-->>O: Places, kept on the server
    O->>L: Place references, names and addresses
  end
  alt A place is ambiguous or information is missing
    O-->>W: Question with options
  else The proposal passes validation
    O->>M: Compute route
    O-->>W: Suggested trip
    W->>W: Applied only when the user accepts
  else A limit is reached or a provider fails
    O-->>W: Places found, continue manually
  end
```

```mermaid
stateDiagram-v2
  [*] --> understanding
  understanding --> resolving
  understanding --> validating
  understanding --> clarifying
  resolving --> resolving
  resolving --> validating
  resolving --> clarifying
  validating --> resolving: proposal rejected
  validating --> validating: proposal rejected
  validating --> clarifying: user must choose
  validating --> planning
  planning --> confirming
  planning --> clarifying: no route
  clarifying --> [*]
  confirming --> [*]
```

Every state before `clarifying` and `confirming` can also move to `failed`. Each turn records its states, tool names, tokens, model and latency in `evaluation_events`, without messages or places. The reasons for this design are in [ADR-0006](adr/0006-server-enforced-planner.md).

## Departure and arrival times

The planner model only reads times out of the message, as a clock time or a number of minutes, with the day. The server turns them into moments in the user's time zone. A time that has already passed today leads to a question, not to a trip tomorrow.

| The user gives   | The server does                                                                                                                               |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Nothing          | Plans to leave now                                                                                                                            |
| A departure time | Plans to leave then                                                                                                                           |
| An arrival time  | Calculates the latest departure that arrives five minutes early. Traffic differs by hour, so it asks for the route again, at most three times |
| Both             | Keeps the departure. If the trip is late, it also reports when to leave instead                                                               |

`departure` in the reply says which one applies: `now`, `chosen` or `calculated`. Times and the way of travelling can be said or set with the controls, and the latest choice applies. A choice made while the planner waits for a time or shows a suggestion plans that trip again on the server, without the model. The server compares the calculated arrival with the deadline and reports the time left.

```mermaid
flowchart LR
  R["Route with arrival time"] --> C{"Before the deadline?"}
  C -->|yes| OK["On time, minutes to spare"]
  C -->|no| A["Calculate routes without some stops"]
  A --> S["Minutes late, up to 2 alternatives"]
  S --> U["User leaves out stops, moves the deadline or keeps the trip"]
```

- Alternatives leave out each of the three longest visits in turn, then every stop before the destination. This adds at most four route requests, and only for a late trip.
- An alternative that is on time ranks first, then the one that keeps more stops. Nothing changes until the user chooses.
- While driving, the browser compares the estimated arrival with the deadline, so route refreshes stay at one request.
- Times are not stored with saved trips, because they belong to one journey.
- When the departure passes while the trip is still on screen, the web app says so and offers new times. It does not request them by itself.

## Live navigation

The browser follows the position and decides when a new route is needed. The API only receives the current position as the start of a normal route request, and stores none of them.

```mermaid
stateDiagram-v2
  [*] --> travelling: start
  travelling --> travelling: new route
  travelling --> visiting: stop reached
  visiting --> travelling: continue, or 300 m away
  travelling --> arrived: destination reached
  arrived --> [*]
```

A new route is requested in these cases:

| Case            | Rule                                                                                                        |
| --------------- | ----------------------------------------------------------------------------------------------------------- |
| Off route       | Three positions in a row more than 50 m from the route, plus the accuracy of the signal; not on board a bus |
| Leaving a stop  | The user continues, or moves 300 m away                                                                     |
| Skipping a stop | On request; the destination cannot be skipped                                                               |
| Traffic         | Every five minutes, only by car                                                                             |

Positions less accurate than 100 m are ignored. If a request fails, the old route stays in use and the request is repeated after 15 seconds. Between requests, arrival times are the provider's times scaled by the distance left. By bus, they are never earlier than the timetable. Positions come from either the device or a simulated trip, through the same interface.

Three kinds of state are kept apart, so that smooth movement does not redraw the interface:

| State              | Owner                                                    | Changes                  |
| ------------------ | -------------------------------------------------------- | ------------------------ |
| Received positions | `position-source.ts`                                     | About once a second      |
| Trip progress      | `navigation-session.ts`, read by React through selectors | With each position       |
| Marker and camera  | `vehicle-motion.ts`, `follow-camera.ts`, outside React   | Every frame while moving |

The marker is a car, a bus or the traveller's avatar on foot, depending on the part of the route (`track.ts`). It glides between two received positions along the road and never ahead of the latest one. The map, markers and route lines are created once and then updated in place.

Each leg has its own colour, shared by its line, pin and timeline. Walks are dotted. The lines are drawn slightly to the right of the road, so that the way there and the way back stay visible side by side (`route-pieces.ts`).

Phones close pages in the background, for example while the screen is locked, and the page's memory is lost with them. The stops still ahead are therefore kept in browser storage as place IDs, with the way of travelling and the deadline (`active-trip.ts`). When the app is opened again within 12 hours, it offers to continue. That requests a new route from the current position. Simulated trips are not kept. While driving, the page asks the browser to keep the screen on (`use-screen-awake.ts`).

On phones the panel shows only the next stop, time and progress while driving, so that the map gets most of the screen. A button switches between the two.

The route preview (`trip-tour.ts`) uses the same map code, with a higher camera. It shows the plan only and never uses the real position.

## Database

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--o{ trips : owns
  users ||--o{ preferences : sets
  users ||--o{ saved_places : names
  users ||--o{ user_notes : writes
  users ||--o{ idempotency_keys : uses
  users |o--o{ evaluation_events : generates
  trips ||--|{ stops : contains

  users { uuid id PK }
  sessions { uuid id PK
    uuid user_id FK
    text token_hash UK
    timestamptz expires_at }
  trips { uuid id PK
    uuid user_id FK
    trip_status status
    text title
    travel_mode travel_mode
    origin_source origin_source
    float origin_lat
    float origin_lng
    text origin_place_id
    place_source place_source
    jsonb constraints }
  stops { uuid id PK
    uuid trip_id FK
    int position
    text place_id
    text category
    int duration_minutes }
  saved_places { uuid id PK
    uuid user_id FK
    text label
    text label_key UK "unique per user"
    text place_id
    place_source place_source }
  user_notes { uuid id PK
    uuid user_id FK
    text title
    text text }
  preferences { uuid user_id PK
    text key PK
    jsonb value }
  evaluation_events { uuid id PK
    uuid trace_id
    text event_type
    text outcome
    int latency_ms }
  idempotency_keys { uuid user_id PK
    text key PK
    text request_hash
    jsonb response_body }
```

Every private table references `users` with `ON DELETE CASCADE`, so deleting the user removes all of their data. The full definition is in [schema.ts](../apps/api/src/platform/db/schema.ts).

| Role        | Used by    | Rights                                           |
| ----------- | ---------- | ------------------------------------------------ |
| `nav_owner` | Migrations | Owns the database and schema objects             |
| `nav_app`   | API        | `SELECT`, `INSERT`, `UPDATE`, `DELETE` on tables |

## Data retention

The API removes expired data when it starts and then once a day: visitors whose last session has ended, with everything that belongs to them; trips after 90 days; planner events after 30 days; and idempotency keys after one day. The logs show only the counts.
