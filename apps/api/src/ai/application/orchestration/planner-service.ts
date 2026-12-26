import type { Logger } from 'pino';

import type { PlannerReply, PlannerRequest } from '@app/contracts';

import type { NoteService } from '../../../modules/notes/application/note-service';
import { MappingProviderError } from '../../../modules/places/application/mapping-provider';
import type { MappingProvider } from '../../../modules/places/application/mapping-provider';
import type { SavedPlaceService } from '../../../modules/saved-places/application/saved-place-service';
import type { RouteService } from '../../../modules/routing/application/route-service';
import { AppError } from '../../../platform/http/errors';
import type { ModelProvider } from '../../ports/model-provider';
import type { PlannerLog, PlannerLogEntry } from '../../ports/planner-log';
import { KnowledgeError } from '../../ports/text-embedder';
import { PLANNER_PROMPT_VERSION } from '../../prompts/planner-prompt';
import type { LocalKnowledge } from '../retrieval/local-knowledge';
import { ownPassages } from '../retrieval/own-notes';
import type { ConversationStore } from './conversation';
import { PlanningTurn } from './planning-turn';
import type { TurnOutcome } from './planning-turn';
import { describeControlChange } from './trip-settings';

const MANUAL = 'You can still search for places and plan the trip yourself.';

class DeadlineError extends Error {
  readonly reason = 'The planner ran out of time';
}

export interface PlannerDependencies {
  model: ModelProvider;
  maps: MappingProvider;
  routes: RouteService;
  knowledge: LocalKnowledge;
  notes: Pick<NoteService, 'read'>;
  savedPlaces: Pick<SavedPlaceService, 'references'>;
  conversations: ConversationStore;
  log: PlannerLog;
  logger: Logger;
  /** Limit for the whole turn, covering every model and map call. */
  timeoutMs: number;
  now?: () => Date;
}

export class PlannerService {
  constructor(private readonly deps: PlannerDependencies) {}

  async reply(userId: string, request: PlannerRequest, traceId: string): Promise<PlannerReply> {
    const { model, maps, routes, knowledge, conversations, timeoutMs, logger } = this.deps;
    const now = this.deps.now?.() ?? new Date();
    const startedAt = performance.now();
    const signal = AbortSignal.timeout(timeoutMs);
    const conversation = conversations.open(userId, request.conversationId);
    const { departAt, arriveBy, mode, timeZone } = request;
    const settings = { departAt, arriveBy, mode };
    const change =
      conversation.settings && describeControlChange(conversation.settings, settings, timeZone);
    if (change) conversation.addMessage('user', change);
    conversation.settings = settings;
    conversation.addMessage('user', request.message);
    const [notes, savedPlaces] = await Promise.all([
      this.deps.notes.read(userId),
      this.deps.savedPlaces.references(userId),
    ]);
    const turn = new PlanningTurn(
      { model, maps, routes, knowledge },
      { ownNotes: ownPassages(notes, timeZone), savedPlaces },
      conversation,
      request,
      signal,
      now,
    );

    let outcome: TurnOutcome;
    try {
      outcome = await beforeDeadline(turn.run(), signal);
    } catch (error) {
      // For example a listed place that no longer exists, which the user has to fix.
      if (error instanceof AppError && !(error instanceof MappingProviderError)) throw error;
      logger.warn({ err: error, traceId }, 'planner turn failed');
      turn.states.moveTo('failed');
      outcome = { type: 'unavailable', text: explain(error), places: turn.foundPlaces };
    }
    conversation.addMessage('assistant', summarize(outcome));

    await this.record({
      userId,
      traceId,
      promptVersion: PLANNER_PROMPT_VERSION,
      model: model.model,
      latencyMs: Math.round(performance.now() - startedAt),
      outcome: outcome.type,
      states: [...turn.states.history],
      ...turn.metrics,
    });
    return { ...outcome, conversationId: conversation.id };
  }

  /** Losing a metric must not cost the user their answer. */
  private async record(entry: PlannerLogEntry): Promise<void> {
    try {
      await this.deps.log.record(entry);
    } catch (error) {
      this.deps.logger.error({ err: error, traceId: entry.traceId }, 'planner turn not recorded');
    }
  }
}

function beforeDeadline<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    signal.addEventListener(
      'abort',
      () => {
        reject(new DeadlineError());
      },
      { once: true },
    );
    work.then(resolve, reject);
  });
}

function explain(error: unknown): string {
  if (error instanceof MappingProviderError) return `${error.message} ${MANUAL}`;
  if (error instanceof KnowledgeError) return `${error.message} ${MANUAL}`;
  if (error instanceof DeadlineError) return `Planning took too long. ${MANUAL}`;
  return `The assistant could not plan this trip. ${MANUAL}`;
}

/** Context for the next turn, without any times or distances the model could repeat. */
function summarize(outcome: TurnOutcome): string {
  switch (outcome.type) {
    case 'question':
      return outcome.text;
    case 'proposal':
      return `Proposed: ${outcome.route.stops.map(({ place }) => place.name).join(', then ')}.`;
    case 'answer':
      return outcome.status === 'answered'
        ? `Answered from notes: ${outcome.notes.map(({ title }) => title).join(', ')}.`
        : 'No current note answers the question.';
    case 'savePlace':
      return `Offered to save ${outcome.suggestion.place.name} as ${outcome.suggestion.label}.`;
    case 'unavailable':
      return 'Planning failed.';
  }
}
