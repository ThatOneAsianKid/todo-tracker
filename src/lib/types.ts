export type Priority = "low" | "medium" | "high";

export interface Task {
  id: string;          // crypto.randomUUID()
  title: string;
  completed: boolean;
  priority: Priority;
  createdAt: string;   // ISO 8601 UTC
  updatedAt: string;   // ISO 8601 UTC
}

export interface CreateTaskRequest { title: string; priority: Priority; }
export interface UpdateTaskRequest { completed?: boolean; priority?: Priority; }
export interface TaskListResponse { tasks: Task[]; }
export interface TaskResponse { task: Task; }
export interface ErrorResponse { error: string; }