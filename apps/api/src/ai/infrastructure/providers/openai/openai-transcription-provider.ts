import { z } from 'zod';

import { ModelProviderError } from '../../../ports/model-provider';
import type { Recording, TranscriptionProvider } from '../../../ports/transcription-provider';

const TRANSCRIPTIONS_URL = 'https://api.openai.com/v1/audio/transcriptions';
const MODEL = 'gpt-transcribe';

const ReplySchema = z.object({ text: z.string() });

export class OpenAiTranscriptionProvider implements TranscriptionProvider {
  readonly isSimulated = false;

  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async transcribe({ audio, mediaType }: Recording, signal: AbortSignal): Promise<string> {
    const form = new FormData();
    form.set('model', MODEL);
    // The planner works in English; without a hint, short answers are taken for other languages.
    form.append('languages[]', 'en');
    // The service recognises the format by the file extension.
    const extension = mediaType.split('/')[1] ?? 'webm';
    form.set('file', new Blob([new Uint8Array(audio)], { type: mediaType }), `speech.${extension}`);

    let reply: unknown;
    try {
      const response = await this.fetchFn(TRANSCRIPTIONS_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiKey}` },
        body: form,
        signal,
      });
      if (!response.ok) throw new ModelProviderError(`Transcription: status ${response.status}`);
      reply = await response.json();
    } catch (error) {
      if (error instanceof ModelProviderError) throw error;
      const name = error instanceof Error ? error.name : 'unknown error';
      throw new ModelProviderError(`Transcription: ${name}`);
    }
    const parsed = ReplySchema.safeParse(reply);
    if (!parsed.success) throw new ModelProviderError('Transcription: unexpected shape');
    return parsed.data.text.trim();
  }
}
