import {
  createDefaultNodeModel,
  isBoundaryNode,
  type BoundaryNodeKind,
  type EdgeModel,
  type ModuleModel,
  type NodeModel,
  type ResourceModel,
} from "./module-model";

/**
 * A module's signature is mirrored inside its own implementation as boundary
 * nodes, so the interface can be wired up from the inside. Mirroring happens by
 * resource *id*: the boundary node exposes the very resources the signature
 * declares, which is what makes a rename propagate for free and leaves the edges
 * around it untouched. Only additions and removals need any work.
 *
 * Inside the graph the directions invert. A module input is something the
 * implementation consumes, so it appears as an **output** of the boundary node,
 * and a module output appears as an **input**.
 */

export const BOUNDARY_LABELS: Record<BoundaryNodeKind, string> = {
  boundaryInput: "Module inputs",
  boundaryOutput: "Module outputs",
};

/** Shared so an untouched empty side keeps its identity across reconciles. */
const NO_RESOURCES: ResourceModel[] = [];

function mirror(
  existing: NodeModel | undefined,
  kind: BoundaryNodeKind,
  resources: ResourceModel[]
): NodeModel {
  const inputs = kind === "boundaryOutput" ? resources : NO_RESOURCES;
  const outputs = kind === "boundaryInput" ? resources : NO_RESOURCES;

  if (existing?.kind === kind && existing.inputs === inputs && existing.outputs === outputs) {
    return existing;
  }

  const base = existing ?? createDefaultNodeModel(BOUNDARY_LABELS[kind]);
  return { ...base, kind, inputs, outputs, binding: null };
}

/**
 * Drops edges that reference a boundary port which no longer exists, including
 * every edge attached to a boundary node that has gone away. Edges elsewhere in
 * the graph are left alone so that validation, not this function, reports them.
 */
function pruneBoundaryEdges(
  edges: EdgeModel[],
  boundaryIds: ReadonlySet<string>,
  survivors: ReadonlyMap<string, NodeModel>
): EdgeModel[] {
  const resolves = (nodeId: string, resourceId: string, direction: "inputs" | "outputs") =>
    Boolean(survivors.get(nodeId)?.[direction].some((resource) => resource.id === resourceId));

  const kept = edges.filter((edge) => {
    if (
      boundaryIds.has(edge.sourceNodeId) &&
      !resolves(edge.sourceNodeId, edge.sourceResourceId, "outputs")
    ) {
      return false;
    }

    if (
      boundaryIds.has(edge.targetNodeId) &&
      !resolves(edge.targetNodeId, edge.targetResourceId, "inputs")
    ) {
      return false;
    }

    return true;
  });

  return kept.length === edges.length ? edges : kept;
}

/**
 * Brings the boundary nodes back in line with the signature. Idempotent, and
 * returns the module itself when nothing had to change, matching the
 * `reconcileView` contract so callers can use the result as a dependency.
 */
export function reconcileBoundary(module: ModuleModel): ModuleModel {
  const existingInput = module.nodes.find((node) => node.kind === "boundaryInput");
  const existingOutput = module.nodes.find((node) => node.kind === "boundaryOutput");

  // A side with no resources gets no node, so a module that has not declared a
  // signature keeps an uncluttered canvas until it does.
  const nextInput =
    module.inputs.length > 0 ? mirror(existingInput, "boundaryInput", module.inputs) : null;
  const nextOutput =
    module.outputs.length > 0 ? mirror(existingOutput, "boundaryOutput", module.outputs) : null;

  // Canonical order puts the interface at either end, which also gives the two
  // nodes sensible positions the first time the view lays them out.
  const nodes = [
    ...(nextInput ? [nextInput] : []),
    ...module.nodes.filter((node) => !isBoundaryNode(node)),
    ...(nextOutput ? [nextOutput] : []),
  ];

  const survivors = new Map(
    [nextInput, nextOutput]
      .filter((node): node is NodeModel => node !== null)
      .map((node) => [node.id, node] as const)
  );

  // Any node that was a boundary node before also counts, so a duplicate left by
  // a hand-edited file takes its edges with it when it is dropped.
  const boundaryIds = new Set([
    ...module.nodes.filter(isBoundaryNode).map((node) => node.id),
    ...survivors.keys(),
  ]);

  const edges = pruneBoundaryEdges(module.edges, boundaryIds, survivors);

  const nodesUnchanged =
    nodes.length === module.nodes.length && nodes.every((node, index) => node === module.nodes[index]);

  if (nodesUnchanged && edges === module.edges) return module;

  return { ...module, nodes, edges };
}
