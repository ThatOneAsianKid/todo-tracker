// Integration tests for the task API contract (SPEC.md §4.2 / §8).
//
// `npm test` builds the app, then this suite starts `next start` on port 3987
// and exercises the real HTTP surface end to end. Tasks created here are
// removed in `after()`, even when a test fails midway.

import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const PORT = 3987;
const BASE = `http://127.0.0.1:${PORT}`;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Task {
  id: string;
  title: string;
  completed: boolean;
  priority: "low" | "medium" | "high";
  createdAt: string;
  updatedAt: string;
}

const root = path.resolve(fileURLToPath(import.meta.url), "..", "..");
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");

let server: ChildProcess | undefined;
const serverLog: string[] = [];
const createdIds: string[] = [];
let created: Task | undefined;

// Readiness awaits the real signal — the "Ready in …" line `next start`
// prints — not sleep-based polling: fixed waits only mask races, and a
// startup timeout would say "slow", never why. If the process dies first,
// its captured output is surfaced. Piped data buffers until a listener
// attaches, so nothing can arrive too early.
before(async () => {
  server = spawn(process.execPath, [nextBin, "start", "-p", String(PORT)], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"] as const,
  });

  const { promise, resolve, reject } = Promise.withResolvers<void>();
  const onExit = (code: number | null) => {
    reject(
      new Error(
        `next start exited before ready (code ${code}):\n${serverLog.join("")}`,
      ),
    );
  };
  const onData = (chunk: Buffer) => {
    serverLog.push(chunk.toString());
    if (!/ready/i.test(serverLog.join(""))) return;
    server?.stdout?.off("data", onData);
    server?.stderr?.off("data", onData);
    server?.off("exit", onExit);
    resolve();
  };

  server.once("exit", onExit);
  server.stdout?.on("data", onData);
  server.stderr?.on("data", onData);
  await promise;
});

after(async () => {
  for (const id of createdIds) {
    try {
      await fetch(`${BASE}/api/tasks/${id}`, { method: "DELETE" });
    } catch {
      // Best-effort cleanup.
    }
  }
  server?.kill();
});

function postJson(body: unknown): Promise<Response> {
  return fetch(`${BASE}/api/tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function patchJson(id: string, body: unknown): Promise<Response> {
  return fetch(`${BASE}/api/tasks/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("GET /api/tasks returns 200 with a tasks array", async () => {
  const res = await fetch(`${BASE}/api/tasks`);
  assert.equal(res.status, 200);
  const data = (await res.json()) as { tasks: Task[] };
  assert.ok(Array.isArray(data.tasks));
});

test("POST /api/tasks creates a task (201) with the full contract shape", async () => {
  const res = await postJson({ title: "integration test task", priority: "high" });
  assert.equal(res.status, 201);
  const data = (await res.json()) as { task: Task };
  created = data.task;
  createdIds.push(created.id);
  assert.match(created.id, UUID_RE);
  assert.equal(created.title, "integration test task");
  assert.equal(created.completed, false);
  assert.equal(created.priority, "high");
  assert.ok(!Number.isNaN(Date.parse(created.createdAt)));
  assert.ok(!Number.isNaN(Date.parse(created.updatedAt)));
});

test("POST rejects an empty title with 400", async () => {
  const res = await postJson({ title: "", priority: "medium" });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), {
    error: "title must be a non-empty string",
  });
});

test("POST rejects a whitespace-only title with 400", async () => {
  const res = await postJson({ title: "   ", priority: "medium" });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), {
    error: "title must be a non-empty string",
  });
});

test("POST rejects a missing title with 400", async () => {
  const res = await postJson({ priority: "low" });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), {
    error: "title must be a non-empty string",
  });
});

test("POST rejects an invalid priority with 400", async () => {
  const res = await postJson({ title: "x", priority: "urgent" });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), {
    error: "priority must be low, medium, or high",
  });
});

test("POST rejects a malformed JSON body with 400", async () => {
  const res = await postJson("{not json");
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: "invalid JSON body" });
});

test("POST rejects a JSON array body with 400", async () => {
  const res = await postJson("[1,2,3]");
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: "invalid JSON body" });
});

test("GET /api/tasks includes the created task", async () => {
  const task = created;
  assert.ok(task, "creation test must run first");
  const res = await fetch(`${BASE}/api/tasks`);
  const data = (await res.json()) as { tasks: Task[] };
  assert.ok(data.tasks.some((t) => t.id === task.id));
});

test("PATCH marks a task completed (200)", async () => {
  const task = created;
  assert.ok(task, "creation test must run first");
  const res = await patchJson(task.id, { completed: true });
  assert.equal(res.status, 200);
  const data = (await res.json()) as { task: Task };
  assert.equal(data.task.completed, true);
});

test("PATCH rejects an invalid priority with 400", async () => {
  const task = created;
  assert.ok(task, "creation test must run first");
  const res = await patchJson(task.id, { priority: "urgent" });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), {
    error: "priority must be low, medium, or high",
  });
});

test("PATCH rejects a non-boolean completed with 400", async () => {
  const task = created;
  assert.ok(task, "creation test must run first");
  const res = await patchJson(task.id, { completed: "yes" });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), {
    error: "completed must be a boolean",
  });
});

test("PATCH with no updatable fields returns 400", async () => {
  const task = created;
  assert.ok(task, "creation test must run first");
  const res = await patchJson(task.id, {});
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), {
    error: "no valid fields to update",
  });
});

test("PATCH on an unknown id returns 404", async () => {
  const res = await patchJson("00000000-0000-4000-8000-000000000000", {
    completed: true,
  });
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: "task not found" });
});

test("DELETE removes the task (204, empty body)", async () => {
  const task = created;
  assert.ok(task, "creation test must run first");
  const res = await fetch(`${BASE}/api/tasks/${task.id}`, { method: "DELETE" });
  assert.equal(res.status, 204);
  assert.equal(await res.text(), "");
});

test("GET no longer lists the deleted task", async () => {
  const task = created;
  assert.ok(task, "creation test must run first");
  const res = await fetch(`${BASE}/api/tasks`);
  const data = (await res.json()) as { tasks: Task[] };
  assert.ok(!data.tasks.some((t) => t.id === task.id));
});

test("DELETE on an unknown id returns 404", async () => {
  const res = await fetch(
    `${BASE}/api/tasks/00000000-0000-4000-8000-000000000000`,
    { method: "DELETE" },
  );
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: "task not found" });
});
