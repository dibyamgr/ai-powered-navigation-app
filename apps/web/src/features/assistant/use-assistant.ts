import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { PlannerReplySchema } from '@app/contracts';
import type { LatLng, PlannerReply, PlannerRequest, TravelMode } from '@app/contracts';

import { apiRequest } from '../../lib/api-client';
import { toRouteOrigin } from '../location/start-point';
import type { StartPoint } from '../location/start-point';
import { toRouteRequest } from '../trip/draft-stops';
import type { DraftStop, TripTiming } from '../trip/draft-stops';

interface Trip {
  start: StartPoint | undefined;
  stops: DraftStop[];
  timing: TripTiming;
  mode: TravelMode;
  getNear: () => LatLng;
}

export function useAssistant({ start, stops, timing, mode, getNear }: Trip) {
  const [text, setText] = useState('');
  const [reply, setReply] = useState<PlannerReply>();
  const [conversationId, setConversationId] = useState<string>();

  const asking = useMutation({
    mutationFn: (body: PlannerRequest) =>
      apiRequest('/api/planner', PlannerReplySchema, { method: 'POST', body }),
    onSuccess: (received) => {
      setReply(received);
      setConversationId(received.conversationId);
      // After a failure the text stays, so that it can be sent again or used for a search.
      if (received.type !== 'unavailable') setText('');
    },
  });

  const send = (
    message: string,
    chosenPlaceId?: string,
    onReply?: (reply: PlannerReply) => void,
  ) => {
    if (message.trim() === '' || asking.isPending) return;
    setReply(undefined);
    const body: PlannerRequest = {
      message,
      chosenPlaceId,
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
    };
    asking.mutate(body, { onSuccess: onReply });
  };

  return {
    text,
    setText,
    reply,
    send,
    dismiss: () => {
      setReply(undefined);
    },
    /** Forgets the conversation, so that a new trip does not continue the last one. */
    reset: () => {
      setReply(undefined);
      setText('');
      setConversationId(undefined);
      asking.reset();
    },
    error: asking.error,
    isPending: asking.isPending,
  };
}
