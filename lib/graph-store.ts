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
import {
  emptyGraphView,
  reconcileView,
  type GraphViewModel,
  type ViewportModel,
} from "./graph-view-model";
import { reconcileBoundary } from "./module-boundary";
import {
  contextKey,
  createContext,
  currentModuleId,
  pushFrame,
  setFocus,
  truncate,
  type Context,
  type Focus,
} from "./context";
import { createGraphViewRepository, createModuleRepository } from "./repositories";
import { createSelfModules, createSelfViews, GRAPH_EDITOR_ID } from "./self-module";
import {
  readActiveProjectId,
  readLastModuleId,
  writeActiveProjectId,
  writeLastModuleId,
} from "./preferences";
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

type Selection = {
  nodeId: string | null;
  edgeId: string | null;
};

type GraphStore = {
  module: ModuleModel | null;
  view: GraphViewModel | null;
  /** Which module is the root of the drill-down; null means browsing. */
  activeProject: string | null;
  /** Remembered navigation per project, so switching back returns you to it. */
  contexts: Record<string, Context>;
  /** Remembered selection per context key. */
  selections: Record<string, Selection>;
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
  openProject: (moduleId: string) => Promise<void>;
  closeProject: () => Promise<void>;
  drillIntoNode: (nodeId: string) => Promise<void>;
  goToCrumb: (index: number) => Promise<void>;
  focusOn: (focus: Focus) => Promise<void>;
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
    resources: ResourceModel[],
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
  updateViewport: (viewport: ViewportModel) => void;

  undo: () => void;
  redo: () => void;
};

const toMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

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

/** Debounced, document-independent write of view state. */
let viewSaveTimer: ReturnType<typeof setTimeout> | null = null;

function persistViewSoon(view: GraphViewModel) {
  if (viewSaveTimer) clearTimeout(viewSaveTimer);
  viewSaveTimer = setTimeout(() => void viewRepository.saveView(view), 600);
}

