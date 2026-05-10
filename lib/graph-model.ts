export type ContractModel = {
  id: string;
  description: string;
};

export type ResourceModel = {
  id: string;
  name: string;
  description: string;
  contracts: ContractModel[];
};

export type NodeSpacesModel = {
  requirements: string;
  tasks: string;
  verification: string;
  stateTransitions: string;
};

export type NodeModel = {
  id: string;
  name: string;
  description: string;
  inputs: ResourceModel[];
  outputs: ResourceModel[];
  spaces: NodeSpacesModel;
  internalGraphId?: string | null;
};

export type EdgeModel = {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  sourceResourceId: string;
  targetResourceId: string;
  description: string;
};

export type GraphModel = {
  id: string;
  name: string;
  nodes: NodeModel[];
  edges: EdgeModel[];
  updatedAt: string;
};

export type GraphSummary = {
  id: string;
  name: string;
  updatedAt: string;
};

export interface GraphRepository {
  loadGraph(graphId: string): Promise<GraphModel | null>;
  saveGraph(graph: GraphModel): Promise<void>;
  listGraphs?(): Promise<GraphSummary[]>;
  deleteGraph?(graphId: string): Promise<void>;
}

export const makeId = () => Math.random().toString(36).slice(2, 9);

export function createDefaultSpaces(): NodeSpacesModel {
  return {
    requirements: "",
    tasks: "",
    verification: "",
    stateTransitions: "",
  };
}

export function createDefaultNodeModel(name = "Node"): NodeModel {
  return {
    id: makeId(),
    name,
    description: "",
    inputs: [],
    outputs: [],
    spaces: createDefaultSpaces(),
    internalGraphId: null,
  };
}

export function createSeedGraph(): GraphModel {
  const requirementsOutputId = makeId();
  const requirementsInputId = makeId();
  const workingBuildOutputId = makeId();

  return {
    id: "main",
    name: "Main graph",
    updatedAt: new Date().toISOString(),
    nodes: [
      {
        id: "n1",
        name: "Collect Requirements",
        description: "Gather and validate incoming requirements.",
        inputs: [],
        outputs: [
          {
            id: requirementsOutputId,
            name: "Requirements Spec",
            description: "Validated spec",
            contracts: [],
          },
        ],
        spaces: {
          requirements: "Identify scope, constraints, stakeholders.",
          tasks: "- Interview stakeholders\n- Draft initial scope",
          verification: "Spec approved by reviewer.",
          stateTransitions: "draft -> reviewed -> approved",
        },
        internalGraphId: null,
      },
      {
        id: "n2",
        name: "Implement Feature",
        description: "Turn requirements into implementation tasks.",
        inputs: [
          {
            id: requirementsInputId,
            name: "Requirements Spec",
            description: "Validated spec",
            contracts: [],
          },
        ],
        outputs: [
          {
            id: workingBuildOutputId,
            name: "Working Build",
            description: "Initial implementation",
            contracts: [],
          },
        ],
        spaces: {
          requirements: "Clear acceptance criteria required.",
          tasks: "- Break down tasks\n- Build feature\n- Test",
          verification: "CI green and acceptance criteria met.",
          stateTransitions: "todo -> in_progress -> review -> done",
        },
        internalGraphId: null,
      },
    ],
    edges: [
      {
        id: "e1-2",
        sourceNodeId: "n1",
        targetNodeId: "n2",
        sourceResourceId: requirementsOutputId,
        targetResourceId: requirementsInputId,
        description: "The implementation node consumes the validated requirements specification.",
      },
    ],
  };
}
