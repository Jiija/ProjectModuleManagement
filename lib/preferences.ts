// Storage key kept from before the module rename so the last-opened document
// survives the upgrade.
const LAST_MODULE_KEY = "graph-editor:last-graph-id";
const ACTIVE_PROJECT_KEY = "graph-editor:active-project";

export function readActiveProjectId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACTIVE_PROJECT_KEY);
}

export function writeActiveProjectId(moduleId: string | null): void {
  if (typeof window === "undefined") return;

  if (moduleId === null) window.localStorage.removeItem(ACTIVE_PROJECT_KEY);
  else window.localStorage.setItem(ACTIVE_PROJECT_KEY, moduleId);
}

export function readLastModuleId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(LAST_MODULE_KEY);
}

export function writeLastModuleId(moduleId: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LAST_MODULE_KEY, moduleId);
}
