import { create } from "zustand";
import type { Connection } from "@xyflow/react";

import {
  createDefaultNodeModel,
  createEmptyModule,
  createSeedModule,
  isBoundaryNode,
  isValidModuleId,
  makeId,
  type ModuleModel,
  type ModuleSummary,
  type NodeModel,
  type ResourceModel,
} from "./module-model";
import { closureFrom, wouldCreateCycle, type ModuleClosure } from "./module-index";
import { identityMapping, type PortMapping } from "./signature";
import { emptyGraphView, reconcileView, type GraphViewModel } from "./graph-view-model";
import { reconcileBoundary } from "./module-boundary";
import { createGraphViewRepository, createModuleRepository } from "./repositories";
import { readLastModuleId, writeLastModuleId } from "./preferences";
import {
  addNodeToGraph,
  connectResources,
  deleteEdgeFromGraph,
  deleteNodeFromGraph,
  setModuleResources,
  setNodeResources,
  updateEdgeDescription,
  updateModuleName,
  updateNodeInGraph,
  updateNodePositionInView,
} from "./graph-commands";

const moduleRepository = createModuleRepository();
const viewRepository = createGraphViewRepository();

const HISTORY_LIMIT = 100;
/** Successive edits to the same field collapse into one undo step. */
const HISTORY_MERGE_WINDOW_MS = 1500;

/** Guards against React running the bootstrap effect twice in development. */
let initializePromise: Promise<void> | null = null;

type Snapshot = {
  module: ModuleModel;
  view: GraphViewModel | null;
};

type GraphStore = {
  module: ModuleModel | null;
  view: GraphViewModel | null;
  storageFolder: string;
  modules: ModuleSummary[];
  /** Every stored module, for signature grouping, usage counts and roll-ups. */
  library: ModuleModel[];
  canRevealStorageFolder: boolean;
  isLoaded: boolean;
  isSaving: boolean;
  isDirty: boolean;
  revision: number;
  lastSavedAt: string | null;
  error: string | null;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  past: Snapshot[];
  future: Snapshot[];
  historyMergeKey: string | null;
  historyMergedAt: number;

  initialize: () => Promise<void>;
  openModule: (moduleId: string) => Promise<void>;
  createModule: (name?: string) => Promise<void>;
  removeModule: (moduleId: string) => Promise<void>;
  saveModule: () => Promise<void>;
  refreshModules: () => Promise<void>;
  revealStorageFolder: () => Promise<void>;
  dismissError: () => void;

  selectNode: (nodeId: string | null) => void;
  selectEdge: (edgeId: string | null) => void;

  setModuleName: (name: string) => void;
  addNode: () => void;
  updateNode: (node: NodeModel) => void;
  setNodeResources: (
    nodeId: string,
    direction: "inputs" | "outputs",
    resources: ResourceModel[]
  ) => void;
  deleteNode: (nodeId: string) => void;

  bindNode: (nodeId: string, moduleId: string, mapping: PortMapping) => void;
  unbindNode: (nodeId: string) => void;
  createModuleFromNode: (nodeId: string) => Promise<void>;

  connectFromHandles: (params: Connection) => void;
  deleteEdge: (edgeId: string) => void;
  setEdgeDescription: (edgeId: string, description: string) => void;
  setModuleResources: (direction: "inputs" | "outputs", resources: ResourceModel[]) => void;

  updateNodePosition: (nodeId: string, position: { x: number; y: number }) => void;

  undo: () => void;
  redo: () => void;
};

const toMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const summarize = (library: ModuleModel[]): ModuleSummary[] =>
  library
    .map(({ id, name, updatedAt }) => ({ id, name, updatedAt }))
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));

/**
 * The stored library with the open module's unsaved state layered over it, which
 * is what every cross-module query has to see.
 */
export function closureOf(state: {
  library: ModuleModel[];
  module: ModuleModel | null;
}): ModuleClosure {
  const closure = closureFrom(state.library);
  if (state.module) closure.set(state.module.id, state.module);
  return closure;
}

