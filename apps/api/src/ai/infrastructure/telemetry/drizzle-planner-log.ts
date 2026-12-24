import type { Database } from '../../../platform/db/client';
import { evaluationEvents } from '../../../platform/db/schema';
import type { PlannerLog, PlannerLogEntry } from '../../ports/planner-log';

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
