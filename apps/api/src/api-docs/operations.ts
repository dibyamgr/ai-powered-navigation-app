import {
  AddNoteRequestSchema,
  AddressRequestSchema,
  AddressSchema,
  ApiErrorSchema,
  LatLngSchema,
  PlaceLookupRequestSchema,
  PlaceSchema,
  PlaceSearchRequestSchema,
  PlaceSearchResultSchema,
  PlannerReplySchema,
  PlannerRequestSchema,
  RoutePlanSchema,
  RouteRequestSchema,
  SavedPlaceListSchema,
  SavedPlaceSchema,
  SavedTripSchema,
  SavePlaceRequestSchema,
  SaveTripRequestSchema,
  SessionSchema,
  SPEECH_MEDIA_TYPES,
  TranscriptSchema,
  TripListSchema,
  TripSummarySchema,
  UserNoteListSchema,
  UserNoteSchema,
} from '@app/contracts';

/** Described as the client may send them, for example without fields that have a default. */
export const REQUEST_SCHEMAS = {
  AddNoteRequest: AddNoteRequestSchema,
  AddressRequest: AddressRequestSchema,
  PlaceLookupRequest: PlaceLookupRequestSchema,
  PlaceSearchRequest: PlaceSearchRequestSchema,
  PlannerRequest: PlannerRequestSchema,
  RouteRequest: RouteRequestSchema,
  SavePlaceRequest: SavePlaceRequestSchema,
  SaveTripRequest: SaveTripRequestSchema,
};

export const RESPONSE_SCHEMAS = {
  Address: AddressSchema,
  ApiError: ApiErrorSchema,
  LatLng: LatLngSchema,
  Place: PlaceSchema,
  PlaceSearchResult: PlaceSearchResultSchema,
  PlannerReply: PlannerReplySchema,
  RoutePlan: RoutePlanSchema,
  SavedPlace: SavedPlaceSchema,
  SavedPlaceList: SavedPlaceListSchema,
  SavedTrip: SavedTripSchema,
  Session: SessionSchema,
  Transcript: TranscriptSchema,
  TripList: TripListSchema,
  TripSummary: TripSummarySchema,
  UserNote: UserNoteSchema,
  UserNoteList: UserNoteListSchema,
};

export interface Operation {
  method: 'get' | 'post' | 'delete';
  /** Parameters are written as `{id}`. */
  path: string;
  tag: string;
  summary: string;
  description?: string;
  body?:
    { schema: keyof typeof REQUEST_SCHEMAS; example: object } | { mediaTypes: readonly string[] };
  needsIdempotencyKey?: boolean;
  /** Schema of each success status, or `null` for an empty reply. */
  success: Record<number, keyof typeof RESPONSE_SCHEMAS | null>;
  /** Beyond those that every operation can return. */
  errors?: number[];
  isPublic?: boolean;
}

const DOWNTOWN = { lat: 47.5615, lng: -52.7126 };
const origin = { source: 'manual', location: DOWNTOWN };
const stops = [
  { placeId: 'fake:harbour-fuel', category: 'fuel', durationMinutes: 5 },
  { placeId: 'fake:spruce-library', category: 'other', durationMinutes: 0 },
];
const PLACE_IDS =
  'The example uses sample places. With Google Maps, use a `placeId` from a place search.';

