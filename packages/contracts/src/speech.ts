import { z } from 'zod';

/** Formats that browsers record in. */
export const SPEECH_MEDIA_TYPES = ['audio/webm', 'audio/mp4'];

export const TranscriptSchema = z.object({
  /** Empty when no words were recognised. */
  text: z.string(),
  /** True when sample words replace the recording because no speech service is set up. */
  simulated: z.boolean(),
});

export type Transcript = z.infer<typeof TranscriptSchema>;
