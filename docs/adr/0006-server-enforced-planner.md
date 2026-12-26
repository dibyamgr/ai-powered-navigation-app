# ADR-0006: The model proposes, the server decides

- **Status:** Accepted
- **Date:** 2026-12-22

## Context

A language model can misread a request, invent facts or follow instructions hidden in a place name. Prompt wording alone cannot prevent this, so the planner must stay correct when the model does not follow its instructions.

## Decision

- The model can only call three tools: `search_places`, `ask_user` and `propose_trip`. None of them changes stored data. A suggested trip is applied and saved by the user.
- Places are given to the model as short references such as `p1`, without coordinates or provider IDs. A reference exists only if the mapping provider returned that place in the same conversation.
- The server decides whether a place is ambiguous by comparing the results with the words the user wrote. If the model settles an ambiguous place itself, the server asks the user instead.
- Routes, distances and times are calculated by the server after the proposal is validated.
- One turn is limited to 5 model calls, 6 searches and 10 seconds in total. When a limit is reached, the user keeps their text and the places found, and continues with manual planning.
- Conversations are kept in memory for 30 minutes and are never written to the database.

## Alternatives considered

| Option                                | Reason not chosen                                                                         |
| ------------------------------------- | ----------------------------------------------------------------------------------------- |
| Agent framework                       | Hides the state transitions and checks that matter most here.                             |
| Separate route and stop-length tools  | Adds slow model steps for values the server already calculates or knows.                  |
| Trusting the model to ask when unsure | Cannot be guaranteed or tested.                                                           |
| Conversations in PostgreSQL           | Would store private messages, and place details that provider terms do not allow to keep. |

## Consequences

- The checks are ordinary code, tested with a scripted model that misbehaves on purpose.
- Some clear requests get an extra question, for example when the user abbreviates a name.
- A restart, or a second API instance, loses open conversations. The trip on screen is sent with every message, so only the earlier messages are lost. Hosting on several instances or serverless functions needs a shared store.
- Place names and addresses from Google are sent to OpenAI. The Google Maps Platform terms on this use must be reviewed before public launch.

## Update, 2026-12-25: three more tools

`search_notes` and `answer_question` answer local questions ([ADR-0007](0007-local-notes-retrieval.md)), and `save_place` offers to keep a place such as home. The rule is unchanged: no tool writes data, and the user confirms before a place is saved.
