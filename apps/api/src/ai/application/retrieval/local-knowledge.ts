import type { LocalNote } from '../../ports/local-note';
import type { TextEmbedder } from '../../ports/text-embedder';

const MAX_NOTES = 4;
const DAY_MS = 24 * 60 * 60_000;
const PREPARE_TIMEOUT_MS = 8_000;
/** About 12 MB of vectors; the passages of a few travellers at once. */
const MAX_OWN_VECTORS = 2_000;

export interface FoundNote {
  note: LocalNote;
  isOutdated: boolean;
}

/** Finds the notes whose meaning is closest to a question. */
export class LocalKnowledge {
  private vectors: Promise<number[][]> | undefined;
  /** Vectors of travellers' passages by ID, oldest first. A passage never changes. */
  private readonly ownVectors = new Map<string, Float32Array>();

  constructor(
    private readonly notes: LocalNote[],
    private readonly embedder: TextEmbedder,
  ) {}

  /**
   * Returns the closest notes first, or none when nothing is related. `own` holds passages of the
   * traveller who asks; they are compared with this question only.
   */
  async search(
    question: string,
    now: Date,
    signal: AbortSignal,
    own: LocalNote[] = [],
  ): Promise<FoundNote[]> {
    const missing = own.filter(({ id }) => !this.ownVectors.has(id));
    const [vectors, [target, ...added]] = await Promise.all([
      this.prepare(),
      this.embedder.embed([question, ...missing.map(toText)], signal),
    ]);
    if (!target) return [];
    const scored = [
      ...this.notes.map((note, index) => ({ note, vector: vectors[index] ?? [] })),
      ...own.map((note) => ({
        note,
        vector: this.ownVectors.get(note.id) ?? added[missing.indexOf(note)] ?? [],
      })),
    ].map(({ note, vector }) => ({ note, score: similarity(vector, target) }));
    this.keep(missing, added);
    return scored
      .filter(({ score }) => score >= this.embedder.minSimilarity)
      .toSorted((a, b) => b.score - a.score)
      .slice(0, MAX_NOTES)
      .map(({ note }) => ({ note, isOutdated: isOutdated(note, now) }));
  }

  /** Notes change only with a release, so their vectors are calculated once and kept in memory. */
  prepare(): Promise<number[][]> {
    this.vectors ??= this.embedder
      .embed(this.notes.map(toText), AbortSignal.timeout(PREPARE_TIMEOUT_MS))
      .catch((error: unknown) => {
        // The next search tries again.
        this.vectors = undefined;
        throw error;
      });
    return this.vectors;
  }

  private keep(notes: LocalNote[], vectors: number[][]): void {
    notes.forEach(({ id }, index) => {
      this.ownVectors.set(id, new Float32Array(vectors[index] ?? []));
    });
    for (const id of this.ownVectors.keys()) {
      if (this.ownVectors.size <= MAX_OWN_VECTORS) return;
      this.ownVectors.delete(id);
    }
  }
}

const toText = ({ title, text }: LocalNote) => `${title}\n${text}`;

export const isOutdated = ({ asOf, freshForDays }: LocalNote, now: Date) =>
  now.getTime() - Date.parse(asOf) > freshForDays * DAY_MS;

/** Cosine similarity: 1 for the same direction, 0 for unrelated. */
export function similarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const dot = (x: ArrayLike<number>, y: ArrayLike<number>) => {
    let sum = 0;
    for (let index = 0; index < x.length; index++) sum += (x[index] ?? 0) * (y[index] ?? 0);
    return sum;
  };
  const length = Math.sqrt(dot(a, a) * dot(b, b));
  return length === 0 ? 0 : dot(a, b) / length;
}
