import Link from "next/link";
import PublicNavbar from "@/components/layout/PublicNavbar";
import styles from "./page.module.css";

const features = [
  "Γρήγορη σάρωση σε δευτερόλεπτα",
  "Πλήρης σάρωση με OWASP ZAP",
  "Χωρίς εγκατάσταση",
];

const stats = [
  { value: "3", label: "Υψηλής σοβαρότητας", tone: styles.high },
  { value: "5", label: "Μεσαίας", tone: styles.medium },
  { value: "8/12", label: "Λυμένα", tone: styles.solved },
];

export default function LandingPage() {
  return (
    <>
      <PublicNavbar />

      <main className={styles.hero}>
        {/* Left: pitch + calls to action */}
        <section className={styles.copy}>
          <p className={styles.eyebrow}>OWASP TOP 10 · ΔΩΡΕΑΝ ΓΙΑ ΦΟΙΤΗΤΕΣ</p>

          <h1 className={styles.title}>
            Βρες το κενό ασφαλείας πριν το βρει κάποιος άλλος.
          </h1>

          <p className={styles.lead}>
            Σαρώνουμε το site σου για τα 10 πιο συχνά κενά ασφαλείας, σου
            εξηγούμε τι σημαίνει το καθένα και, αν συνδέσεις το GitHub, σου
            δείχνουμε τη γραμμή που φταίει.
          </p>

          <div className={styles.ctas}>
            <Link href="/signup" className={styles.btnPrimary}>
              Δημιούργησε λογαριασμό
            </Link>
            <Link href="/login" className={styles.btnGhost}>
              Έχω ήδη λογαριασμό
            </Link>
          </div>

          <ul id="how-it-works" className={styles.features}>
            {features.map((f) => (
              <li key={f}>
                <span aria-hidden="true">✓</span> {f}
              </li>
            ))}
          </ul>
        </section>

        {/* Right: example finding, the same kind of card the app shows */}
        <aside className={styles.preview} aria-label="Παράδειγμα ευρήματος">
          <div className={styles.findingCard}>
            <div className={styles.findingHead}>
              <span className={styles.sevHigh}>ΥΨΗΛΗ</span>
              <b>SQL Injection</b>
              <span className={styles.location}>routes/user.js:4</span>
            </div>

            <div className={styles.findingBody}>
              <pre className={styles.code}>
                <code>
                  <span className={styles.line}>
                    <span className={styles.ln}>3</span>
                    <span className={styles.kw}>const</span> id = req.query.id;
                  </span>
                  <span className={`${styles.line} ${styles.hl}`}>
                    <span className={styles.ln}>4</span>
                    db.query(
                    <span className={styles.str}>
                      &quot;SELECT * FROM users WHERE id=&quot;
                    </span>{" "}
                    + id);
                  </span>
                  <span className={styles.line}>
                    <span className={styles.ln}>5</span>
                    res.json(rows);
                  </span>
                </code>
              </pre>

              <p className={styles.meaningTitle}>Τι σημαίνει</p>
              <p className={styles.meaning}>
                Με <code className={styles.inlineCode}>?id=1 OR 1=1</code>{" "}
                κάποιος βλέπει όλους τους χρήστες της βάσης σου.
              </p>
            </div>
          </div>

          <div className={styles.stats}>
            {stats.map((s) => (
              <div key={s.label} className={styles.statCard}>
                <b className={`${styles.statValue} ${s.tone}`}>{s.value}</b>
                <span className={styles.statLabel}>{s.label}</span>
              </div>
            ))}
          </div>
        </aside>
      </main>
    </>
  );
}
