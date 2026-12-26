import { z } from 'zod';

import { LatLngSchema } from './geo';
import { PlaceSchema } from './place';
import { RouteOriginSchema, RoutePlanSchema, RouteRequestSchema, RouteStopSchema } from './route';
import { PlaceLabelSchema } from './saved-place';
import { MAX_STOPS } from './trip-plan';

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const PlannerRequestSchema = z.object({
  /** Continues an earlier exchange; an unknown or expired ID starts a new one. */
  conversationId: z.uuid().optional(),
  message: z.string().trim().min(1).max(500),
  /** Place picked from the options of the previous question. */
  chosenPlaceId: PlaceSchema.shape.placeId.optional(),
  origin: RouteOriginSchema.optional(),
  /** Map centre, used to rank places while no start point is set. */
  near: LatLngSchema.optional(),
  /** Stops currently shown to the user, so that "add a pharmacy" edits them. */
  stops: z.array(RouteStopSchema).max(MAX_STOPS + 1),
  departAt: RouteRequestSchema.shape.departAt,
  arriveBy: RouteRequestSchema.shape.arriveBy,
  mode: RouteRequestSchema.shape.mode,
  /**
   * The message only reports a change made with the time or travel controls. The trip last worked
   * out in the conversation is then planned again with these times and this mode, without the model.
   */
  isControlChange: z.boolean().optional(),
  /** Needed to understand times such as "by 4:30". */
  timeZone: z.string().max(64).refine(isTimeZone, 'Unknown time zone'),
});

const conversationId = z.uuid();

const TimingSchema = RouteRequestSchema.pick({ departAt: true, arriveBy: true });

/** Note that an answer relies on. */
export const NoteSchema = z.object({
  /** A reviewed local note, or one that the traveller added. */
  source: z.enum(['reviewed', 'own']),
  title: z.string(),
  /** Left out of an outdated note, so that it cannot be mistaken for current advice. */
  passage: z.string().optional(),
  publisher: z.string(),
  /** Absent for the traveller's own notes. */
  url: z.url({ protocol: /^https$/ }).optional(),
  asOf: z.iso.date(),
});

/** Something to remember, such as "Home". It is saved only when the user confirms it. */
export const PlaceSuggestionSchema = z.object({ label: PlaceLabelSchema, place: PlaceSchema });

export const PlannerReplySchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('question'),
    conversationId,
    text: z.string(),
    /** `start` and `time` can also be answered with the controls of the trip. */
    about: z.enum(['start', 'place', 'time', 'request']),
    options: z.array(PlaceSchema),
    /** Only for a question about `time`. */
    time: z
      .object({
        /** Way of travelling understood so far, which an answer must keep. */
        mode: RouteRequestSchema.shape.mode,
        /** Suggested answers. One without times means leaving now. */
        options: z.array(TimingSchema),
      })
      .optional(),
  }),
  z.object({
    type: z.literal('proposal'),
    conversationId,
    /** Computed by the server. Nothing changes until the user accepts it. */
    route: RoutePlanSchema,
    /** Parts of the request that the plan does not take into account. */
    unsupported: z.array(z.string()),
    savePlace: PlaceSuggestionSchema.optional(),
    /** True when the offline rule-based planner produced this instead of a model. */
    simulated: z.boolean(),
  }),
  z.object({
    type: z.literal('answer'),
    conversationId,
    /** `noEvidence` and `outdated` mean that the question was deliberately not answered. */
    status: z.enum(['answered', 'noEvidence', 'outdated']),
    text: z.string(),
    notes: z.array(NoteSchema),
    simulated: z.boolean(),
  }),
  z.object({
    type: z.literal('savePlace'),
    conversationId,
    suggestion: PlaceSuggestionSchema,
  }),
  z.object({
    type: z.literal('unavailable'),
    conversationId,
    text: z.string(),
    /** Places found before the failure, for use in manual planning. */
    places: z.array(PlaceSchema),
  }),
]);

export type PlannerRequest = z.infer<typeof PlannerRequestSchema>;
export type PlaceSuggestion = z.infer<typeof PlaceSuggestionSchema>;
export type Note = z.infer<typeof NoteSchema>;
export type PlannerReply = z.infer<typeof PlannerReplySchema>;
