/** Turns texts into vectors that point in similar directions when the meanings are similar. */
export interface TextEmbedder {
  /** Lowest similarity that counts as related. Scores of different models are not comparable. */
  readonly minSimilarity: number;
  embed(texts: string[], signal: AbortSignal): Promise<number[][]>;
}

export class KnowledgeError extends Error {
  /** `reason` is logged, so it must not contain the question. */
  constructor(readonly reason: string) {
    super('The local notes could not be searched.');
    this.name = 'KnowledgeError';
  }
}
