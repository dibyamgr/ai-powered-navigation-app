export type PlannerState =
  | 'understanding'
  | 'resolving'
  | 'retrieving'
  | 'validating'
  | 'planning'
  | 'clarifying'
  | 'confirming'
  | 'answering'
  | 'failed';

/** `clarifying`, `confirming`, `answering` and `failed` end a turn. Saving is a separate user action. */
const TRANSITIONS: Record<PlannerState, readonly PlannerState[]> = {
  understanding: ['resolving', 'retrieving', 'validating', 'clarifying', 'failed'],
  resolving: ['resolving', 'retrieving', 'validating', 'clarifying', 'failed'],
  retrieving: ['resolving', 'retrieving', 'validating', 'clarifying', 'answering', 'failed'],
  // A rejected proposal returns to the model, which can search again or correct it.
  validating: [
    'resolving',
    'retrieving',
    'validating',
    'planning',
    'clarifying',
    'confirming',
    'failed',
  ],
  planning: ['confirming', 'clarifying', 'failed'],
  clarifying: [],
  confirming: [],
  answering: [],
  failed: [],
};

export class PlannerStateMachine {
  private readonly visited: PlannerState[] = ['understanding'];

  get history(): readonly PlannerState[] {
    return this.visited;
  }

  moveTo(next: PlannerState): void {
    const current = this.visited.at(-1) ?? 'understanding';
    if (!TRANSITIONS[current].includes(next)) {
      throw new Error(`Planner cannot move from ${current} to ${next}`);
    }
    this.visited.push(next);
  }
}
