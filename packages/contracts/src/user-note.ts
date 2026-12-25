import { z } from 'zod';

export const MAX_USER_NOTES = 10;
export const MAX_NOTE_CHARACTERS = 20_000;

/** The browser reads the file and sends only its text. */
export const AddNoteRequestSchema = z.object({
  title: z.string().trim().min(1).max(100),
  // PostgreSQL cannot store the null character, which some files contain.
  text: z
    .string()
    .max(MAX_NOTE_CHARACTERS)
    .transform((text) => text.replaceAll('\0', '').trim())
    .pipe(z.string().min(1)),
});

export const UserNoteSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  characters: z.number().int().positive(),
  createdAt: z.iso.datetime(),
});

export const UserNoteListSchema = z.object({ notes: z.array(UserNoteSchema) });

export type AddNoteRequest = z.infer<typeof AddNoteRequestSchema>;
export type UserNote = z.infer<typeof UserNoteSchema>;
export type UserNoteList = z.infer<typeof UserNoteListSchema>;
