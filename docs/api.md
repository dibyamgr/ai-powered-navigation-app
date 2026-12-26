# API

JSON over HTTPS, under the same address as the web app. The schemas in [`packages/contracts`](../packages/contracts/src) validate requests on the server and replies in the browser. The examples come from a local run with sample places; long replies are shortened with `…`.

The running app also serves an interactive reference at `/api/docs/` (Swagger UI) and its OpenAPI 3.1 document at `/api/openapi.json`. Both are generated from the same schemas, and a test compares them with the routes that exist. Requests sent from that page are real: they use the visitor's own session and can cost money with live providers.

## Authentication

There is no sign-in. `POST /api/session` creates an anonymous visitor and sets the `nav_session` cookie, which scripts cannot read. Every other endpoint needs it. The session ends 30 days after the last request. A browser must send an `Origin` that is listed in `WEB_ORIGIN` for any request that changes data.

Anyone holding the cookie is treated as that visitor; there is no way to recover a lost one.

| Endpoint                              | Success    | Limit per minute and IP address       |
| ------------------------------------- | ---------- | ------------------------------------- |
| `POST /api/session`                   | 201 or 200 | 120, shared by all endpoints          |
| `DELETE /api/session`                 | 204        |                                       |
| `POST /api/places/search`             | 200        | 40, shared by places and routes       |
| `POST /api/places/lookup`             | 200        | 40, shared by places and routes       |
| `POST /api/places/address`            | 200        | 40, shared by places and routes       |
| `POST /api/routes`                    | 200        | 40, shared by places and routes       |
| `POST /api/planner`                   | 200        | 10                                    |
| `POST /api/speech`                    | 200        | 10                                    |
| `GET /api/trips`                      | 200        |                                       |
| `POST /api/trips`                     | 201 or 200 |                                       |
| `DELETE /api/trips`                   | 204        |                                       |
| `GET /api/trips/:tripId`              | 200        |                                       |
| `DELETE /api/trips/:tripId`           | 204        |                                       |
| `GET`, `POST /api/saved-places`       | 200        |                                       |
| `DELETE /api/saved-places/:id`        | 204        |                                       |
| `GET`, `POST /api/notes`              | 200, 201   |                                       |
| `DELETE /api/notes/:id`               | 204        |                                       |
| `GET /api/docs/`, `/api/openapi.json` | 200        | No session needed                     |
| `GET /health/live`, `/health/ready`   | 200        | None; not published by the web server |

## Session

`POST /api/session` returns 201 for a new visitor and 200 for a known one:

```json
{ "expiresAt": "2027-01-22T03:56:16.555Z" }
```

`DELETE /api/session` deletes the visitor with all trips and records.

## Places

`POST /api/places/search`. `near` is optional and ranks close matches first.

```json
{ "query": "coffee", "near": { "lat": 47.5615, "lng": -52.7126 } }
```

```json
{
  "places": [
    {
      "placeId": "fake:driftwood-coffee",
      "name": "Driftwood Coffee",
      "address": "Sample address, St. John’s",
      "location": { "lat": 47.5667, "lng": -52.7068 },
      "openNow": "yes",
      "accessibleParking": "unknown",
      "source": "fake"
    }
  ]
}
```

`openNow` and `accessibleParking` are `yes`, `no` or `unknown`. `source` is `google` or `fake`.

`POST /api/places/lookup` takes `{ "placeId": "fake:driftwood-coffee" }` and returns that one place, or 404 `PLACE_NOT_FOUND`.

`POST /api/places/address` takes `{ "location": { "lat": 47.5615, "lng": -52.7126 } }` and returns `{ "place": {…}, "isExact": true }`. When `isExact` is false, the place is only the closest one known, within 250 m.

## Saved places

`POST /api/saved-places` takes `{ "label": "Home", "placeId": "fake:spruce-library" }`. Saving the same label again replaces the place. `GET` returns `{ "places": [{ "id": …, "label": "Home", "place": {…} }] }`; `place` is missing if the provider no longer knows it. A visitor can have 10.

## Travel notes

