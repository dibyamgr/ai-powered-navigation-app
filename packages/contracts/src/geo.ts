import { z } from 'zod';

/** WGS84 coordinate. Range checks reject malformed or fabricated values at every boundary. */
export const LatLngSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export type LatLng = z.infer<typeof LatLngSchema>;
