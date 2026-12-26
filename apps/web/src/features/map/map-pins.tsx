import type { StopCategory } from '@app/contracts';

import { Avatar, WalkingAvatar } from '../traveller/avatar';
import type { AvatarId } from '../traveller/avatar';
import { CATEGORY_ICONS } from '../trip/category-icons';
import { legColor } from '../trip/leg-colors';
import type { Mover } from './vehicle';

interface StopPinProps {
  index: number;
  category?: StopCategory | undefined;
}

/** Teardrop whose tip marks the location, in the colour of the leg that leads to it. */
export const StopPin = ({ index, category }: StopPinProps) => {
  const Icon = category && CATEGORY_ICONS[category];
  return (
    <svg width="42" height="52" viewBox="0 0 42 52" aria-hidden className="overflow-visible">
      <path
        d="M21 50.5C21 50.5 40 33 40 20.5A19 19 0 1 0 2 20.5C2 33 21 50.5 21 50.5Z"
        fill={legColor(index)}
        stroke="#ffffff"
        strokeWidth="2.5"
      />
      {Icon ? (
        <>
          <Icon x="11" y="10" width="20" height="20" color="#ffffff" strokeWidth={2.4} />
          <circle cx="37" cy="6" r="9" fill="#ffffff" stroke={legColor(index)} strokeWidth="2" />
          <PinNumber x={37} y={10} size={11.5} color={legColor(index)} number={index + 1} />
        </>
      ) : (
        <PinNumber x={21} y={27.5} size={19} color="#ffffff" number={index + 1} />
      )}
    </svg>
  );
};

interface PinNumberProps {
  x: number;
  y: number;
  size: number;
  color: string;
  number: number;
}

const PinNumber = ({ x, y, size, color, number }: PinNumberProps) => (
  <text
    x={x}
    y={y}
    fill={color}
    fontSize={size}
    fontWeight="800"
    textAnchor="middle"
    fontFamily="Figtree Variable, system-ui, sans-serif"
  >
    {number}
  </text>
);

/** The traveller at the start of the trip. */
export const StartPin = ({ avatar, size = 40 }: { avatar: AvatarId; size?: number }) => (
  <span className="border-route block rounded-full border-[3px] bg-white p-0.5 shadow-md">
    <Avatar id={avatar} size={size - 10} />
  </span>
);

/** Seen from above and pointing up, so that rotating it shows the direction of travel. */
const Car = () => (
  <svg width="44" height="66" viewBox="0 0 44 66" aria-hidden>
    <rect x="7" y="5" width="30" height="57" rx="12" fill="#1c2942" opacity="0.28" />
    <path
      d="M9 14v8M35 14v8M9 43v8M35 43v8"
      stroke="#1c2942"
      strokeWidth="6"
      strokeLinecap="round"
    />
    <rect
      x="8"
      y="3"
      width="28"
      height="56"
      rx="11"
      fill="#ff5a36"
      stroke="#ffffff"
      strokeWidth="2"
    />
    <path d="M12 23c0-7 20-7 20 0l-2 6H14z" fill="#20304f" />
    <path d="M13 47c0 5 18 5 18 0l-2-5H15z" fill="#20304f" />
    <rect x="14" y="29" width="16" height="13" rx="3" fill="#ff8264" />
    <path d="M13 7.5h4M27 7.5h4" stroke="#fff3b0" strokeWidth="3.5" strokeLinecap="round" />
  </svg>
);

const Bus = () => (
  <svg width="46" height="84" viewBox="0 0 46 84" aria-hidden>
    <rect x="7" y="5" width="32" height="76" rx="7" fill="#1c2942" opacity="0.28" />
    <rect
      x="7"
      y="3"
      width="32"
      height="76"
      rx="7"
      fill="#ffc531"
      stroke="#ffffff"
      strokeWidth="2"
    />
    <rect x="11" y="7" width="24" height="10" rx="3" fill="#20304f" />
    <rect x="13" y="23" width="20" height="13" rx="3" fill="#ffe08a" />
    <rect x="13" y="43" width="20" height="13" rx="3" fill="#ffe08a" />
    <path d="M12 72h22" stroke="#e4572e" strokeWidth="3" strokeLinecap="round" />
    <path d="M12 4.5h4M30 4.5h4" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

export const MoverPin = ({ mover, avatar }: { mover: Mover; avatar: AvatarId }) => {
  if (mover === 'walker') return <WalkingAvatar id={avatar} />;
  return mover === 'bus' ? <Bus /> : <Car />;
};
