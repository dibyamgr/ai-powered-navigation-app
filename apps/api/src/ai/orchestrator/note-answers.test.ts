import { expect, it } from 'vitest';

import { unsupportedNumber } from './note-answers';

const EVIDENCE = 'Enforced 8 am to 6 pm. $1.75 per hour, 709-754-2489, from January 4.';

it.each([
  ['It costs $1.75 per hour until 6 pm.', undefined],
  ['Call 709-754-2489.', undefined],
  ['Free on Sundays.', undefined],
  ['It costs $1.50 per hour.', '1.50'],
  ['It ends at 18:00.', '18:00'],
  ['It costs $17.', '17'],
])('checks the numbers in "%s"', (text, invented) => {
  expect(unsupportedNumber(text, EVIDENCE)).toBe(invented);
});
