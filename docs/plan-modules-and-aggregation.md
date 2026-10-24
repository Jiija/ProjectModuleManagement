# Plan: Economic modules, bindings, and space aggregation

Audience: an agent implementing this without access to the design conversation.

## Progress

| Phase                                    | Status      |
| ---------------------------------------- | ----------- |
| 0 — Make the schema safe to change       | done        |
| 1 — Vocabulary and model                 | done        |
| 2 — Boundary nodes mirror the signature  | done        |
| 3 — Module index                         | done        |
| 4 — Binding and the library              | done        |
| 5 — Projects, contexts, and navigation   | done        |
| 6 — Aggregation                          | done        |
| 7 — HTML export                          | not started |
| 8 — Shared-editing safety                | not started |
| 9 — State transition graph per component | not started |
| 10 — Space stores                         | not started |
| 11 — Upload the module graph            | not started |
| 12 — Upload and convert a space         | not started |
| 13 — Storage browser                    | not started |
| 14 — Literate implementations           | not started |

## What this project is

A local-first desktop editor (Tauri 2 + Next.js 16 + React Flow + Zustand) for a
database of **economic modules**. A module is defined primarily by its
input/output signature. Opening a module lets you describe its inner operation as
a graph. Each node in that graph either binds to an existing module from the
database (chosen by signature compatibility) or is a stub that can be promoted
into a new module.

Each node carries four **spaces**: requirements, tasks, verification, state
transitions. Today those are free text on the node. They become keys into a
store of items, so a space can be checked off, queried, and published. The
central purpose of the product is **aggregation**: rolling those items up across
the module hierarchy into the workflows that drive development and production
(a task list, a requirements document, a verification checklist).

The first workspace is local. The product is aimed at global collaboration, so
the module graph and each space are stores that can each live locally or in a
global workspace, and a local store can be uploaded into a global one.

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
- **Space** — one of four concerns on a node: requirements, tasks, verification,
  state transitions. The node holds a **space key**. The items live in that
  space's store. Until Phase 10 the items are still the free-text field.
- **Space key** — `(moduleId, nodeId, space)`. Stable across machines and
  databases. A JIRA id or a file path is never the key.
- **Workspace** — one store. The module graph is a workspace. Each space is its
  own workspace. A workspace is local or global.
- **Adapter** — the implementation of a workspace for one protocol: local files,
  a global workspace, JIRA. How a key is written (labels, a custom field) is
  configuration on the instance.
- **Upload** — publish the records of one local workspace into one global
  workspace. One direction. Modules and space items upload separately.
- **Project** — the module the client currently has open as the root of its
  breadcrumb and its roll-up. Client state, never stored in a module. Any module
  can be opened as a project, which is what lets a submodule be operated as a
  workstream of its own rather than only read as part of its parent.
- **State graph** — the states of one component and the transitions between
  them. One per node, and a different graph from that node's implementation.
  Not built yet; see Phase 9. Until then the `stateTransitions` space is prose.

## Decisions already made

1. **Keep React Flow.** Its value is viewport math, DOM measurement of handles,
   SVG edge geometry, and interactive connecting. Coupling is confined to
   `lib/graph-flow-adapter.ts`, `components/graph/domain-node.tsx`, and the
   canvas wiring in `app/page.tsx`.
2. **Spaces live on nodes, inside implementations.** Modules never have authored
   spaces; a module's spaces view is the roll-up of its graph. The roll-up is
   read-only until Phase 10, when it writes items back to the space store and
   still does not write them onto the module.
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
   where you are _inside_ a project: which module you have drilled into and which
   surface is focused. `project` is which module the drill-down is rooted at.
   Drilling into a submodule pushes a frame and keeps the parent's ancestry and
   roll-up; opening that same submodule _as a project_ re-roots on it, so it gets
   its own breadcrumb home and its own aggregation. Neither writes anything to the
   model — a project is a viewpoint, which is the client-side counterpart of
   decision 3.
10. **The library browses by signature, not by module name.** A module is defined
    primarily by its signature, so modules sharing one are interchangeable
    implementations and the browsing view groups them under it. The same grouped
    list is what appears when binding a node, filtered to the modules that can
    satisfy it. Folders and tags (Phase 13) narrow that shelf; they do not
    replace the signature group. Signatures are compared on **normalized resource names**;
    `contracts` stay unused until they earn their place, and because only
    `signatureKey` and `canSatisfy` read the signature, adopting them later is a
    two-function change.
