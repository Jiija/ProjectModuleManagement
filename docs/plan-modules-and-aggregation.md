# Plan: Economic modules, bindings, and space aggregation

Audience: an agent implementing this without access to the design conversation.

## Progress

| Phase | Status |
| --- | --- |
| 0 — Make the schema safe to change | done |
| 1 — Vocabulary and model | done |
| 2 — Boundary nodes mirror the signature | not started |
| 3 — Module index | not started |
| 4 — Binding and the library | not started |
| 5 — Contexts and navigation | not started |
| 6 — Aggregation | not started |
| 7 — HTML export | not started |
| 8 — Shared-editing safety | not started |

## What this project is

A local-first desktop editor (Tauri 2 + Next.js 16 + React Flow + Zustand) for a
database of **economic modules**. A module is defined primarily by its
input/output signature. Opening a module lets you describe its inner operation as
a graph. Each node in that graph either binds to an existing module from the
database (chosen by signature compatibility) or is a stub that can be promoted
into a new module.

Each node carries four **spaces** of free text: requirements, tasks,
verification, state transitions. The central purpose of the product is
**aggregation**: rolling those spaces up across the whole module hierarchy to
produce universal operational workflows (a full task list, a requirements
document, a verification checklist).

## Vocabulary

- **Module** — a stored document: a signature, plus the graph describing its
  inner operation. One JSON file per module. This is what `GraphModel` becomes.
- **Graph / implementation** — the nodes and edges inside a module. "Graph"
  remains the correct word for these, so `graph-commands.ts`,
  `graph-selectors.ts`, `graph-validation.ts`, `graph-view-model.ts`,
  `graph-flow-adapter.ts`, and `graph-store.ts` keep their names.
- **Node / usage** — an occurrence of a module inside another module's graph. It
  declares the interface it requires and optionally **binds** to a module that
  satisfies it.
- **Resource** — a named input or output. Its `contracts` are what make
  signatures comparable.
- **Space** — one of four free-text fields on a node.

## Decisions already made

1. **Keep React Flow.** Its value is viewport math, DOM measurement of handles,
   SVG edge geometry, and interactive connecting. Coupling is confined to
   `lib/graph-flow-adapter.ts`, `components/graph/domain-node.tsx`, and the
   canvas wiring in `app/page.tsx`.
2. **Spaces live on nodes, inside implementations.** Modules never have authored
   spaces; a module's spaces view is the read-only roll-up of its graph.
3. **Modules are shared, not owned.** A module may be bound by many nodes in
   many modules. There is no parent pointer in the model — "who uses this" is a
   derived reverse index, because usage is a many-valued relation.
4. **A node keeps its own ports; the binding maps them onto the module's ports.**
   This means rebinding a node to a different module never rewrites edges, which
   matters because comparing candidate implementations is a core workflow.
5. **Navigation is drill-down with a breadcrumb**, and a space opens as a full
   working surface that replaces the canvas.
6. **A module's signature is mirrored inside its own graph as boundary nodes.**
   Signature and implementation live in the same file, so this is a within-
   document reconcile.
7. **HTML export is static, self-contained, for sharing/docs/print**, and is
   built on the aggregation engine rather than as a separate feature.
8. **Contexts are data, not objects.** A discriminated union with pure reducers,
   not an interface with a `switchContext` method: navigation belongs to the
   navigator, not the destination, and contexts must stay serializable so they
   can key per-context view state and survive a reload.

## Open decision

Because an implementation is shared by every usage of its module, node spaces
*inside* a module are shared across all its usages. Only usage-level node spaces
differ. If per-usage inner data is required, it needs path-keyed overrides (the
instance-override problem). **Recommendation: start shared. Do not build
overrides in this plan.** Revisit if the need appears.

## Rules for the executor

- Every phase must end green on: `npx tsc --noEmit`, `npx eslint .`,
  `npm test`, `cargo test` (in `src-tauri/`), and `npm run build`.
