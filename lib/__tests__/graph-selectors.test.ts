import { describe, expect, it } from "vitest";

import { getEdgeDisplay } from "../graph-selectors";
import { connectedModule } from "./fixtures";

describe("getEdgeDisplay", () => {
  it("includes node names so identical resource names stay distinguishable", () => {
    const moduleModel = connectedModule();
    const display = getEdgeDisplay(moduleModel, moduleModel.edges[0]);

    expect(display.detailedLabel).toBe("a · Spec → b · Spec");
    expect(display.isResolved).toBe(true);
  });

  it("reports an unresolved edge instead of silently showing a placeholder", () => {
    const moduleModel = connectedModule();
    moduleModel.nodes[1].inputs = [];

    const display = getEdgeDisplay(moduleModel, moduleModel.edges[0]);

    expect(display.isResolved).toBe(false);
    expect(display.targetResourceName).toBe("Unknown input");
  });
});
