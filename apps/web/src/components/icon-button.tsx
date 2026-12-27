import type { ReactNode } from 'react';

interface IconButtonProps {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

export const IconButton = ({ label, children, ...props }: IconButtonProps) => (
  <button
    type="button"
    aria-label={label}
    className="text-ink-soft hover:text-ink grid size-11 place-items-center rounded-lg transition enabled:hover:scale-110 enabled:hover:bg-white disabled:opacity-25"
    {...props}
  >
    {children}
  </button>
);
