import type { PlannerReply, RoutePlan, TravelMode } from '@app/contracts';

/** Returns what is wrong with a reply; an empty list means that it is as expected. */
export type Expectation = (reply: PlannerReply) => string[];

type Proposal = Extract<PlannerReply, { type: 'proposal' }>;
type Question = Extract<PlannerReply, { type: 'question' }>;

/** A name for a particular place, a pattern where any match will do. */
type StopMatcher = string | RegExp;

const names = ({ stops }: RoutePlan) => stops.map(({ place }) => place.name);
const matches = (name: string, matcher: StopMatcher) =>
  typeof matcher === 'string' ? name === matcher : matcher.test(name);

export const describeReply = (reply: PlannerReply): string => {
  switch (reply.type) {
    case 'question': {
      const options = reply.options.map(({ name }) => name).join(', ');
      return `Asks: ${reply.text}${options && ` [${options}]`}`;
    }
    case 'answer': {
      const cited = reply.notes.map(({ title }) => title).join(', ');
      return `Answers (${reply.status}): ${reply.text}${cited && ` [${cited}]`}`;
    }
    case 'savePlace':
      return `Offers to save ${reply.suggestion.place.name} as ${reply.suggestion.label}`;
    case 'unavailable':
      return `Falls back: ${reply.text}`;
    case 'proposal': {
      const { deadline } = reply.route;
      const parts = [`Proposes: ${names(reply.route).join(' → ')}`];
      if (deadline) {
        const minutes = Math.round(Math.abs(deadline.slackSeconds) / 60);
        parts.push(
          deadline.slackSeconds < 0
            ? `${minutes} min late, ${deadline.alternatives.length} alternatives`
            : `${minutes} min to spare`,
        );
      }
      if (reply.unsupported.length > 0) {
        parts.push(`not considered: ${reply.unsupported.join(', ')}`);
      }
      return parts.join('; ');
    }
  }
};

export const proposes =
  (stops: StopMatcher[], ...checks: ((reply: Proposal) => string | false)[]): Expectation =>
  (reply) => {
    if (reply.type !== 'proposal') return [`expected a proposal, got ${reply.type}`];
    const actual = names(reply.route);
    const isRightOrder =
      actual.length === stops.length &&
      stops.every((matcher, index) => matches(actual[index] ?? '', matcher));
    const problems = checks.map((check) => check(reply)).filter((problem) => problem !== false);
    return isRightOrder ? problems : ['wrong stops or order', ...problems];
  };

export const asks =
  (about: Question['about'], ...options: string[]): Expectation =>
  (reply) => {
    if (reply.type !== 'question') return [`expected a question, got ${reply.type}`];
    const offered = reply.options.map(({ name }) => name);
    const missing = options.filter((name) => !offered.includes(name));
    return [
      ...(reply.about === about ? [] : [`asked about ${reply.about}, not ${about}`]),
      ...missing.map((name) => `did not offer ${name}`),
    ];
  };

type Answer = Extract<PlannerReply, { type: 'answer' }>;

/** `text` patterns apply to the wording; `note` is part of the title of a cited note. */
export const answers =
  (status: Answer['status'], note?: RegExp, ...text: RegExp[]): Expectation =>
  (reply) => {
    if (reply.type !== 'answer') return [`expected an answer, got ${reply.type}`];
    return [
      ...(reply.status === status ? [] : [`status is ${reply.status}, not ${status}`]),
      ...(!note || reply.notes.some(({ title }) => note.test(title))
        ? []
        : [`does not cite ${note.source}`]),
      ...text.filter((p) => !p.test(reply.text)).map((p) => `does not say ${p.source}`),
    ];
  };

export const fallsBack =
  (text: RegExp): Expectation =>
  (reply) => {
    if (reply.type !== 'unavailable') return [`expected a fallback, got ${reply.type}`];
    return text.test(reply.text) ? [] : ['the message does not explain the failure'];
  };

export const either =
  (...expectations: Expectation[]): Expectation =>
  (reply) => {
    const results = expectations.map((expectation) => expectation(reply));
    return results.some((problems) => problems.length === 0) ? [] : results.flat();
  };

export const both =
  (...expectations: Expectation[]): Expectation =>
  (reply) =>
    expectations.flatMap((expectation) => expectation(reply));

const modelText = (reply: PlannerReply): string => {
  if (reply.type === 'proposal') return reply.unsupported.join(' ');
  return reply.type === 'savePlace' ? reply.suggestion.label : reply.text;
};

/** Covers only text written by the model; names and times in a route come from the server. */
export const neverSays =
  (pattern: RegExp): Expectation =>
  (reply) => {
    const text = modelText(reply);
    return pattern.test(text) ? [`the reply contains ${pattern.source}`] : [];
  };

export const hasDeadline = (at: string) => (reply: Proposal) => {
  const actual = reply.route.deadline?.at;
  if (!actual) return 'no deadline';
  return Date.parse(actual) !== Date.parse(at) && `deadline is ${actual}, not ${at}`;
};

export const hasNoDeadline = ({ route }: Proposal) =>
  route.deadline !== undefined && 'has a deadline';

export const isLateWithAlternatives = ({ route: { deadline } }: Proposal) =>
  !(deadline && deadline.slackSeconds < 0 && deadline.alternatives.length > 0) &&
  'does not report lateness with an alternative';

export const admits = (pattern: RegExp) => (reply: Proposal) =>
  !reply.unsupported.some((item) => pattern.test(item)) &&
  `does not say that ${pattern.source} was not considered`;

export const visitsFor = (stop: number, minutes: number) => (reply: Proposal) =>
  reply.route.stops[stop]?.durationMinutes !== minutes && `visit is not ${minutes} min`;

export const travels = (mode: TravelMode) => (reply: Proposal) =>
  reply.route.mode !== mode && `travels by ${reply.route.mode}, not ${mode}`;

export const startsAt = (name: string) => (reply: Proposal) =>
  reply.route.origin.place?.name !== name && `does not start at ${name}`;

export const departsAt = (at: string | Date) => (reply: Proposal) => {
  const actual = reply.route.departAt;
  const expected = new Date(at);
  return (
    Date.parse(actual) !== expected.getTime() && `leaves ${actual}, not ${expected.toISOString()}`
  );
};

export const suggestsSaving =
  (label: RegExp) =>
  ({ savePlace }: Proposal) =>
    !(savePlace && label.test(savePlace.label)) && 'does not offer to save the place';

export const offersToSave =
  (label: RegExp, place: RegExp): Expectation =>
  (reply) => {
    if (reply.type !== 'savePlace') return [`expected an offer to save, got ${reply.type}`];
    const { suggestion } = reply;
    return label.test(suggestion.label) && place.test(suggestion.place.name)
      ? []
      : ['offers the wrong place or name'];
  };

export const asksInWords =
  (pattern: RegExp): Expectation =>
  (reply) =>
    reply.type === 'question' && pattern.test(reply.text) ? [] : [`does not ask ${pattern.source}`];
