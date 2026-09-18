"use client";

import { useEffect, useMemo } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Redo2, Save, Undo2 } from "lucide-react";

import { BreadcrumbBar } from "@/components/graph/breadcrumb-bar";
import { BrowseView } from "@/components/graph/browse-view";
import { EdgeInspector } from "@/components/graph/edge-inspector";
import { ErrorBanner } from "@/components/graph/error-banner";
import { GraphCanvas } from "@/components/graph/graph-canvas";
import { LibraryBrowser } from "@/components/graph/library-browser";
import { NodeInspector } from "@/components/graph/node-inspector";
import { ProjectPicker } from "@/components/graph/project-picker";
import { ReportSurface } from "@/components/graph/report-surface";
import { SaveStatus } from "@/components/graph/save-status";
import { SpaceSurface } from "@/components/graph/space-surface";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Focus } from "@/lib/context";
import { closureOf, useGraphStore } from "@/lib/graph-store";
import { validateModule } from "@/lib/graph-validation";
import { useAutosave } from "@/lib/use-autosave";
import { useDraft } from "@/lib/use-draft";
import { useGraphShortcuts } from "@/lib/use-graph-shortcuts";

const SUBTITLES: Record<Focus["kind"], string> = {
  canvas:
    "The graph below is this module's implementation. Each node is a usage that can bind to another module.",
  space: "One node's space, with the whole surface to itself.",
  library: "Every stored module, grouped by signature. Open one as its own project.",
  report: "Rolled up over everything this project reaches.",
};

function ModuleNameInput({ name, onCommit }: { name: string; onCommit: (next: string) => void }) {
  const [draft, setDraft] = useDraft(name, onCommit);

  return (
    <Input
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      className="max-w-sm text-base font-semibold"
      placeholder="Module name"
    />
  );
}

export default function Page() {
  const current = useGraphStore((state) => state.module);
  const library = useGraphStore((state) => state.library);
  const view = useGraphStore((state) => state.view);
  const activeProject = useGraphStore((state) => state.activeProject);
  const focus = useGraphStore((state) =>
    state.activeProject ? state.contexts[state.activeProject]?.focus : undefined,
  );
  const isLoaded = useGraphStore((state) => state.isLoaded);
  const isSaving = useGraphStore((state) => state.isSaving);
  const selectedNodeId = useGraphStore((state) => state.selectedNodeId);
  const selectedEdgeId = useGraphStore((state) => state.selectedEdgeId);
  const canUndo = useGraphStore((state) => state.past.length > 0);
  const canRedo = useGraphStore((state) => state.future.length > 0);

  const initialize = useGraphStore((state) => state.initialize);
  const saveModule = useGraphStore((state) => state.saveModule);
  const setModuleName = useGraphStore((state) => state.setModuleName);
  const addNode = useGraphStore((state) => state.addNode);
  const openProject = useGraphStore((state) => state.openProject);
  const undo = useGraphStore((state) => state.undo);
  const redo = useGraphStore((state) => state.redo);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useAutosave();
  useGraphShortcuts();

  const selectedNode = useMemo(
    () => current?.nodes.find((node) => node.id === selectedNodeId) ?? null,
    [current, selectedNodeId],
  );

  const selectedEdge = useMemo(
    () => current?.edges.find((edge) => edge.id === selectedEdgeId) ?? null,
    [current, selectedEdgeId],
  );

  const issues = useMemo(
    () => (current ? validateModule(current, closureOf({ library, module: current })) : []),
    [current, library],
  );

  if (!isLoaded || !current || !view) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-slate-50">
        <div className="text-sm text-muted-foreground">Loading module...</div>
        <div className="w-[420px]">
          <ErrorBanner />
        </div>
      </div>
    );
  }

  if (!activeProject || !focus) return <BrowseView />;

  return (
    <div className="h-screen w-full bg-slate-50 p-4">
      <ErrorBanner />

      <Card className="mb-4 rounded-3xl border shadow-sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-3">
          <BreadcrumbBar />
          <ProjectPicker />
        </CardContent>
      </Card>

      <div className="grid h-[calc(100%-96px)] grid-cols-12 gap-4">
        <Card className="col-span-8 rounded-3xl border shadow-sm">
          <CardHeader className="border-b pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <ModuleNameInput name={current.name} onCommit={setModuleName} />
                <div className="mt-1 text-sm text-muted-foreground">{SUBTITLES[focus.kind]}</div>
              </div>
              <div className="flex items-center gap-2">
                <SaveStatus />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={undo}
                  disabled={!canUndo}
                  title="Undo (Ctrl+Z)"
                >
                  <Undo2 className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={redo}
                  disabled={!canRedo}
                  title="Redo (Ctrl+Shift+Z)"
                >
                  <Redo2 className="h-4 w-4" />
                </Button>
                {focus.kind === "canvas" && (
                  <Button onClick={addNode} className="rounded-2xl">
                    <Plus className="mr-1 h-4 w-4" /> Add node
                  </Button>
                )}
                <Button
                  onClick={() => void saveModule()}
                  variant="outline"
                  className="rounded-2xl"
                  disabled={isSaving}
                  title="Save (Ctrl+S)"
                >
                  <Save className="mr-1 h-4 w-4" /> Save
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="relative h-[calc(100%-88px)] p-0">
            {focus.kind === "space" ? (
              <SpaceSurface nodeId={focus.nodeId} space={focus.space} />
            ) : focus.kind === "report" ? (
              <ReportSurface space={focus.space} />
            ) : focus.kind === "library" ? (
              <ScrollArea className="h-full">
                <div className="p-4">
                  <LibraryBrowser onOpen={(moduleId) => void openProject(moduleId)} />
                </div>
              </ScrollArea>
            ) : (
              // Keyed by module: React Flow owns transient state and reads the
              // stored viewport once, on mount.
              <GraphCanvas key={current.id} module={current} view={view} issues={issues} />
            )}
          </CardContent>
        </Card>

        <Card className="col-span-4 rounded-3xl border shadow-sm">
          <CardHeader className="border-b pb-4">
            <CardTitle className="text-xl">Inspector</CardTitle>
          </CardHeader>
          <CardContent className="h-[calc(100%-88px)] p-0">
            {selectedEdge ? (
              <EdgeInspector key={selectedEdge.id} edge={selectedEdge} />
            ) : (
              <NodeInspector key={selectedNode?.id ?? "none"} node={selectedNode} />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
