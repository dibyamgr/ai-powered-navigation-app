import type { LatLng, RoutePlan } from '@app/contracts';

import { routePieces, shiftRight } from './route-pieces';
import type { RoutePiece } from './route-pieces';
import type { VehiclePose } from './vehicle';

const REVEAL_MS = 1_400;
/** The vehicle hides the end of the line, so the line may follow in larger steps. */
const TRAVELLED_INTERVAL_MS = 250;
/** Fast enough for a calm flow, at a third of the cost of drawing every frame. */
const FLOW_INTERVAL_MS = 50;
const FLOW_PIXELS_PER_SECOND = 26;
const ARROW_SPACING = 72;
const DOT_SPACING = 13;
/** Below this zoom level streets lie close together, so the lines become thinner. */
const CITY_ZOOM = 13.2;
const WIDTHS = { near: { line: 7, casing: 11, lane: 4.5 }, far: { line: 4, casing: 7, lane: 2.5 } };
const EQUATOR_METERS_PER_PIXEL = 156_543.034;
const FADED = 0.25;

interface DrawnPiece extends RoutePiece {
  casing: google.maps.Polyline;
  line: google.maps.Polyline;
  path: LatLng[];
  /** Position relative to the vehicle, to update only the lines that change. */
  stage: 'ahead' | 'current' | 'passed';
}

/**
 * Draws a planned route on a Google map: one colour per leg, dots for walking and moving arrows
 * for the direction. The lines of a route are created once and updated in place.
 */
export class RouteLines {
  private readonly travelled: google.maps.Polyline;
  private readonly zoomListener: google.maps.MapsEventListener;
  private pieces: DrawnPiece[] = [];
  private path: LatLng[] = [];
  private isInLanes = false;
  private lanesZoom = 0;
  private widths = WIDTHS.near;
  private frame: number | undefined;
  private revealStartedAt: number | undefined;
  private followedAt = 0;
  private flowedAt = 0;
  private highlighted: number | undefined;

  constructor(
    private readonly map: google.maps.Map,
    private readonly isMotionReduced: boolean,
  ) {
    this.travelled = new google.maps.Polyline({
      map,
      strokeColor: '#8797a5',
      strokeOpacity: 0.8,
      strokeWeight: 6,
      zIndex: 1,
      clickable: false,
    });
    this.zoomListener = map.addListener('idle', () => {
      if (this.isInLanes && Math.abs((map.getZoom() ?? 0) - this.lanesZoom) > 0.3) {
        this.layOut();
      }
    });
  }

  /** Lanes keep the way there and back apart; a vehicle needs the line on the road itself. */
  show(route: RoutePlan, isInLanes: boolean): void {
    this.clear();
    this.path = route.path;
    this.isInLanes = isInLanes;
    this.pieces = routePieces(route).map((piece) => this.draw(piece));
    this.layOut();
    if (this.isMotionReduced) return;
    if (isInLanes) this.revealStartedAt = performance.now();
    this.frame = requestAnimationFrame(this.animate);
  }

  highlight(leg: number | undefined): void {
    if (leg === this.highlighted) return;
    this.highlighted = leg;
    for (const piece of this.pieces) this.style(piece);
  }

  follow({ location, onPath }: VehiclePose): void {
    const now = performance.now();
    if (onPath?.path !== this.path || now - this.followedAt < TRAVELLED_INTERVAL_MS) return;
    this.followedAt = now;
    const { nextVertex } = onPath;
    this.travelled.setPath([...this.path.slice(0, nextVertex), location]);
    for (const piece of this.pieces) {
      const stage =
        nextVertex > piece.to ? 'passed' : nextVertex > piece.from ? 'current' : 'ahead';
      if (stage === piece.stage && stage !== 'current') continue;
      piece.stage = stage;
      if (stage === 'passed') setPath(piece, []);
      else if (stage === 'ahead') setPath(piece, piece.path);
      else setPath(piece, [location, ...this.path.slice(nextVertex, piece.to + 1)]);
    }
  }

  remove(): void {
    this.clear();
    this.zoomListener.remove();
    this.travelled.setMap(null);
  }

