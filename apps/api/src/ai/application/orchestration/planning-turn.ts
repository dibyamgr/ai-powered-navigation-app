import type {
  PlannerReply,
  PlannerRequest,
  PlaceSuggestion,
  RoutePlan,
  TravelMode,
} from '@app/contracts';
import { DEFAULT_VISIT_MINUTES } from '@app/contracts';

import type { MappingProvider } from '../../../modules/places/application/mapping-provider';
import { MappingProviderError } from '../../../modules/places/application/mapping-provider';
import type { RouteService, Timing } from '../../../modules/routing/application/route-service';
import type { PlaceReference } from '../../../modules/saved-places/application/saved-place-repository';
import { AppError } from '../../../platform/http/errors';
import type { LocalNote } from '../../ports/local-note';
import type { ModelInput, ModelProvider, ToolCall } from '../../ports/model-provider';
import type { TurnMetrics } from '../../ports/planner-log';
import { CONTEXT_PREFIX, PLANNER_INSTRUCTIONS } from '../../prompts/planner-prompt';
import { PLANNER_TOOLS, parseToolCall } from '../../schemas/planner-tools';
import type {
  AnswerQuestionArgs,
  ParsedCall,
  ProposeTripArgs,
  SavePlaceArgs,
  SearchPlacesArgs,
} from '../../schemas/planner-tools';
import type { LocalKnowledge } from '../retrieval/local-knowledge';
import { NoteTools } from '../tools/note-tools';
import { clockTime, resolveTime, spokenTime } from '../tools/trip-time';
import type { Ambiguity, Conversation, KnownPlace } from './conversation';
import { identifyPlace, matchAnswer, withoutFarMatches } from './place-matching';
import { PlannerStateMachine } from './planner-state';

const MAX_ROUNDS = 5;
const MAX_SEARCHES = 6;
const MAX_MAP_FAILURES = 2;
const MAX_RESULTS = 5;

type WithoutId<T> = T extends unknown ? Omit<T, 'conversationId'> : never;
export type TurnOutcome = WithoutId<PlannerReply>;

/** A time today that is already over, which the user has to correct. */
class PassedTime {
  constructor(
    /** HH:MM as the model read it. */
    readonly time: string,
    readonly tomorrow: string | undefined,
  ) {}
}

type Moment = string | PassedTime | undefined;

interface TimeProblem {
  passed: string;
  /** The same times, a day later. */
  tomorrow: Timing;
  /** What is left without the time that has passed. Empty means leaving now. */
  instead: Timing;
}

/** A trip that is planned again takes its times and mode from the request, not from the model. */
const UNSET = {
  travelMode: null,
  departAtTime: null,
  departInMinutes: null,
  leaveNow: false,
  day: null,
  arriveByTime: null,
  arriveWithinMinutes: null,
  dropDeadline: false,
} satisfies Partial<ProposeTripArgs>;

/** The turn used up its rounds without reaching a question or a proposal. */
export class TurnLimitError extends Error {
  readonly reason = 'The planner reached its step limit';
}

export interface PlanningServices {
  model: ModelProvider;
  maps: MappingProvider;
  routes: RouteService;
  knowledge: LocalKnowledge;
}

/** What this traveller has stored, and nobody else's. */
export interface TravellerData {
  ownNotes: LocalNote[];
  savedPlaces: PlaceReference[];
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
  private readonly notes: NoteTools;

  private readonly model: ModelProvider;
  private readonly maps: MappingProvider;
  private readonly routes: RouteService;

  constructor(
    { model, maps, routes, knowledge }: PlanningServices,
    private readonly traveller: TravellerData,
    private readonly conversation: Conversation,
    private readonly request: PlannerRequest,
    private readonly signal: AbortSignal,
    /** When the message was received; relative times count from here. */
    private readonly now: Date,
  ) {
    this.model = model;
    this.maps = maps;
    this.routes = routes;
    this.notes = new NoteTools(knowledge, traveller.ownNotes, request.message, now, signal);
  }

  /** Places from this turn that are still useful if planning fails. */
  get foundPlaces() {
    return [...this.found].map(({ place }) => place);
  }