11. **The implementation graph decomposes; it does not narrate a lifecycle.**
    A node is a component. An edge is a resource that component exchanges with
    another, and the resource is a different thing on each side of a component —
    a library is not a draft renamed. The states a component passes through are
    not edges in this graph. They belong to that component's own state graph
    (Phase 9). Renaming one artifact at each step (`Draft` → `Bound draft` →
    `Stored modules`) is a state transition graph drawn with the transitions as
    nodes, and it is the wrong graph. A component earns its place by owning work
    items. A diagram that restates the source tree does not drive development,
    and the folders stay cut by mechanism (`lib/` for pure functions,
    `components/graph/` for surfaces).
12. **The module graph is one workspace. Each space is another.** Either can be
    local or global without the other moving. The graph carries space keys and
    no item text. Uploading the graph shares the structure. Uploading a space
    shares that space's items. A global graph may point at a local space until
    that space is uploaded.
13. **Adapters share two operations: load items for a set of keys, and write one
    item back.** The space surface loads one key. The report loads every key in
    the project. Both write through the same call, so checking an item in the
    report changes the store and does not rewrite the module. Mapping rules for
    a protocol (JIRA labels versus a custom field) are data on the adapter
    instance. A new class exists only for a new protocol.
14. **Upload is local to global, one workspace at a time.** After upload the
    global workspace is the shared copy. Continuous two-way sync is out of scope.
    The translation a remote system needs (a JIRA issue id, a label) stays in
    the adapter. The module keeps the space key, so the same module opens
    against the local store on a machine with no access to that system.
15. **An implementation is authored as Markdown with Structurizr DSL
    insertions. The shipped module is a package in another store.** Fork the
    DSL where this model needs syntax Structurizr does not have: named ports, a
    binding, and a space key. The interpreter is TypeScript in this repository,
    built from the published grammar and the workspace JSON schema. Do not vendor
    the Java runtime. Stock Structurizr tools will not parse the dialect. A later
    export may still emit a C4 view those tools can open, with the extensions
    folded into properties.
    One Markdown file is one implementation. Each fenced insertion is catalogued
    as its own module and grouped in the editor by signature, folder, and tags.
    The prose around an insertion is the authoring form of that module's spaces.
    Compiling writes the package — signature, graph, bindings, space keys — into
    the module workspace, and writes the extracted items into the space stores.
    The editor opens, binds, aggregates, and uploads packages.     The Markdown stays
    the source. A file map, if added, is a many-to-many list of paths on the
    package, excluded from the signature.
16. **An assistant writes Markdown, and the compiler accepts it.** A model can
    read a source file and propose a change to its prose or to a fenced
    insertion. The catalogue (ids, signatures, folder, tags) is the context it
    needs, not a dump of every package. The proposal is applied to the source.
    The interpreter then either produces the package and the space items, or
    rejects the insertion. The assistant does not write the package database.
    There is no assistant phase in this plan; any later one uses this gate.
17. **Folders and tags organize the shelf. The signature still defines the
    module.** A folder is a path stored on the module, and tags are a list of
    labels stored on it. Neither is a directory on disk: module files stay one
    document per id, so upload and ids do not change when a module is moved
    between folders. The storage browser is where you find a module among many.
    The binding list is still the modules that can satisfy the selected node,
    with folder and tag as optional filters.

## Open decision

Because an implementation is shared by every usage of its module, node spaces
_inside_ a module are shared across all its usages. Only usage-level node spaces
differ. If per-usage inner data is required, it needs path-keyed overrides (the
instance-override problem). **Recommendation: start shared. Do not build
overrides in this plan.** Revisit if the need appears. Space items follow the
same rule: the key names the node inside the shared module, so every usage of
that module sees the same items.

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
  - _As built:_ a side with no resources gets no node, so a module that has not
    declared a signature keeps an uncluttered canvas rather than showing two
    portless boxes — which is what every document looked like before this phase.
    The node appears the moment the first resource is declared.
  - _As built:_ the mirrored side shares the signature array by reference, which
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
    order-insensitive string that is _equal_ for interchangeable signatures. This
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
- Breadcrumb bar; clicking crumb _i_ is `frames.slice(0, i + 1)`. The breadcrumb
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

Amendment, once Phase 10 has landed: the exported checklists are the items in
the space stores, not the prose fields. Phase 7 may ship against the prose.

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

