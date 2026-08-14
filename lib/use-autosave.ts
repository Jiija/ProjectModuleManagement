"use client";

import { useEffect } from "react";

import { useGraphStore } from "./graph-store";

/**
 * Debounced autosave. Keyed on `revision` so each edit restarts the timer, and
 * on `isSaving` so changes made during an in-flight save still get persisted.
 */
export function useAutosave(delayMs = 1000) {
  const revision = useGraphStore((state) => state.revision);
  const isDirty = useGraphStore((state) => state.isDirty);
  const isSaving = useGraphStore((state) => state.isSaving);
  const isLoaded = useGraphStore((state) => state.isLoaded);
  const saveModule = useGraphStore((state) => state.saveModule);

  useEffect(() => {
    if (!isLoaded || !isDirty || isSaving) return;

    const timer = setTimeout(() => void saveModule(), delayMs);
    return () => clearTimeout(timer);
  }, [revision, isDirty, isSaving, isLoaded, saveModule, delayMs]);
}
