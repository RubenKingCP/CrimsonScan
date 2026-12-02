// client/src/app/(wiki)/layout.tsx
// TO READ: PUBLIC layout for /learn. Never redirects.
//  - Logged in AND verified -> app navbar (user stays "inside" the app).
//  - Guest or unverified    -> public navbar (AppNavbar links would only bounce them).
//  - Reading cookies makes /learn dynamic (rendered per request). Fine for a small page.
import type { ReactElement, ReactNode } from "react";
import AppNavbar from "@/components/layout/AppNavbar";
import PublicNavbar from "@/components/layout/PublicNavbar";
import { getMe } from "@/api/server/auth";
import type { User } from "@/types/user";

type WikiLayoutProps = { readonly children: ReactNode };

/** Shell for the public OWASP guide: picks the navbar from the session, never redirects. */
export default async function WikiLayout({ children }: WikiLayoutProps): Promise<ReactElement> {
  const user: User | null = await getMe();

  return (
    <>
      {user !== null && user.emailVerified ? <AppNavbar user={user} /> : <PublicNavbar />}
      {children}
    </>
  );
}
