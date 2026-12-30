// client/src/components/admin/AddHostForm/AddHostForm.tsx
// CLIENT component (form state + router). Same pattern as NewScanForm:
// the server's zod schema is the real validation, the client only tidies the input.
"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { addAllowedHost } from "@/api/admin";
import { ApiError } from "@/api/error";
import { toHostname } from "@/lib/hostname";
import styles from "./AddHostForm.module.css";

const GENERIC_ERROR = "Could not add the host. Please try again." as const;

/**
 * Form that adds a host to the scan allowlist, then re-renders the admin page.
 * @returns The form element.
 * @example
 * <AddHostForm />
 */
export default function AddHostForm(): React.JSX.Element {
  const router = useRouter();
  const [hostname, setHostname] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault(); // stop the browser's full-page form POST
    setError(null);
    setAdded(null);
    setLoading(true);

    try {
      // A pasted URL becomes its hostname; the server still validates it
      const result = await addAllowedHost(toHostname(hostname), note);
      setHostname("");
      setNote("");
      setAdded(result.hostname);
      router.refresh(); // re-run the server page so the table shows the new row
    } catch (err: unknown) {
      // 400 = bad hostname, 409 = already listed, 403 = no longer an admin
      setError(err instanceof ApiError ? err.message : GENERIC_ERROR);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className={styles.card} onSubmit={handleSubmit} noValidate>
      <div className={styles.fields}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="hostname">
            Hostname
          </label>
          <input
            id="hostname"
            name="hostname"
            type="text"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="shop.example.com"
            maxLength={253}
            className={styles.input}
            value={hostname}
            onChange={(e) => setHostname(e.target.value)}
            required
            aria-invalid={error !== null}
            aria-describedby={error !== null ? "host-error" : "host-hint"}
          />
          <p id="host-hint" className={styles.hint}>
            Exact match only: www.example.com and example.com are two entries.
          </p>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="note">
            Note <span className={styles.optional}>(optional)</span>
          </label>
          <input
            id="note"
            name="note"
            type="text"
            autoComplete="off"
            placeholder="Why it is allowed, e.g. course demo"
            maxLength={200}
            className={styles.input}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>

      {error !== null && (
        <p id="host-error" role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {added !== null && (
        <p role="status" className={styles.success}>
          Added {added}. Scans of it can start now.
        </p>
      )}

      <div className={styles.actions}>
        <button type="submit" className={styles.primary} disabled={loading || hostname.trim() === ""}>
          {loading ? "Adding…" : "Add host"}
        </button>
      </div>
    </form>
  );
}
