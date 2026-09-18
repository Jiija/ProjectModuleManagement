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
  type Viewport,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { DomainNode } from "@/components/graph/domain-node";
import { ValidationOverlay } from "@/components/graph/validation-overlay";
import { graphToFlow, mergeFlowEdges, mergeFlowNodes } from "@/lib/graph-flow-adapter";
import { useGraphStore } from "@/lib/graph-store";
import type { GraphViewModel } from "@/lib/graph-view-model";
import { getInvalidEdgeIds, type ValidationIssue } from "@/lib/graph-validation";
import type { ModuleModel } from "@/lib/module-model";

const nodeTypes = { domainNode: DomainNode };

/**
 * The implementation graph. Mount this keyed by module id: React Flow keeps
 * transient state of its own, and the stored viewport is only read on mount.
 */
export function GraphCanvas({
  module: current,
  view,
  issues,
}: {
  module: ModuleModel;
  view: GraphViewModel;
  issues: ValidationIssue[];
}) {
  const selectedNodeId = useGraphStore((state) => state.selectedNodeId);
  const selectedEdgeId = useGraphStore((state) => state.selectedEdgeId);

  const selectNode = useGraphStore((state) => state.selectNode);
  const selectEdge = useGraphStore((state) => state.selectEdge);
  const connectFromHandles = useGraphStore((state) => state.connectFromHandles);
  const updateNodePosition = useGraphStore((state) => state.updateNodePosition);
  const updateViewport = useGraphStore((state) => state.updateViewport);
  const deleteNode = useGraphStore((state) => state.deleteNode);
  const deleteEdge = useGraphStore((state) => state.deleteEdge);
  const drillIntoNode = useGraphStore((state) => state.drillIntoNode);

  const invalidEdgeIds = useMemo(() => getInvalidEdgeIds(issues), [issues]);

  const [flowNodes, setFlowNodes] = useState<Node[]>([]);
  const [flowEdges, setFlowEdges] = useState<Edge[]>([]);

  /* eslint-disable react-hooks/set-state-in-effect --
     React Flow is a controlled component that owns transient node state such as
     measurements and in-flight drags, so the store has to be mirrored into it
     rather than derived during render. The merges below keep object identity
     for untouched nodes so this stays cheap. */
  useEffect(() => {
    const next = graphToFlow(
      current,
      view,
      { nodeId: selectedNodeId, edgeId: selectedEdgeId },
      invalidEdgeIds,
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
          previous,
        ),
      );

      for (const change of changes) {
        if (change.type === "remove") deleteNode(change.id);
      }
    },
    [deleteNode],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      setFlowEdges((previous) =>
        applyEdgeChanges(
          changes.filter((change) => change.type !== "select"),
          previous,
        ),
      );

      for (const change of changes) {
        if (change.type === "remove") deleteEdge(change.id);
      }
    },
    [deleteEdge],
  );

  const onNodeDragStop = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      updateNodePosition(node.id, node.position);
    },
    [updateNodePosition],
  );

  const onMoveEnd = useCallback(
    (_event: unknown, viewport: Viewport) => updateViewport(viewport),
    [updateViewport],
  );

  const onConnect = useCallback(
    (connection: Connection) => connectFromHandles(connection),
    [connectFromHandles],
  );

  return (
    <>
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeDragStop={onNodeDragStop}
        onMoveEnd={onMoveEnd}
        onNodeClick={(_, node) => selectNode(node.id)}
        onNodeDoubleClick={(_, node) => void drillIntoNode(node.id)}
        onEdgeClick={(_, edge) => selectEdge(edge.id)}
        onPaneClick={() => selectNode(null)}
        deleteKeyCode={null}
        defaultViewport={view.viewport}
        fitView={!view.viewport}
      >
        <Background />
        <MiniMap />
        <Controls />
      </ReactFlow>
      <ValidationOverlay issues={issues} />
    </>
  );
}
