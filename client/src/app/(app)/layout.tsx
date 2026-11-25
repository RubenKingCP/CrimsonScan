import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AppNavbar from "@/components/layout/AppNavbar";
import { API_URL } from "@/api/client";
import type { User } from "@/types/user";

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

type AppLayoutProps = { readonly children: ReactNode };

/**
 * Guards every logged-in page. Runs on the Next server before any HTML is sent (no flash).
 * 401 -> /login, unverified -> /verify-email, any other failure -> error.tsx.
 */
export default async function AppLayout({ children }: AppLayoutProps) {
  const cookieStore = await cookies();

  // Ask Express "who is this?", forwarding the browser's cookies.
  // If Express is down, fetch throws -> Next shows error.tsx (not the login page).
  const res: Response = await fetch(`${API_URL}/auth/me`, {
    headers: { cookie: cookieStore.toString() },
    cache: "no-store", // never cache auth
  });

  // Only a missing/expired session means "go log in" (redirect() throws, nothing below runs)
  if (res.status === 401) redirect("/login");

  // Anything else that isn't OK is a server problem, not a login problem
  if (!res.ok) throw new Error(`Session check failed (${res.status})`);

  const data: unknown = await res.json();
  if (!isMeResponse(data)) throw new Error("Unexpected /auth/me response");
  const { user } = data;

  // Logged in but email not verified yet -> verify page
  if (!user.emailVerified) {
    redirect(`/verify-email?email=${encodeURIComponent(user.email)}&from=login`);
  }

  return (
    <>
      <AppNavbar user={user} />
      <main>{children}</main>
    </>
  );
}