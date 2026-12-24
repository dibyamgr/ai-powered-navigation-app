import type { ReactNode } from 'react';

import type { RoutePlan } from '@app/contracts';

import { Button } from '../../components/button';
import { StartPin } from '../map/map-pins';
import type { AvatarId } from '../traveller/avatar';
import { TimelineRow } from '../trip/timeline-row';
import type { StartPoint } from './start-point';

interface StartRowProps {
  avatar: AvatarId;
  point: StartPoint | undefined;
  route: RoutePlan | undefined;
  hasStops: boolean;
  isEditing: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  /** Controls for choosing a start, shown while none is set or it is being changed. */
  editor: ReactNode;
}

export function StartRow({
  avatar,
  point,
  route,
  hasStops,
  isEditing,
  onEdit,
  onCancelEdit,
  editor,
}: StartRowProps) {
  const isSummary = point && !isEditing;
  const firstLeg = route?.legs[0];
  return (
    <TimelineRow
      marker={<StartPin avatar={avatar} size={36} />}
      heading={isSummary ? startName(point) : 'Where are you starting?'}
      hasNext={hasStops}
      time={route?.departAt}
      nextLeg={route && firstLeg && { leg: firstLeg, index: 0, mode: route.mode }}
    >
      {isSummary ? (
        <div className="text-ink-soft flex items-center justify-between gap-2 text-sm">
          <StartDetails point={point} />
          <Button variant="quiet" className="-my-2 -mr-3" onClick={onEdit}>
            Change
          </Button>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {editor}
          {point && (
            <Button variant="quiet" className="-ml-4" onClick={onCancelEdit}>
              Keep current start
            </Button>
          )}
        </div>
      )}
    </TimelineRow>
  );
}

function startName(point: StartPoint): string {
  switch (point.source) {
    case 'place':
      return point.place.name;
    case 'device':
      return 'You are here';
    case 'manual':
      return 'Your spot on the map';
  }
}

/** Coordinates mean little to a person, so they are left out. */
function StartDetails({ point }: { point: StartPoint }) {
  switch (point.source) {
    case 'place':
      return <p className="truncate">{point.place.address}</p>;
    case 'device':
      return <p>Your location, accurate to about {Math.round(point.accuracyMeters)} m</p>;
    case 'manual':
      return <p>Marked with your avatar</p>;
  }
}
