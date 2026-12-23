import {
  Coffee,
  Fuel,
  Pill,
  PlugZap,
  ShoppingBasket,
  SquareParking,
  UtensilsCrossed,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import type { StopCategory } from '@app/contracts';

export const CATEGORY_ICONS: Partial<Record<StopCategory, LucideIcon>> = {
  fuel: Fuel,
  charging: PlugZap,
  pharmacy: Pill,
  coffee: Coffee,
  food: UtensilsCrossed,
  grocery: ShoppingBasket,
  parking: SquareParking,
};
