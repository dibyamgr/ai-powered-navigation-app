import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

import type { LatLng } from '@app/contracts';

import { StartPin, StopPin, VehiclePin } from './map-pins';
import type { MapSurfaceProps } from './map-surface';

const VIEW_SIZE = 1000;
const DEFAULT_UNITS_PER_DEGREE = 10_000;
/** Grid spacing at the default scale; doubled for each step out. */
const GRID_UNITS = 100;
/** Share of the view a fitted route may fill, leaving room for its markers. */
const FIT_UNITS = VIEW_SIZE * 0.6;
const GRID_REACH = 12;
const KEY_STEP_UNITS = 50;
/** Keeps grid labels clear of the centre crosshair. */
const LABEL_OFFSET = 70;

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

const gridAround = (value: number, step: number) =>
  Array.from(
    { length: GRID_REACH * 2 + 1 },
    (_, i) => (Math.round(value / step) + i - GRID_REACH) * step,
  );

/** Coordinate grid used without Google Maps. It shows positions only, never roads. */
export function SchematicMap({
  initialCenter,
  start,
  stops,
  route,
  vehicle,
  onCenterChange,
  isContentHidden,
}: MapSurfaceProps & { isContentHidden: boolean }) {
  const dragFrom = useRef<{ x: number; y: number } | null>(null);
  const [center, setCenter] = useState(start ?? initialCenter);
  const [pose, setPose] = useState(vehicle?.pose);
  const [scale, setScale] = useState(DEFAULT_UNITS_PER_DEGREE);
  const [fittedRoute, setFittedRoute] = useState(route);
  if (route !== fittedRoute) {
    setFittedRoute(route);
    const view = route && fit(route.path);
    if (view) {
      setScale(view.scale);
      setCenter(view.center);
    }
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

  const grid = GRID_UNITS / scale;
  const marker = start && project(start, center, scale);
  const driver = vehicle && project((pose ?? vehicle.pose).location, center, scale);
  const routePoints = route?.path.map((point) => {
    const { x, y } = project(point, center, scale);
    return `${x},${y}`;
  });

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragFrom.current = { x: event.clientX, y: event.clientY };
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
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    const direction = KEY_DIRECTIONS[event.key];
    if (!direction) return;
    event.preventDefault();
    setCenter(pan(center, direction[0] * KEY_STEP_UNITS, direction[1] * KEY_STEP_UNITS, scale));
  };

  return (
    <div
      role="application"
      aria-label="Coordinate map. Use the arrow keys to move."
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
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <g className="stroke-line fill-ink-soft select-none" strokeWidth="1.5">
          {gridAround(center.lat, grid).map((lat) => {
            const { y } = project({ lat, lng: center.lng }, center, scale);
            return (
              <g key={lat.toFixed(2)}>
                <line x1={-600} x2={600} y1={y} y2={y} />
                <text x={LABEL_OFFSET} y={y - 5} fontSize="13" stroke="none">
                  {lat.toFixed(2)}°
                </text>
              </g>
            );
          })}
          {gridAround(center.lng, grid).map((lng) => {
            const { x } = project({ lat: center.lat, lng }, center, scale);
            return (
              <g key={lng.toFixed(2)}>
                <line x1={x} x2={x} y1={-600} y2={600} />
                <text x={x + 5} y={LABEL_OFFSET} fontSize="13" stroke="none">
                  {lng.toFixed(2)}°
                </text>
              </g>
            );
          })}
        </g>
        {routePoints && (
          <polyline
            points={routePoints.join(' ')}
            fill="none"
            className="stroke-route"
            strokeWidth="6"
            strokeLinejoin="round"
            strokeDasharray="14 9"
            data-testid="route-line"
          />
        )}
        {marker && (
          <g transform={`translate(${marker.x - 14} ${marker.y - 14})`} data-testid="start-marker">
            <StartPin />
          </g>
        )}
        {driver && (
          <g
            transform={`translate(${driver.x} ${driver.y}) rotate(${(pose ?? vehicle.pose).heading}) translate(-22 -22)`}
            data-testid="position-marker"
          >
            <VehiclePin />
          </g>
        )}
        {stops.map((stop) => {
          const { x, y } = project(stop.location, center, scale);
          return (
            <g key={stop.id} transform={`translate(${x - 18} ${y - 43})`} data-testid="stop-marker">
              <title>{stop.name}</title>
              <StopPin index={stop.index} />
            </g>
          );
        })}
      </svg>
      <p className="bg-surface absolute right-3 bottom-3 max-w-64 rounded-lg px-3 py-2 text-xs">
        {isContentHidden
          ? 'Google Maps could not load, so your route is shown as a list only.'
          : 'Coordinate grid only: lines between stops are not roads. Streets appear when Google Maps is connected.'}
      </p>
    </div>
  );
}
