import { describe, expect, it } from "vitest";

import { setNodeResources } from "../graph-commands";
import { getInvalidEdgeIds, validateModule } from "../graph-validation";
import { reconcileBoundary } from "../module-boundary";
import { closureFrom } from "../module-index";
import type { NodeModel } from "../module-model";
import { bind, connectedModule, edge, moduleWith, node, resource } from "./fixtures";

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

    expect(validateModule(single).filter((issue) => issue.severity === "warning")).toEqual([]);
  });
});

describe("validateModule on bindings", () => {
  const hostWith = (bound: NodeModel) => moduleWith("host", [bound]);

  it("says an unbound node is not implemented yet, without crying error", () => {
    const issues = validateModule(hostWith(node("a")));
    const unimplemented = issues.filter((issue) => issue.id.startsWith("unimplemented-node"));

    expect(unimplemented).toHaveLength(1);
    expect(unimplemented[0].severity).toBe("info");
  });

  it("stays quiet about bindings when given no closure to check against", () => {
    const issues = validateModule(hostWith(bind(node("a"), "ghost")));

    expect(issues.filter((issue) => issue.severity === "error")).toEqual([]);
  });

  it("flags a binding whose module has left storage", () => {
    const host = hostWith(bind(node("a"), "ghost"));
    const issues = validateModule(host, closureFrom([host]));

    expect(issues.some((issue) => issue.message.includes("no longer in storage"))).toBe(true);
  });

  it("flags a mapping onto ports the bound module no longer has", () => {
    const usage = {
      ...node("a", { outputs: [resource("o1", "Invoice")] }),
      binding: { moduleId: "inner", inputs: {}, outputs: { o1: "gone" } },
    };
    const inner = { ...moduleWith("inner", []), outputs: [resource("kept", "Invoice")] };
    const host = hostWith(usage);

    const issues = validateModule(host, closureFrom([host, inner]));

    expect(issues.some((issue) => issue.message.includes("no longer has"))).toBe(true);
  });

  it("flags a bound module that no longer satisfies the usage", () => {
    const usage = bind(node("a", { outputs: [resource("o1", "Invoice")] }), "inner");
    const inner = moduleWith("inner", []);
    const host = hostWith(usage);

    const issues = validateModule(host, closureFrom([host, inner]));

    expect(
      issues.some((issue) => issue.message.includes("no longer satisfies") && issue.message.includes("Invoice"))
    ).toBe(true);
  });

  it("accepts a compatible binding", () => {
    const usage = bind(node("a", { outputs: [resource("o1", "Invoice")] }), "inner");
    const inner = { ...moduleWith("inner", []), outputs: [resource("m-out", "Invoice")] };
    const host = hostWith(usage);

    const issues = validateModule(host, closureFrom([host, inner]));

    expect(issues.filter((issue) => issue.severity === "error")).toEqual([]);
  });
});

describe("validateModule on the module boundary", () => {
  const withSignature = () =>
    reconcileBoundary({
      ...connectedModule(),
      inputs: [resource("sig-in", "Order")],
      outputs: [resource("sig-out", "Invoice")],
    });

  it("treats an output the module promises but nothing produces as an error", () => {
    const messages = validateModule(withSignature())
      .filter((issue) => issue.severity === "error")
      .map((issue) => issue.message);

    expect(messages).toEqual([
      'The module promises output "Invoice" but nothing inside produces it.',
    ]);
  });

  it("only warns about an input nothing draws from", () => {
    const issues = validateModule(withSignature()).filter((issue) =>
      issue.message.includes('Module input "Order"')
    );

    expect(issues).toHaveLength(1);
    expect(issues[0].severity).toBe("warning");
  });

  it("goes quiet once the boundary is wired up", () => {
    const moduleModel = withSignature();
    const inputNodeId = moduleModel.nodes.find((n) => n.kind === "boundaryInput")!.id;
    const outputNodeId = moduleModel.nodes.find((n) => n.kind === "boundaryOutput")!.id;

    const wired = {
      ...moduleModel,
      edges: [
        ...moduleModel.edges,
        edge("e-in", inputNodeId, "sig-in", "a", "extra-in"),
        edge("e-out", "b", "extra-out", outputNodeId, "sig-out"),
      ],
      nodes: moduleModel.nodes.map((n) => {
        if (n.id === "a") return { ...n, inputs: [resource("extra-in", "Order")] };
        if (n.id === "b") return { ...n, outputs: [resource("extra-out", "Invoice")] };
        return n;
      }),
    };

    const messages = validateModule(wired).map((issue) => issue.message);

    expect(messages.some((message) => message.includes("promises output"))).toBe(false);
    expect(messages.some((message) => message.includes("Module input"))).toBe(false);
  });

  it("does not warn that a boundary node is isolated or unfed on its own terms", () => {
    const messages = validateModule(withSignature()).map((issue) => issue.message);

    expect(messages.some((message) => message.includes("Module inputs"))).toBe(false);
    expect(messages.some((message) => message.includes("has no producer"))).toBe(false);
  });

  it("reports a boundary node that has drifted from the signature", () => {
    const drifted = withSignature();
    drifted.inputs = [resource("renamed-id", "Order")];

    const errors = validateModule(drifted).filter((issue) => issue.severity === "error");

    expect(errors.some((issue) => issue.message.includes("no longer matches"))).toBe(true);
  });

  it("warns about duplicate names in the signature itself", () => {
    const duplicated = reconcileBoundary({
      ...connectedModule(),
      inputs: [resource("sig-in", "Order"), resource("sig-in-2", "order")],
    });

    const messages = validateModule(duplicated).map((issue) => issue.message);

    expect(
      messages.some((message) => message.includes("signature has more than one input"))
    ).toBe(true);
  });
});
