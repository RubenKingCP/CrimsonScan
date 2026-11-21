"use client";

import { useState } from "react";
import Link from "next/link";
import VerifyCard from "@/components/auth/VerifyCard";
import { api, ApiError } from "@/api/client";
import styles from "./ResetPassword.module.css";

// Keep in sync with the server's password rule (signup schema).
const MIN_PASSWORD = 10;

// Must match the server's 400 text in POST /auth/reset-password.
const INVALID_LINK = "Invalid or expired link.";

type Status = "form" | "saving" | "done" | "invalid";

type Props = {
  /** Token from ?token=, read by the server page. undefined = broken link. */
  token?: string;
};

// /reset-password/confirm?token=...  (opened from the reset email)
// Nothing is sent until the user submits the form, so link scanners
// that open the URL cannot use up the token.
export default function ResetPassword({ token }: Props) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState<Status>(token ? "form" : "invalid");
  const [error, setError] = useState("");

  const longEnough = password.length >= MIN_PASSWORD;
  const matches = confirm.length > 0 && password === confirm;
  const saving = status === "saving";

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token || saving) return;

    // Same checks as the hints, so we don't send a request we know will fail.
    if (!longEnough) {
      setError(`Your password needs at least ${MIN_PASSWORD} characters.`);
      return;
    }
    if (!matches) {
      setError("The passwords don't match.");
      return;
    }

    setStatus("saving");
    setError("");

    try {
      await api("/auth/reset-password", {
        method: "POST",
        body: { token, newPassword: password },
      });
      setStatus("done");
    } catch (err) {
      if (err instanceof ApiError && err.status === 400 && err.message === INVALID_LINK) {
        setStatus("invalid");
        return;
      }
      // Other 400s (password rules), 429, or no connection: stay on the form.
      setError(err instanceof ApiError ? err.message : "Could not reach the server. Please try again.");
      setStatus("form");
    }
  }

  if (status === "done") {
    return (
      <VerifyCard
        icon="check"
        title="Password updated"
        note="For your safety, you were logged out on all other devices."
      >
        <p className={styles.text}>Your new password is set. Log in to continue.</p>
        <Link href="/login" className={styles.primaryLink}>
          Go to login
        </Link>
      </VerifyCard>
    );
  }

  if (status === "invalid") {
    return (
      <VerifyCard
        icon="error"
        title="This link is invalid or expired"
        note="Reset links expire after 1 hour and work only once."
      >
        <p className={styles.text}>Request a new link and we will email it to you.</p>
        <Link href="/forgot-password" className={styles.primaryLink}>
          Request a new link
        </Link>
        <p className={styles.foot}>
          Remembered it? <Link href="/login">Log in</Link>
        </p>
      </VerifyCard>
    );
  }

  return (
    <VerifyCard icon="lock" title="Choose a new password">
      <p className={styles.text}>Pick a password you don&apos;t use on any other site.</p>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <label className={styles.label} htmlFor="password">
          New password
        </label>
        <input
          id="password"
          className={styles.input}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <label className={styles.label} htmlFor="confirm">
          Confirm new password
        </label>
        <input
          id="confirm"
          className={styles.input}
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          aria-invalid={confirm.length > 0 && !matches ? true : undefined}
        />

        <ul className={styles.hint} aria-live="polite">
          <li className={longEnough ? styles.hintOk : undefined}>
            {longEnough ? "✓" : "•"} At least {MIN_PASSWORD} characters
          </li>
          {confirm.length > 0 && (
            <li className={matches ? styles.hintOk : styles.hintBad}>
              {matches ? "✓ Passwords match" : "✗ Passwords don't match"}
            </li>
          )}
        </ul>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <button type="submit" className={styles.primary} disabled={saving}>
          {saving ? "Saving…" : "Reset password"}
        </button>
      </form>

      <p className={styles.foot}>
        <Link href="/login">Back to login</Link>
      </p>
    </VerifyCard>
  );
}
