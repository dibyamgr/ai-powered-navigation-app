import { memo, useEffect, useState } from 'react';

import type { LatLng } from '@app/contracts';

import type streetData from './st-johns-map.json';

export type StreetMap = typeof streetData;

/** Loaded only when it is shown, because Google Maps normally takes its place. */
export function useStreetMap(): StreetMap | undefined {
  const [map, setMap] = useState<StreetMap>();
  useEffect(() => {
    let isShown = true;
    void import('./st-johns-map.json').then(({ default: loaded }) => {
      if (isShown) setMap(loaded);
    });
    return () => {
      isShown = false;
    };
  }, []);
  return map;
}

const COLORS = {
  sea: '#a9d5e2',
  land: '#ecebe4',
  park: '#cbe3bf',
  street: '#ffffff',
  highway: '#f3c667',
};
/** View units per degree from which each kind of name has room. */
const DISTRICTS_FROM = 14_000;
const MAIN_STREETS_FROM = 30_000;
const ALL_STREETS_FROM = 90_000;
/** Names whose middle is closer than this, in view units, would overlap. */
const NAME_ROOM = { x: 90, y: 24 };

/** Keeps its shape while the map moves, so only the position around it changes. */
const Shape = memo(function Shape({ d, fill = 'none' }: { d: string; fill?: string }) {
  return <path d={d} fill={fill} fillRule="evenodd" />;
});

interface StreetLayerProps {
  map: StreetMap;
  scale: number;
  /** Half the visible width and height, in view units. */
  reach: number;
  project: (point: LatLng) => { x: number; y: number };
}

/** Whether the point is on the stored map. */
export const covers = (map: StreetMap, { lat, lng }: LatLng) =>
  lat < map.north &&
  lat > map.north - map.height / map.unitsPerLat &&
  lng > map.west &&
  lng < map.west + map.width / map.unitsPerLng;

/** Streets, parks and water of St. John's, in the view units of the map around it. */
export function StreetLayer({ map, scale, reach, project }: StreetLayerProps) {
  const locate = (x: number, y: number) =>
    project({ lat: map.north - y / map.unitsPerLat, lng: map.west + x / map.unitsPerLng });
  const corner = locate(0, 0);
  const opposite = locate(map.width, map.height);
  const stretch = {
    x: (opposite.x - corner.x) / map.width,
    y: (opposite.y - corner.y) / map.height,
  };
  /** One view unit in map units. Streets widen more slowly than the map grows. */
  const width = Math.sqrt(scale / 10_000) / stretch.y;

  const taken: { x: number; y: number }[] = [];
  /** Leaves out names beyond the view and names on top of an earlier one. */
  const place = <T extends { x: number; y: number }>(names: T[]) =>
    names.flatMap((name) => {
      const at = locate(name.x, name.y);
      if (Math.abs(at.x) > reach || Math.abs(at.y) > reach) return [];
      const isCrowded = taken.some(
        ({ x, y }) => Math.abs(x - at.x) < NAME_ROOM.x && Math.abs(y - at.y) < NAME_ROOM.y,
      );
      if (isCrowded) return [];
      taken.push(at);
      return [{ ...name, at }];
    });
  const districts = place(
    map.places.filter(({ rank }) => rank === 0 || (rank === 1 && scale >= DISTRICTS_FROM)),
  );
  const streets = place(
    map.streets.filter(({ isMajor }) => scale >= (isMajor ? MAIN_STREETS_FROM : ALL_STREETS_FROM)),
  );

  return (
    <g data-testid="street-map" className="select-none">
      <svg
        x={corner.x}
        y={corner.y}
        width={opposite.x - corner.x}
        height={opposite.y - corner.y}
        overflow="hidden"
      >
        <g transform={`scale(${stretch.x} ${stretch.y})`} strokeLinejoin="round">
          <rect width={map.width} height={map.height} fill={COLORS.sea} />
          <Shape d={map.land} fill={COLORS.land} />
          <Shape d={map.parks} fill={COLORS.park} />
          <Shape d={map.water} fill={COLORS.sea} />
          <g stroke={COLORS.street} strokeWidth={0.9 * width}>
            <Shape d={map.minorRoads} />
          </g>
          <g stroke={COLORS.street} strokeWidth={2 * width}>
            <Shape d={map.mediumRoads} />
          </g>
          <g stroke={COLORS.highway} strokeWidth={2 * width}>
            <Shape d={map.majorRoads} />
          </g>
        </g>
      </svg>
      <g
        textAnchor="middle"
        className="fill-ink-soft"
        stroke={COLORS.land}
        strokeWidth="3"
        paintOrder="stroke"
      >
        {districts.map(({ name, rank, at }) => (
          <text key={name} x={at.x} y={at.y} fontSize={rank === 0 ? 17 : 12} fontWeight="600">
            {name}
          </text>
        ))}
        {streets.map(({ name, angle, at }) => (
          <text
            key={name}
            transform={`translate(${at.x} ${at.y}) rotate(${angle})`}
            dy="3"
            fontSize="10"
          >
            {name}
          </text>
        ))}
      </g>
    </g>
  );
}