/**
 * The single seam every mutation goes through: mirrors the signature into the
 * boundary nodes, reconciles the view against the new module, drops selection
 * that no longer resolves, records history, and marks the document dirty for
 * autosave.
 */
function commit(state: GraphStore, next: Snapshot, mergeKey?: string): Partial<GraphStore> {
  const nextModule = reconcileBoundary(next.module);
  const now = Date.now();
  const canMerge =
    mergeKey !== undefined &&
    state.historyMergeKey === mergeKey &&
    now - state.historyMergedAt < HISTORY_MERGE_WINDOW_MS;

  const past =
    state.module && !canMerge
      ? [...state.past, { module: state.module, view: state.view }].slice(-HISTORY_LIMIT)
      : state.past;

  return {
    module: nextModule,
    view: next.view ? reconcileView(nextModule, next.view) : null,
    past,
    future: [],
    selectedNodeId: nextModule.nodes.some((node) => node.id === state.selectedNodeId)
      ? state.selectedNodeId
      : null,
    selectedEdgeId: nextModule.edges.some((edge) => edge.id === state.selectedEdgeId)
      ? state.selectedEdgeId
      : null,
    isDirty: true,
    revision: state.revision + 1,
    historyMergeKey: mergeKey ?? null,
    historyMergedAt: now,
  };
}

