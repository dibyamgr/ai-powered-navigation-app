import { expect, it } from 'vitest';

import type { RoutePlan } from '@app/contracts';

import { companionMessage, daypartAt } from './companion-message';
import type { TripMoment } from './companion-message';

const at = (hour: number) => new Date(2026, 11, 24, hour);
const ARRIVAL = new Date(2026, 11, 24, 13, 22).toISOString();
const route = {
  stops: [{ place: { name: 'North Clinic' } }],
  legs: [{ arriveAt: ARRIVAL }],
} as RoutePlan;
const late = { ...route, deadline: { at: ARRIVAL, slackSeconds: -720, alternatives: [] } };
const quiet: TripMoment = {
  name: '',
  now: at(9),
  isListening: false,
  isThinking: false,
  reply: undefined,
  hasStart: false,
  stopCount: 0,
  route: undefined,
};
const say = (change: Partial<TripMoment>) => companionMessage({ ...quiet, ...change });

it('greets by time of day, and by name when it knows one', () => {
  expect([4, 5, 11, 17, 21].map((hour) => daypartAt(at(hour)))).toEqual([
    'night',
    'morning',
    'day',
    'evening',
    'night',
  ]);
  expect(say({}).text).toBe('Good morning! Where are we going today?');
  expect(say({ name: 'Sam', now: at(18) }).text).toMatch(/^Good evening, Sam!/);
});

it('asks for what is missing, then sums up the calculated route', () => {
  expect(say({ hasStart: true }).text).toMatch(/Where to first/);
  expect(say({ stopCount: 1 }).text).toMatch(/starting from/);
  expect(say({ hasStart: true, stopCount: 1 }).text).toMatch(/see the route/);
  expect(say({ hasStart: true, stopCount: 1, route }).text).toMatch(/North Clinic by 1:22/);
  const relaxed = { ...route, departure: 'calculated' as const, departAt: at(13).toISOString() };
  expect(say({ hasStart: true, stopCount: 1, route: relaxed }).text).toMatch(/Leave at 1:00/);
  expect(say({ hasStart: true, stopCount: 1, route: late })).toEqual({
    text: 'We’d be 12 min late. Let’s fix that!',
    mood: 'worried',
  });
});

it('puts the conversation before the trip', () => {
  expect(say({ route, reply: 'proposal' }).text).toMatch(/made us a plan/);
  expect(say({ route, reply: 'proposal', isThinking: true }).mood).toBe('thinking');
  expect(say({ isListening: true, isThinking: true }).mood).toBe('listening');
});
