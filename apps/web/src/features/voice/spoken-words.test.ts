import { describe, expect, it } from 'vitest';

import type { Place, PlannerReply } from '@app/contracts';

import { readChoice, readDecision, toSpeech } from './spoken-words';

const place = (name: string): Place => ({
  placeId: name,
  name,
  address: '',
  location: { lat: 47, lng: -52 },
  openNow: 'unknown',
  accessibleParking: 'unknown',
  source: 'google',
});
const south = place('South Clinic');
const north = place('North Clinic');

describe('decisions', () => {
  it.each([
    ['Yes.', 'yes'],
    ['Yes, use this trip!', 'yes'],
    ['No, thanks.', 'no'],
    ['Yes, but skip the coffee', undefined],
    ['Not the mall, the museum', undefined],
    ['', undefined],
  ])('reads "%s" as %s', (words, decision) => {
    expect(readDecision(words)).toBe(decision);
  });
});

describe('choices', () => {
  it.each([
    ['The second one.', north],
    ['first', south],
    ['North clinic, please', north],
    ['north', north],
    ['clinic', undefined],
    ['the fifth one', undefined],
    ['somewhere else', undefined],
    ['...', undefined],
  ])('reads "%s"', (words, expected) => {
    expect(readChoice(words, [south, north])).toBe(expected);
  });
});

it('never says a place name aloud', () => {
  const reply: PlannerReply = {
    type: 'question',
    about: 'place',
    text: 'Which place did you mean by “North Clinic”?',
    options: [south, north],
    conversationId: crypto.randomUUID(),
  };
  expect(toSpeech(reply)).not.toMatch(/clinic/i);
  expect(toSpeech({ ...reply, about: 'request', options: [] })).not.toMatch(/clinic/i);
});
