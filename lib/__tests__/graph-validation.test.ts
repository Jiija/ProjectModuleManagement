import { describe, expect, it } from "vitest";

import { setNodeResources } from "../graph-commands";
import { getInvalidEdgeIds, validateModule } from "../graph-validation";
import { connectedModule, node, resource } from "./fixtures";

describe("validateModule", () => {
  it("reports nothing structural for a well-formed module", () => {
    const issues = validateModule(connectedModule());

    expect(issues.filter((issue) => issue.severity === "error")).toEqual([]);
  });

  it("flags an edge pointing at a resource that was deleted out from under it", () => {
    const moduleModel = connectedModule();
    // Bypass the pruning command to simulate a file edited outside the editor.
    moduleModel.nodes[0].outputs = [];

    const issues = validateModule(moduleModel);
    const errors = issues.filter((issue) => issue.severity === "error");

    expect(errors).toHaveLength(1);
    expect(getInvalidEdgeIds(issues)).toEqual(new Set(["e1"]));
  });

  it("produces no errors when resources are removed through the command", () => {
    const moduleModel = setNodeResources(connectedModule(), "a", "outputs", []);

    expect(validateModule(moduleModel).filter((issue) => issue.severity === "error")).toEqual([]);
  });

  it("warns about inputs with no producer", () => {
    const moduleModel = connectedModule();
    moduleModel.edges = [];

    const messages = validateModule(moduleModel).map((issue) => issue.message);

    expect(messages.some((message) => message.includes("has no producer"))).toBe(true);
  });

  it("warns about duplicate resource names on one node", () => {
    const moduleModel = connectedModule();
    moduleModel.nodes.push(
      node("c", { outputs: [resource("o1", "Spec"), resource("o2", "spec")] })
    );

    const messages = validateModule(moduleModel).map((issue) => issue.message);

    expect(messages.some((message) => message.includes("more than one output"))).toBe(true);
  });

  it("warns about isolated nodes only when there is something to connect to", () => {
    const single = connectedModule();
    single.nodes = [node("solo")];
    single.edges = [];

    expect(validateModule(single)).toEqual([]);
  });
});
