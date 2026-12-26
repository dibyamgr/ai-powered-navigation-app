import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { PlannerReplySchema } from '@app/contracts';
import type { LatLng, PlannerReply, PlannerRequest } from '@app/contracts';

import { apiRequest } from '../../lib/api-client';
import { toRouteOrigin } from '../location/start-point';
import type { StartPoint } from '../location/start-point';
import { sessionQuery } from '../session/use-session';
import { describeTiming } from '../trip/deadline';
import { isSameTiming, timingOf, toRouteRequest } from '../trip/draft-stops';
import type { DraftStop, TripSettings } from '../trip/draft-stops';
import { TRAVEL_MODES } from '../trip/travel-modes';
import { TYPING_PAUSE_MS } from '../trip/use-trip-planner';

interface Trip {
  start: StartPoint | undefined;
  stops: DraftStop[];
  /** Times and mode of the trip on screen, without anything still being suggested. */
  settings: TripSettings;
  getNear: () => LatLng;
}

interface Question {
  body: PlannerRequest;
  settings: TripSettings;
}

/** Settings that a suggestion or a question about the time already takes into account. */
function understoodSettings(reply: PlannerReply | undefined, current: TripSettings): TripSettings {
  if (reply?.type === 'proposal') return { timing: timingOf(reply.route), mode: reply.route.mode };
  if (reply?.type === 'question' && reply.time) return { ...current, mode: reply.time.mode };
  return current;
}

export function useAssistant({ start, stops, settings: tripSettings, getNear }: Trip) {
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const [reply, setReply] = useState<PlannerReply>();
  const [conversationId, setConversationId] = useState<string>();
  /** A change made with the controls, sent once the time has been typed in full. */
  const [change, setChange] = useState<Question & { waitMs: number }>();

  const { mutate, ...asking } = useMutation({
    mutationFn: async ({ body }: Question) => {
      // A message can be sent before the page has its session.
      await queryClient.query({ ...sessionQuery, staleTime: 'static' });
      return apiRequest('/api/planner', PlannerReplySchema, { method: 'POST', body });
    },
  });
  const isAsking = asking.isPending;

  const settings =
    change?.settings ??
    (isAsking ? asking.variables.settings : understoodSettings(reply, tripSettings));

  const receive = (received: PlannerReply) => {
    setReply(received);
    setConversationId(received.conversationId);
  };

  useEffect(() => {
    if (!change || isAsking) return;
    const timer = setTimeout(() => {
      // Callbacks given here, unlike those of the mutation, are dropped when it is reset.
      mutate(change, {
        onSuccess: receive,
        onSettled: () => {
          setChange((current) => (current === change ? undefined : current));
        },
      });
    }, change.waitMs);
    return () => {
      clearTimeout(timer);
    };
  }, [change, isAsking, mutate]);

  const toBody = (message: string, { timing, mode }: TripSettings): PlannerRequest => ({
    message,
    conversationId,
    ...timing,
    mode,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    near: getNear(),
    origin: start && toRouteOrigin(start),
    stops: start
      ? toRouteRequest(start, stops, mode).stops
      : stops.map(({ place, category, durationMinutes }) => ({
          placeId: place.placeId,
          category,
          durationMinutes,
        })),
  });

  const isPending = isAsking || change !== undefined;
  const send = (
    message: string,
    chosenPlaceId?: string,
    onReply?: (reply: PlannerReply) => void,
  ) => {
    if (message.trim() === '' || isPending) return;
    setReply(undefined);
    mutate(
      { body: { ...toBody(message, settings), chosenPlaceId }, settings },
      {
        onSuccess: (received) => {
          receive(received);
          // After a failure the text stays, so that it can be sent again or used for a search.
          if (received.type !== 'unavailable') setText('');
          onReply?.(received);
        },
      },
    );
  };

  /** Applies the controls to the suggested trip, or to the one waiting for a time. */
  const changeSettings = (next: TripSettings) => {
    const message = `${describeTiming(next.timing)}. Travel mode: ${TRAVEL_MODES[next.mode].label}.`;
    setChange({
      body: { ...toBody(message, next), isControlChange: true },
      settings: next,
      waitMs: isSameTiming(next.timing, settings.timing) ? 0 : TYPING_PAUSE_MS,
    });
  };

  return {
    text,
    setText,
    reply,
    send,
    /** Times and mode of the trip that is being discussed. */
    settings,
    changeSettings,
    isChanging: change !== undefined,
    dismiss: () => {
      setReply(undefined);
    },
    /** Forgets the conversation, so that a new trip does not continue the last one. */
    reset: () => {
      setReply(undefined);
      setText('');
      setConversationId(undefined);
      setChange(undefined);
      asking.reset();
    },
    error: asking.error,
    isPending,
  };
}
