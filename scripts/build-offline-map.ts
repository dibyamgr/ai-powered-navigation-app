/**
 * Builds the map of St. John's that is shown when Google Maps is not available.
 * Run it with `npm run map:build` to refresh the streets.
 * The data is © OpenStreetMap contributors, under the Open Database License.
 */
import { readFile, writeFile } from 'node:fs/promises';

import { z } from 'zod';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const OUTPUT = new URL('../apps/web/src/features/map/st-johns-map.json', import.meta.url);
const BOX = { south: 47.49, west: -52.84, north: 47.64, east: -52.6 };
/** One map unit is a hundred-thousandth of a degree of latitude, about a metre. */
const UNITS_PER_LAT = 100_000;
/** Degrees of longitude are narrower this far north, so shapes keep their proportions. */
const UNITS_PER_LNG = Math.round(
  UNITS_PER_LAT * Math.cos((((BOX.north + BOX.south) / 2) * Math.PI) / 180),
);
const WIDTH = Math.round((BOX.east - BOX.west) * UNITS_PER_LNG);
const HEIGHT = Math.round((BOX.north - BOX.south) * UNITS_PER_LAT);
/** Bends smaller than this many units are left out. */
const TOLERANCE = 3;
/** Shorter streets have no room for their name. */
const MIN_LABEL_UNITS = 200;

const ROAD_CLASSES = {
  major: ['motorway', 'trunk', 'primary', 'motorway_link', 'trunk_link', 'primary_link'],
  medium: ['secondary', 'tertiary', 'secondary_link', 'tertiary_link'],
  minor: ['unclassified', 'residential', 'living_street', 'pedestrian'],
};
const PLACE_RANK: Record<string, number> = { city: 0, suburb: 1, quarter: 1, neighbourhood: 2 };

const QUERY = `[out:json][timeout:60][bbox:${BOX.south},${BOX.west},${BOX.north},${BOX.east}];
(
  way[highway~"^(${Object.values(ROAD_CLASSES).flat().join('|')})$"];
  way[natural=coastline];
  way[natural=water]; relation[natural=water];
  way[leisure=park]; relation[leisure=park];
  node[place~"^(${Object.keys(PLACE_RANK).join('|')})$"];
);
out geom;`;

const GeometrySchema = z.array(z.object({ lat: z.number(), lon: z.number() }));
const TagsSchema = z.record(z.string(), z.string()).default({});
const ReplySchema = z.object({
  osm3s: z.object({ timestamp_osm_base: z.string() }),
  elements: z.array(
    z.discriminatedUnion('type', [
      z.object({ type: z.literal('node'), lat: z.number(), lon: z.number(), tags: TagsSchema }),
      z.object({ type: z.literal('way'), geometry: GeometrySchema, tags: TagsSchema }),
      z.object({
        type: z.literal('relation'),
        members: z.array(z.object({ geometry: GeometrySchema.optional() })),
        tags: TagsSchema,
      }),
    ]),
  ),
});

type Point = [x: number, y: number];
type Line = Point[];

const toPoint = ({ lat, lon }: { lat: number; lon: number }): Point => [
  Math.round((lon - BOX.west) * UNITS_PER_LNG),
  Math.round((BOX.north - lat) * UNITS_PER_LAT),
];
const isSame = (a?: Point, b?: Point) => a?.[0] === b?.[0] && a?.[1] === b?.[1];
const isInside = ([x, y]: Point) => x >= 0 && x <= WIDTH && y >= 0 && y <= HEIGHT;
const lengthOf = (line: Line) =>
  line.reduce((total, [x, y], index) => {
    const [px, py] = line[index - 1] ?? [x, y];
    return total + Math.hypot(x - px, y - py);
  }, 0);

/** Douglas-Peucker: keeps only the points that shape the line. */
function simplify(line: Line): Line {
  const [first, last] = [line[0], line.at(-1)];
  if (!first || !last || line.length < 3) return line;
  const [dx, dy] = [last[0] - first[0], last[1] - first[1]];
  const span = Math.hypot(dx, dy);
  let farthest = 0;
  let distance = 0;
  line.forEach(([x, y], index) => {
    const away = span
      ? Math.abs(dy * (x - first[0]) - dx * (y - first[1])) / span
      : Math.hypot(x - first[0], y - first[1]);
    if (away > distance) [farthest, distance] = [index, away];
  });
  if (distance <= TOLERANCE) return [first, last];
  return [...simplify(line.slice(0, farthest + 1)).slice(0, -1), ...simplify(line.slice(farthest))];
}

