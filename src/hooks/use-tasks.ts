"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createTask as createTaskApi,
  deleteTask as deleteTaskApi,
  fetchTasks,
  updateTask as updateTaskApi,
} from "@/lib/api-client";
import type { CreateTaskRequest, Task } from "@/lib/types";

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "request failed";
}

export function useTasks(): {
  tasks: Task[];
  loading: boolean;
  error: string | null;
  createTask: (input: CreateTaskRequest) => Promise<void>;
  toggleTask: (id: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
} {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const tasksRef = useRef<Task[]>([]);

  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  useEffect(() => {
    let cancelled = false;
    fetchTasks()
      .then((fetched) => {
        if (!cancelled) {
          setTasks(fetched);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(errorMessage(err));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const createTask = useCallback(async (input: CreateTaskRequest) => {
    try {
      const task = await createTaskApi(input);
      setTasks((prev) => [task, ...prev]);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  const toggleTask = useCallback(async (id: string) => {
    const target = tasksRef.current.find((t) => t.id === id);
    if (!target) {
      return;
    }
    try {
      const updated = await updateTaskApi(id, { completed: !target.completed });
      setTasks((cur) => cur.map((t) => (t.id === id ? updated : t)));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  const deleteTask = useCallback(async (id: string) => {
    try {
      await deleteTaskApi(id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  return { tasks, loading, error, createTask, toggleTask, deleteTask };
}
