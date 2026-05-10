import type { EdgeModel, GraphModel, NodeModel, ResourceModel } from "./graph-model";
import type { GraphViewModel } from "./graph-view-model";

export function updateGraphName(graph: GraphModel, name: string): GraphModel {
  return {
    ...graph,
    name,
    updatedAt: new Date().toISOString(),
  };
}

export function addNodeToGraph(graph: GraphModel, node: NodeModel): GraphModel {
  return {
    ...graph,
    nodes: [...graph.nodes, node],
    updatedAt: new Date().toISOString(),
  };
}

export function updateNodeInGraph(graph: GraphModel, updatedNode: NodeModel): GraphModel {
  return {
    ...graph,
    nodes: graph.nodes.map((node) => (node.id === updatedNode.id ? updatedNode : node)),
    updatedAt: new Date().toISOString(),
  };
}

export function deleteNodeFromGraph(graph: GraphModel, nodeId: string): GraphModel {
  return {
    ...graph,
    nodes: graph.nodes.filter((node) => node.id !== nodeId),
    edges: graph.edges.filter((edge) => edge.sourceNodeId !== nodeId && edge.targetNodeId !== nodeId),
    updatedAt: new Date().toISOString(),
  };
}

export function connectResources(
  graph: GraphModel,
  params: {
    id: string;
    sourceNodeId: string;
    targetNodeId: string;
    sourceResourceId: string;
    targetResourceId: string;
  }
): GraphModel {
  const alreadyExists = graph.edges.some(
    (edge) =>
      edge.sourceNodeId === params.sourceNodeId &&
      edge.targetNodeId === params.targetNodeId &&
      edge.sourceResourceId === params.sourceResourceId &&
      edge.targetResourceId === params.targetResourceId
  );

  if (alreadyExists) return graph;

  const edge: EdgeModel = {
    ...params,
    description: "",
  };

  return {
    ...graph,
    edges: [...graph.edges, edge],
    updatedAt: new Date().toISOString(),
  };
}

export function deleteEdgeFromGraph(graph: GraphModel, edgeId: string): GraphModel {
  return {
    ...graph,
    edges: graph.edges.filter((edge) => edge.id !== edgeId),
    updatedAt: new Date().toISOString(),
  };
}

export function updateEdgeDescription(
  graph: GraphModel,
  edgeId: string,
  description: string
): GraphModel {
  return {
    ...graph,
    edges: graph.edges.map((edge) =>
      edge.id === edgeId ? { ...edge, description } : edge
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function updateResourceList(
  graph: GraphModel,
  nodeId: string,
  direction: "inputs" | "outputs",
  resources: ResourceModel[]
): GraphModel {
  return {
    ...graph,
    nodes: graph.nodes.map((node) =>
      node.id === nodeId ? { ...node, [direction]: resources } : node
    ),
    updatedAt: new Date().toISOString(),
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
      [nodeId]: {
        ...view.nodeViews[nodeId],
        position,
      },
    },
    updatedAt: new Date().toISOString(),
  };
}

export function removeNodeFromView(view: GraphViewModel, nodeId: string): GraphViewModel {
  const { [nodeId]: _removed, ...nodeViews } = view.nodeViews;

  return {
    ...view,
    nodeViews,
    updatedAt: new Date().toISOString(),
  };
}

export function removeEdgeFromView(view: GraphViewModel, edgeId: string): GraphViewModel {
  const { [edgeId]: _removed, ...edgeViews } = view.edgeViews;

  return {
    ...view,
    edgeViews,
    updatedAt: new Date().toISOString(),
  };
}
