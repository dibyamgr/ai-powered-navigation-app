import type { AddNoteRequest } from '@app/contracts';

export interface StoredNote {
  id: string;
  title: string;
  text: string;
  createdAt: Date;
}

/** Every operation is limited to the notes of one user. */
export interface NoteRepository {
  add(userId: string, note: AddNoteRequest): Promise<StoredNote>;
  list(userId: string): Promise<StoredNote[]>;
  count(userId: string): Promise<number>;
  /** Resolves to false when the user has no such note. */
  delete(userId: string, id: string): Promise<boolean>;
}
