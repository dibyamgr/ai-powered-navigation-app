import type {
  ModelInput,
  ModelProvider,
  ModelReply,
  ModelRequest,
} from '../ai/providers/model-provider';

export type Step = [tool: string, args: unknown][] | Error | 'hang';

/** Plays back fixed tool calls, so that tests can make the model behave badly on purpose. */
export class ScriptedModel implements ModelProvider {
  readonly model = 'scripted';
  readonly isSimulated = false;
  readonly requests: ModelRequest[] = [];

  constructor(private readonly steps: Step[]) {}

  respond(request: ModelRequest): Promise<ModelReply> {
    this.requests.push({ ...request, input: [...request.input] });
    const step = this.steps[this.requests.length - 1];
    if (step === 'hang') return new Promise(() => undefined);
    if (!step || step instanceof Error) {
      return Promise.reject(step ?? new Error('The script has no more steps'));
    }
    return Promise.resolve({
      calls: step.map(([name, args], index) => ({
        id: `call-${this.requests.length}-${index}`,
        name,
        arguments: typeof args === 'string' ? args : JSON.stringify(args),
      })),
      inputTokens: 100,
      outputTokens: 10,
    });
  }

  /** Results of the previous step's calls, as the model received them. */
  resultsBefore(step: number): string[] {
    const input: ModelInput[] = this.requests[step - 1]?.input ?? [];
    return input.flatMap((item) => (item.type === 'toolResult' ? [item.output] : []));
  }
}
