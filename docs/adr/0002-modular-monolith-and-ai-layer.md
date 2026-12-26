# ADR-0002: Modular monolith with an isolated AI layer

- **Status:** Accepted; layout of `ai/` replaced by [ADR-0008](0008-ports-and-adapters-in-the-ai-layer.md)
- **Date:** 2026-12-21

## Context

The API combines ordinary business features (sessions, trips, history) with an AI planner that calls tools against mapping providers. The AI layer handles untrusted model output, so its boundary with privileged operations must be explicit and testable. External services (model, maps, speech) must be replaceable and fakeable for deterministic tests.

## Decision

A single deployable Express application organised as a **modular monolith**:

```
apps/api/src/
  modules/<feature>/          sessions, trips, places, routing
    domain/                   entities, value objects, pure rules (no I/O)
    application/              use cases; depend on ports (interfaces)
    infrastructure/           repositories (Drizzle), provider adapters
    presentation/             Express routers, request/response mapping
  ai/                         providers, prompts, schemas, tools, orchestrator, retrieval, vision
  platform/                   config, database, HTTP middleware, logging
  composition-root.ts         wires concrete implementations into use cases
```

- Layers are used where they earn their place. A module with no domain rules can omit `domain/`.
- Dependencies point inward: presentation → application → domain. Infrastructure implements application ports.
- The AI layer calls feature modules only through their application use cases, via the tool registry. It never imports repositories or the database client.
- Dependency injection is done by hand-written constructor injection in the composition root, without a container library.
- External services sit behind ports (`MappingProvider`, `ModelProvider`, `SpeechProvider`, `KnowledgeRetriever`), each with a production adapter and a fake.

## Alternatives considered

| Option                              | Reason not chosen                                                                              |
| ----------------------------------- | ---------------------------------------------------------------------------------------------- |
| Microservices (separate AI service) | Network boundaries, deployment and observability cost without a scaling need.                  |
| NestJS                              | Express is required. Nest's decorators and DI container add framework weight.                  |
| Flat `routes/` + `services/` layout | Fast to start, but AI code and privileged data access would mix, weakening the trust boundary. |
| DI container (tsyringe, inversify)  | Constructor injection in one composition root is explicit and enough at this size.             |

## Consequences

- Privileged operations are reachable from the AI only through tool executors, which makes the trust boundary reviewable in one place.
- Tests swap fakes at the composition root, so API and orchestration tests run offline and deterministically.
- More directories than a minimal Express app; the layout is documented here to keep it consistent.
- A module could later be extracted into its own service along an existing boundary if needed.
