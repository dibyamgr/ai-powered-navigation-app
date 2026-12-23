import express, { Router } from 'express';

import { SPEECH_MEDIA_TYPES } from '@app/contracts';
import type { Transcript } from '@app/contracts';

import type { Authorize } from '../../modules/sessions/presentation/authorize';
import { AppError } from '../../platform/http/errors';
import type { TranscriptionProvider } from '../providers/transcription-provider';

const TIMEOUT_MS = 10_000;
/** Far more than the 30 seconds the web app records. */
const MAX_AUDIO_SIZE = '1mb';

/** The recording is held only for the length of the request and is never stored or logged. */
export function createSpeechRouter(speech: TranscriptionProvider, authorize: Authorize): Router {
  const router = Router();
  router.post(
    '/',
    async (req, _res, next) => {
      await authorize(req);
      next();
    },
    express.raw({ type: SPEECH_MEDIA_TYPES, limit: MAX_AUDIO_SIZE }),
    async (req, res) => {
      const audio: unknown = req.body;
      const mediaType = req.is(SPEECH_MEDIA_TYPES);
      if (!Buffer.isBuffer(audio) || audio.length === 0 || !mediaType) {
        throw new AppError(400, 'VALIDATION_FAILED', 'The recording could not be read.');
      }
      let text: string;
      try {
        text = await speech.transcribe({ audio, mediaType }, AbortSignal.timeout(TIMEOUT_MS));
      } catch (error) {
        req.log.warn({ err: error }, 'transcription failed');
        throw new AppError(
          503,
          'PROVIDER_UNAVAILABLE',
          'Your words could not be written down. Try again, or type your request.',
        );
      }
      const body: Transcript = { text, simulated: speech.isSimulated };
      res.json(body);
    },
  );
  return router;
}
