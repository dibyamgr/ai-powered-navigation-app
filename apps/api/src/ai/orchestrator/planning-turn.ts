import type { PlannerReply, PlannerRequest, RoutePlan } from '@app/contracts';
import { DEFAULT_VISIT_MINUTES } from '@app/contracts';

import type { MappingProvider } from '../../modules/places/application/mapping-provider';
import { MappingProviderError } from '../../modules/places/application/mapping-provider';
import type { RouteService } from '../../modules/routing/application/route-service';
import { AppError } from '../../platform/http/errors';
import { CONTEXT_PREFIX, PLANNER_INSTRUCTIONS } from '../prompts/planner-prompt';
import type { FoundNote, LocalKnowledge } from '../retrieval/local-knowledge';
import type { ModelInput, ModelProvider, ToolCall } from '../providers/model-provider';
import { clockTime, nextOccurrence } from '../tools/deadline-time';
import { PLANNER_TOOLS, parseToolCall } from '../tools/planner-tools';
import type {
  AnswerQuestionArgs,
  ParsedCall,
  ProposeTripArgs,
  SearchPlacesArgs,
} from '../tools/planner-tools';
import type { Ambiguity, Conversation, KnownPlace } from './conversation';
import { abstain, toNote, unsupportedNumber } from './note-answers';
import { identifyPlace, matchAnswer } from './place-matching';
import { PlannerStateMachine } from './planner-state';

const MAX_ROUNDS = 5;
const MAX_SEARCHES = 6;
const MAX_MAP_FAILURES = 2;
const MAX_RESULTS = 5;
const MAX_NOTE_SEARCHES = 2;

type WithoutId<T> = T extends unknown ? Omit<T, 'conversationId'> : never;
export type TurnOutcome = WithoutId<PlannerReply>;

export interface TurnMetrics {
  rounds: number;
  toolCalls: string[];
  rejectedCalls: number;
  mapFailures: number;
  inputTokens: number;
  outputTokens: number;
}

/** The turn used up its rounds without reaching a question or a proposal. */
export class TurnLimitError extends Error {
  readonly reason = 'The planner reached its step limit';
}

/** One user message: a bounded loop between the model and the validated tools. */
export class PlanningTurn {
  readonly states = new PlannerStateMachine();
  readonly metrics: TurnMetrics = {
    rounds: 0,
    toolCalls: [],
    rejectedCalls: 0,
    mapFailures: 0,
    inputTokens: 0,
    outputTokens: 0,
  };
  private readonly found = new Set<KnownPlace>();
  private origin: RoutePlan['origin'] | undefined;
  private searches = 0;
  /** Notes found in this turn; a note's position gives its reference. */
  private readonly foundNotes: FoundNote[] = [];
  private noteSearches = 0;

  constructor(
    private readonly model: ModelProvider,
    private readonly maps: MappingProvider,
    private readonly routes: RouteService,
    private readonly knowledge: LocalKnowledge,
    private readonly conversation: Conversation,
    private readonly request: PlannerRequest,
    private readonly signal: AbortSignal,
    /** When the message was received; relative deadlines count from here. */
    private readonly now: Date,
  ) {}

  /** Places from this turn that are still useful if planning fails. */
  get foundPlaces() {
    return [...this.found].map(({ place }) => place);
  }

  async run(): Promise<TurnOutcome> {
    const input = await this.prepareInput();
    while (this.metrics.rounds < MAX_ROUNDS) {
      this.metrics.rounds += 1;
      const reply = await this.model.respond(
        { instructions: PLANNER_INSTRUCTIONS, input, tools: PLANNER_TOOLS },
        this.signal,
      );
      this.signal.throwIfAborted();
      this.metrics.inputTokens += reply.inputTokens;
      this.metrics.outputTokens += reply.outputTokens;

      const results = await this.execute(reply.calls);
      this.signal.throwIfAborted();
      if (!Array.isArray(results)) return results;
      reply.calls.forEach((call, index) => {
        input.push(
          { type: 'toolCall', call },
          { type: 'toolResult', callId: call.id, output: JSON.stringify(results[index]) },
        );
      });
    }
    throw new TurnLimitError();
  }

