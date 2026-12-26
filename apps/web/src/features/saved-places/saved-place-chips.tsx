import type { Place, SavedPlace } from '@app/contracts';

import { PlaceIcon } from './place-icon';

interface SavedPlaceChipsProps {
  places: SavedPlace[];
  /** Completes the accessible name, as in "Go to Home". */
  action: string;
  onSelect: (place: Place) => void;
}

/** One tap for the places a traveller uses most. */
export function SavedPlaceChips({ places, action, onSelect }: SavedPlaceChipsProps) {
  const known = places.flatMap(({ id, label, place }) => (place ? [{ id, label, place }] : []));
  if (known.length === 0) return null;
  return (
    <ul aria-label="Your places" className="flex flex-wrap gap-2">
      {known.map(({ id, label, place }) => {
        return (
          <li key={id}>
            <button
              type="button"
              aria-label={`${action} ${label}`}
              title={place.name}
              onClick={() => {
                onSelect(place);
              }}
              className="border-line hover:border-route flex min-h-11 items-center gap-2 rounded-full border bg-white px-4 text-sm font-semibold transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <PlaceIcon label={label} size={16} className="text-route" />
              {label}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
