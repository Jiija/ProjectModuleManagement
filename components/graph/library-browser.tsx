"use client";

import { useMemo, useState } from "react";
import { Layers, Link2, Search } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { buildUsageIndex, usagesOf, wouldCreateCycle } from "@/lib/module-index";
import { closureOf, useGraphStore } from "@/lib/graph-store";
import type { ModuleModel } from "@/lib/module-model";
import {
  canSatisfy,
  describeSignature,
  isEmptySignature,
  signatureKey,
  signatureOf,
  type PortMapping,
  type Signature,
} from "@/lib/signature";

type Candidate = {
  module: ModuleModel;
  usageCount: number;
  /** Set when this module can implement the node we are choosing for. */
  mapping: PortMapping | null;
  blockedReason: string | null;
};

type Group = {
  key: string;
  signature: Signature;
  candidates: Candidate[];
};

/**
 * Modules grouped by signature, since a module is defined primarily by its
 * interface and everything sharing one is an interchangeable implementation.
 *
 * With a `nodeId` this is the contextual entry point: the list is filtered to
 * modules that can satisfy that usage, and selecting one binds it. Without one it
 * is the global browse, and selecting opens the module.
 */
export function LibraryBrowser({
  nodeId,
  onOpen,
}: {
  nodeId?: string;
  onOpen?: (moduleId: string) => void;
}) {
  const current = useGraphStore((state) => state.module);
  const library = useGraphStore((state) => state.library);
  const bindNode = useGraphStore((state) => state.bindNode);
  const [query, setQuery] = useState("");

  const node = nodeId ? current?.nodes.find((candidate) => candidate.id === nodeId) : undefined;

  const groups = useMemo<Group[]>(() => {
    const closure = closureOf({ library, module: current });
    const usageIndex = buildUsageIndex(closure);
    const needle = query.trim().toLowerCase();

    const byKey = new Map<string, Group>();

    for (const candidate of library) {
      if (needle && !candidate.name.toLowerCase().includes(needle)) continue;

      const signature = signatureOf(candidate);
      let mapping: PortMapping | null = null;
      let blockedReason: string | null = null;

      if (node) {
        const satisfies = canSatisfy(
          { inputs: node.inputs, outputs: node.outputs },
          signature
        );
        if (!satisfies.ok) continue;

        mapping = satisfies.mapping;

        if (current && wouldCreateCycle(closure, current.id, candidate.id)) {
          blockedReason = "Already contains this module";
        }
      }

      const key = signatureKey(signature);
      const group = byKey.get(key) ?? { key, signature, candidates: [] };

      group.candidates.push({
        module: candidate,
        usageCount: usagesOf(usageIndex, candidate.id).length,
        mapping,
        blockedReason,
      });

      byKey.set(key, group);
    }

    // Unspecified signatures last: they are not really interchangeable, they are
    // simply undescribed, which is what every module looks like to begin with.
    return [...byKey.values()].sort((left, right) => {
      const emptyLeft = isEmptySignature(left.signature) ? 1 : 0;
      const emptyRight = isEmptySignature(right.signature) ? 1 : 0;
      if (emptyLeft !== emptyRight) return emptyLeft - emptyRight;
      return right.candidates.length - left.candidates.length;
    });
  }, [library, current, node, query]);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search modules"
          className="pl-9"
        />
      </div>

      {groups.length === 0 && (
        <div className="rounded-2xl border p-4 text-sm text-muted-foreground">
          {node
            ? "No stored module can satisfy this node's interface yet."
            : "No modules match."}
        </div>
      )}

      {groups.map((group) => (
        <div key={group.key} className="space-y-2">
          <div className="flex items-center gap-2 px-1 text-xs font-medium text-muted-foreground">
            <Layers className="h-3.5 w-3.5" />
            {isEmptySignature(group.signature)
              ? "Unspecified signature"
              : describeSignature(group.signature)}
          </div>

          {group.candidates.map(({ module: candidate, usageCount, mapping, blockedReason }) => (
            <Card key={candidate.id} className="rounded-2xl">
              <CardContent className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">
                    {candidate.name || "Untitled module"}
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {candidate.nodes.length} node{candidate.nodes.length === 1 ? "" : "s"} ·{" "}
                    {usageCount === 0 ? "unused" : `used in ${usageCount}`}
                  </div>
                </div>

                {node && mapping ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={Boolean(blockedReason)}
                    title={blockedReason ?? "Bind this module to the selected node"}
                    onClick={() => bindNode(node.id, candidate.id, mapping)}
                  >
                    <Link2 className="mr-1 h-4 w-4" /> {blockedReason ? "Cycle" : "Bind"}
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => onOpen?.(candidate.id)}>
                    Open
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      ))}

      {node && (
        <Badge variant="secondary" className="rounded-xl">
          {candidateCount(groups)} candidate{candidateCount(groups) === 1 ? "" : "s"}
        </Badge>
      )}
    </div>
  );
}

const candidateCount = (groups: Group[]) =>
  groups.reduce((total, group) => total + group.candidates.length, 0);
