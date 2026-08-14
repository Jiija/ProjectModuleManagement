"use client";

import { FilePlus2, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/graph/confirm-button";
import { useGraphStore } from "@/lib/graph-store";

export function ModulePicker() {
  const current = useGraphStore((state) => state.module);
  const modules = useGraphStore((state) => state.modules);
  const openModule = useGraphStore((state) => state.openModule);
  const createModule = useGraphStore((state) => state.createModule);
  const removeModule = useGraphStore((state) => state.removeModule);

  const options = modules.some((summary) => summary.id === current?.id)
    ? modules
    : [
        ...modules,
        ...(current ? [{ id: current.id, name: current.name, updatedAt: current.updatedAt }] : []),
      ];

  return (
    <div className="flex items-center gap-2">
      <select
        value={current?.id ?? ""}
        onChange={(event) => void openModule(event.target.value)}
        aria-label="Open module"
        className="h-8 max-w-[220px] rounded-lg border border-border bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {options.map((summary) => (
          <option key={summary.id} value={summary.id}>
            {summary.name || "Untitled module"}
          </option>
        ))}
      </select>

      <Button
        variant="outline"
        size="sm"
        onClick={() => void createModule()}
        title="Create a new module"
      >
        <FilePlus2 className="mr-1 h-4 w-4" /> New
      </Button>

      <ConfirmButton
        variant="destructive"
        size="sm"
        confirmLabel="Delete file?"
        title="Delete this module file"
        disabled={!current}
        onConfirm={() => {
          if (current) void removeModule(current.id);
        }}
      >
        <Trash2 className="h-4 w-4" />
      </ConfirmButton>
    </div>
  );
}
