"use client";

import { useState } from "react";
import { CornerDownRight, ExternalLink, FilePlus2, Link2Off, Puzzle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LibraryBrowser } from "@/components/graph/library-browser";
import { useGraphStore } from "@/lib/graph-store";
import type { NodeModel } from "@/lib/module-model";

/**
 * A usage declares the interface it needs; this is where it gets satisfied,
 * either by an existing module from the library or by promoting the node into a
 * new one.
 */
export function BindingPanel({ node }: { node: NodeModel }) {
  const library = useGraphStore((state) => state.library);
  const unbindNode = useGraphStore((state) => state.unbindNode);
  const createModuleFromNode = useGraphStore((state) => state.createModuleFromNode);
  const drillIntoNode = useGraphStore((state) => state.drillIntoNode);
  const openProject = useGraphStore((state) => state.openProject);
  const [isChoosing, setIsChoosing] = useState(false);

  const bound = node.binding
    ? library.find((candidate) => candidate.id === node.binding!.moduleId)
    : undefined;

  return (
    <Card className="rounded-2xl">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Puzzle className="h-4 w-4" /> Implementation
        </CardTitle>
        <div className="mt-1 text-sm text-muted-foreground">
          {node.binding
            ? bound
              ? `Implemented by "${bound.name || "Untitled module"}".`
              : "Bound to a module that is no longer in storage."
            : "Not implemented yet. Bind a module that satisfies this node, or make one from it."}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {node.binding && (
            <>
              <Button size="sm" onClick={() => void drillIntoNode(node.id)}>
                <CornerDownRight className="mr-1 h-4 w-4" /> Open inside
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void openProject(node.binding!.moduleId)}
                title="Make this module its own project, with no ancestry above it"
              >
                <ExternalLink className="mr-1 h-4 w-4" /> Open as project
              </Button>
            </>
          )}

          <Button size="sm" variant="outline" onClick={() => setIsChoosing((open) => !open)}>
            {isChoosing ? "Hide candidates" : node.binding ? "Rebind" : "Choose module"}
          </Button>

          {node.binding && (
            <Button size="sm" variant="ghost" onClick={() => unbindNode(node.id)}>
              <Link2Off className="mr-1 h-4 w-4" /> Unbind
            </Button>
          )}

          {!node.binding && (
            <Button size="sm" variant="ghost" onClick={() => void createModuleFromNode(node.id)}>
              <FilePlus2 className="mr-1 h-4 w-4" /> New module from this node
            </Button>
          )}
        </div>

        {isChoosing && <LibraryBrowser nodeId={node.id} />}
      </CardContent>
    </Card>
  );
}
