import { describe, expect, it } from 'vitest';

import type { Place } from '@app/contracts';

import { identifyPlace, matchAnswer, withoutFarMatches } from './place-matching';

const place = (name: string, address = 'St. John’s, NL'): Place => ({
  placeId: `${name} ${address}`,
  name,
  address,
  location: { lat: 47.5, lng: -52.7 },
  openNow: 'unknown',
  accessibleParking: 'unknown',
  source: 'google',
});
const mall = place('Avalon Mall', '48 Kenmount Road, St. John’s');
const mallParking = place('Avalon Mall Parking');
const torbay = place('Shoppers Drug Mart', '155 Torbay Rd');
const topsail = place('Shoppers Drug Mart', '390 Topsail Rd');

describe('identifyPlace', () => {
  it.each([
    ['an exact name', [mall, mallParking], 'Avalon Mall', 'go to the avalon mall', mall],
    [
      'a city added by the model',
      [mall, mallParking],
      "Avalon Mall St. John's",
      'Avalon Mall',
      mall,
    ],
    [
      'a street spelled out',
      [torbay, topsail],
      'Shoppers Torbay Road',
      'Shoppers on Torbay Road',
      torbay,
    ],
    [
      'a branch the user did not name',
      [torbay, topsail],
      'Shoppers Torbay Road',
      'Shoppers',
      undefined,
    ],
    ['a single guess by the model', [mall], 'Avalon Mall', 'take me to the mall', undefined],
    ['a vague word', [mall, mallParking], 'mall', 'the mall', undefined],
  ])('handles %s', (_case, results, query, userText, expected) => {
    expect(identifyPlace(results, query, userText)).toBe(expected);
  });
});

describe('withoutFarMatches', () => {
  const downtown = { lat: 47.56, lng: -52.71 };
  const sofia = { ...place('The Mall', 'Sofia'), location: { lat: 42.66, lng: 23.38 } };

  it('does not take a namesake abroad for the mall in town', () => {
    const results = withoutFarMatches([mall, place('Torbay Road Mall'), sofia], downtown);
    expect(results.map(({ name }) => name)).toEqual(['Avalon Mall', 'Torbay Road Mall']);
    expect(identifyPlace(results, 'the mall', 'take me to the mall')).toBeUndefined();
  });

  it('keeps a far place when it is the only kind of match', () => {
    expect(withoutFarMatches([sofia], downtown)).toEqual([sofia]);
    expect(withoutFarMatches([mall, sofia], undefined)).toEqual([mall, sofia]);
  });
});

describe('matchAnswer', () => {
  it.each([
    ['the Topsail one', topsail],
    ['second', topsail],
    ['1', torbay],
    ['Shoppers', undefined],
    ['neither of those', undefined],
    ['9', undefined],
  ])('reads "%s"', (answer, expected) => {
    expect(matchAnswer([torbay, topsail], answer)).toBe(expected);
  });
});
