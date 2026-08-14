import { beforeEach, describe, expect, it } from "vitest";

import { useGraphStore } from "../graph-store";
import { createDefaultGraphView } from "../graph-view-model";
import { connectedModule, resource } from "./fixtures";

function loadFixture() {
  const moduleModel = connectedModule();

  useGraphStore.setState({
    module: moduleModel,
    view: createDefaultGraphView(moduleModel),
    isLoaded: true,
    isDirty: false,
    revision: 0,
    past: [],
    future: [],
    historyMergeKey: null,
    historyMergedAt: 0,
    selectedNodeId: "a",
    selectedEdgeId: null,
  });

  return moduleModel;
}

beforeEach(() => {
  loadFixture();
});

describe("mutations", () => {
  it("marks the document dirty and bumps the revision", () => {
    useGraphStore.getState().addNode();

    const state = useGraphStore.getState();
    expect(state.isDirty).toBe(true);
    expect(state.revision).toBe(1);
    expect(state.module?.nodes).toHaveLength(3);
  });

  it("gives a new node a view position", () => {
    useGraphStore.getState().addNode();

    const state = useGraphStore.getState();
    const newNodeId = state.module!.nodes.at(-1)!.id;
    expect(state.view?.nodeViews[newNodeId]).toBeDefined();
  });

  it("clears selection that no longer resolves", () => {
    useGraphStore.getState().deleteNode("a");

    expect(useGraphStore.getState().selectedNodeId).toBeNull();
  });

  it("drops view entries for deleted nodes", () => {
    useGraphStore.getState().deleteNode("a");

    expect(useGraphStore.getState().view?.nodeViews.a).toBeUndefined();
  });

  it("deselects an edge that resource pruning removed", () => {
    useGraphStore.setState({ selectedEdgeId: "e1", selectedNodeId: null });
    useGraphStore.getState().setNodeResources("a", "outputs", []);

    const state = useGraphStore.getState();
    expect(state.module?.edges).toEqual([]);
    expect(state.selectedEdgeId).toBeNull();
  });

  it("ignores connections that are not resource handles", () => {
    const before = useGraphStore.getState().module;
    useGraphStore.getState().connectFromHandles({
      source: "a",
      target: "b",
      sourceHandle: null,
      targetHandle: null,
    });

    expect(useGraphStore.getState().module).toBe(before);
  });
});

describe("history", () => {
  it("restores the previous module on undo and reapplies it on redo", () => {
    useGraphStore.getState().addNode();
    const afterAdd = useGraphStore.getState().module;

    useGraphStore.getState().undo();
    expect(useGraphStore.getState().module?.nodes).toHaveLength(2);

    useGraphStore.getState().redo();
    expect(useGraphStore.getState().module).toBe(afterAdd);
  });

  it("restores view state alongside the module", () => {
    useGraphStore.getState().deleteNode("a");
    useGraphStore.getState().undo();

    expect(useGraphStore.getState().view?.nodeViews.a).toBeDefined();
  });

  it("collapses rapid edits to the same field into one undo step", () => {
    const store = useGraphStore.getState();
    store.setModuleName("N");
    store.setModuleName("Na");
    store.setModuleName("Nam");

    expect(useGraphStore.getState().past).toHaveLength(1);

    useGraphStore.getState().undo();
    expect(useGraphStore.getState().module?.name).toBe("Test module");
  });

  it("keeps edits to different fields as separate undo steps", () => {
    const store = useGraphStore.getState();
    store.setModuleName("Renamed");
    store.setNodeResources("a", "outputs", [resource("out1", "Spec"), resource("out2", "Extra")]);

    expect(useGraphStore.getState().past).toHaveLength(2);
  });

  it("clears the redo stack once a new edit is made", () => {
    useGraphStore.getState().addNode();
    useGraphStore.getState().undo();
    expect(useGraphStore.getState().future).toHaveLength(1);

    useGraphStore.getState().addNode();
    expect(useGraphStore.getState().future).toEqual([]);
  });

  it("does nothing when there is no history", () => {
    const before = useGraphStore.getState().module;
    useGraphStore.getState().undo();

    expect(useGraphStore.getState().module).toBe(before);
  });
});
