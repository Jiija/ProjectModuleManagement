import { invoke } from "@tauri-apps/api/core";
import type { GraphModel, GraphRepository, GraphSummary } from "./graph-model";

export class TauriGraphRepository implements GraphRepository {
  async loadGraph(graphId: string): Promise<GraphModel | null> {
    return await invoke<GraphModel | null>("load_graph", { graphId });
  }

  async saveGraph(graph: GraphModel): Promise<void> {
    await invoke("save_graph", { graph });
  }

  async listGraphs(): Promise<GraphSummary[]> {
    return await invoke<GraphSummary[]>("list_graphs");
  }

  async deleteGraph(graphId: string): Promise<void> {
    await invoke("delete_graph", { graphId });
  }

  async getStorageFolder(): Promise<string> {
    return await invoke<string>("get_storage_folder");
  }
}
