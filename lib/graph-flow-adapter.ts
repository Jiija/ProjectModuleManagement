import { MarkerType, type Edge, type Node } from "@xyflow/react";
import type { ModuleModel, NodeModel } from "./module-model";
import type { GraphViewModel } from "./graph-view-model";
import { getEdgeDisplay } from "./graph-selectors";

export type DomainNodeData = { node: NodeModel };

export type FlowSelection = {
  nodeId: string | null;
  edgeId: string | null;
};

export function graphToFlow(
  module: ModuleModel,
  view: GraphViewModel,
  selection: FlowSelection,
  invalidEdgeIds: ReadonlySet<string> = new Set()
) {
  const nodes: Node[] = module.nodes.map((node) => ({
    id: node.id,
    type: "domainNode",
    position: view.nodeViews[node.id]?.position ?? { x: 0, y: 0 },
    selected: node.id === selection.nodeId,
    data: { node } satisfies DomainNodeData,
  }));

  const edges: Edge[] = module.edges.map((edge) => {
    const display = getEdgeDisplay(module, edge);
    const isInvalid = invalidEdgeIds.has(edge.id);

    return {
      id: edge.id,
      source: edge.sourceNodeId,
      target: edge.targetNodeId,
      sourceHandle: `out:${edge.sourceResourceId}`,
      targetHandle: `in:${edge.targetResourceId}`,
      selected: edge.id === selection.edgeId,
      markerEnd: { type: MarkerType.ArrowClosed },
      label: display.label,
      style: isInvalid ? { stroke: "var(--destructive)", strokeDasharray: "6 4" } : undefined,
      data: {
        edge,
        display,
        view: view.edgeViews[edge.id] ?? {},
      },
    };
  });

  return { nodes, edges };
}

/**
 * Editing one node produces a new graph but leaves every other node
 * referentially identical, so reusing the previous flow objects keeps
 * memoized node components from re-rendering on every keystroke.
 */
export function mergeFlowNodes(current: Node[], next: Node[]): Node[] {
  if (current.length === 0) return next;
  const byId = new Map(current.map((node) => [node.id, node]));

  return next.map((node) => {
    const previous = byId.get(node.id);
    if (
      previous &&
      previous.selected === node.selected &&
      previous.position.x === node.position.x &&
      previous.position.y === node.position.y &&
      (previous.data as DomainNodeData).node === (node.data as DomainNodeData).node
    ) {
      return previous;
    }
    return node;
  });
}

export function mergeFlowEdges(current: Edge[], next: Edge[]): Edge[] {
  if (current.length === 0) return next;
  const byId = new Map(current.map((edge) => [edge.id, edge]));

  return next.map((edge) => {
    const previous = byId.get(edge.id);
    if (
      previous &&
      previous.selected === edge.selected &&
      previous.label === edge.label &&
      previous.sourceHandle === edge.sourceHandle &&
      previous.targetHandle === edge.targetHandle &&
      previous.style === edge.style &&
      (previous.data as { edge: unknown }).edge === (edge.data as { edge: unknown }).edge
    ) {
      return previous;
    }
    return edge;
  });
}
