import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { PlannerReply, RoutePlan } from '@app/contracts';

import type { useAssistant } from '../assistant/use-assistant';
import * as recorder from './recorder';
import { useVoice } from './use-voice';

const NOW = '2026-12-22T12:00:00.000Z';
const route: RoutePlan = {
  source: 'fake',
  mode: 'drive',
  origin: { location: { lat: 47, lng: -52 } },
  stops: [],
  legs: [],
  path: [],
  departAt: NOW,
  departure: 'now',
  distanceMeters: 0,
  travelSeconds: 0,
  totalSeconds: 0,
};
const conversationId = '3f1c2f0e-6f0b-4c53-9a55-0d6f3b0c1a01';
const proposal: PlannerReply = {
  type: 'proposal',
  route,
  unsupported: [],
  simulated: false,
  conversationId,
};

const speak = vi.fn<(utterance: { text: string; onend?: () => void }) => void>();
const cancelSpeech = vi.fn();
const onAccept = vi.fn();
const cancelRecording = vi.fn();
let audio: Promise<Blob | undefined>;

const onSavePlace = vi.fn();
const createAssistant = (reply?: PlannerReply) => ({
  text: '',
  setText: vi.fn(),
  reply,
  send: vi.fn<ReturnType<typeof useAssistant>['send']>(),
  dismiss: vi.fn(),
  reset: vi.fn(),
  error: null,
  isPending: false,
  isChanging: false,
  settings: { timing: {}, mode: 'drive' as const },
  changeSettings: vi.fn(),
});
const listen = async (words: string, reply?: PlannerReply) => {
  vi.mocked(fetch).mockResolvedValue(Response.json({ text: words, simulated: false }));
  const assistant = createAssistant(reply);
  const view = renderHook(() => useVoice({ assistant, onAccept, onSavePlace }));
  await act(async () => {
    view.result.current.listen();
    await audio;
  });
  return { assistant, ...view };
};

beforeEach(() => {
  audio = Promise.resolve(new Blob(['sound'], { type: 'audio/webm' }));
  vi.spyOn(recorder, 'startRecording').mockImplementation(() =>
    Promise.resolve({ audio, finish: vi.fn(), cancel: cancelRecording }),
  );
  vi.stubGlobal('fetch', vi.fn<typeof fetch>());
  vi.stubGlobal('speechSynthesis', { speak, cancel: cancelSpeech });
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(readonly text: string) {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  speak.mockReset();
  cancelSpeech.mockReset();
  onAccept.mockReset();
  cancelRecording.mockReset();
});

it('sends spoken words to the planner, reads the reply aloud, and can be interrupted', async () => {
  const { assistant, result } = await listen('Get gas');
  await waitFor(() => {
    expect(assistant.send).toHaveBeenCalledWith('Get gas', undefined, expect.any(Function));
  });
  act(() => assistant.send.mock.calls[0]?.[2]?.(proposal));
  expect(result.current.status).toBe('speaking');
  expect(speak.mock.calls[0]?.[0].text).toMatch(/Your trip is ready/);

  cancelSpeech.mockReset();
  audio = new Promise(() => undefined);
  await act(async () => {
    result.current.listen();
    await Promise.resolve();
  });
  expect(cancelSpeech).toHaveBeenCalled();
  expect(result.current.status).toBe('listening');
});

it('accepts a proposal only after a plain yes', async () => {
  const agreed = await listen('Yes.', proposal);
  await waitFor(() => {
    expect(onAccept).toHaveBeenCalledWith(route);
  });
  expect(agreed.assistant.send).not.toHaveBeenCalled();

  onAccept.mockReset();
  const changed = await listen('Yes, but skip the coffee', proposal);
  await waitFor(() => {
    expect(changed.assistant.send).toHaveBeenCalled();
  });
  expect(onAccept).not.toHaveBeenCalled();
});

it('explains a refused microphone', async () => {
  vi.mocked(recorder.startRecording).mockRejectedValue(new DOMException('', 'NotAllowedError'));
  const { result } = await listen('');
  expect(result.current.notice).toMatch(/Microphone access is off/);
  expect(result.current.status).toBe('idle');
});

it('sends nothing when the recording was cancelled or held no words', async () => {
  audio = Promise.resolve(undefined);
  await listen('ignored');
  expect(fetch).not.toHaveBeenCalled();

  audio = Promise.resolve(new Blob(['sound']));
  const { assistant, result } = await listen('');
  await waitFor(() => {
    expect(result.current.notice).toMatch(/No words were heard/);
  });
  expect(assistant.send).not.toHaveBeenCalled();
});

it('releases the microphone when the panel closes', async () => {
  audio = new Promise(() => undefined);
  vi.mocked(fetch).mockResolvedValue(Response.json({}));
  const assistant = createAssistant();
  const { result, unmount } = renderHook(() => useVoice({ assistant, onAccept, onSavePlace }));
  await act(async () => {
    result.current.listen();
    await Promise.resolve();
  });
  unmount();
  expect(cancelRecording).toHaveBeenCalled();
});
