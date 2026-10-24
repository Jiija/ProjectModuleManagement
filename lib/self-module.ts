import { reconcileBoundary } from "./module-boundary";
import { createDefaultGraphView, type GraphViewModel } from "./graph-view-model";
import {
  SCHEMA_VERSION,
  type EdgeModel,
  type ModuleModel,
  type NodeBinding,
  type NodeModel,
  type NodeSpacesModel,
  type ResourceModel,
} from "./module-model";

/**
 * The app, decomposed into components and stored as ordinary modules.
 *
 * Each component has a signature another implementation could satisfy, and each
 * edge carries a different resource. This is not the lifecycle of one document.
 * State graphs are a later phase and are not drawn here.
 *
 * Written once, the first time it is missing. A separate id from the earlier
 * pipeline module, so that one is left untouched.
 */

export const GRAPH_EDITOR_ID = "editor";

const AUTHORED_AT = "2026-09-24T00:00:00.000Z";

const res = (id: string, name: string, description = ""): ResourceModel => ({
  id,
  name,
  description,
  contracts: [],
});

const spaces = (partial: Partial<NodeSpacesModel> = {}): NodeSpacesModel => ({
  requirements: "",
  tasks: "",
  verification: "",
  stateTransitions: "",
  ...partial,
});

const edge = (
  id: string,
  sourceNodeId: string,
  sourceResourceId: string,
  targetNodeId: string,
  targetResourceId: string,
): EdgeModel => ({
  id,
  sourceNodeId,
  targetNodeId,
  sourceResourceId,
  targetResourceId,
  description: "",
});

/** The usage's ports and the module's signature share ids, so the mapping is an identity. */
const bindingFor = (
  moduleId: string,
  inputs: ResourceModel[],
  outputs: ResourceModel[],
): NodeBinding => ({
  moduleId,
  inputs: Object.fromEntries(inputs.map((resource) => [resource.id, resource.id])),
  outputs: Object.fromEntries(outputs.map((resource) => [resource.id, resource.id])),
});

const usage = (
  id: string,
  name: string,
  description: string,
  inputs: ResourceModel[],
  outputs: ResourceModel[],
  moduleId: string | null,
  note: Partial<NodeSpacesModel> = {},
): NodeModel => ({
  id,
  name,
  description,
  inputs,
  outputs,
  spaces: spaces(note),
  kind: "domain",
  binding: moduleId ? bindingFor(moduleId, inputs, outputs) : null,
});

/**
 * A part of the app: a signature, one node that does the work, and the boundary
 * nodes that let that work see the signature. Reconcile runs on the way out so
 * the stored document is already what the editor would load.
 */
function subsystem(
  id: string,
  name: string,
  inputs: ResourceModel[],
  outputs: ResourceModel[],
  work: { description: string; spaces: Partial<NodeSpacesModel> },
): ModuleModel {
  const workInputs = inputs.map((resource) =>
    res(`${id}:${resource.id}:in`, resource.name, resource.description),
  );
  const workOutputs = outputs.map((resource) =>
    res(`${id}:${resource.id}:out`, resource.name, resource.description),
  );
  const workId = `${id}-work`;
  const inputId = `${id}-boundary-in`;
  const outputId = `${id}-boundary-out`;

  return reconcileBoundary({
    schemaVersion: SCHEMA_VERSION,
    id,
    name,
    inputs,
    outputs,
    updatedAt: AUTHORED_AT,
    nodes: [
      {
        id: inputId,
        name: "Module inputs",
        description: "",
        inputs: [],
        outputs: inputs,
        spaces: spaces(),
        kind: "boundaryInput",
        binding: null,
      },
      {
        id: workId,
        name,
        description: work.description,
        inputs: workInputs,
        outputs: workOutputs,
        spaces: spaces(work.spaces),
        kind: "domain",
        binding: null,
      },
      {
        id: outputId,
        name: "Module outputs",
        description: "",
        inputs: outputs,
        outputs: [],
        spaces: spaces(),
        kind: "boundaryOutput",
        binding: null,
      },
    ],
    edges: [
      ...inputs.map((resource, index) =>
        edge(`${id}-from-in-${index}`, inputId, resource.id, workId, workInputs[index].id),
      ),
      ...outputs.map((resource, index) =>
        edge(`${id}-to-out-${index}`, workId, workOutputs[index].id, outputId, resource.id),
      ),
    ],
  });
}

