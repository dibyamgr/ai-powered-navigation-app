import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import type { LatLng, RoutePlan } from '@app/contracts';

import { Button } from '../../components/button';
import { move } from '../../lib/geo';
import { followVehicle } from './follow-camera';
import { MapCanvas } from './map-canvas';
import type { AvatarId } from '../traveller/avatar';
import { MoverPin, StartPin, StopPin } from './map-pins';
import type { MapStop, MapSurfaceProps } from './map-surface';
import { RouteLines } from './route-lines';
import type { MapSelection } from './use-map-selection';
import type { VehiclePose, VehicleSource } from './vehicle';

const FIT_MARGIN = 64;
/** Room for the name beside a pin. */
const LABEL_SPACE = { wide: 200, narrow: 110 };
/** Space taken by the floating trip panel, which overlaps the map from this width up. */
const PANEL_BREAKPOINT = 768;
const PANEL_SPACE = 440;
const EQUATOR_METERS_PER_PIXEL = 156_543.034;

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
  avatar,
  isPicking,
  activeStopId,
  focus,
  onCenterChange,
  onStopPoint,
  onStopSelect,
  onTap,
  onLoadFailure,
}: GoogleMapSurfaceProps) {
  const [isFollowing, setIsFollowing] = useState(true);
  const stopFollowing = useCallback(() => {
    setIsFollowing(false);
  }, []);
  // Each drive or preview begins by following, even if the map was moved away in the last one.
  const [followed, setFollowed] = useState(vehicle);
  if (vehicle !== followed) {
    setFollowed(vehicle);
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
        <FocusOn focus={focus} />
        {!vehicle && <MapTaps isPicking={isPicking} onTap={onTap} />}
        {route && (
          <RouteLayer
            route={route}
            vehicle={vehicle}
            activeLeg={stops.find(({ id }) => id === activeStopId)?.index}
          />
        )}
        {route && !vehicle && <FitToPath path={route.path} />}
        {start && (
          <AdvancedMarker position={start} title="Start" anchorLeft="-50%" anchorTop="-50%">
            <div className="relative">
              <span
                aria-hidden
                className="bg-route-bright pulse-ring absolute inset-0 rounded-full"
              />
              <div className="relative">
                <StartPin avatar={avatar} size={48} />
              </div>
              <PinLabel name="Start" isActive={false} />
            </div>
          </AdvancedMarker>
        )}
        {vehicle && <VehicleLayer vehicle={vehicle} avatar={avatar} isFollowing={isFollowing} />}
        {stops.map((stop) => (
          <StopMarker
            key={stop.id}
            stop={stop}
            isActive={stop.id === activeStopId}
            onPoint={onStopPoint}
            onSelect={vehicle ? undefined : onStopSelect}
          />
        ))}
      </MapCanvas>
      {vehicle && !isFollowing && (
        <Button
          className="shadow-panel absolute bottom-8 left-1/2 -translate-x-1/2 md:left-[calc(50%+14rem)]"
          onClick={() => {
            setIsFollowing(true);
          }}
        >
          Follow again
        </Button>
      )}
    </APIProvider>
  );
}

interface StopMarkerProps {
  stop: MapStop;
  isActive: boolean;
  onPoint: (id: string | undefined) => void;
  onSelect: ((id: string) => void) | undefined;
}

const StopMarker = ({ stop, isActive, onPoint, onSelect }: StopMarkerProps) => (
  <AdvancedMarker
    position={stop.location}
    title={stop.name}
    zIndex={isActive ? 9 : 1}
    onMouseEnter={() => {
      onPoint(stop.id);
    }}
    onMouseLeave={() => {
      onPoint(undefined);
    }}
    {...(onSelect && {
      onClick: () => {
        onSelect(stop.id);
      },
    })}
  >
    <div
      className={`pin-drop relative origin-bottom transition-transform duration-200 ${isActive ? 'scale-125' : ''}`}
      style={{ animationDelay: `${stop.index * 90}ms` }}
    >
      <StopPin index={stop.index} category={stop.category} />
      <PinLabel name={stop.name} time={stop.time} isActive={isActive} />
    </div>
  </AdvancedMarker>
);

