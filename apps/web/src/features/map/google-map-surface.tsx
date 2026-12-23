import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  Map,
  Polyline,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { useEffect } from 'react';

import type { LatLng } from '@app/contracts';

import { StartPin, StopPin } from './map-pins';
import type { MapSurfaceProps } from './map-surface';
import { useRevealedPath } from './use-revealed-path';

const FIT_MARGIN = 64;
/** Space taken by the floating trip panel, which overlaps the map from this width up. */
const PANEL_BREAKPOINT = 768;
const PANEL_SPACE = 440;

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
        defaultCenter={center}
        defaultZoom={13}
        gestureHandling="greedy"
        streetViewControl={false}
        mapTypeControl={false}
        fullscreenControl={false}
        cameraControl={false}
        zoomControl
        onCenterChanged={(event) => {
          onCenterChange(event.detail.center);
        }}
      >
        <FollowStart start={start} isRouteShown={route !== undefined} />
        {route && (
          <>
            <RouteLine path={route.path} />
            <FitToPath path={route.path} />
          </>
        )}
        {start && (
          <AdvancedMarker position={start} title="Start" anchorLeft="-50%" anchorTop="-50%">
            <StartPin />
          </AdvancedMarker>
        )}
        {stops.map((stop, index) => (
          <AdvancedMarker key={stop.id} position={stop.location} title={stop.name}>
            <StopPin index={index} />
          </AdvancedMarker>
        ))}
      </Map>
    </APIProvider>
  );
}

/** The white casing keeps the line legible over busy streets. */
function RouteLine({ path }: { path: LatLng[] }) {
  const revealed = useRevealedPath(path);
  return (
    <>
      <Polyline path={revealed} strokeColor="#ffffff" strokeWeight={9} zIndex={1} />
      <Polyline path={revealed} strokeColor="#2f3fd6" strokeWeight={5} zIndex={2} />
    </>
  );
}

/**
 * Moves the map once for each new start. The map is otherwise uncontrolled, because feeding
 * its centre back on every change would interrupt its own zoom animations.
 */
function FollowStart({
  start,
  isRouteShown,
}: {
  start: LatLng | undefined;
  isRouteShown: boolean;
}) {
  const map = useMap();
  useEffect(() => {
    if (map && start && !isRouteShown) map.panTo(start);
  }, [map, start, isRouteShown]);
  return null;
}

function FitToPath({ path }: { path: LatLng[] }) {
  const map = useMap();
  useEffect(() => {
    if (!map || path.length === 0) return;
    const bounds = new google.maps.LatLngBounds();
    for (const point of path) bounds.extend(point);
    const isPanelOverMap = map.getDiv().clientWidth >= PANEL_BREAKPOINT;
    map.fitBounds(bounds, {
      top: FIT_MARGIN,
      right: FIT_MARGIN,
      bottom: FIT_MARGIN,
      left: isPanelOverMap ? PANEL_SPACE + FIT_MARGIN : FIT_MARGIN,
    });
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