const report = res("ed-report", "Report", "The spaces of a project, read as one document");
const fileIn = res("file-in", "Implementation", "A module document to write");
const fileOut = res("file-out", "Library", "The modules read back from storage");
const browserIn = res("browser-in", "Implementation", "A module document to write");
const browserOut = res("browser-out", "Library", "The modules read back from storage");

const libIn = res("lib-in", "Library", "The stored modules to group");
const libOut = res("lib-out", "Candidates", "Modules that share a signature");
const bindIn = res("bind-in", "Candidates", "Modules a usage might bind");
const bindOut = res("bind-out", "Binding", "The chosen module and the port mapping");
const navIn = res("nav-in", "Candidates", "A module to open");
const navOut = res("nav-out", "Context", "The project and the drill stack");
const canvasLib = res("canvas-lib", "Library", "The module the canvas is showing");
const canvasBind = res("canvas-bind", "Binding", "What to record on a usage");
const canvasCtx = res("canvas-ctx", "Context", "Which frame is current");
const canvasImpl = res("canvas-impl", "Implementation", "The graph after an edit");
const aggLib = res("agg-lib", "Library", "The closure the roll-up walks");
const aggCtx = res("agg-ctx", "Context", "The project the roll-up is scoped to");

const note = (requirements: string, tasks: string, verification: string) => ({
  requirements,
  tasks,
  verification,
});

const fileStore = subsystem("ge-file-store", "File store", [fileIn], [fileOut], {
  description: "One JSON file per module, written through Tauri. The schema stays in TypeScript.",
  spaces: note(
    "Storage offers the same library whether the bytes live in files or in the browser.",
    "- [x] Store each module as opaque JSON\n- [x] Normalize on load",
    "A module saved by an older build loads, and a module saved by this build round-trips.",
  ),
});

const browserStore = subsystem("ge-browser-store", "Browser store", [browserIn], [browserOut], {
  description:
    "The same library, held in localStorage when the app runs outside the desktop shell.",
  spaces: note(
    "Interchangeable with the file store: same ports, different place the bytes live.",
    "- [x] Read and write the same module documents as the file store",
    "Switching the repository does not change what a module is.",
  ),
});

const libraryBrowser = subsystem("ge-library", "Signature library", [libIn], [libOut], {
  description:
    "Group stored modules by signature, so two implementations of one interface sit together.",
  spaces: note(
    "A module is defined by its ports. The library is how you find another module with those ports.",
    "- [x] Group modules under one signature key\n- [x] Offer a node only the modules that can satisfy it",
    "Two modules with the same ports land in one group.",
  ),
});

const binder = subsystem("ge-binder", "Binder", [bindIn], [bindOut], {
  description: "Record which module satisfies a usage. The usage keeps its own ports.",
  spaces: note(
    "Rebinding swaps the module. It does not rewrite the edges around the usage.",
    "- [x] Match ports by name, and allow a module to offer more\n- [x] Refuse a binding that would contain this module",
    "Rebinding a node leaves every edge in the graph intact.",
  ),
});

const navigator = subsystem("ge-navigator", "Navigator", [navIn], [navOut], {
  description: "Turn a chosen module into a project, and remember where you are inside it.",
  spaces: note(
    "A project is a viewpoint rooted at a module. Drilling in keeps the ancestry; opening as a project drops it.",
    "- [x] Remember one context per project\n- [x] Remember the selection of a place already visited",
    "Leaving a project and coming back lands on the same frame.",
  ),
});

const canvas = subsystem("ge-canvas", "Canvas", [canvasLib, canvasBind, canvasCtx], [canvasImpl], {
  description: "Edit the implementation graph of the module the context points at.",
  spaces: note(
    "The canvas consumes the library, the binding, and the context, and produces an implementation.",
    "- [x] Mirror the signature as boundary nodes\n- [x] Route every edit through one commit seam, with undo",
    "An edit can be undone back to the previous module and the previous layout together.",
  ),
});

const aggregation = subsystem("ge-aggregation", "Aggregation", [aggLib, aggCtx], [report], {
  description: "Read the spaces of every component the project reaches, as one document.",
  spaces: note(
    "The report is scoped to the project root. The same module yields a different report when it is the root.",
    "- [x] Walk depth-first, carrying the usages drilled through\n- [x] Scope the report to the project root",
    "Opening a component as its own project narrows the report to that component.",
  ),
});