export const useGraphStore = create<GraphStore>((set, get) => {
  /** Wraps a pure graph command so actions stay one-liners. */
  const mutate = (
    transform: (module: ModuleModel, view: GraphViewModel) => Snapshot,
    mergeKey?: string
  ) =>
    set((state) => {
      if (!state.module || !state.view) return state;
      return commit(state, transform(state.module, state.view), mergeKey);
    });

  return {
    module: null,
    view: null,
    storageFolder: "",
    modules: [],
    library: [],
    canRevealStorageFolder: false,
    isLoaded: false,
    isSaving: false,
    isDirty: false,
    revision: 0,
    lastSavedAt: null,
    error: null,
    selectedNodeId: null,
    selectedEdgeId: null,
    past: [],
    future: [],
    historyMergeKey: null,
    historyMergedAt: 0,

    initialize: async () => {
      initializePromise ??= (async () => {
        try {
          const [folder, library] = await Promise.all([
            moduleRepository.getStorageFolder(),
            moduleRepository.loadAllModules(),
          ]);

          const modules = summarize(library);

          set({
            storageFolder: folder,
            library,
            modules,
            canRevealStorageFolder: typeof moduleRepository.revealStorageFolder === "function",
          });

          const preferredId = readLastModuleId();
          const moduleId =
            (preferredId && modules.some((summary) => summary.id === preferredId)
              ? preferredId
              : modules[0]?.id) ?? "main";

          await get().openModule(moduleId);
        } catch (error) {
          set({ error: toMessage(error), isLoaded: true });
        }
      })();

      return initializePromise;
    },

    openModule: async (moduleId) => {
      // Switching modules must not discard edits the autosave timer has not
      // flushed yet.
      const current = get();
      if (current.module && current.isDirty && current.module.id !== moduleId) {
        await current.saveModule();
      }

      try {
        const loaded = await moduleRepository.loadModule(moduleId);

        // Stored documents predate the boundary nodes, and a file can be edited
        // by hand, so the mirror is re-established on the way in.
        const nextModule = reconcileBoundary(
          loaded ?? createSeedModule(isValidModuleId(moduleId) ? moduleId : "main")
        );

        if (!loaded) {
          await moduleRepository.saveModule(nextModule);
        }

        const loadedView = await viewRepository.loadView(nextModule.id);
        const view = reconcileView(nextModule, loadedView ?? emptyGraphView(nextModule.id));

        if (view !== loadedView) {
          await viewRepository.saveView(view);
        }

        writeLastModuleId(nextModule.id);

        set({
          module: nextModule,
          view,
          selectedNodeId: nextModule.nodes.find((node) => node.kind === "domain")?.id ?? null,
          selectedEdgeId: null,
          isLoaded: true,
          isDirty: false,
          lastSavedAt: nextModule.updatedAt,
          error: null,
          past: [],
          future: [],
          historyMergeKey: null,
        });

        await get().refreshModules();
      } catch (error) {
        set({ error: toMessage(error), isLoaded: true });
      }
    },

    createModule: async (name = "Untitled module") => {
      try {
        const nextModule = createEmptyModule(name);
        await moduleRepository.saveModule(nextModule);
        await get().openModule(nextModule.id);
      } catch (error) {
        set({ error: toMessage(error) });
      }
    },

    removeModule: async (moduleId) => {
      try {
        await moduleRepository.deleteModule(moduleId);
        await viewRepository.deleteView(moduleId);

        const library = await moduleRepository.loadAllModules();
        const remaining = summarize(library);
        set({ library, modules: remaining });

        if (get().module?.id !== moduleId) return;

        // Drop pending edits for the deleted module, or opening the next one
        // would flush them and write the file straight back.
        set({ isDirty: false });

        if (remaining.length > 0) {
          await get().openModule(remaining[0].id);
        } else {
          await get().createModule("Main module");
        }
      } catch (error) {
        set({ error: toMessage(error) });
      }
    },

    saveModule: async () => {
      const { module: current, view, isSaving } = get();
      if (!current || !view || isSaving) return;

      const revisionAtStart = get().revision;
      set({ isSaving: true, error: null });

      try {
        const updatedAt = new Date().toISOString();
        await moduleRepository.saveModule({ ...current, updatedAt });
        await viewRepository.saveView({ ...view, updatedAt });

        set((state) => ({
          isDirty: state.revision !== revisionAtStart,
          lastSavedAt: updatedAt,
        }));

        await get().refreshModules();
      } catch (error) {
        set({ error: toMessage(error) });
      } finally {
        set({ isSaving: false });
      }
    },

    refreshModules: async () => {
      try {
        const library = await moduleRepository.loadAllModules();
        set({ library, modules: summarize(library) });
      } catch (error) {
        set({ error: toMessage(error) });
      }
    },

    revealStorageFolder: async () => {
      try {
        await moduleRepository.revealStorageFolder?.();
      } catch (error) {
        set({ error: toMessage(error) });
      }
    },

    dismissError: () => set({ error: null }),

    selectNode: (nodeId) => set({ selectedNodeId: nodeId, selectedEdgeId: null }),

    selectEdge: (edgeId) => set({ selectedEdgeId: edgeId, selectedNodeId: null }),

    setModuleName: (name) =>
      mutate(
        (current, view) => ({ module: updateModuleName(current, name), view }),
        "module:name"
      ),

    addNode: () =>
      set((state) => {
        if (!state.module || !state.view) return state;

        const node = createDefaultNodeModel(`Node ${state.module.nodes.length + 1}`);
        const position = {
          x: 160 + state.module.nodes.length * 40,
          y: 120 + state.module.nodes.length * 30,
        };

        return {
          ...commit(state, {
            module: addNodeToGraph(state.module, node),
            view: updateNodePositionInView(state.view, node.id, position),
          }),
          selectedNodeId: node.id,
          selectedEdgeId: null,
        };
      }),

    updateNode: (node) =>
      mutate(
        (current, view) => ({ module: updateNodeInGraph(current, node), view }),
        `node:${node.id}`
      ),

    setNodeResources: (nodeId, direction, resources) =>
      mutate(
        (current, view) => ({
          module: setNodeResources(current, nodeId, direction, resources),
          view,
        }),
        `node:${nodeId}:${direction}`
      ),

    deleteNode: (nodeId) =>
      mutate((current, view) => ({ module: deleteNodeFromGraph(current, nodeId), view })),

    bindNode: (nodeId, moduleId, mapping) =>
      set((state) => {
        if (!state.module || !state.view) return state;

        const node = state.module.nodes.find((candidate) => candidate.id === nodeId);
        if (!node || isBoundaryNode(node)) return state;

        // A module that transitively contains this one would make the hierarchy,
        // and so aggregation and drill-down, meaningless.
        if (wouldCreateCycle(closureOf(state), state.module.id, moduleId)) {
          return { ...state, error: "That module already contains this one, so binding it would create a cycle." };
        }

        return commit(state, {
          module: updateNodeInGraph(state.module, { ...node, binding: { moduleId, ...mapping } }),
          view: state.view,
        });
      }),

    unbindNode: (nodeId) =>
      mutate((current, view) => {
        const node = current.nodes.find((candidate) => candidate.id === nodeId);
        if (!node) return { module: current, view };

        return { module: updateNodeInGraph(current, { ...node, binding: null }), view };
      }),

    createModuleFromNode: async (nodeId) => {
      const state = get();
      const node = state.module?.nodes.find((candidate) => candidate.id === nodeId);
      if (!state.module || !node || isBoundaryNode(node)) return;

      try {
        // The new module's signature *is* this usage's interface, ids and all,
        // which is what makes the mapping an identity.
        const created = reconcileBoundary({
          ...createEmptyModule(node.name || "Untitled module"),
          inputs: node.inputs,
          outputs: node.outputs,
        });

        await moduleRepository.saveModule(created);
        await get().refreshModules();

        get().bindNode(nodeId, created.id, identityMapping(node));
      } catch (error) {
        set({ error: toMessage(error) });
      }
    },

    connectFromHandles: (params) =>
      set((state) => {
        if (!state.module || !state.view) return state;
        if (!params.source || !params.target || params.source === params.target) return state;

        const sourceHandle = String(params.sourceHandle ?? "");
        const targetHandle = String(params.targetHandle ?? "");

        if (!sourceHandle.startsWith("out:")) return state;
        if (!targetHandle.startsWith("in:")) return state;

        const nextModule = connectResources(state.module, {
          id: makeId(),
          sourceNodeId: params.source,
          targetNodeId: params.target,
          sourceResourceId: sourceHandle.slice("out:".length),
          targetResourceId: targetHandle.slice("in:".length),
        });

        if (nextModule === state.module) return state;

        return commit(state, { module: nextModule, view: state.view });
      }),

    deleteEdge: (edgeId) =>
      mutate((current, view) => ({ module: deleteEdgeFromGraph(current, edgeId), view })),

    setEdgeDescription: (edgeId, description) =>
      mutate(
        (current, view) => ({ module: updateEdgeDescription(current, edgeId, description), view }),
        `edge:${edgeId}:description`
      ),

    setModuleResources: (direction, resources) =>
      mutate(
        (current, view) => ({ module: setModuleResources(current, direction, resources), view }),
        `module:${direction}`
      ),

    updateNodePosition: (nodeId, position) =>
      mutate(
        (current, view) => ({
          module: current,
          view: updateNodePositionInView(view, nodeId, position),
        }),
        `node:${nodeId}:position`
      ),

    undo: () =>
      set((state) => {
        const previous = state.past.at(-1);
        if (!previous || !state.module) return state;

        return {
          module: previous.module,
          view: previous.view,
          past: state.past.slice(0, -1),
          future: [{ module: state.module, view: state.view }, ...state.future].slice(
            0,
            HISTORY_LIMIT
          ),
          selectedNodeId: previous.module.nodes.some((node) => node.id === state.selectedNodeId)
            ? state.selectedNodeId
            : null,
          selectedEdgeId: previous.module.edges.some((edge) => edge.id === state.selectedEdgeId)
            ? state.selectedEdgeId
            : null,
          isDirty: true,
          revision: state.revision + 1,
          historyMergeKey: null,
        };
      }),

    redo: () =>
      set((state) => {
        const next = state.future[0];
        if (!next || !state.module) return state;

        return {
          module: next.module,
          view: next.view,
          past: [...state.past, { module: state.module, view: state.view }].slice(-HISTORY_LIMIT),
          future: state.future.slice(1),
          selectedNodeId: next.module.nodes.some((node) => node.id === state.selectedNodeId)
            ? state.selectedNodeId
            : null,
          selectedEdgeId: next.module.edges.some((edge) => edge.id === state.selectedEdgeId)
            ? state.selectedEdgeId
            : null,
          isDirty: true,
          revision: state.revision + 1,
          historyMergeKey: null,
        };
      }),
  };
});
