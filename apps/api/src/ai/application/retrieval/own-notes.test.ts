import { expect, it } from 'vitest';

import { ownPassages } from './own-notes';

it('dates a note by the calendar of the traveller', () => {
  const note = {
    id: '1',
    title: 'hotel.pdf',
    text: 'Check-in is from 3 pm.',
    createdAt: new Date('2026-12-26T03:12:00Z'),
  };
  const dateIn = (timeZone: string) => ownPassages([note], timeZone)[0]?.asOf;
  expect(dateIn('America/St_Johns')).toBe('2026-12-25');
  expect(dateIn('UTC')).toBe('2026-12-26');
});
