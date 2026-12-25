import { MAX_NOTE_CHARACTERS } from '@app/contracts';
import type { AddNoteRequest } from '@app/contracts';

/** Shown to the user and used by the file picker. */
export const NOTE_FILE_TYPES = ['.txt', '.md', '.pdf'];
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TITLE = 100;

export class NoteFileError extends Error {}

/** Reads a file in the browser, so that only its text ever leaves the device. */
export async function readNoteFile(file: File): Promise<AddNoteRequest> {
  const type = NOTE_FILE_TYPES.find((ending) => file.name.toLowerCase().endsWith(ending));
  if (!type) throw new NoteFileError('Choose a .txt, .md or .pdf file.');
  if (file.size > MAX_FILE_BYTES) throw new NoteFileError('This file is larger than 5 MB.');

  const text = (type === '.pdf' ? await readPdf(file) : await readText(file)).trim();
  if (text === '') {
    throw new NoteFileError(
      type === '.pdf'
        ? 'This PDF has no readable text. It may be a scan.'
        : 'There is no text in this file.',
    );
  }
  if (text.length > MAX_NOTE_CHARACTERS) {
    throw new NoteFileError(
      `This file has ${text.length.toLocaleString('en')} characters. A note can have ${MAX_NOTE_CHARACTERS.toLocaleString('en')}, so split it first.`,
    );
  }
  return { title: file.name.slice(0, MAX_TITLE), text };
}

async function readText(file: File): Promise<string> {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    throw new NoteFileError('This file is not plain text.');
  }
}

async function readPdf(file: File): Promise<string> {
  // Loaded only for a PDF, because the reader is larger than the rest of the app.
  const { extractPdfText } = await import('./pdf-text');
  try {
    return await extractPdfText(await file.arrayBuffer(), MAX_NOTE_CHARACTERS);
  } catch {
    throw new NoteFileError('This PDF could not be read. It may be damaged or need a password.');
  }
}
