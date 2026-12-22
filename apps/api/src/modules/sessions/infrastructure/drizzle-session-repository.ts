import { and, eq, gt } from 'drizzle-orm';

import type { Database } from '../../../platform/db/client';
import { sessions, users } from '../../../platform/db/schema';
import type { SessionRepository, StoredSession } from '../application/session-repository';

export class DrizzleSessionRepository implements SessionRepository {
  constructor(private readonly db: Database) {}

  createWithUser(tokenHash: string, expiresAt: Date): Promise<StoredSession> {
    return this.db.transaction(async (tx) => {
      const [user] = await tx.insert(users).values({}).returning({ id: users.id });
      if (!user) throw new Error('User insert returned no row');
      await tx.insert(sessions).values({ userId: user.id, tokenHash, expiresAt });
      return { userId: user.id, expiresAt };
    });
  }

  async extend(tokenHash: string, now: Date, expiresAt: Date): Promise<StoredSession | undefined> {
    const [session] = await this.db
      .update(sessions)
      .set({ expiresAt })
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
      .returning({ userId: sessions.userId, expiresAt: sessions.expiresAt });
    return session;
  }

  async deleteUser(userId: string): Promise<void> {
    await this.db.delete(users).where(eq(users.id, userId));
  }
}
