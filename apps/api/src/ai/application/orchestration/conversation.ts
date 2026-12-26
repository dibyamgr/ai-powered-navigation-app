import type { Place, StopCategory } from '@app/contracts';

import type { ProposeTripArgs } from '../../schemas/planner-tools';
import type { TripSettings } from './trip-settings';

const TTL_MS = 30 * 60_000;
const MAX_CONVERSATIONS = 1_000;
const MAX_MESSAGES = 8;

export interface KnownPlace {
  ref: string;
  place: Place;
  category: StopCategory;
}

export interface Ambiguity {
  query: string;
  candidates: KnownPlace[];
}

export interface ConversationMessage {
  role: 'user' | 'assistant';
  text: string;
}

/** Everything the planner may refer to. Only the mapping provider's places can enter it. */
export class Conversation {
  readonly id = crypto.randomUUID();
  /** Options of the question that the user is currently answering. */
  openQuestion: Ambiguity | undefined;
  /** Times and way of travelling that the last turn ended with. */
  settings: TripSettings | undefined;
  /** The trip last worked out, for planning it again at another time or in another way. */
  draft: ProposeTripArgs | undefined;
  private readonly known: KnownPlace[] = [];
  private readonly ambiguities: Ambiguity[] = [];
  private readonly settled = new Set<string>();
  private log: ConversationMessage[] = [];

  constructor(readonly userId: string) {}

  get messages(): readonly ConversationMessage[] {
    return this.log;
  }

  get places(): readonly KnownPlace[] {
    return this.known;
  }

  addMessage(role: ConversationMessage['role'], text: string): void {
    this.log = [...this.log, { role, text }].slice(-MAX_MESSAGES);
  }

  remember(place: Place, category: StopCategory): KnownPlace {
    const existing = this.findByPlaceId(place.placeId);
    if (existing) return existing;
    const added = { ref: `p${this.known.length + 1}`, place, category };
    this.known.push(added);
    return added;
  }

  find(ref: string): KnownPlace | undefined {
    return this.known.find((item) => item.ref === ref);
  }

  findByPlaceId(placeId: string): KnownPlace | undefined {
    return this.known.find((item) => item.place.placeId === placeId);
  }

  addAmbiguity(ambiguity: Ambiguity): void {
    this.ambiguities.push(ambiguity);
  }

  settle({ ref }: KnownPlace): void {
    this.settled.add(ref);
  }

  isSettled({ ref }: KnownPlace): boolean {
    return this.settled.has(ref);
  }

  /** The question to ask before this place may be used, if there is one. */
  requiredChoice(known: KnownPlace): Ambiguity | undefined {
    if (this.isSettled(known)) return undefined;
    return this.ambiguities.findLast(({ candidates }) => candidates.includes(known));
  }
}

/**
 * Held in memory only, because messages are private and provider terms do not allow place
 * details to be stored. A restart or a second instance therefore starts a new conversation.
 */
export class ConversationStore {
  private readonly items = new Map<string, { conversation: Conversation; expiresAt: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  /** Returns a new conversation when the ID is unknown, expired or belongs to someone else. */
  open(userId: string, id: string | undefined): Conversation {
    this.removeExpired();
    const found = id === undefined ? undefined : this.items.get(id)?.conversation;
    const conversation = found?.userId === userId ? found : new Conversation(userId);
    // Re-inserting keeps the map ordered by last use.
    this.items.delete(conversation.id);
    this.items.set(conversation.id, { conversation, expiresAt: this.now() + TTL_MS });
    return conversation;
  }

  private removeExpired(): void {
    for (const [id, { expiresAt }] of this.items) {
      if (expiresAt > this.now() && this.items.size < MAX_CONVERSATIONS) return;
      this.items.delete(id);
    }
  }
}
