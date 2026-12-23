# ADR-0004: Store place references, not provider content

- **Status:** Accepted
- **Date:** 2026-12-22

## Context

Saved trips need to show place names and a route later. Google Maps Platform terms allow place IDs to be stored indefinitely and coordinates for up to 30 days. They do not provide an exception for names, addresses, distances, durations or route lines. They also forbid showing Places and Routes content on a non-Google map.

The first schema copied names, addresses, coordinates and route totals into `trips` and `stops`.

## Decision

- Store the place ID, category, visit length and order of each stop, plus a title written by the user. Coordinates are stored only for a start point supplied by the user or their device.
- Look up places and compute the route again whenever a trip is opened.
- Accept only place IDs from the client. The server obtains coordinates from the provider.
- When Google Maps cannot load, show Google results as an attributed list and leave them off the coordinate grid.

## Alternatives considered

| Option                                   | Reason not chosen                                                       |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| Copy provider content into the trip      | Not permitted by the terms, and becomes outdated.                       |
| Cache coordinates for 30 days            | Adds expiry handling and saves little, since names must be fetched too. |
| OpenStreetMap data, which allows storage | Changes the approved provider; opening hours and traffic are weaker.    |

## Consequences

- Opening a trip always shows current times and opening hours.
- Opening a trip costs one details request per place and one route request, and fails while the provider is down. The trip list and deletion keep working.
- Each new route during a drive looks up the remaining stops again. Place details are not cached on the server, because the terms have no exception for it.
- A place removed by the provider makes the saved trip unavailable to route until that place is replaced.
