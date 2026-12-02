// client/src/app/(app)/layout.tsx
import type { ReactElement, ReactNode } from "react";
import { redirect } from "next/navigation";
import AppNavbar from "@/components/layout/AppNavbar";
import { getMe } from "@/api/server/auth";
import type { User } from "@/types/user";
 
type AppLayoutProps = { readonly children: ReactNode };
 
/**
 * Guards every logged-in page. Runs on the Next server before any HTML is sent (no flash).
 * 401 -> /login, unverified -> /verify-email, any other failure -> error.tsx.
 */
export default async function AppLayout({ children }: AppLayoutProps): Promise<ReactElement> {
  const user: User | null = await getMe();
 
  // redirect() throws, so below this line TS knows user is a User
  if (user === null) redirect("/login");
 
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
 
