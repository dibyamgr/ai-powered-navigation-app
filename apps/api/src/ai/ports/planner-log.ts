export interface TurnMetrics {
  rounds: number;
  toolCalls: string[];
  rejectedCalls: number;
  mapFailures: number;
  inputTokens: number;
  outputTokens: number;
}

export interface PlannerLogEntry extends TurnMetrics {
  userId: string;
  traceId: string;
  promptVersion: string;
  model: string;
  latencyMs: number;
  outcome: string;
  /** Planner states in the order in which they were reached. */
  states: string[];
}

/** Records how a turn went, never what the user wrote or which places were involved. */
export interface PlannerLog {
  record(entry: PlannerLogEntry): Promise<void>;
}