function graphEditor(): ModuleModel {
  return reconcileBoundary({
    schemaVersion: SCHEMA_VERSION,
    id: GRAPH_EDITOR_ID,
    name: "Graph editor",
    inputs: [],
    outputs: [report],
    updatedAt: AUTHORED_AT,
    nodes: [
      usage(
        "store",
        "Module store",
        fileStore.nodes.find((node) => node.kind === "domain")!.description,
        [fileIn],
        [fileOut],
        fileStore.id,
      ),
      usage(
        "library",
        "Signature library",
        libraryBrowser.nodes.find((node) => node.kind === "domain")!.description,
        [libIn],
        [libOut],
        libraryBrowser.id,
      ),
      usage(
        "binder",
        "Binder",
        binder.nodes.find((node) => node.kind === "domain")!.description,
        [bindIn],
        [bindOut],
        binder.id,
      ),
      usage(
        "navigator",
        "Navigator",
        navigator.nodes.find((node) => node.kind === "domain")!.description,
        [navIn],
        [navOut],
        navigator.id,
      ),
      usage(
        "canvas",
        "Canvas",
        canvas.nodes.find((node) => node.kind === "domain")!.description,
        [canvasLib, canvasBind, canvasCtx],
        [canvasImpl],
        canvas.id,
      ),
      usage(
        "aggregation",
        "Aggregation",
        aggregation.nodes.find((node) => node.kind === "domain")!.description,
        [aggLib, aggCtx],
        [report],
        aggregation.id,
      ),
      {
        id: "ed-boundary-out",
        name: "Module outputs",
        description: "",
        inputs: [report],
        outputs: [],
        spaces: spaces(),
        kind: "boundaryOutput",
        binding: null,
      },
    ],
    edges: [
      edge("e-impl", "canvas", canvasImpl.id, "store", fileIn.id),
      edge("e-lib-browser", "store", fileOut.id, "library", libIn.id),
      edge("e-lib-canvas", "store", fileOut.id, "canvas", canvasLib.id),
      edge("e-lib-agg", "store", fileOut.id, "aggregation", aggLib.id),
      edge("e-candidates-bind", "library", libOut.id, "binder", bindIn.id),
      edge("e-candidates-nav", "library", libOut.id, "navigator", navIn.id),
      edge("e-binding", "binder", bindOut.id, "canvas", canvasBind.id),
      edge("e-context-canvas", "navigator", navOut.id, "canvas", canvasCtx.id),
      edge("e-context-agg", "navigator", navOut.id, "aggregation", aggCtx.id),
      edge("e-report", "aggregation", report.id, "ed-boundary-out", report.id),
    ],
  });
}

/** The editor, its components, and the alternate store. Boundary nodes already reconciled. */
export function createSelfModules(): ModuleModel[] {
  return [
    graphEditor(),
    fileStore,
    browserStore,
    libraryBrowser,
    binder,
    navigator,
    canvas,
    aggregation,
  ];
}

const ROOT_POSITIONS: Record<string, { x: number; y: number }> = {
  store: { x: 40, y: 280 },
  library: { x: 560, y: 40 },
  binder: { x: 1080, y: 40 },
  navigator: { x: 1080, y: 420 },
  canvas: { x: 560, y: 420 },
  aggregation: { x: 1080, y: 800 },
  "ed-boundary-out": { x: 1600, y: 800 },
};

function positioned(
  stored: ModuleModel,
  positions: Record<string, { x: number; y: number }>,
): GraphViewModel {
  const view = createDefaultGraphView(stored);
  return {
    ...view,
    nodeViews: Object.fromEntries(
      Object.entries(view.nodeViews).map(([id, nodeView]) => [
        id,
        { position: positions[id] ?? nodeView.position },
      ]),
    ),
  };
}

/** Layout for the first open. A view the user has already moved is left alone. */
export function createSelfViews(): GraphViewModel[] {
  return createSelfModules().map((stored) =>
    positioned(
      stored,
      stored.id === GRAPH_EDITOR_ID
        ? ROOT_POSITIONS
        : {
            [`${stored.id}-boundary-in`]: { x: 40, y: 160 },
            [`${stored.id}-work`]: { x: 480, y: 120 },
            [`${stored.id}-boundary-out`]: { x: 1020, y: 160 },
          },
    ),
  );
}
