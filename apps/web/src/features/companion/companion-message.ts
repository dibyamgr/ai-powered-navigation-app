import type { PlannerReply, RoutePlan } from '@app/contracts';

import { formatDuration, formatTime } from '../../lib/format';

export const COMPANION_NAME = 'Pip';

export type Daypart = 'morning' | 'day' | 'evening' | 'night';
export type Mood = 'idle' | 'listening' | 'thinking' | 'happy' | 'worried';

export function daypartAt(date: Date): Daypart {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 17) return 'day';
  return hour >= 17 && hour < 21 ? 'evening' : 'night';
}

const GREETINGS: Record<Daypart, string> = {
  morning: 'Good morning',
  day: 'Hello',
  evening: 'Good evening',
  night: 'Hello, night owl',
};

export interface TripMoment {
  /** Nickname kept in this browser, if the traveller gave one. */
  name: string;
  now: Date;
  isListening: boolean;
  isThinking: boolean;
  reply: PlannerReply['type'] | undefined;
  hasStart: boolean;
  stopCount: number;
  route: RoutePlan | undefined;
}

/**
 * What the companion says about the current state of the trip. The wording is fixed, and every
 * figure in it comes from the calculated route.
 */
export function companionMessage(moment: TripMoment): { text: string; mood: Mood } {
  const { name, now, reply, hasStart, stopCount, route } = moment;
  if (moment.isListening) return { text: 'I’m all ears. Tell me the plan!', mood: 'listening' };
  if (moment.isThinking)
    return { text: 'On it! Checking real places and routes…', mood: 'thinking' };
  if (reply) return REPLY_MESSAGES[reply];
  if (route) return describeRoute(route);
  if (stopCount > 0) {
    return hasStart
      ? { text: 'Looking good! Ready to see the route?', mood: 'happy' }
      : { text: 'Great pick! Where are we starting from?', mood: 'happy' };
  }
  const greeting = `${GREETINGS[daypartAt(now)]}${name && `, ${name}`}!`;
  return {
    text: hasStart ? 'Found our start! Where to first?' : `${greeting} Where are we going today?`,
    mood: 'idle',
  };
}

const REPLY_MESSAGES: Record<PlannerReply['type'], { text: string; mood: Mood }> = {
  question: { text: 'Quick question before we go.', mood: 'idle' },
  proposal: { text: 'I made us a plan. What do you think?', mood: 'happy' },
  answer: { text: 'Here’s what the notes say.', mood: 'happy' },
  savePlace: { text: 'Shall I remember this place?', mood: 'happy' },
  unavailable: { text: 'Hmm, that didn’t work this time.', mood: 'worried' },
};

function describeRoute({ stops, legs, deadline, departure, departAt }: RoutePlan): {
  text: string;
  mood: Mood;
} {
  if (deadline && deadline.slackSeconds < 0) {
    return {
      text: `We’d be ${formatDuration(-deadline.slackSeconds)} late. Let’s fix that!`,
      mood: 'worried',
    };
  }
  if (departure === 'calculated') {
    return {
      text: `No rush! Leave at ${formatTime(departAt)} and we’ll be there on time.`,
      mood: 'happy',
    };
  }
  const destination = stops.at(-1)?.place.name;
  const arriveAt = legs.at(-1)?.arriveAt;
  if (!destination || !arriveAt) return { text: 'All set! Shall we go?', mood: 'happy' };
  return {
    text: `${destination} by ${formatTime(arriveAt)}, all set! Shall we go?`,
    mood: 'happy',
  };
}
