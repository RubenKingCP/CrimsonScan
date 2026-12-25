"use client";

import { useState } from "react";
import type { FormEvent, ReactElement } from "react";
import { useRouter } from "next/navigation";
import { addAllowedHost } from "@/api/admin";
import { ApiError } from "@/api/error";
import styles from "./AddHostForm.module.css";

/** Form that adds a site to the allowlist. The server checks the URL and that the site responds. */
export default function AddHostForm(): ReactElement {
  const router = useRouter();
  const [host, setHost] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await addAllowedHost(host.trim());
      setHost("");
      router.refresh(); // re-render the server page with the new list
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Could not add the site. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className={styles.card} onSubmit={handleSubmit} noValidate>
      <label className={styles.label} htmlFor="host">
        Add a site
      </label>
      <div className={styles.row}>
        <input
          id="host"
          name="host"
          type="text"
          inputMode="url"
          autoComplete="off"
          placeholder="shop.com"
          className={styles.input}
          value={host}
          onChange={(e) => setHost(e.target.value)}
          aria-invalid={error !== null}
          aria-describedby={error !== null ? "host-error" : undefined}
        />
        <button type="submit" className={styles.primary} disabled={loading || host.trim() === ""}>
          {loading ? "Checking…" : "Add site"}
        </button>
      </div>
      {error !== null && (
        <p id="host-error" role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </form>
  );
}
