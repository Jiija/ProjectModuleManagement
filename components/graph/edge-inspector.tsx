"use client";

import { Trash2 } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ConfirmButton } from "@/components/graph/confirm-button";
import type { EdgeModel } from "@/lib/module-model";
import { getEdgeDisplay } from "@/lib/graph-selectors";
import { useGraphStore } from "@/lib/graph-store";
import { useDraft } from "@/lib/use-draft";

export function EdgeInspector({ edge }: { edge: EdgeModel }) {
  const current = useGraphStore((state) => state.module);
  const deleteEdge = useGraphStore((state) => state.deleteEdge);
  const setEdgeDescription = useGraphStore((state) => state.setEdgeDescription);

  const [description, setDescription] = useDraft(edge.description, (next) =>
    setEdgeDescription(edge.id, next)
  );

  if (!current) return null;

  const display = getEdgeDisplay(current, edge);

  return (
    <ScrollArea className="h-full">
      <div className="space-y-4 p-4">
        <Card className="rounded-2xl">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">Edge inspector</CardTitle>
                <div className="mt-1 text-sm text-muted-foreground">Edit the selected edge.</div>
              </div>
              <ConfirmButton
                variant="destructive"
                size="sm"
                onConfirm={() => deleteEdge(edge.id)}
                confirmLabel="Delete edge?"
              >
                <Trash2 className="mr-1 h-4 w-4" /> Delete
              </ConfirmButton>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-2xl border p-3 text-sm">
              <div className="font-medium">Mapping</div>
              <div className="mt-1 text-muted-foreground">{display.detailedLabel}</div>
              {!display.isResolved && (
                <div className="mt-2 text-xs text-destructive">
                  This edge points at a node or resource that no longer exists.
                </div>
              )}
            </div>
            <div className="space-y-2">
              <div className="text-sm font-medium">Description</div>
              <Textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="min-h-[140px]"
                placeholder="Describe what this edge means..."
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </ScrollArea>
  );
}
