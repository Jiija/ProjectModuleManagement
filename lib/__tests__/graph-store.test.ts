import { beforeEach, describe, expect, it } from "vitest";

import { useGraphStore } from "../graph-store";
import { createDefaultGraphView } from "../graph-view-model";
import { bind, connectedModule, moduleWith, node, resource } from "./fixtures";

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

describe("the module boundary", () => {
  it("mirrors a new signature resource into the graph and the view", () => {
    useGraphStore.getState().setModuleResources("inputs", [resource("sig-in", "Order")]);

    const state = useGraphStore.getState();
    const boundary = state.module!.nodes.find((node) => node.kind === "boundaryInput");

    expect(boundary?.outputs.map((r) => r.id)).toEqual(["sig-in"]);
    expect(state.view?.nodeViews[boundary!.id]).toBeDefined();
  });

  it("takes the boundary node away again when the signature empties", () => {
    const store = useGraphStore.getState();
    store.setModuleResources("inputs", [resource("sig-in", "Order")]);
    store.setModuleResources("inputs", []);

    const state = useGraphStore.getState();
    expect(state.module!.nodes.some((node) => node.kind === "boundaryInput")).toBe(false);
    expect(Object.keys(state.view!.nodeViews)).toEqual(["a", "b"]);
  });

  it("will not delete a boundary node through the delete action", () => {
    useGraphStore.getState().setModuleResources("inputs", [resource("sig-in", "Order")]);
    const boundaryId = useGraphStore
      .getState()
      .module!.nodes.find((node) => node.kind === "boundaryInput")!.id;

    useGraphStore.getState().deleteNode(boundaryId);

    expect(
      useGraphStore.getState().module!.nodes.some((node) => node.id === boundaryId)
    ).toBe(true);
  });
});

describe("binding", () => {
  const inner = moduleWith("inner", []);

  beforeEach(() => {
    useGraphStore.setState({ library: [inner], error: null });
  });

  it("records the module and its port mapping on the node", () => {
    useGraphStore.getState().bindNode("a", "inner", { inputs: {}, outputs: { out1: "m-out" } });

    const node = useGraphStore.getState().module!.nodes.find((n) => n.id === "a");
    expect(node?.binding).toEqual({
      moduleId: "inner",
      inputs: {},
      outputs: { out1: "m-out" },
    });
  });

  it("leaves every edge intact when a node is rebound", () => {
    const store = useGraphStore.getState();
    store.bindNode("a", "inner", { inputs: {}, outputs: {} });
    useGraphStore.setState({ library: [inner, moduleWith("other", [])] });
    useGraphStore.getState().bindNode("a", "other", { inputs: {}, outputs: {} });

    const state = useGraphStore.getState();
    expect(state.module!.nodes.find((n) => n.id === "a")?.binding?.moduleId).toBe("other");
    expect(state.module!.edges.map((e) => e.id)).toEqual(["e1"]);
  });

  it("refuses a module that already contains this one", () => {
    useGraphStore.setState({
      library: [moduleWith("outer", [bind(node("x"), "test")])],
    });

    useGraphStore.getState().bindNode("a", "outer", { inputs: {}, outputs: {} });

    const state = useGraphStore.getState();
    expect(state.module!.nodes.find((n) => n.id === "a")?.binding).toBeNull();
    expect(state.error).toMatch(/cycle/i);
  });

  it("refuses to bind a boundary node", () => {
    useGraphStore.getState().setModuleResources("inputs", [resource("sig-in", "Order")]);
    const boundaryId = useGraphStore
      .getState()
      .module!.nodes.find((n) => n.kind === "boundaryInput")!.id;

    useGraphStore.getState().bindNode(boundaryId, "inner", { inputs: {}, outputs: {} });

    expect(
      useGraphStore.getState().module!.nodes.find((n) => n.id === boundaryId)?.binding
    ).toBeNull();
  });

  it("clears the binding on unbind", () => {
    const store = useGraphStore.getState();
    store.bindNode("a", "inner", { inputs: {}, outputs: {} });
    useGraphStore.getState().unbindNode("a");

    expect(useGraphStore.getState().module!.nodes.find((n) => n.id === "a")?.binding).toBeNull();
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
