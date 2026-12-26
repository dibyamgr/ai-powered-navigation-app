import type { Mood } from './companion-message';

const COAT = '#26345a';
const COAT_LIGHT = '#3a4c7d';
const LINE = '#1c2942';
const ORANGE = '#ff8a3d';

/** The travel companion: a young Atlantic puffin with a backpack, ready to go. Decorative only. */
export const Puffin = ({ mood, className }: { mood: Mood; className?: string }) => (
  <svg viewBox="0 0 120 132" aria-hidden data-mood={mood} className={`puffin ${className ?? ''}`}>
    <ellipse cx="60" cy="127" rx="30" ry="4" fill={LINE} opacity="0.18" />
    <g className="puffin-body">
      <path
        d="M47 119h-9l5-6M73 119h9l-5-6"
        fill={ORANGE}
        stroke={ORANGE}
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Backpack with a rolled blanket on top. */}
      <rect x="20" y="70" width="80" height="38" rx="15" fill="#e4572e" />
      <rect x="27" y="62" width="66" height="13" rx="6.5" fill="#ffc531" />
      <ellipse cx="60" cy="90" rx="31" ry="30" fill={COAT} />
      <ellipse cx="60" cy="95" rx="22" ry="23.5" fill="#ffffff" />
      <path
        d="M39 74c-3 9-4 19-2 30M81 74c3 9 4 19 2 30"
        fill="none"
        stroke="#e4572e"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <path d="M31 80c-10 6-13 17-9 26 7-2 11-9 12-18z" fill={COAT_LIGHT} />
      <path className="puffin-wing" d="M89 80c10 6 13 17 9 26-7-2-11-9-12-18z" fill={COAT_LIGHT} />
      <g className="puffin-head">
        <ellipse cx="60" cy="43" rx="35" ry="33" fill={COAT} />
        <path d="M55 12c-2-6 1-9 5-11 0 4 2 5 6 5-1 3-3 5-6 6z" fill={COAT} />
        <path
          d="M60 28c-9-8-29-4-29 15 0 16 13 27 29 28 16-1 29-12 29-28 0-19-20-23-29-15z"
          fill="#ffffff"
        />
        <ellipse cx="37" cy="55" rx="5.5" ry="4" fill="#ffa7a0" opacity="0.85" />
        <ellipse cx="83" cy="55" rx="5.5" ry="4" fill="#ffa7a0" opacity="0.85" />
        <g className="puffin-eyes" fill={LINE}>
          <ellipse cx="44" cy="43" rx="6.6" ry="7.6" />
          <ellipse cx="76" cy="43" rx="6.6" ry="7.6" />
          <g fill="#ffffff">
            <circle cx="46.5" cy="40" r="2.7" />
            <circle cx="78.5" cy="40" r="2.7" />
            <circle cx="42" cy="46.5" r="1.3" />
            <circle cx="74" cy="46.5" r="1.3" />
          </g>
        </g>
        {mood === 'worried' && (
          <path d="M37 32l10-3M83 32l-10-3" stroke={LINE} strokeWidth="2.8" strokeLinecap="round" />
        )}
        <path d="M49 51c2-5 7-7 11-7s9 2 11 7c-1 3-22 3-22 0z" fill={ORANGE} />
        <path d="M54.5 46c1.7-1.3 3.5-2 5.5-2s3.8.7 5.5 2z" fill="#ffd34d" />
        <path
          d={mood === 'worried' ? 'M53 62q7-6 14 0' : 'M50 55c2 11 18 11 20 0-5 2-15 2-20 0z'}
          fill={mood === 'worried' ? 'none' : '#c8413a'}
          stroke={mood === 'worried' ? '#c8413a' : ORANGE}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Neckerchief, tied for the road. */}
        <path d="M37 69c14 8 32 8 46 0l-3 8c-12 5-28 5-40 0z" fill="#16b88a" />
        <path d="M55 77l5 11 6-11z" fill="#0f8f6b" />
      </g>
    </g>
  </svg>
);
