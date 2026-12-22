
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import styles from "./LoginForm.module.css";
import { login } from "@/api/auth";
import { ApiError } from "@/api/error"

// Messages for /login?error=... (used later, when GitHub / Google login can fail)
const urlErrors: Record<string, string> = {
  oauth_cancelled: "You cancelled the sign-in. Please try again.",
  oauth_failed: "Signing in with GitHub or Google failed. Please try again.",
  oauth_rate_limited: "Too many sign-in attempts. Please try again in 30 minutes.",
};

// Only follow paths inside the site, so ?next= cannot send the user somewhere else.
function safeNext(next: string | null) {
  if (!next) {
    return "/dashboard";
  }

  try {
    const url = new URL(next, window.location.origin);

    // Chek url origin vs current window origin
    if (url.origin !== window.location.origin) {
      return "/dashboard";
    }

    // Rerturn only stuff that lives in my site
    return url.pathname + url.search + url.hash;

  } catch {
    return "/dashboard";
  }
}

// Validates on the client and moves to the dashboard. 
export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(urlErrors[params.get("error") ?? ""] ?? "");

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const canSubmit = emailValid && password.length > 0;

  // Sumbit handle for form
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!canSubmit) {
      setError("Please enter a valid email and your password.");
      return;
    }
    setError("");
    setLoading(true);
    const trimmedEmail = email.trim();
    // Backend login api call
    try {
      

      await login({ email: trimmedEmail, password });

      router.push(safeNext(params.get("next")));
    } catch (err) {
      setLoading(false);
      if ( err instanceof ApiError && err.status === 403) {
        // Send the user to verify page
        router.push(`/verify-email?email=${encodeURIComponent(trimmedEmail)}&from=login`);
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Something went wrong with the login! Please try again!")
      }
    } 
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

      <button type="submit" className={styles.submit} disabled={!canSubmit || loading}>
        Log in
      </button>
    </form>
  );
}

