/**
 * A module is a stored document: a signature (its inputs and outputs) plus the
 * graph describing its inner operation. A node inside that graph is a *usage* —
 * it declares the interface it requires and may bind to a module that satisfies
 * it. TypeScript owns this schema; the Rust side stores it as opaque JSON.
 */

export const SCHEMA_VERSION = 2;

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

export type SpaceKey = keyof NodeSpacesModel;

export const SPACE_KEYS: readonly SpaceKey[] = [
  "requirements",
  "tasks",
  "verification",
  "stateTransitions",
];

/**
 * `boundaryInput` and `boundaryOutput` nodes mirror the owning module's
 * signature so it can be wired up from inside the implementation.
 */
export type NodeKind = "domain" | "boundaryInput" | "boundaryOutput";

export const NODE_KINDS: readonly NodeKind[] = ["domain", "boundaryInput", "boundaryOutput"];

export type BoundaryNodeKind = Exclude<NodeKind, "domain">;

/**
 * Which module implements this usage, and which of the module's resources
 * satisfies each of the usage's own resources. Keeping the mapping here means
 * rebinding to a different module never rewrites the edges around the node.
 */
export type NodeBinding = {
  moduleId: string;
  /** node resource id -> module resource id */
  inputs: Record<string, string>;
  outputs: Record<string, string>;
};

export type NodeModel = {
  id: string;
  name: string;
  description: string;
  /** The interface this usage requires. */
  inputs: ResourceModel[];
  outputs: ResourceModel[];
  spaces: NodeSpacesModel;
  kind: NodeKind;
  binding: NodeBinding | null;
};

export type EdgeModel = {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  sourceResourceId: string;
  targetResourceId: string;
  description: string;
};

export type ModuleModel = {
  schemaVersion: number;
  id: string;
  name: string;
  /** The signature: what this module consumes and produces. */
  inputs: ResourceModel[];
  outputs: ResourceModel[];
  /** The implementation. */
  nodes: NodeModel[];
  edges: EdgeModel[];
  updatedAt: string;
};

export type ModuleSummary = {
  id: string;
  name: string;
  updatedAt: string;
};

export interface ModuleRepository {
  loadModule(moduleId: string): Promise<ModuleModel | null>;
  saveModule(module: ModuleModel): Promise<void>;
  /**
   * Cross-module queries all need full documents, so the library is read whole
   * rather than as summaries; the picker derives its own from this.
   */
  loadAllModules(): Promise<ModuleModel[]>;
  deleteModule(moduleId: string): Promise<void>;
  getStorageFolder(): Promise<string>;
  /** Only available on platforms with a file manager, so callers must feature-detect. */
  revealStorageFolder?(): Promise<void>;
}

/** Module ids become file names, so they are restricted to what Rust accepts. */
export const MODULE_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export function isValidModuleId(moduleId: string): boolean {
  return MODULE_ID_PATTERN.test(moduleId);
}

export const makeId = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
};

export function isBoundaryNode(
  node: NodeModel
): node is NodeModel & { kind: BoundaryNodeKind } {
  return node.kind === "boundaryInput" || node.kind === "boundaryOutput";
}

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
    kind: "domain",
    binding: null,
  };
}

export function createEmptyModule(name = "Untitled module"): ModuleModel {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: makeId(),
    name,
    inputs: [],
    outputs: [],
    nodes: [],
    edges: [],
    updatedAt: new Date().toISOString(),
  };
}

export function createSeedModule(moduleId = "main"): ModuleModel {
  const requirementsOutputId = makeId();
  const requirementsInputId = makeId();
  const workingBuildOutputId = makeId();
  const collectNodeId = makeId();
  const implementNodeId = makeId();

  return {
    schemaVersion: SCHEMA_VERSION,
    id: moduleId,
    name: "Main module",
    inputs: [],
    outputs: [],
    updatedAt: new Date().toISOString(),
    nodes: [
      {
        id: collectNodeId,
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
        kind: "domain",
        binding: null,
      },
      {
        id: implementNodeId,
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
        kind: "domain",
        binding: null,
      },
    ],
    edges: [
      {
        id: makeId(),
        sourceNodeId: collectNodeId,
        targetNodeId: implementNodeId,
        sourceResourceId: requirementsOutputId,
        targetResourceId: requirementsInputId,
        description:
          "The implementation node consumes the validated requirements specification.",
      },
    ],
  };
}
