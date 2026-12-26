import { ChevronDown, ChevronUp } from 'lucide-react';

interface PanelToggleProps {
  isCompact: boolean;
  onToggle: () => void;
}

/** On phones the panel and the map share the screen, so either can be given more room. */
export const PanelToggle = ({ isCompact, onToggle }: PanelToggleProps) => (
  <button
    type="button"
    aria-expanded={!isCompact}
    onClick={onToggle}
    className="text-route-deep border-line flex h-9 w-full shrink-0 items-center justify-center gap-1 border-b text-sm font-semibold md:hidden"
  >
    {isCompact ? <ChevronUp aria-hidden size={18} /> : <ChevronDown aria-hidden size={18} />}
    {isCompact ? 'Show details' : 'Show more map'}
  </button>
);
