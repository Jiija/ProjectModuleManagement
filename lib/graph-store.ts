import { create } from "zustand";
import type { Connection } from "@xyflow/react";

import {
  createDefaultNodeModel,
  createSeedGraph,
  makeId,
  type GraphModel,
  type GraphSummary,
  type NodeModel,
} from "./graph-model";
import type { GraphViewModel } from "./graph-view-model";
import { createDefaultGraphView } from "./graph-view-model";
import { TauriGraphRepository } from "./tauri-graph-repository";
import { LocalStorageGraphViewRepository } from "./local-storage-graph-view-repository";
import {
  addNodeToGraph,
  connectResources,
  deleteEdgeFromGraph,
  deleteNodeFromGraph,
  removeEdgeFromView,
  removeNodeFromView,
  updateEdgeDescription,
  updateGraphName,
  updateNodeInGraph,
  updateNodePositionInView,
} from "./graph-commands";

const graphRepository = new TauriGraphRepository();
const viewRepository = new LocalStorageGraphViewRepository();

type GraphStore = {
  graph: GraphModel | null;
  view: GraphViewModel | null;
  storageFolder: string;
  savedGraphs: GraphSummary[];
  isLoaded: boolean;
  isSaving: boolean;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;

  loadGraph: (graphId: string) => Promise<void>;
  saveGraph: () => Promise<void>;
  refreshGraphs: () => Promise<void>;

  selectNode: (nodeId: string | null) => void;
  selectEdge: (edgeId: string | null) => void;

  setGraphName: (name: string) => void;
  addNode: () => void;
  updateNode: (node: NodeModel) => void;
  deleteNode: (nodeId: string) => void;

  connectFromHandles: (params: Connection) => void;
  deleteEdge: (edgeId: string) => void;
  setEdgeDescription: (edgeId: string, description: string) => void;

  updateNodePosition: (nodeId: string, position: { x: number; y: number }) => void;
};

export const useGraphStore = create<GraphStore>((set, get) => ({
  graph: null,
  view: null,
  storageFolder: "",
  savedGraphs: [],
  isLoaded: false,
  isSaving: false,
  selectedNodeId: null,
  selectedEdgeId: null,

  loadGraph: async (graphId) => {
    const folder = await graphRepository.getStorageFolder();
    const loadedGraph = await graphRepository.loadGraph(graphId);
    const graph = loadedGraph ?? createSeedGraph();

    if (!loadedGraph) {
      await graphRepository.saveGraph(graph);
    }

    const loadedView = await viewRepository.loadView(graph.id);
    const view = loadedView ?? createDefaultGraphView(graph);

    if (!loadedView) {
      await viewRepository.saveView(view);
    }

    set({
      graph,
      view,
      storageFolder: folder,
      selectedNodeId: graph.nodes[0]?.id ?? null,
      selectedEdgeId: null,
      isLoaded: true,
    });

    await get().refreshGraphs();
  },

  saveGraph: async () => {
    const { graph, view } = get();
    if (!graph || !view) return;

    set({ isSaving: true });
    try {
      await graphRepository.saveGraph({
        ...graph,
        updatedAt: new Date().toISOString(),
      });
      await viewRepository.saveView({
        ...view,
        updatedAt: new Date().toISOString(),
      });
      await get().refreshGraphs();
    } finally {
      set({ isSaving: false });
    }
  },

  refreshGraphs: async () => {
    const savedGraphs = await graphRepository.listGraphs?.();
    set({ savedGraphs: savedGraphs ?? [] });
  },

  selectNode: (nodeId) =>
    set({
      selectedNodeId: nodeId,
      selectedEdgeId: null,
    }),

  selectEdge: (edgeId) =>
    set({
      selectedEdgeId: edgeId,
      selectedNodeId: null,
    }),

  setGraphName: (name) =>
    set((state) => {
      if (!state.graph) return state;
      return { graph: updateGraphName(state.graph, name) };
    }),

  addNode: () =>
    set((state) => {
      if (!state.graph || !state.view) return state;

      const node = createDefaultNodeModel(`Node ${state.graph.nodes.length + 1}`);
      const position = {
        x: 160 + state.graph.nodes.length * 40,
        y: 120 + state.graph.nodes.length * 30,
      };

      return {
        graph: addNodeToGraph(state.graph, node),
        view: updateNodePositionInView(state.view, node.id, position),
        selectedNodeId: node.id,
        selectedEdgeId: null,
      };
    }),

  updateNode: (node) =>
    set((state) => {
      if (!state.graph) return state;
      return { graph: updateNodeInGraph(state.graph, node) };
    }),

  deleteNode: (nodeId) =>
    set((state) => {
      if (!state.graph || !state.view) return state;

      return {
        graph: deleteNodeFromGraph(state.graph, nodeId),
        view: removeNodeFromView(state.view, nodeId),
        selectedNodeId: state.selectedNodeId === nodeId ? null : state.selectedNodeId,
      };
    }),

  connectFromHandles: (params) =>
    set((state) => {
      if (!state.graph) return state;
      if (!params.source || !params.target || params.source === params.target) return state;

      const sourceHandle = String(params.sourceHandle ?? "");
      const targetHandle = String(params.targetHandle ?? "");

      if (!sourceHandle.startsWith("out:")) return state;
      if (!targetHandle.startsWith("in:")) return state;

      const sourceResourceId = sourceHandle.replace(/^out:/, "");
      const targetResourceId = targetHandle.replace(/^in:/, "");

      return {
        graph: connectResources(state.graph, {
          id: `e-${params.source}-${params.target}-${sourceResourceId}-${targetResourceId}-${makeId()}`,
          sourceNodeId: params.source,
          targetNodeId: params.target,
          sourceResourceId,
          targetResourceId,
        }),
      };
    }),

  deleteEdge: (edgeId) =>
    set((state) => {
      if (!state.graph || !state.view) return state;

      return {
        graph: deleteEdgeFromGraph(state.graph, edgeId),
        view: removeEdgeFromView(state.view, edgeId),
        selectedEdgeId: state.selectedEdgeId === edgeId ? null : state.selectedEdgeId,
      };
    }),

  setEdgeDescription: (edgeId, description) =>
    set((state) => {
      if (!state.graph) return state;
      return { graph: updateEdgeDescription(state.graph, edgeId, description) };
    }),

  updateNodePosition: (nodeId, position) =>
    set((state) => {
      if (!state.view) return state;
      return { view: updateNodePositionInView(state.view, nodeId, position) };
    }),
}));
