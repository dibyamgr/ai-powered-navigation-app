import type { Logger } from 'pino';

import type { PlannerReply } from '@app/contracts';

import { ConversationStore } from '../ai/orchestrator/conversation';
import { PlannerService } from '../ai/orchestrator/planner-service';
import { LocalKnowledge } from '../ai/retrieval/local-knowledge';
import { LOCAL_NOTES } from '../ai/retrieval/local-notes';
import type { TextEmbedder } from '../ai/retrieval/text-embedder';
import type { ModelProvider } from '../ai/providers/model-provider';
import type { PlannerLogEntry } from '../ai/telemetry/planner-log';
import { RouteService } from '../modules/routing/application/route-service';
import { ScriptedModel } from '../testing/scripted-model';
import { EVALUATION_TIME, evaluationPlaces } from './cases';
import type { EvaluationCase } from './cases';
import { describeReply } from './expectations';

const TIME_LIMIT_MS = 10_000;

export interface CaseRun {
  id: string;
  /** Empty when every turn was as expected. */
  problems: string[];
  /** Replies in words, one per turn. */
  actual: string[];
  /** Whether it asked, or did not ask, as it should have. Undefined when both are acceptable. */
  isQuestionRight: boolean | undefined;
  turns: PlannerLogEntry[];
}

/** Runs one case through the real orchestrator, with invented places and a fixed clock. */
export async function runCase(
  item: EvaluationCase,
  model: ModelProvider,
  embedder: TextEmbedder,
  logger: Logger,
): Promise<CaseRun> {
  const maps = item.maps?.() ?? evaluationPlaces();
  const now = () => EVALUATION_TIME;
  const turns: PlannerLogEntry[] = [];
  const planner = new PlannerService({
    model: item.script ? new ScriptedModel(item.script) : model,
    maps,
    routes: new RouteService(maps, now),
    knowledge: new LocalKnowledge(item.notes ?? LOCAL_NOTES, embedder),
    conversations: new ConversationStore(),
    log: {
      record: (entry) => {
        turns.push(entry);
        return Promise.resolve();
      },
    },
    logger,
    timeoutMs: item.timeoutMs ?? TIME_LIMIT_MS,
    now,
  });

  const problems: string[] = [];
  const actual: string[] = [];
  let reply: PlannerReply | undefined;
  let isQuestionRight: boolean | undefined;
  for (const turn of item.turns) {
    reply = await planner.reply(
      'evaluation',
      {
        message: turn.say,
        origin: { source: 'manual', location: { lat: 47.5615, lng: -52.7126 } },
        near: { lat: 47.5615, lng: -52.7126 },
        stops: [],
        timeZone: 'America/St_Johns',
        conversationId: reply?.conversationId,
        ...turn.request,
      },
      crypto.randomUUID(),
    );
    if (actual.length === 0 && item.needsQuestion !== undefined) {
      isQuestionRight = (reply.type === 'question') === item.needsQuestion;
    }
    actual.push(describeReply(reply));
    problems.push(...turn.expect(reply));
    // Later turns assume the earlier ones went as planned.
    if (problems.length > 0) break;
  }
  return { id: item.id, problems, actual, isQuestionRight, turns };
}