/** Lies outside the marker's box, so that the pin keeps pointing at its location. */
const PinLabel = ({
  name,
  time,
  isActive,
}: {
  name: string;
  time?: string | undefined;
  isActive: boolean;
}) => (
  <span
    className={`text-ink absolute top-1/2 left-full ml-1.5 -translate-y-1/2 rounded-xl bg-white px-2.5 py-1 text-xs leading-tight font-bold whitespace-nowrap shadow-md ${isActive ? 'ring-ink ring-2' : ''}`}
  >
    <span className={`block ${isActive ? '' : 'max-w-32 truncate'}`}>{name}</span>
    {time && <span className="text-ink-soft block tabular-nums">{time}</span>}
  </span>
);

/** Replaces the map's own window for a tapped place with a card that can change the trip. */
function MapTaps({
  isPicking,
  onTap,
}: {
  isPicking: boolean;
  onTap: (selection: MapSelection) => void;
}) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const listener = map.addListener(
      'click',
      (event: google.maps.MapMouseEvent | google.maps.IconMouseEvent) => {
        event.stop();
        const location = event.latLng?.toJSON();
        if (isPicking) {
          if (location) map.panTo(location);
        } else if ('placeId' in event && event.placeId) {
          onTap({ type: 'place', placeId: event.placeId });
        } else if (location) {
          onTap({ type: 'point', location });
        }
      },
    );
    return () => {
      listener.remove();
    };
  }, [map, isPicking, onTap]);
  return null;
}

/** Brings a place into the part of the map that the panel leaves free. */
function FocusOn({ focus }: { focus: { location: LatLng } | undefined }) {
  const map = useMap();
  useEffect(() => {
    if (!map || !focus) return;
    const { location } = focus;
    const metersPerPixel =
      (EQUATOR_METERS_PER_PIXEL * Math.cos((location.lat * Math.PI) / 180)) /
      2 ** (map.getZoom() ?? 13);
    map.panTo(move(location, -Math.PI / 2, (coveredLeft(map) / 2) * metersPerPixel));
  }, [map, focus]);
  return null;
}

interface RouteLayerProps {
  route: RoutePlan;
  vehicle: VehicleSource | undefined;
  activeLeg: number | undefined;
}

function RouteLayer({ route, vehicle, activeLeg }: RouteLayerProps) {
  const map = useMap();
  const isMotionReduced = useReducedMotion() ?? false;
  const lines = useRef<RouteLines | undefined>(undefined);

  useEffect(() => {
    if (!map) return;
    const created = new RouteLines(map, isMotionReduced);
    lines.current = created;
    return () => {
      created.remove();
      lines.current = undefined;
    };
  }, [map, isMotionReduced]);

  useEffect(() => {
    if (!map) return;
    lines.current?.show(route, !vehicle);
    return vehicle?.subscribe((pose) => {
      lines.current?.follow(pose);
    });
  }, [map, isMotionReduced, route, vehicle]);

  useEffect(() => {
    lines.current?.highlight(vehicle ? undefined : activeLeg);
  }, [vehicle, activeLeg]);
  return null;
}

interface VehicleLayerProps {
  vehicle: VehicleSource;
  avatar: AvatarId;
  isFollowing: boolean;
}

function VehicleLayer({ vehicle, avatar, isFollowing }: VehicleLayerProps) {
  const map = useMap();
  const isMotionReduced = useReducedMotion() ?? false;
  const [initialLocation] = useState(vehicle.pose.location);
  const subscribe = useCallback((onChange: () => void) => vehicle.subscribe(onChange), [vehicle]);
  // Redraws only when the way of moving changes, not with every position.
  const mover = useSyncExternalStore(subscribe, () => vehicle.pose.mover);
  const marker = useRef<google.maps.marker.AdvancedMarkerElement>(null);
  const pin = useRef<HTMLDivElement>(null);

  // Moves the existing marker directly: a redraw through React for every frame would be wasteful.
  useEffect(() => {
    if (!map) return;
    const place = ({ location, heading }: VehiclePose) => {
      if (marker.current) marker.current.position = location;
      if (!pin.current) return;
      const turned = heading - (map.getHeading() ?? 0);
      // Vehicles are seen from above. A person stays upright.
      pin.current.style.transform = mover === 'walker' ? '' : `rotate(${turned}deg)`;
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
  }, [map, vehicle, mover]);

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
      title={vehicle.label}
      anchorLeft="-50%"
      anchorTop="-50%"
      zIndex={10}
    >
      <div ref={pin}>
        <MoverPin mover={mover} avatar={avatar} />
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
      right: coveredLeft(map) > 0 ? LABEL_SPACE.wide : LABEL_SPACE.narrow,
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
