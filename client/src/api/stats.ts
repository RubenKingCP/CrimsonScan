import { DashboardStats } from '@/types/stats';
import { apiFetchRequired } from './client';


/**
 * Get stats for the scans
 * @returns The dashboard stats.
 * @throws {ApiError} If the request fails.
 * @throws {TypeError} If the response is not valid.
 */

export function getDashboardStats() : Promise<DashboardStats>{
    return apiFetchRequired<DashboardStats>(`/stats`);
}