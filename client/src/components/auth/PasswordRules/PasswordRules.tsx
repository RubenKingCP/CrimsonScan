import styles from "./PasswordRules.module.css";

export const MIN_PASSWORD = 10;

type Props = { password: string; confirm: string };

// Live checks under the password fields. Each rule turns green when it passes.
export default function PasswordRules({ password, confirm }: Props) {
  const longEnough = password.length >= MIN_PASSWORD;
  const matches = confirm.length > 0 && password === confirm;

  return (
    <ul className={styles.rules} aria-live="polite">
      <li className={longEnough ? styles.ok : undefined}>
        {longEnough ? "✓" : "•"} At least {MIN_PASSWORD} characters
      </li>
      {confirm.length > 0 && (
        <li className={matches ? styles.ok : styles.bad}>
          {matches ? "✓ Passwords match" : "✗ Passwords don't match"}
        </li>
      )}
    </ul>
  );
}
