import { isBoundaryNode, type ModuleModel, type ModuleRepository } from "./module-model";

/**
 * Cross-module queries. Modules are shared and hold no parent pointer, so every
 * question about how they relate is answered by deriving it here rather than by
 * storing it. Everything except `loadClosure` is pure over a preloaded map, which
 * is what keeps it synchronous and testable without I/O.
 */

export type ModuleClosure = ReadonlyMap<string, ModuleModel>;

/** One node, somewhere, that binds a module. */
export type Usage = {
  moduleId: string;
  nodeId: string;
};

/** The distinct modules this module's nodes bind, in document order. */
export function boundModuleIds(module: ModuleModel): string[] {
  const ids: string[] = [];

  for (const node of module.nodes) {
    // Boundary nodes mirror a signature; they never implement anything.
    if (isBoundaryNode(node) || !node.binding) continue;
    if (!ids.includes(node.binding.moduleId)) ids.push(node.binding.moduleId);
  }

  return ids;
}

export type ClosureResult = {
  modules: Map<string, ModuleModel>;
  /** Each cycle as the path that closed it, starting and ending on the repeat. */
  cycles: string[][];
  /** Bindings pointing at a module that is not in storage. */
  missing: string[];
};

/**
 * Loads a module and everything it transitively binds. Cycle-safe: a module
 * already on the current path is reported instead of followed, and a module whose
 * subtree has been walked is not walked again, so a diamond costs one visit.
 */
export async function loadClosure(
  rootId: string,
  repository: ModuleRepository
): Promise<ClosureResult> {
  const modules = new Map<string, ModuleModel>();
  const cycles: string[][] = [];
  const missing: string[] = [];
  const walked = new Set<string>();

  const visit = async (moduleId: string, path: string[]): Promise<void> => {
    const repeatAt = path.indexOf(moduleId);
    if (repeatAt !== -1) {
      cycles.push([...path.slice(repeatAt), moduleId]);
      return;
    }

    if (!modules.has(moduleId)) {
      const loaded = await repository.loadModule(moduleId);
      if (!loaded) {
        if (!missing.includes(moduleId)) missing.push(moduleId);
        return;
      }
      modules.set(moduleId, loaded);
    }

    if (walked.has(moduleId)) return;
    walked.add(moduleId);

    for (const childId of boundModuleIds(modules.get(moduleId)!)) {
      await visit(childId, [...path, moduleId]);
    }
  };

  await visit(rootId, []);

  return { modules, cycles, missing };
}

/** Builds the closure from modules already in memory, for the same traversal. */
export function closureFrom(modules: Iterable<ModuleModel>): Map<string, ModuleModel> {
  return new Map(Array.from(modules, (module) => [module.id, module] as const));
}

/**
 * For each module id, every node that binds it. This is the reverse of the
 * binding relation and the reason the model needs no parent pointer: usage is
 * many-valued, so it is a query, not a field.
 */
export function buildUsageIndex(modules: ModuleClosure): Map<string, Usage[]> {
  const index = new Map<string, Usage[]>();

  for (const host of modules.values()) {
    for (const node of host.nodes) {
      if (isBoundaryNode(node) || !node.binding) continue;

      const usages = index.get(node.binding.moduleId) ?? [];
      usages.push({ moduleId: host.id, nodeId: node.id });
      index.set(node.binding.moduleId, usages);
    }
  }

  return index;
}

export function usagesOf(index: ReadonlyMap<string, Usage[]>, moduleId: string): Usage[] {
  return index.get(moduleId) ?? [];
}

/** Every module id reachable from `startId` by following bindings. */
export function reachableFrom(modules: ModuleClosure, startId: string): Set<string> {
  const seen = new Set<string>();
  const queue = [startId];

  while (queue.length > 0) {
    const moduleId = queue.shift()!;
    if (seen.has(moduleId)) continue;
    seen.add(moduleId);

    const reached = modules.get(moduleId);
    if (reached) queue.push(...boundModuleIds(reached));
  }

  return seen;
}

/**
 * Whether binding `candidateId` into `hostId` would make the host contain
 * itself. Checked before every bind, because a cycle in the hierarchy makes
 * aggregation and drill-down meaningless.
 */
export function wouldCreateCycle(
  modules: ModuleClosure,
  hostId: string,
  candidateId: string
): boolean {
  return candidateId === hostId || reachableFrom(modules, candidateId).has(hostId);
}

/**
 * Modules that nothing binds. These are the top-level entries in the library,
 * and the set exists only because no module records who uses it.
 */
export function rootModules(modules: ModuleClosure): ModuleModel[] {
  const used = buildUsageIndex(modules);

  return Array.from(modules.values()).filter((module) => usagesOf(used, module.id).length === 0);
}
