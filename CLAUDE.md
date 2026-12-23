# Development conventions

## Layout

- npm workspaces: `apps/web` (React + Vite), `apps/api` (Express), `packages/contracts` (shared Zod schemas).
- API is a modular monolith: `src/modules/<name>/{domain,application,infrastructure,presentation}`.
  AI code lives only in `apps/api/src/ai/` (providers, prompts, schemas, tools, orchestrator, retrieval, vision).
- Web is feature-oriented: `src/features/<name>/`; shared UI in `src/components/`.

## Rules

- TypeScript strict; no `any`, no non-null assertions without a comment explaining the invariant.
- Every HTTP boundary validates with a schema from `@app/contracts`; never trust model, provider or client data unvalidated.
- External services (model, maps, speech, retrieval) are reached only through provider interfaces injected at the composition root. Each has a fake implementation used in tests.
- The model never produces coordinates, travel times, distances or places: those come from provider tools and deterministic code.
- Database access only through repositories using Drizzle (parameterized). No raw string SQL.
- No secrets in code, logs or the web bundle. Only `VITE_`-prefixed, public restricted keys reach the browser.
- Logs are structured and redacted; do not log precise coordinates, free-text requests or tokens.

## Quality

- `npm run check` (format, lint, typecheck, tests) must pass before a commit.
- Unit tests sit next to the code (`*.test.ts`); API integration tests use Supertest; E2E uses Playwright with fake providers.
- Commit messages: Conventional Commits, imperative, scoped (`feat(api): add trip repository`).
- TypeScript is pinned to 6.0.x because typescript-eslint 8 does not yet support 7.x.

## Milestone workflow

- After every milestone, give a complete technical walkthrough in the chat, then wait for review and approval before starting the next one.
- Cover: implementation summary, repository structure, code walkthrough, database, running the application, independent verification, technical concepts with interview questions, and milestone status.
- Use the repository as the source of truth. Run the commands and tests first and report actual results, including failures and limitations.
- Keep learning explanations in the chat; do not add documentation files for them.
