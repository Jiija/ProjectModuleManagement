"use client";

import { Boxes, Maximize2, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { BindingPanel } from "@/components/graph/binding-panel";
import { ConfirmButton } from "@/components/graph/confirm-button";
import { ResourceListEditor } from "@/components/graph/resource-list-editor";
import { SignatureEditor } from "@/components/graph/signature-editor";
import { SPACE_TABS } from "@/components/graph/space-meta";
import { BOUNDARY_LABELS } from "@/lib/module-boundary";
import { isBoundaryNode, type NodeModel, type SpaceKey } from "@/lib/module-model";
import { useGraphStore } from "@/lib/graph-store";
import { useDraft } from "@/lib/use-draft";

function SpaceEditor({ value, onCommit }: { value: string; onCommit: (next: string) => void }) {
  const [draft, setDraft] = useDraft(value, onCommit);

  return (
    <Textarea
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      className="min-h-[180px]"
    />
  );
}

export function NodeInspector({ node }: { node: NodeModel | null }) {
  const updateNode = useGraphStore((state) => state.updateNode);
  const setNodeResources = useGraphStore((state) => state.setNodeResources);
  const deleteNode = useGraphStore((state) => state.deleteNode);
  const focusOn = useGraphStore((state) => state.focusOn);

  // Hooks must run unconditionally, so the drafts are bound before the guard.
  const [name, setName] = useDraft(node?.name ?? "", (next) => {
    if (node) updateNode({ ...node, name: next });
  });
  const [description, setDescription] = useDraft(node?.description ?? "", (next) => {
    if (node) updateNode({ ...node, description: next });
  });

  // With nothing selected the signature is the useful thing to show, and it is
  // also the only way in before any boundary node exists.
  if (!node) {
    return (
      <ScrollArea className="h-full">
        <div className="space-y-4 p-4">
          <div className="text-sm text-muted-foreground">
            Select a node or edge to edit it, or describe this module&apos;s interface below.
          </div>
          <SignatureEditor />
        </div>
      </ScrollArea>
    );
  }

  if (isBoundaryNode(node)) {
    const side = node.kind === "boundaryInput" ? "inputs" : "outputs";

    return (
      <ScrollArea className="h-full">
        <div className="space-y-4 p-4">
          <Card className="rounded-2xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{BOUNDARY_LABELS[node.kind]}</CardTitle>
              <div className="mt-1 text-sm text-muted-foreground">
                This node mirrors the module signature, so it has no description or spaces of its
                own and cannot be deleted. Edit the signature to change its ports.
              </div>
            </CardHeader>
          </Card>
          <SignatureEditor only={side} />
        </div>
      </ScrollArea>
    );
  }

  const patchSpaces = (key: SpaceKey, value: string) => {
    updateNode({ ...node, spaces: { ...node.spaces, [key]: value } });
  };

  return (
    <ScrollArea className="h-full">
      <div className="space-y-4 p-4">
        <Card className="rounded-2xl">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">Node inspector</CardTitle>
                <div className="mt-1 text-sm text-muted-foreground">
                  Edit the selected node and its spaces.
                </div>
              </div>
              <ConfirmButton
                variant="destructive"
                size="sm"
                onConfirm={() => deleteNode(node.id)}
                confirmLabel="Delete node?"
              >
                <Trash2 className="mr-1 h-4 w-4" /> Delete
              </ConfirmButton>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Node title"
            />
            <Textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Node description"
              className="min-h-[100px]"
            />
          </CardContent>
        </Card>

        <BindingPanel node={node} />

        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <Tabs defaultValue="requirements" className="w-full">
              <TabsList className="grid w-full grid-cols-4">
                {SPACE_TABS.map((tab) => (
                  <TabsTrigger key={tab.key} value={tab.key}>
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>
              {SPACE_TABS.map((tab) => (
                <TabsContent key={tab.key} value={tab.key} className="mt-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <tab.icon className="h-4 w-4" /> {tab.title}
                    </div>
                    <Button
                      variant="ghost"
                      size="xs"
                      title="Open as a full surface"
                      onClick={() =>
                        void focusOn({ kind: "space", nodeId: node.id, space: tab.key })
                      }
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <SpaceEditor
                    key={`${node.id}:${tab.key}`}
                    value={node.spaces[tab.key]}
                    onCommit={(next) => patchSpaces(tab.key, next)}
                  />
                </TabsContent>
              ))}
            </Tabs>
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Boxes className="h-4 w-4" /> Resources
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <ResourceListEditor
              title="Inputs"
              items={node.inputs}
              onChange={(inputs) => setNodeResources(node.id, "inputs", inputs)}
            />
            <Separator />
            <ResourceListEditor
              title="Outputs"
              items={node.outputs}
              onChange={(outputs) => setNodeResources(node.id, "outputs", outputs)}
            />
          </CardContent>
        </Card>
      </div>
    </ScrollArea>
  );
}
