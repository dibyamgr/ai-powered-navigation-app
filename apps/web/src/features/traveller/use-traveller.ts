import { useState } from 'react';
import { z } from 'zod';

import { AVATAR_IDS } from './avatar';
import type { AvatarId } from './avatar';

const STORAGE_KEY = 'wayfinder.traveller';
export const MAX_NAME_LENGTH = 24;

const TravellerSchema = z.object({
  avatar: z.enum(AVATAR_IDS as [AvatarId, ...AvatarId[]]),
  name: z.string().trim().max(MAX_NAME_LENGTH),
});
export type Traveller = z.infer<typeof TravellerSchema>;

const DEFAULT_TRAVELLER: Traveller = { avatar: 'maple', name: '' };

function read(): Traveller {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return TravellerSchema.safeParse(stored).data ?? DEFAULT_TRAVELLER;
  } catch {
    // Storage can be blocked or hold unreadable data.
    return DEFAULT_TRAVELLER;
  }
}

/** Avatar and nickname. They stay in this browser and are never sent to the server. */
export function useTraveller() {
  const [traveller, setTraveller] = useState(read);
  const update = (change: Partial<Traveller>) => {
    const next = { ...traveller, ...change };
    setTraveller(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // The choice then lasts until the page is closed.
    }
  };
  return { traveller, update };
}

export function forgetTraveller(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was stored in the first place.
  }
}
