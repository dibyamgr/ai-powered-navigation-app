const GREEN = '#07503d';

/** Teardrop whose tip marks the location. */
export const StopPin = ({ index }: { index: number }) => (
  <svg width="36" height="44" viewBox="0 0 36 44" aria-hidden>
    <path
      d="M18 43C18 43 34 28 34 17A16 16 0 1 0 2 17C2 28 18 43 18 43Z"
      fill={GREEN}
      stroke="#ffffff"
      strokeWidth="2.5"
    />
    <text
      x="18"
      y="23.5"
      fill="#ffffff"
      fontSize="17"
      fontWeight="800"
      textAnchor="middle"
      fontFamily="Figtree Variable, system-ui, sans-serif"
    >
      {index + 1}
    </text>
  </svg>
);

/** Ring centred on the location, distinct in shape from the numbered stops. */
export const StartPin = () => (
  <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden>
    <circle cx="14" cy="14" r="12.5" fill="#ffffff" />
    <circle cx="14" cy="14" r="8" fill="#ffffff" stroke="#0a6b50" strokeWidth="5" />
  </svg>
);

/** Current position while driving. Points up, so that rotating it shows the direction of travel. */
export const VehiclePin = () => (
  <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden>
    <circle cx="22" cy="22" r="21" fill="#16b78c" opacity="0.35" />
    <circle cx="22" cy="22" r="17" fill="#ffffff" />
    <path
      d="M22 9.5L31 31L22 26.5L13 31Z"
      fill={GREEN}
      stroke={GREEN}
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);
