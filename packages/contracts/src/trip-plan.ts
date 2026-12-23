import { z } from 'zod';

import { LatLngSchema } from './geo';
import { PlaceSchema } from './place';

export const MAX_STOPS = 8;

export const StopCategorySchema = z.enum([
  'fuel',
  'charging',
  'pharmacy',
  'coffee',
  'food',
  'grocery',
  'parking',
  'other',
]);

/** Typical visit lengths, used until the user gives one. */
export const DEFAULT_VISIT_MINUTES: Record<z.infer<typeof StopCategorySchema>, number> = {
  fuel: 5,
  charging: 30,
  pharmacy: 10,
  coffee: 10,
  food: 40,
  grocery: 25,
  parking: 5,
  other: 15,
};

export const OriginSchema = z.object({
  location: LatLngSchema,
  source: z.enum(['device', 'manual']),
  label: z.string().min(1).max(200),
});

export const PlannedStopSchema = z.object({
  id: z.uuid(),
  place: PlaceSchema,
  category: StopCategorySchema,
  durationMinutes: z.number().int().min(0).max(480),
});

/** `must` makes a plan infeasible when violated; `prefer` only affects ranking. */
export const ConstraintStrengthSchema = z.enum(['must', 'prefer']);

const strength = { strength: ConstraintStrengthSchema };

export const TripConstraintSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('arrive_by'), ...strength, at: z.iso.datetime({ offset: true }) }),
  z.object({
    type: z.literal('stop_before'),
    ...strength,
    firstStopId: z.uuid(),
    thenStopId: z.uuid(),
  }),
  z.object({
    type: z.literal('max_detour'),
    ...strength,
    minutes: z.number().int().positive().max(600),
  }),
  z.object({ type: z.literal('open_on_arrival'), ...strength, stopId: z.uuid() }),
  z.object({ type: z.literal('accessible_parking'), ...strength, stopId: z.uuid() }),
]);

export const TripPlanSchema = z
  .object({
    origin: OriginSchema,
    stops: z.array(PlannedStopSchema).max(MAX_STOPS),
    destination: PlaceSchema,
    constraints: z.array(TripConstraintSchema).max(20),
  })
  .superRefine((plan, ctx) => {
    const ids = new Set(plan.stops.map((stop) => stop.id));
    if (ids.size !== plan.stops.length) {
      ctx.addIssue({ code: 'custom', path: ['stops'], message: 'Stop IDs must be unique' });
    }

    plan.constraints.forEach((constraint, index) => {
      const path = ['constraints', index];
      for (const id of referencedStopIds(constraint)) {
        if (!ids.has(id)) {
          ctx.addIssue({ code: 'custom', path, message: 'Constraint refers to an unknown stop' });
        }
      }
      if (constraint.type === 'stop_before' && constraint.firstStopId === constraint.thenStopId) {
        ctx.addIssue({ code: 'custom', path, message: 'A stop cannot precede itself' });
      }
    });
  });

function referencedStopIds(constraint: TripConstraint): string[] {
  switch (constraint.type) {
    case 'stop_before':
      return [constraint.firstStopId, constraint.thenStopId];
    case 'open_on_arrival':
    case 'accessible_parking':
      return [constraint.stopId];
    case 'arrive_by':
    case 'max_detour':
      return [];
  }
}

export type StopCategory = z.infer<typeof StopCategorySchema>;
export type Origin = z.infer<typeof OriginSchema>;
export type PlannedStop = z.infer<typeof PlannedStopSchema>;
export type TripConstraint = z.infer<typeof TripConstraintSchema>;
export type TripPlan = z.infer<typeof TripPlanSchema>;
