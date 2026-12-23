import type { Availability, Place, StopCategory } from '@app/contracts';

export interface SamplePlace extends Place {
  category: StopCategory;
}

export const sample = (
  id: string,
  name: string,
  category: StopCategory,
  lat: number,
  lng: number,
  openNow: Availability = 'yes',
  accessibleParking: Availability = 'unknown',
): SamplePlace => ({
  placeId: `fake:${id}`,
  name,
  address: 'Sample address, St. John’s',
  location: { lat, lng },
  openNow,
  accessibleParking,
  source: 'fake',
  category,
});

/** Invented businesses for offline use. None of them exists at these coordinates. */
export const SAMPLE_PLACES: SamplePlace[] = [
  sample('harbour-fuel', 'Harbour Fuel', 'fuel', 47.5562, -52.7201, 'yes', 'yes'),
  sample('hilltop-fuel', 'Hilltop Fuel', 'fuel', 47.5781, -52.7352, 'yes', 'no'),
  sample('eastside-charging', 'Eastside Charging', 'charging', 47.5839, -52.7012, 'yes', 'yes'),
  sample('lantern-pharmacy', 'Lantern Pharmacy', 'pharmacy', 47.5648, -52.7304, 'yes', 'yes'),
  sample('quay-pharmacy', 'Quay Pharmacy', 'pharmacy', 47.5595, -52.7093, 'no'),
  sample('driftwood-coffee', 'Driftwood Coffee', 'coffee', 47.5667, -52.7068),
  sample('kettle-coffee', 'Kettle Coffee', 'coffee', 47.5723, -52.7241, 'unknown'),
  sample('capelin-kitchen', 'Capelin Kitchen', 'food', 47.5631, -52.7119, 'yes', 'no'),
  sample('juniper-grocery', 'Juniper Grocery', 'grocery', 47.5512, -52.7336, 'yes', 'yes'),
  sample('lower-lot-parking', 'Lower Lot Parking', 'parking', 47.5611, -52.7058, 'yes', 'yes'),
  sample('north-clinic', 'North Clinic', 'other', 47.5862, -52.7298, 'yes', 'yes'),
  sample('south-clinic', 'South Clinic', 'other', 47.5421, -52.7187),
  sample('breakwater-museum', 'Breakwater Museum', 'other', 47.5703, -52.6931, 'no', 'yes'),
  sample('spruce-library', 'Spruce Library', 'other', 47.5487, -52.7442, 'yes', 'yes'),
];
