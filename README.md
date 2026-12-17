# Task Tracker

![Task Tracker app: task form with priority selector, All/Active/Done filter bar, and task list](docs/screenshot.png)

A Notion-style to-do list built with Next.js (App Router), TypeScript, and SQLite — and, more interestingly, **built end-to-end by an orchestrated swarm of AI agents against a frozen written contract**, with zero merge conflicts and a passing verification gate.

The app itself is a small full-stack CRUD project. The reason to read this repo is the engineering process: a project-manager persona wrote [`SPEC.md`](SPEC.md) (features, file ownership, exact API contract), two builder agents implemented backend and frontend **in parallel in isolated git worktrees** against that frozen contract, a code reviewer audited the merge, and a verification gate ran install → typecheck → build → 11/11 integration smoke checks. Every claim below is reproducible from the commit graph and `npm test`.

## Features

- Create tasks with a title and priority (`low` / `medium` / `high`)
- Toggle completion and update priority
- Filter list by All / Active / Completed
- Delete tasks
- Client state managed by a custom `use-tasks` hook over a typed API client
- Single user, no auth — **all visitors share one list** (see [Limitations](#limitations))

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16, App Router, route handlers (`force-dynamic`) |
| Language | TypeScript, strict |
| Database | SQLite via Node's built-in `node:sqlite` — zero native dependencies |
| UI | React 19, no component library |
| ORM | None — prepared statements with bound parameters only |

## Architecture

```
Browser
  └─ page.tsx → components (TaskForm, FilterBar, TaskList, TaskItem)
        └─ use-tasks hook → api-client (typed fetch wrappers)
              │  HTTP
              ▼
        /api/tasks, /api/tasks/[id]   (route handlers)
              ▼
        lib/db.ts                     (node:sqlite singleton, prepared statements)
              ▼
        data/tasks.db                 (local file, gitignored)
```

The API contract lives in [`src/lib/types.ts`](src/lib/types.ts) and was **frozen in the base commit** before either builder agent started, which is what made the parallel, conflict-free merge possible. `SPEC.md` §8 pins the exact JSON shapes, status codes, and error messages.

## Getting started

Requires Node.js >= 22.5 (developed and tested on Node 26).

```bash
npm install
npm run dev        # http://localhost:3000
```

Production:

```bash
npm run build
npm start
```

Tests:

```bash
npm test           # builds, starts the server on :3987, runs the integration suite
```

The integration suite (`tests/api.test.ts`) exercises the real HTTP surface end to end: it creates tasks, checks every status code and exact error message from the contract, then deletes what it created. It writes to the local, gitignored `data/tasks.db`.

## API

| Method | Path | Success | Errors |
| --- | --- | --- | --- |
| GET | `/api/tasks` | 200 `{ tasks }` (newest first) | — |
| POST | `/api/tasks` | 201 `{ task }` | 400 `invalid JSON body` · `title must be a non-empty string` · `priority must be low, medium, or high` |
| PATCH | `/api/tasks/:id` | 200 `{ task }` | 400 `invalid JSON body` · `completed must be a boolean` · `priority must be low, medium, or high` · `no valid fields to update` · 404 `task not found` |
| DELETE | `/api/tasks/:id` | 204, empty body | 404 `task not found` |

## Project structure

```
SPEC.md                        # frozen contract: features, ownership, API, technical spec
src/
  app/
    api/tasks/route.ts         # GET, POST collection handlers
    api/tasks/[id]/route.ts    # PATCH, DELETE item handlers
    layout.tsx                 # root layout (frozen base)
    page.tsx                   # task board page
    globals.css                # Notion-style theme
  components/                  # TaskForm, FilterBar, TaskList, TaskItem
  hooks/use-tasks.ts           # client state + mutations
  lib/
    types.ts                   # frozen shared contract types
    db.ts                      # SQLite layer (singleton, prepared statements)
    api-client.ts              # typed fetch wrappers
tests/api.test.ts              # integration suite (node:test, no dependencies)
```

## How it was built

Four sequential phases, human-orchestrated, agents in defined roles:

1. **Spec** — a project-manager agent wrote `SPEC.md` §1–7 (features, out-of-scope, task breakdown, a file-ownership table with 17 paths, definition of done). A backend-architect agent then appended §8 with the exact technical contract: DDL, per-endpoint JSON, handler signatures, validation rules.
2. **Build** — two builder agents (backend, frontend) ran **in parallel, each in its own git worktree**, allowed to touch only their owned paths. Shared files (`types.ts`, scaffold) were frozen in a base commit. Result: two branches, zero SPEC deviations, zero conflicts on merge.
3. **Review** — a reviewer agent audited the merged range: 0 critical findings.
4. **Gate** — a verification agent ran `npm ci`, `tsc --noEmit`, `next build`, and an 11-check integration smoke against a live server: **PASS**.

Constraints that made this work: max 2 parallel agents (local hardware), isolated worktrees, concise prompts + shared spec instead of long chat histories, and exactly one owner per file.

Honest note: this is an AI-built codebase, directed and gated by a human. That is the point — it is a documented case study in contract-first multi-agent development, not a claim of hand-written code.

## Limitations

- **No auth.** One global list shared by everyone who can reach the instance.
- **Local SQLite file.** The storage layer writes to `data/tasks.db`, so this app is not deployable to serverless hosts (read-only filesystems) as-is — it needs a host with persistent disks, or a storage-layer swap (e.g. Postgres) behind the same frozen contract.
- **No UI tests.** The integration suite covers the API contract; the UI is verified by hand.
- Synchronous `node:sqlite` in route handlers is fine for single-user/local scale, not for concurrency-heavy production use.

## License

[MIT](LICENSE) © 2026 ThatOneAsianKid
