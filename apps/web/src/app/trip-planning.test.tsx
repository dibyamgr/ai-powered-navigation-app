import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AddNoteRequestSchema,
  PlannerRequestSchema,
  RouteRequestSchema,
  SavePlaceRequestSchema,
} from '@app/contracts';
import type {
  Place,
  PlannerReply,
  RoutePlan,
  RouteRequest,
  SavedPlace,
  UserNote,
} from '@app/contracts';

import { App } from './app';

const place = (id: string, name: string, lng: number): Place => ({
  placeId: `fake:${id}`,
  name,
  address: 'Sample address',
  location: { lat: 47.56, lng },
  openNow: 'yes',
  accessibleParking: 'unknown',
  source: 'fake',
});
const FUEL = place('fuel', 'Harbour Fuel', -52.72);
const CLINIC = place('clinic', 'North Clinic', -52.73);
const PLACES = [FUEL, CLINIC];
const ADDRESS = place('address', '12 Sample Street', -52.71);
const TRIP_ID = '3f1c2f0e-6f0b-4c53-9a55-0d6f3b0c1a01';
const NOW = '2026-12-22T12:00:00.000Z';
const summary = { id: TRIP_ID, title: 'Clinic visit', stopCount: 2, createdAt: NOW };

const find = (id: string) => {
  const found = [...PLACES, ADDRESS].find((item) => item.placeId === id);
  if (!found) throw new Error(`Unknown place ${id}`);
  return found;
};
const planFor = ({ origin, stops, departAt, arriveBy, mode }: RouteRequest): RoutePlan => ({
  source: 'fake',
  mode,
  origin:
    origin.source === 'place'
      ? { location: find(origin.placeId).location, place: find(origin.placeId) }
      : { location: origin.location },
  stops: stops.map(({ placeId, ...stop }) => ({ ...stop, place: find(placeId) })),
  legs: stops.map(() => ({ distanceMeters: 2500, travelSeconds: 300, arriveAt: NOW })),
  path: stops.map(({ placeId }) => find(placeId).location),
  departAt: departAt ?? NOW,
  departure: departAt ? 'chosen' : 'now',
  distanceMeters: 2500 * stops.length,
  travelSeconds: 300 * stops.length,
  totalSeconds: 300 * stops.length,
  // A trip with more than one stop is late, and leaving out the first one helps.
  ...(arriveBy && {
    deadline:
      stops.length > 1
        ? {
            at: arriveBy,
            slackSeconds: -720,
            alternatives: [{ removeStops: [0], arriveAt: NOW, slackSeconds: 300 }],
          }
        : { at: arriveBy, slackSeconds: 300, alternatives: [] },
  }),
});

interface Call {
  method: string;
  path: string;
  body: unknown;
  key: string | null;
}
let calls: Call[];
let failures: Record<string, number>;
let failureCode: string;
let savedOrigin: RouteRequest['origin'];
let hasSavedTrip: boolean;
let savedPlaces: SavedPlace[];
let notes: UserNote[];
let plannerReplies: ((request: RouteRequest) => PlannerReply)[];

