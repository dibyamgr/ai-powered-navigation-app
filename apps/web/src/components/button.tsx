import type { ButtonHTMLAttributes } from 'react';

const VARIANTS = {
  primary: 'bg-route text-white hover:bg-route-deep hover:shadow-lg',
  secondary: 'bg-mint text-route-deep hover:bg-route-bright/30 hover:shadow-md',
  quiet: 'text-route hover:bg-mist',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 enabled:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
