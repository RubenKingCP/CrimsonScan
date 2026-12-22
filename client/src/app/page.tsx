import Link from "next/link";
import Footer from "@/components/layout/Footer";
import PublicNavbar from "@/components/layout/PublicNavbar";
import styles from "./page.module.css";

const features = [
  "Quick scan in seconds",
  "Full scan with OWASP ZAP",
  "No installation",
];

const stats = [
  { value: "3", label: "High severity", tone: styles.high },
  { value: "5", label: "Medium", tone: styles.medium },
  { value: "8/12", label: "Fixed", tone: styles.solved },
];

export default function LandingPage() {
  return (
    <>
      <PublicNavbar />

      <main className={styles.hero}>
        {/* Left: pitch + calls to action */}
        <section className={styles.copy}>
          <p className={styles.eyebrow}>OWASP TOP 10 · FREE FOR STUDENTS</p>

          <h1 className={styles.title}>
            Find the security hole before someone else does.
          </h1>

          <p className={styles.lead}>
            We scan your site for the 10 most common security risks, explain
            what each one means and, if you connect GitHub, show you the line
            that causes it.
          </p>

          <div className={styles.ctas}>
            <Link href="/signup" className={styles.btnPrimary}>
              Create an account
            </Link>
            <Link href="/login" className={styles.btnGhost}>
              I already have an account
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
        <aside className={styles.preview} aria-label="Example finding">
          <div className={styles.findingCard}>
            <div className={styles.findingHead}>
              <span className={styles.sevHigh}>HIGH</span>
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

              <p className={styles.meaningTitle}>What it means</p>
              <p className={styles.meaning}>
                With <code className={styles.inlineCode}>?id=1 OR 1=1</code>{" "}
                anyone can see every user in your database.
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

      <Footer />
    </>
  );
}
