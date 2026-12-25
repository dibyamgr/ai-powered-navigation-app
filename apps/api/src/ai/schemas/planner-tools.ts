import { z } from 'zod';

import { MAX_STOPS, PlaceLabelSchema, StopCategorySchema, TravelModeSchema } from '@app/contracts';

import type { ToolCall, ToolDefinition } from '../ports/model-provider';

const placeRef = z.string().regex(/^p\d{1,3}$/, 'must be a placeRef such as p1');

const noteRef = z.string().regex(/^n\d{1,2}$/, 'must be a noteRef such as n1');

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'must be HH:MM in 24-hour form');

const minutesFromNow = z.number().int().min(1).max(1440);

const label = PlaceLabelSchema.describe('The user\'s own word for the place, such as "Home"');

/** The complete set of actions open to the model. None of them changes stored data. */
const TOOLS = {
  search_places: {
    description:
      'Find real places. Use one call per place or category; independent searches can be made together.',
    schema: z.object({
      query: z
        .string()
        .trim()
        .min(2)
        .max(200)
        .describe("Name, address or category, in the user's own words"),
      category: StopCategorySchema.describe('Use "other" when no category fits'),
      specific: z
        .boolean()
        .describe('true when the user means one particular place, false when any match will do'),
      nearRef: placeRef.nullable().describe('Search around this place; null means near the start'),
    }),
  },
  search_notes: {
    description:
      "Search reviewed local notes about parking, entrances, accessibility and parking rules in St. John's, together with the notes that the user added about anything.",
    schema: z.object({
      question: z
        .string()
        .trim()
        .min(2)
        .max(200)
        .describe('The question as one full sentence, naming the place it is about'),
    }),
  },
  answer_question: {
    description:
      'Answer a question from the notes found by search_notes. The server shows the cited notes to the user.',
    schema: z.object({
      text: z.string().trim().min(1).max(500),
      noteRefs: z
        .array(noteRef)
        .max(3)
        .describe('Every note the answer relies on; empty when no note answers the question'),
    }),
  },
  ask_user: {
    description: 'Ask one short question when information needed for the trip is missing.',
    schema: z.object({
      about: z.enum(['start', 'place', 'request']),
      text: z.string().trim().min(1).max(200),
    }),
  },
  save_place: {
    description:
      'Offer to remember a place under a name such as "Home". The user decides whether to save it.',
    schema: z.object({
      label,
      placeRef: placeRef.nullable().describe('null means the place where the user is now'),
    }),
  },
  propose_trip: {
    description:
      'Propose the complete trip. The server calculates the route and the user decides whether to use it.',
    schema: z.object({
      startRef: placeRef.nullable().describe("null keeps the user's current start point"),
      stops: z
        .array(
          z.object({
            placeRef,
            durationMinutes: z
              .number()
              .int()
              .min(0)
              .max(480)
              .nullable()
              .describe('Only when the user stated it, otherwise null'),
          }),
        )
        .min(1)
        .max(MAX_STOPS + 1)
        .describe('Every stop in travel order; the last one is the destination'),
      travelMode: TravelModeSchema.nullable().describe(
        'Only when the user said how they want to travel; "transit" means by bus. Otherwise null',
      ),
      departAtTime: clock
        .nullable()
        .describe('When the user wants to leave, as a clock time, HH:MM in 24-hour form'),
      departInMinutes: minutesFromNow
        .nullable()
        .describe('When the user wants to leave, as a duration from now, such as "in an hour"'),
      leaveNow: z
        .boolean()
        .describe('true only when the user wants to leave now instead of at currentDeparture'),
      day: z
        .enum(['today', 'tomorrow'])
        .nullable()
        .describe('Only when the user names the day of these times, otherwise null'),
      arriveByTime: clock
        .nullable()
        .describe('Arrival deadline as a clock time, HH:MM in 24-hour form'),
      arriveWithinMinutes: minutesFromNow
        .nullable()
        .describe('Arrival deadline given as a duration from now, such as "in 20 minutes"'),
      dropDeadline: z
        .boolean()
        .describe('true only when the user no longer wants the current deadline'),
      saveAs: z
        .object({ label, placeRef })
        .nullable()
        .describe('A place of this trip that the user just named, such as their home address'),
      unsupported: z
        .array(z.string().trim().min(1).max(120))
        .max(3)
        .describe('Parts of the request this plan does not take into account'),
    }),
  },
} as const;

type ToolName = keyof typeof TOOLS;
export type ParsedCall = {
  [Name in ToolName]: { name: Name; args: z.output<(typeof TOOLS)[Name]['schema']> };
}[ToolName];

export type SavePlaceArgs = Extract<ParsedCall, { name: 'save_place' }>['args'];
export type SearchPlacesArgs = Extract<ParsedCall, { name: 'search_places' }>['args'];
export type AnswerQuestionArgs = Extract<ParsedCall, { name: 'answer_question' }>['args'];
export type ProposeTripArgs = Extract<ParsedCall, { name: 'propose_trip' }>['args'];

/** Strict tool schemas reject some keywords, so limits are enforced by `parseToolCall` instead. */
const SERVER_CHECKED = [
  'minLength',
  'maxLength',
  'pattern',
  'minimum',
  'maximum',
  'minItems',
  'maxItems',
];

const toParameters = (schema: z.ZodType) => {
  const { $schema: _dialect, ...parameters } = z.toJSONSchema(schema, {
    override: ({ jsonSchema }) => {
      for (const keyword of SERVER_CHECKED) Reflect.deleteProperty(jsonSchema, keyword);
    },
  });
  return parameters;
};

export const PLANNER_TOOLS: ToolDefinition[] = Object.entries(TOOLS).map(
  ([name, { description, schema }]) => ({ name, description, parameters: toParameters(schema) }),
);

/** Returns the validated call, or a message that lets the model correct itself. */
export function parseToolCall(call: ToolCall): ParsedCall | { error: string } {
  if (!Object.hasOwn(TOOLS, call.name)) return { error: 'This tool does not exist.' };
  const name = call.name as ToolName;
  let json: unknown;
  try {
    json = JSON.parse(call.arguments);
  } catch {
    return { error: 'The arguments are not valid JSON.' };
  }
  const result = TOOLS[name].schema.safeParse(json);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    return { error: `Invalid arguments. ${problems.join('; ')}` };
  }
  // The schema was selected by name, a link TypeScript cannot follow through the lookup.
  return { name, args: result.data } as ParsedCall;
}
