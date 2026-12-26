import { useMutation } from '@tanstack/react-query';

import type { RoutePlan } from '@app/contracts';

import { Button } from '../../components/button';
import { ErrorNotice } from '../../components/error-notice';
import { fetchRoute } from '../trip/use-trip-planner';
import type { ActiveTrip } from './active-trip';
import type { Fix } from './navigation-state';
import { currentPosition } from './position-source';

interface ResumeTripProps {
  trip: ActiveTrip;
  hasSession: boolean;
  onResume: (route: RoutePlan, from: Fix) => void;
  onDiscard: () => void;
}

/** Offers to go on with a trip that was under way when the page was closed. */
export function ResumeTrip({ trip, hasSession, onResume, onDiscard }: ResumeTripProps) {
  const resuming = useMutation({
    mutationFn: async () => {
      const from = await currentPosition();
      const route = await fetchRoute({
        origin: { source: 'device', location: from.location },
        stops: trip.stops,
        mode: trip.mode,
      });
      return { route, from };
    },
    onSuccess: ({ route, from }) => {
      onResume(route, from);
    },
  });
  const { length } = trip.stops;
  return (
    <section aria-labelledby="resume-trip" className="bg-mint mb-11 space-y-3 rounded-2xl p-4">
      <div>
        <h2 id="resume-trip" className="text-lg font-bold tracking-tight">
          Continue your trip?
        </h2>
        <p className="text-sm">
          {length === 1 ? '1 stop' : `${length} stops`} to go. The route starts from where you are
          now.
        </p>
      </div>
      {resuming.error && <ErrorNotice error={resuming.error} />}
      <div className="flex gap-2">
        <Button
          className="flex-1"
          disabled={!hasSession || resuming.isPending}
          onClick={() => {
            resuming.mutate();
          }}
        >
          {resuming.isPending ? 'Finding your route…' : 'Continue trip'}
        </Button>
        <Button variant="quiet" disabled={resuming.isPending} onClick={onDiscard}>
          End trip
        </Button>
      </div>
    </section>
  );
}
