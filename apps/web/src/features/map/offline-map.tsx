import { Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

import type { LatLng } from '@app/contracts';

import { IconButton } from '../../components/icon-button';
import { Avatar } from '../traveller/avatar';
import { MoverPin, StopPin } from './map-pins';
import type { MapSurfaceProps } from './map-surface';
import { routePieces } from './route-pieces';
import { StreetLayer, covers, useStreetMap } from './street-layer';

const VIEW_SIZE = 1000;
const DEFAULT_UNITS_PER_DEGREE = 10_000;
/** Share of the view a fitted route may fill, leaving room for its markers. */
const FIT_UNITS = VIEW_SIZE * 0.6;
const KEY_STEP_UNITS = 50;
/** Close enough to read street names while following a trip. */
const FOLLOW_UNITS_PER_DEGREE = 45_000;
const MIN_ZOOM_UNITS = 5_000;
const MAX_ZOOM_UNITS = 200_000;
/** Zoom for one step of a mouse wheel, as a power of two. */
const WHEEL_STEP = -1 / 400;
/** Movements shorter than this are taps, in screen pixels. */
const TAP_PIXELS = 5;

const KEY_DIRECTIONS: Partial<Record<string, [x: number, y: number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Longitude degrees narrow towards the poles; the floor avoids dividing by zero there. */
const lngScale = (lat: number, scale: number) =>
  scale * Math.max(Math.cos((lat * Math.PI) / 180), 0.01);

export function project(point: LatLng, center: LatLng, scale = DEFAULT_UNITS_PER_DEGREE) {
  return {
    x: (point.lng - center.lng) * lngScale(center.lat, scale),
    y: (center.lat - point.lat) * scale,
  };
}

export function pan(
  center: LatLng,
  dx: number,
  dy: number,
  scale = DEFAULT_UNITS_PER_DEGREE,
): LatLng {
  const lng = center.lng + dx / lngScale(center.lat, scale);
  return {
    lat: Math.min(85, Math.max(-85, center.lat - dy / scale)),
    lng: ((((lng + 180) % 360) + 360) % 360) - 180,
  };
}

/** Centre and scale that show every point; never closer than the default scale. */
export function fit(points: LatLng[]): { center: LatLng; scale: number } | undefined {
  if (points.length === 0) return undefined;
  const lats = points.map((point) => point.lat);
  const lngs = points.map((point) => point.lng);
  const [south, north] = [Math.min(...lats), Math.max(...lats)];
  const [west, east] = [Math.min(...lngs), Math.max(...lngs)];
  const center = { lat: (south + north) / 2, lng: (west + east) / 2 };

  let scale = DEFAULT_UNITS_PER_DEGREE;
  while (Math.max(north - south, east - west) * scale > FIT_UNITS) scale /= 2;
  return { center, scale };
}

/**
 * Used without Google Maps. It shows the streets of St. John's from OpenStreetMap, which allows its
 * data to be stored. Routes are not matched to them.
 */
export function OfflineMap({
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
  isContentHidden,
}: MapSurfaceProps & { isContentHidden: boolean }) {
  const streets = useStreetMap();
  const dragFrom = useRef<{ x: number; y: number } | null>(null);
  const pressed = useRef<{ x: number; y: number; stopId: string | undefined } | null>(null);
  const [center, setCenter] = useState(start ?? initialCenter);
  const [pose, setPose] = useState(vehicle?.pose);
  const [scale, setScale] = useState(DEFAULT_UNITS_PER_DEGREE);
  const [fittedRoute, setFittedRoute] = useState(route);
  const [isFollowing, setIsFollowing] = useState(false);
  if (Boolean(vehicle) !== isFollowing) {
    setIsFollowing(Boolean(vehicle));
    if (vehicle) setScale(FOLLOW_UNITS_PER_DEGREE);
  }
  if (route !== fittedRoute || (isFollowing && !vehicle)) {
    setFittedRoute(route);
    const view = !vehicle && route && fit(route.path);
    if (view) {
      setScale(view.scale);
      setCenter(view.center);
    }
  }
  const [focused, setFocused] = useState(focus);
  if (focus !== focused) {
    setFocused(focus);
    if (focus) setCenter(focus.location);
  }
  // Follow a newly chosen start while leaving later panning to the user.
  const [followedStart, setFollowedStart] = useState(start);
  if (start !== followedStart) {
    setFollowedStart(start);
    if (start && !route) setCenter(start);
  }

  useEffect(() => {
    onCenterChange(center);
  }, [center, onCenterChange]);

  useEffect(
    () =>
      vehicle?.subscribe((next) => {
        setPose(next);
        setCenter(next.location);
      }),
    [vehicle],
  );

  const marker = start && project(start, center, scale);
  const shown = pose ?? vehicle?.pose;
  const driver = vehicle && shown && project(shown.location, center, scale);
  const isUpright = shown?.mover === 'walker';
  const pieces = route && routePieces(route);
  const pointsOf = (path: LatLng[]) =>
    path
      .map((point) => project(point, center, scale))
      .map(({ x, y }) => `${x},${y}`)
      .join(' ');

  let notice = 'Straight lines, not roads.';
  if (streets && !covers(streets, center)) notice = 'This offline map covers St. John’s only.';
  if (isContentHidden) {
    notice = 'Google Maps could not load, so your route is shown as a list only.';
  }

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const { clientX: x, clientY: y, target } = event;
    dragFrom.current = { x, y };
    const stop = target instanceof Element ? target.closest('[data-stop-id]') : null;
    pressed.current = { x, y, stopId: stop?.getAttribute('data-stop-id') ?? undefined };
  };

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!dragFrom.current) return;
    const { width, height } = event.currentTarget.getBoundingClientRect();
    const unitsPerPixel = VIEW_SIZE / Math.max(width, height);
    const dx = (dragFrom.current.x - event.clientX) * unitsPerPixel;
    const dy = (dragFrom.current.y - event.clientY) * unitsPerPixel;
    dragFrom.current = { x: event.clientX, y: event.clientY };
    setCenter(pan(center, dx, dy, scale));
  };

  const endDrag = () => {
    dragFrom.current = null;
    pressed.current = null;
  };

  const handlePointerUp = (event: PointerEvent<SVGSVGElement>) => {
    const from = pressed.current;
    endDrag();
    if (!from || vehicle || isPicking) return;
    if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > TAP_PIXELS) return;
    if (from.stopId) {
      onStopSelect(from.stopId);
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    const unitsPerPixel = VIEW_SIZE / Math.max(box.width, box.height);
    const dx = (event.clientX - box.left - box.width / 2) * unitsPerPixel;
    const dy = (event.clientY - box.top - box.height / 2) * unitsPerPixel;
    onTap({ type: 'point', location: pan(center, dx, dy, scale) });
  };

  const zoomBy = (steps: number) => {
    setScale((current) =>
      Math.min(MAX_ZOOM_UNITS, Math.max(Math.min(MIN_ZOOM_UNITS, current), current * 2 ** steps)),
    );
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === '+' || event.key === '-') zoomBy(event.key === '+' ? 1 : -1);
    const direction = KEY_DIRECTIONS[event.key];
    if (!direction) return;
    event.preventDefault();
    setCenter(pan(center, direction[0] * KEY_STEP_UNITS, direction[1] * KEY_STEP_UNITS, scale));
  };

  return (
    <div
      role="application"
      aria-label="Offline map of St. John’s. Use the arrow keys to move, plus and minus to zoom."
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="bg-mist h-full w-full"
    >
      <svg
        viewBox={`${-VIEW_SIZE / 2} ${-VIEW_SIZE / 2} ${VIEW_SIZE} ${VIEW_SIZE}`}
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={endDrag}
        onWheel={(event) => {
          zoomBy(event.deltaY * WHEEL_STEP);
        }}
      >
        {streets && (
          <StreetLayer
            map={streets}
            scale={scale}
            reach={VIEW_SIZE / 2}
            project={(point) => project(point, center, scale)}
          />
        )}
        {pieces?.map(({ from, to, color, isWalked }) => (
          <polyline
            key={from}
            points={pointsOf(route?.path.slice(from, to + 1) ?? [])}
            fill="none"
            stroke={color}
            strokeWidth={isWalked ? 7 : 6}
            strokeLinejoin="round"
            strokeLinecap={isWalked ? 'round' : undefined}
            strokeDasharray={isWalked ? '0.1 13' : '14 9'}
            data-testid="route-line"
          />
        ))}
        {marker && (
          <g transform={`translate(${marker.x} ${marker.y})`} data-testid="start-marker">
            <circle r="23" className="fill-route" />
            <svg x="-20" y="-20" width="40" height="40">
              <Avatar id={avatar} size={40} />
            </svg>
          </g>
        )}
        {driver && (
          <g
            transform={`translate(${driver.x} ${driver.y}) ${isUpright ? '' : `rotate(${shown.heading})`} translate(-23 -36)`}
            data-testid="position-marker"
          >
            <MoverPin mover={shown.mover} avatar={avatar} />
          </g>
        )}
        {stops.map((stop) => {
          const { x, y } = project(stop.location, center, scale);
          return (
            <g
              key={stop.id}
              data-stop-id={stop.id}
              transform={`translate(${x} ${y}) scale(${stop.id === activeStopId ? 1.25 : 1}) translate(-21 -50)`}
              className="cursor-pointer"
              data-testid="stop-marker"
              onPointerEnter={() => {
                onStopPoint(stop.id);
              }}
              onPointerLeave={() => {
                onStopPoint(undefined);
              }}
            >
              <title>{stop.name}</title>
              <StopPin index={stop.index} category={stop.category} />
            </g>
          );
        })}
      </svg>
      {/* While following a trip, this room belongs to the instructions. */}
      {!vehicle && (
        <div className="bg-surface absolute top-1/2 right-3 flex -translate-y-1/2 flex-col rounded-xl shadow-md">
          <IconButton
            label="Zoom in"
            disabled={scale >= MAX_ZOOM_UNITS}
            onClick={() => {
              zoomBy(1);
            }}
          >
            <Plus aria-hidden size={18} />
          </IconButton>
          <IconButton
            label="Zoom out"
            disabled={scale <= MIN_ZOOM_UNITS}
            onClick={() => {
              zoomBy(-1);
            }}
          >
            <Minus aria-hidden size={18} />
          </IconButton>
        </div>
      )}
      <p className="bg-surface absolute right-3 bottom-3 max-w-80 rounded-lg px-2 py-1 text-xs">
        {notice}{' '}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          © OpenStreetMap contributors
        </a>
      </p>
    </div>
  );
}
