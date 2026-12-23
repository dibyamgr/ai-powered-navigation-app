export interface Recording {
  audio: Buffer;
  mediaType: string;
}

/** Turns recorded speech into text. */
export interface TranscriptionProvider {
  readonly isSimulated: boolean;
  transcribe(recording: Recording, signal: AbortSignal): Promise<string>;
}

/** Returns fixed words, for tests and for running without a key. */
export class FakeTranscriptionProvider implements TranscriptionProvider {
  readonly isSimulated = true;

  constructor(private readonly text = 'Coffee, then a pharmacy') {}

  transcribe(): Promise<string> {
    return Promise.resolve(this.text);
  }
}
