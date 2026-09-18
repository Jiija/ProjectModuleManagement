"use client";

import { BarChart3, ChevronRight, Layers, Network, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { isSameFocus, type Focus } from "@/lib/context";
import { useGraphStore } from "@/lib/graph-store";

const SURFACES: Array<{
  focus: Focus;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { focus: { kind: "canvas" }, label: "Graph", icon: Network },
  { focus: { kind: "report", space: "tasks" }, label: "Report", icon: BarChart3 },
  { focus: { kind: "library" }, label: "Library", icon: Layers },
];

/**
 * The two navigation axes, side by side: the ancestry you drilled through inside
 * the project, and which surface of the current module you are looking at.
 */
export function BreadcrumbBar() {
  const context = useGraphStore((state) =>
    state.activeProject ? (state.contexts[state.activeProject] ?? null) : null,
  );
  const current = useGraphStore((state) => state.module);
  const library = useGraphStore((state) => state.library);
  const goToCrumb = useGraphStore((state) => state.goToCrumb);
  const focusOn = useGraphStore((state) => state.focusOn);
  const closeProject = useGraphStore((state) => state.closeProject);

  if (!context) return null;

  const last = context.frames.length - 1;

  // The cached label is only a fallback: an unsaved rename shows on the current
  // crumb, and a saved one on every other crumb, without a reload.
  const labelOf = (moduleId: string, cached?: string) =>
    (moduleId === current?.id ? current.name : library.find((m) => m.id === moduleId)?.name) ||
    cached ||
    moduleId;

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-1 text-sm">
        {context.frames.map((frame, index) => (
          <div key={`${frame.moduleId}:${index}`} className="flex min-w-0 items-center gap-1">
            {index > 0 && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
            <Button
              variant="ghost"
              size="sm"
              className="h-7 max-w-[14rem] justify-start truncate rounded-xl px-2"
              disabled={index === last}
              onClick={() => void goToCrumb(index)}
              title={index === 0 ? "Project root" : "Back to this module"}
            >
              <span className="truncate">{labelOf(frame.moduleId, frame.label)}</span>
            </Button>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-1">
        {SURFACES.map(({ focus, label, icon: Icon }) => (
          <Button
            key={label}
            variant={isSameFocus(context.focus, focus) ? "secondary" : "ghost"}
            size="sm"
            className="rounded-xl"
            onClick={() => void focusOn(focus)}
          >
            <Icon className="mr-1 h-4 w-4" /> {label}
          </Button>
        ))}
        <Button
          variant="ghost"
          size="sm"
          className="rounded-xl"
          onClick={() => void closeProject()}
          title="Leave this project and browse every module"
        >
          <X className="mr-1 h-4 w-4" /> Close
        </Button>
      </div>
    </div>
  );
}
