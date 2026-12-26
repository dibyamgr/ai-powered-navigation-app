# ADR-0007: Local notes with retrieval in memory

- **Status:** Accepted
- **Date:** 2026-12-23

## Context

Drivers ask about parking rules, entrances and accessibility. A language model answers such questions from memory, without a source and often wrongly for a small city. Answers must rest on reviewed text, name the source, and be withheld when evidence is missing or old.

## Decision

- Keep short passages in [`local-notes.ts`](../../apps/api/src/ai/infrastructure/knowledge/local-notes.ts), each with publisher, link, date and a freshness limit. Changes go through code review.
- Compare a question with the notes by meaning, using `text-embedding-3-small` and cosine similarity. The vectors are calculated once per start and held in memory.
- Offer the model two tools: `search_notes` and `answer_question`. The model judges whether a note answers the question; code checks the evidence.
- Code withholds the text of outdated notes, refuses unknown references and numbers that the cited notes do not contain, and uses a fixed text when nothing is cited.

## Alternatives considered

| Option                      | Reason not chosen                                                                                                |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| PostgreSQL full-text search | Compares words. "Something to sit in" does not find "wheelchair".                                                |
| Vector database or pgvector | Worth it for thousands of notes. For a dozen it adds a database extension and a sync step.                       |
| All notes in every prompt   | Works at this size, but adds cost to every trip request and grows with each note.                                |
| Similarity limit only       | A question about Halifax airport scored 0.51 against notes about St. John's airport, above some correct matches. |

## Consequences

- Adding a note needs a release. A larger collection would move to the database behind the same `LocalKnowledge` class.
- The similarity limit belongs to the embedding model and must be measured again if the model changes.
- Notes expire on their own, so someone has to review them.

## Update, 2026-12-25: notes of the user

Users can add up to ten notes of their own, as text, Markdown or PDF, with up to 20,000 characters each.

- The browser extracts the text, so no file is uploaded or stored and the API needs no file parser.
- A note is split into passages of up to 800 characters and searched together with the reviewed notes. A passage scores as its closest pair of neighbouring sentences. Vectors are held in memory only and calculated again after a restart.
- Comparing whole passages missed details, because a passage of a travel note covers several topics. In a sample PDF, six of eight questions scored below the limit of 0.3; with sentence pairs, all eight scored above it and ranked first.
- Ten notes of full length take about 2.4 seconds to prepare at the first question and 0.3 seconds afterwards.
- Own notes count as outdated after 180 days and are cited as "Your own note", so that they are never mistaken for reviewed ones.
- Scanned PDFs have no text and are refused. Reading them would need text recognition.
