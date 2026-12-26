import { and, desc, eq } from 'drizzle-orm';

import type { AddNoteRequest } from '@app/contracts';

import type { Database } from '../../../platform/db/client';
import { userNotes } from '../../../platform/db/schema';
import type { NoteRepository, StoredNote } from '../application/note-repository';

const columns = {
  id: userNotes.id,
  title: userNotes.title,
  text: userNotes.text,
  createdAt: userNotes.createdAt,
};

export class DrizzleNoteRepository implements NoteRepository {
  constructor(private readonly db: Database) {}

  async add(userId: string, { title, text }: AddNoteRequest): Promise<StoredNote> {
    const [added] = await this.db
      .insert(userNotes)
      .values({ userId, title, text })
      .returning(columns);
    if (!added) throw new Error('Note insert returned no row');
    return added;
  }

  list(userId: string): Promise<StoredNote[]> {
    return this.db
      .select(columns)
      .from(userNotes)
      .where(eq(userNotes.userId, userId))
      .orderBy(desc(userNotes.createdAt));
  }

  count(userId: string): Promise<number> {
    return this.db.$count(userNotes, eq(userNotes.userId, userId));
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(userNotes)
      .where(and(eq(userNotes.id, id), eq(userNotes.userId, userId)))
      .returning({ id: userNotes.id });
    return deleted.length > 0;
  }
}
