"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Keeps text input local and commits to the store on a pause, so typing does
 * not rebuild the canvas on every keystroke. An external change to the same
 * value replaces the draft, which is the right trade-off for a single-user
 * editor where the store is only written by this component.
 */
export function useDraft<T>(value: T, commit: (next: T) => void, delayMs = 300) {
  const [draft, setDraft] = useState(value);

  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  });

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (draft === value) return;

    const timer = setTimeout(() => commitRef.current(draft), delayMs);
    return () => clearTimeout(timer);
  }, [draft, value, delayMs]);

  return [draft, setDraft] as const;
}
