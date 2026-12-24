import { legColor } from './leg-colors';

/** Matches the numbered pin on the map. */
export const StopNumber = ({ index }: { index: number }) => (
  <span
    aria-hidden
    style={{ backgroundColor: legColor(index) }}
    className="grid size-8 shrink-0 place-items-center rounded-full font-bold text-white tabular-nums"
  >
    {index + 1}
  </span>
);
