import { expect, it, vi } from 'vitest';

import { OpenAiTextEmbedder } from './openai-text-embedder';

const signal = new AbortController().signal;
const setUp = (reply: Response) => {
  const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(reply);
  return new OpenAiTextEmbedder('secret-key', fetchFn);
};

it('returns the vectors in the order of the texts', async () => {
  const embedder = setUp(
    Response.json({
      data: [
        { index: 1, embedding: [2] },
        { index: 0, embedding: [1] },
      ],
    }),
  );
  expect(await embedder.embed(['a', 'b'], signal)).toEqual([[1], [2]]);
});

it.each([
  ['a rejected key', new Response('secret-key', { status: 401 }), 'Embedding: status 401'],
  ['a missing vector', Response.json({ data: [] }), 'Embedding: unexpected shape'],
])('reports %s without its content', async (_case, reply, reason) => {
  await expect(setUp(reply).embed(['a'], signal)).rejects.toMatchObject({ reason });
});

it('divides many texts into several requests and keeps their order', async () => {
  const fetchFn = vi.fn<typeof fetch>((_url, init) => {
    const { input } = JSON.parse(init?.body as string) as { input: string[] };
    const data = input.map((text, index) => ({ index, embedding: [Number(text)] }));
    return Promise.resolve(Response.json({ data }));
  });
  const texts = Array.from({ length: 2_500 }, (_, index) => String(index));
  const vectors = await new OpenAiTextEmbedder('secret-key', fetchFn).embed(texts, signal);
  expect(fetchFn).toHaveBeenCalledTimes(3);
  expect(vectors.map(([value]) => String(value))).toEqual(texts);
});
