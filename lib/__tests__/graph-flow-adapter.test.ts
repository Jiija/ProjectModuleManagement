import { describe, expect, it } from "vitest";

import { updateNodeInGraph } from "../graph-commands";
import { graphToFlow, mergeFlowEdges, mergeFlowNodes } from "../graph-flow-adapter";
import { createDefaultGraphView } from "../graph-view-model";
import { connectedModule } from "./fixtures";

const noSelection = { nodeId: null, edgeId: null };

describe("graphToFlow", () => {
  it("stamps selection from the store rather than leaving it to React Flow", () => {
    const moduleModel = connectedModule();
    const view = createDefaultGraphView(moduleModel);

    const flow = graphToFlow(moduleModel, view, { nodeId: "b", edgeId: null });

    expect(flow.nodes.find((node) => node.id === "b")?.selected).toBe(true);
    expect(flow.nodes.find((node) => node.id === "a")?.selected).toBe(false);
  });

  it("encodes resources in handle ids", () => {
    const moduleModel = connectedModule();
    const flow = graphToFlow(moduleModel, createDefaultGraphView(moduleModel), noSelection);

    expect(flow.edges[0].sourceHandle).toBe("out:out1");
    expect(flow.edges[0].targetHandle).toBe("in:in1");
  });

  it("marks edges reported as invalid", () => {
    const moduleModel = connectedModule();
    const flow = graphToFlow(
      moduleModel,
      createDefaultGraphView(moduleModel),
      noSelection,
      new Set(["e1"])
    );

    expect(flow.edges[0].style).toBeDefined();
  });
});

describe("mergeFlowNodes", () => {
  it("reuses flow objects for nodes that did not change", () => {
    const moduleModel = connectedModule();
    const view = createDefaultGraphView(moduleModel);
    const first = graphToFlow(moduleModel, view, noSelection);

    const editedGraph = updateNodeInGraph(moduleModel, { ...moduleModel.nodes[0], name: "Renamed" });
    const second = graphToFlow(editedGraph, view, noSelection);
    const merged = mergeFlowNodes(first.nodes, second.nodes);

    expect(merged[1]).toBe(first.nodes[1]);
    expect(merged[0]).not.toBe(first.nodes[0]);
  });

  it("replaces a node when it becomes selected", () => {
    const moduleModel = connectedModule();
    const view = createDefaultGraphView(moduleModel);
    const first = graphToFlow(moduleModel, view, noSelection);
    const second = graphToFlow(moduleModel, view, { nodeId: "a", edgeId: null });

    const merged = mergeFlowNodes(first.nodes, second.nodes);

    expect(merged[0].selected).toBe(true);
    expect(merged[1]).toBe(first.nodes[1]);
  });
});

describe("mergeFlowEdges", () => {
  it("reuses edges that did not change", () => {
    const moduleModel = connectedModule();
    const view = createDefaultGraphView(moduleModel);
    const first = graphToFlow(moduleModel, view, noSelection);
    const second = graphToFlow(moduleModel, view, noSelection);

    expect(mergeFlowEdges(first.edges, second.edges)[0]).toBe(first.edges[0]);
  });
});
