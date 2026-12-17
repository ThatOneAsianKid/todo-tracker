# SPEC.md — Notion-Style To-Do Tracker

## 1. Overview & product goal

A single-user, local-only task tracker with a Notion-style look: quick add,
filterable list, complete/delete tasks. The stack is locked: Next.js App
Router + TypeScript, SQLite via built-in `node:sqlite` (no ORM, no native
deps), no auth, no external services. Two coding subagents build in parallel
in isolated git worktrees (backend branch, frontend branch) and merge to
`main`; this spec is the single source of truth.

## 2. MVP features

- Create a task (title + priority: `low` | `medium` | `high`).
- List all tasks (newest first).
- Toggle complete/incomplete.
- Delete a task.
- Client-side filter: `all` / `active` / `done`.
- Priority badge on each task; medium is the default.

Nothing else. No sorting, no editing titles, no due dates.

## 3. Out of scope

Auth, multi-user, drag-and-drop, deployment, mobile, persistence beyond
SQLite, tests beyond type-check + build, styling frameworks.

## 4. Frozen base (before parallel work)

The base commit contains exactly these files and nothing else (except dirs):
`package.json`, `tsconfig.json`, `next.config.ts`, `.gitignore`,
`next-env.d.ts`, `src/app/layout.tsx`, `src/lib/types.ts`.

`package.json`: deps `next`, `react`, `react-dom`; devDeps `typescript`,
`@types/node`, `@types/react`, `@types/react-dom`. Scripts: `dev`, `build`,
`start`. `engines.node >= 22.5` (required for `node:sqlite`).
`.gitignore` must include: `node_modules/`, `.next/`, `data/`.

`src/app/layout.tsx`: bare App Router layout (`<html><body>{children}</body></html>`,
metadata title "Tasks"). It does NOT import any CSS file; the frontend owns
styling via its own `page.tsx` import.

### 4.1 Frozen contract — `src/lib/types.ts` (verbatim, do not edit)

```ts
export type Priority = "low" | "medium" | "high";

export interface Task {
  id: string;          // crypto.randomUUID()
  title: string;
  completed: boolean;
  priority: Priority;
  createdAt: string;   // ISO 8601 UTC
  updatedAt: string;   // ISO 8601 UTC
}

export interface CreateTaskRequest { title: string; priority: Priority; }
export interface UpdateTaskRequest { completed?: boolean; priority?: Priority; }
export interface TaskListResponse { tasks: Task[]; }
export interface TaskResponse { task: Task; }
export interface ErrorResponse { error: string; }
```

### 4.2 API contract (backend implements, frontend consumes)

| Method | Path             | Request body            | Success | Errors                        |
|--------|------------------|-------------------------|---------|-------------------------------|
| GET    | `/api/tasks`     | —                       | 200 `TaskListResponse` | —                  |
| POST   | `/api/tasks`     | `CreateTaskRequest`     | 201 `TaskResponse`     | 400 `ErrorResponse`           |
| PATCH  | `/api/tasks/:id` | `UpdateTaskRequest`     | 200 `TaskResponse`     | 400 `ErrorResponse`, 404 `ErrorResponse` |
| DELETE | `/api/tasks/:id` | —                       | 204 (no body)          | 404 `ErrorResponse`           |

Rules: `title` must be non-empty after trim (else 400 `{"error":"..."}`);
`priority` must be one of the three literals (else 400). Unknown id →
404 `{"error":"task not found"}`. JSON only, UTF-8.

## 5. Task breakdown

### Backend branch (`backend` worktree)

