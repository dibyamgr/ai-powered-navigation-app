import { memo, useState } from 'react';

import type { LatLng, RoutePlan, StopCategory } from '@app/contracts';

import type { AvatarId } from '../traveller/avatar';
import { GoogleMapSurface } from './google-map-surface';
import { SchematicMap } from './schematic-map';
import type { MapSelection } from './use-map-selection';
import type { VehicleSource } from './vehicle';

export interface MapStop {
  id: string;
  location: LatLng;
  name: string;
  category?: StopCategory | undefined;
  /** Shown next to the name, once a route exists. */
  time?: string | undefined;
  /** Zero-based number in the whole trip. */
  index: number;
}

export interface MapSurfaceProps {
  /** Used once. The map then keeps its own centre and reports it. */
  initialCenter: LatLng;
  start?: LatLng | undefined;
  stops: MapStop[];
  route?: RoutePlan | undefined;
  /** Set while driving. The map then follows it instead of showing the whole route. */
  vehicle?: VehicleSource | undefined;
  avatar: AvatarId;
  isPicking: boolean;
  /** Stop that is pointed at, in the list or on the map. */
  activeStopId?: string | undefined;
  /** Moves the map once for every new object. */
  focus?: { location: LatLng } | undefined;
  onCenterChange: (center: LatLng) => void;
  onStopPoint: (id: string | undefined) => void;
  onStopSelect: (id: string) => void;
  onTap: (selection: MapSelection) => void;
}

const apiKey = import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY;
const mapId = import.meta.env.VITE_GOOGLE_MAP_ID;

/**
 * Uses Google Maps when configured and falls back to the schematic if it cannot load.
 * Google's terms forbid showing its places and routes on any other map, so the schematic
 * leaves them out.
 */
export const MapSurface = memo(function MapSurface({
  hasGoogleContent,
  ...props
}: MapSurfaceProps & { hasGoogleContent: boolean }) {
  const [googleFailed, setGoogleFailed] = useState(false);

  return (
    <div className="relative h-full w-full overflow-hidden">
      {apiKey && mapId && !googleFailed ? (
        <GoogleMapSurface
          {...props}
          apiKey={apiKey}
          mapId={mapId}
          onLoadFailure={() => {
            setGoogleFailed(true);
          }}
        />
      ) : (
        <SchematicMap
          {...props}
          {...(hasGoogleContent && { stops: [], route: undefined, start: undefined })}
          isContentHidden={hasGoogleContent}
        />
      )}
      {props.isPicking && (
        <svg
          aria-hidden
          viewBox="0 0 48 48"
          className="text-route pointer-events-none absolute top-1/2 left-1/2 size-12 -translate-1/2"
        >
          <circle cx="24" cy="24" r="10" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <path d="M24 2v14M24 32v14M2 24h14M32 24h14" stroke="currentColor" strokeWidth="2.5" />
        </svg>
      )}
    </div>
  );
});
