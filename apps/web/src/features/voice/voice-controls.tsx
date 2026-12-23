import { Mic, Square, Volume2 } from 'lucide-react';

import { Button } from '../../components/button';
import type { useVoice } from './use-voice';

/** Relative height of each bar, so that the meter looks like a voice. */
const BARS = [0.5, 0.8, 1, 0.7, 0.45];

interface VoiceProps {
  voice: ReturnType<typeof useVoice>;
}

export function VoiceButton({ voice, isDisabled }: VoiceProps & { isDisabled: boolean }) {
  if (!voice.isAvailable) return null;
  const isListening = voice.status === 'listening';
  const isBusy = voice.status === 'starting' || voice.status === 'transcribing';
  return (
    <Button
      variant="secondary"
      aria-label={isListening ? 'Finish speaking' : 'Speak'}
      className={`size-11 rounded-full! px-0! ${isListening ? 'bg-ai! text-white!' : ''}`}
      disabled={isDisabled || isBusy}
      onClick={isListening ? voice.finish : voice.listen}
    >
      {isListening ? (
        <Square aria-hidden size={16} fill="currentColor" />
      ) : (
        <Mic aria-hidden size={18} />
      )}
    </Button>
  );
}

const MESSAGES = {
  idle: undefined,
  starting: 'Starting the microphone…',
  listening: 'Listening… I stop when you pause.',
  transcribing: 'Writing down what you said…',
  speaking: 'Speaking',
};

export function VoiceStatus({ voice }: VoiceProps) {
  const { status, notice, isSimulated, attachMeter, cancel, stopSpeaking } = voice;
  const message = MESSAGES[status];
  return (
    <div className="space-y-2 empty:hidden">
      <div role="status" className="empty:hidden">
        {message && (
          <div className="bg-ai-soft text-ai flex min-h-12 items-center gap-3 rounded-2xl px-4 py-1 text-sm font-semibold">
            {status === 'listening' && (
              <span ref={attachMeter} aria-hidden className="flex h-6 items-center gap-0.5">
                {BARS.map((height, index) => (
                  <span
                    key={index}
                    className="bg-ai w-1 rounded-full transition-[height] duration-100"
                    style={{ height: `calc(4px + var(--level, 0) * ${height * 20}px)` }}
                  />
                ))}
              </span>
            )}
            {status === 'speaking' && <Volume2 aria-hidden size={18} />}
            <span className="flex-1">{message}</span>
            {status === 'listening' && (
              <Button variant="quiet" onClick={cancel}>
                Cancel
              </Button>
            )}
            {status === 'speaking' && (
              <Button variant="quiet" onClick={stopSpeaking}>
                Stop
              </Button>
            )}
          </div>
        )}
      </div>
      {notice && (
        <p role="alert" className="border-alert border-l-4 pl-3 text-sm">
          {notice}
        </p>
      )}
      {isSimulated && (
        <p className="text-sm">Offline demo: sample words are used in place of your recording.</p>
      )}
    </div>
  );
}
