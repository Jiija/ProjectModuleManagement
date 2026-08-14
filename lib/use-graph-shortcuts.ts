"use client";

import { useEffect } from "react";

import { useGraphStore } from "./graph-store";

function isTypingTarget(target: EventTarget | null): boolean {
  return Boolean(
    (target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable='true']")
  );
}

/**
 * Owns every editor keybinding, including delete, so React Flow's own delete
 * handling can stay switched off and deletion has a single entry point.
 */
export function useGraphShortcuts() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const store = useGraphStore.getState();
      const isModified = event.metaKey || event.ctrlKey;

      if (isModified && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void store.saveModule();
        return;
      }

      if (isModified && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) store.redo();
        else store.undo();
        return;
      }

      if (isModified && event.key.toLowerCase() === "y") {
        event.preventDefault();
        store.redo();
        return;
      }

      if (event.key !== "Delete" && event.key !== "Backspace") return;
      if (isTypingTarget(event.target)) return;

      if (store.selectedEdgeId) {
        event.preventDefault();
        store.deleteEdge(store.selectedEdgeId);
      } else if (store.selectedNodeId) {
        event.preventDefault();
        store.deleteNode(store.selectedNodeId);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
