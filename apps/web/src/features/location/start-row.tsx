import { House } from 'lucide-react';
import type { ReactNode } from 'react';

import type { Address, RoutePlan } from '@app/contracts';

import { Button } from '../../components/button';
import { StartPin } from '../map/map-pins';
import type { AvatarId } from '../traveller/avatar';
import { TimelineRow } from '../trip/timeline-row';
import type { StartPoint } from './start-point';
import { addressName } from './use-address';

interface StartRowProps {
  avatar: AvatarId;
  point: StartPoint | undefined;
  /** Address of a device or map point, once it is known. */
  address: Address | undefined;
  route: RoutePlan | undefined;
  hasStops: boolean;
  isEditing: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  /** Controls for choosing a start, shown while none is set or it is being changed. */
  editor: ReactNode;
  /** Keeps the current start as home. Absent when home is saved or the address is not exact. */
  onSaveHome: (() => void) | undefined;
}

export function StartRow({
  avatar,
  point,
  address,
  route,
  hasStops,
  isEditing,
  onEdit,
  onCancelEdit,
  editor,
  onSaveHome,
}: StartRowProps) {
  const isSummary = point && !isEditing;
  const firstLeg = route?.legs[0];
  return (
    <TimelineRow
      marker={<StartPin avatar={avatar} size={36} />}
      heading={isSummary ? startName(point, address) : 'Where are you starting?'}
      hasNext={hasStops}
      time={route?.departAt}
      nextLeg={route && firstLeg && { leg: firstLeg, index: 0, mode: route.mode }}
    >
      {isSummary ? (
        <div className="text-ink-soft text-sm">
          <StartDetails point={point} address={address} />
          <div className="-mb-2 -ml-4 flex">
            <Button variant="quiet" onClick={onEdit}>
              Change
            </Button>
            {onSaveHome && (
              <Button variant="quiet" onClick={onSaveHome}>
                <House aria-hidden size={16} />
                Save as home
              </Button>
            )}
          </div>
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

function startName(point: StartPoint, address: Address | undefined): string {
  if (point.source === 'place') return point.place.name;
  if (address) return addressName(address);
  return point.source === 'device' ? 'You are here' : 'Your spot on the map';
}

/** Coordinates mean little to a person, so they are left out. */
function StartDetails({ point, address }: Pick<StartRowProps, 'address'> & { point: StartPoint }) {
  if (point.source === 'place') return <p className="truncate">{point.place.address}</p>;
  return (
    <>
      {address && <p className="truncate">{address.place.address}</p>}
      {point.source === 'device' && (
        <p>Your location, accurate to about {Math.round(point.accuracyMeters)} m</p>
      )}
      {point.source === 'manual' && address && <p>Your spot on the map</p>}
    </>
  );
}
