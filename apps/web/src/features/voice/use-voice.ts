import { useEffect, useRef, useState } from 'react';

import { TranscriptSchema } from '@app/contracts';
import type { PlaceSuggestion, RoutePlan } from '@app/contracts';

import { apiRequest } from '../../lib/api-client';
import type { useAssistant } from '../assistant/use-assistant';
import { canRecord, startRecording } from './recorder';
import type { Recorder } from './recorder';
import { readChoice, readDecision, toSpeech } from './spoken-words';

const MAX_MESSAGE_LENGTH = 500;

export type VoiceStatus = 'idle' | 'starting' | 'listening' | 'transcribing' | 'speaking';

interface VoiceOptions {
  assistant: ReturnType<typeof useAssistant>;
  onAccept: (route: RoutePlan) => void;
  onSavePlace: (suggestion: PlaceSuggestion) => void;
}

/**
 * Spoken conversation with the assistant. Words go through the same planner as typed text, and
 * replies are read aloud only when the request was spoken.
 */
export function useVoice({ assistant, onAccept, onSavePlace }: VoiceOptions) {
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [notice, setNotice] = useState<string>();
  const [isSimulated, setIsSimulated] = useState(false);
  const recorder = useRef<Recorder>(undefined);
  const isMounted = useRef(true);
  /** Element that shows the loudness, updated without rendering. */
  const meter = useRef<HTMLSpanElement>(null);

  // Transcription takes a moment, so the answer is matched with what is on screen by then.
  const latest = useRef({ assistant, onAccept, onSavePlace });
  useEffect(() => {
    latest.current = { assistant, onAccept, onSavePlace };
  });
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      recorder.current?.cancel();
      stopSpeech();
    };
  }, []);

  /** The panel can close while a recording or a reply is on its way. */
  const isClosed = () => !isMounted.current;

  const say = (text: string) => {
    if (isClosed() || !('speechSynthesis' in window)) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en';
    const finish = () => {
      setStatus((current) => (current === 'speaking' ? 'idle' : current));
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    setStatus('speaking');
    window.speechSynthesis.speak(utterance);
  };

  const handle = (words: string) => {
    const { assistant, onAccept, onSavePlace } = latest.current;
    const { reply, send, setText, dismiss, isChanging } = assistant;
    // While the trip is planned again, "yes" could accept the times it had before.
    if (isChanging) {
      setText(words);
      setNotice('I was still updating the trip. Say that again, or press Send.');
      return;
    }
    if (reply?.type === 'proposal' || reply?.type === 'savePlace') {
      const decision = readDecision(words);
      if (decision === 'yes') {
        if (reply.type === 'proposal') onAccept(reply.route);
        else onSavePlace(reply.suggestion);
        say(reply.type === 'proposal' ? 'Done. Your trip is set.' : 'Okay, saving it.');
        return;
      }
      if (decision === 'no') {
        dismiss();
        say('Okay. Nothing was changed.');
        return;
      }
    }
    const choice = reply?.type === 'question' ? readChoice(words, reply.options) : undefined;
    setText(words);
    if (words.length > MAX_MESSAGE_LENGTH) {
      setNotice('That was a little long. Shorten the text, then send it.');
      return;
    }
    send(choice?.name ?? words, choice?.placeId, (received) => {
      say(toSpeech(received));
    });
  };

  const listen = async () => {
    // Pressing the microphone interrupts a spoken reply.
    stopSpeech();
    setNotice(undefined);
    setStatus('starting');
    try {
      const started = await startRecording((level) => {
        meter.current?.style.setProperty('--level', String(Math.min(1, level * 12)));
      });
      recorder.current = started;
      if (isClosed()) {
        started.cancel();
        return;
      }
      setStatus('listening');
      const audio = await started.audio;
      recorder.current = undefined;
      if (isClosed()) return;
      if (!audio) {
        setStatus('idle');
        return;
      }
      setStatus('transcribing');
      const { text, simulated } = await apiRequest('/api/speech', TranscriptSchema, {
        method: 'POST',
        body: audio,
      });
      if (isClosed()) return;
      setStatus('idle');
      setIsSimulated(simulated);
      if (text === '') setNotice('No words were heard. Try again, or type your request.');
      else handle(text);
    } catch (error) {
      setStatus('idle');
      setNotice(explain(error));
    }
  };

  return {
    isAvailable: canRecord(),
    status,
    notice,
    isSimulated,
    attachMeter: (element: HTMLSpanElement | null) => {
      meter.current = element;
    },
    listen: () => void listen(),
    finish: () => recorder.current?.finish(),
    cancel: () => recorder.current?.cancel(),
    stopSpeaking: () => {
      stopSpeech();
      setStatus('idle');
    },
  };
}

function stopSpeech() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

function explain(error: unknown): string {
  if (error instanceof DOMException) {
    return error.name === 'NotAllowedError'
      ? 'Microphone access is off. Allow it in your browser settings, or type your request.'
      : 'No microphone could be used. You can type your request.';
  }
  return error instanceof Error ? error.message : 'Voice is not working. You can type instead.';
}
