import { invoke } from "@tauri-apps/api/core";
import type { ModuleModel, ModuleRepository, ModuleSummary } from "./module-model";
import { normalizeModule } from "./module-normalize";

export class TauriModuleRepository implements ModuleRepository {
  async loadModule(moduleId: string): Promise<ModuleModel | null> {
    const document = await invoke<unknown>("load_module", { moduleId });
    return document == null ? null : normalizeModule(document, moduleId);
  }

  async saveModule(module: ModuleModel): Promise<void> {
    await invoke("save_module", { module });
  }

  async listModules(): Promise<ModuleSummary[]> {
    return await invoke<ModuleSummary[]>("list_modules");
  }

  async loadAllModules(): Promise<ModuleModel[]> {
    const documents = await invoke<unknown[]>("load_all_modules");
    return documents
      .map((document) => normalizeModule(document, ""))
      .filter((module) => module.id.length > 0);
  }

  async deleteModule(moduleId: string): Promise<void> {
    await invoke("delete_module", { moduleId });
  }

  async getStorageFolder(): Promise<string> {
    return await invoke<string>("get_storage_folder");
  }

  async revealStorageFolder(): Promise<void> {
    await invoke("reveal_storage_folder");
  }
}
