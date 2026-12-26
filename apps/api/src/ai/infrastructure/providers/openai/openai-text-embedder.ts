import { z } from 'zod';

import { KnowledgeError } from '../../../ports/text-embedder';
import type { TextEmbedder } from '../../../ports/text-embedder';

const EMBEDDINGS_URL = 'https://api.openai.com/v1/embeddings';
const MODEL = 'text-embedding-3-small';
/** The API takes up to 2,048 texts in one request. */
const BATCH_SIZE = 1_000;

const ReplySchema = z.object({
  data: z.array(z.object({ index: z.number().int(), embedding: z.array(z.number()).min(1) })),
});

export class OpenAiTextEmbedder implements TextEmbedder {
  readonly minSimilarity = 0.3;

  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async embed(texts: string[], signal: AbortSignal): Promise<number[][]> {
    const batches = Array.from({ length: Math.ceil(texts.length / BATCH_SIZE) }, (_, index) =>
      texts.slice(index * BATCH_SIZE, (index + 1) * BATCH_SIZE),
    );
    return (await Promise.all(batches.map((batch) => this.embedBatch(batch, signal)))).flat();
  }

  private async embedBatch(texts: string[], signal: AbortSignal): Promise<number[][]> {
    let reply: unknown;
    try {
      const response = await this.fetchFn(EMBEDDINGS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({ model: MODEL, input: texts, encoding_format: 'float' }),
        signal,
      });
      if (!response.ok) throw new KnowledgeError(`Embedding: status ${response.status}`);
      reply = await response.json();
    } catch (error) {
      if (error instanceof KnowledgeError) throw error;
      const name = error instanceof Error ? error.name : 'unknown error';
      throw new KnowledgeError(`Embedding: ${name}`);
    }
    const parsed = ReplySchema.safeParse(reply);
    if (!parsed.success || parsed.data.data.length !== texts.length) {
      throw new KnowledgeError('Embedding: unexpected shape');
    }
    return parsed.data.data.toSorted((a, b) => a.index - b.index).map(({ embedding }) => embedding);
  }
}
