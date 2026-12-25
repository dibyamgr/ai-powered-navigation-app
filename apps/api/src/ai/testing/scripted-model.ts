import type { ModelInput, ModelProvider, ModelReply, ModelRequest } from '../ports/model-provider';

export type Step = [tool: string, args: unknown][] | Error | 'hang';

/** A complete `propose_trip` call, so that a test names only what matters to it. */
export const proposeTrip = (refs: string[], options: object = {}): [string, object] => [
  'propose_trip',
  {
    startRef: null,
    stops: refs.map((placeRef) => ({ placeRef, durationMinutes: null })),
    travelMode: null,
    departAtTime: null,
    departInMinutes: null,
    leaveNow: false,
    day: null,
    arriveByTime: null,
    arriveWithinMinutes: null,
    dropDeadline: false,
    saveAs: null,
    unsupported: [],
    ...options,
  },
];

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
