import type { ReactNode } from 'react';

import type { RoutePlan } from '@app/contracts';

import { Button } from '../../components/button';
import { StartPin } from '../map/map-pins';
import { TimelineRow } from '../trip/timeline-row';
import type { StartPoint } from './start-point';

interface StartRowProps {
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
  point,
  route,
  hasStops,
  isEditing,
  onEdit,
  onCancelEdit,
  editor,
}: StartRowProps) {
  const isSummary = point && !isEditing;
  return (
    <TimelineRow
      marker={<StartPin />}
      heading={isSummary ? startName(point) : 'Where are you starting?'}
      hasNext={hasStops}
      time={route?.departAt}
      nextLeg={route?.legs[0]}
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
      return 'Your current location';
    case 'manual':
      return 'Point chosen on the map';
  }
}

function StartDetails({ point }: { point: StartPoint }) {
  if (point.source === 'place') return <p className="truncate">{point.place.address}</p>;
  const { lat, lng } = point.location;
  return (
    <div className="tabular-nums">
      <p>
        {lat.toFixed(4)}, {lng.toFixed(4)}
      </p>
      {point.source === 'device' && <p>Accurate to about {Math.round(point.accuracyMeters)} m</p>}
    </div>
  );
}
