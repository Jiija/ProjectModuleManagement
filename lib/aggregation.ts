import type { ModuleClosure } from "./module-index";
import { isBoundaryNode, SPACE_KEYS, type SpaceKey } from "./module-model";

/**
 * The point of the product: one node's notes are a note, but the same notes read
 * across a whole hierarchy are an operational document. This walks a closure from
 * a root module and collects every node's spaces, keeping the provenance that
 * makes an entry mean something.
 *
 * Pure over a preloaded closure, so it is synchronous and testable without I/O.
 */

/** One usage that was drilled through on the way to an entry. */
export type PathSegment = {
  /** The module whose graph holds the usage. */
  moduleId: string;
  nodeId: string;
  nodeName: string;
};

export type SpaceEntry = {
  /** Usages above this node, outermost first. Empty at the root module. */
  path: PathSegment[];
  /** The module whose graph holds this node. */
  moduleId: string;
  nodeId: string;
  nodeName: string;
  space: SpaceKey;
  text: string;
};

/** A binding that could not be followed, and where it was found. */
export type Unfollowed = {
  path: PathSegment[];
  moduleId: string;
};

export type SpaceAggregation = {
  entries: SpaceEntry[];
  /** Bindings onto a module already on the path; reported, never followed. */
  cycles: Unfollowed[];
  /** Bindings onto a module that is not in the closure. */
  missing: Unfollowed[];
  /** Bindings left unfollowed because `maxDepth` stopped the walk. */
  truncated: Unfollowed[];
};

export type AggregateOptions = {
  /** 0 keeps the root module's own graph only. Unset descends without limit. */
  maxDepth?: number;
  spaces?: readonly SpaceKey[];
  /** A stub's own notes are real work, so they are included by default. */
  includeUnbound?: boolean;
};

/**
 * Depth-first in document order: a node's own spaces, then whatever implements
 * it. That is the order the work reads in.
 *
 * Only a module already on the current path is refused. A module used twice in
 * two branches is aggregated twice, because both usages are work to be done.
 */
export function aggregateSpaces(
  closure: ModuleClosure,
  rootId: string,
  options: AggregateOptions = {},
): SpaceAggregation {
  const spaces = options.spaces ?? SPACE_KEYS;
  const includeUnbound = options.includeUnbound ?? true;
  const maxDepth = options.maxDepth ?? Number.POSITIVE_INFINITY;

  const result: SpaceAggregation = { entries: [], cycles: [], missing: [], truncated: [] };

  const visit = (moduleId: string, path: PathSegment[]) => {
    const host = closure.get(moduleId);
    if (!host) {
      result.missing.push({ path, moduleId });
      return;
    }

    // The modules open above and including this one; binding any of them again
    // would be a cycle in the walk.
    const chain = [...path.map((segment) => segment.moduleId), moduleId];

    for (const node of host.nodes) {
      // Boundary nodes mirror a signature and carry no authored spaces.
      if (isBoundaryNode(node)) continue;
      if (!node.binding && !includeUnbound) continue;

      const nodeName = node.name || "Untitled node";

      for (const space of spaces) {
        const text = node.spaces[space].trim();
        if (text) result.entries.push({ path, moduleId, nodeId: node.id, nodeName, space, text });
      }

      if (!node.binding) continue;

      const below = { path, moduleId: node.binding.moduleId };

      if (chain.includes(node.binding.moduleId)) {
        result.cycles.push(below);
      } else if (path.length >= maxDepth) {
        result.truncated.push(below);
      } else {
        visit(node.binding.moduleId, [...path, { moduleId, nodeId: node.id, nodeName }]);
      }
    }
  };

  visit(rootId, []);

  return result;
}

/** A stable key for the ancestry of an entry, for grouping. */
export function pathKey(path: PathSegment[]): string {
  return path.map((segment) => `${segment.moduleId}:${segment.nodeId}`).join(">");
}

export type ChecklistItem = {
  /** Stable within one text: its line among the items. */
  id: string;
  text: string;
  /** Unset when the line carries no checkbox. */
  checked?: boolean;
};

const MARKER = /(?:[-*+]|\d+[.)])/;
/** The space after the marker is required, so "1.5 kg" is not a numbered item. */
const ITEM_LINE = new RegExp(`^${MARKER.source}\\s+(?:\\[( |x|X)\\]\\s+)?(.*)$`);
const MARKER_ONLY = new RegExp(`^${MARKER.source}\\s*(?:\\[[ xX]\\])?$`);

/**
 * Line-oriented spaces (tasks, verification) as items, so they can be counted and
 * progressed. Kept a layer above `aggregateSpaces`: requirements and state
 * transitions stay prose, and nothing about the model says a space is a list.
 *
 * Unmarked lines count as items too — the seed data writes "- " lists, but a bare
 * line is still a thing to do.
 */
export function parseItems(text: string): ChecklistItem[] {
  const items: ChecklistItem[] = [];

  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || MARKER_ONLY.test(trimmed)) continue;

    const match = ITEM_LINE.exec(trimmed);
    const body = match ? match[2].trim() : trimmed;
    if (!body) continue;

    items.push({
      id: String(items.length),
      text: body,
      ...(match?.[1] === undefined ? {} : { checked: match[1].toLowerCase() === "x" }),
    });
  }

  return items;
}

export type Progress = {
  total: number;
  /** Items carrying a ticked checkbox. */
  checked: number;
  /** Items carrying a checkbox at all; the rest have no state to report. */
  tracked: number;
};

export function progressOf(texts: Iterable<string>): Progress {
  const progress: Progress = { total: 0, checked: 0, tracked: 0 };

  for (const text of texts) {
    for (const item of parseItems(text)) {
      progress.total += 1;
      if (item.checked === undefined) continue;

      progress.tracked += 1;
      if (item.checked) progress.checked += 1;
    }
  }

  return progress;
}
