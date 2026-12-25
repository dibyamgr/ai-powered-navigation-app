import { expect, it } from 'vitest';

import { toPassages } from './passages';

it('keeps short paragraphs together and starts a new passage when it would be too long', () => {
  expect(toPassages('First.\n\n\n Second. ')).toEqual(['First.\n\nSecond.']);
  const long = 'word '.repeat(100).trim();
  expect(toPassages(`${long}\n\n${long}`)).toEqual([long, long]);
  expect(toPassages(' \n\n ')).toEqual([]);
});

it('divides a long paragraph after a sentence, without losing text', () => {
  const sentences = Array.from({ length: 60 }, (_, index) => `Sentence number ${index} is here.`);
  const passages = toPassages(sentences.join(' '));
  expect(passages.length).toBeGreaterThan(1);
  expect(passages.every((passage) => passage.length <= 800 && passage.endsWith('.'))).toBe(true);
  expect(passages.join(' ')).toBe(sentences.join(' '));
});

it('divides text without spaces', () => {
  expect(toPassages('x'.repeat(1700)).map(({ length }) => length)).toEqual([800, 800, 100]);
});
