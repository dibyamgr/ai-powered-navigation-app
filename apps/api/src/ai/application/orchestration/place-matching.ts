import type { LatLng, Place } from '@app/contracts';

import { straightLineMeters } from '../../../modules/places/domain/distance';

/** Farther than this, a place is meant only when nothing closer matches. */
const FAR_METERS = 1_000_000;

const IGNORED = new Set(
  'a an and at by for from i in is it me my near of on one or please take that the this to want with'.split(
    ' ',
  ),
);
const ABBREVIATIONS: Record<string, string> = {
  avenue: 'ave',
  boulevard: 'blvd',
  drive: 'dr',
  highway: 'hwy',
  road: 'rd',
  saint: 'st',
  street: 'st',
};
const ORDINALS: Record<string, number> = { first: 0, second: 1, third: 2, fourth: 3, fifth: 4 };

export function toWords(text: string): string[] {
  const words = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/['’]|\p{M}/gu, '');
  return (words.match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((word) => !IGNORED.has(word))
    .map((word) => ABBREVIATIONS[word] ?? word);
}

const contains = (place: Place, words: string[]) => {
  const text = new Set(toWords(`${place.name} ${place.address}`));
  return words.every((word) => text.has(word));
};

const onlyOne = (places: Place[]) => (places.length === 1 ? places[0] : undefined);

/**
 * Leaves out places on the other side of the world when there are closer ones. A search for "the
 * mall" in St. John's also returns a mall in Sofia that is called exactly that.
 */
export function withoutFarMatches(results: Place[], from: LatLng | undefined): Place[] {
  if (!from) return results;
  const closer = results.filter((place) => straightLineMeters(from, place.location) < FAR_METERS);
  return closer.length > 0 ? closer : results;
}

/**
 * Decides whether the user's own words identify one of the results. Words that only the model
 * supplied do not count, so it cannot settle an ambiguous request by searching more narrowly.
 */
export function identifyPlace(
  results: Place[],
  query: string,
  userText: string,
): Place | undefined {
  const spoken = new Set(toWords(userText));
  const queryWords = toWords(query);
  const grounded = queryWords.filter((word) => spoken.has(word));
  if (grounded.length === 0) return undefined;

  const name = grounded.join(' ');
  const exact = onlyOne(results.filter((place) => toWords(place.name).join(' ') === name));
  if (exact) return exact;
  if (grounded.length < queryWords.length) return undefined;
  return onlyOne(results) ?? onlyOne(results.filter((place) => contains(place, grounded)));
}

/** Matches a typed answer, such as "the second one" or "Torbay Road", to one offered place. */
export function matchAnswer(options: Place[], answer: string): Place | undefined {
  const words = toWords(answer);
  const [first] = words;
  if (first === undefined) return undefined;
  if (words.length === 1) {
    const position = ORDINALS[first] ?? (/^[1-9]$/.test(first) ? Number(first) - 1 : undefined);
    if (position !== undefined) return options[position];
  }
  return onlyOne(options.filter((place) => contains(place, words)));
}
