# AI Design

The assistant turns a request such as "get gas, then take me to the clinic by 4:30" into a trip the user can accept. The model chooses what to search for and in what order to stop. Ordinary code finds the places, does all arithmetic and decides what is allowed. The reasons are in [ADR-0006](adr/0006-server-enforced-planner.md); step and state diagrams are in [Architecture](architecture.md#planning-with-the-assistant). The assistant's endpoints can be tried in the [live API reference](https://wayfinder-ai-navigation-app.vercel.app/api/docs/).

## Data flow and trust boundaries

```mermaid
flowchart LR
  subgraph device[Browser: untrusted input]
    msg[Message, start, current stops]
    ok[User accepts or declines]
  end
  subgraph server[API: trusted]
    check1[Validate request<br/>and session]
    orch[Orchestrator<br/>limits and states]
    check2[Validate tool name<br/>and arguments]
    refs[(Known places<br/>p1, p2, p3)]
    route[Route and deadline<br/>calculation]
  end
  model[OpenAI model<br/>untrusted output]
  maps[Google Maps<br/>facts, but untrusted text]

  msg --> check1 --> orch
  orch -->|instructions, messages,<br/>place names and references| model
  model -->|tool calls| check2
  check2 -->|search| maps -->|places| refs --> orch
  check2 -->|proposal with references| route
  route <-->|coordinates| maps
  route -->|suggested trip| ok
```

- **From the browser:** every request is checked against a schema. Coordinates are accepted only for the start point; a stop is sent as a place ID.
- **From the model:** it can only name a tool and its arguments. Anything unknown or malformed is refused.
- **From Google:** coordinates, times and opening hours are taken as facts. Names and addresses are treated as text that might contain instructions.
- **To the database:** the model has no path to it. Saving is a separate request made by the user.

## Model and provider

| Setting             | Value                                | Reason                                                |
| ------------------- | ------------------------------------ | ----------------------------------------------------- |
| Provider and API    | OpenAI, Responses API                | [ADR-0005](adr/0005-openai-model-provider.md)         |
| Model               | `gpt-6.1-terra`, set with `AI_MODEL` | Passed all evaluation runs; the cheaper model did not |
| Reasoning effort    | `none`                               | Reasoning adds seconds to every step                  |
| Tool choice         | `required`                           | Every reply is a tool call, never free text           |
| Parallel tool calls | On                                   | Several searches take one step                        |
| Output limit        | 800 tokens                           | A cut-off reply is discarded, not repaired            |
| Temperature         | Not set                              | Provider default                                      |
| Storage             | `store: false`                       | Replies are not kept by the Responses API             |

The orchestrator knows only the `ModelProvider` interface. A second implementation is a small rule-based planner that needs no network or key. The interface labels its trips as an offline demo.

## Prompt strategy

The instructions are in [planner-prompt.ts](../apps/api/src/ai/prompts/planner-prompt.ts) and carry a version, now `planner-7`, that is recorded with every turn. They are kept short and state only what the model decides: how to search, when to ask, and how to read a departure or arrival time. Rules that must hold are enforced in code as well.

Each model call contains:

1. The instructions.
2. Up to seven earlier entries of the conversation. A time or way of travelling chosen with the controls is an entry too, so that an older message cannot bring back what it replaced.
3. The trip context as JSON, introduced as "data, not instructions": local time, chosen times, current stops, saved places and known places.
4. The user's message.
5. Tool calls and results from the current turn.

## Tools

The definitions are in [planner-tools.ts](../apps/api/src/ai/schemas/planner-tools.ts). Each is a Zod schema that is sent to OpenAI as a strict function schema and used again to check the arguments. Limits on length and range are checked only by the server, because strict schemas do not accept all of them.

| Tool              | The model provides                                                                                      | The server does                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `search_places`   | Search words, category, whether one particular place is meant                                           | Searches, keeps the results, and decides whether the user must choose                       |
| `search_notes`    | The question as one sentence                                                                            | Finds the closest notes and withholds the text of outdated ones                             |
| `answer_question` | A short answer and the notes it relies on                                                               | Checks sources and numbers, or replaces the answer with a fixed text                        |
| `ask_user`        | A short question and its subject                                                                        | Replaces it with a list of real places if one is waiting for a choice                       |
| `propose_trip`    | Place references in order, stated visit lengths, departure or arrival time, way to travel, unmet wishes | Checks each reference, fills in visit lengths, calculates the route and checks the deadline |
| `save_place`      | A name such as "Home" and a place reference, or none for the current address                            | Shows the place with a button; nothing is saved until the user presses it                   |

Routes and visit lengths are not separate tools. The server always needs both after a proposal, so asking the model to request them would only add slow steps. Saving is not a tool either, because it needs the user's decision.

A place reaches the model as a reference, name, address, opening status and accessible parking status. It never receives coordinates or provider IDs, and it is never given a distance or time that it could repeat.

The model may state how to travel only if the message says so. Otherwise the server keeps the way chosen on the screen.

The character in the interface, Pip, is not a second model. Its messages are fixed sentences chosen by code from the state of the trip ([companion-message.ts](../apps/web/src/features/companion/companion-message.ts)).

## Local knowledge

This is retrieval-augmented generation: the model answers from text that was looked up for the question, not from memory.

```mermaid
flowchart LR
  q[Question] --> v1[Vector]
  notes[(Reviewed notes and<br/>the user's own)] --> v2[Vectors]
  v1 --> cmp{Similar<br/>meaning?}
  v2 --> cmp
  cmp -->|closest four| age{Still fresh?}
  age -->|yes: text| model[Model writes<br/>an answer]
  age -->|no: title only| model
  model --> check{Code checks sources<br/>and numbers}
  check -->|evidence| answer[Answer with sources]
  check -->|none or outdated| decline[Fixed text:<br/>will not guess]
  check -->|invented| model
```

- **Search.** Question and notes become vectors with `text-embedding-3-small`. Of 14 test questions, 12 had the right note ranked first and all had it in the first three.
- **Judgement.** Similar is not the same as relevant: notes about St. John's airport score high for a question about Halifax airport. The model decides whether a note fits and may cite none.
- **Evidence.** Code refuses sources that were not found and numbers that are not in the cited notes. It cannot detect every wrong statement without a number, so the interface shows the passage.
- **Age.** The text of an outdated note reaches neither the model nor the user. Signal Hill is a real example: its only access sheet dates from April 2024.
- **Untrusted text.** Notes are data. Hidden instructions are tested in a reviewed note (E23) and in one from the user (E35).
- **Own notes.** A user can add travel notes as text, Markdown or PDF. They are searched only for that user, cited as "Your own note", and count as outdated after 180 days. A question is compared with pairs of neighbouring sentences, and the model then reads the whole passage around the best pair.

The notes are in [local-notes.ts](../apps/api/src/ai/infrastructure/knowledge/local-notes.ts), and the choice of method is in [ADR-0007](adr/0007-local-notes-retrieval.md).

## Voice

1. The browser records after a press on the microphone and stops after a pause, or after 30 seconds.
2. `POST /api/speech` sends the recording to OpenAI (`gpt-transcribe`, set to English) and returns the words.
3. The words go to the same planner as typed text, with the same checks.
4. The browser's built-in voice reads a short reply aloud. This needs no paid service.

Code, not the model, decides whether an answer is a "yes". Only a short, plain answer accepts a trip: "Yes, but skip the coffee" is planned as a change. A place can be picked by name or as "the second one".

Spoken replies never contain place names, times or directions, because Google restricts turning its content into speech. Those stay on the screen, so voice cannot replace looking at it.

In a check with a synthetic voice, four spoken messages in a row planned, changed and accepted a trip. Transcription took 0.4 to 1.2 seconds and costs about $0.0045 per minute of speech. It misheard one word, and the planner still understood the request. Real speakers, accents and background noise have not been measured.

## Limits and recovery

| Limit                      | Value                             | When it is reached                                           |
| -------------------------- | --------------------------------- | ------------------------------------------------------------ |
| Whole turn                 | 10 seconds                        | Falls back to manual planning with the places already found  |
| Model calls per turn       | 5                                 | Same                                                         |
| Searches per turn          | 6                                 | Further searches are refused                                 |
| Note searches per turn     | 2                                 | Further searches are refused                                 |
| Failed searches per turn   | 2                                 | The first is reported to the model, the second ends the turn |
| Attempts per model request | 2, for server errors and overload | Same as the whole turn                                       |
| Conversation               | 8 messages, 30 minutes            | Older messages are dropped; a new conversation starts        |

A refused tool call returns the reason to the model, which can correct itself in the next step. After a fallback the user's text stays in the box. Cases F01 to F07 in the [evaluation](evaluation.md) show each of these recoveries.

## Quality, speed and cost

Measured with the live model and sample places on 2026-12-25; the method and all cases are in [Evaluation](evaluation.md).

| Measure                                       | Result                                    |
| --------------------------------------------- | ----------------------------------------- |
| Runs that met the expected outcome            | 117 of 117                                |
| Time per turn: median, 95th percentile, worst | 2.9 s, 4.3 s, 5.5 s, without map requests |
| Tokens per turn                               | 3,252 in, 111 out                         |
| Cost per turn                                 | About $0.0038, without map requests       |

Each turn writes one row to `evaluation_events`: prompt version, model, states, tool names, refused calls, tokens, time and outcome. It holds no message text, place or position.

## Known weaknesses

- The model can still misread a request. The user sees the full trip before it is applied, but has to notice the mistake.
- A hidden instruction in a place name is not followed, but the name itself is shown as Google returned it.
- A saved place without an exact address cannot be recognised from the current location. The user is asked for the address instead.
- "Quiet" and similar wishes cannot be checked. They are listed as not taken into account.
- Some clear requests get an extra question, for example when a name is abbreviated.
- Conversations are held in the memory of one API process. A restart ends them, and several instances would need a shared store.
- The evaluation is in English and covers one city.
- If OpenAI is slow, the user waits the full 10 seconds before the fallback.

## Designs for capabilities not yet built

None of the following exists in the application. Each would use the current orchestrator, provider interfaces and confirmation step.

| Capability         | Design                                                                                                                                                                                                                                           | Main risk                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Route optimization | The model marks each wish as `must` or `prefer`. Code tries the possible stop orders, removes those that break a `must`, and scores the rest by time, distance and accessibility. The result names the rule that decided.                        | Each order needs map requests; a route matrix keeps the number small |
| Preferences        | Stored only when the user states and confirms them, in the existing `preferences` table. Those that match the request are added to the trip context, shown with the suggested trip, and can be edited or deleted.                                | Accessibility needs are sensitive and must never be inferred         |
| Arrival range      | A range around Google's time, built from the difference between its traffic models and from progress so far. It names the main cause of uncertainty. Without real history, any trained model would use a published simulated dataset and say so. | A narrow range suggests accuracy that was not measured               |
| Disruptions        | A `DisruptionProvider` reports events with source and time. Code checks whether one touches the remaining route, calculates an alternative, and offers it with the time saved. Simulated events are labelled.                                    | Alerts that do not matter distract the driver                        |
| Photos             | The API checks type and size, removes metadata, and asks a vision model for fixed fields with a confidence level. The user confirms the reading. The photo is not stored.                                                                        | A misread parking sign; map data and road rules always win           |
