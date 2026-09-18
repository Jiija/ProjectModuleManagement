"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  applyNodeChanges,
  applyEdgeChanges,
  type Connection,
  type EdgeChange,
  type NodeChange,
  type Node,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FolderOpen, Plus, Redo2, Save, Undo2 } from "lucide-react";

import { DomainNode } from "@/components/graph/domain-node";
import { EdgeInspector } from "@/components/graph/edge-inspector";
import { ErrorBanner } from "@/components/graph/error-banner";
import { ModulePicker } from "@/components/graph/module-picker";
import { NodeInspector } from "@/components/graph/node-inspector";
import { SaveStatus } from "@/components/graph/save-status";
import { ValidationOverlay } from "@/components/graph/validation-overlay";
import { graphToFlow, mergeFlowEdges, mergeFlowNodes } from "@/lib/graph-flow-adapter";
import { closureOf, useGraphStore } from "@/lib/graph-store";
import { getInvalidEdgeIds, validateModule } from "@/lib/graph-validation";
import { useAutosave } from "@/lib/use-autosave";
import { useDraft } from "@/lib/use-draft";
import { useGraphShortcuts } from "@/lib/use-graph-shortcuts";

const nodeTypes = { domainNode: DomainNode };

function ModuleNameInput({ name, onCommit }: { name: string; onCommit: (next: string) => void }) {
  const [draft, setDraft] = useDraft(name, onCommit);

  return (
    <Input
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      className="max-w-sm text-base font-semibold"
      placeholder="Module name"
    />
  );
}

