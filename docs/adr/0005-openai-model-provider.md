# ADR-0005: OpenAI as the model provider

- **Status:** Accepted
- **Date:** 2026-12-22

## Context

The planner needs a model that calls tools with validated arguments and answers within an overall limit of 10 seconds. Image understanding and voice are planned later. Claude Sonnet was the initial proposal, and no model code had been written when this was decided.

## Decision

- Use the OpenAI API as the only model provider, through the `ModelProvider` interface and with a fake for tests.
- Use the Responses API, which OpenAI recommends for new projects, with strict function schemas.
- Start with `gpt-6.1-terra` and reasoning effort `none`, set through `AI_MODEL`. The evaluation suite decides whether to keep it.
- Send `store: false`, because the API otherwise keeps responses for at least 30 days. Abuse-monitoring logs may still be held for up to 30 days.

## Alternatives considered

| Option            | Reason not chosen                                                                |
| ----------------- | -------------------------------------------------------------------------------- |
| Claude Sonnet 5.5 | Suitable for planning, but voice would need a second provider.                   |
| Both providers    | Two keys, bills and adapters to test, with no current need.                      |
| `gpt-6.2-sol`     | Twice the price, and reasoning cannot be turned off, which risks the time limit. |
| `gpt-6-luna`      | A tenth of the price; to be compared in evaluation once the planner works.       |

## Consequences

- One key and one bill can cover planning, images and speech.
- The provider remains replaceable: only its adapter knows OpenAI's request format.
- The [evaluation suite](../evaluation.md) confirmed `gpt-6.1-terra`: 54 of 54 runs, against 52 of 54 for `gpt-6-luna`. The first comparison below, with 11 scenarios run once, is kept for the record.

| Model           | Sensible result | Slowest turn | Typical tokens per turn (input / output) |
| --------------- | --------------- | ------------ | ---------------------------------------- |
| `gpt-6.1-terra` | 11 of 11        | 5.5 s        | 1,500 / 125, about $0.002                |
| `gpt-6-luna`    | 10 of 11        | 2.3 s        | 1,500 / 125, about $0.0002               |

- `gpt-6-luna` missed a start point named in the request. `gpt-6.1-terra` stays the default. In an earlier run with several requests at once it reached the 10-second limit, so its speed under load needs checking.
