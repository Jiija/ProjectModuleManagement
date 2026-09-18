"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ResourceListEditor } from "@/components/graph/resource-list-editor";
import { useGraphStore } from "@/lib/graph-store";

/**
 * Edits the signature of the module you are currently inside. The boundary nodes
 * on the canvas mirror this, so this is the only place the interface can change.
 */
export function SignatureEditor({ only }: { only?: "inputs" | "outputs" }) {
  const current = useGraphStore((state) => state.module);
  const setModuleResources = useGraphStore((state) => state.setModuleResources);

  if (!current) return null;

  const showInputs = only !== "outputs";
  const showOutputs = only !== "inputs";

  return (
    <Card className="rounded-2xl">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Module signature</CardTitle>
        <div className="mt-1 text-sm text-muted-foreground">
          What this module consumes and produces. Inside the graph these appear as the boundary
          nodes, where a module input is something the implementation can draw from.
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {showInputs && (
          <ResourceListEditor
            title="Inputs"
            items={current.inputs}
            onChange={(inputs) => setModuleResources("inputs", inputs)}
          />
        )}

        {showInputs && showOutputs && <Separator />}

        {showOutputs && (
          <ResourceListEditor
            title="Outputs"
            items={current.outputs}
            onChange={(outputs) => setModuleResources("outputs", outputs)}
          />
        )}
      </CardContent>
    </Card>
  );
}
