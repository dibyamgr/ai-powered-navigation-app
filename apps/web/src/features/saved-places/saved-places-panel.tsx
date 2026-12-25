import { Plus } from 'lucide-react';
import { useId, useState } from 'react';

import { MAX_SAVED_PLACES } from '@app/contracts';
import type { LatLng, Place, SavedPlace } from '@app/contracts';

import { Button } from '../../components/button';
import { ConfirmButton } from '../../components/confirm-button';
import { ErrorNotice } from '../../components/error-notice';
import { PlaceSearch } from '../places/place-search';
import { PlaceIcon } from './place-icon';
import { useDeleteSavedPlace, useSavedPlaces, useSavePlace } from './use-saved-places';

/** Always listed, so that it is clear what can be saved. */
const USUAL_LABELS = ['Home', 'Work'];

interface SavedPlacesPanelProps {
  hasSession: boolean;
  getNear: () => LatLng;
  /** The address of the start point, when it is known exactly. */
  here: Place | undefined;
}

export function SavedPlacesPanel({ hasSession, getNear, here }: SavedPlacesPanelProps) {
  const { data, error } = useSavedPlaces(hasSession);
  const saving = useSavePlace();
  const remove = useDeleteSavedPlace();
  /** The label being given a place; an empty one still needs a name. */
  const [editing, setEditing] = useState<string>();
  const places = data?.places ?? [];
  const isTaken = (label: string) =>
    places.some((saved) => saved.label.toLowerCase() === label.toLowerCase());
  const open = USUAL_LABELS.filter((label) => !isTaken(label));

  const save = (label: string, place: Place) => {
    saving.mutate(
      { label, placeId: place.placeId },
      {
        onSuccess: () => {
          setEditing(undefined);
        },
      },
    );
  };

  return (
    <section aria-label="Your places" className="space-y-3">
      <h3 className="font-bold">Your places</h3>
      <p className="text-ink-soft text-sm">Save them once, then just say “take me home”.</p>
      {error && <ErrorNotice error={error} />}
      {remove.error && <ErrorNotice error={remove.error} />}
      {data && (
        <ul className="space-y-2">
          {places.map((saved) => (
            <SavedRow
              key={saved.id}
              saved={saved}
              onChange={() => {
                setEditing(saved.label);
              }}
              onDelete={() => {
                remove.mutate(saved.id);
              }}
            />
          ))}
          {open.map((label) => (
            <AddRow
              key={label}
              label={`Add ${label.toLowerCase()}`}
              icon={label}
              onClick={() => {
                setEditing(label);
              }}
            />
          ))}
          {places.length < MAX_SAVED_PLACES && (
            <AddRow
              label="Add another place"
              onClick={() => {
                setEditing('');
              }}
            />
          )}
        </ul>
      )}
      {editing !== undefined && (
        <PlaceEditor
          key={editing}
          label={editing}
          here={here}
          getNear={getNear}
          saving={saving}
          onSave={save}
          onCancel={() => {
            setEditing(undefined);
          }}
        />
      )}
    </section>
  );
}

interface SavedRowProps {
  saved: SavedPlace;
  onChange: () => void;
  onDelete: () => void;
}

function SavedRow({ saved: { label, place }, onChange, onDelete }: SavedRowProps) {
  return (
    <li className="border-line flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-white p-3">
      <PlaceIcon label={label} size={20} className="text-route shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="leading-snug font-bold">{label}</p>
        <p className="text-ink-soft truncate text-sm">
          {place ? place.name : 'This place is no longer on the map. Choose it again.'}
        </p>
      </div>
      <Button variant="quiet" className="px-3!" aria-label={`Change ${label}`} onClick={onChange}>
        Change
      </Button>
      <ConfirmButton
        label="Delete"
        accessibleLabel={`Delete ${label}`}
        confirmLabel={`Delete ${label}`}
        onConfirm={onDelete}
      />
    </li>
  );
}

interface AddRowProps {
  label: string;
  /** Name of the usual place whose icon is shown. */
  icon?: string;
  onClick: () => void;
}

function AddRow({ label, icon, onClick }: AddRowProps) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="border-line hover:border-route text-route flex min-h-12 w-full items-center gap-3 rounded-xl border border-dashed px-3 text-sm font-semibold transition-colors"
      >
        {icon ? <PlaceIcon label={icon} size={20} /> : <Plus aria-hidden size={20} />}
        {label}
      </button>
    </li>
  );
}

interface PlaceEditorProps {
  label: string;
  here: Place | undefined;
  getNear: () => LatLng;
  saving: ReturnType<typeof useSavePlace>;
  onSave: (label: string, place: Place) => void;
  onCancel: () => void;
}

function PlaceEditor({ label, here, getNear, saving, onSave, onCancel }: PlaceEditorProps) {
  const id = useId();
  const [name, setName] = useState(label);
  const chosen = name.trim();
  return (
    <div className="bg-mist space-y-3 rounded-2xl p-4">
      {label === '' && (
        <div>
          <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
            What do you call this place?
          </label>
          <input
            id={id}
            type="text"
            autoFocus
            maxLength={30}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
            className="border-line hover:border-ink-soft min-h-11 w-full rounded-lg border bg-white px-3"
          />
        </div>
      )}
      {chosen !== '' && (
        <>
          {here && (
            <Button
              variant="secondary"
              className="w-full bg-white"
              disabled={saving.isPending}
              onClick={() => {
                onSave(chosen, here);
              }}
            >
              Use where I am: {here.name}
            </Button>
          )}
          <PlaceSearch
            label={`Address of ${chosen}`}
            selectLabel="Save"
            getNear={getNear}
            onSelect={(place) => {
              onSave(chosen, place);
            }}
          />
        </>
      )}
      {saving.error && <ErrorNotice error={saving.error} />}
      <Button variant="quiet" className="-ml-4" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
}
