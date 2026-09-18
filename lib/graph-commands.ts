import {
  isBoundaryNode,
  type EdgeModel,
  type ModuleModel,
  type NodeModel,
  type ResourceModel,
} from "./module-model";
import type { GraphViewModel } from "./graph-view-model";

// These are pure transformations over a module's implementation graph:
// `updatedAt` means "last persisted" and is stamped by the repository on save,
// not by the editing commands.

export function updateModuleName(module: ModuleModel, name: string): ModuleModel {
  return { ...module, name };
}

/**
 * Replaces one side of the module's signature. The boundary nodes that mirror it
 * are brought back in line by `reconcileBoundary` in the commit seam, which is
 * also what prunes edges to resources this call removed.
 */
export function setModuleResources(
  module: ModuleModel,
  direction: "inputs" | "outputs",
  resources: ResourceModel[]
): ModuleModel {
  return { ...module, [direction]: resources };
}

const isBoundary = (module: ModuleModel, nodeId: string) => {
  const node = module.nodes.find((candidate) => candidate.id === nodeId);
  return node ? isBoundaryNode(node) : false;
};

export function addNodeToGraph(module: ModuleModel, node: NodeModel): ModuleModel {
  return { ...module, nodes: [...module.nodes, node] };
}

export function updateNodeInGraph(module: ModuleModel, updatedNode: NodeModel): ModuleModel {
  return {
    ...module,
    nodes: module.nodes.map((node) => (node.id === updatedNode.id ? updatedNode : node)),
  };
}

export function deleteNodeFromGraph(module: ModuleModel, nodeId: string): ModuleModel {
  // Boundary nodes exist because the signature says so, so the signature editor
  // is the only thing that can remove them.
  if (isBoundary(module, nodeId)) return module;

  return {
    ...module,
    nodes: module.nodes.filter((node) => node.id !== nodeId),
    edges: module.edges.filter(
      (edge) => edge.sourceNodeId !== nodeId && edge.targetNodeId !== nodeId
    ),
  };
}

/**
 * Replaces a node's inputs or outputs and drops any edge that pointed at a
 * resource which no longer exists, so deleting a resource cannot orphan edges.
 */
export function setNodeResources(
  module: ModuleModel,
  nodeId: string,
  direction: "inputs" | "outputs",
  resources: ResourceModel[]
): ModuleModel {
  // A boundary node's ports are a mirror, so they change at their source.
  if (isBoundary(module, nodeId)) return module;

  const kept = new Set(resources.map((resource) => resource.id));

  const isDangling = (edge: EdgeModel) =>
    direction === "outputs"
      ? edge.sourceNodeId === nodeId && !kept.has(edge.sourceResourceId)
      : edge.targetNodeId === nodeId && !kept.has(edge.targetResourceId);

  return {
    ...module,
    nodes: module.nodes.map((node) =>
      node.id === nodeId ? { ...node, [direction]: resources } : node
    ),
    edges: module.edges.filter((edge) => !isDangling(edge)),
  };
}

export function connectResources(
  module: ModuleModel,
  params: {
    id: string;
    sourceNodeId: string;
    targetNodeId: string;
    sourceResourceId: string;
    targetResourceId: string;
  }
): ModuleModel {
  const alreadyExists = module.edges.some(
    (edge) =>
      edge.sourceNodeId === params.sourceNodeId &&
      edge.targetNodeId === params.targetNodeId &&
      edge.sourceResourceId === params.sourceResourceId &&
      edge.targetResourceId === params.targetResourceId
  );

  if (alreadyExists) return module;

  const edge: EdgeModel = { ...params, description: "" };

  return { ...module, edges: [...module.edges, edge] };
}

export function deleteEdgeFromGraph(module: ModuleModel, edgeId: string): ModuleModel {
  return { ...module, edges: module.edges.filter((edge) => edge.id !== edgeId) };
}

export function updateEdgeDescription(
  module: ModuleModel,
  edgeId: string,
  description: string
): ModuleModel {
  return {
    ...module,
    edges: module.edges.map((edge) => (edge.id === edgeId ? { ...edge, description } : edge)),
  };
}

export function updateNodePositionInView(
  view: GraphViewModel,
  nodeId: string,
  position: { x: number; y: number }
): GraphViewModel {
  return {
    ...view,
    nodeViews: {
      ...view.nodeViews,
      [nodeId]: { ...view.nodeViews[nodeId], position },
    },
  };
}
