import Link from "next/link";
import styles from "./VerifyCard.module.css";

export type VerifyIcon = "mail" | "check" | "error" | "loading" | "lock";

type Props = {
  icon: VerifyIcon;
  title: string;
  children: React.ReactNode;
  /** Small grey text under a line at the bottom of the card. */
  note?: React.ReactNode;
};

// Page frame for the verify-email screens: top bar with the logo, and a centred card.
export default function VerifyCard({ icon, title, children, note }: Props) {
  return (
    <>
      <header className={styles.nav}>
        <Link href="/" className={styles.logo} aria-label="CrimsonScan home">
          <span className={styles.logoMark} aria-hidden="true" />
          CrimsonScan
        </Link>
      </header>

      <main className={styles.wrap}>
        <div className={styles.card}>
          <div className={`${styles.icon} ${styles[icon]}`} aria-hidden="true">
            <Icon name={icon} />
          </div>

          <h1 className={styles.title}>{title}</h1>
          {children}

          {note && <p className={styles.note}>{note}</p>}
        </div>
      </main>
    </>
  );
}

function Icon({ name }: { name: VerifyIcon }) {
  if (name === "loading") return <span className={styles.spinner} />;

  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {name === "mail" && (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 7l9 6 9-6" />
        </>
      )}
      {name === "check" && <path d="M5 12.5l4.5 4.5L19 7.5" />}
      {name === "lock" && (
        <>
          <rect x="5" y="11" width="14" height="9" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </>
      )}
      {name === "error" && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7.5v5.5M12 16.5h.01" />
        </>
      )}
    </svg>
  );
}
