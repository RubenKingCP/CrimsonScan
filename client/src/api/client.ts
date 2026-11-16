// The only file that talks to the backend. Sends the session cookie on every call.
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

type Options = { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown };

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = "ApiError";
  }
}

export async function api<T = unknown>(path: string, { method = "GET", body }: Options = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    credentials: "include",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  // 204 No Content (e.g. logout) has no body, so .json() fails and we fall back to {}.
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.message ?? "Something went wrong. Please try again.", res.status);
  }
  return data as T;
}
