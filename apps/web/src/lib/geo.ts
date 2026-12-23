import type { LatLng } from '@app/contracts';

const METERS_PER_DEGREE = 111_320;
const lngMetersPerDegree = (lat: number) => METERS_PER_DEGREE * Math.cos((lat * Math.PI) / 180);

/** Offset from an origin. Flat approximation, accurate to well under a metre within a city. */
export function toMeters(point: LatLng, origin: LatLng) {
  return {
    x: (point.lng - origin.lng) * lngMetersPerDegree(origin.lat),
    y: (point.lat - origin.lat) * METERS_PER_DEGREE,
  };
}

export function metersBetween(a: LatLng, b: LatLng): number {
  const { x, y } = toMeters(b, a);
  return Math.hypot(x, y);
}

/** Bearings are in radians, clockwise from north. */
export function bearingBetween(from: LatLng, to: LatLng): number {
  const { x, y } = toMeters(to, from);
  return Math.atan2(x, y);
}

export const move = (point: LatLng, bearing: number, meters: number): LatLng => ({
  lat: point.lat + (Math.cos(bearing) * meters) / METERS_PER_DEGREE,
  lng: point.lng + (Math.sin(bearing) * meters) / lngMetersPerDegree(point.lat),
});

export const between = (from: LatLng, to: LatLng, share: number): LatLng => ({
  lat: from.lat + (to.lat - from.lat) * share,
  lng: from.lng + (to.lng - from.lng) * share,
});

/** Smallest rotation, in degrees, that turns one heading into another. */
export const turnBetween = (from: number, to: number): number =>
  ((((to - from) % 360) + 540) % 360) - 180;