  private async prepareInput(): Promise<ModelInput[]> {
    const { conversation, request } = this;
    this.applyAnswer();
    const [origin, current] = await Promise.all([
      request.origin && this.resolveOrigin(request.origin),
      Promise.all(
        request.stops.map(async (stop) => {
          const known = conversation.findByPlaceId(stop.placeId);
          const place = known?.place ?? (await this.routes.resolvePlace(stop.placeId));
          return { ...stop, place };
        }),
      ),
    ]);
    this.signal.throwIfAborted();
    this.origin = origin;

    const stops = current.map(({ place, category, durationMinutes }) => {
      const known = conversation.remember(place, category);
      // The user already has this place in the trip, so using it again is not a guess.
      conversation.settle(known);
      return { placeRef: known.ref, name: place.name, durationMinutes };
    });
    const context = {
      startIsSet: origin !== undefined,
      startName: origin?.place?.name ?? null,
      localTime: clockTime(this.now, request.timeZone),
      currentDeadline: request.arriveBy
        ? clockTime(new Date(request.arriveBy), request.timeZone)
        : null,
      currentStops: stops,
      knownPlaces: conversation.places.map((known) => ({
        ...describe(known),
        chosenByUser: conversation.isSettled(known),
      })),
    };
    return [
      ...conversation.messages.slice(0, -1).map((m) => ({ type: 'message' as const, ...m })),
      { type: 'message', role: 'user', text: CONTEXT_PREFIX + JSON.stringify(context) },
      { type: 'message', role: 'user', text: request.message },
    ];
  }

  /** Settles the open question if the user picked an option or named one unmistakably. */
  private applyAnswer(): void {
    const { conversation, request } = this;
    const question = conversation.openQuestion;
    conversation.openQuestion = undefined;
    if (!question) return;
    const options = question.candidates.map(({ place }) => place);
    const chosen =
      options.find((place) => place.placeId === request.chosenPlaceId) ??
      matchAnswer(options, request.message);
    const known = chosen && conversation.findByPlaceId(chosen.placeId);
    if (known) conversation.settle(known);
  }

  private async resolveOrigin(
    origin: NonNullable<PlannerRequest['origin']>,
  ): Promise<RoutePlan['origin']> {
    const known = origin.source === 'place' && this.conversation.findByPlaceId(origin.placeId);
    if (known) return { location: known.place.location, place: known.place };
    return this.routes.resolveOrigin(origin);
  }

  /** Returns one result per call for the model, or the outcome that ends the turn. */
  private async execute(calls: ToolCall[]): Promise<object[] | TurnOutcome> {
    const parsed = calls.map((call) => parseToolCall(call));
    this.metrics.toolCalls.push(...parsed.map((call) => ('name' in call ? call.name : 'invalid')));
    const isCalled = (name: string) => parsed.some((call) => 'name' in call && call.name === name);
    if (isCalled('search_places')) this.states.moveTo('resolving');
    if (isCalled('search_notes')) this.states.moveTo('retrieving');
    const isSearching = isCalled('search_places') || isCalled('search_notes');

    const results: object[] = [];
    const searches: Promise<void>[] = [];
    for (const [index, call] of parsed.entries()) {
      if ('error' in call) {
        results[index] = this.reject(call.error);
      } else if (call.name === 'search_places') {
        searches.push(
          this.search(call.args).then((result) => {
            results[index] = result;
          }),
        );
      } else if (call.name === 'search_notes') {
        searches.push(
          this.searchNotes(call.args.question).then((result) => {
            results[index] = result;
          }),
        );
      } else if (isSearching) {
        results[index] = this.reject('Wait for the search results before calling this tool.');
      } else {
        const result = await this.finish(call);
        if ('type' in result) return result;
        results[index] = result;
      }
    }
    await Promise.all(searches);
    return results;
  }

  private finish(
    call: Exclude<ParsedCall, { name: 'search_places' | 'search_notes' }>,
  ): TurnOutcome | { error: string } | Promise<TurnOutcome | { error: string }> {
    switch (call.name) {
      case 'ask_user':
        return this.ask(call.args.about, call.args.text);
      case 'answer_question':
        return this.answer(call.args);
      case 'propose_trip':
        return this.propose(call.args);
    }
  }

