import { NextRequest } from "next/server";

import { deleteTask, updateTask } from "@/lib/db";
import type {
  ErrorResponse,
  Priority,
  TaskResponse,
  UpdateTaskRequest,
} from "@/lib/types";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const PRIORITIES: readonly Priority[] = ["low", "medium", "high"];

function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message } satisfies ErrorResponse, {
    status,
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: Ctx
): Promise<Response> {
  const { id } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse("invalid JSON body", 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return errorResponse("invalid JSON body", 400);
  }

  const fields = body as Record<string, unknown>;
  const hasCompleted = "completed" in fields;
  const hasPriority = "priority" in fields;
  if (!hasCompleted && !hasPriority) {
    return errorResponse("no valid fields to update", 400);
  }

  const patch: UpdateTaskRequest = {};
  if (hasCompleted) {
    if (typeof fields.completed !== "boolean") {
      return errorResponse("completed must be a boolean", 400);
    }
    patch.completed = fields.completed;
  }
  if (hasPriority) {
    if (!PRIORITIES.includes(fields.priority as Priority)) {
      return errorResponse("priority must be low, medium, or high", 400);
    }
    patch.priority = fields.priority as Priority;
  }

  const task = updateTask(id, patch);
  if (task === null) {
    return errorResponse("task not found", 404);
  }
  return Response.json({ task } satisfies TaskResponse, { status: 200 });
}

export async function DELETE(
  _req: NextRequest,
  { params }: Ctx
): Promise<Response> {
  const { id } = await params;
  const deleted = deleteTask(id);
  if (!deleted) {
    return errorResponse("task not found", 404);
  }
  return new Response(null, { status: 204 });
}