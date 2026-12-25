import type { PlaceSuggestion } from '@app/contracts';

import { Button } from '../../components/button';
import { ErrorNotice } from '../../components/error-notice';
import { PlaceIcon } from './place-icon';
import type { useSavePlace } from './use-saved-places';

interface SavePlaceOfferProps {
  suggestion: PlaceSuggestion;
  saving: ReturnType<typeof useSavePlace>;
}

/** The assistant only suggests a place to remember; this button is what saves it. */
export function SavePlaceOffer({ suggestion: { label, place }, saving }: SavePlaceOfferProps) {
  // The last request may have been about another place.
  const isThisOne = saving.variables?.label === label && saving.variables.placeId === place.placeId;
  return (
    <div className="border-line space-y-3 rounded-xl border bg-white p-3">
      <p className="flex items-start gap-2 leading-snug">
        <PlaceIcon label={label} size={18} className="text-route mt-0.5 shrink-0" />
        <span className="min-w-0">
          <span className="block font-bold">{place.name}</span>
          <span className="text-ink-soft block text-sm">{place.address}</span>
        </span>
      </p>
      {isThisOne && saving.isSuccess ? (
        <p role="status" className="text-open text-sm font-semibold">
          Saved. From now on, just say “{label.toLowerCase()}”.
        </p>
      ) : (
        <Button
          variant="secondary"
          disabled={saving.isPending}
          onClick={() => {
            saving.mutate({ label, placeId: place.placeId });
          }}
        >
          Save as {label}
        </Button>
      )}
      {isThisOne && saving.error && <ErrorNotice error={saving.error} />}
    </div>
  );
}
