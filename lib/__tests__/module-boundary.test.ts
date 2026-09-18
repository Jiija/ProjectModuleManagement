import { describe, expect, it } from "vitest";

import { reconcileBoundary } from "../module-boundary";
import { setModuleResources } from "../graph-commands";
import type { ModuleModel } from "../module-model";
import { connectedModule, edge, resource } from "./fixtures";

/** A module whose signature declares one input and one output. */
function withSignature(): ModuleModel {
  return reconcileBoundary({
    ...connectedModule(),
    inputs: [resource("sig-in", "Order")],
    outputs: [resource("sig-out", "Invoice")],
  });
}

const boundaryInput = (moduleModel: ModuleModel) =>
  moduleModel.nodes.find((node) => node.kind === "boundaryInput");

const boundaryOutput = (moduleModel: ModuleModel) =>
  moduleModel.nodes.find((node) => node.kind === "boundaryOutput");

describe("reconcileBoundary", () => {
  it("leaves a module without a signature alone", () => {
    const before = connectedModule();

    expect(reconcileBoundary(before)).toBe(before);
  });

  it("mirrors the signature with the directions inverted", () => {
    const moduleModel = withSignature();

    // A module input is something the implementation draws from, so inside the
    // graph it is an output of the boundary node.
    expect(boundaryInput(moduleModel)?.outputs.map((r) => r.id)).toEqual(["sig-in"]);
    expect(boundaryInput(moduleModel)?.inputs).toEqual([]);
    expect(boundaryOutput(moduleModel)?.inputs.map((r) => r.id)).toEqual(["sig-out"]);
    expect(boundaryOutput(moduleModel)?.outputs).toEqual([]);
  });

  it("puts the interface at either end of the node order", () => {
    const kinds = withSignature().nodes.map((node) => node.kind);

    expect(kinds).toEqual(["boundaryInput", "domain", "domain", "boundaryOutput"]);
  });

  it("is idempotent and returns the same reference on a second pass", () => {
    const once = withSignature();

    expect(reconcileBoundary(once)).toBe(once);
  });

  it("keeps the same node id across reconciles, so edges survive", () => {
    const before = withSignature();
    const after = reconcileBoundary(setModuleResources(before, "inputs", [
      resource("sig-in", "Order"),
      resource("sig-in-2", "Coupon"),
    ]));

    expect(boundaryInput(after)?.id).toBe(boundaryInput(before)?.id);
    expect(boundaryInput(after)?.outputs.map((r) => r.id)).toEqual(["sig-in", "sig-in-2"]);
  });

  it("preserves edges when a signature resource is only renamed", () => {
    const before = withSignature();
    const inputNodeId = boundaryInput(before)!.id;

    const wired: ModuleModel = {
      ...before,
      edges: [...before.edges, edge("e-sig", inputNodeId, "sig-in", "b", "in1")],
    };

    const after = reconcileBoundary(setModuleResources(wired, "inputs", [
      resource("sig-in", "Renamed order"),
    ]));

    expect(after.edges.map((e) => e.id)).toContain("e-sig");
    expect(boundaryInput(after)?.outputs[0].name).toBe("Renamed order");
  });

  it("prunes the boundary port and its edges when a signature resource goes", () => {
    const before = withSignature();
    const inputNodeId = boundaryInput(before)!.id;

    const wired: ModuleModel = {
      ...before,
      edges: [...before.edges, edge("e-sig", inputNodeId, "sig-in", "b", "in1")],
    };

    const after = reconcileBoundary(setModuleResources(wired, "inputs", []));

    expect(boundaryInput(after)).toBeUndefined();
    expect(after.edges.map((e) => e.id)).not.toContain("e-sig");
    expect(after.edges.map((e) => e.id)).toContain("e1");
  });

  it("collapses duplicate boundary nodes left by a hand-edited file", () => {
    const seeded = withSignature();
    const extra = { ...boundaryInput(seeded)!, id: "stray" };

    const after = reconcileBoundary({
      ...seeded,
      nodes: [...seeded.nodes, extra],
      edges: [...seeded.edges, edge("e-stray", "stray", "sig-in", "b", "in1")],
    });

    expect(after.nodes.filter((node) => node.kind === "boundaryInput")).toHaveLength(1);
    expect(after.edges.map((e) => e.id)).not.toContain("e-stray");
  });
});
