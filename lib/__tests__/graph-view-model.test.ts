import { describe, expect, it } from "vitest";

import { createDefaultGraphView, emptyGraphView, reconcileView } from "../graph-view-model";
import { connectedModule } from "./fixtures";

describe("reconcileView", () => {
  it("gives every node a position", () => {
    const moduleModel = connectedModule();
    const view = createDefaultGraphView(moduleModel);

    expect(Object.keys(view.nodeViews).sort()).toEqual(["a", "b"]);
  });

  it("returns the same reference when nothing needs fixing", () => {
    const moduleModel = connectedModule();
    const view = createDefaultGraphView(moduleModel);

    expect(reconcileView(moduleModel, view)).toBe(view);
  });

  it("fills in positions for nodes the view has never seen", () => {
    const moduleModel = connectedModule();
    const stale = { ...emptyGraphView(moduleModel.id), nodeViews: { a: { position: { x: 5, y: 6 } } } };

    const view = reconcileView(moduleModel, stale);

    expect(view.nodeViews.a.position).toEqual({ x: 5, y: 6 });
    expect(view.nodeViews.b.position).not.toEqual({ x: 0, y: 0 });
  });

  it("drops entries for nodes and edges that no longer exist", () => {
    const moduleModel = connectedModule();
    const stale = {
      ...createDefaultGraphView(moduleModel),
      nodeViews: {
        a: { position: { x: 0, y: 0 } },
        b: { position: { x: 0, y: 0 } },
        ghost: { position: { x: 0, y: 0 } },
      },
      edgeViews: { "e-ghost": {} },
    };

    const view = reconcileView(moduleModel, stale);

    expect(view.nodeViews.ghost).toBeUndefined();
    expect(view.edgeViews["e-ghost"]).toBeUndefined();
  });

  it("is idempotent", () => {
    const moduleModel = connectedModule();
    const once = reconcileView(moduleModel, emptyGraphView(moduleModel.id));

    expect(reconcileView(moduleModel, once)).toBe(once);
  });
});
