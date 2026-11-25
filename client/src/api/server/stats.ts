import "server-only";
import {serverFetch} from "@/api/server";
import type { DashboardStats } from "@/types/stats";

export async function getDashboardStats(): Promise<DashboardStats> {
    const response = await serverFetch<DashboardStats>(`/stats`);
    return response;
}