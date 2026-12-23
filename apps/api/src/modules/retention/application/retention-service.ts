import type { Logger } from 'pino';

const DAY_MS = 24 * 60 * 60_000;

const TRIP_DAYS = 90;
const PLANNER_EVENT_DAYS = 30;
/** Long enough for any retry of a save request. */
const IDEMPOTENCY_KEY_DAYS = 1;

export interface RetentionLimits {
  /** Visitors whose last session ended before this can no longer reach their data. */
  sessionsEndedBefore: Date;
  tripsCreatedBefore: Date;
  plannerEventsCreatedBefore: Date;
  idempotencyKeysCreatedBefore: Date;
}

export type DeletedCounts = Record<'visitors' | 'trips' | 'plannerEvents' | 'keys', number>;

export interface RetentionRepository {
  deleteExpired(limits: RetentionLimits): Promise<DeletedCounts>;
}

export class RetentionService {
  constructor(
    private readonly repository: RetentionRepository,
    private readonly logger: Logger,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Removes expired data now and once a day. Returns a function that stops it. */
  start(): () => void {
    void this.run();
    const timer = setInterval(() => void this.run(), DAY_MS);
    timer.unref();
    return () => {
      clearInterval(timer);
    };
  }

  async run(): Promise<void> {
    const now = this.now();
    const daysAgo = (days: number) => new Date(now.getTime() - days * DAY_MS);
    try {
      const deleted = await this.repository.deleteExpired({
        sessionsEndedBefore: now,
        tripsCreatedBefore: daysAgo(TRIP_DAYS),
        plannerEventsCreatedBefore: daysAgo(PLANNER_EVENT_DAYS),
        idempotencyKeysCreatedBefore: daysAgo(IDEMPOTENCY_KEY_DAYS),
      });
      this.logger.info({ deleted }, 'expired data removed');
    } catch (error) {
      // The next run repeats the work, so the API keeps serving.
      this.logger.error({ err: error }, 'expired data not removed');
    }
  }
}
