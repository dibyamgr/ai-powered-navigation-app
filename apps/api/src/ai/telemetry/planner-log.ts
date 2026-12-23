import type { Database } from '../../platform/db/client';
import { evaluationEvents } from '../../platform/db/schema';
import type { PlannerState } from '../orchestrator/planner-state';
import type { TurnMetrics } from '../orchestrator/planning-turn';

export interface PlannerLogEntry extends TurnMetrics {
  userId: string;
  traceId: string;
  promptVersion: string;
  model: string;
  latencyMs: number;
  outcome: string;
  states: PlannerState[];
}

/** Records how a turn went, never what the user wrote or which places were involved. */
export interface PlannerLog {
  record(entry: PlannerLogEntry): Promise<void>;
}

export class DrizzlePlannerLog implements PlannerLog {
  constructor(private readonly db: Database) {}

  async record(entry: PlannerLogEntry): Promise<void> {
    const { states, rounds, toolCalls, rejectedCalls, mapFailures, ...columns } = entry;
    await this.db.insert(evaluationEvents).values({
      ...columns,
      eventType: 'planner_turn',
      metadata: { states, rounds, toolCalls, rejectedCalls, mapFailures },
    });
  }
}
