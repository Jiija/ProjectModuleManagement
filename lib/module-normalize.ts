import {
  NODE_KINDS,
  SCHEMA_VERSION,
  createDefaultSpaces,
  makeId,
  type ContractModel,
  type EdgeModel,
  type ModuleModel,
  type NodeBinding,
  type NodeKind,
  type NodeModel,
  type NodeSpacesModel,
  type ResourceModel,
} from "./module-model";

/**
 * Applied at the repository boundary to every document read from disk. Rust
 * stores modules as opaque JSON, so this is the only place that turns unknown
 * input into a valid `ModuleModel`: it fills defaults, upgrades older schema
 * versions, and drops fields that are not part of the current schema.
 */

type UnknownRecord = Record<string, unknown>;

const asRecord = (value: unknown): UnknownRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as UnknownRecord)
    : {};

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const asString = (value: unknown): string => (typeof value === "string" ? value : "");

const asStringMap = (value: unknown): Record<string, string> => {
  const map: Record<string, string> = {};
  for (const [key, entry] of Object.entries(asRecord(value))) {
    if (typeof entry === "string") map[key] = entry;
  }
  return map;
};

function normalizeContract(raw: unknown): ContractModel {
  const record = asRecord(raw);
  return {
    id: asString(record.id) || makeId(),
    description: asString(record.description),
  };
}

function normalizeResource(raw: unknown): ResourceModel {
  const record = asRecord(raw);
  return {
    id: asString(record.id) || makeId(),
    name: asString(record.name),
    description: asString(record.description),
    contracts: asArray(record.contracts).map(normalizeContract),
  };
}

function normalizeSpaces(raw: unknown): NodeSpacesModel {
  const record = asRecord(raw);
  return {
    ...createDefaultSpaces(),
    requirements: asString(record.requirements),
    tasks: asString(record.tasks),
    verification: asString(record.verification),
    stateTransitions: asString(record.stateTransitions),
  };
}

function normalizeKind(raw: unknown): NodeKind {
  const kind = asString(raw);
  return (NODE_KINDS as readonly string[]).includes(kind) ? (kind as NodeKind) : "domain";
}

/** Upgrades the pre-binding `internalGraphId` field, which had no port mapping. */
function normalizeBinding(node: UnknownRecord): NodeBinding | null {
  const binding = asRecord(node.binding);
  const moduleId = asString(binding.moduleId) || asString(node.internalGraphId);

  if (!moduleId) return null;

  return {
    moduleId,
    inputs: asStringMap(binding.inputs),
    outputs: asStringMap(binding.outputs),
  };
}

function normalizeNode(raw: unknown): NodeModel {
  const record = asRecord(raw);
  return {
    id: asString(record.id) || makeId(),
    name: asString(record.name),
    description: asString(record.description),
    inputs: asArray(record.inputs).map(normalizeResource),
    outputs: asArray(record.outputs).map(normalizeResource),
    spaces: normalizeSpaces(record.spaces),
    kind: normalizeKind(record.kind),
    binding: normalizeBinding(record),
  };
}

function normalizeEdge(raw: unknown): EdgeModel {
  const record = asRecord(raw);
  return {
    id: asString(record.id) || makeId(),
    sourceNodeId: asString(record.sourceNodeId),
    targetNodeId: asString(record.targetNodeId),
    sourceResourceId: asString(record.sourceResourceId),
    targetResourceId: asString(record.targetResourceId),
    description: asString(record.description),
  };
}

export function normalizeModule(raw: unknown, fallbackId: string): ModuleModel {
  const record = asRecord(raw);

  return {
    schemaVersion: SCHEMA_VERSION,
    id: asString(record.id) || fallbackId,
    name: asString(record.name) || "Untitled module",
    inputs: asArray(record.inputs).map(normalizeResource),
    outputs: asArray(record.outputs).map(normalizeResource),
    nodes: asArray(record.nodes).map(normalizeNode),
    edges: asArray(record.edges).map(normalizeEdge),
    updatedAt: asString(record.updatedAt) || new Date().toISOString(),
  };
}