export const OPERATIONS: Operation[] = [
  {
    method: 'post',
    path: '/api/session',
    tag: 'Session',
    summary: 'Start or resume a session',
    description: 'Run this first. The browser keeps the cookie and sends it with every request.',
    success: { 200: 'Session', 201: 'Session' },
    isPublic: true,
  },
  {
    method: 'delete',
    path: '/api/session',
    tag: 'Session',
    summary: 'Delete the visitor and all their data',
    description:
      'Permanent. The web app in the same browser shares this session, so its trips, places and notes are deleted too.',
    success: { 204: null },
  },
  {
    method: 'post',
    path: '/api/planner',
    tag: 'Planner',
    summary: 'Plan or change a trip in plain language',
    description:
      'Returns a question, a proposal, an answer from notes, a place to save, or `unavailable`. Nothing is saved.',
    body: {
      schema: 'PlannerRequest',
      example: {
        message: 'Take me to the clinic and get gas',
        timeZone: 'America/St_Johns',
        origin,
        stops: [],
      },
    },
    success: { 200: 'PlannerReply' },
  },
  {
    method: 'post',
    path: '/api/speech',
    tag: 'Planner',
    summary: 'Turn a recording into words',
    description: 'Up to 1 MB. The recording is not stored.',
    body: { mediaTypes: SPEECH_MEDIA_TYPES },
    success: { 200: 'Transcript' },
    errors: [413, 503],
  },
  {
    method: 'post',
    path: '/api/places/search',
    tag: 'Places',
    summary: 'Search for places and addresses',
    body: { schema: 'PlaceSearchRequest', example: { query: 'coffee', near: DOWNTOWN } },
    success: { 200: 'PlaceSearchResult' },
    errors: [503],
  },
  {
    method: 'post',
    path: '/api/places/lookup',
    tag: 'Places',
    summary: 'Read one place by its ID',
    description: PLACE_IDS,
    body: { schema: 'PlaceLookupRequest', example: { placeId: 'fake:spruce-library' } },
    success: { 200: 'Place' },
    errors: [404, 503],
  },
  {
    method: 'post',
    path: '/api/places/address',
    tag: 'Places',
    summary: 'Find the address of a position',
    description: 'When `isExact` is false, the place is only the closest one known.',
    body: { schema: 'AddressRequest', example: { location: DOWNTOWN } },
    success: { 200: 'Address' },
    errors: [404, 503],
  },
  {
    method: 'post',
    path: '/api/routes',
    tag: 'Routes',
    summary: 'Calculate a route with stops',
    description: `Stops are in travel order and the last one is the destination. ${PLACE_IDS}`,
    body: { schema: 'RouteRequest', example: { origin, stops, mode: 'drive' } },
    success: { 200: 'RoutePlan' },
    errors: [422, 503],
  },
  {
    method: 'get',
    path: '/api/trips',
    tag: 'Trips',
    summary: 'List saved trips',
    success: { 200: 'TripList' },
  },
  {
    method: 'post',
    path: '/api/trips',
    tag: 'Trips',
    summary: 'Save a trip',
    description: `Repeating a request with the same \`Idempotency-Key\` returns the first trip with status 200. ${PLACE_IDS}`,
    body: { schema: 'SaveTripRequest', example: { title: 'Library run', origin, stops } },
    needsIdempotencyKey: true,
    success: { 200: 'TripSummary', 201: 'TripSummary' },
    errors: [409],
  },
  {
    method: 'delete',
    path: '/api/trips',
    tag: 'Trips',
    summary: 'Delete all saved trips',
    success: { 204: null },
  },
  {
    method: 'get',
    path: '/api/trips/{tripId}',
    tag: 'Trips',
    summary: 'Read a saved trip',
    success: { 200: 'SavedTrip' },
    errors: [404],
  },
  {
    method: 'delete',
    path: '/api/trips/{tripId}',
    tag: 'Trips',
    summary: 'Delete a saved trip',
    success: { 204: null },
    errors: [404],
  },
  {
    method: 'get',
    path: '/api/saved-places',
    tag: 'Saved places',
    summary: 'List saved places',
    success: { 200: 'SavedPlaceList' },
    errors: [503],
  },
  {
    method: 'post',
    path: '/api/saved-places',
    tag: 'Saved places',
    summary: 'Save a place under a name',
    description: `A name that is already in use moves to the new place. ${PLACE_IDS}`,
    body: {
      schema: 'SavePlaceRequest',
      example: { label: 'Home', placeId: 'fake:spruce-library' },
    },
    success: { 200: 'SavedPlace' },
    errors: [409, 422, 503],
  },
  {
    method: 'delete',
    path: '/api/saved-places/{id}',
    tag: 'Saved places',
    summary: 'Delete a saved place',
    success: { 204: null },
    errors: [404],
  },
  {
    method: 'get',
    path: '/api/notes',
    tag: 'Travel notes',
    summary: 'List travel notes',
    success: { 200: 'UserNoteList' },
  },
  {
    method: 'post',
    path: '/api/notes',
    tag: 'Travel notes',
    summary: 'Add a travel note',
    body: {
      schema: 'AddNoteRequest',
      example: { title: 'hotel.txt', text: 'Check in after 3 pm.' },
    },
    success: { 201: 'UserNote' },
    errors: [409],
  },
  {
    method: 'delete',
    path: '/api/notes/{id}',
    tag: 'Travel notes',
    summary: 'Delete a travel note',
    success: { 204: null },
    errors: [404],
  },
];
