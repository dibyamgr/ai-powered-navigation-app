# ADR-0009: Travel by car, on foot and by bus

- **Status:** Accepted
- **Date:** 2026-12-24

## Context

Routes were for driving only. Walking needs little more than another setting in the Google Routes API. Buses differ: Google accepts no stops in between for public transit, follows a timetable, and leaves the wait for the first bus out of its travel time.

## Decision

- A route request has one `mode` for the whole trip: `drive`, `walk` or `transit`. Saved trips keep it.
- Plan a bus trip one leg at a time. Each leg departs when the visit before it ends.
- Divide a bus leg into walks, waits and rides. Waits are calculated from the departure times in Google's reply, so that the parts add up to the arrival time.
- If Google returns a leg without a bus, show it as a walk and say so.
- During a trip, arrival by bus follows the timetable. A bus that leaves the drawn line does not cause a new route, because the passenger cannot change its way.

## Alternatives considered

| Option                                  | Reason not chosen                                                                              |
| --------------------------------------- | ---------------------------------------------------------------------------------------------- |
| A mode for each leg                     | More choices for the user and the model. One mode covers the scenarios in the requirements.    |
| All bus legs requested at the same time | Later legs would use the wrong part of the timetable.                                          |
| Importing the bus operator's timetable  | Google already includes Metrobus. A second source would need its own updates and route search. |

## Consequences

- A bus trip costs one route request per stop instead of one per trip. For a late trip, only one alternative is calculated instead of up to four.
- Bus times are planned times. Delays are not known.
- In the evening and at night, many bus trips are walks.
