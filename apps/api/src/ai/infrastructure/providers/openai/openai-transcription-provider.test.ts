import { expect, it, vi } from 'vitest';

import { OpenAiTranscriptionProvider } from './openai-transcription-provider';

const recording = { audio: Buffer.from('sound'), mediaType: 'audio/mp4' };
const signal = new AbortController().signal;
const setUp = (reply: Response | Error) => {
  const fetchFn = vi.fn<typeof fetch>();
  if (reply instanceof Error) fetchFn.mockRejectedValue(reply);
  else fetchFn.mockResolvedValue(reply);
  return { fetchFn, provider: new OpenAiTranscriptionProvider('secret-key', fetchFn) };
};

it('uploads the recording under a name that shows its format', async () => {
  const { fetchFn, provider } = setUp(Response.json({ text: ' Get gas. ', languages: [] }));
  expect(await provider.transcribe(recording, signal)).toBe('Get gas.');
  const file = (fetchFn.mock.calls[0]?.[1]?.body as FormData).get('file') as File;
  expect(file.name).toBe('speech.mp4');
  expect(await file.text()).toBe('sound');
});

it.each([
  ['a rejected key', new Response('secret-key', { status: 401 }), 'Transcription: status 401'],
  ['an unexpected shape', Response.json({ hello: 1 }), 'Transcription: unexpected shape'],
  ['a lost connection', new TypeError('secret-key'), 'Transcription: TypeError'],
])('reports %s without its content', async (_case, reply, reason) => {
  const { provider } = setUp(reply);
  await expect(provider.transcribe(recording, signal)).rejects.toMatchObject({ reason });
});
