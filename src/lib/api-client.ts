import type {
  CreateTaskRequest,
  ErrorResponse,
  Task,
  TaskListResponse,
  TaskResponse,
  UpdateTaskRequest,
} from "./types";

function isErrorResponse(body: unknown): body is ErrorResponse {
  return (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof (body as ErrorResponse).error === "string"
  );
}

async function toError(res: Response): Promise<Error> {
  let message = "request failed";
  try {
    const body: unknown = await res.json();
    if (isErrorResponse(body)) {
      message = body.error;
    }
  } catch {
    // Non-JSON or empty error body — keep the fallback message.
  }
  return new Error(message);
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) {
    throw await toError(res);
  }
  return (await res.json()) as T;
}

export async function fetchTasks(): Promise<Task[]> {
  const body = await requestJson<TaskListResponse>("/api/tasks");
  return body.tasks;
}

export async function createTask(req: CreateTaskRequest): Promise<Task> {
  const body = await requestJson<TaskResponse>("/api/tasks", {
    method: "POST",
    body: JSON.stringify(req),
  });
  return body.task;
}

export async function updateTask(
  id: string,
  patch: UpdateTaskRequest,
): Promise<Task> {
  const body = await requestJson<TaskResponse>(
    `/api/tasks/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(patch) },
  );
  return body.task;
}

export async function deleteTask(id: string): Promise<void> {
  const res = await fetch(`/api/tasks/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw await toError(res);
  }
}
