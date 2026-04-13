"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  useEdgesState,
  useNodesState,
  Handle,
  Position,
  MarkerType,
  useUpdateNodeInternals,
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
  ArrowRightLeft,
  Save,
  FolderOpen,
} from "lucide-react";

import {
  createDefaultNodeModel,
  createSeedGraph,
  makeId,
  type GraphModel,
  type GraphSummary,
  type NodeSpacesModel,
  type ResourceModel,
} from "@/lib/graph-model";
import { TauriGraphRepository } from "@/lib/tauri-graph-repository";

const graphRepository = new TauriGraphRepository();

function graphModelToFlow(graph: GraphModel) {
  const nodes = graph.nodes.map((node) => ({
    id: node.id,
    type: "domainNode",
    position: node.position,
    data: {
      label: node.name,
      description: node.description,
      inputs: node.inputs,
      outputs: node.outputs,
      spaces: node.spaces,
    },
  }));


  
  const edges = graph.edges.map((edge) => {
    const sourceNode = graph.nodes.find((node) => node.id === edge.sourceNodeId);
    const targetNode = graph.nodes.find((node) => node.id === edge.targetNodeId);
    const sourceResource = sourceNode?.outputs.find((resource) => resource.id === edge.sourceResourceId);
    const targetResource = targetNode?.inputs.find((resource) => resource.id === edge.targetResourceId);

    return {
      id: edge.id,
      source: edge.sourceNodeId,
      target: edge.targetNodeId,
      sourceHandle: `out:${edge.sourceResourceId}`,
      targetHandle: `in:${edge.targetResourceId}`,
      //type: "resourceEdge",
      markerEnd: { type: MarkerType.ArrowClosed },
      data: {
        sourceResourceId: edge.sourceResourceId,
        targetResourceId: edge.targetResourceId,
        sourceResourceName: sourceResource?.name || "Unknown",
        targetResourceName: targetResource?.name || "Unknown",
        description: edge.description || "",
        //bend: edge.bend ?? 0,
      },
    };
  });

  return { nodes, edges };
}

function flowToGraphModel({ graphId, graphName, nodes, edges }: {
  graphId: string;
  graphName: string;
  nodes: any[];
  edges: any[];
}): GraphModel {
  return {
    id: graphId,
    name: graphName,
    updatedAt: new Date().toISOString(),
    nodes: nodes.map((node) => ({
      id: node.id,
      name: node.data.label,
      description: node.data.description,
      position: node.position,
      inputs: node.data.inputs,
      outputs: node.data.outputs,
      spaces: node.data.spaces,
      internalGraphId: null,
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      sourceNodeId: edge.source,
      targetNodeId: edge.target,
      sourceResourceId: edge.data.sourceResourceId,
      targetResourceId: edge.data.targetResourceId,
      description: edge.data.description || "",
      //bend: edge.data.bend ?? 0,
    })),
  };
}

