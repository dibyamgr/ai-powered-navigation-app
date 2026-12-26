import { describe, expect, it, vi } from 'vitest';

import { LocalKnowledge, similarity } from './local-knowledge';
import { LOCAL_NOTES } from './local-notes';
import type { LocalNote } from './local-notes';
import type { TextEmbedder } from './text-embedder';

const signal = new AbortController().signal;
const NOW = new Date('2026-12-23T12:00:00Z');
const note = (id: string, asOf = '2026-12-01'): LocalNote => ({
  id,
  title: id,
  text: '',
  publisher: 'City',
  url: 'https://example.com',
  asOf,
  freshForDays: 30,
});
/** Places each text at a chosen angle, so that the expected order is known. */
const byAngle = (angles: Record<string, number>): TextEmbedder => ({
  minSimilarity: 0.5,
  embed: (texts) =>
    Promise.resolve(
      texts.map((text) => {
        const radians = ((angles[text.trim()] ?? 0) * Math.PI) / 180;
        return [Math.cos(radians), Math.sin(radians)];
      }),
    ),
});

it('returns related notes, closest first, and leaves out the rest', async () => {
  const knowledge = new LocalKnowledge(
    [note('far'), note('near'), note('nearest')],
    byAngle({ question: 0, far: 80, near: 40, nearest: 10 }),
  );
  const found = await knowledge.search('question', NOW, signal);
  expect(found.map((item) => item.note.id)).toEqual(['nearest', 'near']);
});

it('marks a note as outdated the day after its limit', async () => {
  const knowledge = new LocalKnowledge([note('a', '2026-11-23')], byAngle({}));
  const on = async (date: string) =>
    (await knowledge.search('question', new Date(date), signal))[0]?.isOutdated;
  expect(await on('2026-12-23')).toBe(false);
  expect(await on('2026-12-24')).toBe(true);
});

it('calculates the notes once, and again only after a failure', async () => {
  const embed = vi.fn((texts: string[]) => Promise.resolve(texts.map(() => [1])));
  embed.mockRejectedValueOnce(new Error('offline'));
  const knowledge = new LocalKnowledge([note('a')], { minSimilarity: 0, embed });
  await expect(knowledge.prepare()).rejects.toThrow('offline');
  await knowledge.search('one', NOW, signal);
  await knowledge.search('two', NOW, signal);
  expect(embed.mock.calls.map(([texts]) => texts)).toEqual([['a\n'], ['a\n'], ['one'], ['two']]);
});

it('treats an empty vector as unrelated', () => {
  expect(similarity([0, 0], [1, 0])).toBe(0);
});

describe('the reviewed notes', () => {
  it('have unique IDs, a secure source and a valid date', () => {
    expect(new Set(LOCAL_NOTES.map(({ id }) => id)).size).toBe(LOCAL_NOTES.length);
    for (const { url, asOf } of LOCAL_NOTES) {
      expect(url).toMatch(/^https:/);
      expect(Date.parse(asOf)).not.toBeNaN();
    }
  });
});
