import { API_URL } from "@/api/client";
import styles from "./GithubBanner.module.css";

// Shown until the user links GitHub. The OAuth route is a placeholder for the backend.
export default function GithubBanner() {
  return (
    <section className={styles.banner}>
      <div className={styles.text}>
        <h2 className={styles.title}>Connect your GitHub</h2>
        <p className={styles.sub}>
          Then we can show you the exact file and line where each problem lives.
        </p>
      </div>
      <a href={`${API_URL}/auth/github?link=1`} className={styles.btn}>
        <span className={styles.dot} aria-hidden="true" />
        Connect GitHub
      </a>
    </section>
  );
}
