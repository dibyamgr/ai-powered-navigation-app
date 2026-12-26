import type { Place, PlannerReply } from '@app/contracts';

const YES = new Set([
  'yes',
  'yes please',
  'yeah',
  'yep',
  'ok',
  'okay',
  'sure',
  'sounds good',
  'use it',
  'use this trip',
  'save it',
  'yes save it',
  'yes use this trip',
  'yes use it',
]);
const NO = new Set(['no', 'no thanks', 'no thank you', 'not now', 'nope', 'cancel']);
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth'];

const simplify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Only a short, plain answer counts as a decision. "Yes, but skip the coffee" is a new request
 * and must not accept the trip.
 */
export function readDecision(words: string): 'yes' | 'no' | undefined {
  const answer = simplify(words);
  if (YES.has(answer)) return 'yes';
  return NO.has(answer) ? 'no' : undefined;
}

/** Finds the one listed place that was named, or picked as "the second one". */
export function readChoice(words: string, options: Place[]): Place | undefined {
  const answer = simplify(words);
  if (answer === '') return undefined;
  const position = /^(?:the )?(\w+)(?: one)?$/.exec(answer)?.[1];
  const index = position === undefined ? -1 : ORDINALS.indexOf(position);
  if (index >= 0) return options[index];

  const named = options.filter(({ name }) => {
    const place = simplify(name);
    return place.includes(answer) || answer.includes(place);
  });
  return named.length === 1 ? named[0] : undefined;
}

/**
 * What is said aloud. Place names, times and directions stay on the screen, because the map
 * provider does not allow its content to be turned into speech.
 */
export function toSpeech(reply: PlannerReply): string {
  switch (reply.type) {
    case 'question':
      if (reply.about === 'start') return 'Where are you starting from?';
      if (reply.options.length > 0) {
        return 'I found more than one match. Say the name, or say the first one.';
      }
      return 'I need one more detail. My question is on the screen.';
    case 'proposal':
      return reply.route.deadline && reply.route.deadline.slackSeconds < 0
        ? 'This trip would be late. You can see what would help. Say yes to use it anyway, or tell me what to change.'
        : 'Your trip is ready. Say yes to use it, or tell me what to change.';
    case 'answer':
      return reply.status === 'answered'
        ? 'I found an answer. You can read it on the screen, with its source.'
        : 'I have no reliable note about that.';
    case 'savePlace':
      return 'I found the address. Say yes to save it.';
    case 'unavailable':
      return 'I could not plan that. You can still plan the trip by hand.';
  }
}
