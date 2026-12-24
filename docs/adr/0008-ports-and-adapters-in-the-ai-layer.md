# ADR-0008: Ports and adapters in the AI layer

- **Status:** Accepted; replaces the layout of `ai/` in [ADR-0002](0002-modular-monolith-and-ai-layer.md)
- **Date:** 2026-12-23

## Context

The AI layer was grouped by topic: providers, tools, retrieval, telemetry. Each folder mixed interfaces with implementations. As a result an OpenAI adapter imported the note search, the planner imported a file that contained database code, and the speech route called a provider directly. Nothing prevented further shortcuts.

## Decision

- Use the layers of the feature modules, plus `ports/` for the interfaces that the application needs.
- Put everything specific to OpenAI in `infrastructure/providers/openai/`.
- Expose `index.ts` to the rest of the API. It leaves out adapters; the composition root imports those directly, because choosing them is its purpose.
- Enforce the direction of imports with ESLint's built-in `no-restricted-imports`.
- Keep the two API test files at the root of the layer, as in the other modules, and unit tests next to their code.

## Alternatives considered

| Option                                      | Reason not chosen                                                                                            |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Interfaces inside `application/`            | Used by the feature modules, which have one each. Here five contracts are shared by three kinds of adapter.  |
| Export adapters from `index.ts`             | Any module could then create an OpenAI client.                                                               |
| An interface for the source of the notes    | The search takes a list of notes. A second source would justify an interface.                                |
| A package for checking module boundaries    | A built-in rule covers these cases without a dependency.                                                     |
| Moving place search out of the planner turn | It shares the conversation and the state machine with proposals. Note handling is independent and was moved. |

## Consequences

- A second model vendor needs a new folder in `infrastructure/providers/` and a choice in the composition root.
- The lint rules match import paths, so renaming a layer means changing them too.
- The fakes are part of the production bundle, because they provide the offline mode.
