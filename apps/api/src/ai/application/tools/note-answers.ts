import type { Note } from '@app/contracts';

import type { FoundNote } from '../retrieval/local-knowledge';

const NUMBER = /\d+(?:[.,:]\d+)*/g;

/** Returns a number in the text that the evidence does not contain, such as a made-up price. */
export function unsupportedNumber(text: string, evidence: string): string | undefined {
  const known = new Set(evidence.match(NUMBER));
  return text.match(NUMBER)?.find((number) => !known.has(number));
}

export const toNote = ({ note, isOutdated }: FoundNote): Note => ({
  source: note.isOwn ? 'own' : 'reviewed',
  title: note.title,
  passage: isOutdated ? undefined : note.text,
  publisher: note.publisher,
  url: note.url,
  asOf: note.asOf,
});

/** Fixed wording, so that a missing answer never contains a guess. */
export function abstain(cited: FoundNote[]) {
  const outdated = cited.filter(({ isOutdated }) => isOutdated);
  const [first] = outdated;
  return first
    ? {
        status: 'outdated' as const,
        text: first.note.isOwn
          ? 'Your note about this is more than six months old, so I will not rely on it. Add it again if it is still right.'
          : `My note about this may be out of date, so I will not rely on it. Please check with ${first.note.publisher}.`,
        notes: outdated.map(toNote),
      }
    : {
        status: 'noEvidence' as const,
        text: 'I have no note that answers this, so I will not guess.',
        notes: [],
      };
}