  private reject(error: string) {
    this.metrics.rejectedCalls += 1;
    return { error };
  }

  private async search({ query, category, specific, nearRef }: SearchPlacesArgs): Promise<object> {
    const { conversation } = this;
    const near = nearRef === null ? undefined : conversation.find(nearRef);
    if (nearRef !== null && !near) return this.reject(`Unknown placeRef ${nearRef}.`);
    if (this.searches >= MAX_SEARCHES) return this.reject('No more searches are allowed.');
    this.searches += 1;

    let results;
    try {
      const center = near?.place.location ?? this.origin?.location ?? this.request.near;
      results = (await this.maps.searchPlaces(query, center)).slice(0, MAX_RESULTS);
    } catch (error) {
      if (!(error instanceof MappingProviderError)) throw error;
      this.metrics.mapFailures += 1;
      if (this.metrics.mapFailures >= MAX_MAP_FAILURES) throw error;
      return { error: 'The map service did not answer. Try this search once more.' };
    }
    // A result that arrives after the deadline must not change the conversation.
    this.signal.throwIfAborted();
    if (results.length === 0) return { status: 'nothing_found' };

    const candidates = results.map((place) => conversation.remember(place, category));
    for (const known of candidates) this.found.add(known);

    // Outside the listed categories, "any match" is not a safe reading: "clinic" means one clinic.
    if (!specific && category !== 'other') {
      return { status: 'any_will_do', places: candidates.map(describe) };
    }
    const userText = conversation.messages
      .filter(({ role }) => role === 'user')
      .map(({ text }) => text)
      .join(' ');
    const match = identifyPlace(results, query, userText);
    const identified =
      candidates.find((known) => conversation.isSettled(known)) ??
      (match && conversation.findByPlaceId(match.placeId));
    if (identified) {
      conversation.settle(identified);
      return { status: 'identified', places: [describe(identified)] };
    }
    conversation.addAmbiguity({ query, candidates });
    return { status: 'user_must_choose', places: candidates.map(describe) };
  }

  private async searchNotes(question: string): Promise<object> {
    if (this.noteSearches >= MAX_NOTE_SEARCHES) {
      return this.reject('No more note searches are allowed.');
    }
    this.noteSearches += 1;
    const found = await this.knowledge.search(question, this.now, this.signal);
    if (found.length === 0) return { status: 'nothing_found' };
    return {
      status: 'found',
      notes: found.map((item) => {
        const known = this.foundNotes.findIndex(({ note }) => note.id === item.note.id);
        const position = known >= 0 ? known + 1 : this.foundNotes.push(item);
        const { title, text, asOf } = item.note;
        return item.isOutdated
          ? { noteRef: `n${position}`, title, asOf, outdated: true }
          : { noteRef: `n${position}`, title, asOf, text };
      }),
    };
  }

  /** The model words the answer; the server decides whether there is evidence for it. */
  private answer({ text, noteRefs }: AnswerQuestionArgs): TurnOutcome | { error: string } {
    if (this.noteSearches === 0) return this.reject('Call search_notes before answering.');
    const cited: FoundNote[] = [];
    for (const ref of new Set(noteRefs)) {
      const found = this.foundNotes[Number(ref.slice(1)) - 1];
      if (!found) return this.reject(`Unknown noteRef ${ref}.`);
      cited.push(found);
    }
    const simulated = this.model.isSimulated;
    if (cited.length === 0 || cited.some(({ isOutdated }) => isOutdated)) {
      this.states.moveTo('answering');
      return { type: 'answer', simulated, ...abstain(cited) };
    }
    const evidence = [this.request.message, ...cited.map(({ note }) => note.text)].join(' ');
    const invented = unsupportedNumber(text, evidence);
    if (invented) {
      return this.reject(`${invented} is not in the cited notes. Use only what they say.`);
    }
    this.states.moveTo('answering');
    return {
      type: 'answer',
      status: 'answered',
      text,
      notes: cited.map(toNote),
      simulated,
    };
  }

