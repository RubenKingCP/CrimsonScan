import styles from "./StatCard.module.css";

type Props = {
  label: string;
  value: number;
  tone?: "default" | "ok";
  children?: React.ReactNode; // footer line: "across 6 sites", a progress bar, severity split...
};

export default function StatCard({ label, value, tone = "default", children }: Props) {
  return (
    <section className={styles.card}>
      <p className={styles.label}>{label}</p>
      <p className={`${styles.value} ${tone === "ok" ? styles.ok : ""}`}>{value}</p>
      {children && <div className={styles.footer}>{children}</div>}
    </section>
  );
}
