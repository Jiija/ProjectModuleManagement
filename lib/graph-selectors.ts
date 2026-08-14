import type { EdgeModel, ModuleModel, ResourceModel } from "./module-model";

export function findNode(module: ModuleModel, nodeId: string) {
  return module.nodes.find((node) => node.id === nodeId) ?? null;
}

export function findEdge(module: ModuleModel, edgeId: string) {
  return module.edges.find((edge) => edge.id === edgeId) ?? null;
}

export function findInputResource(
  module: ModuleModel,
  nodeId: string,
  resourceId: string
): ResourceModel | null {
  return findNode(module, nodeId)?.inputs.find((resource) => resource.id === resourceId) ?? null;
}

export function findOutputResource(
  module: ModuleModel,
  nodeId: string,
  resourceId: string
): ResourceModel | null {
  return findNode(module, nodeId)?.outputs.find((resource) => resource.id === resourceId) ?? null;
}

export type EdgeDisplay = {
  sourceNodeName: string;
  targetNodeName: string;
  sourceResourceName: string;
  targetResourceName: string;
  isResolved: boolean;
  label: string;
  detailedLabel: string;
};

const nameOr = (name: string | undefined, fallback: string) =>
  name && name.trim().length > 0 ? name : fallback;

export function getEdgeDisplay(module: ModuleModel, edge: EdgeModel): EdgeDisplay {
  const sourceNode = findNode(module, edge.sourceNodeId);
  const targetNode = findNode(module, edge.targetNodeId);
  const sourceResource = findOutputResource(module, edge.sourceNodeId, edge.sourceResourceId);
  const targetResource = findInputResource(module, edge.targetNodeId, edge.targetResourceId);

  const sourceNodeName = nameOr(sourceNode?.name, "Unknown node");
  const targetNodeName = nameOr(targetNode?.name, "Unknown node");
  const sourceResourceName = nameOr(sourceResource?.name, "Unknown output");
  const targetResourceName = nameOr(targetResource?.name, "Unknown input");

  return {
    sourceNodeName,
    targetNodeName,
    sourceResourceName,
    targetResourceName,
    isResolved: Boolean(sourceNode && targetNode && sourceResource && targetResource),
    label: `${sourceResourceName} → ${targetResourceName}`,
    detailedLabel: `${sourceNodeName} · ${sourceResourceName} → ${targetNodeName} · ${targetResourceName}`,
  };
}
