import type { LatLng } from '@app/contracts';

const PRECISION = 1e5;

/** Decodes Google's encoded polyline format: zigzag deltas in base-64 chunks of five bits. */
export function decodePolyline(encoded: string): LatLng[] {
  const path: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  const nextDelta = () => {
    let value = 0;
    let shift = 0;
    let chunk: number;
    do {
      if (index >= encoded.length) throw new Error('Truncated polyline');
      chunk = encoded.charCodeAt(index++) - 63;
      value |= (chunk & 0x1f) << shift;
      shift += 5;
    } while (chunk >= 0x20);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };

  while (index < encoded.length) {
    lat += nextDelta();
    lng += nextDelta();
    path.push({ lat: lat / PRECISION, lng: lng / PRECISION });
  }
  return path;
}
