import {
  SCHEMA_VERSION,
  createDefaultNodeModel,
  type EdgeModel,
  type ModuleModel,
  type NodeModel,
  type ResourceModel,
} from "../module-model";

export function resource(id: string, name = id): ResourceModel {
  return { id, name, description: "", contracts: [] };
}

export function node(
  id: string,
  options: { inputs?: ResourceModel[]; outputs?: ResourceModel[]; name?: string } = {}
): NodeModel {
  return {
    ...createDefaultNodeModel(options.name ?? id),
    id,
    inputs: options.inputs ?? [],
    outputs: options.outputs ?? [],
  };
}

export function edge(
  id: string,
  sourceNodeId: string,
  sourceResourceId: string,
  targetNodeId: string,
  targetResourceId: string
): EdgeModel {
  return {
    id,
    sourceNodeId,
    targetNodeId,
    sourceResourceId,
    targetResourceId,
    description: "",
  };
}

/** A module with the given implementation nodes and no signature. */
export function moduleWith(id: string, nodes: NodeModel[], edges: EdgeModel[] = []): ModuleModel {
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    name: id,
    inputs: [],
    outputs: [],
    updatedAt: "2024-01-01T00:00:00.000Z",
    nodes,
    edges,
  };
}

/** Binds a node to a module with an empty port mapping. */
export function bind(target: NodeModel, moduleId: string): NodeModel {
  return { ...target, binding: { moduleId, inputs: {}, outputs: {} } };
}

/** A module whose implementation is two nodes joined by one resource edge. */
export function connectedModule(): ModuleModel {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: "test",
    name: "Test module",
    inputs: [],
    outputs: [],
    updatedAt: "2024-01-01T00:00:00.000Z",
    nodes: [
      node("a", { outputs: [resource("out1", "Spec")] }),
      node("b", { inputs: [resource("in1", "Spec")] }),
    ],
    edges: [edge("e1", "a", "out1", "b", "in1")],
  };
}
