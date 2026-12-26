import { ChevronDown, Clock } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';

import { describeTiming } from './deadline';
import type { TripSettings } from './draft-stops';
import { ModePicker } from './mode-picker';
import { TRAVEL_MODES } from './travel-modes';
import { WhenField } from './when-field';

interface TripOptionsProps {
  settings: TripSettings;
  isDisabled: boolean;
  onChange: (settings: TripSettings) => void;
}

/**
 * How and when the trip goes, as currently understood. The controls open only on request, because
 * both can also be said to the assistant.
 */
export function TripOptions({ settings, isDisabled, onChange }: TripOptionsProps) {
  const [open, setOpen] = useState<'mode' | 'time'>();
  const { mode, timing } = settings;
  const toggle = (option: 'mode' | 'time') => {
    setOpen((current) => (current === option ? undefined : option));
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <OptionButton
          icon={TRAVEL_MODES[mode].icon}
          value={TRAVEL_MODES[mode].label}
          purpose="change how to travel"
          isOpen={open === 'mode'}
          onToggle={() => {
            toggle('mode');
          }}
        />
        <OptionButton
          icon={Clock}
          value={describeTiming(timing)}
          purpose="change the time"
          isOpen={open === 'time'}
          onToggle={() => {
            toggle('time');
          }}
        />
      </div>
      {open === 'mode' && (
        <ModePicker
          mode={mode}
          isDisabled={isDisabled}
          onChange={(next) => {
            onChange({ timing, mode: next });
          }}
        />
      )}
      {open === 'time' && (
        <WhenField
          timing={timing}
          isDisabled={isDisabled}
          onChange={(next) => {
            onChange({ timing: next, mode });
          }}
        />
      )}
    </div>
  );
}

interface OptionButtonProps {
  icon: LucideIcon;
  value: string;
  purpose: string;
  isOpen: boolean;
  onToggle: () => void;
}

const OptionButton = ({ icon: Icon, value, purpose, isOpen, onToggle }: OptionButtonProps) => (
  <button
    type="button"
    aria-label={`${value}, ${purpose}`}
    aria-expanded={isOpen}
    onClick={onToggle}
    className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-left text-sm font-semibold transition-colors ${
      isOpen
        ? 'border-route bg-mint text-route-deep'
        : 'border-line hover:border-route hover:bg-mist bg-white'
    }`}
  >
    <Icon aria-hidden size={18} className="shrink-0" />
    {value}
    <ChevronDown
      aria-hidden
      size={16}
      className={`shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
    />
  </button>
);
