import type { ModuleModel } from "./module-model";
import { findInputResource, findNode, findOutputResource } from "./graph-selectors";

export type ValidationSeverity = "error" | "warning";

export type ValidationIssue = {
  id: string;
  severity: ValidationSeverity;
  message: string;
  nodeId?: string;
  edgeId?: string;
};

/**
 * Structural problems the editor allows you to create but that make the module
 * meaningless. Errors break the model, warnings are drafting hints.
 */
export function validateModule(module: ModuleModel): ValidationIssue[] {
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

  for (const node of module.nodes) {
    for (const direction of ["inputs", "outputs"] as const) {
      const seen = new Set<string>();
      for (const resource of node[direction]) {
        const name = resource.name.trim().toLowerCase();
        if (!name) continue;
        if (seen.has(name)) {
          issues.push({
            id: `duplicate-resource:${node.id}:${direction}:${resource.id}`,
            severity: "warning",
            message: `"${node.name}" has more than one ${direction.slice(0, -1)} named "${resource.name}".`,
            nodeId: node.id,
          });
        }
        seen.add(name);
      }
    }

    for (const input of node.inputs) {
      const hasProducer = module.edges.some(
        (edge) => edge.targetNodeId === node.id && edge.targetResourceId === input.id
      );
      if (!hasProducer) {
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
