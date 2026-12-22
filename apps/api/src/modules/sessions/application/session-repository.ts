export interface StoredSession {
  userId: string;
  expiresAt: Date;
}

export interface SessionRepository {
  /** Creates an anonymous user together with its first session. */
  createWithUser(tokenHash: string, expiresAt: Date): Promise<StoredSession>;
  /** Returns the session and extends its expiry, or undefined if unknown or expired. */
  extend(tokenHash: string, now: Date, expiresAt: Date): Promise<StoredSession | undefined>;
  /** Deletes the user and everything the user owns. */
  deleteUser(userId: string): Promise<void>;
}
