import { MAX_USER_NOTES } from '@app/contracts';
import type { AddNoteRequest, UserNote } from '@app/contracts';

import { AppError } from '../../../platform/http/errors';
import type { NoteRepository, StoredNote } from './note-repository';

const toSummary = ({ id, title, text, createdAt }: StoredNote): UserNote => ({
  id,
  title,
  characters: text.length,
  createdAt: createdAt.toISOString(),
});

export class NoteService {
  constructor(private readonly repository: NoteRepository) {}

  async add(userId: string, note: AddNoteRequest): Promise<UserNote> {
    if ((await this.repository.count(userId)) >= MAX_USER_NOTES) {
      throw new AppError(
        409,
        'CONFLICT',
        `You can keep ${MAX_USER_NOTES} notes. Delete one first.`,
      );
    }
    return toSummary(await this.repository.add(userId, note));
  }

  async list(userId: string): Promise<UserNote[]> {
    return (await this.repository.list(userId)).map(toSummary);
  }

  /** Includes the text, for answering questions of the same user. */
  read(userId: string): Promise<StoredNote[]> {
    return this.repository.list(userId);
  }

  async delete(userId: string, id: string): Promise<void> {
    if (!(await this.repository.delete(userId, id))) {
      throw new AppError(404, 'NOT_FOUND', 'This note was not found.');
    }
  }
}