**B1 — SQLite data layer**
- Owned file: `src/lib/db.ts`
- Deps: base (`src/lib/types.ts`)
- Acceptance:
  - `node:sqlite` `DatabaseSync` on `data/tasks.db`; `mkdirSync("data", {recursive:true})` first; schema `tasks(id TEXT PRIMARY KEY, title TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0, priority TEXT NOT NULL DEFAULT 'medium', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`.
  - Exports `listTasks(): Task[]` (ORDER BY `created_at` DESC), `createTask(input: CreateTaskRequest): Task`, `updateTask(id: string, patch: UpdateTaskRequest): Task | null` (bumps `updated_at`), `deleteTask(id: string): boolean`.
  - Single lazily-initialized module-level connection; no ORM, no raw SQL strings outside this file.

**B2 — Collection routes**
- Owned file: `src/app/api/tasks/route.ts`
- Deps: B1
- Acceptance:
  - `GET` → 200 `TaskListResponse`; `POST` → validate body per §4.2, 201 `TaskResponse`, invalid → 400 `ErrorResponse`.
  - Export `export const dynamic = "force-dynamic"` so routes never cache.
  - Import types only from `src/lib/types.ts`.

**B3 — Item routes**
- Owned file: `src/app/api/tasks/[id]/route.ts`
- Deps: B1
- Acceptance:
  - `PATCH` → 200 `TaskResponse`, unknown id → 404, invalid fields → 400 `ErrorResponse`.
  - `DELETE` → 204, unknown id → 404 `ErrorResponse`.
  - Types imported from `src/lib/types.ts`.

Backend branch verification: `npx tsc --noEmit`, then `npm run dev` + curl
smoke of all four endpoints against the contract. (`npm run build` may fail
pre-merge because `src/app/page.tsx` does not exist yet on this branch —
expected; full build runs on `main` after merge.)

### Frontend branch (`frontend` worktree)

**F1 — Fetch client**
- Owned file: `src/lib/api-client.ts`
- Deps: base (`src/lib/types.ts`)
- Acceptance:
  - Exports `fetchTasks(): Promise<Task[]>`, `createTask(req: CreateTaskRequest): Promise<Task>`, `updateTask(id, patch): Promise<Task>`, `deleteTask(id): Promise<void>`.
  - Non-2xx → throw `Error` carrying `ErrorResponse.error` (fallback `"request failed"`).
  - All request/response types imported from `src/lib/types.ts`; no `any`.

**F2 — Tasks hook**
- Owned file: `src/hooks/use-tasks.ts`
- Deps: F1
- Acceptance:
  - `"use client"` hook returning `{ tasks, loading, error, createTask, toggleTask, deleteTask }`.
  - Fetches on mount; mutations call the API then refresh state from the response (no full-page reload).
  - No external state libs; plain `useState`/`useEffect`/`useCallback`.

**F3 — UI + styles**
- Owned files: `src/app/page.tsx`, `src/app/globals.css`,
  `src/components/TaskForm.tsx`, `src/components/FilterBar.tsx`,
  `src/components/TaskList.tsx`, `src/components/TaskItem.tsx`
- Deps: F2
- Acceptance:
  - `page.tsx` is `"use client"`, imports `./globals.css`, composes the four components; filter state (`all|active|done`) is local and applied client-side.
  - TaskForm: title input + priority select + submit; FilterBar: three filter buttons; TaskItem: checkbox toggle, priority badge, delete button.
  - Notion-ish styling in `globals.css` only (system font stack, light theme, centered ~720px column, subtle borders).

Frontend branch verification: `npx tsc --noEmit` (UI renders against the API
only after merge; type-level integration is the branch gate).

## 6. Ownership table

| Path | Owner |
|------|-------|
| `package.json` | base-frozen |
| `tsconfig.json` | base-frozen |
| `next.config.ts` | base-frozen |
| `.gitignore` | base-frozen |
| `next-env.d.ts` | base-frozen |
| `src/app/layout.tsx` | base-frozen |
| `src/lib/types.ts` | base-frozen |
| `src/lib/db.ts` | backend |
| `src/app/api/tasks/route.ts` | backend |
| `src/app/api/tasks/[id]/route.ts` | backend |
| `src/lib/api-client.ts` | frontend |
| `src/hooks/use-tasks.ts` | frontend |
| `src/app/page.tsx` | frontend |
| `src/app/globals.css` | frontend |
| `src/components/TaskForm.tsx` | frontend |
| `src/components/FilterBar.tsx` | frontend |
| `src/components/TaskList.tsx` | frontend |
| `src/components/TaskItem.tsx` | frontend |

