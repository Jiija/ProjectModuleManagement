import { describe, expect, it } from "vitest";

import {
  boundModuleIds,
  buildUsageIndex,
  closureFrom,
  loadClosure,
  rootModules,
  usagesOf,
  wouldCreateCycle,
} from "../module-index";
import type { ModuleModel, ModuleRepository, ModuleSummary } from "../module-model";
import { bind, moduleWith, node } from "./fixtures";

/** A repository over modules held in memory, so the loader can be tested. */
function fakeRepository(modules: ModuleModel[]): ModuleRepository {
  const byId = new Map(modules.map((module) => [module.id, module] as const));

  return {
    async loadModule(moduleId) {
      return byId.get(moduleId) ?? null;
    },
    async saveModule() {},
    async listModules(): Promise<ModuleSummary[]> {
      return modules.map(({ id, name, updatedAt }) => ({ id, name, updatedAt }));
    },
    async loadAllModules() {
      return modules;
    },
    async deleteModule() {},
    async getStorageFolder() {
      return "memory";
    },
  };
}

describe("boundModuleIds", () => {
  it("lists each bound module once, ignoring unbound nodes", () => {
    const host = moduleWith("host", [
      bind(node("a"), "inner"),
      bind(node("b"), "inner"),
      node("c"),
      bind(node("d"), "other"),
    ]);

    expect(boundModuleIds(host)).toEqual(["inner", "other"]);
  });
});

describe("loadClosure", () => {
  it("loads a module and everything it transitively binds", async () => {
    const repository = fakeRepository([
      moduleWith("root", [bind(node("a"), "middle")]),
      moduleWith("middle", [bind(node("b"), "leaf")]),
      moduleWith("leaf", [node("c")]),
    ]);

    const { modules, cycles, missing } = await loadClosure("root", repository);

    expect([...modules.keys()].sort()).toEqual(["leaf", "middle", "root"]);
    expect(cycles).toEqual([]);
    expect(missing).toEqual([]);
  });

  it("reports a three-module cycle instead of hanging", async () => {
    const repository = fakeRepository([
      moduleWith("a", [bind(node("n"), "b")]),
      moduleWith("b", [bind(node("n"), "c")]),
      moduleWith("c", [bind(node("n"), "a")]),
    ]);

    const { modules, cycles } = await loadClosure("a", repository);

    expect([...modules.keys()].sort()).toEqual(["a", "b", "c"]);
    expect(cycles).toEqual([["a", "b", "c", "a"]]);
  });

  it("reports a binding whose module is not in storage", async () => {
    const repository = fakeRepository([moduleWith("root", [bind(node("a"), "ghost")])]);

    const { missing } = await loadClosure("root", repository);

    expect(missing).toEqual(["ghost"]);
  });

  it("visits a module shared by two parents once", async () => {
    let loads = 0;
    const repository = fakeRepository([
      moduleWith("root", [bind(node("a"), "left"), bind(node("b"), "right")]),
      moduleWith("left", [bind(node("c"), "shared")]),
      moduleWith("right", [bind(node("d"), "shared")]),
      moduleWith("shared", [node("e")]),
    ]);

    const counted: ModuleRepository = {
      ...repository,
      async loadModule(moduleId) {
        loads += 1;
        return repository.loadModule(moduleId);
      },
    };

    await loadClosure("root", counted);

    expect(loads).toBe(4);
  });
});

describe("buildUsageIndex", () => {
  it("answers who uses a module, which the model never stores", () => {
    const closure = closureFrom([
      moduleWith("one", [bind(node("a"), "shared")]),
      moduleWith("two", [bind(node("b"), "shared"), node("c")]),
      moduleWith("shared", []),
    ]);

    const index = buildUsageIndex(closure);

    expect(usagesOf(index, "shared")).toEqual([
      { moduleId: "one", nodeId: "a" },
      { moduleId: "two", nodeId: "b" },
    ]);
    expect(usagesOf(index, "one")).toEqual([]);
  });
});

describe("wouldCreateCycle", () => {
  const closure = closureFrom([
    moduleWith("top", [bind(node("a"), "middle")]),
    moduleWith("middle", [bind(node("b"), "bottom")]),
    moduleWith("bottom", []),
  ]);

  it("refuses a module that transitively contains the host", () => {
    expect(wouldCreateCycle(closure, "bottom", "top")).toBe(true);
  });

  it("refuses binding a module into itself", () => {
    expect(wouldCreateCycle(closure, "middle", "middle")).toBe(true);
  });

  it("allows an unrelated module", () => {
    expect(wouldCreateCycle(closure, "top", "bottom")).toBe(false);
  });
});

describe("rootModules", () => {
  it("returns the modules nothing binds", () => {
    const closure = closureFrom([
      moduleWith("used-by-nobody", [bind(node("a"), "inner")]),
      moduleWith("inner", []),
      moduleWith("also-top", []),
    ]);

    expect(rootModules(closure).map((module) => module.id)).toEqual([
      "used-by-nobody",
      "also-top",
    ]);
  });
});
