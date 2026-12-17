"use client";

import { useState } from "react";
import "./globals.css";
import { useTasks } from "@/hooks/use-tasks";
import TaskForm from "@/components/TaskForm";
import FilterBar, { type Filter } from "@/components/FilterBar";
import TaskList from "@/components/TaskList";

export default function Page() {
  const { tasks, loading, error, createTask, toggleTask, deleteTask } =
    useTasks();
  const [filter, setFilter] = useState<Filter>("all");

  const visibleTasks = tasks.filter((task) => {
    if (filter === "active") {
      return !task.completed;
    }
    if (filter === "done") {
      return task.completed;
    }
    return true;
  });

  return (
    <main className="page">
      <h1 className="page-title">Tasks</h1>
      <TaskForm onCreate={createTask} />
      <FilterBar value={filter} onChange={setFilter} />
      {error ? <p className="error">{error}</p> : null}
      {loading ? <p className="muted">Loading…</p> : null}
      <TaskList
        tasks={visibleTasks}
        onToggle={toggleTask}
        onDelete={deleteTask}
      />
    </main>
  );
}
