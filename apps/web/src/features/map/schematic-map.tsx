import { useRef } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

import type { LatLng } from '@app/contracts';

import type { MapSurfaceProps } from './map-surface';

const VIEW_SIZE = 1000;
const UNITS_PER_DEGREE = 10_000;
const GRID_DEGREES = 0.01;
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
const lngScale = (lat: number) =>
  UNITS_PER_DEGREE * Math.max(Math.cos((lat * Math.PI) / 180), 0.01);

export function project(point: LatLng, center: LatLng) {
  return {
    x: (point.lng - center.lng) * lngScale(center.lat),
    y: (center.lat - point.lat) * UNITS_PER_DEGREE,
  };
}

export function pan(center: LatLng, dx: number, dy: number): LatLng {
  const lng = center.lng + dx / lngScale(center.lat);
  return {
    lat: Math.min(85, Math.max(-85, center.lat - dy / UNITS_PER_DEGREE)),
    lng: ((((lng + 180) % 360) + 360) % 360) - 180,
  };
}

const gridAround = (value: number) =>
  Array.from(
    { length: GRID_REACH * 2 + 1 },
    (_, i) => (Math.round(value / GRID_DEGREES) + i - GRID_REACH) * GRID_DEGREES,
  );

/** Coordinate grid used without Google Maps. It shows positions only, never roads. */
export function SchematicMap({ center, start, onCenterChange }: MapSurfaceProps) {
  const dragFrom = useRef<{ x: number; y: number } | null>(null);
  const marker = start && project(start, center);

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
    onCenterChange(pan(center, dx, dy));
  };

  const endDrag = () => {
    dragFrom.current = null;
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    const direction = KEY_DIRECTIONS[event.key];
    if (!direction) return;
    event.preventDefault();
    onCenterChange(pan(center, direction[0] * KEY_STEP_UNITS, direction[1] * KEY_STEP_UNITS));
  };

  return (
    <div
      role="application"
      aria-label="Coordinate map. Use the arrow keys to move."
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="bg-shoal h-full w-full"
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
          {gridAround(center.lat).map((lat) => {
            const { y } = project({ lat, lng: center.lng }, center);
            return (
              <g key={lat.toFixed(2)}>
                <line x1={-600} x2={600} y1={y} y2={y} />
                <text x={LABEL_OFFSET} y={y - 5} fontSize="13" stroke="none">
                  {lat.toFixed(2)}°
                </text>
              </g>
            );
          })}
          {gridAround(center.lng).map((lng) => {
            const { x } = project({ lat: center.lat, lng }, center);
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
        {marker && (
          <g transform={`translate(${marker.x} ${marker.y})`} data-testid="start-marker">
            <circle r="16" className="fill-paper stroke-ink" strokeWidth="5" />
            <circle r="6" className="fill-signal" />
          </g>
        )}
      </svg>
      <p className="bg-paper/90 absolute right-3 bottom-3 max-w-64 rounded px-3 py-2 text-xs">
        Coordinate grid only. Streets appear when Google Maps is connected.
      </p>
    </div>
  );
}
