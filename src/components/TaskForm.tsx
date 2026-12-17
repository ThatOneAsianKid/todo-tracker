"use client";

import { useState, type FormEvent } from "react";
import type { CreateTaskRequest, Priority } from "@/lib/types";

const PRIORITIES: Priority[] = ["low", "medium", "high"];

export default function TaskForm({
  onCreate,
}: {
  onCreate: (input: CreateTaskRequest) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || busy) {
      return;
    }
    setBusy(true);
    await onCreate({ title: trimmed, priority });
    setBusy(false);
    setTitle("");
  }

  return (
    <form className="task-form" onSubmit={handleSubmit}>
      <input
        className="task-form-title"
        type="text"
        value={title}
        placeholder="What needs to be done?"
        aria-label="Task title"
        onChange={(event) => setTitle(event.target.value)}
      />
      <select
        className="task-form-priority"
        value={priority}
        aria-label="Priority"
        onChange={(event) => setPriority(event.target.value as Priority)}
      >
        {PRIORITIES.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>
      <button type="submit" disabled={busy || title.trim() === ""}>
        Add
      </button>
    </form>
  );
}