  private clear(): void {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.revealStartedAt = undefined;
    this.highlighted = undefined;
    this.travelled.setPath([]);
    for (const { casing, line } of this.pieces) {
      casing.setMap(null);
      line.setMap(null);
    }
    this.pieces = [];
  }

  private draw(piece: RoutePiece): DrawnPiece {
    const { map } = this;
    // Earlier legs lie on top, because they are travelled first.
    const zIndex = 100 - piece.leg * 2;
    const drawn: DrawnPiece = {
      ...piece,
      path: [],
      stage: 'ahead',
      casing: new google.maps.Polyline({ map, clickable: false, zIndex, strokeColor: '#ffffff' }),
      line: new google.maps.Polyline({ map, clickable: false, zIndex: zIndex + 1 }),
    };
    this.style(drawn);
    return drawn;
  }

  private style(piece: DrawnPiece): void {
    const { casing, line, color, isWalked, leg } = piece;
    const opacity = this.highlighted === undefined || this.highlighted === leg ? 1 : FADED;
    casing.setOptions({ strokeWeight: this.widths.casing, strokeOpacity: opacity * 0.95 });
    line.setOptions({
      strokeColor: color,
      strokeWeight: this.widths.line,
      strokeOpacity: isWalked ? 0 : opacity,
      icons: symbols(piece, 0, opacity),
    });
  }

  private layOut(): void {
    this.lanesZoom = this.map.getZoom() ?? CITY_ZOOM;
    this.widths = this.isInLanes && this.lanesZoom < CITY_ZOOM ? WIDTHS.far : WIDTHS.near;
    const metersPerPixel =
      (EQUATOR_METERS_PER_PIXEL * Math.cos(((this.path[0]?.lat ?? 0) * Math.PI) / 180)) /
      2 ** this.lanesZoom;
    for (const piece of this.pieces) {
      this.style(piece);
      const path = this.path.slice(piece.from, piece.to + 1);
      piece.path = this.isInLanes ? shiftRight(path, this.widths.lane * metersPerPixel) : path;
      if (this.revealStartedAt === undefined) setPath(piece, piece.path);
    }
  }

  private readonly animate = (now: number): void => {
    this.frame = requestAnimationFrame(this.animate);
    if (this.revealStartedAt !== undefined) this.reveal(now - this.revealStartedAt);
    if (now - this.flowedAt < FLOW_INTERVAL_MS) return;
    this.flowedAt = now;
    const shift = (now / 1000) * FLOW_PIXELS_PER_SECOND;
    for (const piece of this.pieces) {
      if (piece.stage === 'passed') continue;
      const isShown = this.highlighted === undefined || this.highlighted === piece.leg;
      piece.line.set('icons', symbols(piece, shift, isShown ? 1 : FADED));
    }
  };

  /** Grows the line from its start, which shows the order and direction of travel. */
  private reveal(elapsed: number): void {
    const share = Math.min(1, elapsed / REVEAL_MS);
    const reached = (1 - (1 - share) ** 3) * (this.path.length - 1);
    for (const piece of this.pieces) {
      const shown = Math.min(1, Math.max(0, (reached - piece.from) / (piece.to - piece.from)));
      setPath(piece, piece.path.slice(0, Math.ceil(piece.path.length * shown)));
    }
    if (share === 1) this.revealStartedAt = undefined;
  }
}

function setPath({ casing, line }: DrawnPiece, path: LatLng[]): void {
  casing.setPath(path);
  line.setPath(path);
}

function symbols(
  { color, isWalked }: RoutePiece,
  shift: number,
  opacity: number,
): google.maps.IconSequence[] {
  if (isWalked) {
    const icon = {
      path: google.maps.SymbolPath.CIRCLE,
      scale: 3.6,
      fillColor: color,
      fillOpacity: opacity,
      strokeOpacity: 0,
    };
    return [{ icon, offset: `${shift % DOT_SPACING}px`, repeat: `${DOT_SPACING}px` }];
  }
  const icon = {
    path: 'M -1.6 1.2 L 0 -0.8 L 1.6 1.2',
    scale: 1.7,
    strokeColor: '#ffffff',
    strokeOpacity: opacity,
    strokeWeight: 2.2,
  };
  return [{ icon, offset: `${shift % ARROW_SPACING}px`, repeat: `${ARROW_SPACING}px` }];
}
