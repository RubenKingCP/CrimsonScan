// client/src/app/(app)/admin/page.tsx
// SERVER component. Normal users get the 404 page, as if /admin did not exist.
// The API checks the role again on every request; this check only decides what to show.
import type { Metadata } from "next";
import type { ReactElement } from "react";
import { notFound } from "next/navigation";
import { listAllowedHosts } from "@/api/server/admin";
import { getMe } from "@/api/server/auth";
import AddHostForm from "@/components/admin/AddHostForm";
import RemoveHostButton from "@/components/admin/RemoveHostButton";
import { formatDate } from "@/lib/format";
import type { AllowedHosts } from "@/types/admin";
import type { User } from "@/types/user";
import styles from "./page.module.css";

/** The tab title must not reveal the page to normal users either. */
export async function generateMetadata(): Promise<Metadata> {
  const user: User | null = await getMe();
  return { title: user?.role === "admin" ? "Admin · CrimsonScan" : "Not found · CrimsonScan" };
}

/** /admin: the sites that may be scanned. */
export default async function AdminPage(): Promise<ReactElement> {
  const user: User | null = await getMe(); // cached: no second request after the layout
  if (user?.role !== "admin") notFound();

  const { hosts, fixedHosts }: AllowedHosts = await listAllowedHosts();

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Admin</h1>
      <p className={styles.sub}>Only the sites on this page can be scanned.</p>

      <AddHostForm />

      <section className={styles.card}>
        <h2 className={styles.h2}>Added sites</h2>
        {hosts.length === 0 ? (
          <p className={styles.empty}>No sites added yet.</p>
        ) : (
          <ul className={styles.list}>
            {hosts.map((host) => (
              <li key={host._id} className={styles.item}>
                <div className={styles.info}>
                  <span className={styles.host}>{host.hostName}</span>
                  <time className={styles.date} dateTime={host.createdAt}>
                    Added {formatDate(host.createdAt)}
                  </time>
                </div>
                <RemoveHostButton hostId={host._id} hostName={host.hostName} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {fixedHosts.length > 0 && (
        <section className={styles.card}>
          <h2 className={styles.h2}>Fixed sites</h2>
          <p className={styles.note}>Set in the server&apos;s configuration, so they can&apos;t be removed here.</p>
          <ul className={styles.list}>
            {fixedHosts.map((hostName) => (
              <li key={hostName} className={styles.item}>
                <span className={styles.host}>{hostName}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