- One commit per phase.
- Domain logic goes in `lib/` as pure functions with Vitest coverage. Functions
  that need multiple modules take a preloaded `Map<moduleId, ModuleModel>` so
  they stay synchronous, pure, and testable without I/O.
- All state mutations go through the existing `commit` seam in
  `lib/graph-store.ts`, which reconciles the view, clears unresolvable
  selection, records undo history, and marks the document dirty.
- No domain schema in Rust after Phase 0.
- Keep components small and under `components/graph/`.

---

## Phase 0 — Make the schema safe to change

Goal: adding a model field stops being dangerous.

Rust currently deserializes the document into mirrored structs and re-serializes
it on save, so any field present in TypeScript but absent in Rust is silently
dropped on the next write. Every later phase adds fields, so this comes first.

Changes:
- `src-tauri/src/lib.rs`: storage commands operate on `serde_json::Value`.
  Delete the mirrored `GraphModel`/`NodeModel`/`ResourceModel`/`EdgeModel`/
  `NodeSpacesModel`/`ContractModel` structs. Keep module-id validation, the
  atomic write-then-rename, the legacy folder migration, and the existing Rust
  tests for id validation.
- Rename the commands to module vocabulary in the same pass: `load_module`,
  `save_module`, `list_modules`, `delete_module`. `list_modules` returns only
  `{ id, name, updatedAt }` — three fields that will never change — via a small
  header struct. Add `load_all_modules()` returning full documents, for the
  library and aggregation.
- Add `schemaVersion` to the document and `normalizeModule()` in TypeScript,
  applied at the repository boundary on every load, which fills defaults and
  upgrades older versions. TypeScript owns the schema, so fields it does not
  know about are dropped by normalization.

Acceptance:
- A document containing a field Rust does not know about survives a save/load
  round trip.
- `cargo test` passes with the id-validation tests intact.
- A pre-schemaVersion file loads and normalizes cleanly.

## Phase 1 — Vocabulary and model

Goal: modules, usages, and signatures exist in the types.

Changes:
- Rename `lib/graph-model.ts` to `lib/module-model.ts`. `GraphModel` becomes
  `ModuleModel`, `GraphSummary` becomes `ModuleSummary`, `GraphRepository`
  becomes `ModuleRepository`. Rename the repository classes and the store's
  document surface (`graph` to `module`, `savedGraphs` to `modules`,
  `openGraph` to `openModule`, and so on). Leave the on-disk `graphs/` folder
  name and all `localStorage` keys alone so no data moves.
- `ModuleModel` gains `inputs: ResourceModel[]` and `outputs: ResourceModel[]`
  (the signature) alongside `nodes` and `edges` (the implementation), plus
  `schemaVersion`.
- `NodeModel` gains:

      kind: "domain" | "boundaryInput" | "boundaryOutput"
      binding: { moduleId: string; inputs: Record<string, string>; outputs: Record<string, string> } | null

  and keeps `name`, `description`, `inputs`, `outputs`, and `spaces`. The
  binding maps this node's resource ids to the bound module's resource ids.
  Both fields are required internally and defaulted by normalization, so
  downstream code never has to guess.
- `internalGraphId` migrates into `binding` and is removed. It is `null` in all
  existing data, so the migration is trivial.
- Update `graph-commands.ts`, `graph-selectors.ts`, `graph-validation.ts`,
  `graph-view-model.ts`, `graph-flow-adapter.ts`, the store, the components, and
  the existing tests.

Acceptance:
- Existing files load unchanged; every node normalizes to `kind: "domain"` with
  no binding.
- A legacy `internalGraphId` becomes a binding with an empty port mapping.
- The full existing test suite passes after mechanical renaming.

## Phase 2 — Boundary nodes mirror the signature

Goal: a module's signature is connectable inside its own graph.