`POST /api/notes` takes `{ "title": "hotel.pdf", "text": "Check in after 3 pm." }`, with up to 20,000 characters. `GET` returns `{ "notes": [{ "id": …, "title": …, "characters": 20, "createdAt": … }] }`, without the text. A visitor can have 10.

## Routes

`POST /api/routes`. Stops are in travel order and the last one is the destination. `origin.source` is `device` or `manual` with a `location`, or `place` with a `placeId`. `mode` is `drive` (the default), `walk` or `transit`. `departAt` and `arriveBy` are optional. With `arriveBy` alone, the server works out the latest departure. `departure` in the reply is `now`, `chosen` or `calculated`. A chosen departure that is too late also gets `deadline.leaveBy`.

```json
{
  "origin": { "source": "manual", "location": { "lat": 47.5615, "lng": -52.7126 } },
  "stops": [
    { "placeId": "fake:harbour-fuel", "category": "fuel", "durationMinutes": 5 },
    { "placeId": "fake:spruce-library", "category": "other", "durationMinutes": 0 }
  ],
  "arriveBy": "2026-12-23T03:30:00Z"
}
```

This deadline had already passed, so the reply says how late the trip is and what would help:

```jsonc
{
  "source": "fake",
  "mode": "drive",
  "origin": { "location": { "lat": 47.5615, "lng": -52.7126 } },
  "stops": […],
  "path": [{ "lat": 47.5615, "lng": -52.7126 }, …],
  "departAt": "2026-12-23T03:56:24.119Z",
  "departure": "now",
  "legs": [
    { "distanceMeters": 1059, "travelSeconds": 95, "arriveAt": "2026-12-23T03:57:59.119Z" },
    { "distanceMeters": 2589, "travelSeconds": 233, "arriveAt": "2026-12-23T04:06:52.119Z" }
  ],
  "distanceMeters": 3648,
  "travelSeconds": 328,
  "totalSeconds": 628,
  "deadline": {
    "at": "2026-12-23T03:30:00Z",
    "slackSeconds": -2212,
    "alternatives": [
      { "removeStops": [0], "arriveAt": "2026-12-23T04:01:48.119Z", "slackSeconds": -1908 }
    ]
  }
}
```

With Google Maps, each leg also has `maneuvers`: a direction, Google's instruction and its distance from the start of the leg.

By bus, each leg has `segments` in travel order. This is part of a real reply:

```json
[
  { "kind": "walk", "seconds": 45, "distanceMeters": 62 },
  { "kind": "wait", "seconds": 556 },
  {
    "kind": "ride",
    "seconds": 1623,
    "distanceMeters": 7470,
    "line": "10",
    "towards": "Mun Centre - Avalon Mall - Kelsey Drive",
    "from": "Gower St before Church Hill",
    "to": "Avalon Mall",
    "departAt": "2026-12-29T15:12:57.000Z",
    "arriveAt": "2026-12-29T15:40:00.000Z"
  },
  { "kind": "walk", "seconds": 492, "distanceMeters": 619 }
]
```

## Planner

`POST /api/planner`. `stops` holds the trip on screen, so that a message can change it. `origin`, `near`, `mode`, `departAt`, `arriveBy`, `conversationId`, `chosenPlaceId` and `isControlChange` are optional.

```json
{
  "message": "Take me to the clinic and get gas",
  "timeZone": "America/St_Johns",
  "origin": { "source": "manual", "location": { "lat": 47.5615, "lng": -52.7126 } },
  "stops": []
}
```

The reply is one of five types. Two clinics match, so this one is a question:

```jsonc
{
  "type": "question",
  "about": "place",
  "text": "Which place did you mean by “clinic”?",
  "options": [
    { "placeId": "fake:south-clinic", "name": "South Clinic", … },
    { "placeId": "fake:north-clinic", "name": "North Clinic", … }
  ],
  "conversationId": "be20fcdc-9a74-468c-ab54-966a68c89c4d"
}
```

Sending the answer with that `conversationId` and `chosenPlaceId` returns a proposal. Nothing is saved.

A question with `about: "time"` means that the requested time has passed. Its `time` field holds the way of travelling understood so far and the suggested answers; an empty one means leaving now:

```json
{ "mode": "drive", "options": [{ "arriveBy": "2026-12-23T21:30:00.000Z" }, {}] }
```

