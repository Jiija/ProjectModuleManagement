# Plan: Economic modules, bindings, and space aggregation

Audience: an agent implementing this without access to the design conversation.

## Progress

| Phase | Status |
| --- | --- |
| 0 — Make the schema safe to change | done |
| 1 — Vocabulary and model | done |
| 2 — Boundary nodes mirror the signature | done |
| 3 — Module index | done |
| 4 — Binding and the library | done |
| 5 — Projects, contexts, and navigation | done |
| 6 — Aggregation | done |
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
- **Resource** — a named input or output. Its **name** is what makes signatures
  comparable; `contracts` exist in the model but nothing reads them yet.
- **Space** — one of four free-text fields on a node.
- **Project** — the module the client currently has open as the root of its
  breadcrumb and its roll-up. Client state, never stored in a module. Any module
  can be opened as a project, which is what lets a submodule be operated as a
  workstream of its own rather than only read as part of its parent.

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
9. **Project and context are two separate axes of client state.** `context` is
   where you are *inside* a project: which module you have drilled into and which
   surface is focused. `project` is which module the drill-down is rooted at.
   Drilling into a submodule pushes a frame and keeps the parent's ancestry and
   roll-up; opening that same submodule *as a project* re-roots on it, so it gets
   its own breadcrumb home and its own aggregation. Neither writes anything to the
   model — a project is a viewpoint, which is the client-side counterpart of
   decision 3.
10. **The library browses by signature, not by module name.** A module is defined
    primarily by its signature, so modules sharing one are interchangeable
    implementations and the browsing view groups them under it. The same grouped
    list is what appears when binding a node, filtered to the modules that can
    satisfy it. Signatures are compared on **normalized resource names**;
    `contracts` stay unused until they earn their place, and because only
    `signatureKey` and `canSatisfy` read the signature, adopting them later is a
    two-function change.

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
  - *As built:* a side with no resources gets no node, so a module that has not
    declared a signature keeps an uncluttered canvas rather than showing two
    portless boxes — which is what every document looked like before this phase.
    The node appears the moment the first resource is declared.
  - *As built:* the mirrored side shares the signature array by reference, which
    makes the unchanged check an identity comparison. The cost is that the
    signature is written to disk twice; reconcile on load re-establishes the
    sharing.
- A signature editor for the module you are currently inside.
- Guard rails: boundary nodes cannot be deleted, and their resources are not
  editable in place — the inspector directs the user to the signature editor.
- `graph-validation.ts` gains: signature/boundary mismatch (error), a module
  output that nothing inside produces (error — the module promises something it
  cannot deliver), a module input that nothing inside draws from (warning), and
  duplicate names within the signature (warning). Boundary nodes are exempt from
  the isolated-node, unconnected-input and duplicate-name warnings, since those
  questions are answered at the signature instead.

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
- `lib/signature.ts` needs two different relations, and they must not be
  conflated:
  - `signatureOf(module)` and `signatureKey(signature)` — a canonical,
    order-insensitive string that is *equal* for interchangeable signatures. This
    is an equivalence relation, and it is what the browsing view groups on. A
    resource name normalizes by trimming, lowercasing, and collapsing internal
    whitespace; the key is the JSON encoding of the sorted input names and the
    sorted output names, so it stays unambiguous whatever a name contains.
    Duplicates are significant, so these are multisets rather than sets.
  - `canSatisfy(nodeInterface, signature)` returning either a proposed port
    mapping or a report of what is unmatched. This is a partial, asymmetric
    relation: a module may offer more outputs than the usage consumes. Match on
    normalized names, then order. Order-insensitive.
- Store actions: `bindNode(nodeId, moduleId, mapping)`, `unbindNode(nodeId)`,
  and `createModuleFromNode(nodeId)` which promotes a stub into a new module
  whose signature is the node's ports, bound with an identity mapping.
- Browsing surface, which is what the current module picker grows into: modules
  grouped by `signatureKey`, the signature itself as the group header, member
  modules listed as alternatives with usage counts from the Phase 3 index. Two
  entry points sharing one component:
  - **global**, where selecting a module opens it as a project (Phase 5);
  - **contextual**, opened from a selected node and pre-filtered by `canSatisfy`,
    where selecting a module binds it and "new module from this node" creates one.
- Modules with an empty signature all collapse into one group, which is what every
  existing document looks like today. They belong in an explicit "unspecified
  signature" bucket rather than one giant group that reads as if they were
  interchangeable.
