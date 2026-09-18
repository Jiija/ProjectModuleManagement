"use client";

import { memo, useEffect } from "react";
import {
  Handle,
  Position,
  useUpdateNodeInternals,
  type Node,
  type NodeProps,
} from "@xyflow/react";

import { Badge } from "@/components/ui/badge";
import type { DomainNodeData } from "@/lib/graph-flow-adapter";
import { BOUNDARY_LABELS } from "@/lib/module-boundary";
import { isBoundaryNode } from "@/lib/module-model";

export type DomainFlowNode = Node<DomainNodeData, "domainNode">;

function DomainNodeComponent({ id, data, selected }: NodeProps<DomainFlowNode>) {
  const updateNodeInternals = useUpdateNodeInternals();
  const { node } = data;
  const inputs = node.inputs ?? [];
  const outputs = node.outputs ?? [];
  const isBoundary = isBoundaryNode(node);

  const inputIds = inputs.map((resource) => resource.id).join("|");
  const outputIds = outputs.map((resource) => resource.id).join("|");

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, inputIds, outputIds, updateNodeInternals]);

  return (
    <div
      className={`min-w-[280px] rounded-2xl border shadow-sm ${
        isBoundary ? "border-dashed bg-slate-50" : "bg-white"
      } ${selected ? "ring-2 ring-black" : ""}`}
    >
      <div className="rounded-t-2xl border-b px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold">
              {isBoundary ? BOUNDARY_LABELS[node.kind] : node.name || "Untitled Node"}
            </div>
            <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {isBoundary ? "The module's own interface" : node.description || "No description"}
            </div>
          </div>
          <Badge variant={isBoundary ? "outline" : "secondary"} className="rounded-xl">
            {isBoundary ? "Interface" : `${inputs.length}→${outputs.length}`}
          </Badge>
        </div>
      </div>

      <div
        className={`grid gap-3 px-4 py-3 text-[11px] text-muted-foreground ${
          isBoundary ? "grid-cols-1" : "grid-cols-2"
        }`}
      >
        {/* A boundary node only ever has one populated side, and from inside the
            graph that side reads as what the module hands over or asks for. */}
        {(!isBoundary || inputs.length > 0) && (
          <div className="space-y-2 rounded-xl border p-2">
            <div className="font-medium text-foreground">{isBoundary ? "Expects" : "Inputs"}</div>
            {inputs.length === 0 ? (
              <div>None</div>
            ) : (
              inputs.map((resource) => (
                <div
                  key={resource.id}
                  className="relative rounded-lg border bg-background px-2 py-1.5"
                >
                  <Handle
                    id={`in:${resource.id}`}
                    type="target"
                    position={Position.Left}
                    className="!left-[-7px] !top-1/2 !h-3 !w-3 !-translate-y-1/2"
                  />
                  <div className="pr-2 text-foreground">{resource.name || "Unnamed"}</div>
                </div>
              ))
            )}
          </div>
        )}

        {(!isBoundary || outputs.length > 0) && (
          <div className="space-y-2 rounded-xl border p-2">
            <div className="font-medium text-foreground">{isBoundary ? "Provides" : "Outputs"}</div>
            {outputs.length === 0 ? (
              <div>None</div>
            ) : (
              outputs.map((resource) => (
                <div
                  key={resource.id}
                  className="relative rounded-lg border bg-background px-2 py-1.5 text-right"
                >
                  <Handle
                    id={`out:${resource.id}`}
                    type="source"
                    position={Position.Right}
                    className="!right-[-7px] !top-1/2 !h-3 !w-3 !-translate-y-1/2"
                  />
                  <div className="pl-2 text-foreground">{resource.name || "Unnamed"}</div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export const DomainNode = memo(DomainNodeComponent);
