import type { Availability, Place } from '@app/contracts';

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

/** Address and attributes. Missing information is named, never guessed. */
export const PlaceFacts = ({ place }: { place: Place }) => (
  <div className="text-ink-soft text-sm">
    <p>{place.address}</p>
    <p>
      <span className={OPEN_STYLES[place.openNow]}>{OPEN_LABELS[place.openNow]}</span>.{' '}
      {PARKING_LABELS[place.accessibleParking]}.
    </p>
  </div>
);

/** Required wherever Google content appears outside a Google map. The wording is fixed. */
export const GoogleAttribution = () => (
  <p translate="no" className="text-xs whitespace-nowrap">
    Google Maps
  </p>
);
