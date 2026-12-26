import { Send } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';

import type { Place, PlaceSuggestion, PlannerReply, RoutePlan } from '@app/contracts';

import { Button } from '../../components/button';
import { ErrorNotice } from '../../components/error-notice';
import { formatDistance, formatDuration, formatTime } from '../../lib/format';
import { COMPANION_NAME, companionMessage, daypartAt } from '../companion/companion-message';
import { HarbourScene } from '../companion/harbour-scene';
import { Puffin } from '../companion/puffin';
import { GoogleAttribution } from '../places/place-facts';
import { SavePlaceOffer } from '../saved-places/save-place-offer';
import { useSavePlace } from '../saved-places/use-saved-places';
import { Avatar } from '../traveller/avatar';
import { TravellerPicker } from '../traveller/traveller-picker';
import type { useTraveller } from '../traveller/use-traveller';
import { DeadlineOptions, DeadlineStatus } from '../trip/deadline-notice';
import type { TripRevision } from '../trip/deadline-notice';
import { describeTiming } from '../trip/deadline';
import type { TripTiming } from '../trip/draft-stops';
import { DepartureNotice } from '../trip/route-summary';
import { StopNumber } from '../trip/stop-number';
import { VoiceButton, VoiceStatus } from '../voice/voice-controls';
import { useVoice } from '../voice/use-voice';
import { NoteAnswer } from './note-answer';
import type { useAssistant } from './use-assistant';

const MAX_LENGTH = 500;
const EXAMPLES = [
  'Coffee, then a pharmacy',
  'Groceries, then home by 6 pm',
  'This is my home',
  'Is street parking free on Sunday?',
];

interface AssistantPanelProps {
  assistant: ReturnType<typeof useAssistant>;
  people: ReturnType<typeof useTraveller>;
  hasStart: boolean;
  stopCount: number;
  /** The calculated route of the trip on screen. */
  route: RoutePlan | undefined;
  onAccept: (route: RoutePlan) => void;
  onRevise: (route: RoutePlan, revision: TripRevision) => void;
  onChooseTime: (timing: TripTiming) => void;
  onAddPlace: (place: Place) => void;
}

export function AssistantPanel({
  assistant,
  people,
  hasStart,
  stopCount,
  route,
  onAccept,
  onRevise,
  onChooseTime,
  onAddPlace,
}: AssistantPanelProps) {
  const inputId = useId();
  const { text, setText, send, reply, isPending, error } = assistant;
  const saving = useSavePlace();
  const savePlace = ({ label, place }: PlaceSuggestion) => {
    saving.mutate({ label, placeId: place.placeId });
  };
  const voice = useVoice({ assistant, onAccept, onSavePlace: savePlace });
  const { traveller, update } = people;
  const [isChoosingAvatar, setIsChoosingAvatar] = useState(false);
  const hasStops = stopCount > 0;
  const now = new Date();
  const message = companionMessage({
    name: traveller.name.trim(),
    now,
    isListening: voice.status === 'listening',
    isThinking: isPending || voice.status === 'transcribing',
    reply: reply?.type,
    hasStart,
    stopCount,
    route,
  });

  return (
    <section aria-label="Trip assistant" className="space-y-4">
      <h2 className="sr-only">Plan your trip with AI</h2>
      <div className="relative -mx-5 -mt-5 flex h-40 items-end overflow-hidden md:rounded-t-3xl">
        <HarbourScene daypart={daypartAt(now)} />
        <Puffin mood={message.mood} className="relative z-10 mb-1 ml-3 h-28 w-26 shrink-0" />
        <div className="relative z-10 mr-14 mb-8 min-w-0 flex-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={message.text}
              initial={{ opacity: 0, scale: 0.9, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.18 }}
              className="shadow-panel relative origin-bottom-left rounded-2xl rounded-bl-sm bg-white px-4 py-3"
            >
              <p className="text-ai text-xs font-bold">{COMPANION_NAME}</p>
              <p className="text-[1.0625rem] leading-snug font-bold">{message.text}</p>
            </motion.div>
          </AnimatePresence>
        </div>
        <button
          type="button"
          aria-label="Choose your avatar"
          aria-expanded={isChoosingAvatar}
          onClick={() => {
            setIsChoosingAvatar((isOpen) => !isOpen);
          }}
          className="shadow-panel absolute top-2 right-3 z-20 rounded-full bg-white p-0.5 transition hover:scale-110 hover:rotate-6"
        >
          <Avatar id={traveller.avatar} size={40} />
        </button>
      </div>
      {isChoosingAvatar && (
        <TravellerPicker
          traveller={traveller}
          onChange={update}
          onClose={() => {
            setIsChoosingAvatar(false);
          }}
        />
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send(text);
        }}
      >
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-semibold">
          {hasStops ? 'What should change?' : 'Describe your trip'}
        </label>
        <div className="border-ai/35 focus-within:border-ai ring-ai has-[textarea:focus]:ring-1 hover:border-ai flex items-end gap-2 rounded-2xl border-[1.5px] bg-white p-2 transition-colors">
          <textarea
            id={inputId}
            aria-describedby={`${inputId}-hint`}
            rows={2}
            maxLength={MAX_LENGTH}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
            }}
            onKeyDown={(event) => {
              // Enter also confirms text composition in some languages.
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              send(text);
            }}
            className="min-w-0 flex-1 resize-none px-1.5 py-1 outline-none!"
          />
          <VoiceButton voice={voice} isDisabled={isPending} />
          <Button
            type="submit"
            aria-label="Send"
            className="size-11 rounded-full! px-0!"
            disabled={isPending || text.trim() === ''}
          >
            <Send aria-hidden size={18} />
          </Button>
        </div>
        <p id={`${inputId}-hint`} className="text-ink-soft mt-1.5 text-sm">
          {!hasStops && 'Say when, too: “leave at 8” or “be there by 4:30”. '}
          An AI service processes your words, places and notes.
        </p>
        {!hasStops && !reply && text === '' && (
          <ul aria-label="Examples" className="mt-3 flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <li key={example}>
                <button
                  type="button"
                  onClick={() => {
                    setText(example);
                  }}
                  className="bg-ai-soft text-ai hover:bg-ai min-h-9 rounded-full px-3.5 text-sm font-semibold transition hover:-translate-y-0.5 hover:text-white hover:shadow-md"
                >
                  {example}
                </button>
              </li>
            ))}
          </ul>
        )}
      </form>

      <VoiceStatus voice={voice} />
      <div role="status">
        {isPending && (
          <p className="text-ai flex items-center gap-2 text-sm font-semibold">
            <TypingDots />
            Working on it…
          </p>
        )}
      </div>
      {error && <ErrorNotice error={error} />}
      {reply && (
        <motion.div
          key={JSON.stringify(reply)}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          <Reply
            reply={reply}
            hasStart={hasStart}
            saving={saving}
            onSend={send}
            onDismiss={assistant.dismiss}
            onAccept={onAccept}
            onRevise={onRevise}
            onChooseTime={onChooseTime}
            isChanging={assistant.isChanging}
            onAddPlace={onAddPlace}
          />
        </motion.div>
      )}
    </section>
  );
}

