import type { LatLng } from '@app/contracts';

import { between, move, turnBetween } from '../../lib/geo';
import type { VehicleSource } from './vehicle';

const DRIVING_ZOOM = 17;
const DRIVING_TILT = 45;
const ENTRY_MS = 1_200;
/** Distance from the middle of the map down to the vehicle, leaving more room for what is ahead. */
const LOWERED_SHARE = 0.18;
/** Metres per pixel at the equator at zoom level 0. */
const EQUATOR_METERS_PER_PIXEL = 156_543.034;

interface FollowOptions {
  /** Width of the map covered by a panel on its left. Changes when the window is resized. */
  getCoveredLeft: () => number;
  isMotionReduced: boolean;
}

/** Keeps the camera behind the vehicle. Returns a function that releases the camera. */
export function followVehicle(
  map: google.maps.Map,
  vehicle: VehicleSource,
  { getCoveredLeft, isMotionReduced }: FollowOptions,
): () => void {
  const start = {
    center: map.getCenter()?.toJSON() ?? vehicle.pose.location,
    zoom: map.getZoom() ?? DRIVING_ZOOM,
    heading: map.getHeading() ?? 0,
    tilt: map.getTilt() ?? 0,
  };
  const startedAt = performance.now();
  let isEntering = !isMotionReduced;
  let frame: number | undefined;

  const centerFor = (location: LatLng, heading: number, zoom: number) => {
    const metersPerPixel =
      (EQUATOR_METERS_PER_PIXEL * Math.cos((location.lat * Math.PI) / 180)) / 2 ** zoom;
    const ahead = (heading * Math.PI) / 180;
    const left = move(location, ahead - Math.PI / 2, (getCoveredLeft() / 2) * metersPerPixel);
    return move(left, ahead, map.getDiv().clientHeight * LOWERED_SHARE * metersPerPixel);
  };

  const follow = () => {
    const { location } = vehicle.pose;
    const heading = isMotionReduced ? 0 : vehicle.pose.heading;
    // Leaves the zoom level and tilt to the user after the first approach.
    map.moveCamera({ center: centerFor(location, heading, map.getZoom() ?? 0), heading });
  };

  const enter = () => {
    const share = Math.min(1, (performance.now() - startedAt) / ENTRY_MS);
    const eased = share < 0.5 ? 4 * share ** 3 : 1 - (2 - 2 * share) ** 3 / 2;
    const { location, heading } = vehicle.pose;
    map.moveCamera({
      center: between(start.center, centerFor(location, heading, DRIVING_ZOOM), eased),
      zoom: start.zoom + (DRIVING_ZOOM - start.zoom) * eased,
      heading: start.heading + turnBetween(start.heading, heading) * eased,
      tilt: start.tilt + (DRIVING_TILT - start.tilt) * eased,
    });
    isEntering = share < 1;
    frame = isEntering ? requestAnimationFrame(enter) : undefined;
  };

  if (isEntering) {
    frame = requestAnimationFrame(enter);
  } else {
    map.moveCamera({ zoom: DRIVING_ZOOM, tilt: 0 });
    follow();
  }
  const unsubscribe = vehicle.subscribe(() => {
    if (!isEntering) follow();
  });
  const resizing = new ResizeObserver(() => {
    if (!isEntering) follow();
  });
  resizing.observe(map.getDiv());
  return () => {
    unsubscribe();
    resizing.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
  };
}
