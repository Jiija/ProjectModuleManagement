import type { EdgeModel, GraphModel, ResourceModel } from "./graph-model";

export function findNode(graph: GraphModel, nodeId: string) {
  return graph.nodes.find((node) => node.id === nodeId) ?? null;
}

export function findInputResource(
  graph: GraphModel,
  nodeId: string,
  resourceId: string
): ResourceModel | null {
  return findNode(graph, nodeId)?.inputs.find((resource) => resource.id === resourceId) ?? null;
}

export function findOutputResource(
  graph: GraphModel,
  nodeId: string,
  resourceId: string
): ResourceModel | null {
  return findNode(graph, nodeId)?.outputs.find((resource) => resource.id === resourceId) ?? null;
}

export function getEdgeDisplay(graph: GraphModel, edge: EdgeModel) {
  const sourceResource = findOutputResource(graph, edge.sourceNodeId, edge.sourceResourceId);
  const targetResource = findInputResource(graph, edge.targetNodeId, edge.targetResourceId);

  const sourceResourceName = sourceResource?.name ?? "Unknown output";
  const targetResourceName = targetResource?.name ?? "Unknown input";

  return {
    sourceResourceName,
    targetResourceName,
    label: `${sourceResourceName} → ${targetResourceName}`,
  };
}
