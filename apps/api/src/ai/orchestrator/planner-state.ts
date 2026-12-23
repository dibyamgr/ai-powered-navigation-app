export type PlannerState =
  | 'understanding'
  | 'resolving'
  | 'validating'
  | 'planning'
  | 'clarifying'
  | 'confirming'
  | 'failed';

/** `clarifying`, `confirming` and `failed` end a turn. Saving is a separate user action. */
const TRANSITIONS: Record<PlannerState, readonly PlannerState[]> = {
  understanding: ['resolving', 'validating', 'clarifying', 'failed'],
  resolving: ['resolving', 'validating', 'clarifying', 'failed'],
  // A rejected proposal returns to the model, which can search again or correct it.
  validating: ['resolving', 'validating', 'planning', 'clarifying', 'failed'],
  planning: ['confirming', 'clarifying', 'failed'],
  clarifying: [],
  confirming: [],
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
