import { and, eq, gte, lt, notExists } from 'drizzle-orm';

import type { Database } from '../../../platform/db/client';
import {
  evaluationEvents,
  idempotencyKeys,
  sessions,
  trips,
  users,
} from '../../../platform/db/schema';
import type {
  DeletedCounts,
  RetentionLimits,
  RetentionRepository,
} from '../application/retention-service';

export class DrizzleRetentionRepository implements RetentionRepository {
  constructor(private readonly db: Database) {}

  deleteExpired(limits: RetentionLimits): Promise<DeletedCounts> {
    return this.db.transaction(async (tx) => {
      const activeSession = tx
        .select({ id: sessions.id })
        .from(sessions)
        .where(
          and(eq(sessions.userId, users.id), gte(sessions.expiresAt, limits.sessionsEndedBefore)),
        );
      // Deleting a visitor also deletes everything that belongs to them. A visitor and their
      // first session are created together, so one without a session is never merely new.
      const visitors = await tx
        .delete(users)
        .where(notExists(activeSession))
        .returning({ id: users.id });
      const oldTrips = await tx
        .delete(trips)
        .where(lt(trips.createdAt, limits.tripsCreatedBefore))
        .returning({ id: trips.id });
      const events = await tx
        .delete(evaluationEvents)
        .where(lt(evaluationEvents.createdAt, limits.plannerEventsCreatedBefore))
        .returning({ id: evaluationEvents.id });
      const keys = await tx
        .delete(idempotencyKeys)
        .where(lt(idempotencyKeys.createdAt, limits.idempotencyKeysCreatedBefore))
        .returning({ key: idempotencyKeys.key });
      return {
        visitors: visitors.length,
        trips: oldTrips.length,
        plannerEvents: events.length,
        keys: keys.length,
      };
    });
  }
}