function respond({ method, path, body }: Call): Response {
  const route = `${method} ${path}`;
  if (failures[route]) {
    failures[route] -= 1;
    return Response.json(
      { error: { code: failureCode, message: 'Service down.', requestId: '1' } },
      { status: 503 },
    );
  }
  switch (route) {
    case 'POST /api/session':
      return Response.json({ expiresAt: NOW });
    case 'POST /api/places/search':
      return Response.json({ places: PLACES });
    case 'POST /api/places/address':
      return Response.json({ place: ADDRESS, isExact: true });
    case 'GET /api/saved-places':
      return Response.json({ places: savedPlaces });
    case 'POST /api/saved-places': {
      const { label, placeId } = SavePlaceRequestSchema.parse(body);
      const saved = { id: TRIP_ID, label, place: find(placeId) };
      savedPlaces = [saved];
      return Response.json(saved, { status: 201 });
    }
    case 'GET /api/notes':
      return Response.json({ notes });
    case 'POST /api/notes': {
      const { title, text } = AddNoteRequestSchema.parse(body);
      const note = { id: TRIP_ID, title, characters: text.length, createdAt: NOW };
      notes = [note];
      return Response.json(note, { status: 201 });
    }
    case 'POST /api/routes':
      return Response.json(planFor(RouteRequestSchema.parse(body)));
    case 'POST /api/planner': {
      const { origin, departAt, arriveBy, mode } = PlannerRequestSchema.parse(body);
      const reply = plannerReplies.shift();
      if (!reply) throw new Error('No planner reply left');
      return Response.json(
        reply({
          origin: origin ?? { source: 'place', placeId: CLINIC.placeId },
          stops: [{ placeId: FUEL.placeId, category: 'fuel', durationMinutes: 0 }],
          departAt,
          arriveBy,
          mode,
        }),
      );
    }
    case 'GET /api/trips':
      return Response.json({ trips: hasSavedTrip ? [summary] : [] });
    case 'POST /api/trips':
      return Response.json(summary, { status: 201 });
    case `GET /api/trips/${TRIP_ID}`:
      return Response.json({
        ...summary,
        source: 'fake',
        route: {
          origin: savedOrigin,
          stops: [
            { placeId: FUEL.placeId, category: 'fuel', durationMinutes: 5 },
            { placeId: CLINIC.placeId, category: 'other', durationMinutes: 0 },
          ],
        },
      });
    case `DELETE /api/trips/${TRIP_ID}`:
      hasSavedTrip = false;
      return new Response(null, { status: 204 });
    default:
      throw new Error(`Unexpected request ${route}`);
  }
}

const callsTo = (method: string, path: string) =>
  calls.filter((call) => call.method === method && call.path === path);
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const addPlace = async (name: string) => {
  await press('Fuel');
  await userEvent.click(await screen.findByRole('button', { name: `Add ${name}` }));
};
const planTrip = async () => {
  await press('Choose on map');
  await press('Set start here');
  await addPlace(FUEL.name);
  await addPlace(CLINIC.name);
  await press('Show route');
  await screen.findByText(/driving/);
};

