import { useMutation } from '@tanstack/react-query';
import { Coffee, Fuel, Pill, Search, ShoppingBasket } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useId, useState } from 'react';

import { PlaceSearchResultSchema } from '@app/contracts';
import type { Availability, LatLng, Place, PlaceSearchRequest, StopCategory } from '@app/contracts';

import { Button } from '../../components/button';
import { ErrorNotice } from '../../components/error-notice';
import { apiRequest } from '../../lib/api-client';

const CATEGORIES: {
  category: StopCategory;
  label: string;
  query: string;
  icon: LucideIcon;
}[] = [
  { category: 'fuel', label: 'Fuel', query: 'fuel', icon: Fuel },
  { category: 'pharmacy', label: 'Pharmacy', query: 'pharmacy', icon: Pill },
  { category: 'coffee', label: 'Coffee', query: 'coffee', icon: Coffee },
  { category: 'grocery', label: 'Groceries', query: 'grocery', icon: ShoppingBasket },
];

const OPEN_LABELS: Record<Availability, string> = {
  yes: 'Open now',
  no: 'Closed now',
  unknown: 'Opening hours unknown',
};
const OPEN_STYLES: Record<Availability, string> = {
  yes: 'text-open font-semibold',
  no: 'text-alert font-semibold',
  unknown: '',
};
const PARKING_LABELS: Record<Availability, string> = {
  yes: 'Accessible parking',
  no: 'No accessible parking',
  unknown: 'Accessible parking unknown',
};

interface PlaceSearchProps {
  label: string;
  /** Read when a search starts, so that moving the map does not redraw the form. */
  getNear: () => LatLng;
  selectLabel: string;
  showCategories?: boolean;
  onSelect: (place: Place, category: StopCategory) => void;
}

export function PlaceSearch({
  label,
  getNear,
  selectLabel,
  showCategories = false,
  onSelect,
}: PlaceSearchProps) {
  const inputId = useId();
  const [query, setQuery] = useState('');
  const search = useMutation({
    mutationFn: ({
      category: _category,
      ...body
    }: PlaceSearchRequest & { category: StopCategory }) =>
      apiRequest('/api/places/search', PlaceSearchResultSchema, { method: 'POST', body }),
  });
  const places = search.data?.places;

  return (
    <div className="space-y-3">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (query.trim().length >= 2)
            search.mutate({ query, near: getNear(), category: 'other' });
        }}
      >
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-semibold">
          {label}
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            type="search"
            autoComplete="off"
            maxLength={200}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
            className="border-line hover:border-ink-soft min-h-11 min-w-0 flex-1 rounded-lg border bg-white px-3"
          />
          <Button type="submit" variant="secondary" aria-label="Search" disabled={search.isPending}>
            <Search aria-hidden size={18} />
          </Button>
        </div>
      </form>

      {showCategories && (
        <div role="group" aria-label="Search by category" className="grid grid-cols-4 gap-2">
          {CATEGORIES.map(({ category, label: name, query: text, icon: Icon }) => (
            <Button
              key={category}
              variant="secondary"
              className="flex-col gap-1! px-1! py-2"
              disabled={search.isPending}
              onClick={() => {
                search.mutate({ query: text, near: getNear(), category });
              }}
            >
              <Icon aria-hidden size={20} />
              {name}
            </Button>
          ))}
        </div>
      )}

      <div role="status" className="text-sm">
        {search.isPending && 'Searching…'}
        {places?.length === 0 && 'No places found. Try a different name or address.'}
      </div>
      {search.error && <ErrorNotice error={search.error} />}

      {places && places.length > 0 && (
        <ul className="divide-line divide-y">
          {places.map((place) => (
            <li key={place.placeId} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1 text-sm">
                <p className="text-base leading-snug font-bold">{place.name}</p>
                <p className="text-ink-soft">{place.address}</p>
                <p className="text-ink-soft">
                  <span className={OPEN_STYLES[place.openNow]}>{OPEN_LABELS[place.openNow]}</span>.{' '}
                  {PARKING_LABELS[place.accessibleParking]}.
                </p>
              </div>
              <Button
                variant="secondary"
                aria-label={`${selectLabel} ${place.name}`}
                onClick={() => {
                  onSelect(place, search.variables?.category ?? 'other');
                  search.reset();
                  setQuery('');
                }}
              >
                {selectLabel}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {places?.some((place) => place.source === 'google') && <GoogleAttribution />}
    </div>
  );
}

/** Required wherever Google content appears outside a Google map. The wording is fixed. */
export const GoogleAttribution = () => (
  <p translate="no" className="text-xs whitespace-nowrap">
    Google Maps
  </p>
);
