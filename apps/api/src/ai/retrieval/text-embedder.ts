/** Turns texts into vectors that point in similar directions when the meanings are similar. */
export interface TextEmbedder {
  /** Lowest similarity that counts as related. Scores of different models are not comparable. */
  readonly minSimilarity: number;
  embed(texts: string[], signal: AbortSignal): Promise<number[][]>;
}

const DIMENSIONS = 1024;
const COMMON_WORDS = new Set(
  'a an and are at be by can do does for from get have how i in is it my of on or that the there to what when where which with you'.split(
    ' ',
  ),
);

/** Compares shared words instead of meaning, for tests and for running without a key. */
export class FakeTextEmbedder implements TextEmbedder {
  readonly minSimilarity = 0.2;

  embed(texts: string[]): Promise<number[][]> {
    return Promise.resolve(texts.map(countWords));
  }
}

function countWords(text: string): number[] {
  const vector = new Array<number>(DIMENSIONS).fill(0);
  for (const word of text.toLowerCase().match(/[a-z]+/g) ?? []) {
    if (COMMON_WORDS.has(word)) continue;
    const stem = word.replace(/(ing|s)$/, '');
    let hash = 0;
    for (const letter of stem) hash = (hash * 31 + letter.charCodeAt(0)) % DIMENSIONS;
    vector[hash] = 1;
  }
  return vector;
}