  async run(): Promise<TurnOutcome> {
    const { draft } = this.conversation;
    const input = await this.prepareInput();
    if (this.request.isControlChange && draft) {
      const outcome = await this.propose(draft);
      if ('type' in outcome) return outcome;
    }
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
    const [origin, current, savedPlaces] = await Promise.all([
      request.origin && this.resolveOrigin(request.origin),
      Promise.all(
        request.stops.map(async (stop) => {
          const known = conversation.findByPlaceId(stop.placeId);
          const place = known?.place ?? (await this.routes.resolvePlace(stop.placeId));
          return { ...stop, place };
        }),
      ),
      this.recallSavedPlaces(),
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
      currentDeadline: this.clock(request.arriveBy),
      currentDeparture: this.clock(request.departAt),
      currentTravelMode: request.mode,
      currentStops: stops,
      savedPlaces,
      ownNotes: [...new Set(this.traveller.ownNotes.map(({ title }) => title))],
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

  private readonly clock = (at: string | undefined) =>
    at ? clockTime(new Date(at), this.request.timeZone) : null;

  /** The user named these places, so using one is never a guess. */
  private async recallSavedPlaces(): Promise<object[]> {
    const { conversation } = this;
    const recalled = await Promise.all(
      this.traveller.savedPlaces.map(async ({ label, placeId }) => {
        const place =
          conversation.findByPlaceId(placeId)?.place ?? (await this.maps.findPlace(placeId));
        if (!place) return [];
        const known = conversation.remember(place, 'other');
        conversation.settle(known);
        return [{ label, placeRef: known.ref, name: place.name }];
      }),
    );
    return recalled.flat();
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
      case 'save_place':
        return this.offerToSave(call.args);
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
      const matches = await this.maps.searchPlaces(query, center);
      results = withoutFarMatches(matches, center).slice(0, MAX_RESULTS);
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
    const result = await this.notes.search(question);
    return 'error' in result ? this.reject(result.error) : result;
  }

  private answer(args: AnswerQuestionArgs): TurnOutcome | { error: string } {
    const result = this.notes.answer(args);
    if ('error' in result) return this.reject(result.error);
    this.states.moveTo('answering');
    return { type: 'answer', simulated: this.model.isSimulated, ...result };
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

  /** Only offers it. The place is saved by the user's own request, never by the model. */
  private async offerToSave({
    label,
    placeRef,
  }: SavePlaceArgs): Promise<TurnOutcome | { error: string }> {
    this.states.moveTo('validating');
    if (placeRef !== null) {
      const known = this.conversation.find(placeRef);
      if (!known) return this.reject(`Unknown placeRef ${placeRef}. Search for the place first.`);
      const choice = this.conversation.requiredChoice(known);
      if (choice) return this.askToChoose(choice);
      return this.suggest({ label, place: known.place });
    }
    const start = this.origin;
    const address = start && !start.place && (await this.maps.findAddress(start.location));
    this.signal.throwIfAborted();
    const place = start?.place ?? (address && address.isExact ? address.place : undefined);
    if (place) return this.suggest({ label, place });
    return this.ask(
      'request',
      `What is the address of “${label}”? Then I can save it and use it as a destination.`,
    );
  }

  private suggest(suggestion: PlaceSuggestion): TurnOutcome {
    this.states.moveTo('confirming');
    return { type: 'savePlace', suggestion };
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

    const mode = args.travelMode ?? this.request.mode;
    conversation.draft = { ...args, ...UNSET };
    const timing = this.timing(args);
    if ('passed' in timing) {
      conversation.settings = { ...conversation.settings, mode };
      return this.askForTime(timing, mode);
    }
    conversation.settings = { ...timing, mode };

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
      const route = await this.routes.planBetween({ origin, stops, mode }, timing);
      this.signal.throwIfAborted();
      this.states.moveTo('confirming');
      return {
        type: 'proposal',
        route,
        unsupported: args.unsupported,
        ...this.placeToSave(args),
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

  private placeToSave({ saveAs }: ProposeTripArgs): { savePlace?: PlaceSuggestion } {
    const place = saveAs && this.conversation.find(saveAs.placeRef)?.place;
    return place ? { savePlace: { label: saveAs.label, place } } : {};
  }

  private askForTime({ passed, tomorrow, instead }: TimeProblem, mode: TravelMode): TurnOutcome {
    this.states.moveTo('clarifying');
    const spoken = (at: string) => spokenTime(clockTime(new Date(at), this.request.timeZone));
    const alternative = instead.departAt
      ? `leave at ${spoken(instead.departAt)}`
      : instead.arriveBy
        ? `be there by ${spoken(instead.arriveBy)}`
        : 'do you want to leave now';
    return {
      type: 'question',
      about: 'time',
      text: `${spokenTime(passed)} has already passed today. Should I plan for tomorrow, or ${alternative}?`,
      options: [],
      time: { mode, options: [tomorrow, instead] },
    };
  }

  /** The model only reads the times from the message; dates are worked out here. */
  private timing(args: ProposeTripArgs): Timing | TimeProblem {
    const { request } = this;
    const departAt = args.leaveNow
      ? undefined
      : this.moment(args.departAtTime, args.departInMinutes, args.day, request.departAt);
    const arriveBy = args.dropDeadline
      ? undefined
      : this.moment(args.arriveByTime, args.arriveWithinMinutes, args.day, request.arriveBy);
    if (departAt instanceof PassedTime || arriveBy instanceof PassedTime) {
      return this.describeProblem(departAt, arriveBy);
    }
    if (!departAt || !arriveBy || Date.parse(departAt) < Date.parse(arriveBy)) {
      return { departAt, arriveBy };
    }
    // The two contradict each other, so the time that the message did not mention is dropped.
    const isDeadlineNew = args.arriveByTime !== null || args.arriveWithinMinutes !== null;
    return isDeadlineNew ? { arriveBy } : { departAt };
  }

  private describeProblem(departAt: Moment, arriveBy: Moment): TimeProblem {
    const passed = [departAt, arriveBy].find((moment) => moment instanceof PassedTime);
    if (!passed) throw new Error('One of the times has passed');
    const tomorrow = (moment: Moment) =>
      moment instanceof PassedTime ? moment.tomorrow : undefined;
    const usable = (moment: Moment) =>
      typeof moment === 'string' && Date.parse(moment) > this.now.getTime() ? moment : undefined;
    return {
      passed: passed.time,
      tomorrow: { departAt: tomorrow(departAt), arriveBy: tomorrow(arriveBy) },
      instead: { departAt: usable(departAt), arriveBy: usable(arriveBy) },
    };
  }

  private moment(
    time: string | null,
    minutes: number | null,
    day: ProposeTripArgs['day'],
    current: string | undefined,
  ): Moment {
    if (minutes !== null) return new Date(this.now.getTime() + minutes * 60_000).toISOString();
    if (time === null) return current;
    // Repeating the current time must not move it to another day.
    if (current && day === null && this.clock(current) === time) return current;
    const on = (chosen: typeof day) =>
      resolveTime(time, chosen, this.request.timeZone, this.now)?.toISOString();
    return on(day) ?? new PassedTime(time, on('tomorrow'));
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
