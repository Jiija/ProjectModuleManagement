"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CornerDownRight, Layers } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SPACE_META, SPACE_TABS } from "@/components/graph/space-meta";
import {
  aggregateSpaces,
  parseItems,
  pathKey,
  progressOf,
  type SpaceEntry,
} from "@/lib/aggregation";
import { closureOf, useGraphStore } from "@/lib/graph-store";
import type { SpaceKey } from "@/lib/module-model";

const DEPTHS = [
  { value: "0", label: "Project root only" },
  { value: "1", label: "1 level down" },
  { value: "2", label: "2 levels down" },
  { value: "3", label: "3 levels down" },
  { value: "", label: "Everything" },
];

type Group = {
  key: string;
  /** Ancestor usage names, outermost first. Empty at the project root. */
  trail: string[];
  entries: SpaceEntry[];
};

/**
 * The roll-up, which is what the whole model is for. It is scoped to the project
 * root rather than the frame you are standing on, so the same module yields a
 * whole-programme checklist when its parent is the project and a single
 * workstream's when it is the project itself.
 */
export function ReportSurface({ space }: { space: SpaceKey }) {
  const library = useGraphStore((state) => state.library);
  const current = useGraphStore((state) => state.module);
  const activeProject = useGraphStore((state) => state.activeProject);
  const focusOn = useGraphStore((state) => state.focusOn);

  /** How far down to read. Null is the whole closure. */
  const [depth, setDepth] = useState<number | null>(null);

  const meta = SPACE_META[space];

  const { groups, aggregation } = useMemo(() => {
    const closure = closureOf({ library, module: current });
    const result = aggregateSpaces(closure, activeProject ?? "", {
      spaces: [space],
      maxDepth: depth ?? undefined,
    });

    const byPath = new Map<string, Group>();
    for (const entry of result.entries) {
      const key = pathKey(entry.path);
      const group = byPath.get(key) ?? {
        key,
        trail: entry.path.map((segment) => segment.nodeName),
        entries: [],
      };

      group.entries.push(entry);
      byPath.set(key, group);
    }

    return { groups: [...byPath.values()], aggregation: result };
  }, [library, current, activeProject, space, depth]);

  const total = progressOf(groups.flatMap((group) => group.entries.map((entry) => entry.text)));
  const unfollowed = [...aggregation.cycles, ...aggregation.missing];

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-3">
        <Tabs
          value={space}
          onValueChange={(next) => void focusOn({ kind: "report", space: next as SpaceKey })}
        >
          <TabsList>
            {SPACE_TABS.map((tab) => (
              <TabsTrigger key={tab.key} value={tab.key}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="flex items-center gap-2">
          {meta.isChecklist && total.total > 0 && (
            <Badge variant="secondary" className="rounded-xl">
              {total.tracked > 0
                ? `${total.checked} of ${total.tracked} done · ${total.total} items`
                : `${total.total} items`}
            </Badge>
          )}
          <select
            value={depth === null ? "" : String(depth)}
            onChange={(event) =>
              setDepth(event.target.value === "" ? null : Number(event.target.value))
            }
            aria-label="Depth"
            className="h-8 rounded-lg border border-border bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {DEPTHS.map((option) => (
              <option key={option.label} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-4 p-4">
          {groups.length === 0 && (
            <div className="rounded-2xl border p-4 text-sm text-muted-foreground">
              Nothing written in {meta.title.toLowerCase()} anywhere this project reaches.
            </div>
          )}

          {groups.map((group) => (
            <div key={group.key} className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Layers className="h-3.5 w-3.5 shrink-0" />
                {group.trail.length === 0 ? (
                  <span>Directly in this project</span>
                ) : (
                  group.trail.map((name, index) => (
                    <span key={index} className="flex items-center gap-1.5">
                      {index > 0 && <CornerDownRight className="h-3 w-3" />}
                      {name}
                    </span>
                  ))
                )}
              </div>

              {group.entries.map((entry) => (
                <Entry
                  key={`${entry.nodeId}:${entry.space}`}
                  entry={entry}
                  isChecklist={meta.isChecklist}
                />
              ))}
            </div>
          ))}

          {unfollowed.length > 0 && (
            <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                {aggregation.cycles.length > 0 && (
                  <div>
                    {aggregation.cycles.length} binding
                    {aggregation.cycles.length === 1 ? "" : "s"} left unfollowed to avoid a cycle.
                  </div>
                )}
                {aggregation.missing.length > 0 && (
                  <div>
                    {aggregation.missing.length} binding
                    {aggregation.missing.length === 1 ? "" : "s"} point at a module that is not in
                    storage.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

function Entry({ entry, isChecklist }: { entry: SpaceEntry; isChecklist: boolean }) {
  const items = isChecklist ? parseItems(entry.text) : [];

  return (
    <div className="rounded-2xl border bg-background p-3">
      <div className="text-sm font-medium">{entry.nodeName}</div>

      {isChecklist ? (
        <ul className="mt-2 space-y-1">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-2 text-sm">
              {item.checked === undefined ? (
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground" />
              ) : (
                <span className="shrink-0 text-xs text-muted-foreground">
                  {item.checked ? "[x]" : "[ ]"}
                </span>
              )}
              <span className={item.checked ? "text-muted-foreground line-through" : undefined}>
                {item.text}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{entry.text}</div>
      )}
    </div>
  );
}
