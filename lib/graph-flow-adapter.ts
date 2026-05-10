import { MarkerType, type Edge, type Node } from "@xyflow/react";
import type { GraphModel } from "./graph-model";
import type { GraphViewModel } from "./graph-view-model";
import { getEdgeDisplay } from "./graph-selectors";

export function graphToFlow(graph: GraphModel, view: GraphViewModel) {
  const nodes: Node[] = graph.nodes.map((node) => ({
    id: node.id,
    type: "domainNode",
    position: view.nodeViews[node.id]?.position ?? { x: 0, y: 0 },
    data: {
      node,
    },
  }));

  const edges: Edge[] = graph.edges.map((edge) => {
    const display = getEdgeDisplay(graph, edge);

    return {
      id: edge.id,
      source: edge.sourceNodeId,
      target: edge.targetNodeId,
      sourceHandle: `out:${edge.sourceResourceId}`,
      targetHandle: `in:${edge.targetResourceId}`,
      markerEnd: { type: MarkerType.ArrowClosed },
      label: display.label,
      data: {
        edge,
        display,
        view: view.edgeViews[edge.id] ?? {},
      },
    };
  });

  return { nodes, edges };
}
