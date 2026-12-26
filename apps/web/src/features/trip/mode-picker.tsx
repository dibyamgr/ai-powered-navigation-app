import { motion } from 'motion/react';
import { useId } from 'react';

import type { TravelMode } from '@app/contracts';

import { TRAVEL_MODES } from './travel-modes';

const MODES: TravelMode[] = ['drive', 'walk', 'transit'];

interface ModePickerProps {
  mode: TravelMode;
  isDisabled: boolean;
  onChange: (mode: TravelMode) => void;
}

export function ModePicker({ mode, isDisabled, onChange }: ModePickerProps) {
  const id = useId();
  return (
    <fieldset disabled={isDisabled}>
      <legend className="mb-2 font-bold">How are we getting there?</legend>
      <div className="bg-mist grid grid-cols-3 gap-1 rounded-2xl p-1">
        {MODES.map((option) => {
          const { label, icon: Icon } = TRAVEL_MODES[option];
          const isChosen = option === mode;
          return (
            <label
              key={option}
              className={`group has-focus-visible:outline-route relative flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors has-focus-visible:outline-3 ${
                isChosen ? 'text-white' : 'text-ink-soft hover:text-ink hover:bg-white'
              }`}
            >
              <input
                type="radio"
                name={id}
                className="sr-only"
                checked={isChosen}
                onChange={() => {
                  onChange(option);
                }}
              />
              {isChosen && (
                <motion.span
                  layoutId={`${id}-chosen`}
                  // Slides for a new choice only, not whenever the panel changes height.
                  layoutDependency={mode}
                  className="bg-route absolute inset-0 rounded-xl"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <Icon
                aria-hidden
                size={20}
                className="relative transition-transform group-hover:-translate-y-0.5 group-hover:scale-110"
              />
              <span className="relative">{label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
