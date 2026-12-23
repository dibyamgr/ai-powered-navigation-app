import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  Map,
  Pin,
  Polyline,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { useEffect } from 'react';

import type { LatLng } from '@app/contracts';

import type { MapSurfaceProps } from './map-surface';

interface GoogleMapSurfaceProps extends MapSurfaceProps {
  apiKey: string;
  mapId: string;
  onLoadFailure: () => void;
}

export function GoogleMapSurface({
  apiKey,
  mapId,
  center,
  start,
  stops,
  route,
  onCenterChange,
  onLoadFailure,
}: GoogleMapSurfaceProps) {
  return (
    <APIProvider apiKey={apiKey}>
      <LoadFailureWatcher onLoadFailure={onLoadFailure} />
      <Map
        mapId={mapId}
        center={center}
        defaultZoom={13}
        gestureHandling="greedy"
        streetViewControl={false}
        mapTypeControl={false}
        onCenterChanged={(event) => {
          onCenterChange(event.detail.center);
        }}
      >
        {route && (
          <>
            <Polyline path={route.path} strokeColor="#12303a" strokeWeight={6} />
            <FitToPath path={route.path} />
          </>
        )}
        {start && <AdvancedMarker position={start} title="Start" />}
        {stops.map((stop, index) => (
          <AdvancedMarker key={stop.id} position={stop.location} title={stop.name}>
            <Pin background="#b83a1c" borderColor="#12303a" glyphColor="#ffffff">
              {index + 1}
            </Pin>
          </AdvancedMarker>
        ))}
      </Map>
    </APIProvider>
  );
}

function FitToPath({ path }: { path: LatLng[] }) {
  const map = useMap();
  useEffect(() => {
    if (!map || path.length === 0) return;
    const bounds = new google.maps.LatLngBounds();
    for (const point of path) bounds.extend(point);
    map.fitBounds(bounds, 64);
  }, [map, path]);
  return null;
}

function LoadFailureWatcher({ onLoadFailure }: { onLoadFailure: () => void }) {
  const status = useApiLoadingStatus();
  useEffect(() => {
    if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
      onLoadFailure();
    }
  }, [status, onLoadFailure]);
  return null;
}
