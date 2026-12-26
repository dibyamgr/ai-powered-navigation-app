# Project Development Guidelines

## Project Overview

Wayfinder AI is an intelligent navigation platform that combines
natural-language trip planning, multimodal interaction, multi-stop
routing and adaptive navigation.

The system follows a core principle: AI proposes, deterministic
services validate, and the user confirms consequential changes.

## Repository Structure

- `apps/web`: React and Vite frontend.
- `apps/api`: Node.js and Express backend.
- `packages/contracts`: Shared types and Zod validation schemas.
- `docs`: Technical documentation and architectural decisions.

The backend follows a modular monolith architecture with a dedicated
AI layer.

Backend modules follow these boundaries:

- `domain`: Business rules and domain models.
- `application`: Use cases and service interfaces.
- `infrastructure`: Persistence and external integrations.
- `presentation`: Controllers and HTTP interfaces.

AI code belongs in `apps/api/src/ai/`, which follows Ports and Adapters:

- `presentation`: HTTP routes that call application services.
- `application`: Orchestration, tool execution, retrieval and speech.
- `ports`: Provider interfaces and contracts owned by the application.
- `infrastructure`: Adapters for the ports. OpenAI code lives only in
  `infrastructure/providers/openai/`.
- `prompts` and `schemas`: Versioned instructions, tool definitions and
  validation. Change the prompt version whenever either changes.
- `testing`: Fake providers and test fixtures.

Import the AI layer through its `index.ts`. Only the composition root,
the evaluation and test setup import adapters and fakes directly. ESLint
enforces these boundaries.

The frontend follows a feature-oriented architecture with reusable
shared components.

## Engineering Conventions

- Use TypeScript strict mode and avoid unsafe type assertions.
- Prefer composition and dependency injection over unnecessary
  inheritance.
- Apply SOLID principles and appropriate design patterns without
  introducing unnecessary abstractions.
- Validate external inputs, API payloads, model outputs and provider
  responses using appropriate Zod schemas.
- Keep business logic independent of frameworks and external providers.
- Access external services through typed provider interfaces.
- Access PostgreSQL through repository implementations using Drizzle
  and parameterized queries.
- Use descriptive naming and comments that explain non-obvious decisions.
- Create modules and abstractions only when justified by implementation needs.
- Keep dependencies compatible and reproducible through the lockfile.

## AI and Security

- The model proposes actions; backend services validate and execute them.
- Geographic data, distances, travel times and route feasibility
  must come from trusted providers or deterministic calculations.
- Use schema-constrained outputs, allow-listed tools, bounded retries
  and explicit confirmation for consequential changes.
- Treat model responses and external content as untrusted data.
- Keep privileged operations and credentials server-side.
- Never expose secrets or sensitive user information in logs.
- Restrict public browser API keys appropriately.
- Minimize location-data collection and enforce ownership checks.

## Frontend and User Experience

- Maintain a consistent, responsive and accessible design system.
- Separate presentation, animation and navigation business logic.
- Prioritize immersive interaction during planning and journey previews.
- Keep active navigation clear, performant and distraction-free.
- Profile performance before introducing computationally expensive effects.
- Clearly distinguish verified, estimated and simulated information.

## Testing and Quality

- Run `npm run check` before committing changes.
- Use unit tests for domain logic and deterministic calculations.
- Use Supertest for API integration tests.
- Use Playwright for critical user journeys.
- Prefer deterministic fake providers in automated tests.
- Verify acceptance criteria and report actual test results.
- Use Conventional Commits with meaningful, atomic changes.

## Documentation

Maintain concise and accurate documentation covering:

- Product requirements and acceptance criteria.
- System architecture and data flows.
- Significant architectural decisions.
- AI orchestration and provider integration.
- Database schema and API contracts.
- Security and privacy controls.
- Testing, evaluation and deployment.
- Known limitations.

Documentation must reflect actual implementation and distinguish
completed functionality from proposed designs.

## Development Workflow

1. Review requirements and the existing implementation.
2. Confirm the scope and acceptance criteria.
3. Implement changes incrementally.
4. Run relevant automated and manual verification.
5. Update affected documentation.
6. Present the milestone for technical review before proceeding.

After each milestone, provide a technical walkthrough covering the
implementation, architectural decisions, important code changes,
testing results and independent verification steps.
