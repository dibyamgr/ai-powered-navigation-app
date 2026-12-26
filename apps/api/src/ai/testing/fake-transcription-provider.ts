import type { TranscriptionProvider } from '../ports/transcription-provider';

/** Returns fixed words, for tests and for running without a key. */
export class FakeTranscriptionProvider implements TranscriptionProvider {
  readonly isSimulated = true;

  constructor(private readonly text = 'Coffee, then a pharmacy') {}

  transcribe(): Promise<string> {
    return Promise.resolve(this.text);
  }
}
