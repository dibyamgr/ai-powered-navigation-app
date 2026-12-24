import type { Mood } from './companion-message';

const INK = '#1c2942';
const ORANGE = '#ff7a2f';

/** The travel companion: an Atlantic puffin in a yellow sou'wester. Decorative only. */
export const Puffin = ({ mood, className }: { mood: Mood; className?: string }) => (
  <svg viewBox="0 0 120 132" aria-hidden data-mood={mood} className={`puffin ${className ?? ''}`}>
    <ellipse cx="60" cy="127" rx="30" ry="4" fill={INK} opacity="0.18" />
    <g className="puffin-body">
      <path
        d="M46 119h-9l5-7M74 119h9l-5-7"
        fill={ORANGE}
        stroke={ORANGE}
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="60" cy="84" rx="33" ry="36" fill={INK} />
      <ellipse cx="60" cy="90" rx="23" ry="29" fill="#ffffff" />
      <path d="M30 70c-13 9-15 25-9 35 8-3 13-12 14-24z" fill="#2b3b5c" />
      <path className="puffin-wing" d="M90 70c13 9 15 25 9 35-8-3-13-12-14-24z" fill="#2b3b5c" />
      <g className="puffin-head">
        <circle cx="60" cy="45" r="29" fill={INK} />
        <path
          d="M60 32c-7-6-24-3-25 12-1 13 10 22 25 24 15-2 26-11 25-24-1-15-18-18-25-12z"
          fill="#ffffff"
        />
        <circle cx="42" cy="55" r="4.5" fill="#ffb199" opacity="0.8" />
        <circle cx="78" cy="55" r="4.5" fill="#ffb199" opacity="0.8" />
        <g className="puffin-eyes" fill={INK}>
          <circle cx="46" cy="44" r="4.6" />
          <circle cx="74" cy="44" r="4.6" />
          <circle cx="47.6" cy="42.4" r="1.6" fill="#ffffff" />
          <circle cx="75.6" cy="42.4" r="1.6" fill="#ffffff" />
        </g>
        {mood === 'worried' && (
          <path d="M39 36l10-3M81 36l-10-3" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
        )}
        <path
          d="M60 41c7 0 12 6 12 12 0 7-7 13-12 17-5-4-12-10-12-17 0-6 5-12 12-12z"
          fill={ORANGE}
        />
        <path d="M60 41c4 0 7 2 9 5H51c2-3 5-5 9-5z" fill="#4a5a7a" />
        <path d="M50 47.5h20" stroke="#ffd34d" strokeWidth="3" />
        <path
          d={mood === 'worried' ? 'M53 60q7-4 14 0' : 'M51 57q9 6 18 0'}
          fill="none"
          stroke="#b8430f"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path d="M34 28c2-17 14-23 26-23s24 6 26 23z" fill="#ffc531" />
        <path d="M24 32c10-8 62-8 72 0 1 3-2 4-5 3-16-5-46-5-62 0-3 1-6 0-5-3z" fill="#f2ab0c" />
        <path d="M60 6v20" stroke="#f2ab0c" strokeWidth="2" />
      </g>
    </g>
  </svg>
);