- Refuse any bind that `wouldCreateCycle`.
- Validation: a binding whose mapping references missing module ports (error);
  an unbound node (informational, "not yet implemented").

Acceptance:
- A `canSatisfy` test matrix covering exact match, reordered ports, extra module
  outputs, missing inputs, and a name mismatch.
- `signatureKey` is equal for two modules whose ports differ only in order or in
  the casing and padding of their names, and differs as soon as one port differs.
- A module with two ports of the same name does not group with a module that has
  that name once.
- Rebinding a node to a different compatible module leaves all edges intact.
- Binding a module that transitively contains the host is refused.

## Phase 5 — Projects, contexts, and navigation

Goal: one navigation model for graphs, spaces, the library, and reports, on two
axes — which project you are in, and where you are inside it.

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
- The project axis sits above all of that:

      activeProject: string | null            // null means the browsing view
      contexts: Record<string, Context>       // remembered context per project

  with the invariant `contexts[activeProject].frames[0].moduleId ===
  activeProject`. A project is therefore fully described by its root module id;
  everything else about it is remembered navigation. Exactly one project is active
  at a time — tabs and multiple windows are deliberately out of scope, and
  switching is cheap precisely because each project remembers where it was left.
- `openAsProject(moduleId)` sets `activeProject` and restores that project's
  remembered context, or starts a fresh one rooted at the module. It is reachable
  from the browsing view and from any node in a graph, which is how a submodule
  becomes its own workstream. `closeProject()` returns to browsing.
- Persist the active project the way `preferences.ts` already persists the last
  opened module, so a reload lands where the user left off.
- Store holds `context`, a separate back/forward `history: Context[]`, and
  per-context view state (selection, viewport, scroll) keyed by `contextKey`,
  pruned the way `reconcileView` prunes stale entries.
- Breadcrumb bar; clicking crumb *i* is `frames.slice(0, i + 1)`. The breadcrumb
  never rises above the project root, and the root crumb is the project.
- Spaces render as a full surface replacing the canvas.
- Drilling into a node opens its bound module; an unbound node offers
  bind-or-create instead. Refuse drill-in that would revisit a module already in
  `frames`. Every drilled-in module also offers "open as project", which is the
  escape hatch when the ancestry stops being the thing you care about.
- The existing flush-before-switch logic keys on `currentModuleId` changing, so
  moving between a canvas and a space in the same module triggers no save, while
  switching project always crosses a document boundary and so always flushes.
- Add `viewport` to `GraphViewModel` and restore it per frame; `fitView` applies
  only when there is no stored viewport.

Acceptance:
- Context and project reducers are unit-tested with no React involved.
- Returning to a previously visited frame restores its selection and viewport.
- Switching to a project and back restores the context it was left in.
- Opening a submodule as a project makes it the root crumb, with no ancestry
  above it, and leaves the model byte-identical.
- Switching modules flushes unsaved edits; opening a space does not.

As built, two deviations:
- **Viewport is per module, not per context.** It lives on `GraphViewModel`, so a
  graph looks the same however you reached it, while selection is remembered per
  `contextKey`. A viewport is a property of a graph; a selection is a property of
  a visit.
- **No back/forward stack.** The breadcrumb plus one remembered context per
  project covered every case that came up, and a linear history over two axes
  needs a use it could not yet justify. Add it when something wants it.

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
- `rootId` is the **project** root, not the current frame, so opening a submodule
  as its own project scopes every report to that submodule. This is the payoff of
  the project axis: the same module yields a whole-programme task list when its
  parent is the project, and a single workstream's task list when it is.

Acceptance:
- Aggregation over a two-level closure returns entries in stable document order
  with correct provenance paths.
- `maxDepth` truncates without losing shallower entries.
- A cyclic closure terminates and reports the cycle rather than hanging.
- Boundary nodes are excluded from aggregation.

As built, three deviations:
- **`aggregateSpaces`, not `collectSpaceEntries`.** It returns
  `{ entries, cycles, missing, truncated }`, because a report has to be able to
  say why it stopped somewhere rather than quietly under-reporting.
- **Only the current path blocks a descent, not a visited set.** A module used
  twice in two branches is aggregated twice: both usages are work to be done. Only
  a module already open above the current node is refused, which is what a cycle
  actually is here.
- **`progressOf` distinguishes tracked from total.** Unmarked lines count as
  items; only lines carrying a `[ ]` or `[x]` count towards progress, so a prose
  list is not reported as 0% done.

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
