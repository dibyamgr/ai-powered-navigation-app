# Development Checklist

Single source of progress. A box is ticked only when the work is merged and its checks pass. Requirement IDs refer to [requirements.md](requirements.md).

## M1 Foundation

- [x] 1.1 Repository and tooling: npm workspaces, strict TypeScript, ESLint, Prettier, Vitest, env template
- [x] 1.2 Requirements specification, checklist, ADR-0001 to ADR-0003
- [x] 1.3 Shared contracts: place, stop, trip, error envelope, health
- [x] 1.4 API foundation: config, logging, security middleware, error handling, health, session (NFR-SEC-02, NFR-OBS-01)
- [x] 1.5 Database: Drizzle schema, migrations, least-privilege roles (NFR-SEC-05)
- [x] 1.6 Web shell: map-first layout, map loader, location permission and manual fallback (FR-LOC-01..03)
- [x] 1.7 Docker Compose and GitHub Actions CI (NFR-DEP-01, NFR-MNT-01)
- [x] 1.8 System context and container diagrams

## M2 Navigation without AI

- [x] Mapping provider interface with Google and fake adapters (FR-PLC-01..02)
- [x] Place search (including addresses) and route endpoints (FR-RTE-01..02)
- [x] Manual multi-stop planner UI and route display (FR-RTE-03, FR-FBK-01)
- [x] Demo seed data: `npm run db:seed`
- [x] Save, list, view and delete trips with idempotency (FR-HIS-01..03, NFR-REL-02)
- [x] Check search, routes and the map against live Google services
- [x] Map-first interface: floating trip panel, timetable, numbered pins, phone layout, reduced motion

## M3 Agentic orchestrator

- [x] Model provider interface with OpenAI and fake adapters; versioned prompts
- [x] Tool registry, argument and result validation (FR-AGT-02..03)
- [x] Orchestration state machine, clarification, confirmation (FR-AGT-01, FR-AGT-05, FR-NLU-01..03)
- [x] Timeouts, bounded retries, failed-tool recovery, manual fallback (FR-AGT-04, FR-FBK-02)
- [x] Untrusted-content handling and hallucination guard (FR-SEC-01..03, FR-PLC-03)
- [x] Assistant in the trip panel; live check with OpenAI and Google Maps

## Voice (after a basic M4)

- [x] Speech input, spoken replies, interaction states, and choices or confirmation by voice (FR-VOI-01)
- [ ] Interruption by speaking alone, and use while driving (FR-VOI-02, FR-VOI-03)

## M4 Constraint solving

- [x] Arrival deadline: typed or set by hand, checked by the server, kept while driving (FR-CON-02)
- [x] Lateness and alternatives: leave out stops or move the deadline (FR-CON-03)
- [x] Leave at a chosen time, latest departure for an arrival time, times that have passed (FR-CON-05..06)
- [x] The latest time or mode applies, whether said or set by hand (FR-CON-07)
- [ ] Other constraints: opening hours, maximum detour, accessible parking (FR-CON-01)
- [ ] Ordering strategies and route comparison (FR-CON-04, FR-RTE-04)

## M5 Live navigation

- [x] Position tracking and progress (FR-NAV-01)
- [x] Off-route detection, recalculation, ETA refresh (FR-NAV-02..03)
- [x] Simulated drive mode (FR-NAV-04)
- [x] Smooth vehicle and camera movement without redrawing the interface
- [x] Continue a trip after the phone closed the page (FR-NAV-07)
- [ ] Drive a whole trip with a real phone position. First attempt on 2026-12-26: worked to the second stop, then the trip was lost while the phone was locked. Fixed since, to be repeated

## M6 Evaluation and hardening

- [x] Evaluation runner, 10+ cases, metrics report (FR-EVL-01..02)
- [x] CI regression subset with fake model (FR-EVL-03)
- [x] Redacted traces, rate limits, retention cleanup (FR-EVL-04, NFR-SEC-04, NFR-PRIV-02)
- [x] Playwright journeys and accessibility checks (NFR-A11Y-01, NFR-UX-01)

## M7 Retrieval and image understanding

- [x] Curated notes, retrieval by meaning, citations, abstention (FR-RAG-01..03)
- [x] Travel notes of the user as text, Markdown or PDF (FR-RAG-04)
- [ ] Image observations with confidence and confirmation (FR-VIS-01..02)

## M8 Visual polish

- [x] Redesigned interface: plan, preview and navigate stages with one visual system
- [x] Turn instructions from provider data (FR-NAV-05)
- [x] Route preview with play, pause and seek (FR-NAV-06)
- [x] Travel by car, on foot or by bus (FR-RTE-05); places can be tapped on the map (FR-RTE-06)
- [x] Traveller avatars, animated guide, coloured legs, moving car, bus and walker
- [x] Address of the current location, saved home and work, new trip from every stage (FR-PLC-05..06)
- [ ] 3D route view with reduced-motion and 2D fallback (NFR-A11Y-02)

## M9 Deployment and documentation

- [ ] Managed PostgreSQL, web and API deployments, smoke tests
- [x] README, architecture and AI design note, security and privacy note, API reference, evaluation results
- [ ] Contributions: the author's own implementation and verification
