import { Send, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { useId } from 'react';

import type { Place, PlannerReply, RoutePlan } from '@app/contracts';

import { Button } from '../../components/button';
import { ErrorNotice } from '../../components/error-notice';
import { formatDistance, formatDuration, formatTime } from '../../lib/format';
import { GoogleAttribution } from '../places/place-search';
import { DeadlineOptions, DeadlineStatus } from '../trip/deadline-notice';
import type { TripRevision } from '../trip/deadline-notice';
import { StopNumber } from '../trip/stop-number';
import { VoiceButton, VoiceStatus } from '../voice/voice-controls';
import { useVoice } from '../voice/use-voice';
import { NoteAnswer } from './note-answer';
import type { useAssistant } from './use-assistant';

const MAX_LENGTH = 500;
const EXAMPLES = [
  'Coffee, then a pharmacy',
  'Groceries, then home by 6 pm',
  'Is street parking free on Sunday?',
];

interface AssistantPanelProps {
  assistant: ReturnType<typeof useAssistant>;
  hasStart: boolean;
  hasStops: boolean;
  onAccept: (route: RoutePlan) => void;
  onRevise: (route: RoutePlan, revision: TripRevision) => void;
  onAddPlace: (place: Place) => void;
}

export function AssistantPanel({
  assistant,
  hasStart,
  hasStops,
  onAccept,
  onRevise,
  onAddPlace,
}: AssistantPanelProps) {
  const inputId = useId();
  const { text, setText, send, reply, isPending, error } = assistant;
  const voice = useVoice({ assistant, onAccept });

  return (
    <section aria-label="Trip assistant" className="space-y-4">
      <h2 className="flex items-center gap-2.5 text-xl font-bold tracking-tight">
        <span className="bg-ai-soft text-ai grid size-9 place-items-center rounded-full">
          <Sparkles aria-hidden size={18} />
        </span>
        Plan your trip with AI
      </h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send(text);
        }}
      >
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-semibold">
          {hasStops ? 'What should change?' : 'Describe your trip'}
        </label>
        <div className="border-ai/35 focus-within:border-ai hover:border-ai flex items-end gap-2 rounded-2xl border-[1.5px] bg-white p-2 transition-colors">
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
            className="min-w-0 flex-1 resize-none px-1.5 py-1 outline-none"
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
          {!hasStops && 'For example: get gas, then go to the Avalon Mall by 4:30. '}
          Your message, voice and place names are processed by an AI service.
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
                  className="bg-ai-soft text-ai hover:bg-ai/20 min-h-9 rounded-full px-3.5 text-sm font-semibold transition-colors"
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
          <p className="text-ai animate-pulse text-sm font-semibold motion-reduce:animate-none">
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
            onSend={send}
            onDismiss={assistant.dismiss}
            onAccept={onAccept}
            onRevise={onRevise}
            onAddPlace={onAddPlace}
          />
        </motion.div>
      )}
    </section>
  );
}

interface ReplyProps {
  reply: PlannerReply;
  hasStart: boolean;
  onSend: (message: string, chosenPlaceId?: string) => void;
  onDismiss: () => void;
  onAccept: (route: RoutePlan) => void;
  onRevise: (route: RoutePlan, revision: TripRevision) => void;
  onAddPlace: (place: Place) => void;
}

function Reply({ reply, hasStart, onSend, onDismiss, onAccept, onRevise, onAddPlace }: ReplyProps) {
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
          unsupported={reply.unsupported}
          isSimulated={reply.simulated}
          onAccept={onAccept}
          onRevise={onRevise}
          onDismiss={onDismiss}
        />
      );
    case 'answer':
      return <NoteAnswer answer={reply} onDismiss={onDismiss} />;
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
              className="border-line hover:border-route min-h-11 w-full rounded-xl border bg-white px-3 py-2 text-left transition-colors"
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
  unsupported: string[];
  isSimulated: boolean;
  onAccept: (route: RoutePlan) => void;
  onRevise: (route: RoutePlan, revision: TripRevision) => void;
  onDismiss: () => void;
}

function Proposal({
  route,
  unsupported,
  isSimulated,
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
      {route.deadline && <DeadlineStatus {...route.deadline} />}
      <DeadlineOptions
        route={route}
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
      <div className="flex gap-2">
        <Button
          onClick={() => {
            onAccept(route);
          }}
        >
          Use this trip
        </Button>
        <Button variant="quiet" onClick={onDismiss}>
          Not now
        </Button>
      </div>
    </div>
  );
}
