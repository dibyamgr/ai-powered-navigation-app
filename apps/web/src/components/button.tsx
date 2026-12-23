import type { ButtonHTMLAttributes } from 'react';

const VARIANTS = {
  primary: 'bg-route text-white hover:bg-route-deep',
  secondary: 'bg-mist text-ink hover:bg-line',
  quiet: 'text-route hover:bg-mist',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
