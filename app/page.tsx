"use client";

import React, { useCallback, useEffect, useMemo } from "react";
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  Handle,
  Position,
  useUpdateNodeInternals,
  applyNodeChanges,
  applyEdgeChanges,
  type EdgeChange,
  type NodeChange,
  type Node,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Plus,
  Trash2,
  Boxes,
  CheckCircle2,
  ListTodo,
  GitBranch,
  FileText,
  Save,
  FolderOpen,
} from "lucide-react";

import type { EdgeModel, NodeModel, NodeSpacesModel, ResourceModel } from "@/lib/graph-model";
import { makeId } from "@/lib/graph-model";
import { graphToFlow } from "@/lib/graph-flow-adapter";
import { useGraphStore } from "@/lib/graph-store";
import { getEdgeDisplay } from "@/lib/graph-selectors";

function DomainNode({ id, data, selected }: any) {
  const updateNodeInternals = useUpdateNodeInternals();
  const node = data.node as NodeModel;
  const inputs = node.inputs || [];
  const outputs = node.outputs || [];

  const inputIds = inputs.map((resource) => resource.id).join("|");
  const outputIds = outputs.map((resource) => resource.id).join("|");

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, inputIds, outputIds, updateNodeInternals]);

  return (
    <div
      className={`min-w-[280px] rounded-2xl border bg-white shadow-sm ${
        selected ? "ring-2 ring-black" : ""
      }`}
    >
      <div className="rounded-t-2xl border-b px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold">{node.name || "Untitled Node"}</div>
            <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {node.description || "No description"}
            </div>
          </div>
          <Badge variant="secondary" className="rounded-xl">
            {inputs.length}→{outputs.length}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 px-4 py-3 text-[11px] text-muted-foreground">
        <div className="space-y-2 rounded-xl border p-2">
          <div className="font-medium text-foreground">Inputs</div>
          {inputs.length === 0 ? (
            <div>None</div>
          ) : (
            inputs.map((resource) => (
              <div key={resource.id} className="relative rounded-lg border bg-background px-2 py-1.5">
                <Handle
                  id={`in:${resource.id}`}
                  type="target"
                  position={Position.Left}
                  className="!left-[-7px] !top-1/2 !h-3 !w-3 !-translate-y-1/2"
                />
                <div className="pr-2 text-foreground">{resource.name}</div>
              </div>
            ))
          )}
        </div>

        <div className="space-y-2 rounded-xl border p-2">
          <div className="font-medium text-foreground">Outputs</div>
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
                <div className="pl-2 text-foreground">{resource.name}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

const nodeTypes = { domainNode: DomainNode };

function ResourceListEditor({
  title,
  items,
  onChange,
}: {
  title: string;
  items: ResourceModel[];
  onChange: (items: ResourceModel[]) => void;
}) {
  const updateItem = (id: string, key: keyof ResourceModel, value: any) => {
    onChange(items.map((item) => (item.id === id ? { ...item, [key]: value } : item)));
  };

  const removeItem = (id: string) => onChange(items.filter((item) => item.id !== id));

  const addItem = () =>
    onChange([
      ...items,
      {
        id: makeId(),
        name: `${title.slice(0, -1)} ${items.length + 1}`,
        description: "",
        contracts: [],
      },
    ]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium">{title}</div>
        <Button size="sm" variant="outline" onClick={addItem}>
          <Plus className="mr-1 h-4 w-4" /> Add
        </Button>
      </div>
      <div className="space-y-3">
        {items.length === 0 && <div className="text-sm text-muted-foreground">No {title.toLowerCase()} yet.</div>}
        {items.map((item) => (
          <Card key={item.id} className="rounded-2xl">
            <CardContent className="space-y-2 p-3">
              <Input
                value={item.name}
                onChange={(event) => updateItem(item.id, "name", event.target.value)}
                placeholder="Resource name"
              />
              <Textarea
                value={item.description}
                onChange={(event) => updateItem(item.id, "description", event.target.value)}
                placeholder="Resource description"
                className="min-h-[80px]"
              />
              <div className="flex justify-end">
                <Button size="sm" variant="ghost" onClick={() => removeItem(item.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function NodeInspector({ node }: { node: NodeModel | null }) {
  const updateNode = useGraphStore((state) => state.updateNode);
  const deleteNode = useGraphStore((state) => state.deleteNode);

  if (!node) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
        Select a node or edge to edit it.
      </div>
    );
  }

  const patchNode = (patch: Partial<NodeModel>) => {
    updateNode({ ...node, ...patch });
  };

  const patchSpaces = (key: keyof NodeSpacesModel, value: string) => {
    updateNode({
      ...node,
      spaces: {
        ...node.spaces,
        [key]: value,
      },
    });
  };

  return (
    <ScrollArea className="h-full">
      <div className="space-y-4 p-4">
        <Card className="rounded-2xl">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">Node inspector</CardTitle>
                <div className="mt-1 text-sm text-muted-foreground">Edit the selected node and its spaces.</div>
              </div>
              <Button variant="destructive" size="sm" onClick={() => deleteNode(node.id)}>
                <Trash2 className="mr-1 h-4 w-4" /> Delete
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              value={node.name}
              onChange={(event) => patchNode({ name: event.target.value })}
              placeholder="Node title"
            />
            <Textarea
              value={node.description}
              onChange={(event) => patchNode({ description: event.target.value })}
              placeholder="Node description"
              className="min-h-[100px]"
            />
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <Tabs defaultValue="requirements" className="w-full">
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="requirements">Requirements</TabsTrigger>
                <TabsTrigger value="tasks">Tasks</TabsTrigger>
                <TabsTrigger value="verification">Verify</TabsTrigger>
                <TabsTrigger value="stateTransitions">Transitions</TabsTrigger>
              </TabsList>
              <TabsContent value="requirements" className="mt-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                  <FileText className="h-4 w-4" /> Requirements
                </div>
                <Textarea
                  value={node.spaces.requirements}
                  onChange={(event) => patchSpaces("requirements", event.target.value)}
                  className="min-h-[180px]"
                />
              </TabsContent>
              <TabsContent value="tasks" className="mt-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                  <ListTodo className="h-4 w-4" /> Tasks
                </div>
                <Textarea
                  value={node.spaces.tasks}
                  onChange={(event) => patchSpaces("tasks", event.target.value)}
                  className="min-h-[180px]"
                />
              </TabsContent>
              <TabsContent value="verification" className="mt-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                  <CheckCircle2 className="h-4 w-4" /> Verification
                </div>
                <Textarea
                  value={node.spaces.verification}
                  onChange={(event) => patchSpaces("verification", event.target.value)}
                  className="min-h-[180px]"
                />
              </TabsContent>
              <TabsContent value="stateTransitions" className="mt-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                  <GitBranch className="h-4 w-4" /> State transitions
                </div>
                <Textarea
                  value={node.spaces.stateTransitions}
                  onChange={(event) => patchSpaces("stateTransitions", event.target.value)}
                  className="min-h-[180px]"
                />
              </TabsContent>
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
              onChange={(inputs) => patchNode({ inputs })}
            />
            <Separator />
            <ResourceListEditor
              title="Outputs"
              items={node.outputs}
              onChange={(outputs) => patchNode({ outputs })}
            />
          </CardContent>
        </Card>
      </div>
    </ScrollArea>
  );
}

function EdgeInspector({ edge }: { edge: EdgeModel | null }) {
  const graph = useGraphStore((state) => state.graph);
  const deleteEdge = useGraphStore((state) => state.deleteEdge);
  const setEdgeDescription = useGraphStore((state) => state.setEdgeDescription);

  if (!edge || !graph) return null;

  const display = getEdgeDisplay(graph, edge);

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
              <Button variant="destructive" size="sm" onClick={() => deleteEdge(edge.id)}>
                <Trash2 className="mr-1 h-4 w-4" /> Delete
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-2xl border p-3 text-sm">
              <div className="font-medium">Mapping</div>
              <div className="mt-1 text-muted-foreground">{display.label}</div>
            </div>
            <div className="space-y-2">
              <div className="text-sm font-medium">Description</div>
              <Textarea
                value={edge.description}
                onChange={(event) => setEdgeDescription(edge.id, event.target.value)}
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

export default function Page() {
  const graph = useGraphStore((state) => state.graph);
  const view = useGraphStore((state) => state.view);
  const storageFolder = useGraphStore((state) => state.storageFolder);
  const savedGraphs = useGraphStore((state) => state.savedGraphs);
  const isLoaded = useGraphStore((state) => state.isLoaded);
  const isSaving = useGraphStore((state) => state.isSaving);
  const selectedNodeId = useGraphStore((state) => state.selectedNodeId);
  const selectedEdgeId = useGraphStore((state) => state.selectedEdgeId);

  const loadGraph = useGraphStore((state) => state.loadGraph);
  const saveGraph = useGraphStore((state) => state.saveGraph);
  const setGraphName = useGraphStore((state) => state.setGraphName);
  const addNode = useGraphStore((state) => state.addNode);
  const selectNode = useGraphStore((state) => state.selectNode);
  const selectEdge = useGraphStore((state) => state.selectEdge);
  const connectFromHandles = useGraphStore((state) => state.connectFromHandles);
  const updateNodePosition = useGraphStore((state) => state.updateNodePosition);
  const deleteNode = useGraphStore((state) => state.deleteNode);
  const deleteEdge = useGraphStore((state) => state.deleteEdge);

  useEffect(() => {
    loadGraph("main");
  }, [loadGraph]);

  const selectedNode = useMemo(() => {
    if (!graph || !selectedNodeId) return null;
    return graph.nodes.find((node) => node.id === selectedNodeId) ?? null;
  }, [graph, selectedNodeId]);

  const selectedEdge = useMemo(() => {
    if (!graph || !selectedEdgeId) return null;
    return graph.edges.find((edge) => edge.id === selectedEdgeId) ?? null;
  }, [graph, selectedEdgeId]);

  const [flowNodes, setFlowNodes] = React.useState<Node[]>([]);
  const [flowEdges, setFlowEdges] = React.useState<Edge[]>([]);

  useEffect(() => {
    if (!graph || !view) {
      setFlowNodes([]);
      setFlowEdges([]);
      return;
    }

    const nextFlow = graphToFlow(graph, view);
    setFlowNodes(nextFlow.nodes);
    setFlowEdges(nextFlow.edges);
  }, [graph, view]);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      setFlowNodes((currentNodes) => applyNodeChanges(changes, currentNodes));

      for (const change of changes) {
        if (change.type === "remove") {
          deleteNode(change.id);
        }
      }
    },
    [deleteNode]
  );

  const onNodeDragStop = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      updateNodePosition(node.id, node.position);
    },
    [updateNodePosition]
  );

  const onConnect = useCallback(
  (connection: any) => {
    connectFromHandles(connection);
  },
  [connectFromHandles]
);

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      setFlowEdges((currentEdges) => applyEdgeChanges(changes, currentEdges));

      for (const change of changes) {
        if (change.type === "remove") {
          deleteEdge(change.id);
        }
      }
    },
    [deleteEdge]
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;

      if (selectedEdgeId) {
        event.preventDefault();
        deleteEdge(selectedEdgeId);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteEdge, selectedEdgeId]);

  if (!isLoaded || !graph || !view) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50">
        <div className="text-sm text-muted-foreground">Loading graph...</div>
      </div>
    );
  }

  return (
    <div className="h-screen w-full bg-slate-50 p-4">
      <div className="mb-4 grid grid-cols-12 gap-4">
        <Card className="col-span-8 rounded-3xl border shadow-sm">
          <CardContent className="flex items-center justify-between gap-4 p-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-medium">
                <FolderOpen className="h-4 w-4" /> Storage folder
              </div>
              <div className="mt-1 break-all text-xs text-muted-foreground">{storageFolder}</div>
            </div>
            <div className="text-right text-sm text-muted-foreground">
              {savedGraphs.length} saved graph file(s)
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid h-[calc(100%-88px)] grid-cols-12 gap-4">
        <Card className="col-span-8 rounded-3xl border shadow-sm">
          <CardHeader className="border-b pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <Input
                  value={graph.name}
                  onChange={(event) => setGraphName(event.target.value)}
                  className="max-w-sm text-base font-semibold"
                  placeholder="Graph name"
                />
                <div className="mt-1 text-sm text-muted-foreground">
                  Desktop graph editor with semantic graph storage and local view state.
                </div>
              </div>
              <div className="flex gap-2">
                <Button onClick={addNode} className="rounded-2xl">
                  <Plus className="mr-1 h-4 w-4" /> Add node
                </Button>
                <Button onClick={saveGraph} variant="outline" className="rounded-2xl" disabled={isSaving}>
                  <Save className="mr-1 h-4 w-4" /> {isSaving ? "Saving..." : "Save"}
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="relative h-[calc(100%-88px)] p-0">
            <ReactFlow
              nodes={flowNodes}
              edges={flowEdges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeDragStop={onNodeDragStop}
              onNodeClick={(_, node) => selectNode(node.id)}
              onEdgeClick={(_, edge) => selectEdge(edge.id)}
              fitView
            >
              <Background />
              <MiniMap />
              <Controls />
            </ReactFlow>
          </CardContent>
        </Card>

        <Card className="col-span-4 rounded-3xl border shadow-sm">
          <CardHeader className="border-b pb-4">
            <CardTitle className="text-xl">Inspector</CardTitle>
          </CardHeader>
          <CardContent className="h-[calc(100%-88px)] p-0">
            {selectedEdge ? <EdgeInspector edge={selectedEdge} /> : <NodeInspector node={selectedNode} />}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
