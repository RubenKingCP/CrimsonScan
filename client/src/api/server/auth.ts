import "server-only";
import { serverFetch } from "@/api/server";
import type { MeResponse } from "@/api/auth";


export async function getMe(): Promise<MeResponse> {
  const response = await serverFetch<MeResponse>("/auth/me");
  return response;
}
