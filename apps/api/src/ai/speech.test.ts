import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { TranscriptSchema } from '@app/contracts';

import { createTestApi } from '../testing/test-api';
import { SpeechService } from './application/speech/speech-service';
import { ModelProviderError } from './ports/model-provider';
import type { TranscriptionProvider } from './ports/transcription-provider';

const api = createTestApi();
const transcribe = vi.fn<TranscriptionProvider['transcribe']>();
const speech = new SpeechService({ isSimulated: false, transcribe });
let cookie: string;

beforeAll(api.migrate);
beforeEach(async () => {
  await api.reset();
  transcribe.mockReset().mockResolvedValue('Take me to Breakwater Museum');
  ({ cookie } = await api.startSession());
});
afterAll(api.close);

const send = (type = 'audio/webm;codecs=opus', audio = Buffer.from('sound')) =>
  request(api.buildApp({ speech }))
    .post('/api/speech')
    .set('Cookie', cookie)
    .set('Content-Type', type)
    .send(audio);

it('returns the words and keeps them out of the logs', async () => {
  const response = await send().expect(200);
  expect(TranscriptSchema.parse(response.body)).toEqual({
    text: 'Take me to Breakwater Museum',
    simulated: false,
  });
  expect(transcribe.mock.calls[0]?.[0]).toEqual({
    audio: Buffer.from('sound'),
    mediaType: 'audio/webm',
  });
  expect(api.logs()).not.toContain('Breakwater');
});

it.each([
  ['another file type', 'text/html', Buffer.from('<p>'), 400],
  ['an empty recording', 'audio/webm', Buffer.alloc(0), 400],
  ['a very large recording', 'audio/webm', Buffer.alloc(1_100_000), 413],
])('refuses %s without contacting the speech service', async (_case, type, audio, status) => {
  await send(type, audio).expect(status);
  expect(transcribe).not.toHaveBeenCalled();
});

it('requires a session and limits requests', async () => {
  const app = api.buildApp({ speech, speechRequestsPerMinute: 1 });
  const post = () =>
    request(app).post('/api/speech').set('Content-Type', 'audio/webm').send(Buffer.from('sound'));
  await post().expect(401);
  await post().expect(429);
  expect(transcribe).not.toHaveBeenCalled();
});

it('suggests typing when the speech service fails', async () => {
  transcribe.mockRejectedValue(new ModelProviderError('Transcription: status 500'));
  const response = await send().expect(503);
  expect(response.body).toMatchObject({ error: { code: 'PROVIDER_UNAVAILABLE' } });
  expect(JSON.stringify(response.body)).toContain('type your request');
});
