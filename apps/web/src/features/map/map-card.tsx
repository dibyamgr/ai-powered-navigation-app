import { MapPin, Plus, X } from 'lucide-react';
import { motion } from 'motion/react';

import type { LatLng, Place } from '@app/contracts';

import { Button } from '../../components/button';
import { ErrorNotice } from '../../components/error-notice';
import { formatTime } from '../../lib/format';
import { addressName, useAddress } from '../location/use-address';
import { GoogleAttribution, PlaceFacts } from '../places/place-facts';
import type { DraftStop } from '../trip/draft-stops';
import { legColor } from '../trip/leg-colors';
import { usePlaceDetails } from './use-map-selection';
import type { MapSelection } from './use-map-selection';

interface MapCardProps {
  selection: MapSelection;
  isTripFull: boolean;
  onAdd: (place: Place) => void;
  onStartAtPlace: (place: Place) => void;
  onStartAtPoint: (location: LatLng) => void;
  onClose: () => void;
}

/** Card for whatever was tapped on the map and is not part of the trip yet. */
export function MapCard({ selection, onClose, ...actions }: MapCardProps) {
  if (selection.type === 'point') {
    return <PointCard location={selection.location} onClose={onClose} {...actions} />;
  }
  return <PlaceCard placeId={selection.placeId} onClose={onClose} {...actions} />;
}

function PointCard({
  location,
  isTripFull,
  onAdd,
  onStartAtPoint,
  onClose,
}: Omit<MapCardProps, 'selection' | 'onStartAtPlace'> & { location: LatLng }) {
  const address = useAddress(location);
  return (
    <Card label="Spot on the map" onClose={onClose}>
      <p className="pr-10 text-lg leading-tight font-bold">
        {address ? addressName(address) : 'This spot?'}
      </p>
      <p className="text-ink-soft text-sm">
        {address?.place.address ?? 'Start from here, or tap a shop or landmark.'}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {address?.isExact && (
          <Button
            disabled={isTripFull}
            onClick={() => {
              onAdd(address.place);
            }}
          >
            <Plus aria-hidden size={18} />
            Add to trip
          </Button>
        )}
        <Button
          variant={address?.isExact ? 'secondary' : 'primary'}
          onClick={() => {
            onStartAtPoint(location);
          }}
        >
          <MapPin aria-hidden size={18} />
          Start here
        </Button>
      </div>
      {address?.place.source === 'google' && <GoogleAttribution />}
    </Card>
  );
}

function PlaceCard({
  placeId,
  isTripFull,
  onAdd,
  onStartAtPlace,
  onClose,
}: Omit<MapCardProps, 'selection' | 'onStartAtPoint'> & { placeId: string }) {
  const { data: place, error } = usePlaceDetails(placeId);
  return (
    <Card label={place?.name ?? 'Place details'} onClose={onClose}>
      <div role="status">
        {!place && !error && (
          <div className="animate-pulse space-y-2 motion-reduce:animate-none">
            <p className="font-bold">Looking this place up…</p>
            <span className="bg-mist block h-3 w-3/4 rounded-full" />
            <span className="bg-mist block h-3 w-1/2 rounded-full" />
          </div>
        )}
      </div>
      {error && <ErrorNotice error={error} />}
      {place && (
        <>
          <p className="pr-10 text-lg leading-tight font-bold">{place.name}</p>
          <PlaceFacts place={place} />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              disabled={isTripFull}
              onClick={() => {
                onAdd(place);
              }}
            >
              <Plus aria-hidden size={18} />
              Add to trip
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                onStartAtPlace(place);
              }}
            >
              Start here
            </Button>
          </div>
          {place.source === 'google' && <GoogleAttribution />}
        </>
      )}
    </Card>
  );
}

interface StopCardProps {
  stop: DraftStop;
  index: number;
  arriveAt: string | undefined;
  onRemove: () => void;
  onClose: () => void;
}

/** Card for a stop whose pin was tapped. */
export const StopCard = ({ stop, index, arriveAt, onRemove, onClose }: StopCardProps) => (
  <Card label={stop.place.name} onClose={onClose}>
    <p className="text-sm font-bold" style={{ color: legColor(index) }}>
      Stop {index + 1}
      {arriveAt && `, arriving ${formatTime(arriveAt)}`}
    </p>
    <p className="pr-10 text-lg leading-tight font-bold">{stop.place.name}</p>
    <PlaceFacts place={stop.place} />
    <Button variant="secondary" className="mt-3" onClick={onRemove}>
      Remove from trip
    </Button>
    {stop.place.source === 'google' && <GoogleAttribution />}
  </Card>
);

interface CardProps {
  label: string;
  onClose: () => void;
  children: React.ReactNode;
}

const Card = ({ label, onClose, children }: CardProps) => (
  <motion.section
    aria-label={label}
    initial={{ opacity: 0, y: 24, scale: 0.96 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    transition={{ type: 'spring', stiffness: 380, damping: 28 }}
    className="shadow-panel pointer-events-auto relative w-full max-w-sm rounded-3xl bg-white p-4"
  >
    {children}
    <button
      type="button"
      aria-label="Close card"
      onClick={onClose}
      className="hover:bg-mist absolute top-2 right-2 grid size-11 place-items-center rounded-full transition"
    >
      <X aria-hidden size={18} />
    </button>
  </motion.section>
);
