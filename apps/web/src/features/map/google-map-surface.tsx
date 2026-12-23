import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { LatLng } from '@app/contracts';

import { Button } from '../../components/button';
import { followVehicle } from './follow-camera';
import { MapCanvas } from './map-canvas';
import { StartPin, StopPin, VehiclePin } from './map-pins';
import type { MapSurfaceProps } from './map-surface';
import { RouteLines } from './route-lines';
import type { VehiclePose, VehicleSource } from './vehicle';

const FIT_MARGIN = 64;
/** Space taken by the floating trip panel, which overlaps the map from this width up. */
const PANEL_BREAKPOINT = 768;
const PANEL_SPACE = 440;

const coveredLeft = (map: google.maps.Map) =>
  map.getDiv().clientWidth >= PANEL_BREAKPOINT ? PANEL_SPACE : 0;

interface GoogleMapSurfaceProps extends MapSurfaceProps {
  apiKey: string;
  mapId: string;
  onLoadFailure: () => void;
}

export function GoogleMapSurface({
  apiKey,
  mapId,
  initialCenter,
  start,
  stops,
  route,
  vehicle,
  onCenterChange,
  onLoadFailure,
}: GoogleMapSurfaceProps) {
  const [isFollowing, setIsFollowing] = useState(true);
  const stopFollowing = useCallback(() => {
    setIsFollowing(false);
  }, []);
  const isDriving = vehicle !== undefined;
  // Each drive begins by following, even if the last one ended with the map moved away.
  const [wasDriving, setWasDriving] = useState(isDriving);
  if (isDriving !== wasDriving) {
    setWasDriving(isDriving);
    setIsFollowing(true);
  }

  return (
    <APIProvider apiKey={apiKey}>
      <LoadFailureWatcher onLoadFailure={onLoadFailure} />
      <MapCanvas
        mapId={mapId}
        initialCenter={initialCenter}
        onCenterChange={onCenterChange}
        onDragStart={stopFollowing}
      >
        <FollowStart start={start} isRouteShown={route !== undefined} />
        {route && <RouteLayer path={route.path} vehicle={vehicle} />}
        {route && !isDriving && <FitToPath path={route.path} />}
        {start && (
          <AdvancedMarker position={start} title="Start" anchorLeft="-50%" anchorTop="-50%">
            <StartPin />
          </AdvancedMarker>
        )}
        {vehicle && <VehicleLayer vehicle={vehicle} isFollowing={isFollowing} />}
        {stops.map((stop) => (
          <AdvancedMarker key={stop.id} position={stop.location} title={stop.name}>
            <StopPin index={stop.index} />
          </AdvancedMarker>
        ))}
      </MapCanvas>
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

function RouteLayer({ path, vehicle }: { path: LatLng[]; vehicle: VehicleSource | undefined }) {
  const map = useMap();
  const isMotionReduced = useReducedMotion();
  const lines = useRef<RouteLines | undefined>(undefined);

  useEffect(() => {
    if (!map) return;
    const created = new RouteLines(map);
    lines.current = created;
    return () => {
      created.remove();
      lines.current = undefined;
    };
  }, [map]);

  useEffect(() => {
    if (map) lines.current?.show(path, !isMotionReduced);
  }, [map, path, isMotionReduced]);

  useEffect(() => {
    if (!vehicle) return;
    const unsubscribe = vehicle.subscribe((pose) => {
      lines.current?.follow(pose);
    });
    return () => {
      unsubscribe();
      // Clears the travelled part, which would otherwise stay visible after the drive.
      lines.current?.show(path, false);
    };
  }, [vehicle, path]);
  return null;
}

function VehicleLayer({ vehicle, isFollowing }: { vehicle: VehicleSource; isFollowing: boolean }) {
  const map = useMap();
  const isMotionReduced = useReducedMotion() ?? false;
  const [initialLocation] = useState(vehicle.pose.location);
  const marker = useRef<google.maps.marker.AdvancedMarkerElement>(null);
  const pin = useRef<HTMLDivElement>(null);

  // Moves the existing marker directly: a redraw through React for every frame would be wasteful.
  useEffect(() => {
    if (!map) return;
    const place = ({ location, heading }: VehiclePose) => {
      if (marker.current) marker.current.position = location;
      if (pin.current) {
        pin.current.style.transform = `rotate(${heading - (map.getHeading() ?? 0)}deg)`;
      }
    };
    place(vehicle.pose);
    const unsubscribe = vehicle.subscribe(place);
    const rotation = map.addListener('heading_changed', () => {
      place(vehicle.pose);
    });
    return () => {
      unsubscribe();
      rotation.remove();
    };
  }, [map, vehicle]);

  useEffect(() => {
    if (!map || !isFollowing) return;
    return followVehicle(map, vehicle, { getCoveredLeft: () => coveredLeft(map), isMotionReduced });
  }, [map, vehicle, isFollowing, isMotionReduced]);

  useEffect(
    () => () => {
      map?.moveCamera({ heading: 0, tilt: 0 });
    },
    [map],
  );

  return (
    <AdvancedMarker
      ref={marker}
      position={initialLocation}
      title="Your position"
      anchorLeft="-50%"
      anchorTop="-50%"
      zIndex={10}
    >
      <div ref={pin}>
        <VehiclePin />
      </div>
    </AdvancedMarker>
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
    map.fitBounds(bounds, {
      top: FIT_MARGIN,
      right: FIT_MARGIN,
      bottom: FIT_MARGIN,
      left: coveredLeft(map) + FIT_MARGIN,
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
