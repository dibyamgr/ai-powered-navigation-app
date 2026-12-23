import type { LatLng } from '@app/contracts';

import type { VehiclePose } from './vehicle';

const REVEAL_MS = 900;
/** The vehicle hides the end of the line, so the line may follow in larger steps. */
const TRAVELLED_INTERVAL_MS = 250;

/** Draws a route on a Google map with the same few lines for as long as the map exists. */
export class RouteLines {
  private readonly glow: google.maps.Polyline;
  private readonly casing: google.maps.Polyline;
  private readonly ahead: google.maps.Polyline;
  private readonly travelled: google.maps.Polyline;
  private path: LatLng[] = [];
  private frame: number | undefined;
  private updatedAt = 0;

  constructor(map: google.maps.Map) {
    const line = (strokeColor: string, strokeWeight: number, zIndex: number) =>
      new google.maps.Polyline({ map, strokeColor, strokeWeight, zIndex, clickable: false });
    this.glow = line('#16b78c', 20, 0);
    this.glow.setOptions({ strokeOpacity: 0.35 });
    // The white casing keeps the line legible over busy streets.
    this.casing = line('#ffffff', 10, 1);
    this.travelled = line('#93a5b1', 6, 2);
    this.ahead = line('#0a8f6a', 6, 3);
  }

  /** Grows the line from its start, which shows the direction of travel. */
  show(path: LatLng[], isAnimated: boolean): void {
    this.cancelReveal();
    this.path = path;
    this.travelled.setPath([]);
    if (!isAnimated) {
      this.glow.setPath(path);
      this.casing.setPath(path);
      this.ahead.setPath(path);
      return;
    }
    const startedAt = performance.now();
    const step = () => {
      const share = Math.min(1, (performance.now() - startedAt) / REVEAL_MS);
      const eased = 1 - (1 - share) ** 3;
      const shown = path.slice(0, Math.max(1, Math.ceil(path.length * eased)));
      this.glow.setPath(shown);
      this.casing.setPath(shown);
      this.ahead.setPath(shown);
      this.frame = share < 1 ? requestAnimationFrame(step) : undefined;
    };
    this.frame = requestAnimationFrame(step);
  }

  follow({ location, onPath }: VehiclePose): void {
    const now = performance.now();
    if (this.frame !== undefined || onPath?.path !== this.path) return;
    if (now - this.updatedAt < TRAVELLED_INTERVAL_MS) return;
    this.updatedAt = now;
    this.travelled.setPath([...this.path.slice(0, onPath.nextVertex), location]);
    const remaining = [location, ...this.path.slice(onPath.nextVertex)];
    this.ahead.setPath(remaining);
    this.glow.setPath(remaining);
  }

  remove(): void {
    this.cancelReveal();
    for (const line of [this.glow, this.casing, this.travelled, this.ahead]) line.setMap(null);
  }

  private cancelReveal(): void {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
  }
}