/** Joins lines that meet end to start. With `canReverse`, their direction does not matter. */
function join(lines: Line[], canReverse: boolean): Line[] {
  const open = lines.filter((line) => line.length > 1).map((line) => [...line]);
  const joined: Line[] = [];
  for (let line = open.pop(); line; line = open.pop()) {
    for (;;) {
      const current: Line = line;
      if (isSame(current[0], current.at(-1))) break;
      const index = open.findIndex(
        (other) =>
          isSame(other[0], current.at(-1)) ||
          isSame(other.at(-1), current[0]) ||
          (canReverse && isSame(other.at(-1), current.at(-1))),
      );
      const [next] = index < 0 ? [] : open.splice(index, 1);
      if (!next) break;
      if (isSame(next[0], current.at(-1))) line = [...current, ...next.slice(1)];
      else if (isSame(next.at(-1), current[0])) line = [...next, ...current.slice(1)];
      else line = [...current, ...next.reverse().slice(1)];
    }
    joined.push(line);
  }
  return joined;
}

/** Point where a line crosses the edge of the box, by halving. */
function crossing(inside: Point, outside: Point): Point {
  let [a, b] = [inside, outside];
  for (let step = 0; step < 40; step += 1) {
    const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (isInside(middle)) a = middle;
    else b = middle;
  }
  return [Math.round(a[0]), Math.round(a[1])];
}

/** Parts of a line inside the box, each ending on its edge where the line leaves. */
function clip(line: Line): Line[] {
  const parts: Line[] = [];
  let part: Line = [];
  line.forEach((point, index) => {
    const previous = line[index - 1];
    if (isInside(point)) {
      if (previous && !isInside(previous)) part.push(crossing(point, previous));
      part.push(point);
    } else if (previous && isInside(previous)) {
      part.push(crossing(previous, point));
      parts.push(part);
      part = [];
    }
  });
  if (part.length > 0) parts.push(part);
  return parts.filter(({ length }) => length > 1);
}

/** Distance along the edge of the box, anticlockwise from the top left corner. */
function edgePosition([x, y]: Point): number {
  if (x <= 1) return y;
  if (y >= HEIGHT - 1) return HEIGHT + x;
  if (x >= WIDTH - 1) return HEIGHT + WIDTH + (HEIGHT - y);
  return 2 * HEIGHT + WIDTH + (WIDTH - x);
}

/** Coastlines have land on their left, so following the edge anticlockwise closes the land. */
function landFrom(coast: Line[]): Line[] {
  const perimeter = 2 * (WIDTH + HEIGHT);
  const corners: Point[] = [
    [0, HEIGHT],
    [WIDTH, HEIGHT],
    [WIDTH, 0],
    [0, 0],
  ];
  const parts = coast.flatMap(clip);
  const land = parts.filter((line) => isSame(line[0], line.at(-1)));
  const open = parts.filter((line) => !isSame(line[0], line.at(-1)));
  const ahead = (from: number, point: Point) =>
    (edgePosition(point) - from + perimeter) % perimeter || perimeter;
  for (let ring = open.pop(); ring; ring = open.pop()) {
    const start = ring[0] ?? [0, 0];
    for (;;) {
      const from = edgePosition(ring.at(-1) ?? start);
      const next = [...open]
        .filter((line) => line[0] && ahead(from, line[0]) < ahead(from, start))
        .sort((a, b) => ahead(from, a[0] ?? start) - ahead(from, b[0] ?? start))[0];
      const until = ahead(from, next?.[0] ?? start);
      const passed = corners
        .filter((corner) => ahead(from, corner) < until)
        .sort((a, b) => ahead(from, a) - ahead(from, b));
      ring = [...ring, ...passed];
      if (!next) break;
      open.splice(open.indexOf(next), 1);
      ring.push(...next);
    }
    land.push(ring);
  }
  return land;
}

