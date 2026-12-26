import { BriefcaseBusiness, House, Star } from 'lucide-react';
import type { LucideIcon, LucideProps } from 'lucide-react';

const ICONS: Record<string, LucideIcon> = { home: House, work: BriefcaseBusiness };

export function PlaceIcon({ label, ...props }: LucideProps & { label: string }) {
  const Icon = ICONS[label.toLowerCase()] ?? Star;
  return <Icon aria-hidden {...props} />;
}
