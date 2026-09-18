"use client";

import { FolderOpen, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ErrorBanner } from "@/components/graph/error-banner";
import { LibraryBrowser } from "@/components/graph/library-browser";
import { useGraphStore } from "@/lib/graph-store";

/**
 * Every stored module, with no project open. This is the way in: pick a module to
 * work on and it becomes the project, which is the root of its own drill-down and
 * the scope of its own reports.
 */
export function BrowseView() {
  const storageFolder = useGraphStore((state) => state.storageFolder);
  const canRevealStorageFolder = useGraphStore((state) => state.canRevealStorageFolder);
  const modules = useGraphStore((state) => state.modules);
  const openProject = useGraphStore((state) => state.openProject);
  const createModule = useGraphStore((state) => state.createModule);
  const revealStorageFolder = useGraphStore((state) => state.revealStorageFolder);

  return (
    <div className="h-screen w-full bg-slate-50 p-4">
      <ErrorBanner />

      <Card className="mx-auto h-full max-w-4xl rounded-3xl border shadow-sm">
        <CardHeader className="border-b pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="text-xl">Modules</CardTitle>
              <div className="mt-1 text-sm text-muted-foreground">
                {modules.length} stored module{modules.length === 1 ? "" : "s"}, grouped by
                signature. Open one to work on it as a project.
              </div>
            </div>
            <Button onClick={() => void createModule()} className="rounded-2xl">
              <Plus className="mr-1 h-4 w-4" /> New module
            </Button>
          </div>
        </CardHeader>

        <CardContent className="h-[calc(100%-140px)] p-0">
          <ScrollArea className="h-full">
            <div className="p-4">
              <LibraryBrowser onOpen={(moduleId) => void openProject(moduleId)} />
            </div>
          </ScrollArea>
        </CardContent>

        <div className="flex items-center gap-2 border-t px-4 py-3">
          <FolderOpen className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="break-all text-xs text-muted-foreground">{storageFolder}</span>
          {canRevealStorageFolder && (
            <Button
              variant="link"
              size="xs"
              className="h-auto p-0 text-xs"
              onClick={() => void revealStorageFolder()}
            >
              Reveal
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
