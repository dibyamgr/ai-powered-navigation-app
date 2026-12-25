import { FileText, Upload } from 'lucide-react';
import { useId, useState } from 'react';

import { MAX_NOTE_CHARACTERS, MAX_USER_NOTES } from '@app/contracts';

import { Button } from '../../components/button';
import { ConfirmButton } from '../../components/confirm-button';
import { ErrorNotice } from '../../components/error-notice';
import { formatDate } from '../../lib/format';
import { NOTE_FILE_TYPES, readNoteFile } from './read-note-file';
import { useAddNote, useDeleteNote, useNotes } from './use-notes';

/** Travel notes that the assistant can answer from. */
export function NotesPanel({ hasSession }: { hasSession: boolean }) {
  const id = useId();
  const { data, error } = useNotes(hasSession);
  const add = useAddNote();
  const remove = useDeleteNote();
  const [isWriting, setIsWriting] = useState(false);
  const notes = data?.notes ?? [];
  const isFull = notes.length >= MAX_USER_NOTES;
  const isDisabled = !hasSession || isFull || add.isPending;

  return (
    <section aria-label="Your travel notes" className="space-y-3">
      <h3 className="font-bold">Your travel notes</h3>
      <p className="text-ink-soft text-sm">
        Add a booking, directions or a packing list, then ask me about it. I’ll show which note an
        answer came from.
      </p>
      {error && <ErrorNotice error={error} />}
      <div className="flex flex-wrap gap-2">
        {/* The label is the visible button; the input keeps the keyboard and screen reader access. */}
        <label className="bg-mint text-route-deep hover:bg-route-bright/30 focus-within:outline-route inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-semibold transition focus-within:outline-3 has-disabled:cursor-not-allowed has-disabled:opacity-50">
          <Upload aria-hidden size={18} />
          Upload a file
          <input
            type="file"
            className="sr-only"
            accept={NOTE_FILE_TYPES.join(',')}
            aria-describedby={`${id}-limits`}
            disabled={isDisabled}
            onChange={({ target }) => {
              const file = target.files?.[0];
              if (file) add.mutate(readNoteFile(file));
              // Lets the same file be chosen again after it was changed.
              target.value = '';
            }}
          />
        </label>
        {!isWriting && (
          <Button
            variant="quiet"
            disabled={isDisabled}
            onClick={() => {
              setIsWriting(true);
            }}
          >
            Write a note
          </Button>
        )}
      </div>
      <p id={`${id}-limits`} className="text-ink-soft text-sm">
        Text (.txt), Markdown (.md) or PDF, up to {MAX_NOTE_CHARACTERS.toLocaleString('en')}{' '}
        characters each and {MAX_USER_NOTES} notes in all. Scanned pages cannot be read.
      </p>
      <div role="status" className="text-sm empty:hidden">
        {add.isPending && 'Adding your note…'}
        {add.isSuccess && (
          <span className="text-open font-semibold">
            Added “{add.data.title}”. Ask me anything about it.
          </span>
        )}
      </div>
      {add.error && <ErrorNotice error={add.error} />}
      {remove.error && <ErrorNotice error={remove.error} />}
      {isWriting && (
        <NoteForm
          isSaving={add.isPending}
          onSave={(title, text) => {
            add.mutate(
              { title, text },
              {
                onSuccess: () => {
                  setIsWriting(false);
                },
              },
            );
          }}
          onCancel={() => {
            setIsWriting(false);
          }}
        />
      )}
      {notes.length > 0 && (
        <ul className="space-y-2">
          {notes.map((note) => (
            <li
              key={note.id}
              className="border-line flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-white p-3"
            >
              <FileText aria-hidden size={20} className="text-ai shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate leading-snug font-bold">{note.title}</p>
                <p className="text-ink-soft text-sm">Added {formatDate(note.createdAt)}</p>
              </div>
              <ConfirmButton
                label="Delete"
                accessibleLabel={`Delete ${note.title}`}
                confirmLabel="Delete this note"
                disabled={remove.isPending}
                onConfirm={() => {
                  remove.mutate(note.id);
                }}
              />
            </li>
          ))}
        </ul>
      )}
      <p className="text-ink-soft text-sm">
        Notes are kept with your other data. When you ask a question, their text is processed by an
        AI service, so leave out passwords and private details.
      </p>
    </section>
  );
}

interface NoteFormProps {
  isSaving: boolean;
  onSave: (title: string, text: string) => void;
  onCancel: () => void;
}

function NoteForm({ isSaving, onSave, onCancel }: NoteFormProps) {
  const id = useId();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  return (
    <form
      className="bg-mist space-y-3 rounded-2xl p-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(title, text);
      }}
    >
      <div>
        <label htmlFor={`${id}-title`} className="mb-1.5 block text-sm font-semibold">
          Title
        </label>
        <input
          id={`${id}-title`}
          required
          autoFocus
          maxLength={100}
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
          className="border-line hover:border-ink-soft min-h-11 w-full rounded-lg border bg-white px-3"
        />
      </div>
      <div>
        <label htmlFor={`${id}-text`} className="mb-1.5 block text-sm font-semibold">
          Note
        </label>
        <textarea
          id={`${id}-text`}
          required
          rows={5}
          maxLength={MAX_NOTE_CHARACTERS}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
          className="border-line hover:border-ink-soft w-full rounded-lg border bg-white px-3 py-2"
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={isSaving || !title.trim() || !text.trim()}>
          Add note
        </Button>
        <Button variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
