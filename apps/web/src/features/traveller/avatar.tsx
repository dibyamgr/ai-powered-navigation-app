import { useId } from 'react';

export type AvatarId = 'maple' | 'cedar' | 'birch' | 'juniper' | 'willow' | 'aspen';

interface Look {
  /** Describes the drawing to people who cannot see it. */
  label: string;
  backdrop: string;
  skin: string;
  hair: string;
  shirt: string;
  /** Drawn behind the head. */
  back?: string;
  /** Drawn over the forehead. */
  front: string;
}

export const AVATARS: Record<AvatarId, Look> = {
  maple: {
    label: 'Long dark hair',
    backdrop: '#ffd9c7',
    skin: '#e0a878',
    hair: '#2b1d1a',
    shirt: '#e4572e',
    back: 'M14 30C14 12 24 8 32 8s18 4 18 22v18H14z',
    front: 'M18 29c2-9 7-13 16-13 7 0 11 5 12 13 2-14-5-20-14-20S15 14 18 29z',
  },
  cedar: {
    label: 'Short brown hair',
    backdrop: '#cfe8ff',
    skin: '#f2c6a0',
    hair: '#6b4226',
    shirt: '#2563eb',
    front: 'M17 27c-1-13 6-19 15-19s17 6 15 19c-3-6-6-8-9-9-6 2-13 2-17 1-2 2-3 5-4 8z',
  },
  birch: {
    label: 'Curly black hair',
    backdrop: '#ffeeb8',
    skin: '#8d5a3b',
    hair: '#1d1512',
    shirt: '#16866a',
    front:
      'M16 28a6 6 0 0 1 0-10 7 7 0 0 1 9-9 8 8 0 0 1 14 0 7 7 0 0 1 9 9 6 6 0 0 1 0 10c-2-6-5-9-8-10H24c-4 2-6 5-8 10z',
  },
  juniper: {
    label: 'Violet headscarf',
    backdrop: '#e9defc',
    skin: '#d9a066',
    hair: '#7c3aed',
    shirt: '#5b21b6',
    back: 'M13 32C13 14 22 7 32 7s19 7 19 25c0 9-2 14-5 19H18c-3-5-5-10-5-19z',
    front: 'M18 31c0-10 5-16 14-16s14 6 14 16c3-16-4-22-14-22S15 15 18 31z',
  },
  willow: {
    label: 'Red hair in a bun',
    backdrop: '#d6f5e6',
    skin: '#f7d3b5',
    hair: '#c2542d',
    shirt: '#0e7490',
    back: 'M25 9a7 7 0 1 1 14 0 7 7 0 0 1-14 0z',
    front: 'M17 28c-1-12 6-18 15-18s16 6 15 18c-3-7-8-10-13-11-5 3-13 4-17 11z',
  },
  aspen: {
    label: 'Grey hair and a blue hat',
    backdrop: '#e4e9f2',
    skin: '#c98f64',
    hair: '#1d4ed8',
    shirt: '#a16207',
    front: 'M16 24c0-11 7-16 16-16s16 5 16 16c1 2 0 3-2 3H18c-2 0-3-1-2-3z',
  },
};

export const AVATAR_IDS = Object.keys(AVATARS) as AvatarId[];

/** Head and shoulders, in a square of 64 units. */
const Portrait = ({ look }: { look: Look }) => (
  <>
    {look.back && <path d={look.back} fill={look.hair} />}
    <path d="M12 64c1-12 9-17 20-17s19 5 20 17z" fill={look.shirt} />
    <path d="M27 40h10v9c-3 3-7 3-10 0z" fill={look.skin} />
    <ellipse cx="32" cy="30" rx="14" ry="15" fill={look.skin} />
    <ellipse cx="26.2" cy="31" rx="2.5" ry="3" fill="#1c2942" />
    <ellipse cx="37.8" cy="31" rx="2.5" ry="3" fill="#1c2942" />
    <circle cx="27.1" cy="29.9" r="0.9" fill="#ffffff" />
    <circle cx="38.7" cy="29.9" r="0.9" fill="#ffffff" />
    <g fill="#ff7a6b" opacity="0.4">
      <circle cx="22.5" cy="36" r="2.4" />
      <circle cx="41.5" cy="36" r="2.4" />
    </g>
    <path
      d="M27 36.5h10c-.4 6-9.6 6-10 0z"
      fill="#ffffff"
      stroke="#1c2942"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d={look.front} fill={look.hair} />
  </>
);

interface AvatarProps {
  id: AvatarId;
  size?: number;
}

export function Avatar({ id, size = 48 }: AvatarProps) {
  // A clip path also works inside the drawn map, where CSS corners do not apply.
  const circle = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="block">
      <clipPath id={circle}>
        <circle cx="32" cy="32" r="32" />
      </clipPath>
      <g clipPath={`url(#${circle})`}>
        <rect width="64" height="64" fill={AVATARS[id].backdrop} />
        <Portrait look={AVATARS[id]} />
      </g>
    </svg>
  );
}

/** The same person on foot. The legs swing while `walking` applies. */
export const WalkingAvatar = ({ id }: { id: AvatarId }) => (
  <svg width="48" height="72" viewBox="0 0 64 96" aria-hidden className="walker overflow-visible">
    <ellipse cx="32" cy="92" rx="16" ry="3.5" fill="#1c2942" opacity="0.25" />
    <g className="walker-leg" stroke="#1c2942" strokeWidth="7" strokeLinecap="round">
      <path d="M29 72v17" />
    </g>
    <g
      className="walker-leg walker-leg-other"
      stroke="#2f4166"
      strokeWidth="7"
      strokeLinecap="round"
    >
      <path d="M36 72v17" />
    </g>
    <rect x="20" y="50" width="24" height="28" rx="10" fill={AVATARS[id].shirt} />
    <svg x="6" y="0" width="52" height="52" viewBox="0 0 64 64">
      <circle cx="32" cy="32" r="31" fill="#ffffff" />
      <Portrait look={AVATARS[id]} />
    </svg>
  </svg>
);