## Phase 9 — State transition graph per component

Goal: every component can carry its own state transition graph, and that graph
is not the implementation.

The implementation graph stays a decomposition: nodes are components, edges are
the resources they exchange (decision 11). A state graph answers a different
question — which states _this_ component can be in, and which transitions move
it — so it belongs to one node. Two components in one module have two state
graphs. Editing one does not add or remove implementation nodes or edges.

Changes:

- A state graph on the node: states, and transitions from one state to another.
  Persist it on the node so it travels with the module. Do not encode it as the
  module's implementation, and do not overload the `stateTransitions` prose
  space; that space stays prose and can later be migrated into the graph.
  Once the stateTransitions workspace exists (Phase 10), this graph is that
  workspace's record for the node's space key, and it leaves the module document.
- A surface for the selected node's state graph, distinct from the implementation
  canvas. A node with no state graph still opens the canvas as it does today.
- Aggregation does not walk state graphs in this phase. How a transition graph
  rolls up is a later decision, made once there is something real to roll up.

Acceptance:

- Two components in one module keep independent state graphs.
- Adding a state or a transition does not change that module's nodes, edges, or
  signature.
- Opening a component that has no state graph shows the implementation canvas.

## Phase 10 — Space stores

Goal: a space is a set of items the user can change, and the report writes back.

Changes:

- An item is `{ id, moduleId, nodeId, space, text, checked? }`. `checked` is
  absent when the item has no checkbox. The space key is the identity that
  crosses stores.
- `SpaceStore`: `loadItems(keys)` and `writeItem(item)`. The local implementation
  is files beside the modules. No JIRA and no global workspace in this phase.
- Entering a space loads that one key and edits items in the store. The report
  loads every key in the project closure and uses the same write. Checking an
  item does not mark the module dirty and does not push an undo step for the
  graph.
- Migrate existing prose with `parseItems` once, then the text field on the node
  is no longer the source. `aggregateSpaces` reads items from the store. Keep
  the walk, the provenance, and the depth limit; change where the text comes from.
- A space with no items is empty, not an error. Boundary nodes still have none.

Acceptance:

- Checking an item in the report is visible when that node's space is opened,
  and the module file is byte-identical.
- A project report and a submodule opened as its own project return different
  item sets from the same store.
- Prose written before this phase reappears as items, including `[x]` and `[ ]`.

## Phase 11 — Upload the module graph

Goal: a local library can be published into a global workspace.

Changes:

- A workspace adapter for modules: load, save, and `upload(local, global)`.
  Upload copies modules. It does not copy space items. Space keys on the nodes
  are unchanged, so a global graph still resolves against whatever space store
  is bound locally.
- The first global adapter may be a second directory or an HTTP store with the
  same documents. It must not be JIRA, and it must not be a hosted product with
  accounts. Those are later adapters on this same interface.
- Ids are already globally unique. Upload never rewrites them. The seeded
  well-known ids (`editor`, and anything else hand-authored) are the exception
  to document, not a second id scheme.

Acceptance:

- After upload, opening the global workspace shows the same modules, signatures,
  and bindings.
- A module edited locally after upload is not silently overwritten in the global
  workspace. Upload is explicit.
- Space items remain in the local space store and still open from the uploaded
  graph.

## Phase 12 — Upload and convert a space

Goal: one space can move to another database without moving the graph or the
other spaces.

Changes:

- Each space has its own adapter binding. Tasks may go to JIRA while
  requirements stay local. The editor still sees items.
- The JIRA adapter's configuration says how a space key is written (labels, a
  component, a custom field). The issue id it creates is stored on the adapter,
  not on the module.
- Upload converts local items for the selected space into that adapter and
  leaves the other spaces where they are. State transitions may have no remote
  equivalent; that space stays local.
- `loadItems` for a report may call more than one adapter. The result is still
  one list of items with provenance.

Acceptance:

- Uploading tasks creates the remote records and a second upload does not
  duplicate them.
- Opening the module with the local adapter, and no JIRA credentials, still
  shows the graph and the local spaces.
- Requirements are unchanged by a tasks upload.

## Phase 13 — Storage browser

Goal: find a module in the local library by where you put it and how you
labeled it, without giving up signature grouping.

The current browser is a flat list grouped by signature, filtered by name. That
is the right list when binding a node. It is a poor shelf once the library is
large. Folders and tags are the shelf.

Changes:

