import type { LocalNote } from '../../ports/local-note';
import type { TextEmbedder } from '../../ports/text-embedder';

const MAX_NOTES = 4;
const DAY_MS = 24 * 60 * 60_000;
const PREPARE_TIMEOUT_MS = 8_000;
/** About 24 MB of vectors; the notes of many travellers, or of one with the most text allowed. */
const MAX_OWN_VECTORS = 4_000;

export interface FoundNote {
  note: LocalNote;
  isOutdated: boolean;
}

/** Finds the notes whose meaning is closest to a question. */
export class LocalKnowledge {
  private vectors: Promise<number[][]> | undefined;
  /** Vectors of travellers' passages by ID, oldest first. A passage never changes. */
  private readonly ownVectors = new Map<string, Float32Array[]>();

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
    const parts = missing.map(toParts);
    const [vectors, [target, ...added]] = await Promise.all([
      this.prepare(),
      this.embedder.embed([question, ...parts.flat()], signal),
    ]);
    if (!target) return [];
    const ownVectors = new Map(this.ownVectors);
    missing.forEach(({ id }, index) => {
      const count = parts[index]?.length ?? 0;
      ownVectors.set(
        id,
        added.splice(0, count).map((vector) => new Float32Array(vector)),
      );
    });
    const closest = (candidates: ArrayLike<number>[]) =>
      Math.max(0, ...candidates.map((vector) => similarity(vector, target)));
    const scored = [
      ...this.notes.map((note, index) => ({ note, score: closest([vectors[index] ?? []]) })),
      ...own.map((note) => ({ note, score: closest(ownVectors.get(note.id) ?? []) })),
    ];
    for (const { id } of missing) this.keep(id, ownVectors.get(id) ?? []);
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

  private keep(id: string, vectors: Float32Array[]): void {
    this.ownVectors.set(id, vectors);
    let size = [...this.ownVectors.values()].reduce((sum, { length }) => sum + length, 0);
    for (const [oldest, { length }] of this.ownVectors) {
      if (size <= MAX_OWN_VECTORS) return;
      this.ownVectors.delete(oldest);
      size -= length;
    }
  }
}

const toText = ({ title, text }: LocalNote) => `${title}\n${text}`;

const toParts = (note: LocalNote) => note.excerpts ?? [toText(note)];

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