export const useGraphStore = create<GraphStore>((set, get) => {
  const currentContext = (state: GraphStore): Context | null =>
    state.activeProject ? (state.contexts[state.activeProject] ?? null) : null;

  /** Selection is per position, so it is banked before every navigation. */
  const rememberSelection = (state: GraphStore): Record<string, Selection> => {
    const context = currentContext(state);
    if (!context) return state.selections;

    return {
      ...state.selections,
      [contextKey(context)]: { nodeId: state.selectedNodeId, edgeId: state.selectedEdgeId },
    };
  };

  /**
   * Moves to a position within the active project, loading the document if the
   * frame changed and restoring whatever was selected there last time.
   */
  const navigateTo = async (next: Context) => {
    const state = get();
    const projectId = state.activeProject;
    if (!projectId) return;

    const remembered = state.selections[contextKey(next)];

    set({
      contexts: { ...state.contexts, [projectId]: next },
      selections: rememberSelection(state),
    });

    if (state.module?.id !== currentModuleId(next)) {
      await get().openModule(currentModuleId(next));
    }

    // Only override the freshly opened module's default selection when this
    // position has actually been visited before.
    if (remembered) {
      set({ selectedNodeId: remembered.nodeId, selectedEdgeId: remembered.edgeId });
    }
  };

  /** Wraps a pure graph command so actions stay one-liners. */
  const mutate = (
    transform: (module: ModuleModel, view: GraphViewModel) => Snapshot,
    mergeKey?: string,
  ) =>
    set((state) => {
      if (!state.module || !state.view) return state;
      return commit(state, transform(state.module, state.view), mergeKey);
    });

  return {
    module: null,
    view: null,
    activeProject: null,
    contexts: {},
    selections: {},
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
          const [folder, loaded] = await Promise.all([
            moduleRepository.getStorageFolder(),
            moduleRepository.loadAllModules(),
          ]);

          // The editor, described as a module. Only when it is absent, so a copy
          // the user has since edited is never overwritten.
          let library = loaded;
          if (!library.some((candidate) => candidate.id === GRAPH_EDITOR_ID)) {
            for (const candidate of createSelfModules()) {
              if (!library.some((existing) => existing.id === candidate.id)) {
                await moduleRepository.saveModule(candidate);
              }
            }
            for (const view of createSelfViews()) {
              if (!(await viewRepository.loadView(view.graphId))) {
                await viewRepository.saveView(view);
              }
            }
            library = await moduleRepository.loadAllModules();
          }

          const modules = summarize(library);

          set({
            storageFolder: folder,
            library,
            modules,
            canRevealStorageFolder: typeof moduleRepository.revealStorageFolder === "function",
          });

          const stored = (id: string | null) =>
            id && modules.some((summary) => summary.id === id) ? id : null;

          const projectId =
            stored(readActiveProjectId()) ??
            stored(readLastModuleId()) ??
            stored(GRAPH_EDITOR_ID) ??
            modules[0]?.id ??
            "main";

          await get().openProject(projectId);
        } catch (error) {
          set({ error: toMessage(error), isLoaded: true });
        }
      })();

      return initializePromise;
    },

    openProject: async (moduleId) => {
      const state = get();
      const label = state.library.find((candidate) => candidate.id === moduleId)?.name;

      set({
        activeProject: moduleId,
        contexts: {
          ...state.contexts,
          [moduleId]: state.contexts[moduleId] ?? createContext(moduleId, label),
        },
        selections: rememberSelection(state),
      });

      writeActiveProjectId(moduleId);

      await navigateTo(get().contexts[moduleId]);
    },

    closeProject: async () => {
      // Browsing reads the stored library, so unsaved edits are flushed on the
      // way out rather than being invisible there.
      if (get().isDirty) await get().saveModule();

      set((state) => ({ activeProject: null, selections: rememberSelection(state) }));
      writeActiveProjectId(null);
    },

    drillIntoNode: async (nodeId) => {
      const state = get();
      const context = currentContext(state);
      const binding = state.module?.nodes.find((candidate) => candidate.id === nodeId)?.binding;

      // An unbound node has nothing to drill into; the inspector offers
      // bind-or-create instead.
      if (!context || !binding) return;

      const next = pushFrame(context, {
        moduleId: binding.moduleId,
        enteredViaNodeId: nodeId,
        label: state.library.find((candidate) => candidate.id === binding.moduleId)?.name,
      });

      if (next === context) {
        set({ error: "That module is already open further up the breadcrumb." });
        return;
      }

      await navigateTo(next);
    },

    goToCrumb: async (index) => {
      const context = currentContext(get());
      if (!context) return;

      const next = truncate(context, index);
      if (next !== context) await navigateTo(next);
    },

    focusOn: async (focus) => {
      const context = currentContext(get());
      if (!context) return;

      await navigateTo(setFocus(context, focus));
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
          loaded ?? createSeedModule(isValidModuleId(moduleId) ? moduleId : "main"),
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
        await get().refreshModules();
        await get().openProject(nextModule.id);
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

        // Remembered navigation through the deleted module cannot be honoured, so
        // it is cut back to the last frame that still exists. A project rooted at
        // it is dropped outright.
        set((state) => ({
          library,
          modules: remaining,
          contexts: Object.fromEntries(
            Object.entries(state.contexts)
              .filter(([projectId]) => projectId !== moduleId)
              .map(([projectId, context]) => {
                const depth = context.frames.findIndex((frame) => frame.moduleId === moduleId);
                return [projectId, depth === -1 ? context : truncate(context, depth - 1)];
              }),
          ),
        }));

        const state = get();
        const projectGone = state.activeProject === moduleId;
        if (state.module?.id !== moduleId && !projectGone) return;

        // Pending edits to the deleted module are dropped, or opening the next one
        // would flush them and write the file straight back.
        set({ isDirty: false });

        if (!projectGone && state.activeProject) {
          await navigateTo(state.contexts[state.activeProject]);
        } else if (remaining.length > 0) {
          await get().openProject(remaining[0].id);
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
      mutate((current, view) => ({ module: updateModuleName(current, name), view }), "module:name"),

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
        `node:${node.id}`,
      ),

    setNodeResources: (nodeId, direction, resources) =>
      mutate(
        (current, view) => ({
          module: setNodeResources(current, nodeId, direction, resources),
          view,
        }),
        `node:${nodeId}:${direction}`,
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
          return {
            ...state,
            error: "That module already contains this one, so binding it would create a cycle.",
          };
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
        `edge:${edgeId}:description`,
      ),

    setModuleResources: (direction, resources) =>
      mutate(
        (current, view) => ({ module: setModuleResources(current, direction, resources), view }),
        `module:${direction}`,
      ),

    updateNodePosition: (nodeId, position) =>
      mutate(
        (current, view) => ({
          module: current,
          view: updateNodePositionInView(view, nodeId, position),
        }),
        `node:${nodeId}:position`,
      ),

    // Panning and zooming say nothing about the module, so this deliberately
    // bypasses the commit seam: no dirty flag, no undo entry, no new updatedAt.
    updateViewport: (viewport) =>
      set((state) => {
        if (!state.view) return state;

        const view = { ...state.view, viewport };
        persistViewSoon(view);
        return { view };
      }),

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
            HISTORY_LIMIT,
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
