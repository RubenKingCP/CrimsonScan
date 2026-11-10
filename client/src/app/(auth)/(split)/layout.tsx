import Link from "next/link";
import SplitSideText from "@/components/auth/SplitSideText";
import styles from "./layout.module.css";
 
// Shared by login and signup: dark brand panel on the left, the page's form on the right.
export default function SplitLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.split}>
      <aside className={styles.panel}>
        <Link href="/" className={styles.logo} aria-label="CrimsonScan home">
          <span className={styles.logoMark} aria-hidden="true" />
          CrimsonScan
        </Link>
 
        {/* Heading + text change per page (login vs signup) */}
        <SplitSideText />
 
        <p className={styles.team}>Team CrimsonForge · 2026</p>
      </aside>
 
      <main className={styles.content}>{children}</main>
    </div>
  );
}
 
