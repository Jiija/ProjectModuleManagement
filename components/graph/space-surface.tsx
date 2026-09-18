"use client";

import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SPACE_META, SPACE_TABS } from "@/components/graph/space-meta";
import { useGraphStore } from "@/lib/graph-store";
import type { SpaceKey } from "@/lib/module-model";
import { useDraft } from "@/lib/use-draft";

/**
 * One node's space, with the whole editor to itself. Same document as the
 * inspector's tab, just the room to write in it.
 */
export function SpaceSurface({ nodeId, space }: { nodeId: string; space: SpaceKey }) {
  const node = useGraphStore((state) =>
    state.module?.nodes.find((candidate) => candidate.id === nodeId),
  );
  const updateNode = useGraphStore((state) => state.updateNode);
  const focusOn = useGraphStore((state) => state.focusOn);

  const [draft, setDraft] = useDraft(node?.spaces[space] ?? "", (next) => {
    if (node) updateNode({ ...node, spaces: { ...node.spaces, [space]: next } });
  });

  // The node can go away under us, through a delete or an undo.
  if (!node) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <div className="text-sm text-muted-foreground">That node no longer exists.</div>
        <Button variant="outline" onClick={() => void focusOn({ kind: "canvas" })}>
          <ArrowLeft className="mr-1 h-4 w-4" /> Back to the graph
        </Button>
      </div>
    );
  }

  const meta = SPACE_META[space];

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-medium">
            <meta.icon className="h-4 w-4" /> {meta.title}
          </div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">
            {node.name || "Untitled node"}
          </div>
        </div>

        <Tabs
          value={space}
          onValueChange={(next) => void focusOn({ kind: "space", nodeId, space: next as SpaceKey })}
        >
          <TabsList>
            {SPACE_TABS.map((tab) => (
              <TabsTrigger key={tab.key} value={tab.key}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      <Textarea
        key={`${nodeId}:${space}`}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder={meta.isChecklist ? "One item per line, as a - list" : undefined}
        className="min-h-0 flex-1 resize-none font-mono text-sm"
      />
    </div>
  );
}
