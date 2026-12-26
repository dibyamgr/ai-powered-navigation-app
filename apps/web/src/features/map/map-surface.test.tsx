import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { MapSurface } from './map-surface';

afterEach(cleanup);

it.each([
  [true, 0],
  [false, 1],
])('with Google content %s, the fallback map shows %i stops', (hasGoogleContent, count) => {
  render(
    <MapSurface
      initialCenter={{ lat: 47.56, lng: -52.71 }}
      stops={[{ id: '1', name: 'Stop', index: 0, location: { lat: 47.56, lng: -52.72 } }]}
      isPicking={false}
      avatar="maple"
      hasGoogleContent={hasGoogleContent}
      onCenterChange={() => undefined}
      onStopPoint={() => undefined}
      onStopSelect={() => undefined}
      onTap={() => undefined}
    />,
  );
  expect(screen.queryAllByTestId('stop-marker')).toHaveLength(count);
});
