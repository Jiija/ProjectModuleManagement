import { isBoundaryNode, type ModuleModel, type NodeModel, type ResourceModel } from "./module-model";
import { BOUNDARY_LABELS } from "./module-boundary";
import type { ModuleClosure } from "./module-index";
import { canSatisfy, nodeInterfaceOf, signatureOf } from "./signature";
import { findInputResource, findNode, findOutputResource } from "./graph-selectors";

export type ValidationSeverity = "error" | "warning" | "info";

export type ValidationIssue = {
  id: string;
  severity: ValidationSeverity;
  message: string;
  nodeId?: string;
  edgeId?: string;
};

const singular = (direction: "inputs" | "outputs") => direction.slice(0, -1);

function duplicateNames(resources: ResourceModel[]): ResourceModel[] {
  const seen = new Set<string>();
  const duplicates: ResourceModel[] = [];

  for (const resource of resources) {
    const name = resource.name.trim().toLowerCase();
    if (!name) continue;
    if (seen.has(name)) duplicates.push(resource);
    seen.add(name);
  }

  return duplicates;
}

const sameResourceIds = (left: ResourceModel[], right: ResourceModel[]) =>
  left.length === right.length &&
  left.every((resource, index) => resource.id === right[index].id);

/**
 * Structural problems the editor allows you to create but that make the module
 * meaningless. Errors break the model, warnings are drafting hints, and info is
 * work not done yet.
 *
 * Binding checks need to see the modules being bound, so they only run when a
 * closure is supplied.
 */
export function validateModule(module: ModuleModel, closure?: ModuleClosure): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  for (const edge of module.edges) {
    const sourceNode = findNode(module, edge.sourceNodeId);
    const targetNode = findNode(module, edge.targetNodeId);

    if (!sourceNode || !targetNode) {
      issues.push({
        id: `edge-missing-node:${edge.id}`,
        severity: "error",
        message: "Edge points at a node that no longer exists.",
        edgeId: edge.id,
      });
      continue;
    }

    if (!findOutputResource(module, edge.sourceNodeId, edge.sourceResourceId)) {
      issues.push({
        id: `edge-missing-output:${edge.id}`,
        severity: "error",
        message: `Edge from "${sourceNode.name}" points at a deleted output resource.`,
        edgeId: edge.id,
      });
    }

    if (!findInputResource(module, edge.targetNodeId, edge.targetResourceId)) {
      issues.push({
        id: `edge-missing-input:${edge.id}`,
        severity: "error",
        message: `Edge into "${targetNode.name}" points at a deleted input resource.`,
        edgeId: edge.id,
      });
    }
  }

  for (const direction of ["inputs", "outputs"] as const) {
    for (const resource of duplicateNames(module[direction])) {
      issues.push({
        id: `duplicate-signature-resource:${direction}:${resource.id}`,
        severity: "warning",
        message: `The module signature has more than one ${singular(direction)} named "${resource.name}".`,
      });
    }
  }

  const hasProducer = (node: NodeModel, resourceId: string) =>
    module.edges.some((edge) => edge.targetNodeId === node.id && edge.targetResourceId === resourceId);

  const hasConsumer = (node: NodeModel, resourceId: string) =>
    module.edges.some((edge) => edge.sourceNodeId === node.id && edge.sourceResourceId === resourceId);

  for (const node of module.nodes) {
    // A boundary node mirrors the signature, so its own ports are not authored
    // and the interesting question is whether the implementation honours them.
    if (isBoundaryNode(node)) {
      const mirrored = node.kind === "boundaryInput" ? node.outputs : node.inputs;
      const declared = node.kind === "boundaryInput" ? module.inputs : module.outputs;

      if (!sameResourceIds(mirrored, declared)) {
        issues.push({
          id: `boundary-mismatch:${node.id}`,
          severity: "error",
          message: `The "${BOUNDARY_LABELS[node.kind]}" node no longer matches the module signature.`,
          nodeId: node.id,
        });
      }

      if (node.kind === "boundaryOutput") {
        for (const output of node.inputs) {
          if (!hasProducer(node, output.id)) {
            issues.push({
              id: `unproduced-module-output:${output.id}`,
              severity: "error",
              message: `The module promises output "${output.name}" but nothing inside produces it.`,
              nodeId: node.id,
            });
          }
        }
      } else {
        for (const input of node.outputs) {
          if (!hasConsumer(node, input.id)) {
            issues.push({
              id: `unused-module-input:${input.id}`,
              severity: "warning",
              message: `Module input "${input.name}" is not used by anything inside.`,
              nodeId: node.id,
            });
          }
        }
      }

      continue;
    }

    if (node.binding) {
      const bound = closure?.get(node.binding.moduleId);

      if (closure && !bound) {
        issues.push({
          id: `missing-bound-module:${node.id}`,
          severity: "error",
          message: `"${node.name}" is bound to a module that is no longer in storage.`,
          nodeId: node.id,
        });
      }

      if (bound) {
        const ports = new Set([...bound.inputs, ...bound.outputs].map((resource) => resource.id));
        const mapped = [
          ...Object.values(node.binding.inputs),
          ...Object.values(node.binding.outputs),
        ];

        if (mapped.some((portId) => !ports.has(portId))) {
          issues.push({
            id: `stale-binding-mapping:${node.id}`,
            severity: "error",
            message: `"${node.name}" maps onto ports that "${bound.name}" no longer has.`,
            nodeId: node.id,
          });
        }

        const compatible = canSatisfy(nodeInterfaceOf(node), signatureOf(bound));
        if (!compatible.ok) {
          issues.push({
            id: `incompatible-binding:${node.id}`,
            severity: "error",
            message: `"${bound.name}" no longer satisfies "${node.name}": ${compatible.unmatched
              .map((entry) => `${entry.name} (${singular(entry.direction)})`)
              .join(", ")}.`,
            nodeId: node.id,
          });
        }
      }
    } else {
      issues.push({
        id: `unimplemented-node:${node.id}`,
        severity: "info",
        message: `"${node.name}" is not implemented by a module yet.`,
        nodeId: node.id,
      });
    }

    for (const direction of ["inputs", "outputs"] as const) {
      for (const resource of duplicateNames(node[direction])) {
        issues.push({
          id: `duplicate-resource:${node.id}:${direction}:${resource.id}`,
          severity: "warning",
          message: `"${node.name}" has more than one ${singular(direction)} named "${resource.name}".`,
          nodeId: node.id,
        });
      }
    }

    for (const input of node.inputs) {
      if (!hasProducer(node, input.id)) {
        issues.push({
          id: `unconnected-input:${node.id}:${input.id}`,
          severity: "warning",
          message: `Input "${input.name}" on "${node.name}" has no producer.`,
          nodeId: node.id,
        });
      }
    }

    const isConnected = module.edges.some(
      (edge) => edge.sourceNodeId === node.id || edge.targetNodeId === node.id
    );
    if (!isConnected && module.nodes.length > 1) {
      issues.push({
        id: `isolated-node:${node.id}`,
        severity: "warning",
        message: `"${node.name}" is not connected to any other node.`,
        nodeId: node.id,
      });
    }
  }

  return issues;
}

export function getInvalidEdgeIds(issues: ValidationIssue[]): Set<string> {
  const ids = new Set<string>();
  for (const issue of issues) {
    if (issue.severity === "error" && issue.edgeId) ids.add(issue.edgeId);
  }
  return ids;
}
