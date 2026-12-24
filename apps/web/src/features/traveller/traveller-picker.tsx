import { X } from 'lucide-react';
import { motion } from 'motion/react';
import { useId } from 'react';

import { Button } from '../../components/button';
import { Avatar, AVATAR_IDS, AVATARS } from './avatar';
import { MAX_NAME_LENGTH } from './use-traveller';
import type { Traveller } from './use-traveller';

interface TravellerPickerProps {
  traveller: Traveller;
  onChange: (change: Partial<Traveller>) => void;
  onClose: () => void;
}

export function TravellerPicker({ traveller, onChange, onClose }: TravellerPickerProps) {
  const id = useId();
  return (
    <motion.section
      aria-label="Your avatar"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="border-line space-y-4 rounded-2xl border bg-white p-4"
    >
      <div className="flex items-center justify-between">
        <h3 className="font-bold">Who’s travelling?</h3>
        <Button
          variant="quiet"
          aria-label="Close avatar choices"
          className="size-11 px-0!"
          onClick={onClose}
        >
          <X aria-hidden size={18} />
        </Button>
      </div>
      <fieldset>
        <legend className="sr-only">Avatar</legend>
        <div className="grid grid-cols-6 gap-1.5">
          {AVATAR_IDS.map((avatar) => (
            <label key={avatar} className="cursor-pointer">
              <input
                type="radio"
                name={`${id}-avatar`}
                className="peer sr-only"
                aria-label={AVATARS[avatar].label}
                checked={traveller.avatar === avatar}
                onChange={() => {
                  onChange({ avatar });
                }}
              />
              <span className="peer-checked:ring-route peer-focus-visible:outline-route block rounded-full p-0.5 ring-[3px] ring-transparent transition hover:-translate-y-1 hover:scale-110 peer-focus-visible:outline-3">
                <span className="block [&>svg]:h-auto [&>svg]:w-full">
                  <Avatar id={avatar} />
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor={`${id}-name`} className="mb-1.5 block text-sm font-semibold">
          What should I call you?
        </label>
        <input
          id={`${id}-name`}
          type="text"
          autoComplete="given-name"
          maxLength={MAX_NAME_LENGTH}
          value={traveller.name}
          onChange={(event) => {
            onChange({ name: event.target.value });
          }}
          className="border-line hover:border-ink-soft min-h-11 w-full rounded-lg border bg-white px-3"
        />
        <p className="text-ink-soft mt-1.5 text-sm">Optional. It stays in this browser.</p>
      </div>
    </motion.section>
  );
}
