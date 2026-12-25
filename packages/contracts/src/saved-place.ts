import { z } from 'zod';

import { PlaceSchema } from './place';

export const MAX_SAVED_PLACES = 10;

/** The traveller's own word for a place, such as "Home". */
export const PlaceLabelSchema = z.string().trim().min(1).max(30);

/** A label that is already in use moves to the new place. */
export const SavePlaceRequestSchema = z.object({
  label: PlaceLabelSchema,
  placeId: PlaceSchema.shape.placeId,
});

export const SavedPlaceSchema = z.object({
  id: z.uuid(),
  label: PlaceLabelSchema,
  /** Looked up on every read. Absent when the map provider no longer knows the place. */
  place: PlaceSchema.optional(),
});

export const SavedPlaceListSchema = z.object({ places: z.array(SavedPlaceSchema) });

export type SavePlaceRequest = z.infer<typeof SavePlaceRequestSchema>;
export type SavedPlace = z.infer<typeof SavedPlaceSchema>;
export type SavedPlaceList = z.infer<typeof SavedPlaceListSchema>;
