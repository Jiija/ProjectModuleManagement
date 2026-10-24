import { describe, expect, it } from "vitest";

import { aggregateSpaces } from "../aggregation";
import { closureFrom, wouldCreateCycle } from "../module-index";
import { reconcileBoundary } from "../module-boundary";
import { signatureKey, signatureOf } from "../signature";
import { validateModule } from "../graph-validation";
import { createSelfModules, GRAPH_EDITOR_ID } from "../self-module";

const modules = createSelfModules();
const closure = closureFrom(modules);
const editor = modules[0];

describe("the app as a module", () => {
  it("is already reconciled, so loading it changes nothing", () => {
    for (const candidate of modules) {
      expect(reconcileBoundary(candidate)).toBe(candidate);
    }
  });

  it("binds each built part without forming a cycle", () => {
    expect(editor.id).toBe(GRAPH_EDITOR_ID);

    for (const candidate of modules) {
      for (const node of candidate.nodes) {
        if (!node.binding) continue;
        expect(closure.has(node.binding.moduleId)).toBe(true);
        expect(wouldCreateCycle(closure, candidate.id, node.binding.moduleId)).toBe(false);
      }
    }
  });

  it("has no structural errors", () => {
    const errors = modules.flatMap((candidate) =>
      validateModule(candidate, closure).filter((issue) => issue.severity === "error"),
    );

    expect(errors).toEqual([]);
  });

  it("treats the two stores as interchangeable and leaves the browser store unbound", () => {
    const fileStore = modules.find((candidate) => candidate.id === "ge-file-store")!;
    const browserStore = modules.find((candidate) => candidate.id === "ge-browser-store")!;

    expect(signatureKey(signatureOf(fileStore))).toBe(signatureKey(signatureOf(browserStore)));
    expect(
      editor.nodes.find((node) => node.binding?.moduleId === "ge-browser-store"),
    ).toBeUndefined();
    expect(editor.nodes.find((node) => node.id === "store")?.binding?.moduleId).toBe(
      "ge-file-store",
    );
  });

  it("exchanges different resources, and does not rename one document along a pipeline", () => {
    const names = editor.edges.map((item) => {
      const source = editor.nodes.find((node) => node.id === item.sourceNodeId);
      return source?.outputs.find((resource) => resource.id === item.sourceResourceId)?.name;
    });

    expect(new Set(names)).toEqual(
      new Set(["Implementation", "Library", "Candidates", "Binding", "Context", "Report"]),
    );
    expect(names).not.toContain("Draft");
  });

  it("rolls a component's own work up under the editor", () => {
    const tasks = aggregateSpaces(closure, GRAPH_EDITOR_ID, { spaces: ["tasks"] });
    const texts = tasks.entries.map((entry) => entry.text).join("\n");

    expect(texts).toContain("[x] Group modules under one signature key");
    expect(texts).not.toContain("[ ]");
    expect(tasks.cycles).toEqual([]);

    const scoped = aggregateSpaces(closure, "ge-aggregation", { spaces: ["tasks"] });
    expect(scoped.entries).toHaveLength(1);
    expect(scoped.entries[0].text).toContain("Scope the report to the project root");
  });
});
