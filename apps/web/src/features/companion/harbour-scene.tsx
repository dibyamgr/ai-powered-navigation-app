import type { Daypart } from './companion-message';

const SKIES: Record<Daypart, [top: string, bottom: string]> = {
  morning: ['#ffd9b8', '#bfe6f2'],
  day: ['#8fd3f4', '#dff5ec'],
  evening: ['#6a4c93', '#ffb38a'],
  night: ['#0f1b3d', '#35508a'],
};
const SEA: Record<Daypart, string> = {
  morning: '#6fb7c9',
  day: '#3aa5c0',
  evening: '#5a4a86',
  night: '#1a2b57',
};
/** St. John's is known for its bright row houses. */
const HOUSES = [
  '#e4572e',
  '#ffc531',
  '#2f9e8f',
  '#c2417c',
  '#3b6fd4',
  '#f08a24',
  '#6b4fb5',
  '#4aa35a',
];
const STARS = [
  [24, 18],
  [70, 34],
  [128, 14],
  [182, 30],
  [236, 12],
  [300, 26],
  [352, 44],
] as const;

/** Decorative view of the harbour at the current time of day. */
export const HarbourScene = ({ daypart }: { daypart: Daypart }) => {
  const [top, bottom] = SKIES[daypart];
  const isDark = daypart === 'night';
  return (
    <svg
      viewBox="0 0 416 150"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden
      className="absolute inset-0 h-full w-full"
    >
      <defs>
        <linearGradient id="harbour-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <rect width="416" height="150" fill="url(#harbour-sky)" />
      {isDark &&
        STARS.map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="1.4" fill="#ffffff" className="twinkle" />
        ))}
      <circle cx="372" cy="30" r="15" fill={isDark ? '#f4f1de' : '#ffd34d'} />
      {!isDark && (
        <g fill="#ffffff" opacity="0.75" className="drift">
          <ellipse cx="190" cy="22" rx="24" ry="7" />
          <ellipse cx="206" cy="17" rx="15" ry="7" />
        </g>
      )}
      <path
        d="M230 118C270 84 300 66 330 62l8-9h10l4 10c24 6 46 30 64 48v20z"
        fill={isDark ? '#1f3a4d' : '#5b8f6b'}
      />
      <rect x="337" y="46" width="13" height="16" fill={isDark ? '#2d4b5f' : '#8b7e74'} />
      <path d="M0 118h416v32H0z" fill={SEA[daypart]} />
      {Array.from({ length: 14 }, (_, index) => {
        const height = 24 + ((index * 7) % 13);
        const x = index * 18 - 4;
        return (
          <g key={index}>
            <rect
              x={x}
              y={122 - height}
              width="17"
              height={height}
              fill={HOUSES[index % HOUSES.length]}
            />
            <rect
              x={x + 3.5}
              y={128 - height}
              width="3.5"
              height="6"
              fill={isDark ? '#ffe08a' : '#ffffff'}
            />
            <rect
              x={x + 10}
              y={128 - height}
              width="3.5"
              height="6"
              fill={isDark ? '#ffe08a' : '#ffffff'}
            />
          </g>
        );
      })}
      <path d="M0 120h250v5H0z" fill={isDark ? '#22314f' : '#6d5f57'} />
    </svg>
  );
};