const TypingDots = () => (
  <span aria-hidden className="flex gap-1">
    {[0, 1, 2].map((index) => (
      <span
        key={index}
        className="bg-ai size-2 animate-bounce rounded-full motion-reduce:animate-none"
        style={{ animationDelay: `${index * 130}ms` }}
      />
    ))}
  </span>
);

interface ReplyProps {
  reply: PlannerReply;
  hasStart: boolean;
  saving: ReturnType<typeof useSavePlace>;
  onSend: (message: string, chosenPlaceId?: string) => void;
  onDismiss: () => void;
  onAccept: (route: RoutePlan) => void;
  onRevise: (route: RoutePlan, revision: TripRevision) => void;
  onChooseTime: (timing: TripTiming) => void;
  /** The trip is being planned again after a change of its time or mode. */
  isChanging: boolean;
  onAddPlace: (place: Place) => void;
}

function Reply({
  reply,
  hasStart,
  saving,
  onSend,
  onDismiss,
  onAccept,
  onRevise,
  onChooseTime,
  isChanging,
  onAddPlace,
}: ReplyProps) {
  switch (reply.type) {
    case 'question':
      return (
        <div className="bg-ai-soft space-y-3 rounded-2xl p-4">
          <p role="alert" className="font-bold">
            {reply.text}
          </p>
          <PlaceOptions
            places={reply.options}
            actionLabel="Choose"
            onSelect={(place) => {
              onSend(place.name, place.placeId);
            }}
          />
          {reply.time && (
            <>
              <div className="flex flex-wrap gap-2">
                {reply.time.options.map((timing) => (
                  <Button
                    key={describeTiming(timing)}
                    disabled={isChanging}
                    onClick={() => {
                      onChooseTime(timing);
                    }}
                  >
                    {describeTiming(timing)}
                  </Button>
                ))}
              </div>
              <p className="text-sm">Or set another time below.</p>
            </>
          )}
          {reply.about === 'start' && hasStart && (
            <Button
              onClick={() => {
                onSend('My start point is set. Plan the trip.');
              }}
            >
              Plan from this start
            </Button>
          )}
        </div>
      );
    case 'proposal':
      return (
        <Proposal
          route={reply.route}
          savePlace={
            reply.savePlace && <SavePlaceOffer suggestion={reply.savePlace} saving={saving} />
          }
          unsupported={reply.unsupported}
          isSimulated={reply.simulated}
          isChanging={isChanging}
          onAccept={onAccept}
          onRevise={onRevise}
          onDismiss={onDismiss}
        />
      );
    case 'answer':
      return <NoteAnswer answer={reply} onDismiss={onDismiss} />;
    case 'savePlace':
      return (
        <div
          role="group"
          aria-label="Place to save"
          className="bg-ai-soft space-y-3 rounded-2xl p-4"
        >
          <SavePlaceOffer suggestion={reply.suggestion} saving={saving} />
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                onAddPlace(reply.suggestion.place);
                onDismiss();
              }}
            >
              Add as next stop
            </Button>
            <Button variant="quiet" onClick={onDismiss}>
              Close
            </Button>
          </div>
        </div>
      );
    case 'unavailable':
      return (
        <div className="bg-ai-soft space-y-3 rounded-2xl p-4">
          <p role="alert" className="border-alert border-l-4 pl-3 text-sm">
            {reply.text}
          </p>
          {reply.places.length > 0 && <p className="text-sm font-semibold">Places found so far</p>}
          <PlaceOptions places={reply.places} actionLabel="Add" onSelect={onAddPlace} />
        </div>
      );
  }
}

