import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from './app';

const getCurrentPosition = vi.fn<Geolocation['getCurrentPosition']>();
const fetchMock = vi.fn<typeof fetch>();

const button = (name: string) => screen.getByRole('button', { name });
const renderApp = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  );
const failWith = (code: number) => {
  getCurrentPosition.mockImplementation((_success, failure) => {
    failure?.({ code } as GeolocationPositionError);
  });
};

beforeEach(() => {
  fetchMock.mockImplementation(() =>
    Promise.resolve(Response.json({ expiresAt: '2027-01-21T12:00:00.000Z' })),
  );
  vi.stubGlobal('fetch', fetchMock);
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition },
  });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe('choosing a start point', () => {
  it('asks for location only after the user requests it, then shows its accuracy', async () => {
    getCurrentPosition.mockImplementation((success) => {
      success({
        coords: { latitude: 47.5701, longitude: -52.6819, accuracy: 24.6 },
      } as GeolocationPosition);
    });
    renderApp();
    expect(getCurrentPosition).not.toHaveBeenCalled();

    await userEvent.click(button('Use my location'));

    expect(screen.getByText('You are here')).toBeTruthy();
    expect(screen.getByText('Your location, accurate to about 25 m')).toBeTruthy();
    expect(screen.queryByText(/47\.5701/)).toBeNull();
  });

  it('continues with a map point after denial without prompting again', async () => {
    failWith(1);
    renderApp();
    await userEvent.click(button('Use my location'));

    expect(screen.getByText(/Location access is off/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Use my location' })).toBeNull();

    await userEvent.click(button('Choose on map'));
    screen.getByRole('application').focus();
    await userEvent.keyboard('{ArrowUp}');
    await userEvent.click(button('Set start here'));

    expect(screen.getByText('Your spot on the map')).toBeTruthy();
    expect(screen.getByTestId('start-marker')).toBeTruthy();
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it('allows a retry after a timeout', async () => {
    failWith(3);
    renderApp();
    await userEvent.click(button('Use my location'));
    expect(screen.getByText(/took too long/)).toBeTruthy();
    expect(button('Use my location')).toBeTruthy();
  });

  it('keeps a chosen point when a slower device position arrives', async () => {
    renderApp();
    await userEvent.click(button('Use my location'));
    await userEvent.click(button('Choose on map'));
    await userEvent.click(button('Set start here'));

    getCurrentPosition.mock.calls[0]?.[0]({
      coords: { latitude: 10, longitude: 10, accuracy: 5 },
    } as GeolocationPosition);

    expect(await screen.findByText('Your spot on the map')).toBeTruthy();
    expect(screen.queryByText('You are here')).toBeNull();
  });
});

it('remembers the avatar and nickname in this browser only', async () => {
  renderApp();
  await userEvent.click(button('Choose your avatar'));
  await userEvent.click(screen.getByRole('radio', { name: 'Curly black hair' }));
  await userEvent.type(screen.getByLabelText('What should I call you?'), 'Sam');
  cleanup();
  renderApp();
  expect(await screen.findByText(/, Sam! Where are we going today\?$/)).toBeTruthy();
  await userEvent.click(button('Choose your avatar'));
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Curly black hair' }).checked).toBe(
    true,
  );
  const sent = fetchMock.mock.calls.map(([, init]) => init?.body);
  expect(JSON.stringify(sent)).not.toContain('Sam');
});

it('reports an unreachable trip service and keeps the start controls usable', async () => {
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
  renderApp();
  expect(await screen.findByRole('alert', {}, { timeout: 4_000 })).toBeTruthy();
  expect(button('Choose on map').hasAttribute('disabled')).toBe(false);
});
