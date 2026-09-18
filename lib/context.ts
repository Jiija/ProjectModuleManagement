import type { SpaceKey } from "./module-model";

/**
 * Navigation is two axes of client state, and neither is ever written to a
 * module.
 *
 * A **context** is where you are inside a project: the stack of modules you
 * drilled through, and which surface is focused. A **project** is which module
 * that stack is rooted at, and lives in the store next to a remembered context
 * per project.
 *
 * These are data with pure reducers rather than objects with a `switchContext`
 * method: navigation belongs to the navigator, not the destination, and a context
 * has to stay serializable so it can key per-context state and survive a reload.
 */

export type GraphFrame = {
  moduleId: string;
  /** The usage that was drilled into to get here, for the breadcrumb. */
  enteredViaNodeId?: string;
  /** Display only, cached at navigation time so a crumb never needs a load. */
  label?: string;
};

export type Focus =
  | { kind: "canvas" }
  | { kind: "space"; nodeId: string; space: SpaceKey }
  | { kind: "library" }
  | { kind: "report"; space: SpaceKey };

export type Context = {
  /** Never empty; the last frame is the current one. */
  frames: GraphFrame[];
  focus: Focus;
};

export function createContext(moduleId: string, label?: string): Context {
  return { frames: [{ moduleId, label }], focus: { kind: "canvas" } };
}

export function currentFrame(context: Context): GraphFrame {
  return context.frames[context.frames.length - 1];
}

export function currentModuleId(context: Context): string {
  return currentFrame(context).moduleId;
}

export function projectModuleId(context: Context): string {
  return context.frames[0].moduleId;
}

/** Stable across reloads, so per-context state can be keyed on it. */
export function contextKey(context: Context): string {
  const path = context.frames.map((frame) => frame.moduleId).join(">");
  const focus = context.focus;

  switch (focus.kind) {
    case "space":
      return `${path}#space:${focus.nodeId}:${focus.space}`;
    case "report":
      return `${path}#report:${focus.space}`;
    default:
      return `${path}#${focus.kind}`;
  }
}

export function framesContain(context: Context, moduleId: string): boolean {
  return context.frames.some((frame) => frame.moduleId === moduleId);
}

export function pushFrame(context: Context, frame: GraphFrame): Context {
  // Re-entering a module already on the path would be a cycle in the walk, not
  // just in the model.
  if (framesContain(context, frame.moduleId)) return context;

  return { frames: [...context.frames, frame], focus: { kind: "canvas" } };
}

export function popFrame(context: Context): Context {
  if (context.frames.length === 1) return context;

  return { frames: context.frames.slice(0, -1), focus: { kind: "canvas" } };
}

/** Clicking breadcrumb `index` keeps the frames up to and including it. */
export function truncate(context: Context, index: number): Context {
  if (index < 0 || index >= context.frames.length - 1) return context;

  return { frames: context.frames.slice(0, index + 1), focus: { kind: "canvas" } };
}

export function setFocus(context: Context, focus: Focus): Context {
  return { ...context, focus };
}

export function isSameFocus(left: Focus, right: Focus): boolean {
  if (left.kind !== right.kind) return false;
  if (left.kind === "space" && right.kind === "space") {
    return left.nodeId === right.nodeId && left.space === right.space;
  }
  if (left.kind === "report" && right.kind === "report") return left.space === right.space;
  return true;
}
