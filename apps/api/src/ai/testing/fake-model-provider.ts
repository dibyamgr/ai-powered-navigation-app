import { z } from 'zod';

import type { StopCategory, TravelMode } from '@app/contracts';

import { CONTEXT_PREFIX } from '../prompts/planner-prompt';
import type { ModelProvider, ModelReply, ModelRequest } from '../ports/model-provider';

const KEYWORDS: [RegExp, StopCategory, string][] = [
  [/\b(gas|fuel)\b/i, 'fuel', 'fuel'],
  [/\bcharg(e|er|ing)\b/i, 'charging', 'charging'],
  [/\b(pharmacy|prescription)\b/i, 'pharmacy', 'pharmacy'],
  [/\bcoffee\b/i, 'coffee', 'coffee'],
  [/\bgrocer(y|ies)\b/i, 'grocery', 'grocery'],
];
const DESTINATION =
  /\bto (?:the )?([\p{L}' ]+?)(?= and | with | by | before | in \d| then | stopping |[,.]|$)/iu;
const ARRIVE = /\b(?:by|before) (\d{1,2})(?::(\d{2}))? ?(am|pm)?\b/i;
const LEAVE = /\b(?:leave|leaving|start|go) at (\d{1,2})(?::(\d{2}))? ?(am|pm)?\b/i;
const DAY = /\b(today|tomorrow)\b/i;
const THIS_IS = /\b(?:this|here|my current (?:address|location)) is (?:my )?(home|work)\b/i;
const WITHIN = /\b(?:in|within) (\d{1,3}) min/i;

const MODES: [RegExp, TravelMode][] = [
  [/\b(bus|transit)\b/i, 'transit'],
  [/\b(walk|on foot)\b/i, 'walk'],
  [/\b(drive|by car)\b/i, 'drive'],
];

/** Questions that the notes may answer, such as "Where can I park downtown?". */
const NOTE_QUESTION = /\b(park(ing)?|wheelchair|accessible|elevators?|washrooms?)\b.*\?/i;

const NotesOutputSchema = z.object({
  notes: z.array(z.object({ noteRef: z.string(), text: z.string().optional() })).default([]),
});
const ContextSchema = z.object({
  currentStops: z.array(z.object({ placeRef: z.string() })),
  savedPlaces: z.array(z.object({ label: z.string(), placeRef: z.string() })),
  ownNotes: z.array(z.string()),
});
const SearchOutputSchema = z.object({ places: z.array(z.object({ placeRef: z.string() })).min(1) });

/** Offline stand-in that recognises a few phrases. It exercises the same tools as a real model. */
export class FakeModelProvider implements ModelProvider {
  readonly model = 'fake';
  readonly isSimulated = true;

  respond({ input }: ModelRequest): Promise<ModelReply> {
    const outputs = input.flatMap((item) => (item.type === 'toolResult' ? [item.output] : []));
    const said = input.flatMap((item) =>
      item.type === 'message' && item.role === 'user' ? [item.text] : [],
    );
    const context = said.find((text) => text.startsWith(CONTEXT_PREFIX)) ?? '';
    const { currentStops, savedPlaces, ownNotes } = ContextSchema.parse(
      JSON.parse(context.slice(CONTEXT_PREFIX.length)),
    );
    const messages = said.filter((text) => text !== context);
    // Without a trip yet, earlier messages still describe the one being planned.
    const text = currentStops.length > 0 ? (messages.at(-1) ?? '') : messages.join('. ');
    const destination = DESTINATION.exec(text)?.[1]?.trim();

    const question = messages.at(-1) ?? '';
    const named = THIS_IS.exec(question)?.[1];
    if (named) return call(['save_place', { label: capitalize(named), placeRef: null }]);
    if (NOTE_QUESTION.test(question) || (ownNotes.length > 0 && question.endsWith('?'))) {
      const [output] = outputs;
      if (output === undefined) return call(['search_notes', { question }]);
      const [note] = NotesOutputSchema.parse(JSON.parse(output)).notes;
      // Reads the note out instead of answering, because it cannot judge what matters.
      const text = note?.text ?? 'No note found.';
      return call(['answer_question', { text, noteRefs: note ? [note.noteRef] : [] }]);
    }

    const saved = savedPlaces.filter(({ label }) => new RegExp(`\\b${label}\\b`, 'i').test(text));
    if (outputs.length === 0) {
      const searches = KEYWORDS.filter(([pattern]) => pattern.test(text))
        // Stops in the order they were said.
        .sort(([a], [b]) => text.search(a) - text.search(b))
        .map(([, category, query]) => ({ query, category, specific: false, nearRef: null }));
      if (
        destination &&
        saved.length === 0 &&
        !KEYWORDS.some(([pattern]) => pattern.test(destination))
      ) {
        searches.push({ query: destination, category: 'other', specific: true, nearRef: null });
      }
      if (searches.length === 0 && saved.length > 0) return call(proposal(text, saved));
      if (searches.length === 0)
        return call(['ask_user', { about: 'request', text: 'Where would you like to go?' }]);
      return call(...searches.map((args): [string, object] => ['search_places', args]));
    }

    const picks = outputs.map((output) => SearchOutputSchema.safeParse(JSON.parse(output)));
    if (picks.some((pick) => !pick.success)) {
      return call([
        'ask_user',
        {
          about: 'place',
          text: 'I could not find one of those places. What else could it be called?',
        },
      ]);
    }
    const stops = picks.flatMap((pick) => pick.data?.places.slice(0, 1) ?? []);
    if (!destination) stops.push(...currentStops);
    stops.push(...saved);
    return call(proposal(text, stops));
  }
}

const proposal = (text: string, stops: { placeRef: string }[]): [string, object] => [
  'propose_trip',
  {
    startRef: null,
    stops: stops.map(({ placeRef }) => ({ placeRef, durationMinutes: null })),
    travelMode: MODES.find(([pattern]) => pattern.test(text))?.[1] ?? null,
    departAtTime: clockTime(LEAVE.exec(text)),
    departInMinutes: null,
    leaveNow: /\bleave now\b/i.test(text),
    day: DAY.exec(text)?.[1]?.toLowerCase() ?? null,
    arriveByTime: clockTime(ARRIVE.exec(text)),
    arriveWithinMinutes: Number(WITHIN.exec(text)?.[1]) || null,
    dropDeadline: false,
    saveAs: null,
    unsupported: [],
  },
];

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/** Without "am" or "pm", working hours before 8 are taken as the afternoon. */
function clockTime(match: RegExpExecArray | null): string | null {
  const [, hourText, minutes = '00', half] = match ?? [];
  if (!hourText) return null;
  const hour = Number(hourText);
  const isAfternoon = half ? half.toLowerCase() === 'pm' : hour < 8;
  const hours = hour > 12 ? hour : (hour % 12) + (isAfternoon ? 12 : 0);
  return `${String(hours).padStart(2, '0')}:${minutes}`;
}

const call = (...calls: [string, object][]): Promise<ModelReply> =>
  Promise.resolve({
    calls: calls.map(([name, args]) => ({
      id: crypto.randomUUID(),
      name,
      arguments: JSON.stringify(args),
    })),
    inputTokens: 0,
    outputTokens: 0,
  });