beforeEach(() => {
  calls = [];
  failures = {};
  failureCode = 'PROVIDER_UNAVAILABLE';
  plannerReplies = [];
  hasSavedTrip = false;
  savedPlaces = [];
  notes = [];
  Element.prototype.scrollIntoView = vi.fn();
  savedOrigin = { source: 'device', location: { lat: 47.5, lng: -52.7 } };
  vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
    const call = {
      method: init.method ?? 'GET',
      path,
      body: typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
      key: new Headers(init.headers).get('Idempotency-Key'),
    };
    calls.push(call);
    return Promise.resolve(respond(call));
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('planning a trip', () => {
  it('shows the route on the map and labels sample data', async () => {
    await planTrip();
    expect(screen.getByTestId('route-line')).toBeTruthy();
    expect(screen.getAllByTestId('stop-marker')).toHaveLength(2);
    expect(screen.getByText(/these places are invented/)).toBeTruthy();
  });

  it('starts where the crosshair was put', async () => {
    await press('Choose on map');
    screen.getByRole('application').focus();
    await userEvent.keyboard('{ArrowUp}');
    await press('Set start here');
    await addPlace(FUEL.name);
    await press('Show route');
    await screen.findByText(/driving/);
    const { origin } = RouteRequestSchema.parse(callsTo('POST', '/api/routes')[0]?.body);
    if (origin.source !== 'manual') throw new Error('expected a point');
    expect(origin.location.lat).toBeCloseTo(47.5665);
  });

  it('plans again at once when the way to travel changes', async () => {
    await planTrip();
    await press(/change how to travel/);
    await userEvent.click(screen.getByRole('radio', { name: 'Walk' }));
    expect(await screen.findByText(/walking/)).toBeTruthy();
    const modes = callsTo('POST', '/api/routes').map(
      ({ body }) => RouteRequestSchema.parse(body).mode,
    );
    expect(modes).toEqual(['drive', 'walk']);
  });

  it('opens a card for a pin, from which the stop can be removed', async () => {
    await planTrip();
    const [pin] = screen.getAllByTestId('stop-marker');
    if (!pin) throw new Error('Missing pin');
    await userEvent.click(pin);
    const card = screen.getByRole('region', { name: FUEL.name });
    expect(card.textContent).toContain('Stop 1');
    await press('Remove from trip');
    expect(screen.queryByRole('button', { name: 'Remove Harbour Fuel' })).toBeNull();
    expect(screen.queryByRole('region', { name: FUEL.name })).toBeNull();
  });

  it('starts from a tapped spot on the map', async () => {
    const map = screen.getByRole('application').querySelector('svg');
    if (!map) throw new Error('Missing map');
    await userEvent.click(map);
    await press('Start here');
    expect(await screen.findByText('12 Sample Street')).toBeTruthy();
    expect(screen.getByText('Your spot on the map')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Spot on the map' })).toBeNull();
  });

  it('plans again by itself when a place is added to a planned trip', async () => {
    await press('Choose on map');
    await press('Set start here');
    plannerReplies = [
      (request) => ({
        type: 'proposal',
        conversationId: TRIP_ID,
        route: planFor(request),
        unsupported: [],
        simulated: false,
      }),
    ];
    await userEvent.type(screen.getByLabelText('Describe your trip'), 'get gas{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: 'Use this trip' }));
    expect(callsTo('POST', '/api/routes')).toHaveLength(0);

    await addPlace(CLINIC.name);
    expect(screen.queryByTestId('route-line')).toBeNull();
    expect(await screen.findByTestId('route-line', {}, { timeout: 3000 })).toBeTruthy();
    expect(callsTo('POST', '/api/routes').map(({ body }) => body)).toMatchObject([
      {
        stops: [
          // The former destination is now a stop with a visit.
          { placeId: FUEL.placeId, durationMinutes: 5 },
          { placeId: CLINIC.placeId, durationMinutes: 0 },
        ],
      },
    ]);
  });

  it('asks for one route after several quick edits', async () => {
    await planTrip();
    await press('Move North Clinic earlier');
    await press('Move North Clinic later');
    await press('Remove Harbour Fuel');
    await screen.findByText(/driving/, {}, { timeout: 3000 });
    const requests = callsTo('POST', '/api/routes');
    expect(requests).toHaveLength(2);
    expect(requests[1]?.body).toMatchObject({ stops: [{ placeId: CLINIC.placeId }] });
  });

  it('removes outdated times when the stops change', async () => {
    await planTrip();
    await press('Move North Clinic earlier');

    expect(screen.queryByText(/driving/)).toBeNull();
    expect(screen.queryByTestId('route-line')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save trip' })).toBeNull();
    const [first] = within(screen.getByRole('list', { name: 'Stops' })).getAllByRole('listitem');
    expect(first?.textContent).toContain('North Clinic');
  });

  it('keeps the stops after a map outage and allows a retry', async () => {
    failures['POST /api/routes'] = 1;
    await press('Choose on map');
    await press('Set start here');
    await addPlace(FUEL.name);
    await press('Show route');
    expect((await screen.findByRole('alert')).textContent).toBe('Service down.');
    expect(screen.getByRole('button', { name: 'Remove Harbour Fuel' })).toBeTruthy();

    await press('Show route');
    expect(await screen.findByText(/driving/)).toBeTruthy();
  });

  it('accepts a searched start point', async () => {
    await userEvent.type(screen.getByLabelText('Or search for a start'), 'clinic{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: 'Start at North Clinic' }));
    await addPlace(FUEL.name);
    await press('Show route');
    await screen.findByText(/driving/);
    expect(callsTo('POST', '/api/routes')[0]?.body).toMatchObject({
      origin: { source: 'place', placeId: CLINIC.placeId },
    });
  });
});

describe('an arrival deadline', () => {
  const setDeadline = async () => {
    await press(/change the time/);
    await userEvent.click(screen.getByRole('radio', { name: 'Arrive by' }));
    await userEvent.selectOptions(screen.getByLabelText('Day'), 'tomorrow');
    await userEvent.type(screen.getByLabelText('Time to arrive by'), '16:30');
    // The trip on screen is planned again by itself.
    await screen.findByText(/12 min late for/, {}, { timeout: 3000 });
  };
  const lastRequest = () => RouteRequestSchema.parse(callsTo('POST', '/api/routes').at(-1)?.body);

  it('offers a change that meets it, applied only when chosen', async () => {
    await planTrip();
    await setDeadline();
    const { arriveBy } = lastRequest();
    expect(new Date(arriveBy ?? '').getHours()).toBe(16);
    expect(screen.getByRole('list', { name: 'Stops' }).textContent).toContain('Harbour Fuel');

    await press(/^Leave out Harbour Fuel/);
    expect(await screen.findByText(/^On time for/)).toBeTruthy();
    expect(lastRequest()).toMatchObject({ arriveBy, stops: [{ placeId: CLINIC.placeId }] });
    expect(screen.getByRole('list', { name: 'Stops' }).textContent).not.toContain('Harbour Fuel');
  });

  it('can be moved later instead, keeping every stop', async () => {
    await planTrip();
    await setDeadline();
    await press(/^Arrive by .* instead/);
    await screen.findByText(/12 min late for/);
    expect(lastRequest()).toMatchObject({ arriveBy: '2026-12-22T12:05:00.000Z' });
    expect(lastRequest().stops).toHaveLength(2);
  });

  it('is sent to the assistant and kept when its proposal is accepted', async () => {
    await planTrip();
    await setDeadline();
    plannerReplies = [
      (request) => ({
        type: 'proposal',
        conversationId: TRIP_ID,
        route: planFor(request),
        unsupported: [],
        simulated: false,
      }),
    ];
    await userEvent.type(screen.getByLabelText('What should change?'), 'skip the clinic{Enter}');
    await press('Use this trip');
    expect(screen.getByLabelText<HTMLInputElement>('Time to arrive by').value).toBe('16:30');
    expect(screen.getByText(/^On time for/)).toBeTruthy();
  });
});

describe('the time to leave', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is sent with the trip and shown on it', async () => {
    await planTrip();
    await press(/change the time/);
    await userEvent.click(screen.getByRole('radio', { name: 'Leave at' }));
    await userEvent.selectOptions(screen.getByLabelText('Day'), 'tomorrow');
    await userEvent.type(screen.getByLabelText('Time to leave'), '20:00');
    expect(
      await screen.findByText(/^Leave at .*8:00/, { selector: 'p' }, { timeout: 3000 }),
    ).toBeTruthy();
    const { departAt } = RouteRequestSchema.parse(callsTo('POST', '/api/routes').at(-1)?.body);
    expect(new Date(departAt ?? '').getHours()).toBe(20);
  });

  it('is never moved to tomorrow without asking', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 18, 43) });
    await addPlace(FUEL.name);
    await press(/change the time/);
    await userEvent.click(screen.getByRole('radio', { name: 'Arrive by' }));
    await userEvent.type(screen.getByLabelText('Time to arrive by'), '18:00');
    expect(screen.getByText(/6:00.* has already passed today/)).toBeTruthy();
    await press(/^Tomorrow at 6:00/);
    expect(screen.queryByText(/has already passed/)).toBeNull();
    expect(screen.getByLabelText<HTMLSelectElement>('Day').value).toBe('tomorrow');
  });
});

