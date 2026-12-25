import type { StoredNote } from '../../../modules/notes/application/note-repository';
import type { LocalNote } from '../../ports/local-note';
import { toPassages } from './passages';

/** Nobody reviews these, so after half a year the traveller is asked to check them. */
const FRESH_FOR_DAYS = 180;

/** Turns the traveller's notes into passages that are searched like the reviewed ones. */
export const ownPassages = (notes: StoredNote[]): LocalNote[] =>
  notes.flatMap(({ id, title, text, createdAt }) =>
    toPassages(text).map((passage, index) => ({
      id: `${id}:${index}`,
      title,
      text: passage,
      publisher: 'Your note',
      asOf: createdAt.toISOString().slice(0, 10),
      freshForDays: FRESH_FOR_DAYS,
      isOwn: true,
    })),
  );
