/** One colour per leg, shared by the map, its pins and the timeline. All are readable on white. */
const LEG_COLORS = ['#08795a', '#2563eb', '#c93f16', '#7c3aed', '#a16207', '#0e7490', '#be185d'];

export const legColor = (index: number): string =>
  LEG_COLORS[index % LEG_COLORS.length] ?? '#08795a';
