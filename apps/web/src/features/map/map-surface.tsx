import { useState } from 'react';

import type { LatLng } from '@app/contracts';

import { GoogleMapSurface } from './google-map-surface';
import { SchematicMap } from './schematic-map';

export interface MapSurfaceProps {
  center: LatLng;
  start?: LatLng | undefined;
  onCenterChange: (center: LatLng) => void;
}

const apiKey = import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY;
const mapId = import.meta.env.VITE_GOOGLE_MAP_ID;

/** Uses Google Maps when configured and falls back to the schematic if it cannot load. */
export function MapSurface({ isPicking, ...props }: MapSurfaceProps & { isPicking: boolean }) {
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
        <SchematicMap {...props} />
      )}
      {isPicking && (
        <svg
          aria-hidden
          viewBox="0 0 48 48"
          className="text-signal pointer-events-none absolute top-1/2 left-1/2 size-12 -translate-1/2"
        >
          <circle cx="24" cy="24" r="10" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <path d="M24 2v14M24 32v14M2 24h14M32 24h14" stroke="currentColor" strokeWidth="2.5" />
        </svg>
      )}
    </div>
  );
}
