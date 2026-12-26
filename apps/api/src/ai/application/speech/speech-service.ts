import type { Transcript } from '@app/contracts';

import type { Recording, TranscriptionProvider } from '../../ports/transcription-provider';

const TIMEOUT_MS = 10_000;

export class SpeechService {
  constructor(private readonly provider: TranscriptionProvider) {}

  async transcribe(recording: Recording): Promise<Transcript> {
    const text = await this.provider.transcribe(recording, AbortSignal.timeout(TIMEOUT_MS));
    return { text, simulated: this.provider.isSimulated };
  }
}
