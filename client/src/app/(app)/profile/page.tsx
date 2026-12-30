// client/src/app/(app)/profile/page.tsx
// TO READ: async SERVER component. getMe() is cached, so no second /auth/me after the layout.
//  - redirect() throws, so after the null check TS knows `user` is a User (no `!`).
//  - No "verified" badge: unverified users never reach (app) pages.
import type { Metadata } from "next";
import type { ReactElement } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/api/server/auth";
import { initials } from "@/lib/format";
import type { User } from "@/types/user";
import GithubConnection from "@/components/profile/GithubConnection";
import { GITHUB_CONNECT_RESULTS, type GithubConnectResult } from "@/types/githubApp";
import styles from "./page.module.css";

type ProfilePageProps = {
  readonly searchParams: Promise<{ readonly github?: string | string[] }>;
};

/** ?github=... is user-editable: only known values pass, anything else shows nothing. */
function toConnectResult(value: string | string[] | undefined): GithubConnectResult | null {
  return GITHUB_CONNECT_RESULTS.find((r: GithubConnectResult): boolean => r === value) ?? null;
}

export const metadata: Metadata = {
  title: "My profile · CrimsonScan",
};

/** /profile: the logged-in user's account details. */
export default async function ProfilePage({ searchParams }: ProfilePageProps): Promise<ReactElement> {
  const user: User | null = await getMe();
  if (user === null) redirect("/login");
  const { github } = await searchParams;

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>My profile</h1>

      <section className={styles.card}>
        <div className={styles.identity}>
          <span className={styles.avatar} aria-hidden="true">
            {initials(user.name)}
          </span>
          <div className={styles.who}>
            <p className={styles.name}>{user.name}</p>
            <p className={styles.email}>{user.email}</p>
          </div>
        </div>
      </section>


      <GithubConnection result={toConnectResult(github)} />

      <section className={styles.card}>
        <h2 className={styles.h2}>Security</h2>
        <p className={styles.text}>
          Want a new password? We&apos;ll email you a link to set one. The link expires in 1 hour.
        </p>
        {/** TODO: Change it so it works with its own change password and GITHUB AND GOOGLE LOGIN NOT TO SHOW IF CREATED THERE FIRST*/}
        <Link href="/forgot-password" className={styles.button}>
          Change password
        </Link>
      </section>
    </div>
  );
}
