import { BookOpenCheck, ExternalLink, FileText } from 'lucide-react';

import type { Note, PlannerReply } from '@app/contracts';

import { Button } from '../../components/button';

interface NoteAnswerProps {
  answer: Extract<PlannerReply, { type: 'answer' }>;
  onDismiss: () => void;
}

/** An answer from reviewed notes or the traveller's own, with the passages it relies on. */
export function NoteAnswer({ answer, onDismiss }: NoteAnswerProps) {
  const isAnswered = answer.status === 'answered';
  const isReviewed = answer.notes.some(({ source }) => source === 'reviewed');
  return (
    <div role="group" aria-label="Answer" className="bg-ai-soft space-y-3 rounded-2xl p-4">
      <p role="status" className={isAnswered ? 'font-semibold' : 'border-alert border-l-4 pl-3'}>
        {answer.text}
      </p>
      {answer.notes.length > 0 && (
        <ul aria-label="Sources" className="space-y-2">
          {answer.notes.map((note, index) => (
            <li
              key={`${index}-${note.title}`}
              className="border-line rounded-xl border bg-white p-3 text-sm"
            >
              <Source note={note} />
            </li>
          ))}
        </ul>
      )}
      {isAnswered && isReviewed && (
        <p className="text-ink-soft text-sm">Posted signs always come first.</p>
      )}
      {answer.simulated && (
        <p className="text-sm">Offline demo: this repeats the closest note word for word.</p>
      )}
      <Button variant="quiet" className="-ml-4" onClick={onDismiss}>
        Close
      </Button>
    </div>
  );
}

const formatDate = (date: string) =>
  new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date));

function Source({ note }: { note: Note }) {
  const SourceIcon = note.source === 'own' ? FileText : BookOpenCheck;
  return (
    <>
      <p className="flex items-start gap-2 font-bold">
        <SourceIcon aria-hidden size={16} className="text-ai mt-0.5 shrink-0" />
        {note.title}
      </p>
      <p className="text-ink-soft">
        {note.url ? (
          <a
            href={note.url}
            target="_blank"
            rel="noreferrer"
            className="text-route inline-flex min-h-6 items-center gap-1 font-semibold underline"
          >
            {note.publisher}
            <ExternalLink aria-hidden size={13} />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : (
          <span className="font-semibold">Your own note</span>
        )}
        , {note.source === 'own' ? 'added' : note.passage ? 'as of' : 'from'}{' '}
        {formatDate(note.asOf)}
      </p>
      {note.passage && (
        <details className="mt-1">
          <summary className="min-h-6 cursor-pointer font-semibold">Show the note</summary>
          <p className="mt-1">{note.passage}</p>
        </details>
      )}
    </>
  );
}
