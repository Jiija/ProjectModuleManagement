"use client";

import { Check, CloudUpload, Pencil } from "lucide-react";

import { useGraphStore } from "@/lib/graph-store";

function formatTime(isoDate: string) {
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function SaveStatus() {
  const isSaving = useGraphStore((state) => state.isSaving);
  const isDirty = useGraphStore((state) => state.isDirty);
  const lastSavedAt = useGraphStore((state) => state.lastSavedAt);

  if (isSaving) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CloudUpload className="h-3.5 w-3.5" /> Saving...
      </span>
    );
  }

  if (isDirty) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Pencil className="h-3.5 w-3.5" /> Unsaved changes
      </span>
    );
  }

  const savedAt = lastSavedAt ? formatTime(lastSavedAt) : null;

  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <Check className="h-3.5 w-3.5" /> {savedAt ? `Saved ${savedAt}` : "Saved"}
    </span>
  );
}
