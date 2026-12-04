// client/src/api/server/auth.ts
// TO READ: "who is logged in?" for SERVER components and layouts.
//  - cache(): inside ONE request, every caller (layout + page) shares one fetch.
//  - 3 exits: User (logged in), null (401 = not logged in, a normal answer), throw (server problem -> error.tsx).
//  - No redirect here: each layout decides what null means for it.
import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { API_URL } from "@/api/client";
import type { User } from "@/types/user";
import { SESSION_COOKIE } from "@/lib/session";

/** Response of GET /auth/me. */
type MeResponse = { readonly user: User };

/** True if the parsed body looks like `{ user: { email: string, ... } }`. */
function isMeResponse(x: unknown): x is MeResponse {
  return (
    typeof x === "object" && x !== null &&
    "user" in x && typeof x.user === "object" && x.user !== null &&
    "email" in x.user && typeof x.user.email === "string"
  );
}

/**
 * Returns the logged-in user, forwarding the browser's cookies to Express.
 * @returns The user, or null when there is no valid session (401).
 * @throws If Express is unreachable, answers another error, or sends an unexpected body.
 */
export const getMe = cache(async (): Promise<User | null> => {
  const cookieStore = await cookies();

  // No session cookie -> not logged in; skip the network round trip
  if (!cookieStore.has(SESSION_COOKIE)) return null;
  
  const res: Response = await fetch(`${API_URL}/auth/me`, {
    headers: { cookie: cookieStore.toString() },
    cache: "no-store", // never cache auth
  });

  // 401 first: it is also !ok, but it means "not logged in", not "broken".
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`Session check failed (${res.status})`);

  const data: unknown = await res.json();
  if (!isMeResponse(data)) throw new Error("Unexpected /auth/me response");

  return data.user;
});
