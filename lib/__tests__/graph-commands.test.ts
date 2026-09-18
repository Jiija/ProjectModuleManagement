import { describe, expect, it } from "vitest";

import {
  connectResources,
  deleteNodeFromGraph,
  setModuleResources,
  setNodeResources,
  updateEdgeDescription,
  updateNodeInGraph,
} from "../graph-commands";
import { reconcileBoundary } from "../module-boundary";
import { connectedModule, resource } from "./fixtures";

describe("setNodeResources", () => {
  it("drops edges whose output resource was deleted", () => {
    const moduleModel = setNodeResources(connectedModule(), "a", "outputs", []);

    expect(moduleModel.nodes[0].outputs).toEqual([]);
    expect(moduleModel.edges).toEqual([]);
  });

  it("drops edges whose input resource was deleted", () => {
    const moduleModel = setNodeResources(connectedModule(), "b", "inputs", []);

    expect(moduleModel.edges).toEqual([]);
  });

  it("keeps edges when a resource is only renamed", () => {
    const moduleModel = setNodeResources(connectedModule(), "a", "outputs", [
      resource("out1", "Renamed spec"),
    ]);

    expect(moduleModel.edges).toHaveLength(1);
  });

  it("leaves other nodes referentially identical", () => {
    const before = connectedModule();
    const after = setNodeResources(before, "a", "outputs", [resource("out1", "Spec")]);

    expect(after.nodes[1]).toBe(before.nodes[1]);
  });
});

describe("deleteNodeFromGraph", () => {
  it("removes the node and every edge touching it", () => {
    const moduleModel = deleteNodeFromGraph(connectedModule(), "a");

    expect(moduleModel.nodes.map((n) => n.id)).toEqual(["b"]);
    expect(moduleModel.edges).toEqual([]);
  });
});

describe("connectResources", () => {
  const params = {
    id: "e2",
    sourceNodeId: "a",
    targetNodeId: "b",
    sourceResourceId: "out1",
    targetResourceId: "in1",
  };

  it("returns the same module for a duplicate connection", () => {
    const before = connectedModule();

    expect(connectResources(before, params)).toBe(before);
  });

  it("adds an edge with an empty description", () => {
    const before = connectedModule();
    before.edges = [];

    const after = connectResources(before, params);

    expect(after.edges).toHaveLength(1);
    expect(after.edges[0].description).toBe("");
  });
});

describe("boundary node guard rails", () => {
  const withSignature = () =>
    reconcileBoundary({ ...connectedModule(), inputs: [resource("sig-in", "Order")] });

  it("refuses to delete a boundary node", () => {
    const before = withSignature();
    const boundaryId = before.nodes.find((node) => node.kind === "boundaryInput")!.id;

    expect(deleteNodeFromGraph(before, boundaryId)).toBe(before);
  });

  it("refuses to edit a boundary node's ports in place", () => {
    const before = withSignature();
    const boundaryId = before.nodes.find((node) => node.kind === "boundaryInput")!.id;

    expect(setNodeResources(before, boundaryId, "outputs", [])).toBe(before);
  });

  it("changes the signature through setModuleResources instead", () => {
    const before = withSignature();
    const after = setModuleResources(before, "inputs", []);

    expect(after.inputs).toEqual([]);
    expect(reconcileBoundary(after).nodes.some((node) => node.kind === "boundaryInput")).toBe(
      false
    );
  });
});

describe("commands as pure transformations", () => {
  it("never stamps updatedAt, which belongs to the repository", () => {
    const before = connectedModule();

    expect(updateEdgeDescription(before, "e1", "why").updatedAt).toBe(before.updatedAt);
    expect(deleteNodeFromGraph(before, "a").updatedAt).toBe(before.updatedAt);
    expect(
      updateNodeInGraph(before, { ...before.nodes[0], name: "Renamed" }).updatedAt
    ).toBe(before.updatedAt);
  });

  it("does not mutate the input module", () => {
    const before = connectedModule();
    const snapshot = JSON.stringify(before);

    setNodeResources(before, "a", "outputs", []);
    deleteNodeFromGraph(before, "a");

    expect(JSON.stringify(before)).toBe(snapshot);
  });
});
