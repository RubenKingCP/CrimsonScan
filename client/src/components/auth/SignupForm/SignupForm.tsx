"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PasswordRules, { MIN_PASSWORD } from "@/components/auth/PasswordRules";
import styles from "./SignupForm.module.css";
import { signup } from "@/api/auth";
import { SignupInput } from "@/types/auths";

// UI only for now: validates on the client and moves to /verify-email. No backend call yet.
export default function SignupForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const mismatch = confirm.length > 0 && password !== confirm;
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const canSubmit =
    name.trim() !== "" &&
    emailValid &&
    password.length >= MIN_PASSWORD &&
    password === confirm &&
    agreed;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!canSubmit) {
      setError("Please fill in every field correctly.");
      return;
    }
    setError("");
    setLoading(true);

    // Backend signup call
    try {

      const trimmedEmail = email.trim();

      await signup({name: name.trim(), email: trimmedEmail, password});

      router.push(`/verify-email?email=${encodeURIComponent(trimmedEmail)}&from=signup`);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Something went wrong with the signup! Please try again!");
      }
    } finally {
      setLoading(false);
    }

    
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <label className={`${styles.label} ${styles.first}`} htmlFor="name">
        Name
      </label>
      <input
        id="name"
        className={styles.input}
        type="text"
        autoComplete="name"
        placeholder="Maria K."
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
      />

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
        aria-invalid={email.length > 0 && !emailValid}
        required
      />

      <div className={styles.row}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="password">
            Password
          </label>
          <input
            id="password"
            className={styles.input}
            type="password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="confirm">
            Confirm
          </label>
          <input
            id="confirm"
            className={styles.input}
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={mismatch}
            required
          />
        </div>
      </div>

      <PasswordRules password={password} confirm={confirm} />

      <label className={styles.check}>
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          required
        />
        <span>
          I agree to the <Link href="/terms">terms</Link> and will only scan sites I own or
          have permission to scan.
        </span>
      </label>

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <button type="submit" className={styles.submit} disabled={!canSubmit || loading}>
        Create account
      </button>
    </form>
  );
}
