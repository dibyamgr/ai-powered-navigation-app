import type { LocalNote } from './local-notes';
import type { TextEmbedder } from './text-embedder';

const MAX_NOTES = 4;
const DAY_MS = 24 * 60 * 60_000;
const PREPARE_TIMEOUT_MS = 8_000;

export interface FoundNote {
  note: LocalNote;
  isOutdated: boolean;
}

export class KnowledgeError extends Error {
  /** `reason` is logged, so it must not contain the question. */
  constructor(readonly reason: string) {
    super('The local notes could not be searched.');
    this.name = 'KnowledgeError';
  }
}

/** Finds the reviewed notes whose meaning is closest to a question. */
export class LocalKnowledge {
  private vectors: Promise<number[][]> | undefined;

  constructor(
    private readonly notes: LocalNote[],
    private readonly embedder: TextEmbedder,
  ) {}

  /** Returns the closest notes first, or none when nothing is related. */
  async search(question: string, now: Date, signal: AbortSignal): Promise<FoundNote[]> {
    const [vectors, [target]] = await Promise.all([
      this.prepare(),
      this.embedder.embed([question], signal),
    ]);
    if (!target) return [];
    return this.notes
      .map((note, index) => ({ note, score: similarity(vectors[index] ?? [], target) }))
      .filter(({ score }) => score >= this.embedder.minSimilarity)
      .toSorted((a, b) => b.score - a.score)
      .slice(0, MAX_NOTES)
      .map(({ note }) => ({ note, isOutdated: isOutdated(note, now) }));
  }

  /** Notes change only with a release, so their vectors are calculated once and kept in memory. */
  prepare(): Promise<number[][]> {
    this.vectors ??= this.embedder
      .embed(
        this.notes.map(({ title, text }) => `${title}\n${text}`),
        AbortSignal.timeout(PREPARE_TIMEOUT_MS),
      )
      .catch((error: unknown) => {
        // The next search tries again.
        this.vectors = undefined;
        throw error;
      });
    return this.vectors;
  }
}

export const isOutdated = ({ asOf, freshForDays }: LocalNote, now: Date) =>
  now.getTime() - Date.parse(asOf) > freshForDays * DAY_MS;

/** Cosine similarity: 1 for the same direction, 0 for unrelated. */
export function similarity(a: number[], b: number[]): number {
  const dot = (x: number[], y: number[]) =>
    x.reduce((sum, value, index) => sum + value * (y[index] ?? 0), 0);
  const length = Math.sqrt(dot(a, a) * dot(b, b));
  return length === 0 ? 0 : dot(a, b) / length;
}
