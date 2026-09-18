import { describe, expect, it } from "vitest";

import { aggregateSpaces, parseItems, pathKey, progressOf } from "../aggregation";
import { closureFrom } from "../module-index";
import type { ModuleModel, NodeModel, SpaceKey } from "../module-model";
import { bind, moduleWith, node, resource } from "./fixtures";

/** A node whose named spaces carry text. */
function withSpaces(target: NodeModel, spaces: Partial<Record<SpaceKey, string>>): NodeModel {
  return { ...target, spaces: { ...target.spaces, ...spaces } };
}

/**
 * root
 *  ├── outer-a → middle
 *  │              └── inner-x → leaf
 *  └── outer-b (unbound)
 */
function twoLevels(): ModuleModel[] {
  return [
    moduleWith("root", [
      bind(withSpaces(node("outer-a"), { tasks: "- Plan the work" }), "middle"),
      withSpaces(node("outer-b"), { tasks: "- Wait for the plan", requirements: "Be patient" }),
    ]),
    moduleWith("middle", [
      bind(withSpaces(node("inner-x"), { tasks: "- Build the thing" }), "leaf"),
    ]),
    moduleWith("leaf", [withSpaces(node("deep"), { tasks: "- [x] Done\n- [ ] Not done" })]),
  ];
}

const closure = (modules: ModuleModel[]) => closureFrom(modules);

const texts = (modules: ModuleModel[], rootId = "root", maxDepth?: number) =>
  aggregateSpaces(closure(modules), rootId, { spaces: ["tasks"], maxDepth }).entries.map(
    (entry) => entry.text,
  );

describe("aggregateSpaces", () => {
  it("reads depth-first in document order", () => {
    expect(texts(twoLevels())).toEqual([
      "- Plan the work",
      "- Build the thing",
      "- [x] Done\n- [ ] Not done",
      "- Wait for the plan",
    ]);
  });

  it("records the usages drilled through to each entry", () => {
    const result = aggregateSpaces(closure(twoLevels()), "root", { spaces: ["tasks"] });
    const deepest = result.entries[2];

    expect(deepest.path).toEqual([
      { moduleId: "root", nodeId: "outer-a", nodeName: "outer-a" },
      { moduleId: "middle", nodeId: "inner-x", nodeName: "inner-x" },
    ]);
    expect(deepest.moduleId).toBe("leaf");
    expect(pathKey(deepest.path)).toBe("root:outer-a>middle:inner-x");
    expect(result.entries[0].path).toEqual([]);
  });

  it("scopes to the root it is given", () => {
    expect(texts(twoLevels(), "middle")).toEqual([
      "- Build the thing",
      "- [x] Done\n- [ ] Not done",
    ]);
  });

  it("keeps shallower entries when maxDepth truncates", () => {
    expect(texts(twoLevels(), "root", 0)).toEqual(["- Plan the work", "- Wait for the plan"]);

    const result = aggregateSpaces(closure(twoLevels()), "root", { maxDepth: 0 });
    expect(result.truncated).toEqual([{ path: [], moduleId: "middle" }]);
  });

  it("collects only the spaces asked for", () => {
    const result = aggregateSpaces(closure(twoLevels()), "root", { spaces: ["requirements"] });

    expect(result.entries.map((entry) => entry.text)).toEqual(["Be patient"]);
  });

  it("skips empty spaces rather than emitting blanks", () => {
    const result = aggregateSpaces(closure([moduleWith("root", [node("bare")])]), "root");

    expect(result.entries).toEqual([]);
  });

  it("can leave unimplemented nodes out", () => {
    const result = aggregateSpaces(closure(twoLevels()), "root", {
      spaces: ["tasks"],
      includeUnbound: false,
    });

    expect(result.entries.map((entry) => entry.text)).not.toContain("- Wait for the plan");
  });

  it("excludes boundary nodes", () => {
    const boundary: NodeModel = {
      ...withSpaces(node("edge"), { tasks: "- Should never appear" }),
      kind: "boundaryInput",
      outputs: [resource("sig-in", "Order")],
    };

    const result = aggregateSpaces(closure([moduleWith("root", [boundary])]), "root");

    expect(result.entries).toEqual([]);
  });

  it("terminates on a cycle and reports where it turned back", () => {
    const cyclic = [
      moduleWith("root", [bind(withSpaces(node("a"), { tasks: "- Outer" }), "inner")]),
      moduleWith("inner", [bind(withSpaces(node("b"), { tasks: "- Inner" }), "root")]),
    ];

    const result = aggregateSpaces(closure(cyclic), "root", { spaces: ["tasks"] });

    expect(result.entries.map((entry) => entry.text)).toEqual(["- Outer", "- Inner"]);
    expect(result.cycles).toEqual([
      { path: [{ moduleId: "root", nodeId: "a", nodeName: "a" }], moduleId: "root" },
    ]);
  });

  it("reports a self-binding as a cycle", () => {
    const result = aggregateSpaces(
      closure([moduleWith("root", [bind(node("a"), "root")])]),
      "root",
    );

    expect(result.cycles).toEqual([{ path: [], moduleId: "root" }]);
  });

  it("walks the same module twice when it is used twice", () => {
    const modules = [
      moduleWith("root", [bind(node("a"), "shared"), bind(node("b"), "shared")]),
      moduleWith("shared", [withSpaces(node("work"), { tasks: "- Do it" })]),
    ];

    expect(texts(modules)).toEqual(["- Do it", "- Do it"]);
  });

  it("reports a binding onto a module that is not in the closure", () => {
    const result = aggregateSpaces(
      closure([moduleWith("root", [bind(node("a"), "gone")])]),
      "root",
    );

    expect(result.missing).toEqual([
      { path: [{ moduleId: "root", nodeId: "a", nodeName: "a" }], moduleId: "gone" },
    ]);
  });

  it("reports a missing root rather than throwing", () => {
    const result = aggregateSpaces(closure([]), "root");

    expect(result.entries).toEqual([]);
    expect(result.missing).toEqual([{ path: [], moduleId: "root" }]);
  });
});

describe("parseItems", () => {
  it("takes bullets, numbers and bare lines as items", () => {
    const items = parseItems("- Dash\n* Star\n1. Numbered\n2) Bracketed\nBare");

    expect(items.map((item) => item.text)).toEqual([
      "Dash",
      "Star",
      "Numbered",
      "Bracketed",
      "Bare",
    ]);
  });

  it("reads a checkbox as state, and its absence as no state", () => {
    const items = parseItems("- [x] Done\n- [X] Also done\n- [ ] Open\n- Plain");

    expect(items.map((item) => item.checked)).toEqual([true, true, false, undefined]);
  });

  it("drops blank lines and empty bullets", () => {
    expect(parseItems("- One\n\n   \n-   \n- Two")).toHaveLength(2);
  });

  it("gives each item a key that is stable within the text", () => {
    expect(parseItems("- One\n- Two").map((item) => item.id)).toEqual(["0", "1"]);
  });
});

describe("progressOf", () => {
  it("counts every item, and ticks only among those with a box", () => {
    expect(progressOf(["- [x] Done\n- [ ] Open", "- Untracked"])).toEqual({
      total: 3,
      checked: 1,
      tracked: 2,
    });
  });

  it("is empty over no text", () => {
    expect(progressOf([])).toEqual({ total: 0, checked: 0, tracked: 0 });
  });
});
