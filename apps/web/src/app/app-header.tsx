import { Bookmark, Map as MapIcon, Navigation, Play } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { Logo } from '../components/logo';

export type Stage = 'plan' | 'preview' | 'navigate' | 'saved';
type TripStage = Exclude<Stage, 'saved'>;

const TRIP_STAGES: { stage: TripStage; label: string; icon: LucideIcon }[] = [
  { stage: 'plan', label: 'Plan', icon: MapIcon },
  { stage: 'preview', label: 'Preview', icon: Play },
  { stage: 'navigate', label: 'Navigate', icon: Navigation },
];

interface AppHeaderProps {
  stage: Stage;
  hasRoute: boolean;
  onSelect: (stage: Stage) => void;
}

export function AppHeader({ stage, hasRoute, onSelect }: AppHeaderProps) {
  // A drive is left with its own controls, so that a stray tap cannot end it.
  const isDriving = stage === 'navigate';
  const isAvailable = (target: TripStage) =>
    target === stage || (!isDriving && (target === 'plan' || hasRoute));

  return (
    <header className="bg-surface border-line z-20 flex h-16 shrink-0 items-center justify-between gap-2 border-b px-3 md:px-5">
      <div className="flex items-center gap-2.5 md:flex-1">
        <Logo className="h-8 w-auto shrink-0" />
        <h1 className="sr-only text-xl font-bold tracking-tight md:not-sr-only">Wayfinder AI</h1>
      </div>
      <nav aria-label="Trip stages" className="border-line flex gap-1 rounded-2xl border p-1">
        {TRIP_STAGES.map(({ stage: target, label, icon: Icon }) => (
          <button
            key={target}
            type="button"
            disabled={!isAvailable(target)}
            aria-current={target === stage ? 'page' : undefined}
            onClick={() => {
              if (target !== stage) onSelect(target);
            }}
            className="hover:bg-mist aria-[current=page]:bg-route flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 aria-[current=page]:text-white md:px-4"
          >
            <Icon aria-hidden size={16} className="hidden sm:block" />
            {label}
          </button>
        ))}
      </nav>
      <div className="flex justify-end md:flex-1">
        <button
          type="button"
          aria-label="Saved trips"
          aria-current={stage === 'saved' ? 'page' : undefined}
          disabled={isDriving}
          onClick={() => {
            onSelect('saved');
          }}
          className="bg-mist hover:bg-line aria-[current=page]:bg-route flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors disabled:opacity-45 aria-[current=page]:text-white md:px-4"
        >
          <Bookmark aria-hidden size={18} />
          <span className="hidden md:inline">Saved trips</span>
        </button>
      </div>
    </header>
  );
}
