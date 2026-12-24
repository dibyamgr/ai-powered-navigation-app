import { motion, useReducedMotion } from 'motion/react';

const COLORS = ['#e4572e', '#ffc531', '#16b78c', '#2563eb', '#7c3aed', '#be185d'];
const PIECES = 28;

/** A short burst that marks a milestone. It draws nothing when motion is reduced. */
export function Confetti() {
  if (useReducedMotion()) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {Array.from({ length: PIECES }, (_, index) => {
        const spread = ((index * 37) % 100) / 100;
        return (
          <motion.span
            key={index}
            className="absolute top-1/3 left-1/2 h-3 w-2 rounded-sm"
            style={{ backgroundColor: COLORS[index % COLORS.length] }}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
            animate={{
              x: (spread - 0.5) * 420,
              y: [0, -90 - ((index * 53) % 70), 320],
              rotate: 360 + index * 40,
              opacity: [1, 1, 0],
            }}
            transition={{ duration: 1.8 + spread * 0.7, ease: 'easeOut' }}
          />
        );
      })}
    </div>
  );
}
