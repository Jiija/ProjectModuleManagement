import { describe, expect, it } from "vitest";

import { SCHEMA_VERSION, createEmptyModule, createSeedModule } from "../module-model";
import { normalizeModule } from "../module-normalize";

describe("normalizeModule", () => {
  it("fills in a whole module from an empty document", () => {
    const normalized = normalizeModule({}, "fallback");

    expect(normalized).toMatchObject({
      schemaVersion: SCHEMA_VERSION,
      id: "fallback",
      name: "Untitled module",
      inputs: [],
      outputs: [],
      nodes: [],
      edges: [],
    });
    expect(normalized.updatedAt).toEqual(expect.any(String));
  });

  it("rejects a document that is not an object", () => {
    expect(normalizeModule(null, "fallback").id).toBe("fallback");
    expect(normalizeModule("nonsense", "fallback").nodes).toEqual([]);
    expect(normalizeModule([1, 2, 3], "fallback").nodes).toEqual([]);
  });

  it("defaults a pre-module node to an unbound domain node", () => {
    const legacy = {
      id: "main",
      name: "Main",
      nodes: [{ id: "a", name: "Collect", description: "", inputs: [], outputs: [] }],
      edges: [],
      updatedAt: "2024-01-01T00:00:00.000Z",
    };

    const node = normalizeModule(legacy, "main").nodes[0];

    expect(node.kind).toBe("domain");
    expect(node.binding).toBeNull();
    expect(node.spaces).toEqual({
      requirements: "",
      tasks: "",
      verification: "",
      stateTransitions: "",
    });
  });

  it("upgrades internalGraphId into a binding with an empty port mapping", () => {
    const legacy = { id: "main", nodes: [{ id: "a", internalGraphId: "inner" }] };

    const node = normalizeModule(legacy, "main").nodes[0];

    expect(node.binding).toEqual({ moduleId: "inner", inputs: {}, outputs: {} });
    expect(node).not.toHaveProperty("internalGraphId");
  });

  it("keeps a binding and its port mapping", () => {
    const stored = {
      id: "main",
      nodes: [
        {
          id: "a",
          binding: { moduleId: "inner", inputs: { "node-in": "module-in" }, outputs: {} },
        },
      ],
    };

    expect(normalizeModule(stored, "main").nodes[0].binding).toEqual({
      moduleId: "inner",
      inputs: { "node-in": "module-in" },
      outputs: {},
    });
  });

  it("reads the signature and drops values of the wrong shape", () => {
    const stored = {
      id: "main",
      inputs: [{ id: "in1", name: "Spec", contracts: [{ id: "c1", description: "json" }] }],
      outputs: "not an array",
      nodes: [{ id: "a", kind: "invented", spaces: { tasks: 42 } }],
    };

    const normalized = normalizeModule(stored, "main");

    expect(normalized.inputs[0]).toEqual({
      id: "in1",
      name: "Spec",
      description: "",
      contracts: [{ id: "c1", description: "json" }],
    });
    expect(normalized.outputs).toEqual([]);
    expect(normalized.nodes[0].kind).toBe("domain");
    expect(normalized.nodes[0].spaces.tasks).toBe("");
  });

  it("gives a node or resource without an id one, so it stays addressable", () => {
    const normalized = normalizeModule({ id: "main", nodes: [{ name: "No id" }] }, "main");

    expect(normalized.nodes[0].id).not.toBe("");
  });

  // The constructors and the normalizer are two descriptions of the same schema,
  // so a freshly built module must survive a round trip untouched.
  it("leaves modules built by the constructors unchanged", () => {
    for (const built of [createEmptyModule(), createSeedModule("main")]) {
      const roundTripped = normalizeModule(JSON.parse(JSON.stringify(built)), "fallback");

      expect(roundTripped).toEqual(built);
    }
  });
});
