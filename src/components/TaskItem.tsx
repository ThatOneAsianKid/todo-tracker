"use client";

import type { Task } from "@/lib/types";

export default function TaskItem({
  task,
  onToggle,
  onDelete,
}: {
  task: Task;
  onToggle: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  return (
    <li className={task.completed ? "task-item done" : "task-item"}>
      <input
        type="checkbox"
        className="task-checkbox"
        checked={task.completed}
        aria-label={`Mark "${task.title}" as ${task.completed ? "active" : "done"}`}
        onChange={() => void onToggle(task.id)}
      />
      <span className="task-title">{task.title}</span>
      <span className={`priority-badge priority-${task.priority}`}>
        {task.priority}
      </span>
      <button
        type="button"
        className="task-delete"
        aria-label={`Delete "${task.title}"`}
        onClick={() => void onDelete(task.id)}
      >
        ✕
      </button>
    </li>
  );
}
