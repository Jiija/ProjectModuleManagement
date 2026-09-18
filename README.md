# Graph Editor

A local-first desktop editor for a database of **modules**. A module is a stored
document: a *signature* (its named input and output **resources**) plus the graph
describing its inner operation. Each node in that graph is a *usage* — it
declares the interface it requires and may **bind** to another module that
satisfies it, which is how graphs nest.

Every node also carries four free-text **spaces** — requirements, tasks,
verification, and state transitions — which exist to be rolled up across the
module hierarchy into operational workflows.

Built with Tauri 2 (Rust) around a Next.js 16 / React 19 frontend using
React Flow, Zustand, Tailwind, and shadcn/ui.

## Running it

The app is a desktop shell, so this is the entry point you want:

```bash
npm install
npm run tauri dev
```

`npm run dev` also works and starts the frontend on its own at
<http://localhost:3000>. In that mode there is no Rust backend, so modules are
kept in `localStorage` instead of files — useful for UI work, not for real data.

| Command | What it does |
| --- | --- |
| `npm run tauri dev` | Full desktop app with file-backed storage |
| `npm run dev` | Frontend only, modules in `localStorage` |
| `npm run tauri build` | Bundle the desktop app |
| `npm test` | Vitest suite for the pure model layer |
| `npm run lint` | ESLint |
| `cargo test` (in `src-tauri/`) | Rust unit tests |

## How storage works

A module and its **view state** are stored separately, because they change for
different reasons and belong to different owners.

- **Module** (signature, nodes, resources, edges, bindings, spaces) —
  pretty-printed JSON in the app data directory under `graphs/<id>.json`, written
  by Rust. Saves are write-then-rename so an interrupted save cannot truncate an
  existing file. The header card in the app shows the exact folder.
- **View** (node positions) — `localStorage`, keyed by module id. Layout is
  therefore per-machine and does not travel with the module file.

Because the two can drift, `reconcileView` runs on load and after every
mutation: it gives every node a position, drops entries for nodes and edges that
no longer exist, and returns the original object when nothing needed fixing.

Module ids become file names, so the Rust side accepts only
`[A-Za-z0-9_-]{1,128}`. Beyond that id, **Rust treats a module as opaque JSON**:
the schema lives in TypeScript, so adding a field cannot be silently dropped on
the next save. Every document read from disk passes through `normalizeModule`,
which fills defaults and upgrades older schema versions.

## Editing model

Everything that changes a module goes through a pure command in
`lib/graph-commands.ts` and lands in the store through a single `commit` seam,
which reconciles the view, clears selection that no longer resolves, records
undo history, and marks the document dirty. `updatedAt` means "last persisted"
and is stamped only on save.

Saving is automatic about a second after you stop typing, and `Ctrl/Cmd+S`
forces it. Text inputs keep a local draft and commit on a pause, so typing does
not rebuild the canvas on every keystroke, and one burst of typing is one undo
step.

### Keyboard

| Shortcut | Action |
| --- | --- |
| `Ctrl/Cmd+S` | Save now |
| `Ctrl/Cmd+Z` | Undo |
| `Ctrl/Cmd+Shift+Z` or `Ctrl+Y` | Redo |
| `Delete` / `Backspace` | Delete the selected node or edge (ignored while typing) |

## Layout

```
app/page.tsx              Layout plus React Flow wiring
components/graph/         Canvas node, inspectors, module picker, overlays
components/ui/            shadcn primitives
lib/module-model.ts       Module, usage, and binding types; repository interface
lib/module-normalize.ts   Turns stored JSON into a valid module
lib/graph-commands.ts     Pure transformations of a module's implementation
lib/graph-selectors.ts    Lookups and edge display
lib/graph-validation.ts   Structural checks surfaced in the canvas overlay
lib/graph-view-model.ts   View state and reconciliation
lib/graph-store.ts        Zustand store, history, persistence orchestration
lib/repositories.ts       Picks the Tauri or browser backend at runtime
src-tauri/src/lib.rs      File storage commands
docs/                     The implementation plan for the module system
```

## The module boundary

A module's signature is mirrored inside its own implementation as **boundary
nodes**, so the interface can be wired up from the inside. The directions invert
there: a module input is something the implementation draws from, so it appears as
an *output* of the "Module inputs" node.

Mirroring is by resource id, which is why renaming a signature resource leaves
every edge intact while removing one prunes the port and the edges that used it.
The nodes are derived, so they cannot be deleted and their ports are not editable
in place — the signature editor in the inspector is the only way to change them. A
side with no resources gets no node at all, so a module without a signature has an
uncluttered canvas.

## Not built yet

`NodeBinding` exists in the model but nothing writes it: there is no binding UI,
no drill-down navigation, and no space aggregation or HTML export. Resource
`contracts` exist with no UI and nothing reads them. See
`docs/plan-modules-and-aggregation.md` for the sequence that fills these in.
