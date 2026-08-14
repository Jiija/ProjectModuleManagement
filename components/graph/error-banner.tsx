"use client";

import { CircleAlert, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useGraphStore } from "@/lib/graph-store";

export function ErrorBanner() {
  const error = useGraphStore((state) => state.error);
  const dismissError = useGraphStore((state) => state.dismissError);

  if (!error) return null;

  return (
    <div className="mb-4 flex items-start justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
      <span className="flex items-start gap-2">
        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
        {error}
      </span>
      <Button variant="ghost" size="icon-sm" onClick={dismissError} aria-label="Dismiss error">
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}