To answer it, or to change the time or mode of a proposal, send the new `departAt`, `arriveBy` and `mode` with `isControlChange: true`. The server plans the same trip again without calling the model. If the conversation has expired, `message` is read like any other request.

```jsonc
{
  "type": "proposal",
  "route": { … },          // same shape as a route reply
  "unsupported": [],       // wishes the plan does not take into account
  "simulated": false,      // true for the offline planner
  "conversationId": "be20fcdc-9a74-468c-ab54-966a68c89c4d"
}
```

A question about parking or access returns an answer with its sources:

```json
{
  "type": "answer",
  "status": "answered",
  "text": "No, on-street parking downtown is free all day Sunday.",
  "notes": [
    {
      "title": "Paid street parking: hours and price",
      "source": "reviewed",
      "passage": "Paid on-street parking in St. John's is enforced Monday to Friday…",
      "publisher": "City of St. John's",
      "url": "https://stjohns.ca/resident-services/parking/paid-on-street-parking/",
      "asOf": "2026-12-23"
    }
  ],
  "simulated": false,
  "conversationId": "be20fcdc-9a74-468c-ab54-966a68c89c4d"
}
```

`source` is `reviewed`, or `own` for a note of the visitor, which has no `url`. `status` is `noEvidence` when no note answers the question and `outdated` when the only one is too old. An outdated note has no `passage`.

"My current address is my home" returns `savePlace` with a `suggestion` of a `label` and a `place`. A proposal can carry the same in `savePlace`. The web app saves it with `POST /api/saved-places` after the user confirms.

If the model or map service fails, or 10 seconds pass, the status is still 200 and `type` is `unavailable`, with a `text` to show and the `places` found so far.

## Speech

`POST /api/speech` takes a recording as the request body, up to 1 MB, with the content type `audio/webm` or `audio/mp4`. It returns the words, which the web app then sends to the planner. Nothing is stored.

```json
{ "text": "Get gas, then take me to the clinic by 9:30 p.m.", "simulated": false }
```

`text` is empty when no words were recognised. Without an OpenAI key, `simulated` is true and the words are a fixed sample. A larger recording returns 413.

## Trips

`POST /api/trips` needs an `Idempotency-Key` header holding a UUID. The body is a route request, including `mode`, without `departAt` and `arriveBy`, plus a `title`.

```json
{
  "id": "88b240b7-65e9-4c88-9acc-1df50ed94690",
  "title": "Library run",
  "stopCount": 2,
  "createdAt": "2026-12-23T03:56:24.147Z"
}
```

Repeating the request with the same key returns the same trip with status 200. The same key with a different body returns 409.

`GET /api/trips` returns `{ "trips": […] }` with these summaries. `GET /api/trips/:tripId` adds the `source` and the `route` request, which is sent to `/api/routes` to get current times.

## Errors

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Some of the submitted information is not valid.",
    "requestId": "409cf879-c109-4e49-9e4d-638b08e2c487",
    "details": [{ "path": "stops", "message": "Too small: expected array to have >=1 items" }]
  }
}
```

| Status   | Code                   | Meaning                                                                                        |
| -------- | ---------------------- | ---------------------------------------------------------------------------------------------- |
| 400      | `VALIDATION_FAILED`    | The request does not match the schema                                                          |
| 401      | `UNAUTHENTICATED`      | No valid session                                                                               |
| 403      | `FORBIDDEN`            | The request came from an unlisted origin                                                       |
| 404      | `NOT_FOUND`            | Unknown address, or a trip that is not the caller's                                            |
| 409      | `CONFLICT`             | An idempotency key was reused for a different request, or 10 places or notes are already saved |
| 404, 422 | `PLACE_NOT_FOUND`      | A tapped place, or a place in a route, does not exist                                          |
| 422      | `ROUTE_NOT_FOUND`      | No way was found between the places                                                            |
| 429      | `RATE_LIMITED`         | Too many requests                                                                              |
| 500      | `INTERNAL`             | Unexpected error; `requestId` finds it in the logs                                             |
| 503      | `PROVIDER_UNAVAILABLE` | The map or speech service did not answer                                                       |
