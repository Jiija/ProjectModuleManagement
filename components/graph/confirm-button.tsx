"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

type ConfirmButtonProps = React.ComponentProps<typeof Button> & {
  onConfirm: () => void;
  confirmLabel?: React.ReactNode;
  resetAfterMs?: number;
};

/**
 * Two-step confirmation for destructive actions: the first click arms the
 * button, the second performs the action. Reverts on its own if ignored.
 */
export function ConfirmButton({
  onConfirm,
  confirmLabel = "Sure?",
  resetAfterMs = 3000,
  children,
  ...buttonProps
}: ConfirmButtonProps) {
  const [isArmed, setIsArmed] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  return (
    <Button
      {...buttonProps}
      onClick={() => {
        if (timerRef.current) clearTimeout(timerRef.current);

        if (isArmed) {
          setIsArmed(false);
          onConfirm();
          return;
        }

        setIsArmed(true);
        timerRef.current = setTimeout(() => setIsArmed(false), resetAfterMs);
      }}
    >
      {isArmed ? confirmLabel : children}
    </Button>
  );
}
