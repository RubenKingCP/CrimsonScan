
import Link from "next/link";
import styles from "./PublicNavbar.module.css";
 
export default function PublicNavbar() {
  return (
    <header className={styles.nav}>
      <Link href="/" className={styles.logo} aria-label="CrimsonScan, αρχική">
        <span className={styles.logoMark} aria-hidden="true" />
        CrimsonScan
      </Link>
 
      <nav className={styles.links} aria-label="Κύρια πλοήγηση">
        <Link href="/#how-it-works">Πώς δουλεύει</Link>
        <Link href="/learn">OWASP Top 10</Link>
      </nav>
 
      <div className={styles.actions}>
        <Link href="/login" className={`${styles.btn} ${styles.ghost}`}>
          Σύνδεση
        </Link>
        <Link href="/signup" className={styles.btn}>
          Εγγραφή
        </Link>
      </div>
    </header>
  );
}
 
