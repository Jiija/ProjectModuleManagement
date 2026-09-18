"use client";

import { FilePlus2, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/graph/confirm-button";
import { useGraphStore } from "@/lib/graph-store";

/**
 * Switches which module is the project. Each one remembers where it was left, so
 * this is a cheap jump between workstreams rather than a reset.
 */
export function ProjectPicker() {
  const activeProject = useGraphStore((state) => state.activeProject);
  const current = useGraphStore((state) => state.module);
  const modules = useGraphStore((state) => state.modules);
  const openProject = useGraphStore((state) => state.openProject);
  const createModule = useGraphStore((state) => state.createModule);
  const removeModule = useGraphStore((state) => state.removeModule);

  // A module saved for the first time is not in the summaries yet.
  const options =
    activeProject && !modules.some((summary) => summary.id === activeProject)
      ? [...modules, { id: activeProject, name: current?.name ?? activeProject, updatedAt: "" }]
      : modules;

  return (
    <div className="flex items-center gap-2">
      <select
        value={activeProject ?? ""}
        onChange={(event) => void openProject(event.target.value)}
        aria-label="Open project"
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
        title="Create a new module and open it as the project"
      >
        <FilePlus2 className="mr-1 h-4 w-4" /> New
      </Button>

      <ConfirmButton
        variant="destructive"
        size="sm"
        confirmLabel="Delete project file?"
        title="Delete this project's module file"
        disabled={!activeProject}
        onConfirm={() => {
          if (activeProject) void removeModule(activeProject);
        }}
      >
        <Trash2 className="h-4 w-4" />
      </ConfirmButton>
    </div>
  );
}