/** SVG path with relative steps, which are short to write. */
const toPath = (lines: Line[], isClosed: boolean) =>
  lines
    .map(simplify)
    .filter((line) => line.length > (isClosed ? 3 : 1))
    .map((line) => {
      const steps = line.map(([x, y], index) => {
        const [px, py] = line[index - 1] ?? [0, 0];
        return `${x - px},${y - py}`;
      });
      return `M${steps[0] ?? ''}l${steps.slice(1).join(' ')}${isClosed ? 'z' : ''}`;
    })
    .join('');

async function readElements() {
  const [saved] = process.argv.slice(2);
  if (saved) return ReplySchema.parse(JSON.parse(await readFile(saved, 'utf8')));
  const response = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: { 'User-Agent': 'offline-map-builder/1.0' },
    body: new URLSearchParams({ data: QUERY }),
  });
  if (!response.ok) throw new Error(`The map service answered ${response.status}.`);
  return ReplySchema.parse(await response.json());
}

const { elements, osm3s } = await readElements();
const ways = elements.flatMap((element) =>
  element.type === 'way' ? [{ tags: element.tags, line: element.geometry.map(toPoint) }] : [],
);
const waysWith = (key: string, values: string[]) =>
  ways.filter(({ tags }) => values.includes(tags[key] ?? ''));
const areas = (key: string, value: string) => {
  const outlines = elements.flatMap((element) =>
    element.type === 'relation' && element.tags[key] === value
      ? join(
          element.members.flatMap(({ geometry }) => (geometry ? [geometry.map(toPoint)] : [])),
          true,
        )
      : [],
  );
  return toPath([...waysWith(key, [value]).map(({ line }) => line), ...outlines], true);
};
const roads = (values: string[]) =>
  toPath(
    waysWith('highway', values).flatMap(({ line }) => clip(line)),
    false,
  );

const longest = new Map<string, Line>();
for (const { tags, line } of waysWith('highway', [
  ...ROAD_CLASSES.major,
  ...ROAD_CLASSES.medium,
  'residential',
])) {
  if (!tags.name || !line.every(isInside)) continue;
  if (lengthOf(line) > lengthOf(longest.get(tags.name) ?? [])) longest.set(tags.name, line);
}
const major = new Set(
  waysWith('highway', [...ROAD_CLASSES.major, ...ROAD_CLASSES.medium]).map(({ tags }) => tags.name),
);
const streets = [...longest]
  .filter(([, line]) => lengthOf(line) >= MIN_LABEL_UNITS)
  .map(([name, line]) => {
    const middle = Math.max(1, Math.floor(line.length / 2));
    const [[ax, ay], [bx, by]] = [line[middle - 1] ?? [0, 0], line[middle] ?? [0, 0]];
    const angle = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
    return {
      name,
      x: Math.round((ax + bx) / 2),
      y: Math.round((ay + by) / 2),
      // Turned so that the name is never upside down.
      angle: Math.round(angle > 90 ? angle - 180 : angle < -90 ? angle + 180 : angle),
      isMajor: major.has(name),
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

const places = new Map<string, { name: string; x: number; y: number; rank: number }>();
for (const element of elements) {
  if (element.type !== 'node' || !element.tags.name) continue;
  const [x, y] = toPoint(element);
  const rank = PLACE_RANK[element.tags.place ?? ''] ?? 2;
  const { name } = element.tags;
  if (rank < (places.get(name)?.rank ?? Infinity)) places.set(name, { name, x, y, rank });
}

const map = {
  license:
    '© OpenStreetMap contributors, Open Database License 1.0, https://www.openstreetmap.org/copyright',
  date: osm3s.timestamp_osm_base.slice(0, 10),
  north: BOX.north,
  west: BOX.west,
  unitsPerLat: UNITS_PER_LAT,
  unitsPerLng: UNITS_PER_LNG,
  width: WIDTH,
  height: HEIGHT,
  land: toPath(
    landFrom(
      join(
        waysWith('natural', ['coastline']).map(({ line }) => line),
        false,
      ),
    ),
    true,
  ),
  parks: areas('leisure', 'park'),
  water: areas('natural', 'water'),
  majorRoads: roads(ROAD_CLASSES.major),
  mediumRoads: roads(ROAD_CLASSES.medium),
  minorRoads: roads(ROAD_CLASSES.minor),
  places: [...places.values()],
  streets,
};
await writeFile(OUTPUT, `${JSON.stringify(map)}\n`);