- Add `folder: string` and `tags: string[]` to `ModuleModel`, defaulting to `""`
  and `[]` in `normalizeModule`. `folder` uses `/` as the separator (`ops/billing`).
  A tag is matched case-insensitively and stored as the user typed it. Empty
  segments and duplicate tags are dropped.
- Do not move the JSON files. The repository stays one file per module id.
- The storage browser (no node selected) shows the folder tree, the modules in
  the open folder including those in nested folders, and a tag filter. Search
  still matches the name and also matches a tag. A module with an empty folder
  sits at the root.
- Inside a folder, modules remain grouped by signature, so two implementations
  of one interface are still beside each other.
- The binding browser keeps today's rule: only modules that satisfy the node.
  Folder and tag filters narrow that list and never add a module the signature
  rejects.
- Renaming a folder rewrites `folder` on each affected module through the commit
  seam. Deleting a folder moves its modules to the parent path, or to the root
  when the deleted path was the whole folder.

Acceptance:

- A module moved from the root into `ops/billing` keeps its id, its file name,
  and its bindings.
- Two modules with the same signature still appear in one group inside a folder.
- Filtering by a tag hides modules that lack it, in both the storage browser and
  the binding list.
- A module saved by an older build loads with no folder and no tags.

Amendment, once Phase 14 has landed: the shelf browses the Markdown sources.
Folder and tags live in the document's front matter. The catalogue groups the
insertions inside them. The package database is unchanged by a retag.

## Phase 14 — Literate implementations

Goal: a person writes an implementation as a Markdown document, and the editor
catalogues the DSL inside it and ships a package.

Changes:

- A source file is Markdown. Front matter holds `folder` and `tags`. Fenced
  blocks in the forked dialect are the modules. The prose before an insertion,
  up to the previous insertion or the previous heading, is that module's spaces,
  split by heading (`Requirements`, `Tasks`, `Verification`, `State transitions`).
  Missing headings are empty spaces.
- The dialect adds named ports, a binding, and the space key to the Structurizr
  grammar. Everything else that the catalogue needs from an insertion should stay
  stock syntax, so the fork stays small. The interpreter is TypeScript. Its
  output for one insertion is one `ModuleModel` plus the items extracted from the
  surrounding prose.
- Cataloguing records each insertion by a stable id declared in the block, the
  source path, and the span. The storage browser lists source files. The graph
  editor groups the catalogue by signature. Opening a module opens its package.
- Compiling writes packages into the module workspace and items into the space
  stores. Recompiling the same insertion updates that package in place and does
  not mint a new id. The Markdown file is not what upload sends. Upload sends
  the package, and, separately, the space items.
- A package edited only in the graph editor is a package with no source span.
  The next compile of a source that claims the same id replaces it. Hand-built
  JSON modules remain valid packages; they are simply packages nobody compiled
  from Markdown.

Acceptance:

- One Markdown file with two insertions yields two modules, grouped by their
  signatures, and the prose under each is that module's items.
- Changing a tag in the front matter does not change either module id.
- Compiling twice does not duplicate packages or items.
- A module that came from JSON, with no source span, still opens, binds, and
  aggregates.

## Sequencing

Phases 0 through 2 are prerequisites for everything else. Phase 3 unblocks both
4 and 6, which are independent: 4 is the authoring path, 6 is the payoff path.
To see the central idea working earliest, do 6 before 4 and hand-write a couple
of bindings in the JSON to exercise aggregation. Phase 7 depends only on 6, and
Phase 8 only on 3. Phase 9 depends only on the module model (Phase 1) and is
independent of 7 and 8; when Phase 10 exists, the state graph moves into the
stateTransitions workspace.

Phase 10 is the next step that makes the report drive work. It depends on 6.
Phase 11 depends on the module repository (Phase 0) and does not depend on 10.
Phase 12 depends on 10, and on 11 only for the idea of upload; a space can be
uploaded while the graph stays local. 7, 8, and 9 can proceed in parallel with
10–12. After 10, Phase 7's export reads items from the space stores.

Phase 13 depends only on the module model and the library browser (Phases 1 and
4). It does not depend on 10–12. Upload (Phase 11) carries `folder` and `tags`
because they are fields on the module.

Phase 14 depends on the module model (Phase 1) and produces the packages that
Phases 10–13 store, browse, and upload. It can start before those phases; until
it lands they keep using JSON modules as both source and package. After it
lands, JSON is the package only.
