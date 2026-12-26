import { expect, it } from 'vitest';

import { toExcerpts, toPassages } from './passages';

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

it('does not cut a sentence where a line of a PDF ends', () => {
  const line = 'This sentence goes on\nand ends here. ';
  const passages = toPassages(line.repeat(40));
  expect(passages.length).toBeGreaterThan(1);
  expect(passages.every((passage) => passage.endsWith('here.'))).toBe(true);
});

it('pairs neighbouring sentences and keeps a heading with its text', () => {
  const text =
    'Breakfast\nBreakfast is served from 7:30 am to 10 am.\nTell the kitchen about\nallergies the evening before. Maya in our group is allergic to peanuts.';
  expect(toExcerpts(text)).toEqual([
    'Breakfast Breakfast is served from 7:30 am to 10 am. Tell the kitchen about allergies the evening before.',
    'Tell the kitchen about allergies the evening before. Maya in our group is allergic to peanuts.',
  ]);
  expect(toExcerpts('Short.')).toEqual(['Short.']);
});