`data/tasks.db` is runtime-only and gitignored (not owned, never committed).
No file has two owners; no file is created by one side and edited by the
other — the merge to `main` is therefore conflict-free.

## 7. Definition of done

On `main` after merging both branches:

1. `npx tsc --noEmit` passes with zero errors.
2. `npm run build` passes.
3. API responses match §4.2 exactly: status codes, JSON shapes, and field
   names identical to `src/lib/types.ts` (verify with curl against the four
   endpoints, including 400/404 cases).
4. MVP features in §2 all work end-to-end in the browser: create, list,
   toggle, delete, filter.

## 8. Technical contract (exact)

### 8.1 SQLite DDL and TypeScript mapping

```sql
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY, title TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0, priority TEXT NOT NULL DEFAULT 'medium',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
```

Column mapping to `Task` in `src/lib/types.ts`:

- `id` TEXT ↔ `id: string` — generated via `crypto.randomUUID()`, never client-supplied.
- `title` TEXT ↔ `title: string` — non-empty after trim.
- `completed` INTEGER 0/1 ↔ `completed: boolean` — write `completed ? 1 : 0`, read `row.completed === 1`; no other mapping.
- `priority` TEXT ↔ `priority: Priority` — one of `low|medium|high`, default `medium`.
- `created_at`/`updated_at` TEXT ↔ `createdAt`/`updatedAt: string` — ISO 8601 UTC via `new Date().toISOString()`; `updated_at` bumped on every PATCH.

### 8.2 Folder structure

```
package.json                 # base-frozen — deps/scripts, engines.node >= 22.5
tsconfig.json                # base-frozen — strict TS config
next.config.ts               # base-frozen — Next config (default)
.gitignore                   # base-frozen — ignores node_modules/, .next/, data/
next-env.d.ts                # base-frozen — Next-generated type refs
src/app/layout.tsx           # base-frozen — root layout, no CSS import
src/lib/types.ts             # base-frozen — §4.1 contract types, do not edit
src/lib/db.ts                # backend — node:sqlite data layer (§5 B1)
src/app/api/tasks/route.ts   # backend — GET/POST collection route (§5 B2)
src/app/api/tasks/[id]/route.ts # backend — PATCH/DELETE item route (§5 B3)
src/lib/api-client.ts        # frontend — typed fetch client (§5 F1)
src/hooks/use-tasks.ts       # frontend — "use client" tasks hook (§5 F2)
src/app/page.tsx             # frontend — "use client" page, composes UI (§5 F3)
src/app/globals.css          # frontend — all styling (§5 F3)
src/components/TaskForm.tsx  # frontend — title input + priority select + submit
src/components/FilterBar.tsx # frontend — all/active/done filter buttons
src/components/TaskList.tsx  # frontend — renders TaskItem list
src/components/TaskItem.tsx  # frontend — checkbox toggle, priority badge, delete
data/tasks.db                # runtime-only, gitignored, never committed
```

### 8.3 JSON examples (verbatim)