interface PlaceOptionsProps {
  places: Place[];
  actionLabel: string;
  onSelect: (place: Place) => void;
}

function PlaceOptions({ places, actionLabel, onSelect }: PlaceOptionsProps) {
  if (places.length === 0) return null;
  return (
    <>
      <ul className="space-y-2">
        {places.map((place) => (
          <li key={place.placeId}>
            <button
              type="button"
              aria-label={`${actionLabel} ${place.name}, ${place.address}`}
              onClick={() => {
                onSelect(place);
              }}
              className="border-line hover:border-route min-h-11 w-full rounded-xl border bg-white px-3 py-2 text-left transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <span className="block leading-snug font-bold">{place.name}</span>
              <span className="text-ink-soft block text-sm">{place.address}</span>
            </button>
          </li>
        ))}
      </ul>
      {places.some((place) => place.source === 'google') && <GoogleAttribution />}
    </>
  );
}

interface ProposalProps {
  route: RoutePlan;
  /** Offer to remember a place that was named in the request. */
  savePlace: ReactNode;
  unsupported: string[];
  isSimulated: boolean;
  isChanging: boolean;
  onAccept: (route: RoutePlan) => void;
  onRevise: (route: RoutePlan, revision: TripRevision) => void;
  onDismiss: () => void;
}

function Proposal({
  route,
  savePlace,
  unsupported,
  isSimulated,
  isChanging,
  onAccept,
  onRevise,
  onDismiss,
}: ProposalProps) {
  const arriveAt = route.legs.at(-1)?.arriveAt;
  return (
    <div role="group" aria-label="Suggested trip" className="bg-ai-soft space-y-3 rounded-2xl p-4">
      <div role="status">
        <p className="font-bold">Suggested trip</p>
        <p className="text-sm tabular-nums">
          {formatDuration(route.totalSeconds)}, {formatDistance(route.distanceMeters)}
          {arriveAt && `, arriving ${formatTime(arriveAt)}`}
        </p>
      </div>
      {route.origin.place && <p className="text-sm">From {route.origin.place.name}</p>}
      <ol className="space-y-2">
        {route.stops.map(({ place }, index) => (
          <li key={`${index}-${place.placeId}`} className="flex gap-3">
            <StopNumber index={index} />
            <span className="min-w-0">
              <span className="block leading-snug font-bold">{place.name}</span>
              <span className="text-ink-soft block truncate text-sm">{place.address}</span>
            </span>
          </li>
        ))}
      </ol>
      {route.source === 'google' && <GoogleAttribution />}
      <DepartureNotice route={route} />
      {route.deadline && <DeadlineStatus {...route.deadline} />}
      <DeadlineOptions
        route={route}
        isDisabled={isChanging}
        onRevise={(revision) => {
          onRevise(route, revision);
        }}
      />
      {unsupported.length > 0 && (
        <div className="border-alert border-l-4 pl-3 text-sm">
          <p className="font-semibold">Not taken into account</p>
          <ul>
            {unsupported.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {isSimulated && (
        <p className="text-sm">Offline demo planner: it recognises only a few phrases.</p>
      )}
      {savePlace}
      <div className="flex gap-2">
        <Button
          disabled={isChanging}
          onClick={() => {
            onAccept(route);
          }}
        >
          Use this trip
        </Button>
        <Button variant="quiet" disabled={isChanging} onClick={onDismiss}>
          Not now
        </Button>
      </div>
    </div>
  );
}
