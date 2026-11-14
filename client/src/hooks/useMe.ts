"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getMe } from "@/api/auth";
import { ApiError } from "@/api/client";
import type { User } from "@/types/user";

/**
 * Loads the logged-in user (GET /auth/me).
 * No session (401) -> redirect to /login.
 */
export function useMe() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getMe()
      .then((u) => !cancelled && setUser(u))
      .catch((err) => {
        if (!cancelled && err instanceof ApiError && err.status === 401) router.replace("/login");
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [router]);

  return { user, loading };
}