POST `/api/tasks`, request `{"title":"buy milk","priority":"high"}` → 201:
`{"task":{"id":"3b241101-e2bb-4255-8caf-4136c566a9b0","title":"buy milk","completed":false,"priority":"high","createdAt":"2026-12-16T09:00:00.000Z","updatedAt":"2026-12-16T09:00:00.000Z"}}`
400 empty title: `{"error":"title must be a non-empty string"}` · 400 bad priority: `{"error":"priority must be low, medium, or high"}`.
GET `/api/tasks` → 200 (newest first):
`{"tasks":[{"id":"3b241101-e2bb-4255-8caf-4136c566a9b0","title":"buy milk","completed":false,"priority":"high","createdAt":"2026-12-16T09:00:00.000Z","updatedAt":"2026-12-16T09:00:00.000Z"}]}`.
PATCH `/api/tasks/3b241101-e2bb-4255-8caf-4136c566a9b0`, request `{"completed":true}` → 200:
`{"task":{"id":"3b241101-e2bb-4255-8caf-4136c566a9b0","title":"buy milk","completed":true,"priority":"high","createdAt":"2026-12-16T09:00:00.000Z","updatedAt":"2026-12-16T09:05:00.000Z"}}`
400 bad field → `{"error":"priority must be low, medium, or high"}` (or §8.6 equivalents) · 404 → `{"error":"task not found"}`.
DELETE `/api/tasks/3b241101-e2bb-4255-8caf-4136c566a9b0` → 204, empty body · 404 → `{"error":"task not found"}`.

All error bodies are exactly `{"error":"<message>"}` (`ErrorResponse`).

### 8.4 Route-handler signatures (Next 15/16 App Router)

`src/app/api/tasks/route.ts`:

```ts
export const dynamic = "force-dynamic";
export async function GET(): Promise<Response> { /* 200 TaskListResponse */ }
export async function POST(req: NextRequest): Promise<Response> { /* 201 | 400 */ }
```

`src/app/api/tasks/[id]/route.ts` — Next 15/16: `params` is a Promise, must be awaited:

```ts
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
export async function PATCH(req: NextRequest, { params }: Ctx): Promise<Response> {
  const { id } = await params; /* 200 TaskResponse | 400 | 404 */
}
export async function DELETE(_req: NextRequest, { params }: Ctx): Promise<Response> {
  const { id } = await params; /* 204 no body | 404 */
}
```

Success: `Response.json(payload, { status })`; DELETE success: `new Response(null, { status: 204 })`, NO body.
Malformed JSON: wrap `await req.json()` in try/catch → 400 `{"error":"invalid JSON body"}`. Types imported only from `src/lib/types.ts`.

### 8.5 node:sqlite patterns

```ts
// src/lib/db.ts — module-level singleton, HMR-safe via globalThis
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const g = globalThis as unknown as { __tasksDb?: DatabaseSync };
function getDb(): DatabaseSync {
  if (!g.__tasksDb) {
    mkdirSync("data", { recursive: true });
    g.__tasksDb = new DatabaseSync("data/tasks.db");
    g.__tasksDb.exec(
      "CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, title TEXT NOT NULL," +
      " completed INTEGER NOT NULL DEFAULT 0, priority TEXT NOT NULL DEFAULT 'medium'," +
      " created_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
  }
  return g.__tasksDb;
}
```

- Prepared statements with bound parameters only (`stmt.run(...)`/`.all(...)`); NEVER interpolate user input into SQL.
- `listTasks()`: `ORDER BY created_at DESC`; `createTask` sets both timestamps; `updateTask` bumps `updated_at`, returns `null` if no row matched; `deleteTask` returns whether `changes > 0`.

### 8.6 Validation rules

| Field      | Rule                                        | Status | Error message                          |
|------------|---------------------------------------------|--------|----------------------------------------|
| body       | valid JSON object                           | 400    | `invalid JSON body`                    |
| title      | `typeof === "string"`, non-empty after trim | 400    | `title must be a non-empty string`     |
| priority   | exactly `low` \| `medium` \| `high` (POST)  | 400    | `priority must be low, medium, or high`|
| priority   | PATCH: omit, or one of three literals       | 400    | `priority must be low, medium, or high`|
| completed  | PATCH: omit, or `boolean`                   | 400    | `completed must be a boolean`          |
| id         | matches an existing row                     | 404    | `task not found`                       |
| unknown    | PATCH body with no recognized fields        | 400    | `no valid fields to update`            |