export default function Page() {
  const current = useGraphStore((state) => state.module);
  const library = useGraphStore((state) => state.library);
  const view = useGraphStore((state) => state.view);
  const storageFolder = useGraphStore((state) => state.storageFolder);
  const canRevealStorageFolder = useGraphStore((state) => state.canRevealStorageFolder);
  const isLoaded = useGraphStore((state) => state.isLoaded);
  const isSaving = useGraphStore((state) => state.isSaving);
  const selectedNodeId = useGraphStore((state) => state.selectedNodeId);
  const selectedEdgeId = useGraphStore((state) => state.selectedEdgeId);
  const canUndo = useGraphStore((state) => state.past.length > 0);
  const canRedo = useGraphStore((state) => state.future.length > 0);

  const initialize = useGraphStore((state) => state.initialize);
  const saveModule = useGraphStore((state) => state.saveModule);
  const revealStorageFolder = useGraphStore((state) => state.revealStorageFolder);
  const setModuleName = useGraphStore((state) => state.setModuleName);
  const addNode = useGraphStore((state) => state.addNode);
  const selectNode = useGraphStore((state) => state.selectNode);
  const selectEdge = useGraphStore((state) => state.selectEdge);
  const connectFromHandles = useGraphStore((state) => state.connectFromHandles);
  const updateNodePosition = useGraphStore((state) => state.updateNodePosition);
  const deleteNode = useGraphStore((state) => state.deleteNode);
  const deleteEdge = useGraphStore((state) => state.deleteEdge);
  const undo = useGraphStore((state) => state.undo);
  const redo = useGraphStore((state) => state.redo);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useAutosave();
  useGraphShortcuts();

  const selectedNode = useMemo(
    () => current?.nodes.find((node) => node.id === selectedNodeId) ?? null,
    [current, selectedNodeId]
  );

  const selectedEdge = useMemo(
    () => current?.edges.find((edge) => edge.id === selectedEdgeId) ?? null,
    [current, selectedEdgeId]
  );

  const issues = useMemo(
    () => (current ? validateModule(current, closureOf({ library, module: current })) : []),
    [current, library]
  );
  const invalidEdgeIds = useMemo(() => getInvalidEdgeIds(issues), [issues]);

  const [flowNodes, setFlowNodes] = useState<Node[]>([]);
  const [flowEdges, setFlowEdges] = useState<Edge[]>([]);

  /* eslint-disable react-hooks/set-state-in-effect --
     React Flow is a controlled component that owns transient node state such as
     measurements and in-flight drags, so the store has to be mirrored into it
     rather than derived during render. The merges below keep object identity
     for untouched nodes so this stays cheap. */
  useEffect(() => {
    if (!current || !view) {
      setFlowNodes([]);
      setFlowEdges([]);
      return;
    }

    const next = graphToFlow(
      current,
      view,
      { nodeId: selectedNodeId, edgeId: selectedEdgeId },
      invalidEdgeIds
    );

    setFlowNodes((previous) => mergeFlowNodes(previous, next.nodes));
    setFlowEdges((previous) => mergeFlowEdges(previous, next.edges));
  }, [current, view, selectedNodeId, selectedEdgeId, invalidEdgeIds]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Selection lives in the store, so React Flow's own select changes are dropped.
  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      setFlowNodes((previous) =>
        applyNodeChanges(
          changes.filter((change) => change.type !== "select"),
          previous
        )
      );

      for (const change of changes) {
        if (change.type === "remove") deleteNode(change.id);
      }
    },
    [deleteNode]
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      setFlowEdges((previous) =>
        applyEdgeChanges(
          changes.filter((change) => change.type !== "select"),
          previous
        )
      );

      for (const change of changes) {
        if (change.type === "remove") deleteEdge(change.id);
      }
    },
    [deleteEdge]
  );

  const onNodeDragStop = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      updateNodePosition(node.id, node.position);
    },
    [updateNodePosition]
  );

  const onConnect = useCallback(
    (connection: Connection) => connectFromHandles(connection),
    [connectFromHandles]
  );

  if (!isLoaded || !current || !view) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-slate-50">
        <div className="text-sm text-muted-foreground">Loading module...</div>
        <div className="w-[420px]">
          <ErrorBanner />
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-full bg-slate-50 p-4">
      <ErrorBanner />

      <div className="mb-4 grid grid-cols-12 gap-4">
        <Card className="col-span-12 rounded-3xl border shadow-sm">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-medium">
                <FolderOpen className="h-4 w-4" /> Storage folder
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="break-all text-xs text-muted-foreground">{storageFolder}</span>
                {canRevealStorageFolder && (
                  <Button
                    variant="link"
                    size="xs"
                    className="h-auto p-0 text-xs"
                    onClick={() => void revealStorageFolder()}
                  >
                    Reveal
                  </Button>
                )}
              </div>
            </div>
            <ModulePicker />
          </CardContent>
        </Card>
      </div>

      <div className="grid h-[calc(100%-136px)] grid-cols-12 gap-4">
        <Card className="col-span-8 rounded-3xl border shadow-sm">
          <CardHeader className="border-b pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <ModuleNameInput name={current.name} onCommit={setModuleName} />
                <div className="mt-1 text-sm text-muted-foreground">
                  The graph below is this module&apos;s implementation. Each node is a usage that
                  can bind to another module.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <SaveStatus />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={undo}
                  disabled={!canUndo}
                  title="Undo (Ctrl+Z)"
                >
                  <Undo2 className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={redo}
                  disabled={!canRedo}
                  title="Redo (Ctrl+Shift+Z)"
                >
                  <Redo2 className="h-4 w-4" />
                </Button>
                <Button onClick={addNode} className="rounded-2xl">
                  <Plus className="mr-1 h-4 w-4" /> Add node
                </Button>
                <Button
                  onClick={() => void saveModule()}
                  variant="outline"
                  className="rounded-2xl"
                  disabled={isSaving}
                  title="Save (Ctrl+S)"
                >
                  <Save className="mr-1 h-4 w-4" /> Save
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
              onPaneClick={() => selectNode(null)}
              deleteKeyCode={null}
              fitView
            >
              <Background />
              <MiniMap />
              <Controls />
            </ReactFlow>
            <ValidationOverlay issues={issues} />
          </CardContent>
        </Card>

        <Card className="col-span-4 rounded-3xl border shadow-sm">
          <CardHeader className="border-b pb-4">
            <CardTitle className="text-xl">Inspector</CardTitle>
          </CardHeader>
          <CardContent className="h-[calc(100%-88px)] p-0">
            {selectedEdge ? (
              <EdgeInspector key={selectedEdge.id} edge={selectedEdge} />
            ) : (
              <NodeInspector key={selectedNode?.id ?? "none"} node={selectedNode} />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
