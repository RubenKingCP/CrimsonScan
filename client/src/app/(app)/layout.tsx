import AppNavbar from "@/components/layout/AppNavbar";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { API_URL } from "@/api/client";
import type { User } from "@/types/user";

// Every logged-in page (dashboard, scans, sites, OWASP guide) goes through this check.
// Runs on the Next server BEFORE any HTML is sent → no flash.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Cookies the browser sent to Next
  const cookieStore = await cookies();

  // Ask Express "who is this?", forwarding the browser's cookies
  const res = await fetch(`${API_URL}/auth/me`, {
    headers: { cookie: cookieStore.toString() },
    cache: "no-store", // never cache auth, always ask Express
  });

  // Not logged in, session expired, or server error → login
  // (redirect() throws internally, so nothing below runs)
  if (!res.ok) {
    redirect("/login");
  }

  // Works whether /auth/me returns { user: {...} } or the fields directly
  const data = await res.json();
  const user: User = data.user ?? data;

  // Logged in but email not verified yet → verify page
  if (!user.emailVerified) {
    redirect(`/verify-email?email=${encodeURIComponent(user.email)}&from=login`);
  }

  return (
    <>
      <AppNavbar user={user}/>
      <main>{children}</main>
    </>
  );
}