function DomainNode({ id, data, selected }: any) {
  const updateNodeInternals = useUpdateNodeInternals();
  const inputs: ResourceModel[] = data.inputs || [];
  const outputs: ResourceModel[] = data.outputs || [];
  const inputIds = inputs.map((r) => r.id).join("|");
  const outputIds = outputs.map((r) => r.id).join("|");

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
            <div className="text-sm font-semibold">{data.label || "Untitled Node"}</div>
            <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {data.description || "No description"}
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
      { id: makeId(), name: `${title.slice(0, -1)} ${items.length + 1}`, description: "", contracts: [] },
    ]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium">{title}</div>
        <Button size="sm" variant="outline" onClick={addItem}><Plus className="mr-1 h-4 w-4" /> Add</Button>
      </div>
      <div className="space-y-3">
        {items.length === 0 && <div className="text-sm text-muted-foreground">No {title.toLowerCase()} yet.</div>}
        {items.map((item) => (
          <Card key={item.id} className="rounded-2xl">
            <CardContent className="space-y-2 p-3">
              <Input value={item.name} onChange={(e) => updateItem(item.id, "name", e.target.value)} placeholder="Resource name" />
              <Textarea value={item.description} onChange={(e) => updateItem(item.id, "description", e.target.value)} placeholder="Resource description" className="min-h-[80px]" />
              <div className="flex justify-end">
                <Button size="sm" variant="ghost" onClick={() => removeItem(item.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
/*
function ResourceEdgePicker({ pendingConnection, nodes, onCancel, onConfirm }: any) {
  const sourceNode = pendingConnection ? nodes.find((node: any) => node.id === pendingConnection.source) : null;
  const targetNode = pendingConnection ? nodes.find((node: any) => node.id === pendingConnection.target) : null;

  const sourceResources = sourceNode?.data.outputs || [];
  const targetResources = targetNode?.data.inputs || [];

  const [sourceResourceId, setSourceResourceId] = useState("");
  const [targetResourceId, setTargetResourceId] = useState("");

  useEffect(() => {
    setSourceResourceId(sourceResources[0]?.id || "");
    setTargetResourceId(targetResources[0]?.id || "");
  }, [pendingConnection]);

  if (!pendingConnection || !sourceNode || !targetNode) return null;

  const selectedSource = sourceResources.find((r: ResourceModel) => r.id === sourceResourceId);
  const selectedTarget = targetResources.find((r: ResourceModel) => r.id === targetResourceId);
  const canCreate = !!selectedSource && !!selectedTarget;

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/30 p-4">
      <Card className="w-full max-w-xl rounded-3xl shadow-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg"><ArrowRightLeft className="h-5 w-5" /> Map resources for edge</CardTitle>
          <div className="text-sm text-muted-foreground">
            Choose which output from <span className="font-medium text-foreground">{sourceNode.data.label}</span> connects to which input on <span className="font-medium text-foreground">{targetNode.data.label}</span>.
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-sm font-medium">Source output</div>
              <select className="w-full rounded-xl border bg-background px-3 py-2 text-sm" value={sourceResourceId} onChange={(e) => setSourceResourceId(e.target.value)}>
                <option value="" disabled>Select output resource</option>
                {sourceResources.map((resource: ResourceModel) => (
                  <option key={resource.id} value={resource.id}>{resource.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <div className="text-sm font-medium">Target input</div>
              <select className="w-full rounded-xl border bg-background px-3 py-2 text-sm" value={targetResourceId} onChange={(e) => setTargetResourceId(e.target.value)}>
                <option value="" disabled>Select input resource</option>
                {targetResources.map((resource: ResourceModel) => (
                  <option key={resource.id} value={resource.id}>{resource.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="rounded-2xl border p-3 text-sm text-muted-foreground">
            {canCreate ? <span><span className="font-medium text-foreground">{selectedSource.name}</span> → <span className="font-medium text-foreground">{selectedTarget.name}</span></span> : <span>Select one source output and one target input to create the edge.</span>}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onCancel}>Cancel</Button>
            <Button disabled={!canCreate} onClick={() => onConfirm({ sourceResourceId: selectedSource.id, targetResourceId: selectedTarget.id, sourceResourceName: selectedSource.name, targetResourceName: selectedTarget.name })}>Create edge</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}*/

function EdgeInspector({
  edge,
  onChangeEdge,
  onDeleteEdge,
}: {
  edge: any;
  onChangeEdge: (edge: any) => void;
  onDeleteEdge: (edgeId: string) => void;
}) {
  if (!edge) return null;

  const patchData = (patch: any) =>
    onChangeEdge({
      ...edge,
      data: {
        ...edge.data,
        ...patch,
      },
    });

  return (
    <ScrollArea className="h-full">
      <div className="space-y-4 p-4">
        <Card className="rounded-2xl">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">Edge inspector</CardTitle>
                <div className="mt-1 text-sm text-muted-foreground">
                  Edit edge metadata and visibility.
                </div>
              </div>
              <Button variant="destructive" size="sm" onClick={() => onDeleteEdge(edge.id)}>
                <Trash2 className="mr-1 h-4 w-4" /> Delete
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="text-sm">
              <div className="font-medium">Mapping</div>
              <div className="text-muted-foreground">
                {edge.data.sourceResourceName} → {edge.data.targetResourceName}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-sm font-medium">Description</div>
              <Textarea
                value={edge.data.description || ""}
                onChange={(e) => patchData({ description: e.target.value })}
                className="min-h-[120px]"
                placeholder="Describe what this dependency/flow means..."
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </ScrollArea>
  );
}

function Inspector({ node, onChangeNode, onDeleteNode }: any) {
  if (!node) {
    return <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">Select a node to edit its resources and spaces.</div>;
  }

  const data = node.data;
  const patchData = (patch: any) => onChangeNode({ ...node, data: { ...data, ...patch } });
  const patchSpaces = (key: keyof NodeSpacesModel, value: string) => onChangeNode({ ...node, data: { ...data, spaces: { ...data.spaces, [key]: value } } });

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
              <Button variant="destructive" size="sm" onClick={() => onDeleteNode(node.id)}><Trash2 className="mr-1 h-4 w-4" /> Delete</Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input value={data.label} onChange={(e) => patchData({ label: e.target.value })} placeholder="Node title" />
            <Textarea value={data.description} onChange={(e) => patchData({ description: e.target.value })} placeholder="Node description" className="min-h-[100px]" />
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
                <div className="mb-2 flex items-center gap-2 text-sm font-medium"><FileText className="h-4 w-4" /> Requirements</div>
                <Textarea value={data.spaces.requirements} onChange={(e) => patchSpaces("requirements", e.target.value)} className="min-h-[180px]" />
              </TabsContent>
              <TabsContent value="tasks" className="mt-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-medium"><ListTodo className="h-4 w-4" /> Tasks</div>
                <Textarea value={data.spaces.tasks} onChange={(e) => patchSpaces("tasks", e.target.value)} className="min-h-[180px]" />
              </TabsContent>
              <TabsContent value="verification" className="mt-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="h-4 w-4" /> Verification</div>
                <Textarea value={data.spaces.verification} onChange={(e) => patchSpaces("verification", e.target.value)} className="min-h-[180px]" />
              </TabsContent>
              <TabsContent value="stateTransitions" className="mt-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-medium"><GitBranch className="h-4 w-4" /> State transitions</div>
                <Textarea value={data.spaces.stateTransitions} onChange={(e) => patchSpaces("stateTransitions", e.target.value)} className="min-h-[180px]" />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base"><Boxes className="h-4 w-4" /> Resources</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <ResourceListEditor title="Inputs" items={data.inputs} onChange={(inputs) => patchData({ inputs })} />
            <Separator />
            <ResourceListEditor title="Outputs" items={data.outputs} onChange={(outputs) => patchData({ outputs })} />
          </CardContent>
        </Card>
      </div>
    </ScrollArea>
  );
}

export default function Page() {
  const [graphId] = useState("main");
  const [graphName, setGraphName] = useState("Main graph");
  const [storageFolder, setStorageFolder] = useState("");
  const [savedGraphs, setSavedGraphs] = useState<GraphSummary[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  //const [pendingConnection, setPendingConnection] = useState<{ source: string; target: string } | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  const refreshGraphs = useCallback(async () => {
    const list = await graphRepository.listGraphs?.();
    setSavedGraphs(list || []);
  }, []);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      const folder = await graphRepository.getStorageFolder();
      const loaded = await graphRepository.loadGraph(graphId);
      const graph = loaded || createSeedGraph();

      if (!loaded) {
        await graphRepository.saveGraph(graph);
      }

      if (!mounted) return;

      const flow = graphModelToFlow(graph);
      setStorageFolder(folder);
      setGraphName(graph.name);
      setNodes(flow.nodes);
      setEdges(flow.edges);
      setSelectedNodeId(graph.nodes[0]?.id || null);
      setIsLoaded(true);
      await refreshGraphs();
    };

    load();
    return () => {
      mounted = false;
    };
  }, [graphId, refreshGraphs, setEdges, setNodes]);

  const selectedNode = useMemo(() => nodes.find((node) => node.id === selectedNodeId) || null, [nodes, selectedNodeId]);

  const selectedEdge = useMemo(
  () => edges.find((edge) => edge.id === selectedEdgeId) || null,
  [edges, selectedEdgeId]
  );

  const saveGraph = useCallback(async () => {
    setIsSaving(true);
    try {
      const graph = flowToGraphModel({ graphId, graphName, nodes, edges });
      await graphRepository.saveGraph(graph);
      await refreshGraphs();
    } finally {
      setIsSaving(false);
    }
  }, [edges, graphId, graphName, nodes, refreshGraphs]);

const onConnect = useCallback(
  (params: any) => {
    if (!params.source || !params.target || params.source === params.target) return;

    const sourceHandle = String(params.sourceHandle || "");
    const targetHandle = String(params.targetHandle || "");

    if (!sourceHandle.startsWith("out:") || !targetHandle.startsWith("in:")) return;

    const sourceResourceId = sourceHandle.replace(/^out:/, "");
    const targetResourceId = targetHandle.replace(/^in:/, "");

    const sourceNode = nodes.find((node) => node.id === params.source);
    const targetNode = nodes.find((node) => node.id === params.target);

    const sourceResource = sourceNode?.data.outputs?.find(
      (r: ResourceModel) => r.id === sourceResourceId
    );
    const targetResource = targetNode?.data.inputs?.find(
      (r: ResourceModel) => r.id === targetResourceId
    );

    if (!sourceResource || !targetResource) return;

    setEdges((eds) => {
      const edgeId = `e-${params.source}-${params.target}-${sourceResourceId}-${targetResourceId}`;
      if (eds.some((edge) => edge.id === edgeId)) return eds;

      return [
        ...eds,
        {
          id: edgeId,
          source: params.source,
          target: params.target,
          sourceHandle,
          targetHandle,
          markerEnd: { type: MarkerType.ArrowClosed },
          label: `${sourceResource.name} → ${targetResource.name}`,
          data: {
            sourceResourceId,
            targetResourceId,
            sourceResourceName: sourceResource.name,
            targetResourceName: targetResource.name,
            description: "",
            //bend: 0,
          },
        },
      ];
    });
  },
  [nodes, setEdges]
);


  const addNode = useCallback(() => {
    const model = createDefaultNodeModel(`Node ${nodes.length + 1}`, { x: 160 + nodes.length * 40, y: 120 + nodes.length * 30 });
    setNodes((nds) => [...nds, {
      id: model.id,
      type: "domainNode",
      position: model.position,
      data: {
        label: model.name,
        description: model.description,
        inputs: model.inputs,
        outputs: model.outputs,
        spaces: model.spaces,
      },
    }]);
    setSelectedNodeId(model.id);
  }, [nodes.length, setNodes]);

  const updateNode = useCallback((updatedNode: any) => {
    setNodes((nds) => nds.map((node) => (node.id === updatedNode.id ? updatedNode : node)));
  }, [setNodes]);

  const deleteNode = useCallback((id: string) => {
    setNodes((nds) => nds.filter((node) => node.id !== id));
    setEdges((eds) => eds.filter((edge) => edge.source !== id && edge.target !== id));
    setSelectedNodeId((current) => (current === id ? null : current));
  }, [setEdges, setNodes]);

  const updateEdge = useCallback((updatedEdge: any) => {
  setEdges((eds) => eds.map((edge) => (edge.id === updatedEdge.id ? updatedEdge : edge)));
}, [setEdges]);

  const deleteEdge = useCallback((id: string) => {
  setEdges((eds) => eds.filter((edge) => edge.id !== id));
  setSelectedEdgeId((current) => (current === id ? null : current));
}, [setEdges]);

  if (!isLoaded) {
    return <div className="flex h-screen items-center justify-center bg-slate-50"><div className="text-sm text-muted-foreground">Loading graph...</div></div>;
  }

  return (
    <div className="h-screen w-full bg-slate-50 p-4">
      <div className="mb-4 grid grid-cols-12 gap-4">
        <Card className="col-span-8 rounded-3xl border shadow-sm">
          <CardContent className="flex items-center justify-between gap-4 p-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-medium"><FolderOpen className="h-4 w-4" /> Storage folder</div>
              <div className="mt-1 text-xs text-muted-foreground break-all">{storageFolder}</div>
            </div>
            <div className="text-right text-sm text-muted-foreground">{savedGraphs.length} saved graph file(s)</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid h-[calc(100%-88px)] grid-cols-12 gap-4">
        <Card className="col-span-8 rounded-3xl border shadow-sm">
          <CardHeader className="border-b pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <Input value={graphName} onChange={(e) => setGraphName(e.target.value)} className="max-w-sm text-base font-semibold" placeholder="Graph name" />
                <div className="mt-1 text-sm text-muted-foreground">Desktop graph editor with local JSON file persistence.</div>
              </div>
              <div className="flex gap-2">
                <Button onClick={addNode} className="rounded-2xl"><Plus className="mr-1 h-4 w-4" /> Add node</Button>
                <Button onClick={saveGraph} variant="outline" className="rounded-2xl" disabled={isSaving}><Save className="mr-1 h-4 w-4" /> {isSaving ? "Saving..." : "Save"}</Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="relative h-[calc(100%-88px)] p-0">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeClick={(_, node) => {
                setSelectedNodeId(node.id);
                setSelectedEdgeId(null);
              }}
              onEdgeClick={(_, edge) => {
                setSelectedEdgeId(edge.id);
                setSelectedNodeId(null);
              }}
              fitView
            >
              <Background />
              <MiniMap />
              <Controls />
            </ReactFlow>
          </CardContent>
        </Card>

        <Card className="col-span-4 rounded-3xl border shadow-sm">
          <CardHeader className="border-b pb-4"><CardTitle className="text-xl">Inspector</CardTitle></CardHeader>
          <CardContent className="h-[calc(100%-88px)] p-0">
            {selectedEdge ? (
              <EdgeInspector
                edge={selectedEdge}
                onChangeEdge={updateEdge}
                onDeleteEdge={deleteEdge}
              />
            ) : (
              <Inspector
                node={selectedNode}
                onChangeNode={updateNode}
                onDeleteNode={deleteNode}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}