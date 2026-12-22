# Architecture

Solid lines show what is built. Dashed lines show planned integrations. Decisions are recorded in [adr/](adr/).

## System context

```mermaid
flowchart LR
  user([Traveller])
  app[Navigation platform]
  gmaps[Google Maps Platform]
  claude[Anthropic API]

  user -->|HTTPS| app
  app -->|Maps JavaScript API, browser| gmaps
  app -->|Places and Routes, server, when configured| gmaps
  app -.->|Messages API, server| claude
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
  model[Anthropic API]

  geo -->|position, after permission| web
  web -->|REST and JSON, session cookie| proxy --> api
  api -->|SQL as nav_app, DML only| db
  web -->|referrer-restricted key| maps
  api -.-> ai
  ai -.->|validated tool calls| api
  api -->|server key, or offline sample provider| maps
  ai -.->|server key| model
```

`@app/contracts` is compiled into both the web app and the API, so each side validates the same shapes.

When Google Maps is not configured or fails to load, the web app shows a coordinate grid. The grid shows positions only and contains no road data.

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

| Endpoint                           | Purpose                                    |
| ---------------------------------- | ------------------------------------------ |
| `POST`, `DELETE /api/session`      | Start or resume a session; delete all data |
| `POST /api/places/search`          | Search by name, address or category        |
| `POST /api/routes`                 | Route and arrival times for ordered stops  |
| `GET`, `POST`, `DELETE /api/trips` | List, save or delete all trips             |
| `GET`, `DELETE /api/trips/:tripId` | Read or delete one trip                    |

Saved trips hold place IDs only; see [ADR-0004](adr/0004-store-place-references.md).

## Database

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--o{ trips : owns
  users ||--o{ preferences : sets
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
