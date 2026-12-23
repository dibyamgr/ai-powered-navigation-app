export interface ToolDefinition {
  name: string;
  description: string;
  /** JSON Schema of the arguments. */
  parameters: Record<string, unknown>;
}

export interface ToolCall {
  id: string;
  name: string;
  /** Unparsed JSON written by the model. */
  arguments: string;
}

export type ModelInput =
  | { type: 'message'; role: 'user' | 'assistant'; text: string }
  | { type: 'toolCall'; call: ToolCall }
  | { type: 'toolResult'; callId: string; output: string };

export interface ModelRequest {
  instructions: string;
  input: ModelInput[];
  tools: ToolDefinition[];
}

export interface ModelReply {
  calls: ToolCall[];
  inputTokens: number;
  outputTokens: number;
}

/** A language model that answers only by calling the supplied tools. */
export interface ModelProvider {
  readonly model: string;
  readonly isSimulated: boolean;
  respond(request: ModelRequest, signal: AbortSignal): Promise<ModelReply>;
}

export class ModelProviderError extends Error {
  /** `reason` is logged, so it must not contain request or reply content. */
  constructor(readonly reason: string) {
    super('The model provider failed');
    this.name = 'ModelProviderError';
  }
}
