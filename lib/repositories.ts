import { BrowserModuleRepository } from "./browser-module-repository";
import type { ModuleRepository } from "./module-model";
import type { GraphViewRepository } from "./graph-view-model";
import { LocalStorageGraphViewRepository } from "./local-storage-graph-view-repository";
import { TauriModuleRepository } from "./tauri-module-repository";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function createModuleRepository(): ModuleRepository {
  return isTauriRuntime() ? new TauriModuleRepository() : new BrowserModuleRepository();
}

export function createGraphViewRepository(): GraphViewRepository {
  return new LocalStorageGraphViewRepository();
}
