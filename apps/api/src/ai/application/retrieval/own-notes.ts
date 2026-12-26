import type { StoredNote } from '../../../modules/notes/application/note-repository';
import type { LocalNote } from '../../ports/local-note';
import { toExcerpts, toPassages } from './passages';

/** Nobody reviews these, so after half a year the traveller is asked to check them. */
const FRESH_FOR_DAYS = 180;

/** Turns the traveller's notes into passages that are searched like the reviewed ones. */
export const ownPassages = (notes: StoredNote[], timeZone: string): LocalNote[] =>
  notes.flatMap(({ id, title, text, createdAt }) =>
    toPassages(text).map((passage, index) => ({
      id: `${id}:${index}`,
      title,
      text: passage,
      // The title is compared too, for a question that names only the note.
      excerpts: [...(index === 0 ? [title] : []), ...toExcerpts(passage)],
      publisher: 'Your note',
      // The day on the traveller's calendar, which is the one shown with the note.
      asOf: createdAt.toLocaleDateString('en-CA', { timeZone }),
      freshForDays: FRESH_FOR_DAYS,
      isOwn: true,
    })),
  );