  private ask(about: 'start' | 'place' | 'request', text: string): TurnOutcome {
    const undecided = [...this.found]
      .map((known) => this.conversation.requiredChoice(known))
      .find((ambiguity) => ambiguity !== undefined);
    if (undecided && about !== 'start') return this.askToChoose(undecided);
    this.states.moveTo('clarifying');
    return { type: 'question', text, about, options: [] };
  }

  private askToChoose(ambiguity: Ambiguity): TurnOutcome {
    this.states.moveTo('clarifying');
    this.conversation.openQuestion = ambiguity;
    const options = ambiguity.candidates.map(({ place }) => place);
    const [only] = options;
    return {
      type: 'question',
      about: 'place',
      text:
        only && options.length === 1
          ? `Did you mean ${only.name}?`
          : `Which place did you mean by “${ambiguity.query}”?`,
      options,
    };
  }

  private async propose(args: ProposeTripArgs): Promise<TurnOutcome | { error: string }> {
    this.states.moveTo('validating');
    const { conversation } = this;
    const refs = [...(args.startRef ? [args.startRef] : []), ...args.stops.map((s) => s.placeRef)];
    for (const [index, ref] of refs.entries()) {
      const known = conversation.find(ref);
      if (!known) return this.reject(`Unknown placeRef ${ref}. Search for the place first.`);
      if (ref === refs[index - 1]) return this.reject(`${ref} is listed twice in a row.`);
      const choice = conversation.requiredChoice(known);
      if (choice) return this.askToChoose(choice);
    }

    const start = args.startRef ? conversation.find(args.startRef)?.place : undefined;
    const origin = start ? { location: start.location, place: start } : this.origin;
    if (!origin) {
      return this.ask(
        'start',
        'Where are you starting from? Set your start point or type a place.',
      );
    }

    const stops = args.stops.flatMap(({ placeRef, durationMinutes }, index) => {
      const known = conversation.find(placeRef);
      if (!known) return [];
      const { place, category } = known;
      // The journey ends on arrival, so a visit at the destination is not part of it.
      const isDestination = index === args.stops.length - 1;
      const minutes = durationMinutes ?? this.currentMinutes(place.placeId);
      return [
        {
          place,
          category,
          durationMinutes: isDestination ? 0 : (minutes ?? DEFAULT_VISIT_MINUTES[category]),
        },
      ];
    });
    this.states.moveTo('planning');
    try {
      const route = await this.routes.planBetween(origin, stops, this.deadline(args));
      this.signal.throwIfAborted();
      this.states.moveTo('confirming');
      return {
        type: 'proposal',
        route,
        unsupported: args.unsupported,
        simulated: this.model.isSimulated,
      };
    } catch (error) {
      if (!(error instanceof AppError) || error.code !== 'ROUTE_NOT_FOUND') throw error;
      this.states.moveTo('clarifying');
      return {
        type: 'question',
        about: 'request',
        text: `${error.message} Which place should change?`,
        options: [],
      };
    }
  }

  /** The model only reads the deadline from the message; dates are worked out here. */
  private deadline({
    arriveByTime,
    arriveWithinMinutes,
    dropDeadline,
  }: ProposeTripArgs): string | undefined {
    const { now } = this;
    const { arriveBy, timeZone } = this.request;
    if (arriveWithinMinutes !== null) {
      return new Date(now.getTime() + arriveWithinMinutes * 60_000).toISOString();
    }
    if (arriveByTime !== null) {
      // Repeating the current deadline must not move it to another day.
      if (arriveBy && clockTime(new Date(arriveBy), timeZone) === arriveByTime) return arriveBy;
      return nextOccurrence(arriveByTime, timeZone, now).toISOString();
    }
    return dropDeadline ? undefined : arriveBy;
  }

  /** Visit length already set by the user. A former destination has none. */
  private currentMinutes(placeId: string): number | undefined {
    return this.request.stops.slice(0, -1).find((stop) => stop.placeId === placeId)
      ?.durationMinutes;
  }
}

/** What the model sees of a place. Coordinates and provider IDs stay on the server. */
const describe = ({ ref, place }: KnownPlace) => ({
  placeRef: ref,
  name: place.name,
  address: place.address,
  openNow: place.openNow,
  accessibleParking: place.accessibleParking,
});
