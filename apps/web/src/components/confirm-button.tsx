import { useState } from 'react';

import { Button } from './button';

interface ConfirmButtonProps {
  label: string;
  accessibleLabel?: string;
  confirmLabel: string;
  disabled?: boolean;
  onConfirm: () => void;
}

/** Deletion cannot be undone, so it takes a second, explicit press. */
export function ConfirmButton({
  label,
  accessibleLabel = label,
  confirmLabel,
  disabled = false,
  onConfirm,
}: ConfirmButtonProps) {
  const [isAsking, setIsAsking] = useState(false);
  if (!isAsking) {
    return (
      <Button
        variant="secondary"
        aria-label={accessibleLabel}
        disabled={disabled}
        onClick={() => {
          setIsAsking(true);
        }}
      >
        {label}
      </Button>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        autoFocus
        disabled={disabled}
        onClick={() => {
          setIsAsking(false);
          onConfirm();
        }}
      >
        {confirmLabel}
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          setIsAsking(false);
        }}
      >
        Keep
      </Button>
    </div>
  );
}
