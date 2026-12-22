import { createHmac, randomBytes } from 'node:crypto';

import type { SessionRepository, StoredSession } from './session-repository';

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export class SessionService {
  constructor(
    private readonly repository: SessionRepository,
    private readonly secret: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async start(): Promise<StoredSession & { token: string }> {
    const token = randomBytes(32).toString('base64url');
    const session = await this.repository.createWithUser(this.hash(token), this.nextExpiry());
    return { ...session, token };
  }

  async authenticate(token: string | undefined): Promise<StoredSession | undefined> {
    if (!token || !TOKEN_PATTERN.test(token)) return undefined;
    return this.repository.extend(this.hash(token), this.now(), this.nextExpiry());
  }

  deleteAllData(userId: string): Promise<void> {
    return this.repository.deleteUser(userId);
  }

  private hash(token: string): string {
    return createHmac('sha256', this.secret).update(token).digest('hex');
  }

  private nextExpiry(): Date {
    return new Date(this.now().getTime() + SESSION_TTL_MS);
  }
}