describe('starting over', () => {
  it('clears the trip but keeps the start, and can be undone', async () => {
    await planTrip();
    await press('New trip');
    expect(screen.getByRole('list', { name: 'Stops' }).textContent).toBe('');
    expect(screen.getByText('Your spot on the map')).toBeTruthy();
    await press('Undo');
    expect(screen.getByRole('list', { name: 'Stops' }).textContent).toContain('Harbour Fuel');
  });

  it('is possible from the preview, which can also be closed', async () => {
    await planTrip();
    await press('Preview trip');
    await press('Close preview');
    expect(screen.getByRole('list', { name: 'Stops' }).textContent).toContain('Harbour Fuel');
    await press('Preview trip');
    await press('New trip');
    expect(screen.getByRole('list', { name: 'Stops' }).textContent).toBe('');
  });
});

describe('saved places', () => {
  it('keeps the current address as home, then offers it as a destination', async () => {
    await press('Choose on map');
    await press('Set start here');
    await userEvent.click(await screen.findByRole('button', { name: 'Save as home' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Go to Home' }));
    expect(screen.getByRole('list', { name: 'Stops' }).textContent).toContain('12 Sample Street');
    expect(screen.queryByRole('button', { name: 'Save as home' })).toBeNull();
    expect(callsTo('POST', '/api/saved-places')[0]?.body).toEqual({
      label: 'Home',
      placeId: ADDRESS.placeId,
    });
  });

  it('saves a place the assistant suggests only when it is confirmed', async () => {
    plannerReplies = [
      () => ({
        type: 'savePlace',
        conversationId: TRIP_ID,
        suggestion: { label: 'Home', place: ADDRESS },
      }),
    ];
    await userEvent.type(screen.getByLabelText('Describe your trip'), 'this is home{Enter}');
    const save = await screen.findByRole('button', { name: 'Save as Home' });
    expect(callsTo('POST', '/api/saved-places')).toHaveLength(0);
    await userEvent.click(save);
    expect(await screen.findByText(/just say “home”/)).toBeTruthy();
  });
});

describe('travel notes', () => {
  it('uploads the text of a file and lists it', async () => {
    await press('Saved');
    const input = await screen.findByLabelText('Upload a file');
    await userEvent.upload(input, new File(['Check in after 3 pm.'], 'hotel.txt'));
    expect(await screen.findByText(/^Added “hotel.txt”/)).toBeTruthy();
    expect(callsTo('POST', '/api/notes')[0]?.body).toEqual({
      title: 'hotel.txt',
      text: 'Check in after 3 pm.',
    });
    await press('Back to the trip');
    expect(screen.getByLabelText('Describe your trip')).toBeTruthy();
  });
});

describe('the assistant', () => {
  const conversationId = '7d9f3a52-52ff-4a2b-8d6e-0c8e4f1f7a10';
  const proposal = (request: RouteRequest): PlannerReply => ({
    type: 'proposal',
    conversationId,
    route: planFor(request),
    unsupported: ['Arrive by 5 PM'],
    simulated: false,
  });
  const say = (text: string) =>
    userEvent.type(screen.getByLabelText('Describe your trip'), `${text}{Enter}`);

  it('asks, then applies a proposal only when it is accepted', async () => {
    plannerReplies = [
      () => ({
        type: 'question',
        conversationId,
        text: 'Which clinic?',
        about: 'place',
        options: [CLINIC],
      }),
      proposal,
    ];
    await press('Choose on map');
    await press('Set start here');
    await say('the clinic by 5');
    await userEvent.click(await screen.findByRole('button', { name: /Choose North Clinic/ }));

    await screen.findByText('Arrive by 5 PM');
    expect(callsTo('POST', '/api/planner')[1]?.body).toMatchObject({
      conversationId,
      chosenPlaceId: CLINIC.placeId,
    });
    expect(screen.queryByRole('list', { name: 'Stops' })?.textContent).toBe('');

    await press('Use this trip');
    expect(await screen.findByText(/driving/)).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Stops' }).textContent).toContain('Harbour Fuel');
    expect(callsTo('POST', '/api/routes')).toHaveLength(0);
    expect(callsTo('POST', '/api/trips')).toHaveLength(0);
  });

  it('holds a message until the session is ready', async () => {
    cleanup();
    calls = [];
    const answer = globalThis.fetch.bind(globalThis);
    let openSession: () => void = () => undefined;
    const isOpen = new Promise<void>((resolve) => {
      openSession = resolve;
    });
    vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
      if (path === '/api/session') await isOpen;
      return answer(path, init);
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <App />
      </QueryClientProvider>,
    );
    plannerReplies = [proposal];
    await say('get gas');
    expect(callsTo('POST', '/api/planner')).toHaveLength(0);
    openSession();
    expect(await screen.findByRole('button', { name: 'Use this trip' })).toBeTruthy();
  });

  it('adopts a start named in the request', async () => {
    plannerReplies = [proposal];
    await say('from the clinic to gas');
    await userEvent.click(await screen.findByRole('button', { name: 'Use this trip' }));
    expect(await screen.findByText(/driving/)).toBeTruthy();
    expect(screen.getByText('North Clinic')).toBeTruthy();
  });

  it('cannot save the current trip while a replacement awaits a decision', async () => {
    await planTrip();
    plannerReplies = [proposal];
    await userEvent.type(screen.getByLabelText('What should change?'), 'skip the clinic{Enter}');
    await screen.findByRole('button', { name: 'Use this trip' });
    expect(screen.queryByRole('button', { name: 'Save trip' })).toBeNull();
    await press('Not now');
    expect(screen.getByRole('button', { name: 'Save trip' })).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Stops' }).textContent).toContain('North Clinic');
  });

  it('keeps the text and offers found places when planning fails', async () => {
    plannerReplies = [
      () => ({ type: 'unavailable', conversationId, text: 'Took too long.', places: [FUEL] }),
    ];
    await say('gas please');
    expect((await screen.findByRole('alert')).textContent).toBe('Took too long.');
    expect(screen.getByLabelText<HTMLTextAreaElement>('Describe your trip').value).toBe(
      'gas please',
    );
    await userEvent.click(screen.getByRole('button', { name: /^Add Harbour Fuel/ }));
    expect(screen.getByRole('list', { name: 'Stops' }).textContent).toContain('Harbour Fuel');
  });
});

describe('a time chosen while the assistant is waiting', () => {
  const conversationId = '7d9f3a52-52ff-4a2b-8d6e-0c8e4f1f7a10';
  const tomorrow = new Date(2026, 11, 23, 18).toISOString();
  const proposal = (request: RouteRequest): PlannerReply => ({
    type: 'proposal',
    conversationId,
    route: planFor(request),
    unsupported: [],
    simulated: false,
  });
  const timeQuestion = (): PlannerReply => ({
    type: 'question',
    conversationId,
    text: '6:00 PM has already passed today.',
    about: 'time',
    options: [],
    time: { mode: 'walk', options: [{ arriveBy: tomorrow }, {}] },
  });
  const chooseDeparture = async () => {
    await press(/change the time/);
    await userEvent.click(screen.getByRole('radio', { name: 'Leave at' }));
    await userEvent.type(screen.getByLabelText('Time to leave'), '22:30');
  };
  const suggestion = () => screen.findByRole('group', { name: 'Suggested trip' });
  const lastMessage = () =>
    PlannerRequestSchema.parse(callsTo('POST', '/api/planner').at(-1)?.body);

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 18, 43) });
    await press('Choose on map');
    await press('Set start here');
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const say = (text: string) =>
    userEvent.type(screen.getByLabelText('Describe your trip'), `${text}{Enter}`);

  it('answers the question and replaces the time in the message', async () => {
    plannerReplies = [timeQuestion, proposal];
    await say('walk home by 6 pm');
    await screen.findByText(/has already passed today/);
    expect(screen.getByRole('button', { name: /^Walk, change/ })).toBeTruthy();
    await chooseDeparture();

    expect((await suggestion()).textContent).toMatch(/Leave at 10:30/);
    expect(screen.queryByText(/has already passed today/)).toBeNull();
    const { isControlChange, departAt, arriveBy, mode } = lastMessage();
    expect({ isControlChange, arriveBy, mode }).toEqual({
      isControlChange: true,
      arriveBy: undefined,
      mode: 'walk',
    });
    expect(new Date(departAt ?? '').getHours()).toBe(22);
  });

  it('can be answered with one press', async () => {
    plannerReplies = [timeQuestion, proposal];
    await say('home by 6 pm');
    await userEvent.click(await screen.findByRole('button', { name: /^Arrive by .*6:00/ }));
    await suggestion();
    expect(lastMessage().arriveBy).toBe(tomorrow);
    expect(screen.getByRole('button', { name: /^Arrive by .*change the time/ })).toBeTruthy();
  });

  it('changes a suggested trip, but not the trip behind it', async () => {
    plannerReplies = [proposal, proposal];
    await say('get gas');
    await suggestion();
    await chooseDeparture();
    expect(await screen.findByText(/^Leave at 10:30.*M$/, { selector: 'p' })).toBeTruthy();
    expect(callsTo('POST', '/api/planner')).toHaveLength(2);
    await press('Not now');
    expect(screen.getByRole('button', { name: /^Leave now, change/ })).toBeTruthy();
  });

  it('keeps the suggestion as it was when it cannot be planned again', async () => {
    plannerReplies = [proposal];
    await say('get gas');
    await suggestion();
    failures['POST /api/planner'] = 1;
    await press(/change how to travel/);
    await userEvent.click(screen.getByRole('radio', { name: 'Walk' }));
    await screen.findByText('Service down.');
    expect(screen.getByRole('button', { name: /^Car, change/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Use this trip' })).toBeTruthy();
  });
});

describe('saved trips', () => {
  it('saves only on request and reuses the key when retrying', async () => {
    await planTrip();
    expect(callsTo('POST', '/api/trips')).toHaveLength(0);

    failures['POST /api/trips'] = 1;
    await press('Save trip');
    await screen.findByText('Service down.');
    await press('Save trip');
    await screen.findByText(/Saved as/);

    const keys = callsTo('POST', '/api/trips').map((call) => call.key);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[0]).toBe(keys[1]);
  });
});

describe('an existing saved trip', () => {
  beforeEach(async () => {
    cleanup();
    hasSavedTrip = true;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <App />
      </QueryClientProvider>,
    );
    await press('Saved');
    await screen.findByText('Clinic visit');
  });

  it('reopens with a fresh route, even when it began at a device position', async () => {
    await press('Open Clinic visit');
    expect(await screen.findByText(/driving/)).toBeTruthy();
    expect(screen.getByText('Your spot on the map')).toBeTruthy();
  });

  it('explains why a sample trip cannot be opened with another provider', async () => {
    failures['POST /api/routes'] = 1;
    failureCode = 'PLACE_NOT_FOUND';
    await press('Open Clinic visit');
    expect((await screen.findByRole('alert')).textContent).toMatch(/invented sample places/);
  });

  it('is deleted only after a second confirmation', async () => {
    await press('Delete Clinic visit');
    expect(callsTo('DELETE', `/api/trips/${TRIP_ID}`)).toHaveLength(0);
    await press('Delete this trip');
    expect(await screen.findByText(/Trips you save appear here/)).toBeTruthy();
  });
});
