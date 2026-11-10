
"use client";
 
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import styles from "./LoginForm.module.css";
 
// Messages for /login?error=... (used later, when GitHub / Google login can fail)
const urlErrors: Record<string, string> = {
  oauth_cancelled: "You cancelled the sign-in. Please try again.",
  oauth_failed: "Signing in with GitHub or Google failed. Please try again.",
};
 
// Only follow paths inside the site, so ?next= cannot send the user somewhere else.
function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}
 
// UI only for now: validates on the client and moves to the dashboard. No backend call yet.
export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
 
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(urlErrors[params.get("error") ?? ""] ?? "");
 
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const canSubmit = emailValid && password.length > 0;
 
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
 
    if (!canSubmit) {
      setError("Please enter a valid email and your password.");
      return;
    }
    setError("");
 
    // TODO: send email and password to the backend when it exists.
    console.log("Log in (not connected yet):", { email: email.trim() });
 
    router.push(safeNext(params.get("next")));
  }
 
  return (
    <form onSubmit={handleSubmit} noValidate>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
 
      <label className={`${styles.label} ${styles.first}`} htmlFor="email">
        Email
      </label>
      <input
        id="email"
        className={styles.input}
        type="email"
        autoComplete="email"
        placeholder="maria.k@uni.gr"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        aria-invalid={email.length > 0 && !emailValid}
        required
      />
 
      <div className={styles.labelRow}>
        <label className={styles.label} htmlFor="password">
          Password
        </label>
        <Link href="/forgot-password" className={styles.labelLink}>
          Forgot your password?
        </Link>
      </div>
      <input
        id="password"
        className={styles.input}
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
 
      <button type="submit" className={styles.submit} disabled={!canSubmit}>
        Log in
      </button>
    </form>
  );
}
 
