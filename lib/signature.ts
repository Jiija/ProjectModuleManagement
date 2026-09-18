import type { ModuleModel, NodeModel, ResourceModel } from "./module-model";

/**
 * Two different relations live here, and conflating them would be a mistake.
 *
 * `signatureKey` is an **equivalence**: two signatures with the same key are
 * interchangeable, which is what lets the library group modules under a shared
 * interface.
 *
 * `canSatisfy` is **partial and asymmetric**: a module can implement a usage
 * while offering more than the usage consumes. It answers "may I bind this here",
 * and returns the port mapping to record if so.
 *
 * Both compare on resource names. `contracts` exist in the model but nothing
 * reads them yet, so adopting them later means changing these two functions and
 * nothing else.
 */

export type Signature = {
  inputs: ResourceModel[];
  outputs: ResourceModel[];
};

export type PortMapping = {
  /** required resource id -> offered resource id */
  inputs: Record<string, string>;
  outputs: Record<string, string>;
};

export type Unmatched = {
  direction: "inputs" | "outputs";
  name: string;
};

export type SatisfyResult =
  | { ok: true; mapping: PortMapping }
  | { ok: false; unmatched: Unmatched[] };

export function normalizeResourceName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function signatureOf(module: ModuleModel): Signature {
  return { inputs: module.inputs, outputs: module.outputs };
}

/** The interface a usage requires, which is independent of what it binds. */
export function nodeInterfaceOf(node: NodeModel): Signature {
  return { inputs: node.inputs, outputs: node.outputs };
}

const sortedNames = (resources: ResourceModel[]) =>
  resources.map((resource) => normalizeResourceName(resource.name)).sort();

/**
 * Canonical and order-insensitive, so ports declared in a different order still
 * group together. JSON encoded so no resource name can forge a separator, and a
 * multiset rather than a set so two ports of the same name do not collapse into
 * one.
 */
export function signatureKey(signature: Signature): string {
  return JSON.stringify([sortedNames(signature.inputs), sortedNames(signature.outputs)]);
}

export function isEmptySignature(signature: Signature): boolean {
  return signature.inputs.length === 0 && signature.outputs.length === 0;
}

export function describeSignature(signature: Signature): string {
  const side = (resources: ResourceModel[]) =>
    resources.length === 0
      ? "nothing"
      : resources.map((resource) => resource.name.trim() || "Unnamed").join(", ");

  return `${side(signature.inputs)} → ${side(signature.outputs)}`;
}

/**
 * Matches by normalized name, taking each offered resource at most once so
 * duplicate names pair up one for one.
 */
function matchByName(
  required: ResourceModel[],
  offered: ResourceModel[]
): { mapping: Record<string, string>; unmatched: ResourceModel[] } {
  const available = new Map<string, string[]>();
  for (const resource of offered) {
    const key = normalizeResourceName(resource.name);
    available.set(key, [...(available.get(key) ?? []), resource.id]);
  }

  const mapping: Record<string, string> = {};
  const unmatched: ResourceModel[] = [];

  for (const resource of required) {
    const candidates = available.get(normalizeResourceName(resource.name));
    const match = candidates?.shift();

    if (match) mapping[resource.id] = match;
    else unmatched.push(resource);
  }

  return { mapping, unmatched };
}

/**
 * Whether `offered` (a module's signature) can implement `required` (a usage's
 * interface).
 *
 * The module must accept everything it will be handed and produce everything the
 * usage promises downstream, so every *offered input* needs a matching required
 * input, and every *required output* needs a matching offered output. Surplus is
 * allowed in the other direction: a module may produce more than this usage
 * consumes, and a usage may be handed an input this module ignores.
 */
export function canSatisfy(required: Signature, offered: Signature): SatisfyResult {
  const inputs = matchByName(offered.inputs, required.inputs);
  const outputs = matchByName(required.outputs, offered.outputs);

  const unmatched: Unmatched[] = [
    ...inputs.unmatched.map((resource) => ({ direction: "inputs" as const, name: resource.name })),
    ...outputs.unmatched.map((resource) => ({
      direction: "outputs" as const,
      name: resource.name,
    })),
  ];

  if (unmatched.length > 0) return { ok: false, unmatched };

  // The input mapping was built from the module's side, so it is inverted here to
  // keep every mapping keyed by the usage's own resource ids.
  const inputsByRequired: Record<string, string> = {};
  for (const [offeredId, requiredId] of Object.entries(inputs.mapping)) {
    inputsByRequired[requiredId] = offeredId;
  }

  return { ok: true, mapping: { inputs: inputsByRequired, outputs: outputs.mapping } };
}

/** The mapping for a module whose signature was created from this very node. */
export function identityMapping(node: NodeModel): PortMapping {
  return {
    inputs: Object.fromEntries(node.inputs.map((resource) => [resource.id, resource.id])),
    outputs: Object.fromEntries(node.outputs.map((resource) => [resource.id, resource.id])),
  };
}
