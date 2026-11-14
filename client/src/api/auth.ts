import { api } from "@/api/client";
import type { User } from "@/types/user";

export async function getMe(): Promise<User> {
  const { user } = await api<{ user: User }>("/auth/me");
  return user;
}


// Calls to endpoint logout TODO: CONNECT TO IT
export async function logout(): Promise<void> {
  await api("/auth/logout", { method: "POST" });
}
