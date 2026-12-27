import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { MapSurface } from './map-surface';
import streets from './st-johns-map.json';
import { covers } from './street-layer';

afterEach(cleanup);

const DOWNTOWN = { lat: 47.5615, lng: -52.7126 };

const show = (center = DOWNTOWN) =>
  render(
    <MapSurface
      initialCenter={center}
      stops={[]}
      isPicking={false}
      avatar="maple"
      hasGoogleContent={false}
      onCenterChange={() => undefined}
      onStopPoint={() => undefined}
      onStopSelect={() => undefined}
      onTap={() => undefined}
    />,
  );

describe('offline street map', () => {
  it('shows streets with the credit that their license requires', async () => {
    show();
    expect(await screen.findByTestId('street-map')).toBeTruthy();
    const credit = screen.getByRole('link', { name: '© OpenStreetMap contributors' });
    expect(credit.getAttribute('href')).toBe('https://www.openstreetmap.org/copyright');
    expect(streets.license).toContain('Open Database License');
  });

  it('names streets once the map is close enough', async () => {
    show();
    await screen.findByTestId('street-map');
    expect(screen.queryByText('Water Street')).toBeNull();
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' });
    for (let step = 0; step < 4; step += 1) fireEvent.click(zoomIn);
    const names = streets.streets.map(({ name }) => name);
    const shown = screen.getByTestId('street-map').querySelectorAll('text');
    expect([...shown].some(({ textContent }) => names.includes(textContent))).toBe(true);
  });

  it('says so when the view is outside the stored area', async () => {
    const toronto = { lat: 43.65, lng: -79.38 };
    expect(covers(streets, DOWNTOWN)).toBe(true);
    expect(covers(streets, toronto)).toBe(false);
    show(toronto);
    expect(await screen.findByText(/covers St. John’s only/)).toBeTruthy();
  });
});
