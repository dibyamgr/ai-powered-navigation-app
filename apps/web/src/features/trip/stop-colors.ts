/** Fills that keep white numerals readable, ordered so that neighbours differ clearly. */
const STOP_COLORS = [
  '#c8202f',
  '#0c7a5f',
  '#b84a00',
  '#7a35b0',
  '#08708f',
  '#bd1a5b',
  '#4d6b00',
  '#8a4b20',
  '#14212b',
];

/** Shared by the trip list and the map, so a stop is recognisable in both. */
export const stopColor = (index: number): string =>
  STOP_COLORS[index % STOP_COLORS.length] ?? '#14212b';
