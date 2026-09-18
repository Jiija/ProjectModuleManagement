import { describe, expect, it } from "vitest";

import {
  contextKey,
  createContext,
  currentModuleId,
  framesContain,
  popFrame,
  projectModuleId,
  pushFrame,
  setFocus,
  truncate,
} from "../context";

const threeDeep = () =>
  pushFrame(pushFrame(createContext("root"), { moduleId: "middle" }), { moduleId: "leaf" });

describe("frames", () => {
  it("starts rooted at the project with the canvas focused", () => {
    const context = createContext("root", "Root");

    expect(context.frames).toEqual([{ moduleId: "root", label: "Root" }]);
    expect(context.focus).toEqual({ kind: "canvas" });
    expect(currentModuleId(context)).toBe("root");
    expect(projectModuleId(context)).toBe("root");
  });

  it("tracks the current module as you drill in", () => {
    const context = threeDeep();

    expect(context.frames.map((frame) => frame.moduleId)).toEqual(["root", "middle", "leaf"]);
    expect(currentModuleId(context)).toBe("leaf");
    expect(projectModuleId(context)).toBe("root");
  });

  it("refuses to re-enter a module already on the path", () => {
    const context = threeDeep();

    expect(pushFrame(context, { moduleId: "middle" })).toBe(context);
    expect(framesContain(context, "middle")).toBe(true);
  });

  it("returns the canvas to the parent on pop, and never empties", () => {
    const popped = popFrame(threeDeep());
    expect(currentModuleId(popped)).toBe("middle");

    const root = popFrame(popFrame(popped));
    expect(root.frames).toHaveLength(1);
    expect(popFrame(root)).toBe(root);
  });

  it("truncates to the clicked crumb", () => {
    const context = truncate(threeDeep(), 0);

    expect(context.frames.map((frame) => frame.moduleId)).toEqual(["root"]);
  });

  it("ignores a truncate to the crumb already current", () => {
    const context = threeDeep();

    expect(truncate(context, 2)).toBe(context);
    expect(truncate(context, -1)).toBe(context);
  });

  it("drops a space focus when the path changes", () => {
    const focused = setFocus(threeDeep(), { kind: "space", nodeId: "n", space: "tasks" });

    expect(popFrame(focused).focus).toEqual({ kind: "canvas" });
    expect(truncate(focused, 0).focus).toEqual({ kind: "canvas" });
  });
});

describe("contextKey", () => {
  it("separates one path from another", () => {
    expect(contextKey(threeDeep())).not.toBe(contextKey(createContext("leaf")));
  });

  it("separates the surfaces within one module", () => {
    const context = createContext("root");
    const keys = [
      contextKey(context),
      contextKey(setFocus(context, { kind: "library" })),
      contextKey(setFocus(context, { kind: "report", space: "tasks" })),
      contextKey(setFocus(context, { kind: "space", nodeId: "n", space: "tasks" })),
      contextKey(setFocus(context, { kind: "space", nodeId: "n", space: "requirements" })),
    ];

    expect(new Set(keys).size).toBe(keys.length);
  });

  it("is stable for the same position", () => {
    expect(contextKey(threeDeep())).toBe(contextKey(threeDeep()));
  });
});
