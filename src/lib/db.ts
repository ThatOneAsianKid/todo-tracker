import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

import type {
  CreateTaskRequest,
  Priority,
  Task,
  UpdateTaskRequest,
} from "@/lib/types";

interface TaskRow {
  id: string;
  title: string;
  completed: number;
  priority: string;
  created_at: string;
  updated_at: string;
}

// Module-level singleton, HMR-safe via globalThis (SPEC §8.5).
const g = globalThis as unknown as { __tasksDb?: DatabaseSync };

function getDb(): DatabaseSync {
  if (!g.__tasksDb) {
    mkdirSync("data", { recursive: true });
    g.__tasksDb = new DatabaseSync("data/tasks.db");
    g.__tasksDb.exec(
      "CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, title TEXT NOT NULL," +
        " completed INTEGER NOT NULL DEFAULT 0, priority TEXT NOT NULL DEFAULT 'medium'," +
        " created_at TEXT NOT NULL, updated_at TEXT NOT NULL)"
    );
  }
  return g.__tasksDb;
}

function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    completed: row.completed === 1,
    priority: row.priority as Priority,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const SELECT_ALL =
  "SELECT id, title, completed, priority, created_at, updated_at FROM tasks";

export function listTasks(): Task[] {
  const rows = getDb()
    .prepare(`${SELECT_ALL} ORDER BY created_at DESC`)
    .all() as unknown as TaskRow[];
  return rows.map(toTask);
}

export function createTask(input: CreateTaskRequest): Task {
  const id = randomUUID();
  const now = new Date().toISOString();
  getDb()
    .prepare(
      "INSERT INTO tasks (id, title, completed, priority, created_at, updated_at)" +
        " VALUES (?, ?, ?, ?, ?, ?)"
    )
    .run(id, input.title, 0, input.priority, now, now);
  return {
    id,
    title: input.title,
    completed: false,
    priority: input.priority,
    createdAt: now,
    updatedAt: now,
  };
}

export function updateTask(id: string, patch: UpdateTaskRequest): Task | null {
  const db = getDb();
  const sets: string[] = [];
  const params: SQLInputValue[] = [];
  if (patch.completed !== undefined) {
    sets.push("completed = ?");
    params.push(patch.completed ? 1 : 0);
  }
  if (patch.priority !== undefined) {
    sets.push("priority = ?");
    params.push(patch.priority);
  }
  const now = new Date().toISOString();
  sets.push("updated_at = ?");
  params.push(now);
  params.push(id);

  const result = db
    .prepare(`UPDATE tasks SET ${sets.join(", ")} WHERE id = ?`)
    .run(...params);
  if (result.changes === 0) return null;

  const row = db
    .prepare(`${SELECT_ALL} WHERE id = ?`)
    .get(id) as unknown as TaskRow | undefined;
  return row ? toTask(row) : null;
}

export function deleteTask(id: string): boolean {
  const result = getDb()
    .prepare("DELETE FROM tasks WHERE id = ?")
    .run(id);
  return result.changes > 0;
}