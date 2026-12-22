import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/contact";
import styles from "./Footer.module.css";

/** Bottom of the landing page: contact address and link to the privacy policy. */
export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <p className={styles.brand}>
          <b>CrimsonScan</b> · Student project
        </p>

        <p className={styles.contact}>
          Contact: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </p>

        <Link href="/privacy">Privacy policy</Link>
      </div>
    </footer>
  );
}
