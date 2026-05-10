import type { GraphViewModel, GraphViewRepository } from "./graph-view-model";

export class LocalStorageGraphViewRepository implements GraphViewRepository {
  private storageKey(graphId: string) {
    return `graph-editor:view:${graphId}`;
  }

  async loadView(graphId: string): Promise<GraphViewModel | null> {
    if (typeof window === "undefined") return null;

    const raw = window.localStorage.getItem(this.storageKey(graphId));
    if (!raw) return null;

    try {
      return JSON.parse(raw) as GraphViewModel;
    } catch {
      return null;
    }
  }

  async saveView(view: GraphViewModel): Promise<void> {
    if (typeof window === "undefined") return;

    window.localStorage.setItem(this.storageKey(view.graphId), JSON.stringify(view));
  }

  async deleteView(graphId: string): Promise<void> {
    if (typeof window === "undefined") return;

    window.localStorage.removeItem(this.storageKey(graphId));
  }
}
