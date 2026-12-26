import { Bus, Car, Footprints } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import type { RouteLeg, TravelMode } from '@app/contracts';

interface ModeText {
  label: string;
  icon: LucideIcon;
  /** Follows a duration, as in "12 min driving". */
  travelling: string;
  /** Precedes a place, as in "Driving to North Clinic". */
  headingTo: string;
  simulate: string;
}

export const TRAVEL_MODES: Record<TravelMode, ModeText> = {
  drive: {
    label: 'Car',
    icon: Car,
    travelling: 'driving',
    headingTo: 'Driving to',
    simulate: 'Simulate drive',
  },
  walk: {
    label: 'Walk',
    icon: Footprints,
    travelling: 'walking',
    headingTo: 'Walking to',
    simulate: 'Simulate walk',
  },
  transit: {
    label: 'Bus',
    icon: Bus,
    travelling: 'by bus',
    headingTo: 'On the way to',
    simulate: 'Simulate bus trip',
  },
};

const isRidden = ({ segments }: RouteLeg) => segments?.some(({ kind }) => kind === 'ride') ?? false;

/** A trip planned by bus is a walk wherever no bus runs. */
export const actualMode = (mode: TravelMode, legs: RouteLeg[]): TravelMode =>
  mode === 'transit' && !legs.some(isRidden) ? 'walk' : mode;
