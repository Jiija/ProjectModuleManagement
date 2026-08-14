// Storage key kept from before the module rename so the last-opened document
// survives the upgrade.
const LAST_MODULE_KEY = "graph-editor:last-graph-id";

export function readLastModuleId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(LAST_MODULE_KEY);
}

export function writeLastModuleId(moduleId: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LAST_MODULE_KEY, moduleId);
}
