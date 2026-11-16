"use client";

import { useState } from "react";
import styles from "./ResendEmailButton.module.css";
import { api, ApiError } from "@/api/client";

const COOLDOWN_MS = 60 * 1000; // client-side wait between clicks (the server limiter is the real guard)

// Same text whether the account exists or not, matching the server (no account enumeration).
const SENT_MESSAGE = "If that account exists and isn't verified, we sent a new link. Check your inbox.";

type Props = {
  email?: string;
  /** true on /verify-email: an email was just sent, so wait before allowing another. */
  startOnCooldown?: boolean;
};

// "Resend email" button. No timer and no useEffect:
// we remember WHEN the next send is allowed and check it on click.
export default function ResendEmailButton({ email, startOnCooldown = true }: Props) {
  // Lazy initial value: runs once, on the first render only.
  const [readyAt, setReadyAt] = useState(() => (startOnCooldown ? Date.now() + COOLDOWN_MS : 0));
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");

  async function resend() {
    if (sending) return;

    if (!email) {
      setMessage("Enter your email address first.");
      return;
    }

    // Still cooling down? Tell the user how long to wait instead of sending.
    const waitSeconds = Math.ceil((readyAt - Date.now()) / 1000);
    if (waitSeconds > 0) {
      setMessage(`Please wait ${waitSeconds}s before requesting another email.`);
      return;
    }

    setSending(true);
    setMessage("");

    try {
      await api("/auth/resend-verification", {
        method: "POST",
        body: { email },
      });
      setMessage(SENT_MESSAGE);
      setReadyAt(Date.now() + COOLDOWN_MS);
    } catch (err) {
      if (err instanceof ApiError) {
        // 429 (rate limit) or 400 (bad email): the server's message is safe to show.
        setMessage(err.message);
      } else {
        setMessage("Could not reach the server. Please try again.");
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <button type="button" className={styles.button} onClick={resend} disabled={sending}>
        {sending ? "Sending…" : "Resend email"}
      </button>
      {message && (
        <p className={styles.message} role="status">
          {message}
        </p>
      )}
    </>
  );
}
