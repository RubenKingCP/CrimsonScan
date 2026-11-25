import "server-only";
import {serverFetch} from "@/api/server";
import { Finding, FindingResponse } from "@/types/findings";
import { ApiError } from "../error";


export async function getFinding(findingId: string): Promise<Finding> {
  // encodeURIComponent: the id comes from the URL, never paste it raw into a path.
  try {
    const { finding } = await serverFetch<FindingResponse>(`/findings/${encodeURIComponent(findingId)}`);
    return finding;
  } catch (err: unknown) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}  