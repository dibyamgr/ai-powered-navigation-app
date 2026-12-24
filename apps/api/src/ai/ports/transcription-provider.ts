export interface Recording {
  audio: Buffer;
  mediaType: string;
}

/** Turns recorded speech into text. */
export interface TranscriptionProvider {
  readonly isSimulated: boolean;
  transcribe(recording: Recording, signal: AbortSignal): Promise<string>;
}
