import { NextRequest } from "next/server";

import { createTask, listTasks } from "@/lib/db";
import type {
  ErrorResponse,
  Priority,
  TaskListResponse,
  TaskResponse,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const PRIORITIES: readonly Priority[] = ["low", "medium", "high"];

function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message } satisfies ErrorResponse, {
    status,
  });
}

export async function GET(): Promise<Response> {
  return Response.json({ tasks: listTasks() } satisfies TaskListResponse);
}

export async function POST(req: NextRequest): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse("invalid JSON body", 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return errorResponse("invalid JSON body", 400);
  }

  const { title, priority } = body as Record<string, unknown>;
  if (typeof title !== "string" || title.trim() === "") {
    return errorResponse("title must be a non-empty string", 400);
  }
  if (!PRIORITIES.includes(priority as Priority)) {
    return errorResponse("priority must be low, medium, or high", 400);
  }

  const task = createTask({
    title: title.trim(),
    priority: priority as Priority,
  });
  return Response.json({ task } satisfies TaskResponse, { status: 201 });
}