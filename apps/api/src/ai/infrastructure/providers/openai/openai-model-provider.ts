import { setTimeout as delay } from 'node:timers/promises';

import { z } from 'zod';

import { ModelProviderError } from '../../../ports/model-provider';
import type {
  ModelInput,
  ModelProvider,
  ModelReply,
  ModelRequest,
} from '../../../ports/model-provider';

const RESPONSES_URL = 'https://api.openai.com/v1/responses';
const MAX_OUTPUT_TOKENS = 800;
const MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 250;

const FunctionCallSchema = z.object({
  type: z.literal('function_call'),
  call_id: z.string(),
  name: z.string(),
  arguments: z.string(),
});

const ResponseSchema = z.object({
  status: z.string(),
  output: z.array(z.union([FunctionCallSchema, z.object({ type: z.string() })])),
  usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }).nullish(),
});

export class OpenAiModelProvider implements ModelProvider {
  readonly isSimulated = false;

  constructor(
    private readonly apiKey: string,
    readonly model: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async respond(request: ModelRequest, signal: AbortSignal): Promise<ModelReply> {
    const result = ResponseSchema.safeParse(await this.send(toBody(this.model, request), signal));
    if (!result.success) throw new ModelProviderError('Reply has an unexpected shape');
    const { status, output, usage } = result.data;
    // A truncated reply can hold half a tool call, so it is never used.
    if (status !== 'completed') throw new ModelProviderError(`Reply ended as ${status}`);
    return {
      calls: output.flatMap((item) =>
        'call_id' in item ? [{ id: item.call_id, name: item.name, arguments: item.arguments }] : [],
      ),
      inputTokens: usage?.input_tokens ?? 0,
      outputTokens: usage?.output_tokens ?? 0,
    };
  }

  private async send(body: string, signal: AbortSignal): Promise<unknown> {
    let failure = 'no reply';
    for (let attempt = 1; attempt <= MAX_ATTEMPTS && !signal.aborted; attempt++) {
      try {
        if (attempt > 1) await delay(RETRY_DELAY_MS, undefined, { signal });
        const response = await this.fetchFn(RESPONSES_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`,
          },
          signal,
          body,
        });
        if (response.ok) return await response.json();
        failure = `status ${response.status}`;
        if (response.status < 500 && response.status !== 429) break;
      } catch (error) {
        failure = error instanceof Error ? error.name : 'unknown error';
      }
    }
    throw new ModelProviderError(`OpenAI request failed: ${failure}`);
  }
}

const toBody = (model: string, { instructions, input, tools }: ModelRequest) =>
  JSON.stringify({
    model,
    instructions,
    input: input.map(toItem),
    tools: tools.map((tool) => ({ type: 'function', strict: true, ...tool })),
    tool_choice: 'required',
    parallel_tool_calls: true,
    // Reasoning items would have to be replayed with each tool result and add seconds per step.
    reasoning: { effort: 'none' },
    max_output_tokens: MAX_OUTPUT_TOKENS,
    store: false,
  });

function toItem(item: ModelInput) {
  switch (item.type) {
    case 'message':
      return { role: item.role, content: item.text };
    case 'toolCall':
      return {
        type: 'function_call',
        call_id: item.call.id,
        name: item.call.name,
        arguments: item.call.arguments,
      };
    case 'toolResult':
      return { type: 'function_call_output', call_id: item.callId, output: item.output };
  }
}