Changes:
- `reconcileBoundary(module)` in a new `lib/module-boundary.ts`: guarantee
  exactly one `boundaryInput` node exposing `module.inputs` as its **outputs**
  (inside the graph, the module's inputs are sources) and one `boundaryOutput`
  node consuming `module.outputs` as its **inputs**. Mirror **by resource id**,
  so renames propagate for free and only additions and removals need handling.
  Prune stale mirrored resources. Call it from the `commit` seam.
- A signature editor for the module you are currently inside.
- Guard rails: boundary nodes cannot be deleted, and their resources are not
  editable in place — the inspector directs the user to the signature editor.
- `graph-validation.ts` gains: signature/boundary mismatch (error), boundary
  input with no producer (error — the module promises an output that nothing
  feeds), boundary output with no consumer (warning). Boundary nodes are exempt
  from the isolated-node and unconnected-input warnings.

Acceptance:
- `reconcileBoundary` is idempotent and returns the same reference when nothing
  changed, matching the `reconcileView` contract.
- Renaming a signature resource preserves edges inside the implementation.
- Removing a signature resource prunes the matching boundary resource and any
  edge that referenced it.

## Phase 3 — Module index

Goal: cross-module queries without cross-module writes.

Changes:
- `lib/module-index.ts`, all pure except the loader:
  - `loadClosure(rootId, repository)` returning `Map<moduleId, ModuleModel>`
    plus any cycles encountered.
  - `buildUsageIndex(modules)` returning, for each module, the list of
    `{ moduleId, nodeId }` that bind it.
  - `wouldCreateCycle(index, hostModuleId, candidateModuleId)` doing a
    transitive check.
  - `rootModules(modules)` — every module no binding references. This is how the
    library lists top-level modules, and it is why no parent pointer is needed
    in the model.

Acceptance:
- Tests run against synthetic module maps with no I/O.
- A three-module cycle is detected by both `loadClosure` and `wouldCreateCycle`.

## Phase 4 — Binding and the library

Goal: authoring — declare a need, then satisfy it.

Changes:
- `lib/signature.ts`: `signatureOf(module)` and
  `canSatisfy(nodeInterface, signature)` returning either a proposed port
  mapping or a report of what is unmatched. Match on contracts first, then
  names, then order. Order-insensitive. A module may offer more outputs than the
  usage consumes.
- Store actions: `bindNode(nodeId, moduleId, mapping)`, `unbindNode(nodeId)`,
  and `createModuleFromNode(nodeId)` which promotes a stub into a new module
  whose signature is the node's ports, bound with an identity mapping.
- Library surface: browse and search modules, filter to those satisfying the
  selected node, show usage counts from the Phase 3 index, and offer "new module
  from this node". This is what the current module picker grows into.
- Refuse any bind that `wouldCreateCycle`.
- Validation: a binding whose mapping references missing module ports (error);
  an unbound node (informational, "not yet implemented").

Acceptance:
- A `canSatisfy` test matrix covering exact match, reordered ports, extra module
  outputs, missing inputs, and contract mismatch.
- Rebinding a node to a different compatible module leaves all edges intact.
- Binding a module that transitively contains the host is refused.

## Phase 5 — Contexts and navigation

Goal: one navigation model for graphs, spaces, the library, and reports.

Changes:
- `lib/context.ts`, data plus pure reducers:

      type GraphFrame = { moduleId: string; enteredViaNodeId?: string; label?: string }
      type Focus =
        | { kind: "canvas" }
        | { kind: "space"; nodeId: string; space: SpaceKey }
        | { kind: "library" }
        | { kind: "report"; space: SpaceKey }
      type Context = { frames: GraphFrame[]; focus: Focus }

  plus `contextKey`, `currentModuleId`, breadcrumb labels, and
  `pushFrame`/`popFrame`/`setFocus`/`truncate`. `frames` is never empty and the
  last frame is current. `label` is display-only, cached at navigation time.
- Store holds `context`, a separate back/forward `history: Context[]`, and
  per-context view state (selection, viewport, scroll) keyed by `contextKey`,
  pruned the way `reconcileView` prunes stale entries.
- Breadcrumb bar; clicking crumb *i* is `frames.slice(0, i + 1)`.
- Spaces render as a full surface replacing the canvas.
- Drilling into a node opens its bound module; an unbound node offers
  bind-or-create instead. Refuse drill-in that would revisit a module already in
  `frames`.
- The existing flush-before-switch logic keys on `currentModuleId` changing, so
  moving between a canvas and a space in the same module triggers no save.
- Add `viewport` to `GraphViewModel` and restore it per frame; `fitView` applies
  only when there is no stored viewport.

Acceptance:
- Context reducers are unit-tested with no React involved.
- Returning to a previously visited frame restores its selection and viewport.
- Switching modules flushes unsaved edits; opening a space does not.

## Phase 6 — Aggregation

Goal: the central feature.

Changes:
- `lib/aggregation.ts`, pure over a closure:
  - `collectSpaceEntries(closure, rootId, options)` returning entries of
    `{ path, moduleId, nodeId, nodeName, space, text }`, walking every node's
    spaces and descending through each binding into the bound module's
    implementation. `path` carries full provenance so every entry knows where it
    came from. Options: `maxDepth`, space filter, include/exclude unbound nodes.
    Traversal is cycle-safe with a visited set.
  - `parseItems(text)` returning `{ id, text, checked? }[]` as a separate layer,
    so line-oriented spaces (tasks, verification) gain counts and progress
    roll-up while requirements and state transitions stay prose. Existing seed
    data already writes tasks as "- " lists.
- Report surface per space: grouped by provenance path, depth control, task
  progress counts.
- The module-level spaces view becomes this read-only roll-up.

Acceptance:
- Aggregation over a two-level closure returns entries in stable document order
  with correct provenance paths.
- `maxDepth` truncates without losing shallower entries.
- A cyclic closure terminates and reports the cycle rather than hanging.
- Boundary nodes are excluded from aggregation.

## Phase 7 — HTML export

Goal: share and print the aggregation.

Changes:
- `lib/html-export.ts`: pure `renderModuleHtml(closure, rootId, options)`
  producing one self-contained file with inline CSS and no JavaScript: table of
  contents, nested `details` elements per module, per-node spaces, edge mappings
  via `getEdgeDisplay(...).detailedLabel`, the aggregated checklists from
  Phase 6, and `@media print` rules. **Escape all user-supplied text** — a node
  named with angle brackets must not corrupt the document.
- The inline SVG diagram needs node dimensions, which only React Flow knows at
  runtime. Capture `measured` width/height into `NodeViewModel` through a
  dedicated silent action that does **not** bump `revision` or push history, so
  measurement noise never marks the document dirty or pollutes undo.
- Rust `export_html(name, contents)` writing into `<storage>/exports/` and
  revealing it. `tauri-plugin-dialog` is the nicer save-as, later.

Acceptance:
- Snapshot tests over a two-level closure.
- A module named with HTML metacharacters round-trips escaped.
- Export of a module with no stored dimensions still produces a valid document
  (diagram omitted rather than broken).

## Phase 8 — Shared-editing safety

Goal: make reuse consequences visible before they bite.

Changes:
- A "used in N places" indicator whenever the user edits a module's interior or
  signature, plus a find-usages panel built on the Phase 3 index.
- "Duplicate this module before editing" affordance.
- An impact preview before any signature change, listing the usages whose
  bindings or edges would break. Validation reports the aftermath; the preview
  is what prevents it.
- README update covering the module/usage model, aggregation, and export.

Acceptance:
- Deleting a signature output shows the affected usages before committing.
- Find-usages navigates into a chosen usage with a correct breadcrumb.

## Sequencing

Phases 0 through 2 are prerequisites for everything else. Phase 3 unblocks both
4 and 6, which are independent: 4 is the authoring path, 6 is the payoff path.
To see the central idea working earliest, do 6 before 4 and hand-write a couple
of bindings in the JSON to exercise aggregation. Phase 7 depends only on 6, and
Phase 8 only on 3.
