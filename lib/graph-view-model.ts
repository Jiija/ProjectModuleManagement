import type { GraphModel } from "./graph-model";

export type NodeViewModel = {
  position: { x: number; y: number };
};

export type EdgeViewModel = {
  // Add later when you introduce custom edge routing.
  // bend?: number;
};

export type GraphViewModel = {
  graphId: string;
  nodeViews: Record<string, NodeViewModel>;
  edgeViews: Record<string, EdgeViewModel>;
  updatedAt: string;
};

export interface GraphViewRepository {
  loadView(graphId: string): Promise<GraphViewModel | null>;
  saveView(view: GraphViewModel): Promise<void>;
  deleteView?(graphId: string): Promise<void>;
}

export function createDefaultGraphView(graph: GraphModel): GraphViewModel {
  const nodeViews: Record<string, NodeViewModel> = {};

  graph.nodes.forEach((node, index) => {
    nodeViews[node.id] = {
      position: {
        x: 80 + index * 340,
        y: 120 + index * 100,
      },
    };
  });

  return {
    graphId: graph.id,
    nodeViews,
    edgeViews: {},
    updatedAt: new Date().toISOString(),
  };
}
