import type { ModuleModel } from "./module-model";

export type NodeViewModel = {
  position: { x: number; y: number };
};

export type ViewportModel = { x: number; y: number; zoom: number };

// No per-edge view properties yet. Add them here (for example a `bend` control
// point) when you introduce custom edge routing.
export type EdgeViewModel = Record<string, never>;

export type GraphViewModel = {
  /** Id of the module whose implementation graph this view describes. */
  graphId: string;
  nodeViews: Record<string, NodeViewModel>;
  edgeViews: Record<string, EdgeViewModel>;
  /** Restored on return, so drilling out and back does not lose your place. */
  viewport?: ViewportModel;
  updatedAt: string;
};

export interface GraphViewRepository {
  loadView(graphId: string): Promise<GraphViewModel | null>;
  saveView(view: GraphViewModel): Promise<void>;
  deleteView(graphId: string): Promise<void>;
}

export function emptyGraphView(graphId: string): GraphViewModel {
  return {
    graphId,
    nodeViews: {},
    edgeViews: {},
    updatedAt: new Date().toISOString(),
  };
}

export function defaultNodePosition(index: number) {
  return { x: 80 + index * 340, y: 120 + index * 100 };
}

/**
 * The module and its view are persisted separately, so they can drift. This
 * gives every node a position, drops entries for nodes and edges that no longer
 * exist, and returns the original reference when nothing had to change so
 * callers can keep using the view as a dependency.
 */
export function reconcileView(module: ModuleModel, view: GraphViewModel): GraphViewModel {
  const nodeViews: Record<string, NodeViewModel> = {};
  module.nodes.forEach((node, index) => {
    nodeViews[node.id] = view.nodeViews[node.id] ?? { position: defaultNodePosition(index) };
  });

  const edgeViews: Record<string, EdgeViewModel> = {};
  for (const edge of module.edges) {
    const existing = view.edgeViews[edge.id];
    if (existing) edgeViews[edge.id] = existing;
  }

  const unchanged =
    view.graphId === module.id &&
    module.nodes.every((node) => view.nodeViews[node.id]) &&
    Object.keys(nodeViews).length === Object.keys(view.nodeViews).length &&
    Object.keys(edgeViews).length === Object.keys(view.edgeViews).length;

  if (unchanged) return view;

  return { ...view, graphId: module.id, nodeViews, edgeViews };
}

export function createDefaultGraphView(module: ModuleModel): GraphViewModel {
  return reconcileView(module, emptyGraphView(module.id));
}
