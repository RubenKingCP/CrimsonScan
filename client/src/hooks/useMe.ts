"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getMe } from "@/api/auth";
import { ApiError } from "@/api/error";
import type { User } from "@/types/user";

/** Every state the session check can be in. `status` tells TS which fields exist. */
export type MeState =
  | { readonly status: "loading" }
  | { readonly status: "authed"; readonly user: User }
  | { readonly status: "guest" }   // 401: redirecting to /login
  | { readonly status: "error" };  // network/server problem: don't redirect

/**
 * Loads the logged-in user (GET /auth/me) once.
 * On 401 redirects to /login?next=<current path>.
 */
export function useMe(): MeState {
  const router = useRouter();
  const pathname: string = usePathname();
  const [state, setState] = useState<MeState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;

    getMe()
      .then((user: User) => {
        if (cancelled) return;
          setState({ status: "authed", user });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          setState({ status: "guest" });
          router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        } else {
          setState({ status: "error" });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [router, pathname]);

  return state;
}