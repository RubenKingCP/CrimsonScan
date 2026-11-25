"use client";

import { useState } from "react";
import Link from "next/link";
import VerifyCard from "@/components/auth/VerifyCard";
import styles from "./ForgotPassword.module.css";
import { ApiError } from "@/api/error";
import { sendResetPasswordEmail } from "@/api/auth";

// /forgot-password: ask for an email, then always show "check your inbox".
// The server answers the same 200 whether the account exists or not,
// so this page never says "no account with that email".
export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState(""); // not empty = show the "check your inbox" card
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;

    const value = email.trim();
    if (!value) {
      setError("Enter your email address.");
      return;
    }

    setSending(true);
    setError("");

    try {
      await sendResetPasswordEmail(value);
      setSentTo(value);
    } catch (err) {
      // ApiError = the server answered: 400 (bad email) or 429 (too many requests).
      // Anything else = the server could not be reached.
      setError(err instanceof ApiError ? err.message : "Could not reach the server. Please try again.");
    } finally {
      setSending(false);
    }
  }

  if (sentTo) {
    return (
      <VerifyCard
        icon="mail"
        title="Check your inbox"
        note="Didn't get it? Check your spam folder, or wait a minute and try again."
      >
        <p className={styles.text}>
          If an account exists for <b>{sentTo}</b>, we sent a link to reset your password.
          The link expires in 1 hour.
        </p>

        <button type="button" className={styles.ghost} onClick={() => setSentTo("")}>
          Use a different email
        </button>

        <p className={styles.foot}>
          Remembered it? <Link href="/login">Log in</Link>
        </p>
      </VerifyCard>
    );
  }

  return (
    <VerifyCard icon="lock" title="Forgot your password?">
      <p className={styles.text}>
        Enter the email you signed up with and we will send you a link to reset your password.
      </p>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <label className={styles.label} htmlFor="email">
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
          aria-invalid={error ? true : undefined}
        />

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <button type="submit" className={styles.primary} disabled={sending}>
          {sending ? "Sending…" : "Send reset link"}
        </button>
      </form>

      <p className={styles.foot}>
        <Link href="/login">Back to login</Link>
      </p>
    </VerifyCard>
  );
}
