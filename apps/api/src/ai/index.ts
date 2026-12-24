/**
 * Public interface of the AI layer. Other code imports from here only. The adapters behind the
 * ports are chosen in the composition root, which imports them directly.
 */
export { ConversationStore } from './application/orchestration/conversation';
export { PlannerService } from './application/orchestration/planner-service';
export { LocalKnowledge } from './application/retrieval/local-knowledge';
export { SpeechService } from './application/speech/speech-service';
export type { LocalNote } from './ports/local-note';
export type { ModelProvider } from './ports/model-provider';
export type { PlannerLogEntry } from './ports/planner-log';
export type { TextEmbedder } from './ports/text-embedder';
export { createPlannerRouter } from './presentation/planner-router';
export { createSpeechRouter } from './presentation/speech-router';
export { PLANNER_PROMPT_VERSION } from './prompts/planner-prompt';
