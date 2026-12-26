import { expect, it } from 'vitest';

import { LOCAL_NOTES } from './local-notes';

it('gives every note a unique ID, a secure source and a valid date', () => {
  expect(new Set(LOCAL_NOTES.map(({ id }) => id)).size).toBe(LOCAL_NOTES.length);
  for (const { url, asOf } of LOCAL_NOTES) {
    expect(url).toMatch(/^https:/);
    expect(Date.parse(asOf)).not.toBeNaN();
  }
});
