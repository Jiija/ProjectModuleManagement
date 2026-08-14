import type { ModuleModel, ModuleRepository, ModuleSummary } from "./module-model";
import { normalizeModule } from "./module-normalize";

// Storage key kept from before the module rename so existing dev data survives.
const KEY_PREFIX = "graph-editor:graph:";

/**
 * Fallback used when the app runs in a plain browser (`npm run dev`) instead of
 * the Tauri shell, so the UI is workable without the Rust backend.
 */
export class BrowserModuleRepository implements ModuleRepository {
  private key(moduleId: string) {
    return `${KEY_PREFIX}${moduleId}`;
  }

  private read(moduleId: string): ModuleModel | null {
    if (typeof window === "undefined") return null;

    const raw = window.localStorage.getItem(this.key(moduleId));
    if (!raw) return null;

    try {
      return normalizeModule(JSON.parse(raw), moduleId);
    } catch {
      return null;
    }
  }

  async loadModule(moduleId: string): Promise<ModuleModel | null> {
    return this.read(moduleId);
  }

  async saveModule(module: ModuleModel): Promise<void> {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(this.key(module.id), JSON.stringify(module));
  }

  private readAll(): ModuleModel[] {
    if (typeof window === "undefined") return [];

    const modules: ModuleModel[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (!key?.startsWith(KEY_PREFIX)) continue;

      const stored = this.read(key.slice(KEY_PREFIX.length));
      if (stored) modules.push(stored);
    }

    return modules;
  }

  async listModules(): Promise<ModuleSummary[]> {
    return this.readAll()
      .map(({ id, name, updatedAt }) => ({ id, name, updatedAt }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async loadAllModules(): Promise<ModuleModel[]> {
    return this.readAll();
  }

  async deleteModule(moduleId: string): Promise<void> {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(this.key(moduleId));
  }

  async getStorageFolder(): Promise<string> {
    return "Browser localStorage (run `npm run tauri dev` for file storage)";
  }
}
