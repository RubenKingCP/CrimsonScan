"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import VerifyCard from "@/components/auth/VerifyCard";
import ResendEmailButton from "@/components/auth/ResendEmailButton";
import { api, ApiError } from "@/api/client";
import styles from "./ConfirmEmail.module.css";

type Status = "idle" | "verifying" | "verified" | "invalid" | "error";

// Opened from the link in the email: /verify-email/confirm?token=...
// Nothing is sent until the user clicks "Confirm". That way email link scanners
// (Gmail, Outlook, security tools) that open the link cannot verify by accident,
// and React running things twice in dev does not matter.
export default function ConfirmEmail() {
  const params = useSearchParams();
  const token = params.get("token");

  // No token in the URL means the link is broken: go straight to the error screen.
  const [status, setStatus] = useState<Status>(token ? "idle" : "invalid");
  const [email, setEmail] = useState("");

  async function handleConfirm() {
    if (!token || status === "verifying") return;
    setStatus("verifying");

    try {
      await api("/auth/verify-email", {
        method: "POST",
        body: { token },
      });
      setStatus("verified");
    } catch (err) {
      // ApiError = the server answered (400 → unknown, used or expired token).
      // Anything else (TypeError) = the server could not be reached.
      setStatus(err instanceof ApiError ? "invalid" : "error");
    }
  }

  if (status === "idle" || status === "verifying") {
    const busy = status === "verifying";
    return (
      <VerifyCard icon={busy ? "loading" : "mail"} title="Confirm your email">
        <p className={styles.text}>
          Click the button below to activate your CrimsonScan account.
        </p>
        <button
          type="button"
          className={styles.primary}
          onClick={handleConfirm}
          disabled={busy}
        >
          {busy ? "Confirming…" : "Confirm my email"}
        </button>
      </VerifyCard>
    );
  }

  if (status === "verified") {
    return (
      <VerifyCard icon="check" title="Email verified">
        <p className={styles.text}>
          Your account is active. Log in to start your first scan.
        </p>
        <Link href="/login" className={styles.primary}>
          Go to login
        </Link>
      </VerifyCard>
    );
  }

  if (status === "error") {
    return (
      <VerifyCard icon="error" title="Something went wrong">
        <p className={styles.text}>
          We could not reach the server. Check your connection and try again.
        </p>
        <button type="button" className={styles.primary} onClick={() => setStatus("idle")}>
          Try again
        </button>
      </VerifyCard>
    );
  }

  return (
    <VerifyCard
      icon="error"
      title="This link is invalid or expired"
      note="Links expire after 24 hours and work only once."
    >
      <p className={styles.text}>
        Enter your email and we will send you a new verification link.
      </p>

      <div className={styles.resend}>
        <label className={styles.srOnly} htmlFor="email">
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
        />
        <ResendEmailButton email={email.trim() || undefined} startOnCooldown={false} />
      </div>

      <p className={styles.foot}>
        Already verified? <Link href="/login">Log in</Link>
      </p>
    </VerifyCard>
  );
}
