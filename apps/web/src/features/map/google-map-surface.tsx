import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  Map,
  Polyline,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { useEffect, useState } from 'react';

import type { LatLng } from '@app/contracts';

import { Button } from '../../components/button';
import { PositionPin, StartPin, StopPin } from './map-pins';
import type { MapSurfaceProps } from './map-surface';
import { useRevealedPath } from './use-revealed-path';

const FIT_MARGIN = 64;
/** Space taken by the floating trip panel, which overlaps the map from this width up. */
const PANEL_BREAKPOINT = 768;
const PANEL_SPACE = 440;
const DRIVING_ZOOM = 16;
/** Width of the world in pixels at zoom level 0. */
const WORLD_PIXELS = 256;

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
  position,
  onCenterChange,
  onLoadFailure,
}: GoogleMapSurfaceProps) {
  const [isFollowing, setIsFollowing] = useState(true);
  const isDriving = position !== undefined;
  // Each drive begins by following, even if the last one ended with the map moved away.
  const [wasDriving, setWasDriving] = useState(isDriving);
  if (isDriving !== wasDriving) {
    setWasDriving(isDriving);
    setIsFollowing(true);
  }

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
        onDragstart={() => {
          setIsFollowing(false);
        }}
        onCenterChanged={(event) => {
          onCenterChange(event.detail.center);
        }}
      >
        <FollowStart start={start} isRouteShown={route !== undefined} />
        {route && (
          <>
            <RouteLine path={route.path} />
            {!isDriving && <FitToPath path={route.path} />}
          </>
        )}
        {start && (
          <AdvancedMarker position={start} title="Start" anchorLeft="-50%" anchorTop="-50%">
            <StartPin />
          </AdvancedMarker>
        )}
        {position && (
          <>
            {isFollowing && <FollowPosition position={position} />}
            <AdvancedMarker
              position={position}
              title="Your position"
              anchorLeft="-50%"
              anchorTop="-50%"
              zIndex={10}
            >
              <PositionPin />
            </AdvancedMarker>
          </>
        )}
        {stops.map((stop) => (
          <AdvancedMarker key={stop.id} position={stop.location} title={stop.name}>
            <StopPin index={stop.index} />
          </AdvancedMarker>
        ))}
      </Map>
      {isDriving && !isFollowing && (
        <Button
          className="shadow-panel absolute top-4 right-4"
          onClick={() => {
            setIsFollowing(true);
          }}
        >
          Follow my position
        </Button>
      )}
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

/** Keeps the position centred in the part of the map that the panel leaves free. */
function FollowPosition({ position }: { position: LatLng }) {
  const map = useMap();
  useEffect(() => {
    map?.setZoom(DRIVING_ZOOM);
  }, [map]);
  useEffect(() => {
    if (!map) return;
    const isPanelOverMap = map.getDiv().clientWidth >= PANEL_BREAKPOINT;
    const degreesPerPixel = 360 / (WORLD_PIXELS * 2 ** (map.getZoom() ?? DRIVING_ZOOM));
    const shift = isPanelOverMap ? (PANEL_SPACE / 2) * degreesPerPixel : 0;
    map.panTo({ lat: position.lat, lng: position.lng - shift });
  }, [map, position]);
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
