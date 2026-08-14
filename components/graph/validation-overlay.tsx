"use client";

import { useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, CircleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useGraphStore } from "@/lib/graph-store";
import type { ValidationIssue } from "@/lib/graph-validation";

export function ValidationOverlay({ issues }: { issues: ValidationIssue[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const selectNode = useGraphStore((state) => state.selectNode);
  const selectEdge = useGraphStore((state) => state.selectEdge);

  if (issues.length === 0) return null;

  const errorCount = issues.filter((issue) => issue.severity === "error").length;
  const Icon = errorCount > 0 ? CircleAlert : AlertTriangle;

  return (
    <div className="absolute bottom-4 left-4 z-10 w-[320px] overflow-hidden rounded-2xl border bg-background/95 shadow-sm backdrop-blur">
      <Button
        variant="ghost"
        size="sm"
        className="w-full justify-between rounded-none px-3"
        onClick={() => setIsOpen((open) => !open)}
      >
        <span className="flex items-center gap-2">
          <Icon className={`h-4 w-4 ${errorCount > 0 ? "text-destructive" : ""}`} />
          {issues.length} issue{issues.length === 1 ? "" : "s"}
          {errorCount > 0 ? ` (${errorCount} error${errorCount === 1 ? "" : "s"})` : ""}
        </span>
        {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
      </Button>

      {isOpen && (
        <ul className="max-h-[220px] divide-y overflow-y-auto border-t text-xs">
          {issues.map((issue) => (
            <li key={issue.id}>
              <button
                type="button"
                className="block w-full px-3 py-2 text-left hover:bg-muted"
                onClick={() => {
                  if (issue.edgeId) selectEdge(issue.edgeId);
                  else if (issue.nodeId) selectNode(issue.nodeId);
                }}
              >
                <span
                  className={
                    issue.severity === "error" ? "text-destructive" : "text-muted-foreground"
                  }
                >
                  {issue.message}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
